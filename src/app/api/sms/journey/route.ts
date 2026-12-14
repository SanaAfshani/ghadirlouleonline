import { NextRequest, NextResponse } from 'next/server';
import { isBotUserAgent } from '@/shared/lib/leads';
import { recordSmsJourneyEvent, SMS_VISIT_COOKIE } from '@/shared/lib/sms-journeys';

/**
 * صفحه‌ای که بازدیدکننده پیامکی دید ({ path } با sendBeacon از SmsJourneyTracker). بازدید از کوکی httpOnly
 * sms_visit می‌آید، نه از بدنه درخواست — کسی نمی‌تواند قدم به مسیر دیگری اضافه کند. همیشه ۲۰۴: ردیاب منتظر پاسخ نیست.
 */
export async function POST(request: NextRequest) {
  try {
    if (isBotUserAgent(request.headers.get('user-agent'))) return new NextResponse(null, { status: 204 });
    const body = await request.json().catch(() => null);
    await recordSmsJourneyEvent(request.cookies.get(SMS_VISIT_COOKIE)?.value, 'view', body?.path);
  } catch (error) {
    console.error('SMS journey view error:', error);
  }
  return new NextResponse(null, { status: 204 });
}
