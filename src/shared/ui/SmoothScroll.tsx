'use client';

import { useEffect } from 'react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

/**
 * اسکرول نرم و پیوسته سایت عمومی (Lenis) — چرخ موس به‌جای پرش‌های پله‌ای، صفحه را با اینرسی می‌لغزاند.
 * موقعیت اسکرول خود مرورگر عوض نمی‌شود؛ پس sticky، لینک # و نوار پیشرفت اسکرول همان‌طور کار می‌کنند.
 *
 * - لمسی: همان اسکرول بومی گوشی (syncTouch خاموش، پیش‌فرض Lenis).
 * - «کاهش حرکت»: Lenis خودش نرمی را خاموش می‌کند.
 * - ناحیه‌های اسکرول‌دار داخلی (منو، جدول، نوار تصاویر) با allowNestedScroll اسکرول خودشان را دارند.
 * - وقتی دیالوگ/لایت‌باکس overflow بدنه را می‌بندد، Lenis متوقف می‌شود تا صفحه پشت دیالوگ نلغزد.
 */
export function SmoothScroll() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    const lenis = new Lenis({ autoRaf: true, anchors: true, allowNestedScroll: true, lerp: 0.09, stopInertiaOnNavigate: true });

    const locked = () =>
      document.body.style.overflow === 'hidden' || document.documentElement.style.overflow === 'hidden';
    const sync = () => (locked() ? lenis.stop() : lenis.start());
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { attributes: true, attributeFilter: ['style'] });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });

    return () => {
      observer.disconnect();
      lenis.destroy();
    };
  }, []);

  return null;
}
