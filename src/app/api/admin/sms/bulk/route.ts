import { NextRequest, NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/shared/lib/admin-auth';
import { serverErrorResponse } from '@/shared/lib/api-errors';
import { SmsError, isSmsConfigured } from '@/shared/lib/sms';
import { getBranches, getBulkCount } from '@/shared/lib/sms-bulk';
import { BULK_RANGES, isBulkRange } from '@/shared/lib/sms-config';

/**
 * بانک شماره ملی پیامک برای ارسال تصادفی:
 *   ?owner=<id>               زیرشاخه‌های یک شاخه (۰ = شاخه‌های اصلی)
 *   ?branch=<id>&range=<key>  تعداد شماره‌های قابل ارسال آن شاخه در بازه اپراتور (BULK_RANGES)
 * خطای ملی پیامک با 422 برمی‌گردد، نه 502: Runflare پاسخ 502 را با صفحه HTML خودش عوض می‌کند و پیام به پنل نمی‌رسد.
 */
export async function GET(request: NextRequest) {
  const auth = requireSuperAdmin(request);
  if (auth instanceof NextResponse) return auth;
  if (!isSmsConfigured()) return NextResponse.json({ success: false, error: 'اتصال ملی پیامک روی سرور تنظیم نشده است' }, { status: 400 });
  try {
    const params = request.nextUrl.searchParams;
    const branch = Number(params.get('branch'));
    const range = params.get('range');
    if (params.has('branch')) {
      if (!Number.isInteger(branch) || branch <= 0 || !isBulkRange(range)) {
        return NextResponse.json({ success: false, error: 'منطقه یا اپراتور نامعتبر است' }, { status: 400 });
      }
      const count = await getBulkCount(branch, BULK_RANGES[range].from, BULK_RANGES[range].to).catch((error: unknown) => {
        if (error instanceof SmsError) return null;
        throw error;
      });
      // ملی پیامک برای شاخه‌های مادرِ بزرگ (مثل «بانک استانهای کشور») خطای ۵۰۰ می‌دهد؛ روی زیرشاخه کار می‌کند
      if (count === null) {
        return NextResponse.json({ success: false, error: 'ملی پیامک برای این شاخه تعداد نمی‌دهد؛ یکی از زیرشاخه‌ها (مثلاً یک استان) را انتخاب کنید' }, { status: 422 });
      }
      return NextResponse.json({ success: true, data: { count } });
    }

    const owner = Number(params.get('owner') ?? 0);
    if (!Number.isInteger(owner) || owner < 0) return NextResponse.json({ success: false, error: 'شاخه نامعتبر است' }, { status: 400 });
    return NextResponse.json({ success: true, data: await getBranches(owner) });
  } catch (error) {
    if (error instanceof SmsError) return NextResponse.json({ success: false, error: error.message }, { status: 422 });
    return serverErrorResponse(error, 'SMS bulk branches error:');
  }
}
