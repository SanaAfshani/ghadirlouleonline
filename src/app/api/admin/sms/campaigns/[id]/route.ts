import { NextRequest, NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/shared/lib/admin-auth';
import { serverErrorResponse } from '@/shared/lib/api-errors';
import { cancelCampaign, setBankDelivered } from '@/shared/lib/sms-campaign';

type Props = { params: Promise<{ id: string }> };

/** ارسال بانک شماره sms.ir: { delivered } = تعداد «رسیده به گوشی» از گزارش sms.ir — مبنای درصد ورود به سایت */
export async function PATCH(request: NextRequest, { params }: Props) {
  const auth = requireSuperAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);
    const result = await setBankDelivered(id, body && typeof body === 'object' ? (body as { delivered?: unknown }).delivered : undefined);
    if (result === false) return NextResponse.json({ success: false, error: 'ارسال بانک شماره پیدا نشد' }, { status: 404 });
    if (typeof result === 'string') return NextResponse.json({ success: false, error: result }, { status: 400 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverErrorResponse(error, 'SMS bank delivered error:');
  }
}

/** لغو ارسال زمان‌داری که هنوز شروع نشده — ارسالِ شروع‌شده یا تمام‌شده لغو نمی‌شود */
export async function DELETE(request: NextRequest, { params }: Props) {
  const auth = requireSuperAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await params;
    if (!(await cancelCampaign(id))) {
      return NextResponse.json({ success: false, error: 'این ارسال دیگر زمان‌دار نیست (شروع، لغو یا حذف شده)' }, { status: 409 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverErrorResponse(error, 'SMS campaign cancel error:');
  }
}
