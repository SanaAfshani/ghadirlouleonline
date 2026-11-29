import 'server-only';
import { prisma } from '@/shared/lib/prisma';
import { siteConfig } from '@/shared/config/site';
import { CATALOGS } from '@/shared/config/catalogs';
import { generatedCatalogSlug, isImageCatalog, parseCatalogs } from '@/shared/lib/catalog-files';
import { mirrorCatalogId } from '@/shared/lib/catalog-mirror';

/** یک کاتالوگ برای نسخه پشتیبان: فایل‌ها نسبت به دامنه سایت (یا آدرس کامل Blob) */
export type MirrorCatalog = {
  id: string;
  title: string;
  kind: 'pdf' | 'images';
  sources: string[];
  products: { name: string; url: string }[];
};

/**
 * فهرست کاتالوگ‌های منتشرشده برای scripts/export-catalog-mirror.ts — از طریق /api/catalogs/mirror، تا اسکریپت
 * بدون دسترسی مستقیم به دیتابیس (از هر شبکه‌ای) اجرا شود. کاتالوگ ساخته‌شده یکی برای همه محصولاتش، آپلودی جدا.
 */
export async function listMirrorCatalogs(): Promise<MirrorCatalog[]> {
  const rows = await prisma.product.findMany({
    where: { published: true, NOT: { catalogs: '[]' } },
    select: { slug: true, name: true, catalogs: true, category: { select: { slug: true } } },
  });
  const map = new Map<string, MirrorCatalog>();
  for (const row of rows) {
    const product = { name: row.name, url: `${siteConfig.url}/products/${encodeURIComponent(row.category.slug)}/${encodeURIComponent(row.slug)}` };
    parseCatalogs(row.catalogs).forEach((file, index) => {
      const slug = generatedCatalogSlug(file);
      if (slug && !CATALOGS[slug]) return;
      const id = mirrorCatalogId(file, index, row.slug);
      const existing = map.get(id);
      if (existing) {
        existing.products.push(product);
        return;
      }
      const sources = isImageCatalog(file) ? file.pages : file.url ? [file.url] : [];
      if (!sources.length) return;
      map.set(id, { id, title: slug ? CATALOGS[slug].title : file.title, kind: isImageCatalog(file) ? 'images' : 'pdf', sources, products: [product] });
    });
  }
  return [...map.values()];
}
