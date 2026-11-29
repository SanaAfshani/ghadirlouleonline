import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { siteConfig } from '@/shared/config/site';
import type { MirrorCatalog } from '@/shared/lib/catalog-mirror-data';

/**
 * ساخت و آپلود نسخه پشتیبان ایستای کاتالوگ‌ها — مشترک بین دکمه پنل ادمین (/api/admin/catalogs/mirror)
 * و اسکریپت خط فرمان (scripts/export-catalog-mirror.ts). خروجی هیچ وابستگی‌ای به سرور سایت ندارد.
 *
 * نمایشگر (assets/viewer.js) و worker مربوط به pdfjs را scripts/catalog-mirror/build-viewer.ts هنگام
 * `npm run build` در public/catalog-mirror می‌سازد؛ این‌جا فقط خوانده و آپلود می‌شوند.
 */

export type MirrorFile = { key: string; body: Buffer | string; type: string };
export type MirrorBuildResult = { files: MirrorFile[]; count: number; skipped: { id: string; reason: string }[]; version: string };

export const MIRROR_ASSETS_DIR = path.join(process.cwd(), 'public', 'catalog-mirror');

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const toFa = (n: number) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
const extOf = (url: string, fallback: string) => (url.split('?')[0].match(/\.([a-z0-9]{2,5})$/i)?.[1].toLowerCase() ?? fallback);

const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  pdf: 'application/pdf', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
};
const typeOf = (key: string) => TYPES[extOf(key, 'bin')] ?? 'application/octet-stream';

/**
 * فضای ابری Runflare هدر Cache-Control ما را نادیده می‌گیرد و همه فایل‌ها را ۶ ساعت (به‌علاوه یک روز stale) cache
 * می‌کند؛ پس مرورگر فهرست خالی قبلی را نشان می‌داد. هر لینک داخلی شماره نسخه همان به‌روزرسانی (?v=) را دارد تا
 * بعد از هر به‌روزرسانی، فهرست، صفحه‌ها، فایل‌ها و نمایشگر همه از نو و هم‌نسخه گرفته شوند.
 */
const withVersion = (href: string, version: string) => `${href}?v=${encodeURIComponent(version)}`;

const page = (title: string, body: string, depth: number, version: string) => `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)} | ${esc(siteConfig.name)}</title>
<link rel="stylesheet" href="${withVersion(`${'../'.repeat(depth)}assets/style.css`, version)}">
</head>
<body>
<header class="top"><a class="brand" href="${esc(siteConfig.url)}">${esc(siteConfig.name)}</a><span class="badge">نسخه پشتیبان کاتالوگ‌ها</span></header>
${body}
<footer class="foot">این نسخه حتی وقتی سایت اصلی در دسترس نیست باز می‌شود · <a href="${esc(siteConfig.url)}">${esc(siteConfig.url.replace(/^https?:\/\//, ''))}</a></footer>
</body>
</html>`;

function catalogHtml(c: MirrorCatalog, files: string[], version: string) {
  const data = JSON.stringify({ title: c.title, source: c.kind === 'pdf' ? { kind: 'pdf', file: files[0] } : { kind: 'images', pages: files } }).replace(/</g, '\\u003c');
  const download = c.kind === 'pdf' ? `<a class="btn accent" href="${esc(files[0])}" download>دانلود PDF</a>` : '';
  const products = c.products.map((p) => `<li><a href="${esc(p.url)}">${esc(p.name)}</a></li>`).join('');
  return page(c.title, `<main class="wrap">
<p class="crumb"><a href="${withVersion('../../index.html', version)}">همه کاتالوگ‌ها</a></p>
<h1>${esc(c.title)}</h1>
<section id="stage" class="stage" aria-label="کاتالوگ ورق‌زدنی ${esc(c.title)}">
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
<script type="module" src="${withVersion('../../assets/viewer.js', version)}"></script>`, 2, version);
}

function indexHtml(entries: { id: string; title: string; kind: MirrorCatalog['kind']; pages: number }[], version: string) {
  const cards = entries
    .map((e) => `<li><a class="card" href="${withVersion(`c/${encodeURIComponent(e.id)}/index.html`, version)}"><strong>${esc(e.title)}</strong><span>${e.kind === 'pdf' ? 'PDF ورق‌زدنی' : `${toFa(e.pages)} صفحه تصویری`}</span></a></li>`)
    .join('');
  return page('کاتالوگ محصولات', `<main class="wrap"><h1>کاتالوگ محصولات</h1>
${cards ? `<ul class="cards">${cards}</ul>` : '<p class="status">فعلاً کاتالوگی منتشر نشده است.</p>'}
</main>`, 0, version);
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

/**
 * فایل کاتالوگ فقط از منابع مجاز گرفته می‌شود: مسیرهای عمومی خود سایت (آپلودها، رسانه، PDF کاتالوگ ساخته‌شده)،
 * دامنه خود سایت یا Vercel Blob. آدرس کاتالوگ را ادمین ثبت می‌کند و بی‌اعتبارسنجی ذخیره می‌شود؛ بدون این،
 * دکمه به‌روزرسانی سرور را وادار به گرفتن آدرس داخلی (SSRF) و انتشار پاسخ در باکت عمومی می‌کرد.
 */
const SITE_PATH = /^\/(uploads|media|images)\/|^\/api\/catalogs\/[a-z0-9-]+\/pdf$/;

export function mirrorSourceUrl(source: string, site: string = siteConfig.url): string | null {
  if (source.startsWith('/') && !source.startsWith('//')) {
    // «/uploads/../../api/...» با پیشوند مجاز شروع می‌شود ولی fetch آن را به مسیر دیگری نرمال می‌کند:
    // هر .. یا \ رد می‌شود و فهرست مجاز روی مسیرِ نرمال‌شده بررسی و همان مسیر گرفته می‌شود
    if (/\.\.|\\/.test(source)) return null;
    let normalized: string;
    try {
      normalized = new URL(source, 'http://mirror.local').pathname;
    } catch {
      return null;
    }
    return SITE_PATH.test(normalized) ? `${site.replace(/\/$/, '')}${normalized}` : null;
  }
  try {
    const url = new URL(source);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    const siteHost = new URL(siteConfig.url).hostname;
    const allowed = url.hostname === siteHost || url.hostname === `www.${siteHost}` || url.hostname.endsWith('.blob.vercel-storage.com');
    return allowed ? url.href : null;
  } catch {
    return null;
  }
}

/** دریافت فایل مجاز؛ تغییر مسیر (redirect) دنبال نمی‌شود تا از فهرست مجاز بیرون نرود */
export async function fetchMirrorSource(source: string, site?: string): Promise<Buffer> {
  const url = mirrorSourceUrl(source, site);
  if (!url) throw new Error('آدرس فایل کاتالوگ مجاز نیست');
  const res = await fetch(url, { redirect: 'error' });
  if (!res.ok) throw new Error(`دریافت فایل ناموفق (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

/** نمایشگر و worker ساخته‌شده هنگام build (scripts/catalog-mirror/build-viewer.ts) */
export async function readMirrorAssets(): Promise<{ viewerJs: Buffer; workerJs: Buffer }> {
  try {
    const [viewerJs, workerJs] = await Promise.all([
      readFile(path.join(MIRROR_ASSETS_DIR, 'viewer.js')),
      readFile(path.join(MIRROR_ASSETS_DIR, 'pdf.worker.min.mjs')),
    ]);
    return { viewerJs, workerJs };
  } catch {
    throw new Error('نمایشگر نسخه پشتیبان ساخته نشده است (npx tsx scripts/catalog-mirror/build-viewer.ts یا npm run build)');
  }
}

/**
 * همه فایل‌های نسخه پشتیبان در حافظه. فایل هر کاتالوگ با fetchFile گرفته می‌شود؛ کاتالوگی که فایلش گرفته نشد
 * کنار گذاشته و در skipped گزارش می‌شود (بقیه ساخته می‌شوند).
 */
export async function buildMirrorFiles(
  catalogs: MirrorCatalog[],
  fetchFile: (url: string) => Promise<Buffer>,
  assets: { viewerJs: Buffer; workerJs: Buffer },
  version: string = Date.now().toString(36),
): Promise<MirrorBuildResult> {
  const files: MirrorFile[] = [];
  const entries: { id: string; title: string; kind: MirrorCatalog['kind']; pages: number }[] = [];
  const skipped: MirrorBuildResult['skipped'] = [];

  for (const c of catalogs) {
    try {
      const own: MirrorFile[] = [];
      const names: string[] = [];
      if (c.kind === 'pdf') {
        own.push({ key: `c/${c.id}/catalog.pdf`, body: await fetchFile(c.sources[0]), type: 'application/pdf' });
        names.push(withVersion('catalog.pdf', version));
      } else {
        for (const [i, src] of c.sources.entries()) {
          const name = `pages/${i + 1}.${extOf(src, 'webp')}`;
          own.push({ key: `c/${c.id}/${name}`, body: await fetchFile(src), type: typeOf(name) });
          names.push(withVersion(name, version));
        }
      }
      own.push({ key: `c/${c.id}/index.html`, body: catalogHtml(c, names, version), type: TYPES.html });
      files.push(...own);
      entries.push({ id: c.id, title: c.title, kind: c.kind, pages: names.length });
    } catch (error) {
      skipped.push({ id: c.id, reason: (error as Error).message });
    }
  }

  files.push(
    { key: 'index.html', body: indexHtml(entries, version), type: TYPES.html },
    { key: 'assets/style.css', body: CSS, type: TYPES.css },
    { key: 'assets/viewer.js', body: assets.viewerJs, type: TYPES.js },
    { key: 'assets/pdf.worker.min.mjs', body: assets.workerJs, type: TYPES.mjs },
  );
  return { files, count: entries.length, skipped, version };
}

/** آدرس عمومی صفحه فهرست نسخه پشتیبان، اگر CATALOG_MIRROR_URL تنظیم شده باشد؛ با version همان نسخه تازه، نه cache مرورگر */
export function mirrorIndexUrl(version?: string): string | null {
  const base = process.env.CATALOG_MIRROR_URL?.replace(/\/$/, '');
  if (!base) return null;
  return version ? withVersion(`${base}/index.html`, version) : `${base}/index.html`;
}

/** آپلود به فضای ابری با کلیدهای CATALOG_MIRROR_* (فقط سمت سرور / اسکریپت؛ هیچ‌وقت NEXT_PUBLIC نیستند) */
export async function uploadMirrorFiles(files: MirrorFile[], onFile?: (key: string) => void): Promise<void> {
  const { CATALOG_MIRROR_S3_ENDPOINT: endpoint, CATALOG_MIRROR_BUCKET: bucket, CATALOG_MIRROR_ACCESS_KEY: accessKeyId, CATALOG_MIRROR_SECRET_KEY: secretAccessKey } = process.env;
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) throw new Error('کلیدهای فضای ابری (CATALOG_MIRROR_*) روی سرور تنظیم نشده‌اند');
  const s3 = new S3Client({ endpoint, region: 'us-east-1', forcePathStyle: true, credentials: { accessKeyId, secretAccessKey } });
  // اول فایل‌های هر کاتالوگ، بعد فهرست: فهرست هیچ‌وقت به صفحه‌ای اشاره نمی‌کند که هنوز آپلود نشده
  const ordered = [...files.filter((f) => f.key !== 'index.html'), ...files.filter((f) => f.key === 'index.html')];
  for (const f of ordered) {
    // HTML کوتاه‌مدت تا تغییر کاتالوگ زود برسد؛ بقیه یک روز
    await s3.send(new PutObjectCommand({ Bucket: bucket, Key: f.key, Body: f.body, ContentType: f.type, CacheControl: f.type.startsWith('text/html') ? 'public, max-age=300' : 'public, max-age=86400' }));
    onFile?.(f.key);
  }
}
