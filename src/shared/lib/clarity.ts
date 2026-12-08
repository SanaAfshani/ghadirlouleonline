/**
 * شناسه پروژه Microsoft Clarity. کاربر ممکن است کل کد نصب Clarity را پیست کند — شناسه از آن بیرون کشیده می‌شود.
 * شناسه داخل اسکریپت inline صفحه می‌نشیند، پس فقط حروف و رقم لاتین پذیرفته می‌شود؛ مقدار نامعتبر = null.
 */
export function parseClarityId(value: string): string | null {
  const id = (value.match(/["']script["']\s*,\s*["']([^"']+)["']/)?.[1] ?? value).trim();
  return /^[a-z0-9]{1,32}$/i.test(id) ? id : null;
}
