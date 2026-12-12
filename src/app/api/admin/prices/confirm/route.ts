import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/shared/lib/prisma';
import { requireAdmin } from '@/shared/lib/admin-auth';
import { serverErrorResponse } from '@/shared/lib/api-errors';
import { getSiteSettingsMap } from '@/shared/lib/site-settings-store';
import { PRICES_CONFIRMED_KEY, parsePricesConfirmedAt } from '@/shared/lib/price-board';
import { pingIndexNow } from '@/shared/lib/indexnow';

/** آخرین «تأیید قیمت امروز» — برای هشدار «قیمت‌ها چند روز است به‌روز نشده‌اند» در تابلو */
export async function GET(request: NextRequest) {
  const auth = requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const confirmedAt = parsePricesConfirmedAt(await getSiteSettingsMap());
  return NextResponse.json({ success: true, data: { pricesConfirmedAt: confirmedAt?.toISOString() ?? null } });
}

/**
 * «قیمت‌ها همین است»: بدون تغییر هیچ عددی، همه قیمت‌های فعلی از همین حالا قیمت امروز حساب می‌شوند —
 * در ساعت فروش قیمت زنده (نه «آخرین قیمت ثبت‌شده») و offers در Product schema صفحه‌های محصول.
 * درصد تغییر، تاریخ تغییر و نمودار هر ردیف دست نمی‌خورد.
 */
export async function POST(request: NextRequest) {
  const auth = requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const value = new Date().toISOString();
    await prisma.siteSettings.upsert({
      where: { key: PRICES_CONFIRMED_KEY },
      update: { value },
      create: { key: PRICES_CONFIRMED_KEY, value, type: 'text' },
    });
    // مثل ثبت قیمت روز: صفحه‌هایی که offers آن‌ها برمی‌گردد را همین حالا به موتورها خبر بده
    const priced = await prisma.product.findMany({
      where: { published: true, quoteOnly: false, priceItems: { some: {} } },
      select: { slug: true, category: { select: { slug: true } } },
    });
    pingIndexNow(['/', '/prices', ...priced.map((p) => `/products/${p.category.slug}/${p.slug}`)]);
    return NextResponse.json({ success: true, data: { pricesConfirmedAt: value } });
  } catch (error) {
    return serverErrorResponse(error, 'Admin prices confirm error:');
  }
}
