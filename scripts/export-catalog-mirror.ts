/**
 * نسخه پشتیبان همیشه در دسترس کاتالوگ‌ها از خط فرمان — همان کاری که دکمه «به‌روزرسانی نسخه پشتیبان» پنل ادمین
 * می‌کند (منطق مشترک: src/shared/lib/catalog-mirror-build.ts).
 *
 *   npx tsx --env-file=.env scripts/export-catalog-mirror.ts                 فقط ساخت پوشه .catalog-mirror
 *   npx tsx --env-file=.env scripts/export-catalog-mirror.ts --upload        ساخت + آپلود
 *   ... --site=http://localhost:3000                                         دانلود فایل‌ها از سایت محلی
 *
 * فهرست (/api/catalogs/mirror) و فایل‌ها هر دو از خود سایت می‌آیند — بدون دسترسی مستقیم به دیتابیس، از هر شبکه‌ای.
 * اگر فهرست گرفته نشود چیزی آپلود نمی‌شود، تا نسخه سالم قبلی با فهرست خالی بازنویسی نشود.
 * متغیرهای .env برای آپلود: CATALOG_MIRROR_S3_ENDPOINT، CATALOG_MIRROR_BUCKET، CATALOG_MIRROR_ACCESS_KEY،
 * CATALOG_MIRROR_SECRET_KEY؛ و CATALOG_MIRROR_URL (آدرس عمومی: سرویس deploy/catalog-proxy، مثلاً https://catalog.ghadirlouleonline.ir).
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { siteConfig } from '../src/shared/config/site';
import type { MirrorCatalog } from '../src/shared/lib/catalog-mirror-data';
import { buildMirrorFiles, fetchMirrorSource, mirrorIndexUrl, readMirrorAssets, uploadMirrorFiles } from '../src/shared/lib/catalog-mirror-build';
import { buildViewer } from './catalog-mirror/build-viewer';

const OUT = path.join(process.cwd(), '.catalog-mirror');
const args = process.argv.slice(2);
const upload = args.includes('--upload');
const site = (args.find((a) => a.startsWith('--site='))?.slice(7) ?? siteConfig.url).replace(/\/$/, '');

async function collect(): Promise<MirrorCatalog[]> {
  const res = await fetch(`${site}/api/catalogs/mirror`);
  const body = (await res.json().catch(() => null)) as { success?: boolean; data?: MirrorCatalog[] } | null;
  if (!res.ok || !body?.success || !Array.isArray(body.data)) throw new Error(`فهرست کاتالوگ‌ها گرفته نشد (${res.status})`);
  return body.data;
}

// همان فهرست منابع مجاز دکمه پنل ادمین؛ مسیرهای نسبی از سایت مبدأ (--site) گرفته می‌شوند
const download = (url: string) => fetchMirrorSource(url, site);

async function main() {
  console.log(`سایت مبدأ فایل‌ها: ${site}`);
  const catalogs = await collect();
  await buildViewer();
  const { files, count, skipped, version } = await buildMirrorFiles(catalogs, download, await readMirrorAssets());
  for (const s of skipped) console.warn(`✗ ${s.id} رد شد: ${s.reason}`);

  await rm(OUT, { recursive: true, force: true });
  for (const f of files) {
    const target = path.join(OUT, ...f.key.split('/'));
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, f.body);
  }
  console.log(`\n${count} کاتالوگ در ${OUT}`);

  if (upload) {
    console.log('آپلود به فضای ابری…');
    await uploadMirrorFiles(files, (key) => console.log('  ↑', key));
    console.log(`\nتمام شد: ${mirrorIndexUrl(version) ?? ''}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
