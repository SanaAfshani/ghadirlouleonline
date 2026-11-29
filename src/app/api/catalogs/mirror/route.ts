import { NextResponse } from 'next/server';
import { listMirrorCatalogs } from '@/shared/lib/catalog-mirror-data';
import { serverErrorResponse } from '@/shared/lib/api-errors';

export const dynamic = 'force-dynamic';

/**
 * فهرست کاتالوگ‌های منتشرشده برای ساخت نسخه پشتیبان (scripts/export-catalog-mirror.ts).
 * فقط داده عمومی همان صفحه /catalogs (عنوان، فایل، نام و آدرس محصول) — هیچ چیز محرمانه‌ای ندارد.
 */
export async function GET() {
  try {
    return NextResponse.json({ success: true, data: await listMirrorCatalogs() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return serverErrorResponse(error, 'Catalog mirror list error');
  }
}
