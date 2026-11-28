/**
 * کاتالوگ‌های ذخیره‌شده برای آفلاین — در Cache API مرورگر بازدیدکننده.
 *
 * صفحه خودش HTML صفحه، فایل کاتالوگ و همه فایل‌های ثابتی را که برای اجرای صفحه بار شده (JS/CSS/فونت/عکس)
 * در cache می‌گذارد؛ public/sw.js هنگام قطع اینترنت از همین cache جواب می‌دهد. نام cache و الگوی
 * مسیرهای فایل ثابت با آن یکی است.
 * فهرست کاتالوگ‌ها و فایل‌های هر کدام در یک رکورد JSON داخل همان cache است تا حذف یک کاتالوگ
 * فایل مشترک کاتالوگ دیگر (مثل JS صفحه) را پاک نکند.
 */

const CACHE = 'catalogs-offline-v1';
const INDEX_KEY = '/__offline-catalogs__/index.json';
const ASSET_PATH = /^\/(_next\/static\/|_next\/image|uploads\/|media\/|images\/|api\/catalogs\/|api\/brand\/|favicon\.ico)/;

type OfflineIndex = Record<string, { title: string; assets: string[]; savedAt: string }>;

export function isOfflineSupported(): boolean {
  return typeof window !== 'undefined' && window.isSecureContext && 'serviceWorker' in navigator && 'caches' in window;
}

/** کلید صفحه — همان چیزی که sw.js از آدرس ناوبری می‌سازد */
export const pageKey = (pathname: string) => pathname.replace(/\/$/, '') || '/';

async function readIndex(cache: Cache): Promise<OfflineIndex> {
  const res = await cache.match(INDEX_KEY);
  if (!res) return {};
  try {
    return (await res.json()) as OfflineIndex;
  } catch {
    return {};
  }
}

const writeIndex = (cache: Cache, index: OfflineIndex) =>
  cache.put(INDEX_KEY, new Response(JSON.stringify(index), { headers: { 'Content-Type': 'application/json' } }));

/**
 * خواندن-تغییر-نوشتن فهرست با قفل مشترک بین تب‌ها؛ بدون آن دو ذخیره هم‌زمان در دو تب رکورد یکدیگر را پاک می‌کنند.
 * مرورگری که Web Locks ندارد (Safari زیر ۱۵٫۴) بی‌قفل اجرا می‌کند.
 */
async function withIndexLock(task: () => Promise<void>): Promise<void> {
  if ('locks' in navigator) await navigator.locks.request('catalogs-offline-index', task);
  else await task();
}

export async function savedCatalogPaths(): Promise<string[]> {
  if (!isOfflineSupported()) return [];
  return Object.keys(await readIndex(await caches.open(CACHE)));
}

/** فایل‌های ثابتی که صفحه تا این لحظه بار کرده — همان‌هایی که sw.js آفلاین از cache می‌دهد */
function loadedAssets(): string[] {
  const own = (raw: string) => {
    const url = new URL(raw, location.href);
    if (url.protocol === 'blob:' || url.searchParams.has('_rsc')) return null;
    if (url.origin === location.origin) return ASSET_PATH.test(url.pathname) ? url.href : null;
    return url.hostname.endsWith('.blob.vercel-storage.com') ? url.href : null;
  };
  const entries = performance.getEntriesByType('resource').map((e) => e.name);
  const tags = [...document.querySelectorAll<HTMLScriptElement>('script[src]')].map((el) => el.src);
  const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href], link[rel="preload"][href]')].map((el) => el.href);
  return [...new Set([...entries, ...tags, ...links].map(own).filter((u): u is string => !!u))];
}

/** ذخیره صفحه فعلی: HTML صفحه + فایل کاتالوگ + فایل‌های ثابت بارشده */
export async function saveCatalogOffline(title: string, files: string[]): Promise<void> {
  await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  const key = pageKey(location.pathname);
  const cache = await caches.open(CACHE);

  // صفحه کاتالوگ عمومی است؛ بی‌کوکی می‌گیریم تا هیچ‌وقت چیزی وابسته به ورود (مثل کوکی ادمین) در نسخه آفلاین نماند
  const page = await fetch(key, { credentials: 'omit' });
  if (!page.ok) throw new Error(`page ${page.status}`);

  const fileUrls = files.map((f) => new URL(f, location.href).href);
  const assets = [...new Set([...fileUrls, ...loadedAssets()])];
  // هر فایل جدا: یک عکس شکسته نباید کل ذخیره را بی‌اثر کند، ولی خود فایل کاتالوگ حتماً باید ذخیره شود
  const results = await Promise.allSettled(
    assets.map(async (url) => {
      const res = await fetch(url, { credentials: 'omit', mode: new URL(url).origin === location.origin ? 'same-origin' : 'cors' });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      await cache.put(url, res);
      return url;
    }),
  );
  const saved = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  const missing = fileUrls.filter((f) => !saved.includes(f));
  if (missing.length) throw new Error(`catalog file not cached: ${missing.join(', ')}`);

  await cache.put(key, page);
  await withIndexLock(async () => {
    const index = await readIndex(cache);
    await writeIndex(cache, { ...index, [key]: { title, assets: saved, savedAt: new Date().toISOString() } });
  });
}

/** حذف نسخه آفلاین صفحه فعلی — فایل‌هایی که کاتالوگ ذخیره‌شده دیگری هم لازم دارد می‌مانند */
export async function removeCatalogOffline(): Promise<void> {
  const key = pageKey(location.pathname);
  const cache = await caches.open(CACHE);
  await withIndexLock(async () => {
    const { [key]: removed, ...rest } = await readIndex(cache);
    const stillUsed = new Set(Object.values(rest).flatMap((entry) => entry.assets));
    await Promise.all([cache.delete(key), ...(removed?.assets ?? []).filter((url) => !stillUsed.has(url)).map((url) => cache.delete(url))]);
    await writeIndex(cache, rest);
  });
}
