'use client';

import { useState } from 'react';
import { ChevronDown, ChevronLeft, Factory, Headphones, Search, ShieldCheck, Truck, type LucideIcon } from 'lucide-react';
import { useSiteSettings } from '@/shared/providers/SiteSettingsProvider';
import { Link } from '@/shared/i18n/Link';
import { useLocalizedRouter, useMessages } from '@/shared/i18n/LocaleProvider';
import { defineMessages } from '@/shared/i18n/messages';
import type { ContentOf } from '@/shared/content/types';
import type { homeHero } from '@/shared/content/pages/home';
import { useConsult } from '@/features/consult/ConsultProvider';
import { HeroBoard } from '@/features/prices/HeroBoard';
import { HeroSlides } from '@/widgets/home/HeroSlides';
import type { NavCategory } from '@/shared/lib/data';
import type { PriceBoard } from '@/shared/lib/price-board-types';

const messages = defineMessages({
  fa: { searchLabel: 'جستجوی محصول', toPrices: 'رفتن به قیمت روز' },
  en: { searchLabel: 'Search products', toPrices: 'Go to today’s prices' },
});

/** آیکن هر مزیت بر اساس شناسه آن؛ مزیت تازه پنل آیکن پیش‌فرض می‌گیرد */
const HIGHLIGHT_ICONS: Record<string, LucideIcon> = { warehouse: Factory, direct: ShieldCheck, delivery: Truck };

/**
 * بخش اول صفحه بدون انیمیشن ورود: قبلاً متن، جستجو و تابلوی قیمت با opacity صفر رندر می‌شدند و تا اجرای
 * جاوااسکریپت دیده نمی‌شدند — روی موبایل با اینترنت کند چند ثانیه صفحه خالی (Speed Index و LCP بد).
 */
export function HeroSection({
  categories,
  board,
  content,
  blurs,
}: {
  categories: NavCategory[];
  board: PriceBoard;
  content: ContentOf<typeof homeHero>;
  /** پیش‌نمایش محو هر عکس اسلایدر (آدرس ← data URL) — shared/lib/image-blur */
  blurs: Record<string, string>;
}) {
  const { heroTitle, heroSubtitle, heroSlides, legalName } = useSiteSettings();
  const { open } = useConsult();
  const router = useLocalizedRouter();
  const t = useMessages(messages);
  const [q, setQ] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <section className="relative isolate overflow-hidden bg-[var(--ink)] text-white">
      {/*
        عکس‌های واقعی حیاط کارخانه از پنل «اسلایدر هرو» می‌آیند؛ تابلوی «قدیر لوله پاسارگاد» خودش داخل
        قاب است، پس هیچ ترکیب‌سازی روی عکس انجام نمی‌شود. نقطه کانونی هر عکس جدا ذخیره می‌شود چون
        قاب هرو در هر عرضی جور دیگری بریده می‌شود. تا وقتی چیزی تنظیم نشده، همان عکس ثابت فعلی می‌ماند.
      */}
      <HeroSlides slides={heroSlides} blurs={blurs} />
      {/* پوشش فقط پشت متن: موبایل یکنواخت (متن کل عرض را می‌گیرد)، دسکتاپ از سمت متن (شروع خط) تیره به سمت دیگر تقریباً شفاف */}
      <div className="absolute inset-0 -z-10 max-lg:bg-[rgba(15,23,42,0.5)] lg:ltr:bg-[linear-gradient(90deg,rgba(15,23,42,0.84)_0%,rgba(15,23,42,0.7)_35%,rgba(15,23,42,0.45)_58%,rgba(15,23,42,0.15)_80%,rgba(15,23,42,0.05)_100%)] lg:rtl:bg-[linear-gradient(270deg,rgba(15,23,42,0.84)_0%,rgba(15,23,42,0.7)_35%,rgba(15,23,42,0.45)_58%,rgba(15,23,42,0.15)_80%,rgba(15,23,42,0.05)_100%)]" />
      <div className="absolute inset-x-0 bottom-0 h-28 -z-10 bg-gradient-to-t from-[var(--ink)]/80 to-transparent" />

      <div className="container-main grid grid-cols-1 lg:grid-cols-[1fr_470px] items-center gap-8 lg:gap-14 pt-8 pb-28 sm:pt-12 lg:pt-20 lg:pb-36">
        <div className="min-w-0 text-legible">
          {/* جایگاه اصلی برند — اولین چیزی که دیده می‌شود؛ به پیام رسمی نمایندگی می‌رود */}
          <Link
            href="/official-representative"
            className="group inline-flex items-center gap-3 rounded-2xl border border-[var(--accent)]/60 bg-[rgba(15,23,42,0.6)] backdrop-blur-md p-1.5 pe-4 shadow-[0_12px_32px_-12px_rgba(37,99,235,0.55)] transition-colors hover:border-[var(--accent)]"
          >
            <span className="relative grid place-items-center w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] shrink-0">
              <ShieldCheck className="w-6 h-6" aria-hidden />
              <span aria-hidden className="absolute -inset-1 rounded-[0.9rem] border border-[var(--accent)]/50 animate-pulse" />
            </span>
            <strong className="leading-tight text-start">
              <span className="block text-[11px] sm:text-xs font-bold text-[var(--accent-text)]">{content.badgeLabel}</span>
              <span className="block mt-0.5 text-base sm:text-lg font-black text-white">{legalName}</span>
            </strong>
            <span className="hidden sm:flex items-center gap-1.5 ms-1 ps-3 border-s border-white/15 text-[11px] font-bold text-slate-200">
              {content.badgeCodes.map((code) => (
                <span key={code.id} dir="ltr" className="h-6 px-2 rounded-md bg-white/10 grid place-items-center">{code.text}</span>
              ))}
              <ChevronLeft className="w-4 h-4 text-[var(--accent-text)] transition-transform ltr:rotate-180 group-hover:-translate-x-0.5 ltr:group-hover:translate-x-0.5" aria-hidden />
            </span>
          </Link>
          <h1
            className="mt-5 text-[1.85rem] leading-[1.4] sm:text-[2.6rem] lg:text-[3.1rem] lg:leading-[1.3] font-black tracking-tight text-white"
          >
            {heroTitle}
          </h1>
          <p className="mt-4 text-[15px] sm:text-lg leading-8 text-white/90 max-w-xl">
            {heroSubtitle}
          </p>

          <form onSubmit={submit} className="mt-7 relative max-w-xl">
            <Search className="absolute start-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={content.searchPlaceholder}
              enterKeyHint="search"
              aria-label={t.searchLabel}
              className="w-full h-14 rounded-2xl bg-white text-[var(--ink)] placeholder:text-slate-400 ps-12 pe-28 shadow-2xl"
            />
            <button type="submit" className="absolute end-1.5 top-1.5 bottom-1.5 px-5 rounded-xl bg-[var(--ink)] text-white font-bold text-sm">
              {content.searchButton}
            </button>
          </form>

          {/*
            موبایل: نوار گردشی بی‌پایان (لیست دوبار تکرار شده و نصف عرضش جابه‌جا می‌شود).
            keyframe به سمت راست حرکت می‌کند و فقط وقتی ردیف از راست شروع شود جای خالی نمی‌ماند؛ پس در انگلیسی هم ردیف rtl چیده می‌شود.
          */}
          <div className="sm:hidden mt-4 -mx-4 overflow-hidden motion-reduce:overflow-x-auto [mask-image:linear-gradient(to_left,transparent,black_6%,black_94%,transparent)]">
            <div className="flex w-max ltr:[direction:rtl] animate-[hero-marquee_28s_linear_infinite] motion-reduce:animate-none active:[animation-play-state:paused]">
              {[...categories, ...categories].map((c, i) => {
                const copy = i >= categories.length;
                return (
                  <Link
                    key={`${c.slug}-${i}`}
                    href={`/products/${c.slug}`}
                    aria-hidden={copy || undefined}
                    tabIndex={copy ? -1 : undefined}
                    className="me-2 h-9 px-3.5 rounded-lg border border-white/25 bg-black/30 backdrop-blur-sm text-[13px] text-white flex items-center whitespace-nowrap"
                  >
                    {c.name}
                  </Link>
                );
              })}
            </div>
          </div>
          <div className="hidden sm:flex flex-wrap gap-2 mt-4">
            {categories.slice(0, 6).map((c) => (
              <Link key={c.slug} href={`/products/${c.slug}`} className="h-9 px-3.5 rounded-lg border border-white/25 bg-black/30 backdrop-blur-sm text-[13px] text-white flex items-center hover:bg-white hover:text-[var(--ink)] transition-colors">
                {c.name}
              </Link>
            ))}
          </div>

          <ul className="mt-8 hidden sm:flex flex-wrap gap-x-7 gap-y-3 text-sm text-white/90">
            {content.highlights.map(({ id, text }) => {
              const Icon = HIGHLIGHT_ICONS[id] ?? ShieldCheck;
              return (
                <li key={id} className="flex items-center gap-2"><Icon className="w-4.5 h-4.5 text-[var(--accent-text)]" />{text}</li>
              );
            })}
          </ul>
        </div>

        <div className="min-w-0">
          {/* تابلو صاف و تخت می‌ماند (متن روی سطح سه‌بعدی تار رندر می‌شد)؛ فقط یک خط نور آرام دور لبه‌اش می‌چرخد */}
          <div className="border-beam rounded-[var(--radius-panel)]">
            <HeroBoard initial={board} />
          </div>
          <button onClick={() => open()} className="mt-3 w-full h-12 rounded-2xl border border-white/15 bg-white/5 backdrop-blur text-sm font-bold flex items-center justify-center gap-2 hover:bg-white/10 transition-colors">
            <Headphones className="w-4.5 h-4.5 text-[var(--accent-text)]" />
            {content.consultButton}
          </button>
        </div>
      </div>

      {/* لبه منحنی پایین — هم‌رنگ پس‌زمینه بخش بعد (قیمت روز) */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 -bottom-px leading-[0] text-[var(--card)]">
        <svg viewBox="0 0 1351 52.39" preserveAspectRatio="none" fill="currentColor" className="hidden sm:block w-full h-11 lg:h-[52px]">
          <path d="M709.5,11.22h0a57.13,57.13,0,0,0-68,0h0a140.24,140.24,0,0,1-86.18,27.5C347.74,34.67,161.05,20.57,0,2.75V52.39H1351V2.75c-161.19,17.84-347.64,31.94-555.32,36A140.24,140.24,0,0,1,709.5,11.22Z" />
        </svg>
        <svg viewBox="0 0 711.85 52.39" preserveAspectRatio="none" fill="currentColor" className="sm:hidden w-full h-9">
          <path d="M389.93,11.23l0,0a57.11,57.11,0,0,0-68,0h0A126.87,126.87,0,0,1,237.75,35.8,1738.72,1738.72,0,0,1,0,2.75V52.39H711.85V2.75A1736.55,1736.55,0,0,1,474.12,35.81,126.79,126.79,0,0,1,389.93,11.23Z" />
        </svg>
      </div>
      <a
        href="#prices"
        aria-label={t.toPrices}
        className="absolute bottom-0 lg:bottom-1 left-1/2 -translate-x-1/2 grid place-items-center w-11 h-11 text-[var(--accent)] motion-safe:animate-bounce"
      >
        <ChevronDown className="w-5 h-5" strokeWidth={3} />
      </a>
    </section>
  );
}
