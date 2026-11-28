/** همان ملاحظه صفحه محصول */
export const revalidate = 300;

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getProductCatalogPage, getProductCatalogParams } from '@/shared/lib/catalog-pages';
import { absoluteUrl, toMetaDescription } from '@/shared/lib/seo';
import { safeDecode } from '@/shared/lib/utils';
import { localizePath } from '@/shared/i18n/config';
import { defineMessages, fill } from '@/shared/i18n/messages';
import { localeAlternates, resolveLocale } from '@/shared/i18n/server';
import { CatalogPageView } from '@/features/catalogs/CatalogPageView';

type Props = { params: Promise<{ lang: string; category: string; slug: string; n: string }> };

const messages = defineMessages({
  fa: {
    products: 'محصولات',
    description: '{title} — کاتالوگ ورق‌زدنی {product}: صفحه‌به‌صفحه آنلاین ببینید یا لینک و QR آن را بفرستید.',
  },
  en: {
    products: 'Products',
    description: '{title}: flip-through catalogue of {product}. Browse it page by page online or send its link and QR code.',
  },
});

/** بدون این، revalidate روی سگمنت پارامتری کار نمی‌کند (توضیح در صفحه محصول) */
export function generateStaticParams() {
  return getProductCatalogParams();
}

/** وجود محصول و ریدایرکت آدرس قدیمی را layout محصول (یک سطح بالاتر) انجام داده است */
async function load(params: Props['params']) {
  const locale = await resolveLocale(params);
  const { category, slug, n } = await params;
  // فقط عدد صحیح مثبت؛ «01» یا «1.0» آدرس تکراری همان کاتالوگ نسازد
  const number = /^[1-9]\d*$/.test(n) ? Number(n) : NaN;
  const data = Number.isNaN(number) ? null : await getProductCatalogPage(safeDecode(category), safeDecode(slug), number, locale);
  if (!data) return { locale, data: null };
  const product = data.products[0];
  return {
    locale,
    data: { ...data, description: fill(messages[locale].description, { title: data.title, product: product.name }) },
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, data } = await load(params);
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

export default async function ProductCatalogPage({ params }: Props) {
  const { locale, data } = await load(params);
  if (!data) notFound();
  const product = data.products[0];
  return (
    <CatalogPageView
      data={data}
      locale={locale}
      crumbs={[
        { name: messages[locale].products, path: '/products' },
        { name: product.name, path: product.path },
      ]}
    />
  );
}
