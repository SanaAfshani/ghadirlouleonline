import { NextRequest, NextResponse } from 'next/server';
import { revalidateLocalized } from '@/shared/i18n/server';
import { prisma } from '@/shared/lib/prisma';
import { requireSuperAdmin } from '@/shared/lib/admin-auth';
import { serverErrorResponse } from '@/shared/lib/api-errors';
import { defaultLocalizedText } from '@/shared/lib/site-settings';
import { scheduleAutoTranslate } from '@/shared/lib/auto-translate';
import { parseClarityId } from '@/shared/lib/clarity';

/** فقط کلیدهای سئو از این مسیر قابل تغییرند */
const KEYS = ['google_site_verification', 'clarity_project_id', 'home_seo_content', 'home_seo_content_en'] as const;

export async function GET(request: NextRequest) {
  const auth = requireSuperAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const rows = await prisma.siteSettings.findMany({ where: { key: { in: [...KEYS] } } });
  const data: Record<string, string> = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  // همان متنی که الان روی صفحه اصلی است؛ وگرنه ذخیره فرم خالی، متن پیش‌فرض را پاک می‌کرد
  data.home_seo_content ??= defaultLocalizedText.fa.homeSeoContent;
  data.home_seo_content_en ??= defaultLocalizedText.en.homeSeoContent;
  return NextResponse.json({ success: true, data });
}

export async function PUT(request: NextRequest) {
  const auth = requireSuperAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = (await request.json()) as Record<string, unknown>;
    // شناسه Clarity داخل اسکریپت صفحه می‌نشیند — مقدار نامعتبر پیش از هر ذخیره‌ای رد می‌شود
    const claritySource = String(body.clarity_project_id ?? '').trim();
    const clarityId = claritySource ? parseClarityId(claritySource) : '';
    if (clarityId === null) {
      return NextResponse.json({ success: false, error: 'شناسه Clarity نامعتبر است — کد نصب یا فقط شناسه پروژه را پیست کنید' }, { status: 400 });
    }
    for (const key of KEYS) {
      if (body[key] === undefined) continue;
      let value = String(body[key] ?? '').trim();
      // کاربر ممکن است کل تگ متا را از Search Console پیست کند — فقط مقدار content را نگه می‌داریم
      if (key === 'google_site_verification') value = value.match(/content=["']([^"']+)["']/)?.[1] ?? value;
      if (key === 'clarity_project_id') value = clarityId;
      await prisma.siteSettings.upsert({ where: { key }, update: { value }, create: { key, value, type: 'text' } });
    }
    scheduleAutoTranslate('settings', 'settings');
    revalidateLocalized('/', 'layout');
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverErrorResponse(error, 'SEO settings error:');
  }
}
