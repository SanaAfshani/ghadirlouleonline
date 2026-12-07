import { NextRequest, NextResponse } from 'next/server';
import { recordSmsClick, SMS_REF_COOKIE, SMS_REF_MAX_AGE } from '@/shared/lib/sms-links';

type Props = { params: Promise<{ lang: string; code: string }> };

/**
 * لینک کوتاه پیامک‌های ارسال گروهی: /s/<code> → صفحه‌ای از سایت که ادمین انتخاب کرده (shared/lib/sms-links).
 * مقصد همیشه مسیر داخلی ذخیره‌شده است (نه ورودی آدرس)، پس ریدایرکت باز نیست. لینک ناموجود → صفحه اول.
 */
export async function GET(request: NextRequest, { params }: Props) {
  const { code } = await params;
  const path = await recordSmsClick(code).catch((error) => {
    console.error('[sms] link click failed:', error);
    return null;
  });

  const response = NextResponse.redirect(new URL(path ?? '/', request.url));
  if (path) {
    response.cookies.set(SMS_REF_COOKIE, code, {
      maxAge: SMS_REF_MAX_AGE,
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    });
  }
  return response;
}
