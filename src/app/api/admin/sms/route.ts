import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/shared/lib/prisma';
import { requireSuperAdmin } from '@/shared/lib/admin-auth';
import { serverErrorResponse } from '@/shared/lib/api-errors';
import { adminMobiles, getCredit, getSmsConfig, isSmsConfigured } from '@/shared/lib/sms';
import { customerMobiles, expireStaleCampaigns } from '@/shared/lib/sms-campaign';
import { campaignDeliverySummary } from '@/shared/lib/sms-delivery';
import { SMS_CONFIG_KEY, validateSmsConfig } from '@/shared/lib/sms-config';

const CAMPAIGN_FIELDS = {
  id: true, text: true, total: true, sent: true, failed: true, status: true, error: true,
  createdAt: true, scheduledAt: true, finishedAt: true, recIds: true, deliveries: true, bulkStatus: true, target: true,
} as const;

/**
 * وضعیت پنل پیامک: اتصال و اعتبار ملی پیامک، تنظیمات، تعداد مشتری‌ها، ارسال‌های گروهی و گزارش پیام‌ها.
 * ?credit=0 اعتبار را از ملی پیامک نمی‌پرسد (پیگیری پیشرفت ارسال گروهی هر چند ثانیه).
 */
export async function GET(request: NextRequest) {
  const auth = requireSuperAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const configured = isSmsConfigured();
    const withCredit = configured && request.nextUrl.searchParams.get('credit') !== '0';
    await expireStaleCampaigns();

    const [config, customers, campaigns, logs, credit] = await Promise.all([
      getSmsConfig(),
      customerMobiles(),
      // زمان‌دارهای در انتظار همه (نزدیک‌ترین اول) + ۱۰ ارسال اخیر
      Promise.all([
        prisma.smsCampaign.findMany({ where: { status: 'SCHEDULED' }, orderBy: { scheduledAt: 'asc' }, select: CAMPAIGN_FIELDS }),
        prisma.smsCampaign.findMany({ where: { status: { not: 'SCHEDULED' } }, orderBy: { createdAt: 'desc' }, take: 10, select: CAMPAIGN_FIELDS }),
      ]).then(([scheduled, recent]) => [...scheduled, ...recent]),
      prisma.smsLog.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }),
      withCredit
        ? getCredit().then((value) => ({ value, error: null }), (error: unknown) => ({ value: null, error: error instanceof Error ? error.message : 'خطای ملی پیامک' }))
        : null,
    ]);

    // آمار لینک کوتاه هر ارسال (کلیک و درخواست بعد از کلیک)
    const links = await prisma.smsLink.findMany({
      where: { campaignId: { in: campaigns.map((c) => c.id) } },
      select: { campaignId: true, path: true, clicks: true, leads: true },
    });
    const linkOf = new Map(links.map(({ campaignId, ...link }) => [campaignId, link]));

    return NextResponse.json(
      {
        success: true,
        data: {
          configured,
          credit,
          config,
          admins: await adminMobiles(config),
          customers: customers.length,
          // شناسه‌ها و وضعیت تک‌تک گیرنده‌ها سنگین‌اند (هر چند ثانیه پرسیده می‌شود) — فقط خلاصه
          campaigns: campaigns.map(({ recIds, deliveries, ...c }) => ({
            ...c,
            link: linkOf.get(c.id) ?? null,
            delivery: campaignDeliverySummary(recIds, deliveries),
          })),
          logs,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return serverErrorResponse(error, 'SMS status error:');
  }
}

export async function PUT(request: NextRequest) {
  const auth = requireSuperAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const config = validateSmsConfig(await request.json().catch(() => null));
    if (typeof config === 'string') return NextResponse.json({ success: false, error: config }, { status: 400 });

    const value = JSON.stringify(config);
    await prisma.siteSettings.upsert({
      where: { key: SMS_CONFIG_KEY },
      update: { value },
      create: { key: SMS_CONFIG_KEY, value, type: 'json' },
    });
    return NextResponse.json({ success: true, data: config });
  } catch (error) {
    return serverErrorResponse(error, 'SMS config error:');
  }
}
