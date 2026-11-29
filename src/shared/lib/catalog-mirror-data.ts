import 'server-only';
import { prisma } from '@/shared/lib/prisma';
import { siteConfig } from '@/shared/config/site';
import { CATALOGS } from '@/shared/config/catalogs';
import { generatedCatalogSlug, isImageCatalog, parseCatalogs } from '@/shared/lib/catalog-files';
import { mirrorCatalogId } from '@/shared/lib/catalog-mirror';
import { parseJsonArray } from '@/shared/lib/serializers';

/** یک کاتالوگ برای نسخه پشتیبان: فایل‌ها نسبت به دامنه سایت (یا آدرس کامل Blob) */
export type MirrorCatalog = {
  id: string;
  title: string;
  kind: 'pdf' | 'images';
  sources: string[];
  products: { name: string; url: string }[];
  /** عکس جلد کارت فهرست (عکس شاخص مقاله یا عکس محصول)؛ کاتالوگ تصویری صفحه اولش را دارد */
  cover?: string;
  /** یک خط توضیح زیر عنوان (خلاصه مقاله) */
  summary?: string;
};

/**
 * فهرست کاتالوگ‌های منتشرشده برای scripts/export-catalog-mirror.ts — از طریق /api/catalogs/mirror، تا اسکریپت
 * بدون دسترسی مستقیم به دیتابیس (از هر شبکه‌ای) اجرا شود. کاتالوگ ساخته‌شده یکی برای همه محصولاتش، آپلودی جدا،
 * و PDF مقاله‌های وبلاگ.
 */
export async function listMirrorCatalogs(): Promise<MirrorCatalog[]> {
  const rows = await prisma.product.findMany({
    where: { published: true, NOT: { catalogs: '[]' } },
    select: { slug: true, name: true, images: true, catalogs: true, category: { select: { slug: true } } },
  });
  const map = new Map<string, MirrorCatalog>();
  for (const row of rows) {
    const product = { name: row.name, url: `${siteConfig.url}/products/${encodeURIComponent(row.category.slug)}/${encodeURIComponent(row.slug)}` };
    parseCatalogs(row.catalogs).forEach((file, index) => {
      const slug = generatedCatalogSlug(file);
      if (slug && !CATALOGS[slug]) return;
      const id = mirrorCatalogId(file, index, row.slug);
      const existing = map.get(id);
      const image = parseJsonArray(row.images)[0];
      if (existing) {
        existing.products.push(product);
        existing.cover ??= image;
        return;
      }
      const sources = isImageCatalog(file) ? file.pages : file.url ? [file.url] : [];
      if (!sources.length) return;
      map.set(id, { id, title: slug ? CATALOGS[slug].title : file.title, kind: isImageCatalog(file) ? 'images' : 'pdf', sources, products: [product], cover: image });
    });
  }
  // PDF مقاله‌های وبلاگ — شناسه همان اسلاگ مقاله، هم‌خوان با آدرس /catalogs/<slug> (mirrorCatalogUrl)
  const posts = await prisma.blogPost.findMany({
    where: { published: true, pdfUrl: { not: null }, NOT: { pdfUrl: '' } },
    select: { slug: true, title: true, excerpt: true, coverImage: true, pdfUrl: true },
  });
  for (const post of posts) {
    if (!post.pdfUrl || CATALOGS[post.slug] || map.has(post.slug)) continue;
    map.set(post.slug, {
      id: post.slug,
      title: post.title,
      kind: 'pdf',
      sources: [post.pdfUrl],
      products: [],
      cover: post.coverImage ?? undefined,
      summary: post.excerpt ?? undefined,
    });
  }
  return [...map.values()];
}
