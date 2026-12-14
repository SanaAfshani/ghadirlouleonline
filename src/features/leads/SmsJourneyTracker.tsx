'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/** همان SMS_JOURNEY_FLAG در shared/lib/sms-journeys (آن فایل سمت سرور است و این‌جا import نمی‌شود) */
const FLAG = 'sms_j=1';

/**
 * مسیر بازدیدکننده‌ای که از لینک پیامک آمده: هر صفحه‌ای که در ۲۴ ساعت بعد از کلیک می‌بیند ثبت می‌شود.
 * بقیه بازدیدکننده‌ها هیچ درخواستی نمی‌فرستند (کوکی پرچم را /s/<code> می‌گذارد).
 */
export function SmsJourneyTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!document.cookie.split('; ').includes(FLAG)) return;
    const body = JSON.stringify({ path: window.location.pathname });
    navigator.sendBeacon?.('/api/sms/journey', new Blob([body], { type: 'application/json' }));
  }, [pathname]);

  return null;
}
