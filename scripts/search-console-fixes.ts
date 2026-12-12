// اصلاحات وبلاگ از روی گزارش Search Console (۱۱ سپتامبر تا ۱۰ دسامبر ۲۰۲۶):
// - مقاله‌های تکراری منهول که سر یک کلمه با هم رقابت می‌کردند یکی می‌شوند: مقاله ضعیف‌تر منتشرنشده می‌شود و با ۳۰۸
//   به مقاله‌ای می‌رود که همان کلمه را بهتر گرفته؛
// - لینک‌های داخل مقاله‌ها به دسته‌هایی که بازچینی کاتالوگ منتشرنشده کرد (منهول، PVC، پلی‌اتیلن، چدن) دیگر به صفحه
//   عمومی محصولات ریدایرکت نمی‌شوند: منهول به کاتالوگ منهول می‌رود و بقیه فقط متن می‌مانند؛ بقیه لینک‌های ریدایرکت‌شده
//   مستقیم به مقصد می‌روند و لینک‌های دامنه کامل (.ir و .com) نسبی می‌شوند؛
// - مقاله‌ای که از «لوله کاروگیت» نام می‌برد ولی به صفحه دسته‌اش لینک نداشت، روی اولین اشاره لینک می‌گیرد؛
// - عنوان و توضیح کاتالوگ اتصالات پلی اتیلن («کاتالوگ اتصالات پلی اتیلن pdf» در جایگاه ۹ بدون کلیک) و مقاله پلیکا.
//
//   npx tsx scripts/search-console-fixes.ts           → آزمایشی (فقط گزارش، هیچ نوشتنی)
//   npx tsx scripts/search-console-fixes.ts --apply   → اعمال روی DATABASE_URL
//
// هیچ ردیفی حذف نمی‌شود و فیلدی که ادمین بعد از گزارش عوض کرده دست نمی‌خورد؛ قبل از نوشتن، ردیف‌های تغییرکرده در
// .backups/ ذخیره می‌شوند. تاریخ ویرایش مقاله‌ها (dateModified) عوض نمی‌شود — اصلاح لینک بازنویسی مقاله نیست.
// صفحه‌های مقاله حداکثر تا نیم ساعت بعد (revalidate) یا با دیپلوی بعدی به‌روز می‌شوند.
import 'dotenv/config';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Prisma } from '../src/generated/prisma/client';
import { prisma } from '../src/shared/lib/prisma';
import { recordRedirect } from '../src/shared/lib/redirects';
import { siteConfig } from '../src/shared/config/site';
import { parseTranslations } from '../src/shared/lib/translations';
import { safeDecode } from '../src/shared/lib/utils';

const APPLY = process.argv.includes('--apply');

/** مقاله ضعیف‌تر → مقاله‌ای که همان کلمه را بهتر گرفته (نمایش و جایگاه در Search Console) */
const MERGES: Record<string, string> = {
  // هر دو «دریچه منهول چیست» با کلمه کلیدی «دریچه منهول»؛ مقصد ۴۵۷ نمایش در جایگاه ۲۸، این یکی جایگاه ۶۰
  'manhole-cover-application': 'drich-manhool',
  // دریچه پلیمری همان کامپوزیتی است؛ مقصد ۳۰ نمایش در جایگاه ۲۲، این یکی ۵ نمایش در جایگاه ۳۵
  'difference-polymer-cast-iron-manhole-cover': 'manhole-cover-cast-iron-composite-differences',
  // هر دو «قیمت منهول»؛ مقصد ۳۰ نمایش، این یکی ۳
  'ghimat-manhole': 'price-polyethylene-manhole',
};

/** دسته منهول منتشر نیست؛ نزدیک‌ترین صفحه زنده برای خواننده مقاله منهول کاتالوگ آن است */
const MANHOLE_CATEGORY = '/products/manholes';
const MANHOLE_TARGET = '/blog/manhole-catalog';
/** مقصد ریدایرکت دسته‌های منتشرنشده — صفحه عمومی، که برای لینک داخل متن بی‌ربط است */
const ALL_PRODUCTS = '/products';
const CORRUGATED_CATEGORY = '/products/corrugated-pipes';
/** لینک موجود به دسته، با یا بدون / آخر و ?/# */
const LINKS_CORRUGATED = /href="\/products\/corrugated-pipes\/?(?:[?#][^"]*)?"/;
const CORRUGATED_PHRASE = 'لوله کاروگیت';

type MetaField = 'title' | 'metaTitle' | 'metaDescription' | 'focusKeyword';

/** فقط اگر فیلد هنوز همان مقدار گزارش باشد عوض می‌شود */
const META: { slug: string; field: MetaField; before: string | null; after: string }[] = [
  // PDF کاتالوگ لوله و اتصالات پلی پارس است (اسکن، ۵۰ صفحه) و مقاله متنی ندارد
  { slug: 'polyethylene-fittings', field: 'title', before: 'اتصالات پلی اتیلن', after: 'کاتالوگ اتصالات پلی اتیلن (PDF)' },
  { slug: 'polyethylene-fittings', field: 'metaTitle', before: null, after: 'کاتالوگ اتصالات پلی اتیلن PDF | لوله و اتصالات پلی پارس' },
  {
    slug: 'polyethylene-fittings',
    field: 'metaDescription',
    before: null,
    after: 'کاتالوگ PDF لوله و اتصالات پلی اتیلن پلی پارس در ۵۰ صفحه، با جدول مشخصات فنی و ابعاد هر محصول؛ مشاهده آنلاین بدون نیاز به دانلود.',
  },
  { slug: 'polyethylene-fittings', field: 'focusKeyword', before: 'اتصالات پلی اتیلن', after: 'کاتالوگ اتصالات پلی اتیلن' },
  // جایگاه ۵ با CTR ۴٫۴٪؛ عنوان همان سؤالی را جواب می‌دهد که جستجوگر دارد
  {
    slug: 'polika-narenji-fazab',
    field: 'metaTitle',
    before: 'لوله پلیکا نارنجی: راهنمای انتخاب برای فاضلاب',
    after: 'لوله پلیکا نارنجی برای فاضلاب: مزایا، معایب و مقایسه',
  },
];

const OWN_HOSTS = new Set([new URL(siteConfig.url).hostname, ...siteConfig.altDomains]);
const ANCHOR = /<a\b([^>]*?)\shref="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/gi;

/** مسیر داخلی لینک (نسبی یا با دامنه خود سایت)؛ لینک بیرونی null */
function ownPath(href: string): string | null {
  if (href.startsWith('/') && !href.startsWith('//')) return href;
  try {
    const url = new URL(href);
    return OWN_HOSTS.has(url.hostname) ? `${url.pathname}${url.search}${url.hash}` : null;
  } catch {
    return null;
  }
}

/** مقصد تازه لینک: رشته = آدرس جدید، null = لینک برداشته شود و متن بماند، undefined = دست نخورد */
function retarget(href: string, redirects: Map<string, string>): string | null | undefined {
  const own = ownPath(href);
  if (!own) return undefined;
  const [, prefix = '', rawPath, rest = ''] = own.match(/^(\/en(?=\/|$))?([^?#]*)(.*)$/) ?? [];
  const from = safeDecode(rawPath || '/').replace(/(.)\/+$/, '$1');
  let to = redirects.get(from);
  for (let hops = 0; to && redirects.has(to) && hops < 5; hops++) to = redirects.get(to);
  if (to === ALL_PRODUCTS && from !== ALL_PRODUCTS) {
    return from === MANHOLE_CATEGORY || from.startsWith(`${MANHOLE_CATEGORY}/`) ? `${prefix}${MANHOLE_TARGET}` : null;
  }
  if (to) return `${prefix}${to}${rest}`;
  return own === href ? undefined : own;
}

function rewriteLinks(html: string, redirects: Map<string, string>, changes: string[]): string {
  return html.replace(ANCHOR, (whole, before: string, href: string, after: string, inner: string) => {
    const target = retarget(href, redirects);
    if (target === undefined || target === href) return whole;
    changes.push(`${safeDecode(href)} → ${target ?? '(فقط متن)'}`);
    return target === null ? inner : `<a${before} href="${target}"${after}>${inner}</a>`;
  });
}

/** اولین «لوله کاروگیت» در متن عادی (نه داخل لینک یا تیتر) به صفحه دسته لینک می‌شود */
function linkFirstMention(html: string): string {
  const parts = html.split(/(<[^>]+>)/);
  let blocked = 0;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part.startsWith('<')) {
      if (/^<(a|h[1-6])\b/i.test(part)) blocked++;
      else if (/^<\/(a|h[1-6])\s*>/i.test(part)) blocked = Math.max(0, blocked - 1);
      continue;
    }
    const at = blocked ? -1 : part.indexOf(CORRUGATED_PHRASE);
    if (at === -1) continue;
    parts[i] = `${part.slice(0, at)}<a href="${CORRUGATED_CATEGORY}">${CORRUGATED_PHRASE}</a>${part.slice(at + CORRUGATED_PHRASE.length)}`;
    return parts.join('');
  }
  return html;
}

function loadPosts() {
  return prisma.blogPost.findMany({
    where: { published: true },
    select: {
      id: true, slug: true, title: true, metaTitle: true, metaDescription: true, focusKeyword: true,
      content: true, translations: true, updatedAt: true,
    },
    orderBy: { slug: 'asc' },
  });
}

type Post = Awaited<ReturnType<typeof loadPosts>>[number];
type Update = { post: Post; data: Prisma.BlogPostUpdateInput; notes: string[] };

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL ست نشده');
  console.log(`دیتابیس: ${new URL(url).host}`);
  console.log(APPLY ? '>>> حالت اعمال\n' : '>>> حالت آزمایشی (بدون تغییر)\n');

  const [posts, redirectRows] = await Promise.all([loadPosts(), prisma.redirect.findMany()]);
  const bySlug = new Map(posts.map((p) => [p.slug, p]));
  const redirects = new Map(redirectRows.map((r) => [r.fromPath, r.toPath]));

  const updates = new Map<string, Update>();
  const change = (post: Post, data: Prisma.BlogPostUpdateInput, note: string) => {
    const entry = updates.get(post.id) ?? { post, data: { updatedAt: post.updatedAt }, notes: [] };
    Object.assign(entry.data, data);
    entry.notes.push(note);
    updates.set(post.id, entry);
  };

  const merges = Object.entries(MERGES).filter(([from, to]) => {
    if (bySlug.has(from) && bySlug.has(to)) return true;
    console.log(`رد شد: ${from} → ${to} (یکی از دو مقاله منتشر نیست)`);
    return false;
  });
  for (const [from, to] of merges) {
    redirects.set(`/blog/${from}`, `/blog/${to}`);
    change(bySlug.get(from)!, { published: false }, `منتشرنشده؛ ۳۰۸ به /blog/${to}`);
  }
  const mergedAway = new Set(merges.map(([from]) => from));

  for (const post of posts) {
    if (mergedAway.has(post.slug)) continue;

    const links: string[] = [];
    let content = rewriteLinks(post.content, redirects, links);
    if (content.includes(CORRUGATED_PHRASE) && !LINKS_CORRUGATED.test(content)) {
      const linked = linkFirstMention(content);
      if (linked !== content) links.push(`«${CORRUGATED_PHRASE}» → ${CORRUGATED_CATEGORY} (لینک تازه)`);
      content = linked;
    }
    if (content !== post.content) change(post, { content }, `لینک‌ها: ${links.join('، ')}`);

    const translations = parseTranslations(post.translations);
    const en = translations.en?.content;
    if (typeof en === 'string') {
      const enLinks: string[] = [];
      const next = rewriteLinks(en, redirects, enLinks);
      if (next !== en) {
        const updated = JSON.stringify({ ...translations, en: { ...translations.en, content: next } });
        change(post, { translations: updated }, `لینک‌های متن انگلیسی: ${enLinks.join('، ')}`);
      }
    }
  }

  for (const m of META) {
    const post = bySlug.get(m.slug);
    if (!post) {
      console.log(`رد شد: ${m.slug} منتشر نیست`);
      continue;
    }
    if ((post[m.field] ?? null) !== m.before) {
      console.log(`رد شد: ${m.slug}.${m.field} بعد از گزارش در پنل عوض شده («${post[m.field]}»)`);
      continue;
    }
    change(post, { [m.field]: m.after }, `${m.field}: «${m.before ?? ''}» → «${m.after}»`);
  }

  for (const { post, notes } of updates.values()) {
    console.log(`\n/blog/${post.slug}`);
    for (const note of notes) console.log(`  - ${note}`);
  }
  console.log(`\n${updates.size} مقاله، ${merges.length} ریدایرکت تازه`);

  if (!APPLY) {
    console.log('\nبرای اعمال، همین دستور را با --apply تکرار کنید.');
    return;
  }

  mkdirSync('.backups', { recursive: true });
  const file = path.join('.backups', `search-console-fixes-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  const original = [...updates.values()].map(({ post }) => post);
  // recordRedirect ریدایرکت‌های قبلی به مقاله ادغام‌شده را هم عوض می‌کند — جدولش کامل در پشتیبان می‌ماند
  writeFileSync(
    file,
    JSON.stringify({ takenAt: new Date().toISOString(), posts: original, merges, redirects: redirectRows }, null, 2),
  );
  console.log(`\nپشتیبان: ${file}`);

  for (const { post, data } of updates.values()) await prisma.blogPost.update({ where: { id: post.id }, data });
  for (const [from, to] of merges) await recordRedirect(`/blog/${from}`, `/blog/${to}`);
  console.log('اعمال شد.');
}

main()
  .catch((e) => {
    console.error('\n✗', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
