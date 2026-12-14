import { NextRequest, NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/shared/lib/admin-auth';
import { serverErrorResponse } from '@/shared/lib/api-errors';
import { isLinkCode } from '@/shared/lib/sms-links';
import { getSmsJourneyReport } from '@/shared/lib/sms-journeys';

/** گزارش ورود از پیامک: آمار هر لینک کوتاه، مسیر بازدیدهای اخیر و لینک‌های خراب. ?code= فقط همان لینک */
export async function GET(request: NextRequest) {
  const auth = requireSuperAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const code = request.nextUrl.searchParams.get('code') ?? '';
    if (code && !isLinkCode(code)) return NextResponse.json({ success: false, error: 'کد لینک نامعتبر است' }, { status: 400 });
    const data = await getSmsJourneyReport(code || undefined);
    return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return serverErrorResponse(error, 'SMS journeys report error:');
  }
}
