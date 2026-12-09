import { NextRequest, NextResponse } from 'next/server';
import { defaultLocale, isLocale, localizePath } from '@/shared/i18n/config';

type Props = { params: Promise<{ lang: string; code: string }> };

/**
 * لینک کوتاه پیامک پیش‌فاکتور: /q/s/<code> → /q/<token> (و /en/q/s/<code> → /en/q/<token>).
 * دامنه در متن قالب است و فقط کد در متغیر می‌رود. sms.ir مقدار متغیر را تا ۲۵ نویسه می‌پذیرد، پس خود توکن ۲۴ نویسه‌ای
 * (base64url) می‌رود؛ پیامک‌های قبلی (ملی پیامک) توکن را hex فرستاده‌اند و همچنان کار می‌کنند.
 * ریدایرکت نسبی است: request.url بعد از بازنویسی زبان در proxy آدرس داخلی سرور است (روی Runflare ‏https://localhost:3000).
 */
export async function GET(_request: NextRequest, { params }: Props) {
  const { lang, code } = await params;
  const locale = isLocale(lang) ? lang : defaultLocale;
  const token = /^[0-9a-f]{20,80}$/.test(code) && code.length % 2 === 0
    ? Buffer.from(code, 'hex').toString('base64url')
    : /^[A-Za-z0-9_-]{24}$/.test(code)
      ? code
      : null;
  const location = localizePath(token ? `/q/${token}` : '/track', locale);
  return new NextResponse(null, { status: 307, headers: { Location: location } });
}
