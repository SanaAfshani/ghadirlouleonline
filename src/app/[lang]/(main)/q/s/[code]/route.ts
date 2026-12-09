import { NextRequest, NextResponse } from 'next/server';
import { defaultLocale, isLocale, localizePath } from '@/shared/i18n/config';

type Props = { params: Promise<{ lang: string; code: string }> };

/**
 * لینک کوتاه پیامک پیش‌فاکتور: /q/s/<code> → /q/<token> (و /en/q/s/<code> → /en/q/<token>).
 * دامنه در متن قالب است و فقط کد در متغیر می‌رود. sms.ir مقدار متغیر را تا ۲۵ نویسه می‌پذیرد، پس خود توکن ۲۴ نویسه‌ای
 * (base64url) می‌رود؛ پیامک‌های قبلی (ملی پیامک) توکن را hex فرستاده‌اند و همچنان کار می‌کنند.
 */
export async function GET(request: NextRequest, { params }: Props) {
  const { lang, code } = await params;
  const locale = isLocale(lang) ? lang : defaultLocale;
  const token = /^[0-9a-f]{20,80}$/.test(code) && code.length % 2 === 0
    ? Buffer.from(code, 'hex').toString('base64url')
    : /^[A-Za-z0-9_-]{24}$/.test(code)
      ? code
      : null;
  if (!token) return NextResponse.redirect(new URL(localizePath('/track', locale), request.url));
  return NextResponse.redirect(new URL(localizePath(`/q/${token}`, locale), request.url));
}
