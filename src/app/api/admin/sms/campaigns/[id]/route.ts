import { NextRequest, NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/shared/lib/admin-auth';
import { serverErrorResponse } from '@/shared/lib/api-errors';
import { cancelCampaign } from '@/shared/lib/sms-campaign';

type Props = { params: Promise<{ id: string }> };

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
