// پاک‌کردن «توضیحات» ردیف‌های قیمت که فقط تیتر بخش برگه قیمت کارخانه است، نه توضیح ردیف.
//
// موقع پیست برگه قیمت، تیتر هر بخش («لیست قیمت لوله کاروگیت SN4»، «قیمت اتصالات کاروگیت») در ستون توضیحات همه
// ردیف‌های آن بخش نشست؛ حالا در هر ردیف جدول قیمت سایت، صفحه هر محصول و پیش‌فاکتور مشتری تکرار می‌شود — همان
// چیزی که کلاس (SN4/SN8) و نام محصول در همان ردیف می‌گویند.
//
//   npx tsx scripts/clear-price-sheet-notes.ts           → آزمایشی (فقط گزارش)
//   npx tsx scripts/clear-price-sheet-notes.ts --apply   → اعمال روی DATABASE_URL
//
// فقط توضیحی که دقیقاً یکی از تیترهای زیر است پاک می‌شود (ترجمه انگلیسی همان ردیف هم)؛ قیمت، تاریخ تغییر قیمت و
// نمودار دست نمی‌خورند. قبل از نوشتن، ردیف‌ها در .backups/ ذخیره می‌شوند.
import 'dotenv/config';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { prisma } from '../src/shared/lib/prisma';
import { parseTranslations } from '../src/shared/lib/translations';

const APPLY = process.argv.includes('--apply');

/** تیترهای بخش برگه قیمت کارخانه که به‌جای توضیح در ردیف‌ها نشسته‌اند */
const SHEET_HEADINGS = ['لیست قیمت لوله کاروگیت SN4', 'لیست قیمت لوله کاروگیت SN8', 'قیمت اتصالات کاروگیت'];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL ست نشده');
  console.log(`دیتابیس: ${new URL(url).host}`);
  console.log(APPLY ? '>>> حالت اعمال\n' : '>>> حالت آزمایشی (بدون تغییر)\n');

  const rows = await prisma.priceItem.findMany({
    where: { note: { in: SHEET_HEADINGS } },
    select: { id: true, title: true, size: true, note: true, translations: true },
  });

  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.note, (counts.get(r.note) ?? 0) + 1);
  for (const [note, n] of counts) console.log(`«${note}»: ${n} ردیف`);
  console.log(`\nجمع: ${rows.length} ردیف`);

  if (!APPLY) {
    console.log('\nبرای اعمال، همین دستور را با --apply تکرار کنید.');
    return;
  }

  mkdirSync('.backups', { recursive: true });
  const file = path.join('.backups', `price-sheet-notes-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  writeFileSync(file, JSON.stringify({ takenAt: new Date().toISOString(), rows }, null, 2));
  console.log(`\nپشتیبان: ${file}`);

  // updatedAt عمداً جلو می‌رود: نسخه تابلو (getBoardVersion) از آن ساخته می‌شود و جدول‌های باز با همان تازه می‌شوند
  for (const r of rows) {
    const translations = parseTranslations(r.translations);
    const en = Object.fromEntries(Object.entries(translations.en ?? {}).filter(([key]) => key !== 'note'));
    await prisma.priceItem.update({
      where: { id: r.id },
      data: { note: '', ...(translations.en ? { translations: JSON.stringify({ ...translations, en }) } : {}) },
    });
  }
  console.log('اعمال شد.');
}

main()
  .catch((e) => {
    console.error('\n✗', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
