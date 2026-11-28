/** فهرست محصولات کاتالوگ از دیتابیس است؛ همان ملاحظه صفحه محصول */
export const revalidate = 300;

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CATALOGS } from '@/shared/config/catalogs';
import { getGeneratedCatalogPage } from '@/shared/lib/catalog-pages';
import { absoluteUrl, toMetaDescription } from '@/shared/lib/seo';
import { safeDecode } from '@/shared/lib/utils';
import { localizePath } from '@/shared/i18n/config';
import { localeAlternates, resolveLocale } from '@/shared/i18n/server';
import { CatalogPageView } from '@/features/catalogs/CatalogPageView';

type Props = { params: Promise<{ lang: string; slug: string }> };

export function generateStaticParams() {
  return Object.keys(CATALOGS).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const data = await getGeneratedCatalogPage(safeDecode((await params).slug), locale);
  if (!data) return { robots: { index: false, follow: true } };
  const description = toMetaDescription(data.description);
  return {
    title: data.title,
    description,
    ...localeAlternates(data.path, locale, data.translated),
    openGraph: {
      title: data.title,
      description,
      url: absoluteUrl(localizePath(data.path, locale)),
      ...(data.cover ? { images: [{ url: absoluteUrl(data.cover), alt: data.title }] } : {}),
    },
  };
}

export default async function GeneratedCatalogPage({ params }: Props) {
  const locale = await resolveLocale(params);
  const data = await getGeneratedCatalogPage(safeDecode((await params).slug), locale);
  if (!data) notFound();
  return <CatalogPageView data={data} locale={locale} />;
}
