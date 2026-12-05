'use client';

import { useEffect } from 'react';
import { parseLocateHash, type LocateTarget } from '@/shared/content/locate';

/** عنصرهایی که متن یک بخش در آن‌ها جستجو می‌شود */
const TEXT_ELEMENTS = 'h1,h2,h3,h4,h5,h6,p,li,a,button,span,strong,dt,dd,td,th,label,figcaption,blockquote,summary';
/** منو و فوتر عنوان بخش‌ها را تکرار می‌کنند — فقط اگر جای دیگری پیدا نشد */
const CHROME = 'header, footer, nav, [role="navigation"]';
/** بعد از بارگذاری صفحه و فونت‌ها، کمی صبر تا چیدمان آرام بگیرد */
const START_DELAY_MS = 300;
/** فاصله بالای بخش تا لبه صفحه بعد از اسکرول — زیر هدر چسبان */
const SCROLL_OFFSET = 120;
/** تنظیم دوباره اسکرول بعد از این مدت، اگر بخش بیش از REALIGN_TOLERANCE پیکسل جابه‌جا شده باشد */
const REALIGN_DELAY_MS = 1500;
const REALIGN_TOLERANCE = 40;

/** تا load صفحه (عکس‌ها) و فونت‌ها؛ ارتفاع بخش‌های بالاتر قبل از آن عوض می‌شود */
function pageSettled(): Promise<unknown> {
  const loaded = document.readyState === 'complete' ? Promise.resolve() : new Promise((resolve) => window.addEventListener('load', resolve, { once: true }));
  return loaded.then(() => document.fonts.ready);
}

/** نیم‌فاصله، اعراب و رقم فارسی/عربی در متن پنل و صفحه یکسان نیستند */
const normalize = (s: string) =>
  s
    .replace(/[‌-‏ً-ٟ]/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const visible = (el: Element) => el.getClientRects().length > 0 && !el.closest('[aria-hidden="true"]');

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function findElement({ texts, images }: LocateTarget): Element | null {
  const candidates = Array.from(document.body.querySelectorAll(TEXT_ELEMENTS))
    .filter(visible)
    .map((el) => ({ el, text: normalize(el.textContent ?? ''), chrome: el.closest(CHROME) ? 1 : 0 }));

  for (const text of texts) {
    const query = normalize(text);
    const best = candidates
      .filter((c) => c.text.includes(query))
      .sort((a, b) => a.chrome - b.chrome || a.text.length - b.text.length)[0];
    if (best) return best.el;
  }
  for (const src of images) {
    const img = Array.from(document.images).find((i) => visible(i) && safeDecode(i.currentSrc || i.src).includes(src));
    if (img) return img;
  }
  return null;
}

const headings = (el: Element) => el.querySelectorAll('h2').length;

/**
 * کادر دور بخش: نزدیک‌ترین section (یا هدر/فوتر/ستون کناری). بعضی صفحه‌ها چند بخش پنل را در یک section دارند
 * (چند عنوان h2)؛ آن‌جا بزرگ‌ترین بلوکِ دور متن پیداشده که فقط یک عنوان دارد کادر می‌خورد.
 */
function containerOf(found: Element): HTMLElement {
  const box = (found.closest('section') ?? found.closest('header, footer, aside, article, dialog, [role="dialog"]') ?? found) as HTMLElement;
  if (headings(box) <= 1) return box;
  let block = found as HTMLElement;
  while (block.parentElement && block.parentElement !== box && headings(block.parentElement) <= 1) block = block.parentElement;
  return block;
}

/** نوار پایین صفحه با نام بخش — با textContent ساخته می‌شود، متن hash هیچ‌وقت HTML نمی‌شود */
function showBanner(message: string, onClose: () => void) {
  const bar = document.createElement('div');
  bar.setAttribute('role', 'status');
  bar.style.cssText =
    'position:fixed;z-index:9999;inset-inline:16px;bottom:16px;margin-inline:auto;max-width:520px;display:flex;align-items:center;gap:12px;' +
    'padding:12px 16px;border-radius:16px;background:#0f172a;color:#fff;font:inherit;font-size:14px;font-weight:700;line-height:1.8;box-shadow:0 10px 30px rgb(0 0 0/.3)';
  const text = document.createElement('span');
  text.style.flex = '1';
  text.textContent = message;
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '×';
  close.setAttribute('aria-label', document.documentElement.lang === 'en' ? 'Close' : 'بستن');
  close.style.cssText = 'width:32px;height:32px;border-radius:10px;background:rgb(255 255 255/.12);color:#fff;font-size:20px;line-height:1';
  close.addEventListener('click', onClose);
  bar.append(text, close);
  document.body.append(bar);
  return bar;
}

function highlight(target: LocateTarget): () => void {
  const en = document.documentElement.lang === 'en';
  const found = findElement(target);
  if (!found) {
    const bar = showBanner(
      en
        ? `“${target.label}” is not visible on this page right now — it may only appear in certain situations.`
        : `«${target.label}» الان در این صفحه دیده نمی‌شود؛ ممکن است فقط در حالت خاصی نمایش داده شود.`,
      () => bar.remove(),
    );
    return () => bar.remove();
  }

  const box = containerOf(found);
  const scrollToAnchor = () => window.scrollTo({ top: box.getBoundingClientRect().top + window.scrollY - SCROLL_OFFSET, behavior: 'smooth' });
  scrollToAnchor();

  // ارتفاع بخش‌های بالاتر ممکن است هنوز جابه‌جا شود (عکس، انیمیشن ورود)؛ یک‌بار دیگر تنظیم می‌شود مگر کاربر خودش اسکرول کرده باشد
  let userScrolled = false;
  const onUserScroll = () => (userScrolled = true);
  const USER_INPUT = ['wheel', 'touchstart', 'keydown'] as const;
  USER_INPUT.forEach((type) => window.addEventListener(type, onUserScroll, { once: true, passive: true }));
  const realign = window.setTimeout(() => {
    if (!userScrolled && Math.abs(box.getBoundingClientRect().top - SCROLL_OFFSET) > REALIGN_TOLERANCE) scrollToAnchor();
  }, REALIGN_DELAY_MS);

  const previous = { outline: box.style.outline, outlineOffset: box.style.outlineOffset };
  box.style.outline = '3px dashed var(--accent, #f59e0b)';
  box.style.outlineOffset = '-3px';

  const restore = () => {
    window.clearTimeout(realign);
    USER_INPUT.forEach((type) => window.removeEventListener(type, onUserScroll));
    box.style.outline = previous.outline;
    box.style.outlineOffset = previous.outlineOffset;
    bar.remove();
  };
  const bar = showBanner(en ? `This section: “${target.label}”` : `این بخش: «${target.label}»`, restore);
  return restore;
}

/**
 * پیدا کردن بخشی از صفحه که ادمین از پنل «محتوای صفحات» با «نمایش در سایت» باز کرده (hash ‎#cms-locate=…).
 * بدون آن hash هیچ کاری نمی‌کند.
 */
export function SectionLocator() {
  useEffect(() => {
    let cleanup = () => {};
    const run = () => {
      cleanup();
      const target = parseLocateHash(window.location.hash);
      if (!target) return;
      let cancelled = false;
      let timer = 0;
      pageSettled().then(() => {
        if (cancelled) return;
        timer = window.setTimeout(() => {
          cleanup = highlight(target);
        }, START_DELAY_MS);
      });
      cleanup = () => {
        cancelled = true;
        window.clearTimeout(timer);
      };
    };
    run();
    window.addEventListener('hashchange', run);
    return () => {
      window.removeEventListener('hashchange', run);
      cleanup();
    };
  }, []);

  return null;
}
