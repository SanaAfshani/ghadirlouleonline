import Image from 'next/image';
import { BookOpen, ChevronLeft, ShieldCheck } from 'lucide-react';
import { PageHero } from '@/shared/ui/PageHero';
import { JsonLd } from '@/shared/ui/JsonLd';
import { Link } from '@/shared/i18n/Link';
import { localizePath, type Locale } from '@/shared/i18n/config';
import { defineMessages } from '@/shared/i18n/messages';
import { absoluteUrl, breadcrumbSchema } from '@/shared/lib/seo';
import type { CatalogPageData } from '@/shared/lib/catalog-pages';
import { mirrorCatalogUrl } from '@/shared/lib/catalog-mirror';
import { CatalogFlipbook } from './CatalogFlipbook';

const messages = defineMessages({
  fa: {
    catalogs: 'کاتالوگ‌ها',
    label: 'کاتالوگ ورق‌زدنی',
    products: 'محصولات این کاتالوگ',
    allCatalogs: 'همه کاتالوگ‌ها',
    persianFile: '',
    backup: 'نسخه پشتیبان همیشه در دسترس (حتی وقتی سایت باز نمی‌شود)',
  },
  en: {
    catalogs: 'Catalogues',
    label: 'Flip-through catalogue',
    products: 'Products in this catalogue',
    allCatalogs: 'All catalogues',
    persianFile: 'The catalogue file itself is in Persian; product pages are available in English.',
    backup: 'Always-available backup copy (opens even when the site is down)',
  },
});

/**
 * صفحه یک کاتالوگ: کتاب ورق‌زدنی + فهرست متنی محصولات.
 * صفحه‌های کتاب عکس‌اند و گوگل متنشان را نمی‌خواند؛ فهرست زیر کتاب محتوای قابل‌خواندن و لینک داخلی صفحه است.
 */
export function CatalogPageView({ data, locale, crumbs }: { data: CatalogPageData; locale: Locale; crumbs?: { name: string; path: string }[] }) {
  const t = messages[locale];
  const pdfUrl = data.source.kind === 'pdf' ? data.source.url : null;
  // لینک و QR به نسخه پشتیبان روی فضای ابری می‌روند — QR چاپ‌شده روی پیش‌فاکتور حتی وقتی سایت پایین است باز شود
  const mirror = mirrorCatalogUrl(data.path);

  return (
    <>
      <JsonLd
        data={breadcrumbSchema([...(crumbs ?? [{ name: t.catalogs, path: '/catalogs' }]), { name: data.title, path: data.path }], locale)}
      />
      <PageHero label={t.label} title={data.title} description={data.description || undefined} />

      <section className="section-padding-sm">
        <div className="container-main">
          <CatalogFlipbook source={data.source} title={data.title} downloadUrl={pdfUrl} shareUrl={mirror ?? absoluteUrl(localizePath(data.path, locale))} />
          {t.persianFile && <p className="mt-3 text-xs text-[var(--muted-foreground)]">{t.persianFile}</p>}
          {mirror && (
            <a href={mirror} target="_blank" rel="noopener" className="tap mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[var(--accent-text)] hover:underline">
              <ShieldCheck className="w-4 h-4" />
              {t.backup}
            </a>
          )}

          {data.products.length > 0 && (
            <>
              <h2 className="mt-10 text-xl sm:text-2xl font-black flex items-center gap-3">
                <BookOpen className="w-6 h-6 text-[var(--accent-text)]" />
                {t.products}
              </h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.products.map((p) => (
                  <li key={p.path}>
                    <Link
                      href={p.path}
                      className="group flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3 hover:border-[var(--accent)] transition-colors"
                    >
                      <span className="relative w-16 h-16 shrink-0 rounded-xl overflow-hidden bg-[var(--muted)]">
                        {p.image && <Image src={p.image} alt={p.name} fill sizes="64px" className="object-cover" />}
                      </span>
                      <span className="flex-1 min-w-0 font-bold text-sm leading-6">{p.name}</span>
                      <ChevronLeft className="w-4 h-4 shrink-0 text-[var(--muted-foreground)] ltr:rotate-180" />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}

          <Link href="/catalogs" className="mt-8 inline-flex items-center gap-1.5 text-sm font-bold text-[var(--accent-text)] hover:underline">
            {t.allCatalogs}
            <ChevronLeft className="w-4 h-4 ltr:rotate-180" />
          </Link>
        </div>
      </section>
    </>
  );
}
