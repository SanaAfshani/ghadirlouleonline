import { NextRequest, NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/shared/lib/admin-auth';
import { serverErrorResponse } from '@/shared/lib/api-errors';
import { SmsError, sendTest } from '@/shared/lib/sms';
import { SMS_TEMPLATE_KEYS, type SmsTemplateKey } from '@/shared/lib/sms-config';

/** پیام آزمایشی: { to, kind } — kind یکی از الگوها یا line (متن ساده از خط اختصاصی) */
export async function POST(request: NextRequest) {
  const auth = requireSuperAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await request.json().catch(() => null);
    const to = typeof body?.to === 'string' ? body.to : '';
    const kind = body?.kind;
    if (kind !== 'line' && !SMS_TEMPLATE_KEYS.includes(kind)) {
      return NextResponse.json({ success: false, error: 'نوع پیام نامعتبر است' }, { status: 400 });
    }

    await sendTest(to, kind as SmsTemplateKey | 'line');
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof SmsError) return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    return serverErrorResponse(error, 'SMS test error:');
  }
}
