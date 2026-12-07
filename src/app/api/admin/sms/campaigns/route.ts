import { after, NextRequest, NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/shared/lib/admin-auth';
import { serverErrorResponse } from '@/shared/lib/api-errors';
import { createCampaign, runCampaign } from '@/shared/lib/sms-campaign';

/**
 * ارسال گروهی: { text, includeCustomers, manual, scheduledAt? } — بدون scheduledAt ارسال بعد از پاسخ شروع می‌شود؛
 * با scheduledAt (ISO) زمان‌بند سرور سر موعد می‌فرستد. پیشرفت در GET /api/admin/sms
 */
export async function POST(request: NextRequest) {
  const auth = requireSuperAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return NextResponse.json({ success: false, error: 'داده نامعتبر' }, { status: 400 });

    const result = await createCampaign(body, auth.email);
    if (typeof result === 'string') return NextResponse.json({ success: false, error: result }, { status: 400 });

    if (!result.scheduled) after(() => runCampaign(result.id));
    return NextResponse.json({ success: true, data: result }, { status: 201 });
  } catch (error) {
    return serverErrorResponse(error, 'SMS campaign error:');
  }
}
