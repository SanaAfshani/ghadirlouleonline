import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/shared/lib/admin-auth';
import { MirrorBusyError, runMirrorUpdate } from '@/shared/lib/catalog-mirror-run';
import { serverErrorResponse } from '@/shared/lib/api-errors';

export const maxDuration = 300;

/** به‌روزرسانی نسخه پشتیبان کاتالوگ‌ها روی فضای ابری — دکمه صفحه «مدیریت محصولات» (ذخیره محصول هم خودکار انجامش می‌دهد) */
export async function POST(request: NextRequest) {
  const auth = requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  // نقش «بازدیدکننده» فقط مشاهده دارد؛ این دکمه در باکت عمومی می‌نویسد
  if (auth.role === 'VIEWER') return NextResponse.json({ success: false, error: 'دسترسی غیرمجاز' }, { status: 403 });

  try {
    const data = await runMirrorUpdate('reject');
    return NextResponse.json({ success: true, data });
  } catch (error) {
    if (error instanceof MirrorBusyError) return NextResponse.json({ success: false, error: error.message }, { status: 409 });
    if (error instanceof Error && /CATALOG_MIRROR_|نمایشگر نسخه پشتیبان/.test(error.message)) {
      return NextResponse.json({ success: false, error: error.message }, { status: 503 });
    }
    return serverErrorResponse(error, 'Catalog mirror update error');
  }
}
