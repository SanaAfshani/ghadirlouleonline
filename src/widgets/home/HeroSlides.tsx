'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import type { HeroSlide } from '@/shared/lib/site-settings';
import { useLocale, useMessages } from '@/shared/i18n/LocaleProvider';
import { defineMessages, fill } from '@/shared/i18n/messages';
import { digits } from '@/shared/i18n/format';

const messages = defineMessages({
  fa: { slide: 'عکس {n} از {total}', prev: 'عکس قبلی', next: 'عکس بعدی', slides: 'عکس‌های بالای صفحه' },
  en: { slide: 'Photo {n} of {total}', prev: 'Previous photo', next: 'Next photo', slides: 'Header photos' },
});

/** مدت نمایش هر اسلاید — همان مدت پرشدن نوار پیشرفت (hero-progress در globals.css) */
const INTERVAL = 6000;
/** کمترین جابه‌جایی انگشت (پیکسل) که «کشیدن» حساب می‌شود */
const SWIPE_MIN = 50;

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * پس‌زمینه هرو: یک عکس ثابت یا اسلایدر محو‌شونده.
 *
 * عکس اول همان تصویر LCP صفحه است، پس دقیقاً مثل قبل preload و fetchPriority بالا می‌گیرد.
 * عکس‌های بعدی فقط وقتی به آن‌ها می‌رسیم رندر می‌شوند، پس سرِ بارگذاری اول با LCP رقابت نمی‌کنند.
 * با یک عکس، هیچ تایمر و هیچ لایه اضافه‌ای ساخته نمی‌شود و رفتار صفحه عیناً حالت قبل است.
 *
 * ناوبری به سبک «استوری»: نوار هر اسلاید در مدت نمایشش پر می‌شود و پایان همان انیمیشن اسلاید بعد را می‌آورد،
 * پس توقف (hover یا فوکوس روی کنترل‌ها) نوار و زمان‌بندی را با هم نگه می‌دارد. کنار نوارها شماره، توضیح عکس
 * (متن جایگزین همان اسلاید) و دکمه قبلی/بعدی است؛ در گوشی کشیدن انگشت روی هرو هم اسلاید را عوض می‌کند.
 * با «کاهش حرکت» نوار پر نمی‌شود و اسلاید خودکار عوض نمی‌شود؛ دکمه‌ها کار می‌کنند.
 */
export function HeroSlides({ slides, blurs = {} }: { slides: HeroSlide[]; blurs?: Record<string, string> }) {
  const [active, setActive] = useState(0);
  /**
   * بالاترین اسلایدی که تا حالا نشان داده شده. عکس‌های بعد از آن اصلاً رندر نمی‌شوند، پس سرِ
   * بارگذاری اول فقط عکس اولِ LCP دانلود می‌شود. عکس‌های دیده‌شده mount می‌مانند تا محوشدن
   * بین دو تصویر کار کند.
   */
  const [seen, setSeen] = useState(0);
  const [paused, setPaused] = useState(false);
  const controls = useRef<HTMLDivElement>(null);
  const locale = useLocale();
  const t = useMessages(messages);

  const total = slides.length;
  const many = total > 1;
  const go = (i: number) => {
    const next = (i + total) % total;
    setActive(next);
    setSeen((s) => Math.max(s, next));
  };

  // کشیدن انگشت روی کل هرو — در راست‌به‌چپ «بعدی» سمت چپ است، پس کشیدن به راست اسلاید بعد را می‌آورد
  useEffect(() => {
    const section = controls.current?.closest('section');
    if (!many || !section) return;
    let start: { x: number; y: number } | null = null;
    const onStart = (e: TouchEvent) => {
      const target = e.target as Element;
      start = target.closest('input, textarea, select') ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const onEnd = (e: TouchEvent) => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      start = null;
      if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      const delta = (document.documentElement.dir === 'rtl' ? dx > 0 : dx < 0) ? 1 : -1;
      setActive((a) => {
        const next = (a + delta + total) % total;
        setSeen((s) => Math.max(s, next));
        return next;
      });
    };
    section.addEventListener('touchstart', onStart, { passive: true });
    section.addEventListener('touchend', onEnd, { passive: true });
    return () => {
      section.removeEventListener('touchstart', onStart);
      section.removeEventListener('touchend', onEnd);
    };
  }, [many, total]);

  return (
    <>
      {slides.map((slide, i) => {
        const first = i === 0;
        if (i > seen) return null;
        const priority = first
          ? { preload: true, fetchPriority: 'high' as const }
          : { loading: 'lazy' as const };
        const fade = `-z-20 transition-opacity duration-700 motion-reduce:transition-none ${
          i === active ? 'opacity-100' : 'opacity-0'
        }`;
        // بزرگ‌نمایی آرام فقط روی اسلاید فعال؛ با عوض‌شدن key انیمیشن از اول شروع می‌شود
        const motion = i === active ? 'hero-kenburns' : 'scale-[1.06]';

        // contain: کل عکس دیده می‌شود، و جای خالی دو طرفش با نسخه بزرگ و محوِ همان عکس پر
        // می‌شود تا به‌جای نوار خالی، ادامه رنگی خود تصویر باشد.
        return (
          <Fragment key={`${i}-${slide.image}`}>
            {slide.fit === 'contain' && (
              <Image
                src={slide.image}
                alt=""
                aria-hidden
                fill
                loading="lazy"
                quality={40}
                sizes="100vw"
                className={`object-cover scale-110 blur-2xl brightness-75 ${fade}`}
              />
            )}
            <Image
              src={slide.image}
              alt={slide.alt}
              fill
              {...priority}
              {...(blurs[slide.image] && { placeholder: 'blur' as const, blurDataURL: blurs[slide.image] })}
              quality={95}
              sizes="100vw"
              style={slide.fit === 'contain' ? undefined : { objectPosition: `${slide.focusX}% ${slide.focusY}%` }}
              className={`${slide.fit === 'contain' ? 'object-contain' : 'object-cover'} ${motion} ${fade}`}
            />
          </Fragment>
        );
      })}

      {many && (
        <div ref={controls} className="absolute inset-x-0 bottom-14 lg:bottom-16 z-10">
          <div
            role="group"
            aria-label={t.slides}
            className="container-main flex items-center gap-3"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
          >
            {/* شماره، نوارها و توضیح عکس در یک قرص شیشه‌ای — روی هر عکسی خوانا */}
            <div className="flex min-w-0 flex-1 sm:flex-none sm:w-[34rem] max-w-full items-center gap-3 h-11 ps-4 pe-3 rounded-full border border-white/15 bg-[rgba(15,23,42,0.5)] backdrop-blur-md">
              <span className="shrink-0 text-xs font-bold text-white/90 num tabular-nums" aria-hidden>
                <span className="text-sm font-black text-white">{digits(pad(active + 1), locale)}</span>
                <span className="mx-1 text-white/50">/</span>
                {digits(pad(total), locale)}
              </span>

              <div className="flex min-w-0 flex-1 items-center gap-1">
                {slides.map((slide, i) => (
                  <button
                    key={`${i}-${slide.image}`}
                    type="button"
                    onClick={() => go(i)}
                    aria-label={fill(t.slide, { n: i + 1, total })}
                    aria-current={i === active}
                    // ناحیه لمس ۴۴ پیکسل ارتفاع؛ خود نوار ۴ پیکسل
                    className="group h-11 min-w-0 flex-1 grid items-center"
                  >
                    <span className="block h-1 overflow-hidden rounded-full bg-white/25 transition-colors group-hover:bg-white/40">
                      {i < active && <span className="block h-full w-full bg-white/80" />}
                      {i === active && (
                        <span
                          key={active}
                          onAnimationEnd={() => go(active + 1)}
                          style={{ animationDuration: `${INTERVAL}ms`, animationPlayState: paused ? 'paused' : 'running' }}
                          className="hero-progress block h-full w-full bg-[var(--accent)] ltr:origin-left rtl:origin-right"
                        />
                      )}
                    </span>
                  </button>
                ))}
              </div>

              {slides[active].alt && (
                <p className="hidden md:flex min-w-0 max-w-[45%] items-center gap-1.5 ps-3 border-s border-white/15 text-xs text-white/85">
                  <MapPin className="w-3.5 h-3.5 shrink-0 text-[var(--accent-text)]" aria-hidden />
                  <span className="truncate">{slides[active].alt}</span>
                </p>
              )}
            </div>

            <div className="flex shrink-0 gap-1.5">
              <button
                type="button"
                onClick={() => go(active - 1)}
                aria-label={t.prev}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-white/20 bg-white/10 backdrop-blur-md text-white grid place-items-center transition-colors hover:bg-white/25"
              >
                <ChevronRight className="w-5 h-5 ltr:rotate-180" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => go(active + 1)}
                aria-label={t.next}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-white/20 bg-white/10 backdrop-blur-md text-white grid place-items-center transition-colors hover:bg-white/25"
              >
                <ChevronLeft className="w-5 h-5 ltr:rotate-180" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
