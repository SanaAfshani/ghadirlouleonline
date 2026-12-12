import 'server-only';
import { cache } from 'react';
import { prisma } from '@/shared/lib/prisma';
import { CATALOGS } from '@/shared/config/catalogs';
import { catalogPagePath, generatedCatalogSlug, isImageCatalog, parseCatalogs } from '@/shared/lib/catalog-files';
import { parseJsonArray } from '@/shared/lib/serializers';
import { categoryRank, productRank } from '@/shared/lib/catalog';
import { isTranslated, localizeRecord, localizedList } from '@/shared/lib/translations';
import { defaultLocale, type Locale } from '@/shared/i18n/config';
import type { CatalogFile } from '@/shared/types';

/**
 * داده صفحه‌های ورق‌زدنی کاتالوگ (`/catalogs`). دو منبع:
 * - ستون `catalogs` محصول (کاتالوگ ساخته‌شده از دیتابیس هم با آدرس `/api/catalogs/<slug>/pdf` روی محصولاتش ثبت شده)
 * - فایل PDF مقاله‌های منتشرشده وبلاگ (`pdfUrl`) — کاتالوگ‌هایی که قبلاً در وبلاگ آپلود شده‌اند، بدون آپلود دوباره
 */

/** محصولی که در صفحه کاتالوگ فهرست می‌شود (متن قابل‌خواندن برای گوگل زیر کتاب) */
export type CatalogProduct = { name: string; path: string; image: string | null };

/** آنچه نمایشگر ورق‌زدنی لازم دارد: یا فایل PDF یا عکس صفحه‌ها */
export type CatalogSource = { kind: 'pdf'; url: string } | { kind: 'images'; pages: string[] };

export type CatalogPageData = {
  title: string;
  description: string;
  path: string;
  source: CatalogSource;
  products: CatalogProduct[];
  /** عکس کارت فهرست و اشتراک‌گذاری */
  cover: string | null;
  /** نسخه انگلیسی ترجمه دارد؛ وگرنه noindex */
  translated: boolean;
  /**
   * صفحه اصلی همین فایل وقتی جای دیگری است: کاتالوگ برگرفته از مقاله وبلاگ همان PDF، عنوان و خلاصه مقاله را دارد،
   * پس canonical مقاله را می‌گیرد و در سایت‌مپ نمی‌آید — وگرنه دو صفحه یکسان سر یک کلمه رقابت می‌کردند
   */
  canonicalPath?: string;
};

const productSelect = {
  slug: true,
  name: true,
  translations: true,
  images: true,
  catalogs: true,
  category: { select: { slug: true } },
} as const;

type ProductRow = { slug: string; name: string; translations: string | null; images: string; catalogs: string; category: { slug: string } };

function toCatalogProduct(row: ProductRow, locale: Locale): CatalogProduct {
  return {
    name: localizeRecord(row, locale, 'name').name,
    path: `/products/${encodeURIComponent(row.category.slug)}/${encodeURIComponent(row.slug)}`,
    image: parseJsonArray(row.images)[0] ?? null,
  };
}

const sourceOf = (file: CatalogFile): CatalogSource | null =>
  isImageCatalog(file) ? { kind: 'images', pages: file.pages } : file.url ? { kind: 'pdf', url: file.url } : null;

const byCatalogOrder = (a: ProductRow, b: ProductRow) =>
  categoryRank(a.category.slug) - categoryRank(b.category.slug) || productRank(a.slug) - productRank(b.slug);

/** کاتالوگ ساخته‌شده از دیتابیس — یک صفحه برای همه محصولاتش */
export const getGeneratedCatalogPage = cache(async (slug: string, locale: Locale): Promise<CatalogPageData | null> => {
  const def = CATALOGS[slug];
  if (!def) return null;
  const url = `/api/catalogs/${slug}/pdf`;
  const rows = await prisma.product.findMany({
    where: { published: true, catalogs: { contains: url } },
    select: productSelect,
  });
  // ترتیب فهرست همان ترتیب داخل PDF است
  const order = (row: ProductRow) => {
    const i = def.products.indexOf(row.slug);
    return i === -1 ? def.products.length : i;
  };
  const products = [...rows].sort((a, b) => order(a) - order(b) || byCatalogOrder(a, b)).map((r) => toCatalogProduct(r, locale));
  if (!products.length) return null;
  const en = locale !== defaultLocale;
  return {
    title: en ? def.en.title : def.title,
    description: en ? def.en.intro : def.intro,
    path: `/catalogs/${slug}`,
    source: { kind: 'pdf', url },
    products,
    cover: products.find((p) => p.image)?.image ?? null,
    translated: true,
  };
});

const blogSelect = { slug: true, title: true, excerpt: true, coverImage: true, pdfUrl: true, translations: true } as const;

type BlogRow = { slug: string; title: string; excerpt: string | null; coverImage: string | null; pdfUrl: string | null; translations: string };

/** مقاله وبلاگ با PDF — صفحه کاتالوگش `/catalogs/<اسلاگ مقاله>`؛ اسلاگ کاتالوگ ساخته‌شده هم‌نام بر آن مقدم است */
const blogCatalogPath = (slug: string) => `/catalogs/${encodeURIComponent(slug)}`;
const blogPostPath = (slug: string) => `/blog/${encodeURIComponent(slug)}`;

const blogCatalogs = (where: { slug?: string } = {}) =>
  prisma.blogPost.findMany({
    where: { ...where, published: true, pdfUrl: { not: null }, NOT: { pdfUrl: '' } },
    select: blogSelect,
    orderBy: { createdAt: 'desc' },
  });

const toBlogCatalog = (row: BlogRow, locale: Locale) => localizeRecord(row, locale, 'title');

export const getBlogCatalogPage = cache(async (slug: string, locale: Locale): Promise<CatalogPageData | null> => {
  if (CATALOGS[slug]) return null;
  const [row] = await blogCatalogs({ slug });
  if (!row?.pdfUrl) return null;
  const post = toBlogCatalog(row, locale);
  return {
    title: post.title,
    description: post.excerpt ?? '',
    path: blogCatalogPath(row.slug),
    source: { kind: 'pdf', url: row.pdfUrl },
    products: [],
    cover: row.coverImage,
    translated: isTranslated(row.translations, locale, 'title'),
    canonicalPath: blogPostPath(row.slug),
  };
});

/** اسلاگ مقاله‌های PDFدار برای generateStaticParams صفحه `/catalogs/[slug]` */
export async function getBlogCatalogSlugs(): Promise<string[]> {
  return (await blogCatalogs()).map((row) => row.slug).filter((slug) => !CATALOGS[slug]);
}

/** کاتالوگ آپلودی یک محصول — شماره از ۱، به ترتیب فرم ادمین */
export const getProductCatalogPage = cache(
  async (categorySlug: string, productSlug: string, number: number, locale: Locale): Promise<CatalogPageData | null> => {
    const row = await prisma.product.findFirst({
      where: { slug: productSlug, published: true, category: { slug: categorySlug } },
      select: productSelect,
    });
    if (!row) return null;
    const files = parseCatalogs(row.catalogs);
    const index = number - 1;
    const file = files[index];
    // کاتالوگ ساخته‌شده صفحه مشترک خودش را دارد؛ این آدرس فقط مال فایل آپلودی است
    if (!file || generatedCatalogSlug(file)) return null;
    const source = sourceOf(file);
    if (!source) return null;
    const product = toCatalogProduct(row, locale);
    return {
      title: localizedList(files.map((f) => f.title), row.translations, locale, 'catalogTitles')[index],
      description: '',
      path: catalogPagePath(file, index, { slug: row.slug, categorySlug: row.category.slug }),
      source,
      products: [product],
      cover: source.kind === 'images' ? source.pages[0] : product.image,
      translated: isTranslated(row.translations, locale, 'name'),
    };
  },
);

/**
 * آدرس همه کاتالوگ‌های آپلودی برای generateStaticParams — بدون آن، revalidate روی سگمنت پارامتری
 * کار نمی‌کند و هر بازدید از نو رندر می‌شود (همان نکته صفحه محصول)
 */
export async function getProductCatalogParams(): Promise<{ category: string; slug: string; n: string }[]> {
  const rows = await prisma.product.findMany({
    where: { published: true, NOT: { catalogs: '[]' } },
    select: { slug: true, catalogs: true, category: { select: { slug: true } } },
  });
  return rows.flatMap((row) =>
    parseCatalogs(row.catalogs).flatMap((file, index) =>
      generatedCatalogSlug(file) ? [] : [{ category: row.category.slug, slug: row.slug, n: String(index + 1) }],
    ),
  );
}

/** کارت فهرست `/catalogs` */
export type CatalogListItem = Pick<CatalogPageData, 'title' | 'path' | 'cover' | 'translated' | 'canonicalPath'> & {
  kind: CatalogSource['kind'];
  /** فقط کاتالوگ تصویری تعداد صفحه‌اش را از قبل می‌داند */
  pageCount: number | null;
  productNames: string[];
};

/** همه کاتالوگ‌های سایت — ساخته‌شده‌ها اول (یک کارت برای هر کدام)، بعد آپلودی‌های هر محصول */
export const getCatalogList = cache(async (locale: Locale): Promise<CatalogListItem[]> => {
  const rows = (
    await prisma.product.findMany({ where: { published: true, NOT: { catalogs: '[]' } }, select: productSelect })
  ).sort(byCatalogOrder);

  const posts = await blogCatalogs();

  const generated = new Map<string, CatalogListItem>();
  const uploaded: CatalogListItem[] = [];

  for (const row of rows) {
    const files = parseCatalogs(row.catalogs);
    const titles = localizedList(files.map((f) => f.title), row.translations, locale, 'catalogTitles');
    const product = toCatalogProduct(row, locale);
    files.forEach((file, index) => {
      const slug = generatedCatalogSlug(file);
      if (slug) {
        const def = CATALOGS[slug];
        if (!def) return;
        const item: CatalogListItem = generated.get(slug) ?? {
          title: locale === defaultLocale ? def.title : def.en.title,
          path: `/catalogs/${slug}`,
          cover: null,
          translated: true,
          kind: 'pdf',
          pageCount: null,
          productNames: [],
        };
        generated.set(slug, { ...item, cover: item.cover ?? product.image, productNames: [...item.productNames, product.name] });
        return;
      }
      const source = sourceOf(file);
      if (!source) return;
      uploaded.push({
        title: titles[index],
        path: catalogPagePath(file, index, { slug: row.slug, categorySlug: row.category.slug }),
        cover: source.kind === 'images' ? source.pages[0] : product.image,
        translated: isTranslated(row.translations, locale, 'name'),
        kind: source.kind,
        pageCount: source.kind === 'images' ? source.pages.length : null,
        productNames: [product.name],
      });
    });
  }

  const fromBlog: CatalogListItem[] = posts
    .filter((row) => !CATALOGS[row.slug])
    .map((row) => ({
      title: toBlogCatalog(row, locale).title,
      path: blogCatalogPath(row.slug),
      cover: row.coverImage,
      translated: isTranslated(row.translations, locale, 'title'),
      canonicalPath: blogPostPath(row.slug),
      kind: 'pdf',
      pageCount: null,
      productNames: [],
    }));

  return [...generated.values(), ...uploaded, ...fromBlog];
});
