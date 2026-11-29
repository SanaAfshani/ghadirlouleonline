'use client';

import { Children, useEffect, useRef, type ReactNode } from 'react';

/** بخش زیرین وقتی کامل پوشیده شد چقدر کوچک و تیره شود (گردی گوشه‌ها در globals.css) */
const MIN_SCALE = 0.92;
const MAX_SHADE = 0.5;

/**
 * بخش‌های صفحه که با اسکرول مثل کارت روی هم می‌آیند (کلاس‌های stack-item در globals.css).
 *
 * هر بخش sticky است. top را خودمان حساب می‌کنیم: بخش کوتاه‌تر از صفحه زیر هدر می‌چسبد؛ بخش بلندتر فقط
 * وقتی پایینش به پایین صفحه رسید (top منفی)، تا هیچ قسمتی از محتوایش زیر بخش بعدی پنهان نماند.
 *
 * میزان «پوشیده‌شدن» از موقعیت بخش بعدی حساب می‌شود، نه خود بخش: بخش sticky روی صفحه جابه‌جا نمی‌شود
 * (useScroll فریمر همین‌جا همیشه صفر می‌داد). یک شنونده اسکرول برای همه بخش‌ها، با requestAnimationFrame،
 * و مقدارها مستقیم روی style — بدون رندر React.
 *
 * فقط برای صفحه‌های بخش‌بخش (صفحه اصلی، درباره، خدمات) — صفحه‌های محتوایی و کارخانه sticky و لایت‌باکس خودشان را دارند.
 * با «کاهش حرکت» بخش‌ها عادی پشت هم می‌آیند (globals.css).
 */
export function StackedSections({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stack = ref.current;
    if (!stack) return;
    // «کاهش حرکت» را زنده دنبال می‌کنیم: اگر کاربر وسط بازدید آن را روشن/خاموش کند، پشته هم خاموش/روشن می‌شود
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    let stop: (() => void) | null = null;
    const apply = () => {
      stop?.();
      stop = media.matches ? null : start(stack);
    };
    apply();
    media.addEventListener('change', apply);
    return () => {
      media.removeEventListener('change', apply);
      stop?.();
    };
  }, []);

  return (
    <div ref={ref} className="stack">
      {Children.toArray(children).map((child, i) => (
        <div key={i} className="stack-item">
          <div className="stack-item__inner">
            {child}
            <span aria-hidden className="stack-item__shade" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** پشته را راه می‌اندازد؛ تابع برگشتی شنونده‌ها را برمی‌دارد و استایل‌های نوشته‌شده را پاک می‌کند */
function start(stack: HTMLElement): () => void {
  const items = [...stack.children] as HTMLElement[];
  const main = stack.closest('main');
  let headerOffset = 0;
  let frame = 0;

  const layout = () => {
    headerOffset = main ? parseFloat(getComputedStyle(main).paddingTop) || 0 : 0;
    for (const item of items) item.style.top = `${Math.min(headerOffset, window.innerHeight - item.offsetHeight)}px`;
    paint();
  };

  /**
   * اول همه موقعیت‌ها خوانده، بعد همه استایل‌ها نوشته می‌شوند — خواندن بعد از هر نوشتن، مرورگر را هر فریم
   * چند بار مجبور به محاسبه دوباره استایل می‌کرد.
   * فقط transform و opacity عوض می‌شوند و data-covered لایه جدای GPU را روشن می‌کند (globals.css)، پس اسکرول
   * بخش بزرگ هرو با اسلایدر و انیمیشن‌هایش را دوباره نقاشی نمی‌کند؛ گردی گوشه یک بار با transition می‌آید.
   */
  const paint = () => {
    frame = 0;
    const vh = window.innerHeight;
    const progress = items.map((_, i) => {
      const next = items[i + 1];
      return next ? Math.min(1, Math.max(0, (vh - next.getBoundingClientRect().top) / (vh - headerOffset))) : 0;
    });
    items.forEach((item, i) => {
      const inner = item.firstElementChild as HTMLElement | null;
      const shade = inner?.lastElementChild as HTMLElement | null;
      if (!inner || !shade) return;
      const p = progress[i];
      // صفر یعنی هیچ transformی نماند — عنصر با transform ظرف position:fixed فرزندانش می‌شد
      inner.style.transform = p > 0 ? `scale(${1 - (1 - MIN_SCALE) * p})` : '';
      shade.style.opacity = String(p * MAX_SHADE);
      item.toggleAttribute('data-covered', p > 0);
    });
  };

  const onScroll = () => {
    if (!frame) frame = requestAnimationFrame(paint);
  };

  /**
   * فوکوس کیبورد روی عنصری در بخشِ پوشیده‌شده (WCAG 2.4.11): صفحه به جایی می‌رود که آن بخش کامل
   * بیرون است و عنصر زیر هدر دیده می‌شود. inert نمی‌گذاریم چون Shift+Tab آن‌وقت از کل بخش‌های قبلی می‌پرید.
   */
  const onFocus = (e: FocusEvent) => {
    const target = e.target as HTMLElement;
    const index = items.findIndex((item) => item.contains(target));
    const next = items[index + 1];
    if (index < 0 || !next || next.getBoundingClientRect().top >= window.innerHeight) return;
    const item = items[index];
    const inner = item.firstElementChild as HTMLElement;
    const scale = inner.getBoundingClientRect().height / inner.offsetHeight || 1;
    const offsetInItem = (target.getBoundingClientRect().top - inner.getBoundingClientRect().top) / scale;
    // جای بخش در جریان عادی صفحه = بالای پشته + ارتفاع بخش‌های قبلی (sticky این را عوض نمی‌کند)
    const flowTop = stack.getBoundingClientRect().top + window.scrollY + items.slice(0, index).reduce((sum, el) => sum + el.offsetHeight, 0);
    const top = Math.min(flowTop + offsetInItem - headerOffset - 24, flowTop + item.offsetHeight - window.innerHeight);
    window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
  };

  layout();
  const observer = new ResizeObserver(layout);
  items.forEach((item) => observer.observe(item));
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', layout);
  stack.addEventListener('focusin', onFocus);
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', layout);
    stack.removeEventListener('focusin', onFocus);
    for (const item of items) {
      item.style.top = '';
      const inner = item.firstElementChild as HTMLElement | null;
      item.removeAttribute('data-covered');
      inner?.style.removeProperty('transform');
      (inner?.lastElementChild as HTMLElement | null)?.style.removeProperty('opacity');
    }
  };
}
