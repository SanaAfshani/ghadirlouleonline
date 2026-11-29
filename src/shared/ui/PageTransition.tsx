'use client';

import { useEffect } from 'react';

/** اولین صفحه‌ای که مرورگر باز می‌کند هنوز رندر نشده؛ بعد از آن هر صفحه حاصل ناوبری داخل سایت است */
let firstPageShown = false;

/**
 * ورود نرم صفحه هنگام ناوبری داخل سایت (کلاس page-enter در globals.css).
 * بار اول صفحه عمداً بدون انیمیشن است: عنوان و عکس اول (LCP) باید بدون انتظار دیده شوند، و سرور و
 * hydration هر دو همان خروجی بی‌کلاس را می‌سازند. با «کاهش حرکت» globals.css انیمیشن را خاموش می‌کند.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const animate = firstPageShown;
  useEffect(() => {
    firstPageShown = true;
  }, []);
  return <div className={animate ? 'page-enter' : undefined}>{children}</div>;
}
