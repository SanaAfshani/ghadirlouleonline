import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/shared/lib/admin-auth';
import { getCatalogPdf } from '@/shared/lib/catalog-cache';
import { listMirrorCatalogs } from '@/shared/lib/catalog-mirror-data';
import { buildMirrorFiles, fetchMirrorSource, mirrorIndexUrl, readMirrorAssets, uploadMirrorFiles } from '@/shared/lib/catalog-mirror-build';
import { serverErrorResponse } from '@/shared/lib/api-errors';

export const maxDuration = 300;

/** دو کلیک هم‌زمان (یا دو ادمین) نباید دو آپلود موازی روی یک باکت راه بیندازد */
let running = false;

/**
 * فایل یک کاتالوگ روی سرور: PDF کاتالوگ ساخته‌شده مستقیم از همان تابع ساخت (بدون درخواست به خود سایت)،
 * بقیه فقط از منابع مجاز (fetchMirrorSource: مسیرهای عمومی سایت، دامنه سایت، Vercel Blob).
 */
async function fetchFile(url: string): Promise<Buffer> {
  const generated = url.match(/^\/api\/catalogs\/([a-z0-9-]+)\/pdf$/)?.[1];
  if (generated) {
    const pdf = await getCatalogPdf(generated);
    if (!pdf) throw new Error('PDF کاتالوگ ساخته نشد');
    return pdf;
  }
  return fetchMirrorSource(url);
}

/** به‌روزرسانی نسخه پشتیبان کاتالوگ‌ها روی فضای ابری — دکمه صفحه «مدیریت محصولات» */
export async function POST(request: NextRequest) {
  const auth = requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  // نقش «بازدیدکننده» فقط مشاهده دارد؛ این دکمه در باکت عمومی می‌نویسد
  if (auth.role === 'VIEWER') return NextResponse.json({ success: false, error: 'دسترسی غیرمجاز' }, { status: 403 });
  if (running) return NextResponse.json({ success: false, error: 'به‌روزرسانی دیگری در جریان است؛ چند لحظه بعد دوباره امتحان کنید' }, { status: 409 });

  running = true;
  try {
    // اگر فهرست خوانده نشود خطا می‌دهد و چیزی آپلود نمی‌شود — نسخه سالم قبلی با فهرست خالی بازنویسی نمی‌شود
    const catalogs = await listMirrorCatalogs();
    const { files, count, skipped } = await buildMirrorFiles(catalogs, fetchFile, await readMirrorAssets());
    await uploadMirrorFiles(files);
    return NextResponse.json({ success: true, data: { count, skipped, url: mirrorIndexUrl() } });
  } catch (error) {
    if (error instanceof Error && /CATALOG_MIRROR_|نمایشگر نسخه پشتیبان/.test(error.message)) {
      return NextResponse.json({ success: false, error: error.message }, { status: 503 });
    }
    return serverErrorResponse(error, 'Catalog mirror update error');
  } finally {
    running = false;
  }
}
