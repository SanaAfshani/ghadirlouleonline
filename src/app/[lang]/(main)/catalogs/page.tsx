/** کارت‌ها از محصولات دیتابیس ساخته می‌شوند؛ همان ملاحظه صفحه محصول */
export const revalidate = 300;

import type { CSSProperties } from 'react';
import type { Metadata } from 'next';
import Image from 'next/image';
import { BookOpen, FileText, Images } from 'lucide-react';
import { PageHero } from '@/shared/ui/PageHero';
import { JsonLd } from '@/shared/ui/JsonLd';
import { Link } from '@/shared/i18n/Link';
import { absoluteUrl, breadcrumbSchema } from '@/shared/lib/seo';
import { getCatalogList } from '@/shared/lib/catalog-pages';
import { localizePath } from '@/shared/i18n/config';
import { digits } from '@/shared/i18n/format';
import { defineMessages, fill } from '@/shared/i18n/messages';
import { resolveLocale } from '@/shared/i18n/server';
import { getSection } from '@/shared/content/server';
import { staticPageMetadata } from '@/shared/content/metadata';
import { catalogsHero, catalogsSeo } from '@/shared/content/pages/catalogs';
import { OfflineBadge } from '@/features/catalogs/OfflineBadge';
import { RevealGroup, RevealItem } from '@/shared/ui/Reveal';

type Props = { params: Promise<{ lang: string }> };

const PATH = '/catalogs';

const messages = defineMessages({
  fa: {
    pdf: 'PDF ورق‌زدنی',
    images: '{n} صفحه تصویری',
    products: '{n} محصول',
    view: 'ورق بزنید',
    empty: 'هنوز کاتالوگی منتشر نشده است.',
  },
  en: {
    pdf: 'Flip-through PDF',
    images: '{n} image pages',
    products: '{n} products',
    view: 'Flip through',
    empty: 'No catalogue has been published yet.',
  },
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const [seo, list] = await Promise.all([getSection(catalogsSeo, locale), getCatalogList(locale)]);
  return {
    ...staticPageMetadata(seo, PATH, locale),
    // فهرست خالی صفحه کم‌محتوا است؛ تا اولین کاتالوگ منتشر نشده به گوگل معرفی نمی‌شود
    ...(list.some((c) => c.translated) ? {} : { robots: { index: false, follow: true } }),
    openGraph: { title: seo.metaTitle, description: seo.metaDescription, url: absoluteUrl(localizePath(PATH, locale)) },
  };
}

export default async function CatalogsPage({ params }: Props) {
  const locale = await resolveLocale(params);
  const t = messages[locale];
  const [hero, list] = await Promise.all([getSection(catalogsHero, locale), getCatalogList(locale)]);
  // کاتالوگی که نسخه انگلیسی ندارد (نام محصول ترجمه نشده) در فهرست انگلیسی نمی‌آید
  const items = list.filter((c) => c.translated);

  return (
    <>
      <JsonLd data={breadcrumbSchema([{ name: hero.title, path: PATH }], locale)} />
      <PageHero label={hero.label} title={hero.title} description={hero.text} />

      <section className="section-padding-sm">
        <div className="container-main">
          {items.length === 0 ? (
            <p className="text-center text-[var(--muted-foreground)]">{t.empty}</p>
          ) : (
            <RevealGroup as="ul" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((c) => (
                <RevealItem as="li" key={c.path}>
                  <Link
                    href={c.path}
                    className="group flex h-full flex-col overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--card)] hover:border-[var(--accent)] transition-colors"
                  >
                    {/* جلد با کمی چرخش سه‌بعدی؛ با hover صاف می‌شود — حس کتاب قبل از ورق زدن */}
                    <div className="relative aspect-[4/3] [background:radial-gradient(60%_65%_at_50%_45%,var(--card)_0%,transparent_100%),var(--muted)] [perspective:900px] grid place-items-center">
                      <OfflineBadge path={c.path} />
                      <div
                        className="relative h-[82%] aspect-[7/10] rounded-e-lg overflow-hidden shadow-2xl bg-white transition-transform duration-500 [transform:rotateY(var(--tilt))] group-hover:[transform:none] motion-reduce:transition-none"
                        style={{ '--tilt': locale === 'fa' ? '14deg' : '-14deg' } as CSSProperties}
                      >
                        {c.cover ? (
                          <Image src={c.cover} alt="" fill sizes="(min-width: 1024px) 240px, 50vw" className="object-cover" />
                        ) : (
                          <BookOpen className="absolute inset-0 m-auto w-10 h-10 text-slate-400" />
                        )}
                        <span className="absolute inset-y-0 start-0 w-2 bg-black/20" aria-hidden />
                      </div>
                      {/* سایه کتاب روی زمین */}
                      <span aria-hidden className="absolute bottom-[6%] inset-x-[30%] h-4 rounded-[50%] bg-slate-900/30 blur-xl" />
                    </div>
                    <div className="flex flex-1 flex-col gap-2 p-4">
                      <h2 className="font-black leading-7">{digits(c.title, locale)}</h2>
                      <p className="text-xs text-[var(--muted-foreground)] flex flex-wrap items-center gap-x-3 gap-y-1 num">
                        <span className="inline-flex items-center gap-1">
                          {c.kind === 'pdf' ? <FileText className="w-3.5 h-3.5" /> : <Images className="w-3.5 h-3.5" />}
                          {c.kind === 'pdf' ? t.pdf : fill(t.images, { n: digits(c.pageCount ?? 0, locale) })}
                        </span>
                        {c.productNames.length > 1 && <span>{fill(t.products, { n: digits(c.productNames.length, locale) })}</span>}
                      </p>
                      <p className="text-sm leading-7 text-[var(--muted-foreground)] line-clamp-2">{c.productNames.join(locale === 'fa' ? '، ' : ', ')}</p>
                      <span className="mt-auto pt-2 text-sm font-black text-[var(--accent-text)]">{t.view}</span>
                    </div>
                  </Link>
                </RevealItem>
              ))}
            </RevealGroup>
          )}
        </div>
      </section>
    </>
  );
}
