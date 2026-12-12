/** فهرست محصولات کاتالوگ از دیتابیس است؛ همان ملاحظه صفحه محصول */
export const revalidate = 300;

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CATALOGS } from '@/shared/config/catalogs';
import { getBlogCatalogPage, getBlogCatalogSlugs, getGeneratedCatalogPage } from '@/shared/lib/catalog-pages';
import { absoluteUrl, toMetaDescription } from '@/shared/lib/seo';
import { safeDecode } from '@/shared/lib/utils';
import { localizePath } from '@/shared/i18n/config';
import { localeAlternates, resolveLocale } from '@/shared/i18n/server';
import { CatalogPageView } from '@/features/catalogs/CatalogPageView';

type Props = { params: Promise<{ lang: string; slug: string }> };

export async function generateStaticParams() {
  return [...Object.keys(CATALOGS), ...(await getBlogCatalogSlugs())].map((slug) => ({ slug }));
}

/** کاتالوگ ساخته‌شده از دیتابیس، وگرنه PDF مقاله وبلاگ با همین اسلاگ */
async function getCatalogPage(params: Props['params']) {
  const locale = await resolveLocale(params);
  const slug = safeDecode((await params).slug);
  return { locale, data: (await getGeneratedCatalogPage(slug, locale)) ?? (await getBlogCatalogPage(slug, locale)) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, data } = await getCatalogPage(params);
  if (!data) return { robots: { index: false, follow: true } };
  const description = toMetaDescription(data.description);
  const canonicalPath = data.canonicalPath ?? data.path;
  return {
    title: data.title,
    description,
    ...localeAlternates(canonicalPath, locale, data.translated),
    openGraph: {
      title: data.title,
      description,
      url: absoluteUrl(localizePath(canonicalPath, locale)),
      ...(data.cover ? { images: [{ url: absoluteUrl(data.cover), alt: data.title }] } : {}),
    },
  };
}

export default async function CatalogSlugPage({ params }: Props) {
  const { locale, data } = await getCatalogPage(params);
  if (!data) notFound();
  return <CatalogPageView data={data} locale={locale} />;
}
