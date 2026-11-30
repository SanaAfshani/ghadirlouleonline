import type { CatalogFile } from '@/shared/types';
import { generatedCatalogSlug } from '@/shared/lib/catalog-files';

/**
 * نسخه پشتیبان ایستای کاتالوگ‌ها روی فضای ابری (scripts/export-catalog-mirror.ts).
 * نام‌گذاری مشترک اسکریپت و سایت: کاتالوگ ساخته‌شده همان اسلاگش، آپلودی «اسلاگ محصول-شماره».
 */
export function mirrorCatalogId(file: CatalogFile, index: number, productSlug: string): string {
  return generatedCatalogSlug(file) ?? `${productSlug}-${index + 1}`;
}

/** همان شناسه از آدرس صفحه کاتالوگ سایت (/catalogs/<slug> یا /products/<cat>/<slug>/catalog/<n>) */
function mirrorIdFromPath(path: string): string | null {
  const generated = path.match(/^\/catalogs\/([^/]+)$/);
  if (generated) return decodeURIComponent(generated[1]);
  const uploaded = path.match(/^\/products\/[^/]+\/([^/]+)\/catalog\/(\d+)$/);
  return uploaded ? `${decodeURIComponent(uploaded[1])}-${uploaded[2]}` : null;
}

/**
 * آدرس همیشه در دسترس کاتالوگ — فقط وقتی CATALOG_MIRROR_URL تنظیم شده (یعنی نسخه پشتیبان آپلود شده).
 * CATALOG_MIRROR_URL آدرس سرویس nginx جلوی فضای ابری است (deploy/catalog-proxy)، که «پوشه/» را index.html
 * نشان می‌دهد؛ پس آدرس کوتاه /c/<id>/ است. فقط سمت سرور خوانده می‌شود؛ متغیر عمداً NEXT_PUBLIC نیست.
 */
export function mirrorCatalogUrl(path: string): string | null {
  const base = process.env.CATALOG_MIRROR_URL?.replace(/\/$/, '');
  const id = mirrorIdFromPath(path);
  return base && id ? `${base}/c/${encodeURIComponent(id)}/` : null;
}
