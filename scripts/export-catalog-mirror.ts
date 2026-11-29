/**
 * نسخه پشتیبان همیشه در دسترس کاتالوگ‌ها — یک پوشه کاملاً ایستا (بدون سرور و دیتابیس) که روی فضای ابری
 * Runflare (S3) گذاشته می‌شود تا اگر سایت اصلی پایین بود، کاتالوگ‌ها (و QR چاپ‌شده روی پیش‌فاکتور) باز بمانند.
 *
 *   npx tsx --env-file=.env scripts/export-catalog-mirror.ts                 فقط ساخت پوشه .catalog-mirror
 *   npx tsx --env-file=.env scripts/export-catalog-mirror.ts --upload        ساخت + آپلود
 *   ... --site=http://localhost:3000                                         دانلود فایل‌ها از سایت محلی
 *
 * فهرست (/api/catalogs/mirror) و فایل‌ها هر دو از خود سایت می‌آیند — بدون دسترسی مستقیم به دیتابیس، از هر شبکه‌ای:
 * PDF کاتالوگ‌های ساخته‌شده همان /api/catalogs/<slug>/pdf است و فایل‌های آپلودی روی سرور سایت‌اند.
 * اگر فهرست گرفته نشود چیزی آپلود نمی‌شود، تا نسخه سالم قبلی با فهرست خالی بازنویسی نشود.
 * متغیرهای .env برای آپلود: CATALOG_MIRROR_S3_ENDPOINT، CATALOG_MIRROR_BUCKET، CATALOG_MIRROR_ACCESS_KEY،
 * CATALOG_MIRROR_SECRET_KEY؛ و CATALOG_MIRROR_URL (آدرس عمومی) که سایت هم برای لینک و QR از آن استفاده می‌کند.
 */
import { mkdir, readFile, rm, writeFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { siteConfig } from '../src/shared/config/site';
import type { MirrorCatalog } from '../src/shared/lib/catalog-mirror-data';

const OUT = path.join(process.cwd(), '.catalog-mirror');
const args = process.argv.slice(2);
const upload = args.includes('--upload');
const site = (args.find((a) => a.startsWith('--site='))?.slice(7) ?? siteConfig.url).replace(/\/$/, '');

type Entry = { id: string; title: string; products: { name: string; url: string }[]; files: string[]; kind: 'pdf' | 'images' };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const toFa = (n: number) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
const absolute = (url: string) => (url.startsWith('http') ? url : `${site}${url.startsWith('/') ? '' : '/'}${url}`);
const extOf = (url: string, fallback: string) => (url.split('?')[0].match(/\.([a-z0-9]{2,5})$/i)?.[1].toLowerCase() ?? fallback);

/** فهرست کاتالوگ‌های منتشرشده از خود سایت */
async function collect(): Promise<MirrorCatalog[]> {
  const res = await fetch(`${site}/api/catalogs/mirror`);
  const body = (await res.json().catch(() => null)) as { success?: boolean; data?: MirrorCatalog[] } | null;
  if (!res.ok || !body?.success || !Array.isArray(body.data)) throw new Error(`فهرست کاتالوگ‌ها گرفته نشد (${res.status})`);
  return body.data;
}

async function download(url: string): Promise<Buffer> {
  const res = await fetch(absolute(url));
  if (!res.ok) throw new Error(`${res.status} ${absolute(url)}`);
  return Buffer.from(await res.arrayBuffer());
}

const page = (title: string, body: string, depth: number) => `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)} | ${esc(siteConfig.name)}</title>
<link rel="stylesheet" href="${'../'.repeat(depth)}assets/style.css">
</head>
<body>
<header class="top"><a class="brand" href="${esc(siteConfig.url)}">${esc(siteConfig.name)}</a><span class="badge">نسخه پشتیبان کاتالوگ‌ها</span></header>
${body}
<footer class="foot">این نسخه حتی وقتی سایت اصلی در دسترس نیست باز می‌شود · <a href="${esc(siteConfig.url)}">${esc(siteConfig.url.replace(/^https?:\/\//, ''))}</a></footer>
</body>
</html>`;

function catalogHtml(e: Entry) {
  const data = JSON.stringify({ title: e.title, source: e.kind === 'pdf' ? { kind: 'pdf', file: e.files[0] } : { kind: 'images', pages: e.files } }).replace(/</g, '\\u003c');
  const download = e.kind === 'pdf' ? `<a class="btn accent" href="${esc(e.files[0])}" download>دانلود PDF</a>` : '';
  const products = e.products.map((p) => `<li><a href="${esc(p.url)}">${esc(p.name)}</a></li>`).join('');
  return page(e.title, `<main class="wrap">
<p class="crumb"><a href="../../index.html">همه کاتالوگ‌ها</a></p>
<h1>${esc(e.title)}</h1>
<section id="stage" class="stage" aria-label="کاتالوگ ورق‌زدنی ${esc(e.title)}">
  <div id="book-frame" class="book-frame"><div id="book"></div></div>
  <div class="floor" aria-hidden="true"></div>
  <div class="pill" dir="ltr">
    <button id="prev" class="btn icon" aria-label="صفحه بعد">‹</button>
    <span id="counter" class="counter" aria-live="polite">…</span>
    <button id="next" class="btn icon" aria-label="صفحه قبل">›</button>
    ${download}
    <button id="fullscreen" class="btn icon" aria-label="تمام‌صفحه" hidden>⤢</button>
  </div>
  <p id="status" class="status">در حال آماده‌سازی صفحه‌ها…</p>
</section>
${products ? `<h2>محصولات این کاتالوگ</h2><ul class="products">${products}</ul>` : ''}
</main>
<script type="application/json" id="catalog-data">${data}</script>
<script type="module" src="../../assets/viewer.js"></script>`, 2);
}

function indexHtml(entries: Entry[]) {
  const cards = entries
    .map((e) => `<li><a class="card" href="c/${encodeURIComponent(e.id)}/index.html"><strong>${esc(e.title)}</strong><span>${e.kind === 'pdf' ? 'PDF ورق‌زدنی' : `${toFa(e.files.length)} صفحه تصویری`}</span></a></li>`)
    .join('');
  return page('کاتالوگ محصولات', `<main class="wrap"><h1>کاتالوگ محصولات</h1>
${cards ? `<ul class="cards">${cards}</ul>` : '<p class="status">فعلاً کاتالوگی منتشر نشده است.</p>'}
</main>`, 0);
}

const CSS = `:root{--bg:#f1f5f9;--card:#fff;--ink:#0f172a;--muted:#64748b;--border:#e2e8f0;--accent:#2563eb}
*{box-sizing:border-box}body{margin:0;font-family:Vazirmatn,Tahoma,system-ui,sans-serif;background:var(--bg);color:var(--ink);line-height:1.8}
a{color:var(--accent)}.top{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;background:var(--ink);color:#fff}
.brand{color:#fff;font-weight:900;text-decoration:none;min-height:44px;display:flex;align-items:center}.badge{font-size:12px;background:rgba(255,255,255,.12);padding:4px 10px;border-radius:999px}
.wrap{max-width:1200px;margin:0 auto;padding:16px}h1{font-size:clamp(1.3rem,4vw,2rem);margin:.5rem 0 1rem}.crumb a{display:inline-flex;min-height:44px;align-items:center}
.stage{background:radial-gradient(55% 60% at 50% 42%,var(--card),transparent),#e2e8f0;border:1px solid var(--border);border-radius:28px;padding:24px 12px 12px;overflow:hidden}
.book-frame{margin:0 auto;transform:translateX(calc(var(--shift,0)*25%));transition:transform .5s ease}.floor{margin:-6px auto 0;height:22px;width:70%;border-radius:50%;background:rgba(15,23,42,.3);filter:blur(16px)}
.page{background:#fff;box-shadow:0 18px 40px -18px rgba(15,23,42,.45)}.page img{width:100%;height:100%;object-fit:contain;display:block;user-select:none;pointer-events:none}
.spine-left{background-image:linear-gradient(to right,rgba(15,23,42,.16),transparent 14%)}.spine-right{background-image:linear-gradient(to left,rgba(15,23,42,.16),transparent 14%)}
.pill{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:4px;margin:16px auto 8px;width:fit-content;background:var(--card);border:1px solid var(--border);border-radius:999px;padding:6px;box-shadow:0 12px 32px -12px rgba(15,23,42,.35)}
.btn{min-height:44px;min-width:44px;border:0;border-radius:999px;background:transparent;font:inherit;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0 14px;text-decoration:none;color:var(--ink)}
.btn.icon{font-size:22px;padding:0}.btn:hover{background:var(--bg)}.btn.accent{background:var(--accent);color:#fff}.counter{min-width:70px;text-align:center;font-weight:900}
.status{text-align:center;color:var(--muted);font-size:13px}.products,.cards{list-style:none;padding:0;display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(240px,1fr))}
.products a,.card{display:flex;flex-direction:column;justify-content:center;min-height:56px;padding:14px 16px;background:var(--card);border:1px solid var(--border);border-radius:18px;text-decoration:none;color:var(--ink)}
.card span{color:var(--muted);font-size:13px}.foot{text-align:center;color:var(--muted);font-size:13px;padding:24px 16px}.foot a{display:inline-flex;min-height:44px;align-items:center}
@media (prefers-reduced-motion:reduce){.book-frame{transition:none}}`;

const TYPES: Record<string, string> = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', pdf: 'application/pdf', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', json: 'application/json' };

async function walk(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const name of await readdir(dir)) {
    const full = path.join(dir, name);
    if ((await stat(full)).isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}

async function uploadAll() {
  const { CATALOG_MIRROR_S3_ENDPOINT: endpoint, CATALOG_MIRROR_BUCKET: bucket, CATALOG_MIRROR_ACCESS_KEY: accessKeyId, CATALOG_MIRROR_SECRET_KEY: secretAccessKey } = process.env;
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) throw new Error('CATALOG_MIRROR_* در .env تنظیم نشده است');
  const s3 = new S3Client({ endpoint, region: 'us-east-1', forcePathStyle: true, credentials: { accessKeyId, secretAccessKey } });
  const files = await walk(OUT);
  for (const file of files) {
    const key = path.relative(OUT, file).split(path.sep).join('/');
    const ext = extOf(key, 'bin');
    // HTML کوتاه‌مدت تا تغییر کاتالوگ زود برسد؛ بقیه یک روز
    await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: await readFile(file), ContentType: TYPES[ext] ?? 'application/octet-stream', CacheControl: ext === 'html' ? 'public, max-age=300' : 'public, max-age=86400' }));
    console.log('  ↑', key);
  }
}

async function main() {
  console.log(`سایت مبدأ فایل‌ها: ${site}`);
  await rm(OUT, { recursive: true, force: true });
  await mkdir(path.join(OUT, 'assets'), { recursive: true });

  const entries: Entry[] = [];
  for (const c of await collect()) {
    const id = c.id;
    const dir = path.join(OUT, 'c', id);
    await mkdir(dir, { recursive: true });
    try {
      const files: string[] = [];
      if (c.kind === 'pdf') {
        await writeFile(path.join(dir, 'catalog.pdf'), await download(c.sources[0]));
        files.push('catalog.pdf');
      } else {
        await mkdir(path.join(dir, 'pages'), { recursive: true });
        for (const [i, src] of c.sources.entries()) {
          const name = `pages/${i + 1}.${extOf(src, 'webp')}`;
          await writeFile(path.join(dir, name), await download(src));
          files.push(name);
        }
      }
      const entry: Entry = { id, title: c.title, products: c.products, files, kind: c.kind };
      await writeFile(path.join(dir, 'index.html'), catalogHtml(entry));
      entries.push(entry);
      console.log(`✓ ${id} — ${c.title}`);
    } catch (error) {
      await rm(dir, { recursive: true, force: true });
      console.warn(`✗ ${id} رد شد: ${(error as Error).message}`);
    }
  }

  await writeFile(path.join(OUT, 'index.html'), indexHtml(entries));
  await writeFile(path.join(OUT, 'assets', 'style.css'), CSS);
  await build({ entryPoints: [path.join(__dirname, 'catalog-mirror', 'viewer.ts')], bundle: true, format: 'esm', minify: true, target: 'es2020', outfile: path.join(OUT, 'assets', 'viewer.js'), logLevel: 'warning' });
  await writeFile(path.join(OUT, 'assets', 'pdf.worker.min.mjs'), await readFile(require.resolve('pdfjs-dist/legacy/build/pdf.worker.min.mjs')));
  console.log(`\n${toFa(entries.length)} کاتالوگ در ${OUT}`);

  if (upload) {
    console.log('آپلود به فضای ابری…');
    await uploadAll();
    console.log(`\nتمام شد: ${process.env.CATALOG_MIRROR_URL ?? ''}/index.html`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
