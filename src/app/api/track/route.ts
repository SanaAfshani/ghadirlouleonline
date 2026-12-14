import { NextRequest, NextResponse } from 'next/server';
import { recordLead } from '@/shared/lib/lead-events';
import { cleanPath, isBotUserAgent, isLeadType } from '@/shared/lib/leads';
import { recordSmsJourneyEvent, SMS_VISIT_COOKIE } from '@/shared/lib/sms-journeys';

/**
 * ثبت کلیک روی تلفن یا واتس‌اپ (با navigator.sendBeacon از سایت عمومی).
 * فرم‌ها اینجا ثبت نمی‌شوند؛ /api/contact خودش هنگام ذخیره پیام ثبت می‌کند.
 * ربات‌ها کلیک نمی‌کنند، ولی پیش‌نمایش‌گرها و اسکنرها ممکن است درخواست بفرستند.
 */
export async function POST(request: NextRequest) {
  try {
    if (isBotUserAgent(request.headers.get('user-agent'))) return new NextResponse(null, { status: 204 });
    const body = await request.json().catch(() => null);
    const path = cleanPath(body?.path);
    if (!isLeadType(body?.type) || body.type === 'form' || !path) {
      return NextResponse.json({ success: false }, { status: 400 });
    }
    await recordLead(body.type, path, typeof body.target === 'string' ? body.target : '');
    // بازدیدکننده از لینک پیامک آمده بود؟ قدم «تماس/واتس‌اپ» در مسیر همان بازدید
    await recordSmsJourneyEvent(request.cookies.get(SMS_VISIT_COOKIE)?.value, body.type, path).catch((e) => console.error('SMS journey lead error:', e));
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error('Lead track error:', error);
    return new NextResponse(null, { status: 204 });
  }
}
