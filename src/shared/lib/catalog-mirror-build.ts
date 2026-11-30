import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import sharp from 'sharp';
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

type Entry = { id: string; title: string; kind: MirrorCatalog['kind']; pages: number; cover: string | null; summary: string | null };

const ICON_BOOK = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z"/></svg>';
const ICON_SHIELD = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>';
const ICON_BACK = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
const ICON_NEXT = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';

const page = (title: string, body: string, depth: number, version: string) => {
  const root = '../'.repeat(depth);
  const host = esc(siteConfig.url.replace(/^https?:\/\//, ''));
  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#0f172a">
<title>${esc(title)} | ${esc(siteConfig.name)}</title>
<link rel="icon" href="${withVersion(`${root}assets/logo.webp`, version)}">
<link rel="stylesheet" href="${withVersion(`${root}assets/style.css`, version)}">
</head>
<body>
<header class="top">
  <div class="top__in">
    <a class="brand" href="${withVersion(`${root}index.html`, version)}">
      <img src="${withVersion(`${root}assets/logo.webp`, version)}" alt="" width="40" height="40">
      <span><strong>${esc(siteConfig.name)}</strong><small>کاتالوگ محصولات</small></span>
    </a>
    <span class="top__end">
      <span class="offline-badge" role="status">آفلاین — نسخه ذخیره‌شده</span>
      <a class="site-link" href="${esc(siteConfig.url)}">سایت اصلی ${ICON_NEXT}</a>
    </span>
  </div>
</header>
${body}
<footer class="foot">
  <p class="foot__badge">${ICON_SHIELD} نسخه پشتیبان همیشه در دسترس — حتی وقتی سایت اصلی باز نمی‌شود</p>
  <a href="${esc(siteConfig.url)}">${host}</a>
</footer>
<script>
// حالت آفلاین: کاتالوگی که یک بار باز شده بدون اینترنت هم باز می‌شود (sw.js در ریشه نسخه پشتیبان)؛ نشان «آفلاین» با وضعیت شبکه
(function(){var d=document.documentElement,s=function(){d.classList.toggle('is-offline',!navigator.onLine)};s();addEventListener('online',s);addEventListener('offline',s);
if(!('serviceWorker' in navigator))return;var sw=navigator.serviceWorker;
// اولین بازدید: صفحه و فایل‌هایش قبل از فعال شدن sw.js آمده‌اند؛ بعد از کنترل همان‌ها یک بار دیگر از sw.js رد می‌شوند
// تا ذخیره شوند (آنچه از قبل در حافظه است، مثل PDF، دوباره دانلود نمی‌شود)
// فایل‌های ثابت صریح (زمان رسیدن فونت و worker معلوم نیست) + بقیه از performance بعد از load (عکس جلدها، PDF)
var warm=function(){['','style.css','viewer.js','pdf.worker.min.mjs','logo.webp','Vazirmatn-Regular.ttf','Vazirmatn-Bold.ttf'].map(function(f){return f?new URL('${root}assets/'+f,location.href).href:location.href}).concat(performance.getEntriesByType('resource').map(function(r){return r.name})).forEach(function(u){if(u.indexOf(location.origin)===0)fetch(u).catch(function(){})})};
if(!sw.controller)sw.addEventListener('controllerchange',function(){document.readyState==='complete'?warm():addEventListener('load',warm,{once:true})},{once:true});
sw.register('${root}sw.js',{scope:'${root || './'}'}).catch(function(){});})();
</script>
</body>
</html>`;
};

/** جلد کارت: عکس اگر هست، وگرنه جلد ساخته‌شده با عنوان */
function coverHtml(e: Entry, version: string) {
  if (e.cover) return `<img src="${withVersion(`c/${encodeURIComponent(e.id)}/${e.cover}`, version)}" alt="" loading="lazy">`;
  return `<span class="cover__gen"><span class="cover__rings" aria-hidden="true"></span><strong>${esc(e.title)}</strong><small>${esc(siteConfig.name)}</small></span>`;
}

function catalogHtml(c: MirrorCatalog, files: string[], version: string) {
  const data = JSON.stringify({ title: c.title, source: c.kind === 'pdf' ? { kind: 'pdf', file: files[0] } : { kind: 'images', pages: files } }).replace(/</g, '\\u003c');
  const download = c.kind === 'pdf' ? `<a class="btn accent" href="${esc(files[0])}" download dir="rtl">دانلود PDF</a>` : '';
  const products = c.products.map((p) => `<li><a href="${esc(p.url)}"><span>${esc(p.name)}</span>${ICON_NEXT}</a></li>`).join('');
  return page(c.title, `<section class="hero hero--sm">
  <div class="wrap">
    <a class="crumb" href="${withVersion('../../index.html', version)}">${ICON_BACK} همه کاتالوگ‌ها</a>
    <p class="eyebrow">${ICON_BOOK} کاتالوگ ورق‌زدنی</p>
    <h1>${esc(c.title)}</h1>
    ${c.summary ? `<p class="lead">${esc(c.summary)}</p>` : ''}
  </div>
</section>
<main class="wrap">
<section id="stage" class="stage" aria-label="کاتالوگ ورق‌زدنی ${esc(c.title)}">
  <div id="book-frame" class="book-frame"><div id="book"></div></div>
  <div class="floor" aria-hidden="true"></div>
  <p id="status" class="status"><span class="spinner" aria-hidden="true"></span> در حال آماده‌سازی صفحه‌ها…</p>
  <div class="pill" dir="ltr">
    <button id="prev" class="btn icon" aria-label="صفحه بعد">‹</button>
    <span id="counter" class="counter" aria-live="polite">…</span>
    <button id="next" class="btn icon" aria-label="صفحه قبل">›</button>
    ${download}
    <button id="fullscreen" class="btn icon" aria-label="تمام‌صفحه" hidden>⤢</button>
  </div>
  <p class="hint">برای ورق زدن، گوشه صفحه را بکشید یا از کلیدهای جهت استفاده کنید</p>
</section>
${products ? `<h2 class="section-title">محصولات این کاتالوگ</h2><ul class="products">${products}</ul>` : ''}
</main>
<script type="application/json" id="catalog-data">${data}</script>
<script type="module" src="${withVersion('../../assets/viewer.js', version)}"></script>`, 2, version);
}

function indexHtml(entries: Entry[], version: string) {
  const cards = entries
    .map((e) => {
      const meta = e.kind === 'pdf' ? 'PDF ورق‌زدنی' : `${toFa(e.pages)} صفحه تصویری`;
      return `<li><a class="card" href="${withVersion(`c/${encodeURIComponent(e.id)}/index.html`, version)}">
  <span class="cover"><span class="book">${coverHtml(e, version)}</span></span>
  <span class="card__body">
    <strong>${esc(e.title)}</strong>
    ${e.summary ? `<span class="card__sum">${esc(e.summary)}</span>` : ''}
    <span class="card__foot"><span class="chip">${meta}</span><span class="cta">ورق بزنید ${ICON_NEXT}</span></span>
  </span>
</a></li>`;
    })
    .join('');
  return page('کاتالوگ محصولات', `<section class="hero">
  <div class="wrap">
    <p class="eyebrow">${ICON_BOOK} ${esc(siteConfig.name)}</p>
    <h1>کاتالوگ محصولات</h1>
    <p class="lead">کاتالوگ‌ها و مدارک فنی لوله، اتصالات و تجهیزات را آنلاین ورق بزنید یا فایل PDF را دانلود کنید.</p>
    ${entries.length ? `<p class="count">${toFa(entries.length)} کاتالوگ</p>` : ''}
  </div>
</section>
<main class="wrap">
${cards ? `<ul class="cards">${cards}</ul>` : '<p class="status">فعلاً کاتالوگی منتشر نشده است.</p>'}
</main>`, 0, version);
}

const CSS = `@font-face{font-family:Vazirmatn;src:url(Vazirmatn-Regular.ttf) format("truetype");font-weight:400;font-display:swap}
@font-face{font-family:Vazirmatn;src:url(Vazirmatn-Bold.ttf) format("truetype");font-weight:700 900;font-display:swap}
:root{--bg:#f1f5f9;--card:#fff;--ink:#0f172a;--ink-2:#1e293b;--muted:#64748b;--border:#e2e8f0;--accent:#2563eb;--accent-2:#1d4ed8;--accent-soft:#dbeafe;--radius:24px}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;font-family:Vazirmatn,Tahoma,system-ui,sans-serif;background:var(--bg);color:var(--ink);line-height:1.8;min-height:100vh;display:flex;flex-direction:column}
main{flex:1}a{color:var(--accent)}img{max-width:100%}
:focus-visible{outline:3px solid var(--accent);outline-offset:3px;border-radius:12px}
.wrap{width:100%;max-width:1200px;margin:0 auto;padding:0 16px}
.top{position:sticky;top:0;z-index:20;background:rgba(15,23,42,.92);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-bottom:1px solid rgba(255,255,255,.08)}
.top__in{max-width:1200px;margin:0 auto;padding:8px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.brand{display:flex;align-items:center;gap:10px;min-height:48px;color:#fff;text-decoration:none}
.brand img{width:40px;height:40px;border-radius:12px;background:#fff;padding:3px}
.brand span{display:flex;flex-direction:column;line-height:1.4}.brand strong{font-weight:900;font-size:15px}.brand small{color:#94a3b8;font-size:12px}
.site-link{display:inline-flex;align-items:center;gap:4px;min-height:44px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.18);color:#fff;text-decoration:none;font-size:13px;font-weight:700}
.site-link:hover{background:rgba(255,255,255,.08)}
.top__end{display:flex;align-items:center;gap:8px}.offline-badge{display:none;align-items:center;min-height:32px;padding:0 12px;border-radius:999px;background:#f59e0b;color:#0f172a;font-size:12px;font-weight:900}.is-offline .offline-badge{display:inline-flex}
.hero{position:relative;overflow:hidden;color:#fff;padding:48px 0 88px;background:radial-gradient(60% 120% at 85% 0%,rgba(37,99,235,.45),transparent 60%),linear-gradient(160deg,#0f172a,#1e293b)}
.hero:before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px);background-size:32px 32px;mask-image:radial-gradient(ellipse at 70% 30%,#000 20%,transparent 75%);-webkit-mask-image:radial-gradient(ellipse at 70% 30%,#000 20%,transparent 75%)}
.hero .wrap{position:relative}.hero--sm{padding:24px 0 80px}
.eyebrow{display:flex;width:fit-content;align-items:center;gap:8px;margin:0;color:#93c5fd;font-weight:700;font-size:14px}
.hero h1{font-size:clamp(1.6rem,5vw,2.75rem);line-height:1.35;font-weight:900;margin:8px 0 10px}
.lead{margin:0;max-width:640px;color:#cbd5e1;font-size:15px}
.count{display:inline-block;margin:18px 0 0;padding:4px 14px;border-radius:999px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.15);font-size:13px;font-weight:700}
.crumb{display:flex;width:fit-content;align-items:center;gap:4px;min-height:44px;margin-bottom:6px;color:#cbd5e1;text-decoration:none;font-size:14px;font-weight:700}.crumb:hover{color:#fff}
.cards{list-style:none;margin:-56px 0 0;padding:0;position:relative;display:grid;gap:20px;grid-template-columns:repeat(auto-fill,minmax(260px,1fr))}
.card{height:100%;display:flex;flex-direction:column;background:var(--card);border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;text-decoration:none;color:var(--ink);box-shadow:0 20px 40px -28px rgba(15,23,42,.35);transition:transform .3s ease,box-shadow .3s ease,border-color .3s ease}
.card:hover{transform:translateY(-4px);border-color:var(--accent);box-shadow:0 28px 50px -26px rgba(37,99,235,.45)}
.cover{display:grid;place-items:center;aspect-ratio:4/3;perspective:900px;background:radial-gradient(60% 65% at 50% 45%,#fff,transparent),linear-gradient(180deg,#e2e8f0,#f1f5f9)}
.book{position:relative;display:block;width:52%;aspect-ratio:3/4;border-radius:4px 10px 10px 4px;overflow:hidden;background:#fff;transform:rotateY(-18deg) rotateX(4deg);transform-origin:left center;box-shadow:-12px 18px 28px -10px rgba(15,23,42,.45),inset 4px 0 0 rgba(15,23,42,.08);transition:transform .45s ease}
.book:after{content:"";position:absolute;inset:0 auto 0 0;width:10%;background:linear-gradient(90deg,rgba(15,23,42,.25),transparent)}
.card:hover .book{transform:rotateY(-6deg) rotateX(0)}
.book img{width:100%;height:100%;object-fit:cover;display:block}
.cover__gen{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:flex-end;gap:2px;padding:14px;color:#fff;background:radial-gradient(80% 60% at 70% 20%,rgba(96,165,250,.55),transparent),linear-gradient(160deg,#1e3a8a,#0f172a);text-align:start}
.cover__gen strong{font-size:14px;line-height:1.5;font-weight:900}.cover__gen small{font-size:10px;color:#bfdbfe}
.cover__rings{position:absolute;top:14%;inset-inline-start:50%;width:58%;aspect-ratio:1;translate:50% 0;border-radius:50%;border:6px solid rgba(255,255,255,.18);box-shadow:0 0 0 10px rgba(255,255,255,.06),inset 0 0 0 10px rgba(255,255,255,.06)}
.card__body{flex:1;display:flex;flex-direction:column;gap:6px;padding:16px 18px 18px}
.card__body strong{font-size:16px;line-height:1.6;font-weight:900}
.card__sum{color:var(--muted);font-size:13px;line-height:1.8;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.card__foot{margin-top:auto;padding-top:8px;display:flex;align-items:center;justify-content:space-between;gap:8px}
.chip{font-size:12px;font-weight:700;color:var(--accent-2);background:var(--accent-soft);padding:2px 10px;border-radius:999px}
.cta{display:inline-flex;align-items:center;gap:2px;font-size:13px;font-weight:900;color:var(--accent)}
.stage{position:relative;margin-top:-56px;background:radial-gradient(55% 60% at 50% 42%,#fff,transparent),linear-gradient(180deg,#e2e8f0,#f8fafc);border:1px solid var(--border);border-radius:28px;padding:28px 12px 16px;overflow:hidden;box-shadow:0 30px 60px -36px rgba(15,23,42,.45)}
.book-frame{margin:0 auto;transform:translateX(calc(var(--shift,0)*25%));transition:transform .5s ease}
.floor{margin:-6px auto 0;height:22px;width:70%;border-radius:50%;background:rgba(15,23,42,.3);filter:blur(16px)}
.page{background:#fff;box-shadow:0 18px 40px -18px rgba(15,23,42,.45)}.page img{width:100%;height:100%;object-fit:contain;display:block;user-select:none;pointer-events:none}
.spine-left{background-image:linear-gradient(to right,rgba(15,23,42,.16),transparent 14%)}.spine-right{background-image:linear-gradient(to left,rgba(15,23,42,.16),transparent 14%)}
.pill{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:4px;margin:16px auto 6px;width:fit-content;max-width:100%;background:rgba(255,255,255,.9);backdrop-filter:blur(8px);border:1px solid var(--border);border-radius:999px;padding:6px;box-shadow:0 12px 32px -12px rgba(15,23,42,.35)}
.btn{min-height:44px;min-width:44px;border:0;border-radius:999px;background:transparent;font:inherit;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0 16px;text-decoration:none;color:var(--ink);transition:background .2s}
.btn.icon{font-size:24px;padding:0}.btn:hover{background:var(--bg)}.btn.accent{background:var(--accent);color:#fff}.btn.accent:hover{background:var(--accent-2)}
.counter{min-width:76px;text-align:center;font-weight:900;font-variant-numeric:tabular-nums}
.status{display:flex;align-items:center;justify-content:center;gap:8px;margin:8px 0 0;color:var(--muted);font-size:13px}.status:empty{display:none}
.spinner{width:16px;height:16px;border-radius:50%;border:2px solid var(--border);border-top-color:var(--accent);animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.hint{margin:4px 0 0;text-align:center;color:var(--muted);font-size:12px}
.section-title{font-size:clamp(1.15rem,3vw,1.5rem);font-weight:900;margin:36px 0 12px}
.products{list-style:none;padding:0;margin:0;display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(240px,1fr))}
.products a{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:56px;padding:12px 16px;background:var(--card);border:1px solid var(--border);border-radius:18px;text-decoration:none;color:var(--ink);font-weight:700;font-size:14px;transition:border-color .2s}
.products a:hover{border-color:var(--accent)}.products svg{flex-shrink:0;color:var(--muted)}
.foot{margin-top:48px;padding:24px 16px 32px;text-align:center;color:var(--muted);font-size:13px;border-top:1px solid var(--border);background:var(--card)}
.foot__badge{display:inline-flex;align-items:center;gap:6px;margin:0 0 4px;color:var(--ink);font-weight:700}.foot__badge svg{color:#16a34a}
.foot a{display:inline-flex;min-height:44px;align-items:center;font-weight:700}
@media (max-width:480px){.hero{padding:32px 0 80px}.cards{grid-template-columns:1fr}.site-link{padding:0 10px}.brand small{display:none}.is-offline .site-link{display:none}}
@media (prefers-reduced-motion:reduce){*,*:before,*:after{transition:none!important;animation:none!important}.book{transform:none}}`;

/**
 * Service worker نسخه پشتیبان (در ریشه آپلود می‌شود تا scope آن کل نسخه پشتیبان باشد، چه روی دامنه catalog و
 * چه آدرس مستقیم فضای ابری /ghadir-catalogs/).
 * - صفحه، اسکریپت و CSS: اول شبکه (همیشه نسخه تازه)، بدون اینترنت از حافظه
 * - PDF، عکس، فونت و worker: اول حافظه؛ اگر بیش از یک روز مانده در پس‌زمینه تازه می‌شود (PDF چند مگابایتی هر بار دانلود نشود)
 * کلید حافظه بدون ?v= است (شماره نسخه فقط برای cache مرورگر است) و «پوشه/» همان index.html حساب می‌شود.
 */
const SW = `const CACHE='catalog-mirror-v1';
const HEAVY=/\\.(pdf|webp|jpe?g|png|ttf|mjs)$/i;
const DAY=864e5;
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k!==CACHE&&k.startsWith('catalog-mirror-'))await caches.delete(k);
  await self.clients.claim();
})()));
const keyOf=r=>{const u=new URL(r.url);u.search='';u.hash='';if(u.pathname.endsWith('/'))u.pathname+='index.html';return u.href;};
// ذخیره نشدن (مثلاً پر بودن حافظه مرورگر) نباید پاسخی را که از شبکه رسیده خراب کند
async function save(req,res){
  if(res.status===200&&res.type==='basic'){try{const c=await caches.open(CACHE);await c.put(keyOf(req),res.clone());}catch(e){}}
  return res;
}
async function networkFirst(req){
  try{return await save(req,await fetch(req));}
  catch(err){const hit=await caches.match(keyOf(req));if(hit)return hit;throw err;}
}
async function cacheFirst(e,req){
  const hit=await caches.match(keyOf(req));
  if(!hit)return save(req,await fetch(req));
  const age=Date.now()-Date.parse(hit.headers.get('date')||'');
  if(!(age<DAY))e.waitUntil(fetch(req).then(r=>save(req,r)).catch(()=>{}));
  return hit;
}
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET'||req.headers.has('range'))return;
  const url=new URL(req.url);
  if(url.origin!==location.origin||!url.pathname.startsWith(new URL(self.registration.scope).pathname))return;
  e.respondWith(HEAVY.test(url.pathname)?cacheFirst(e,req):networkFirst(req));
});
`;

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

export type MirrorAssets = { viewerJs: Buffer; workerJs: Buffer; fontRegular: Buffer; fontBold: Buffer; logo: Buffer };

const PUBLIC_DIR = path.join(process.cwd(), 'public');

/** نمایشگر و worker ساخته‌شده هنگام build (scripts/catalog-mirror/build-viewer.ts) + فونت و لوگوی سایت */
export async function readMirrorAssets(): Promise<MirrorAssets> {
  let viewer: [Buffer, Buffer];
  try {
    viewer = await Promise.all([
      readFile(path.join(MIRROR_ASSETS_DIR, 'viewer.js')),
      readFile(path.join(MIRROR_ASSETS_DIR, 'pdf.worker.min.mjs')),
    ]);
  } catch {
    throw new Error('نمایشگر نسخه پشتیبان ساخته نشده است (npx tsx scripts/catalog-mirror/build-viewer.ts یا npm run build)');
  }
  const [fontRegular, fontBold, logo] = await Promise.all([
    readFile(path.join(PUBLIC_DIR, 'fonts', 'Vazirmatn-Regular.ttf')),
    readFile(path.join(PUBLIC_DIR, 'fonts', 'Vazirmatn-Bold.ttf')),
    sharp(path.join(PUBLIC_DIR, 'images', 'logo.png')).resize(96, 96, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 90 }).toBuffer(),
  ]);
  return { viewerJs: viewer[0], workerJs: viewer[1], fontRegular, fontBold, logo };
}

/** عکس جلد کارت: کوچک و WebP (عکس شاخص مقاله گاهی چند مگابایت است) */
const COVER_WIDTH = 480;
const toCover = (input: Buffer) => sharp(input).resize({ width: COVER_WIDTH, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();

/**
 * همه فایل‌های نسخه پشتیبان در حافظه. فایل هر کاتالوگ با fetchFile گرفته می‌شود؛ کاتالوگی که فایلش گرفته نشد
 * کنار گذاشته و در skipped گزارش می‌شود (بقیه ساخته می‌شوند).
 */
export async function buildMirrorFiles(
  catalogs: MirrorCatalog[],
  fetchFile: (url: string) => Promise<Buffer>,
  assets: MirrorAssets,
  version: string = Date.now().toString(36),
): Promise<MirrorBuildResult> {
  const files: MirrorFile[] = [];
  const entries: Entry[] = [];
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
      // جلد اختیاری است: اگر گرفته نشد کارت جلد ساخته‌شده با عنوان را نشان می‌دهد و کاتالوگ کنار گذاشته نمی‌شود
      let cover: string | null = c.kind === 'images' ? names[0].split('?')[0] : null;
      if (!cover && c.cover) {
        try {
          // یک بار دوباره: گرفتن عکس گاهی موقتاً ناموفق است و جلد ارزش یک تلاش دیگر را دارد
          const image = await fetchFile(c.cover).catch(() => fetchFile(c.cover!));
          own.push({ key: `c/${c.id}/cover.webp`, body: await toCover(image), type: TYPES.webp });
          cover = 'cover.webp';
        } catch {
          cover = null;
        }
      }
      own.push({ key: `c/${c.id}/index.html`, body: catalogHtml(c, names, version), type: TYPES.html });
      files.push(...own);
      entries.push({ id: c.id, title: c.title, kind: c.kind, pages: names.length, cover, summary: c.summary ?? null });
    } catch (error) {
      skipped.push({ id: c.id, reason: (error as Error).message });
    }
  }

  files.push(
    { key: 'index.html', body: indexHtml(entries, version), type: TYPES.html },
    { key: 'assets/style.css', body: CSS, type: TYPES.css },
    { key: 'sw.js', body: SW, type: TYPES.js },
    { key: 'assets/viewer.js', body: assets.viewerJs, type: TYPES.js },
    { key: 'assets/pdf.worker.min.mjs', body: assets.workerJs, type: TYPES.mjs },
    { key: 'assets/Vazirmatn-Regular.ttf', body: assets.fontRegular, type: 'font/ttf' },
    { key: 'assets/Vazirmatn-Bold.ttf', body: assets.fontBold, type: 'font/ttf' },
    { key: 'assets/logo.webp', body: assets.logo, type: TYPES.webp },
  );
  return { files, count: entries.length, skipped, version };
}

/**
 * آدرس عمومی صفحه فهرست نسخه پشتیبان (ریشه سرویس deploy/catalog-proxy)، اگر CATALOG_MIRROR_URL تنظیم شده باشد؛
 * با version همان نسخه تازه، نه cache مرورگر
 */
export function mirrorIndexUrl(version?: string): string | null {
  const base = process.env.CATALOG_MIRROR_URL?.replace(/\/$/, '');
  if (!base) return null;
  return version ? withVersion(`${base}/`, version) : `${base}/`;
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
