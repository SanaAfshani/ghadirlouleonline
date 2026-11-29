/*
 * Service worker کاتالوگ‌های آفلاین.
 *
 * فقط وقتی ثبت می‌شود که بازدیدکننده روی «ذخیره برای آفلاین» بزند (src/features/catalogs/OfflineSaveButton.tsx).
 * خود ذخیره‌کردن را صفحه با Cache API انجام می‌دهد؛ این فایل فقط هنگام قطع اینترنت از همان cache جواب می‌دهد:
 *  - ناوبری به صفحه کاتالوگ: اول شبکه، اگر شبکه نبود نسخه ذخیره‌شده.
 *  - فایل‌های ثابت (JS/CSS/فونت/PDF/عکس): هم اول شبکه، اگر شبکه نبود نسخه ذخیره‌شده — آنلاین هیچ‌وقت نسخه
 *    کهنه (مثلاً لوگوی عوض‌شده از پنل) به بقیه صفحه‌های سایت نمی‌رسد.
 * بقیه درخواست‌ها (API، ویدیو، سرویس‌های بیرونی) اصلاً رهگیری نمی‌شوند.
 * نام cache با src/features/catalogs/offline-catalogs.ts یکی است.
 */
const CACHE = 'catalogs-offline-v1';
/**
 * کلید خاموشی: اگر این فایل مشکلی داشت، با false کردن همین مقدار و یک دیپلوی، service worker در
 * مرورگر همه بازدیدکننده‌ها در اولین بازدید بعدی خودش را حذف و cache را پاک می‌کند (sw.js کش نمی‌شود — next.config.ts).
 */
const ENABLED = true;

/** صفحه‌های کاتالوگ (فارسی بی‌پیشوند و انگلیسی زیر /en) */
const CATALOG_PAGE = /^(\/en)?(\/catalogs(\/[^/]+)?|\/products\/[^/]+\/[^/]+\/catalog\/\d+)\/?$/;
/** مسیرهایی که صفحه کاتالوگ ذخیره می‌کند */
const ASSET = /^\/(_next\/static\/|_next\/image|uploads\/|media\/|images\/|api\/catalogs\/|api\/brand\/|favicon\.ico)/;
/** PDF آپلودی وقتی Vercel Blob فعال است */
const BLOB_HOST = /\.blob\.vercel-storage\.com$/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      // نسخه‌های قدیمی cache کاتالوگ (catalogs-offline-v*) پاک می‌شوند؛ با کلید خاموشی همه
      await Promise.all(
        names.filter((n) => n.startsWith('catalogs-offline-') && (!ENABLED || n !== CACHE)).map((n) => caches.delete(n)),
      );
      if (!ENABLED) {
        await self.registration.unregister();
        return;
      }
      await self.clients.claim();
    })(),
  );
});

const pageKey = (url) => url.pathname.replace(/\/$/, '') || '/';

/**
 * پاسخ شبکه، مگر سرور از دسترس خارج باشد: خطای ۵xx (مثلاً ۵۰۲/۵۰۳ که Runflare وقتی سایت پایین است برمی‌گرداند)
 * هم مثل قطع شبکه حساب می‌شود و نسخه ذخیره‌شده جایش می‌آید؛ اگر نسخه‌ای نیست همان پاسخ سرور می‌ماند.
 */
async function networkFirst(request, key) {
  try {
    const response = await fetch(request);
    if (response.status < 500) return response;
    return (await caches.match(key, { cacheName: CACHE, ignoreVary: true })) || response;
  } catch {
    return (await caches.match(key, { cacheName: CACHE, ignoreVary: true })) || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (!ENABLED || request.method !== 'GET') return;
  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;

  if (request.mode === 'navigate') {
    if (!sameOrigin || !CATALOG_PAGE.test(url.pathname)) return;
    // آنلاین همیشه نسخه تازه؛ نسخه ذخیره‌شده عوض نمی‌شود تا با JS ذخیره‌شده‌اش جور بماند
    event.respondWith(networkFirst(request, pageKey(url)));
    return;
  }

  // پنل ادمین همیشه مستقیم از شبکه — حتی روی مرورگری که کسی در آن کاتالوگ ذخیره کرده
  if (request.referrer && new URL(request.referrer).pathname.startsWith('/admin')) return;
  const asset = sameOrigin ? ASSET.test(url.pathname) : BLOB_HOST.test(url.hostname);
  // درخواست Range (ویدیو) هم رهگیری نمی‌شود
  if (!asset || request.headers.has('range')) return;

  event.respondWith(networkFirst(request, request));
});
