import { after, NextRequest, NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/shared/lib/admin-auth';
import { serverErrorResponse } from '@/shared/lib/api-errors';
import { createBankCampaign, createCampaign, runCampaign } from '@/shared/lib/sms-campaign';

/**
 * ارسال گروهی: { text, includeCustomers, manual, scheduledAt? } — بدون scheduledAt ارسال بعد از پاسخ شروع می‌شود؛
 * با scheduledAt (ISO) زمان‌بند سرور سر موعد می‌فرستد. پیشرفت در GET /api/admin/sms
 * { mode: 'bank', text, link, target, total }: چیزی ارسال نمی‌شود — فقط متن با لینک کوتاه برای ارسال بانک شماره در پنل sms.ir
 */
export async function POST(request: NextRequest) {
  const auth = requireSuperAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return NextResponse.json({ success: false, error: 'داده نامعتبر' }, { status: 400 });

    if (body.mode === 'bank') {
      const bank = await createBankCampaign(body, auth.email);
      if (typeof bank === 'string') return NextResponse.json({ success: false, error: bank }, { status: 400 });
      return NextResponse.json({ success: true, data: bank }, { status: 201 });
    }

    const result = await createCampaign(body, auth.email);
    if (typeof result === 'string') return NextResponse.json({ success: false, error: result }, { status: 400 });

    if (!result.scheduled) after(() => runCampaign(result.id));
    return NextResponse.json({ success: true, data: result }, { status: 201 });
  } catch (error) {
    return serverErrorResponse(error, 'SMS campaign error:');
  }
}
