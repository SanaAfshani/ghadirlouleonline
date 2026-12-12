import { cache } from 'react';
import { prisma } from '@/shared/lib/prisma';
import { getSiteSettingsMap } from '@/shared/lib/site-settings-store';
import { getMarketStatus, parseMarketConfig, type MarketStatus } from '@/shared/lib/market';
import type { PriceBoard } from '@/shared/lib/price-board-types';
import { categoryRank, productRank } from '@/shared/lib/catalog';
import { siteConfig } from '@/shared/config/site';
import { localizeRecord } from '@/shared/lib/translations';
import { defaultLocale, type Locale } from '@/shared/i18n/config';

export * from '@/shared/lib/price-board-types';

/**
 * قیمت قدیمی‌تر از این، دیگر نمایش داده نمی‌شود.
 * تا این مدت، عدد با برچسب «آخرین قیمت ثبت‌شده» و تاریخش می‌آید (isPriceFresh در price-board-types)؛
 * قبلاً ۷ روز بود و یک هفته به‌روز نشدن قیمت، کل تابلو را «استعلام» می‌کرد.
 */
const STALE_AFTER_DAYS = 30;
const isFresh = (changedAt: Date, now: number) =>
  now - changedAt.getTime() < STALE_AFTER_DAYS * 24 * 60 * 60 * 1000;

/**
 * ردیف تنظیمات «تأیید قیمت امروز»: ادمین در تابلو تأیید می‌کند قیمت‌های فعلی همان قیمت امروز است.
 * تازگی قیمت با تغییر عدد سنجیده می‌شد؛ قیمتی که چند روز عوض نشده ولی هنوز درست است «آخرین قیمت ثبت‌شده»
 * نمایش داده می‌شد و Product schema از همه صفحه‌های محصول می‌افتاد.
 */
export const PRICES_CONFIRMED_KEY = 'prices_confirmed_at';

/** null وقتی تأییدی ثبت نشده یا مقدار خراب است */
export function parsePricesConfirmedAt(settings: Record<string, string>): Date | null {
  const time = Date.parse(settings[PRICES_CONFIRMED_KEY] ?? '');
  return Number.isNaN(time) ? null : new Date(time);
}

/** قیمت از آخرین تغییر عددش یا آخرین تأیید تابلو معتبر است، هر کدام تازه‌تر */
const validFrom = (changedAt: Date, confirmedAt: Date | null) =>
  confirmedAt && confirmedAt > changedAt ? confirmedAt : changedAt;

export const getMarketNow = cache(async (): Promise<MarketStatus> => {
  return getMarketStatus(parseMarketConfig(await getSiteSettingsMap()));
});

/** نسخه ارزان برای polling: بدون خواندن همه ردیف‌ها */
export async function getBoardVersion(): Promise<string> {
  const [market, agg, settings] = await Promise.all([
    getMarketNow(),
    prisma.priceItem.aggregate({ _max: { updatedAt: true }, _count: { _all: true } }),
    getSiteSettingsMap(),
  ]);
  const confirmedAt = parsePricesConfirmedAt(settings)?.getTime() ?? 0;
  return `${agg._max.updatedAt?.getTime() ?? 0}.${agg._count._all}.${market.open ? 1 : 0}.${market.mode}.${confirmedAt}`;
}

/** تابلو به زبان صفحه: نام دسته/محصول و عنوان، مشخصات و توضیح ردیف از ستون translations؛ ترجمه‌نشده فارسی می‌ماند */
export const getPriceBoard = cache(async (locale: Locale = defaultLocale): Promise<PriceBoard> => {
  const [market, products, version, settings] = await Promise.all([
    getMarketNow(),
    prisma.product.findMany({
      // فقط دسته‌های فعال — قیمت دسته‌های «به زودی» حتی در API زنده هم بیرون نمی‌رود
      where: {
        published: true,
        // محصولِ «فقط استعلام قیمت» هیچ ردیفی در تابلو نمی‌گذارد؛ ردیف‌هایش در دیتابیس می‌مانند
        quoteOnly: false,
        category: { published: true, slug: { notIn: [...siteConfig.comingSoonCategorySlugs] } },
        priceItems: { some: {} },
      },
      select: {
        id: true,
        slug: true,
        name: true,
        translations: true,
        category: { select: { slug: true, name: true, order: true, translations: true } },
        priceItems: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
      },
    }),
    getBoardVersion(),
    getSiteSettingsMap(),
  ]);

  const now = Date.now();
  const confirmedAt = parsePricesConfirmedAt(settings);
  // مرتب‌سازی با نام فارسی (پیش از ترجمه) تا ترتیب تابلو در هر دو زبان یکی باشد
  const lines = products
    .sort((a, b) => categoryRank(a.category.slug) - categoryRank(b.category.slug) || a.category.order - b.category.order || productRank(a.slug) - productRank(b.slug) || a.name.localeCompare(b.name, 'fa'))
    .map((p) => ({
      productId: p.id,
      productSlug: p.slug,
      productName: localizeRecord(p, locale, 'name').name,
      categorySlug: p.category.slug,
      categoryName: localizeRecord(p.category, locale, 'name').name,
      href: `/products/${p.category.slug}/${p.slug}`,
      items: p.priceItems.map((raw) => localizeRecord(raw, locale, 'title')).map((i) => ({
        id: i.id,
        title: i.title,
        size: i.size,
        grade: i.grade,
        spec: i.spec,
        dimensions: i.dimensions,
        // بیرون از ساعت فروش هم عدد می‌رود، ولی به‌عنوان «آخرین قیمت ثبت‌شده» با تاریخش،
        // نه قیمت قطعی امروز (برچسبش در LivePriceTable).
        //
        // قبلاً اینجا null می‌شد و نتیجه‌اش این بود که بیشتر ساعات شبانه‌روز صفحه قیمت هیچ عددی
        // نداشت — همان صفحه‌ای که کل سئوی سایت رویش بنا شده. خزنده گوگل ساعت کاری نمی‌شناسد و
        // نسخه‌ای که ایندکس می‌کرد بی‌قیمت بود. رقبا هم قیمت لحظه‌ای نمی‌دهند؛ قیمت تاریخ‌دار
        // می‌دهند («قیمت ۲ آبان» در عنوانشان).
        //
        // قیمت کهنه اطلاعات نیست، گمراهی است: اگر از STALE_AFTER_DAYS قدیمی‌تر باشد پنهان می‌شود —
        // در ساعت فروش هم؛ وگرنه عدد یک ماه پیش به‌عنوان قیمت امروز دیده می‌شد.
        price: isFresh(validFrom(i.priceChangedAt, confirmedAt), now) ? i.price : null,
        // درصد تغییر فقط وقتی معنا دارد که قیمت زنده باشد
        previousPrice: market.open ? i.previousPrice : null,
        note: i.note,
        priceChangedAt: i.priceChangedAt.toISOString(),
        priceValidAt: validFrom(i.priceChangedAt, confirmedAt).toISOString(),
      })),
    }));

  return { market, version, locale, lines };
});
