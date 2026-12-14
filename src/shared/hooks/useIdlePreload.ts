'use client';

import { useEffect } from 'react';

/** Safari هنوز requestIdleCallback ندارد */
const FALLBACK_DELAY_MS = 2000;
/** اگر صفحه هیچ‌وقت بیکار نشد، حداکثر این‌قدر صبر */
const IDLE_TIMEOUT_MS = 4000;

/**
 * کد پنجره‌ای که فقط با کلیک باز می‌شود (فرم مشاوره، سبد پیش‌فاکتور) را بعد از بارگذاری صفحه، در زمان بیکاری
 * مرورگر می‌گیرد: از بار اول صفحه بیرون است ولی تا کاربر کلیک کند معمولاً آماده است و پنجره بی‌تأخیر باز می‌شود.
 * load باید ثابت باشد (تابع سطح ماژول)، وگرنه با هر رندر دوباره زمان‌بندی می‌شود.
 */
export function useIdlePreload(load: () => Promise<unknown>) {
  useEffect(() => {
    const run = () => void load().catch(() => {});
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(run, FALLBACK_DELAY_MS);
    return () => clearTimeout(id);
  }, [load]);
}
