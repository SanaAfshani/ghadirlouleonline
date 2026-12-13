/** تابلوی قیمت دارد؛ کوتاه نگه داشته می‌شود. جدول سمت کلاینت هر ۵ ثانیه خودش تازه می‌شود. */
export const revalidate = 300;

import type { Metadata } from 'next';
import { HeroSection } from '@/widgets/home/HeroSection';
import { Reveal } from '@/shared/ui/Reveal';
import { LatestPrices } from '@/widgets/home/LatestPrices';
import { ProductLinesSection } from '@/widgets/home/ProductLinesSection';
import { ServicesSection } from '@/widgets/home/ServicesSection';
import { FactorySection } from '@/widgets/home/FactorySection';
import { BlogPreview } from '@/widgets/home/BlogPreview';
import { TrustSection } from '@/widgets/home/TrustSection';
import { localizeProject } from '@/features/projects/localize';
import { SeoContent } from '@/widgets/home/SeoContent';
import {
  getNavCategories,
  getPublishedBlogPosts,
  getPublishedProjects,
  getPublishedTestimonials,
  getSiteSettingsMap,
} from '@/shared/lib/data';
import { mergeSiteSettings } from '@/shared/lib/site-settings';
import { getPriceBoard } from '@/shared/lib/price-board';
import { localizeRecord } from '@/shared/lib/translations';
import { JsonLd } from '@/shared/ui/JsonLd';
import { absoluteUrl, localBusinessSchema, organizationSchema, websiteSchema } from '@/shared/lib/seo';
import { localizePath } from '@/shared/i18n/config';
import { localeAlternates, resolveLocale } from '@/shared/i18n/server';
import { getSection } from '@/shared/content/server';
import { homeBlog, homeFactory, homeHero, homePrices, homeProductLines, homeSeo, homeServices, homeTrust } from '@/shared/content/pages/home';
import { ogImage } from '@/shared/lib/og-image';
import { blurDataUrls } from '@/shared/lib/image-blur';

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const [seo, raw] = await Promise.all([getSection(homeSeo, locale), getSiteSettingsMap()]);
  const settings = mergeSiteSettings(raw, locale);
  return {
    // absolute: وگرنه قالب «%s | نام سایت» لایه روت نام سایت را دوباره اضافه می‌کند
    title: { absolute: seo.metaTitle },
    description: seo.metaDescription,
    ...localeAlternates('/', locale),
    openGraph: {
      title: seo.metaTitle,
      description: seo.metaDescription,
      url: absoluteUrl(localizePath('/', locale)),
      type: 'website',
      // openGraph صفحه جایگزین openGraph روت می‌شود و تصویر opengraph-image.tsx را با خودش می‌برد
      images: ogImage(settings.siteName, locale),
    },
  };
}

export default async function HomePage({ params }: Props) {
  const locale = await resolveLocale(params);
  const [categories, board, posts, rawSettings, hero, prices, productLines, services, blog, factory, trust, projects, testimonials] = await Promise.all([
    getNavCategories(locale),
    getPriceBoard(locale),
    // «آخرین مقالات»: کاتالوگ‌های PDF ویژه خردادماه وگرنه همیشه این سه جا را می‌گرفتند.
    // چند تا بیشتر تا در /en بعد از کنار گذاشتن ترجمه‌نشده‌ها سه مقاله بماند
    getPublishedBlogPosts({ limit: 12, newest: true }),
    getSiteSettingsMap(),
    getSection(homeHero, locale),
    getSection(homePrices, locale),
    getSection(homeProductLines, locale),
    getSection(homeServices, locale),
    getSection(homeBlog, locale),
    getSection(homeFactory, locale),
    getSection(homeTrust, locale),
    getPublishedProjects(),
    getPublishedTestimonials(),
  ]);
  const settings = mergeSiteSettings(rawSettings, locale);
  // کارت پروژه بدون عکس خالی می‌ماند؛ ویژه‌ها از getPublishedProjects اول می‌آیند
  const trustProjects = projects.filter((p) => p.images.length > 0).slice(0, 3).map((p) => localizeProject(p, locale));
  // نظر ترجمه‌نشده در /en متن فارسی می‌داد — فقط ترجمه‌شده‌ها
  const trustTestimonials = testimonials
    .map((t) => localizeRecord(t, locale, 'content'))
    .filter((t) => t.translated)
    .slice(0, 3);
  // مقاله ترجمه‌نشده در /en عنوان فارسی نشان می‌داد — مثل نظرها فقط ترجمه‌شده‌ها
  const latestPosts = posts
    .map((post) => localizeRecord(post, locale, 'title'))
    .filter((post) => post.translated)
    .slice(0, 3);
  // پیش‌نمایش محو عکس‌های اسلایدر داخل HTML — هرو تا رسیدن عکس اصلی تیره و خالی نمی‌ماند
  const heroBlurs = await blurDataUrls(settings.heroSlides.map((slide) => slide.image));

  return (
    <>
      <JsonLd data={organizationSchema(settings)} />
      <JsonLd data={localBusinessSchema(settings)} />
      <JsonLd data={websiteSchema(settings)} />
      <HeroSection categories={categories} board={board} content={hero} blurs={heroBlurs} />
      {/* قیمت‌ها بدون انیمیشن ورود (محوشدن) — همیشه واضح */}
      <LatestPrices board={board} content={prices} />
      <ProductLinesSection categories={categories} content={productLines} locale={locale} />
      {/* خدمات انیمیشن ورود خودش را دارد، پس Reveal نمی‌گیرد */}
      <ServicesSection content={services} />
      <Reveal>
        <TrustSection projects={trustProjects} testimonials={trustTestimonials} content={trust} locale={locale} />
      </Reveal>
      <Reveal>
        <BlogPreview posts={latestPosts} content={blog} locale={locale} />
      </Reveal>
      <Reveal>
        <FactorySection
          content={factory}
          locale={locale}
          exclusiveTitle={settings.exclusiveTitle}
          address={settings.address}
          factoryAddress={settings.factoryAddress}
          companyPhones={settings.companyPhones}
          mapUrl={settings.mapUrl}
          certificates={settings.certificates}
        />
      </Reveal>
      <Reveal>
        <SeoContent html={settings.homeSeoContent} />
      </Reveal>
    </>
  );
}
