/**
 * شناسه پروژه Microsoft Clarity. کاربر ممکن است کل کد نصب Clarity را پیست کند — شناسه از آن بیرون کشیده می‌شود.
 * شناسه داخل اسکریپت inline صفحه می‌نشیند، پس فقط حروف و رقم لاتین پذیرفته می‌شود؛ مقدار نامعتبر = null.
 */
export function parseClarityId(value: string): string | null {
  const id = (value.match(/["']script["']\s*,\s*["']([^"']+)["']/)?.[1] ?? value).trim();
  return /^[a-z0-9]{1,32}$/i.test(id) ? id : null;
}

declare global {
  interface Window {
    clarity?: (...args: unknown[]) => void;
  }
}

/**
 * ثبت موفق فرم‌ها فقط درون همان صفحه پیام می‌دهد (آدرس عوض نمی‌شود)، پس Clarity خودش آن را نمی‌بیند.
 * این رویدادها در Clarity «API event» می‌شوند و از روی آن‌ها Smart event و Funnel تبدیل ساخته می‌شود.
 * فقط نام رویداد فرستاده می‌شود — هیچ داده شخصی (نام، موبایل) به Clarity نمی‌رود. بدون Clarity کاری نمی‌کند.
 */
export type ClarityLeadEvent = 'quote_request' | 'project_inquiry' | 'contact_form' | 'consult_request';

export function trackClarityEvent(name: ClarityLeadEvent) {
  if (typeof window !== 'undefined') window.clarity?.('event', name);
}
