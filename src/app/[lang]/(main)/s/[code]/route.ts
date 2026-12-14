import { NextRequest, NextResponse } from 'next/server';
import { SMS_REF_COOKIE, SMS_REF_MAX_AGE } from '@/shared/lib/sms-links';
import { JOURNEY_VIEW_WINDOW, SMS_JOURNEY_FLAG, SMS_VISIT_COOKIE, startSmsVisit } from '@/shared/lib/sms-journeys';

type Props = { params: Promise<{ lang: string; code: string }> };

/**
 * لینک کوتاه پیامک‌های ارسال گروهی: /s/<code> → صفحه‌ای از سایت که ادمین انتخاب کرده (shared/lib/sms-links).
 * مقصد همیشه مسیر داخلی ذخیره‌شده است (نه ورودی آدرس)، پس ریدایرکت باز نیست. لینک ناموجود → صفحه اول.
 * ریدایرکت نسبی است: این route بعد از بازنویسی زبان در proxy اجرا می‌شود و request.url آدرس داخلی سرور است
 * (روی Runflare ‏https://localhost:3000)؛ اسلش‌های اول یکی می‌شوند تا «//دامنه» به سایت دیگری نرود.
 * هر باز شدن یک «بازدید» در گزارش مسیر پیامک‌هاست (shared/lib/sms-journeys)؛ پیش‌نمایش‌گر لینک‌ها کلیک شمرده نمی‌شوند.
 */
export async function GET(request: NextRequest, { params }: Props) {
  const { code } = await params;
  const { path, visitId } = await startSmsVisit(code, request.headers.get('user-agent')).catch((error) => {
    console.error('[sms] link click failed:', error);
    return { path: null, visitId: null };
  });

  const location = (path ?? '/').replace(/^\/+/, '/');
  const response = new NextResponse(null, { status: 307, headers: { Location: location } });
  if (path && visitId) {
    const cookie = { sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/' };
    response.cookies.set(SMS_REF_COOKIE, code, { ...cookie, maxAge: SMS_REF_MAX_AGE, httpOnly: true });
    response.cookies.set(SMS_VISIT_COOKIE, visitId, { ...cookie, maxAge: SMS_REF_MAX_AGE, httpOnly: true });
    // فقط پرچم «در حال ثبت مسیر» برای ردیاب مرورگر؛ شناسه بازدید httpOnly می‌ماند
    response.cookies.set(SMS_JOURNEY_FLAG, '1', { ...cookie, maxAge: JOURNEY_VIEW_WINDOW, httpOnly: false });
  }
  return response;
}
