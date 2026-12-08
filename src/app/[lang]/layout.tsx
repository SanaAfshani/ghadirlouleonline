import type { Metadata } from 'next';
import { siteConfig } from '@/shared/config/site';
import { getSiteSettingsMap } from '@/shared/lib/data';
import { mergeSiteSettings } from '@/shared/lib/site-settings';
import { localeDir, locales, ogLocale } from '@/shared/i18n/config';
import { resolveLocale } from '@/shared/i18n/server';
import { LocaleProvider } from '@/shared/i18n/LocaleProvider';
import { RootDocument } from '@/shared/ui/RootDocument';
import { iconMetadata } from '@/shared/lib/site-icon';
import { SectionLocator } from '@/shared/ui/SectionLocator';
import { ClarityScript } from '@/shared/ui/ClarityScript';
import { parseClarityId } from '@/shared/lib/clarity';

type Props = { params: Promise<{ lang: string }> };

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

/** کد تایید Search Console از پنل «مرکز سئو» (یا متغیر محیطی) در <head> همه صفحات قرار می‌گیرد */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const raw = await getSiteSettingsMap();
  const settings = mergeSiteSettings(raw, locale);
  const google = raw.google_site_verification || process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;

  return {
    title: {
      default: `${settings.heroTitle} | ${settings.siteName}`,
      template: `%s | ${settings.siteName}`,
    },
    description: settings.siteDescription,
    keywords: locale === 'fa' ? siteConfig.keywords : undefined,
    authors: [{ name: settings.siteName }],
    metadataBase: new URL(siteConfig.url),
    // canonical اینجا تعریف نمی‌شود: به همه صفحه‌های بدون canonical ارث می‌رسید و آن‌ها را «نسخه دیگر صفحه اصلی» معرفی می‌کرد.
    // هر صفحه canonical خودش را می‌گذارد (صفحه اصلی هم).
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, 'max-image-preview': 'large' },
    },
    // title و description شبکه‌های اجتماعی عمداً اینجا نیست: Next.js فقط وقتی og:title و twitter:title را از
    // عنوان و توضیحات خود صفحه پر می‌کند که لایه بالاتر آن‌ها را تعیین نکرده باشد. قبلاً همه صفحه‌های بدون
    // openGraph اختصاصی (محصولات، وبلاگ، تماس، درباره ما، سوالات متداول) عنوان صفحه اصلی را می‌گرفتند.
    openGraph: {
      type: 'website',
      locale: ogLocale[locale],
      alternateLocale: locales.filter((l) => l !== locale).map((l) => ogLocale[l]),
      siteName: settings.siteName,
    },
    twitter: {
      card: 'summary_large_image',
    },
    applicationName: settings.siteName,
    publisher: settings.siteName,
    creator: settings.siteName,
    category: 'business',
    icons: iconMetadata(settings.iconVersion),
    // شماره تلفن‌ها خودمان لینک شده‌اند؛ تشخیص خودکار مرورگر باعث hydration mismatch می‌شود
    formatDetection: { telephone: false, address: false, email: false },
    ...(google ? { verification: { google } } : {}),
  };
}

export default async function LocaleLayout({ children, params }: Props & { children: React.ReactNode }) {
  const locale = await resolveLocale(params);
  const raw = await getSiteSettingsMap();
  // کد Clarity فقط روی سایت عمومی؛ پنل ادمین root layout جدا دارد و ردیابی نمی‌شود
  const clarityId = parseClarityId(raw.clarity_project_id || process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID || '');
  return (
    <RootDocument lang={locale} dir={localeDir[locale]}>
      <LocaleProvider locale={locale}>
        {children}
        <SectionLocator />
      </LocaleProvider>
      {clarityId && <ClarityScript projectId={clarityId} />}
    </RootDocument>
  );
}
