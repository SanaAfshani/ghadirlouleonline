import { prisma } from '@/shared/lib/prisma';
import { getDelivery, isRecId, isSmsConfigured } from '@/shared/lib/sms';
import { SMS_DELIVERY, deliveryGroup, type SmsDeliveryGroup } from '@/shared/lib/sms-config';

/**
 * وضعیت تحویل پیامک‌ها از ملی پیامک (GetDeliveries2) — هر دقیقه از زمان‌بند پیامک (startSmsScheduler).
 * فقط پیامک‌های چند روز اخیر که هنوز گزارش نهایی (رسید / نرسید / لیست سیاه) ندارند پرسیده می‌شوند، با سقف درخواست
 * در هر نوبت تا ارسال گروهی چندهزارتایی وب‌سرویس را پر نکند. هر پیامک یک درخواست است (روش گروهی SOAP برای این
 * حساب ‎-3 برمی‌گرداند).
 */

/** بعد از این مدت دیگر پرسیده نمی‌شود — آخرین وضعیت می‌ماند */
const TRACK_FOR_MS = 3 * 86_400_000;
/** ملی پیامک چند ثانیه بعد از ارسال هنوز گزارشی ندارد */
const FIRST_CHECK_MS = 60_000;
/** فاصله پرسش دوباره پیامکی که گزارشش هنوز نهایی نیست */
const RECHECK_MS = 5 * 60_000;
/** سقف درخواست GetDeliveries2 در هر نوبت (دقیقه) و هم‌زمانی آن */
const CHECKS_PER_TICK = 100;
const CONCURRENCY = 5;

const PENDING_CODES = Object.entries(SMS_DELIVERY)
  .filter(([, d]) => d.group === 'pending')
  .map(([code]) => Number(code));

const isFinal = (code: number | undefined) => code !== undefined && deliveryGroup(code) !== 'pending';

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

/** پرسش با هم‌زمانی محدود؛ پرسش ناموفق در نتیجه نیست و نوبت بعد دوباره پرسیده می‌شود */
async function query(recIds: readonly string[]): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  let lastError: unknown = null;
  for (let i = 0; i < recIds.length; i += CONCURRENCY) {
    const batch = recIds.slice(i, i + CONCURRENCY);
    const codes = await Promise.allSettled(batch.map(getDelivery));
    codes.forEach((c, j) => {
      if (c.status === 'fulfilled') result.set(batch[j], c.value);
      else lastError = c.reason;
    });
  }
  if (lastError) console.warn('[sms] delivery check failed for some messages:', lastError);
  return result;
}

/** پیامک‌های خودکار (SmsLog)؛ خروجی: تعداد درخواست مصرف‌شده */
async function refreshLogs(budget: number): Promise<number> {
  const now = Date.now();
  const logs = await prisma.smsLog.findMany({
    where: {
      ok: true,
      createdAt: { gte: new Date(now - TRACK_FOR_MS), lte: new Date(now - FIRST_CHECK_MS) },
      AND: [
        { OR: [{ delivery: null }, { delivery: { in: PENDING_CODES } }] },
        { OR: [{ deliveryCheckedAt: null }, { deliveryCheckedAt: { lt: new Date(now - RECHECK_MS) } }] },
      ],
    },
    orderBy: { createdAt: 'desc' },
    take: budget,
    select: { id: true, detail: true },
  });
  if (!logs.length) return 0;

  const recIds = logs.map((l) => l.detail).filter(isRecId);
  const codes = await query(recIds);
  const checkedAt = new Date();
  // ردیف بدون شناسه ارسال هم زمان پرسش می‌گیرد تا هر دقیقه دوباره برداشته نشود
  await Promise.all(
    logs.map((l) => prisma.smsLog.update({ where: { id: l.id }, data: { delivery: codes.get(l.detail), deliveryCheckedAt: checkedAt } })),
  );
  return recIds.length;
}

/**
 * ارسال‌های گروهی: هر نوبت از جایی که مانده ادامه می‌دهد (اول شناسه‌های هنوز پرسیده‌نشده)؛
 * زمان پرسش فقط وقتی ثبت می‌شود که همه شناسه‌ها یک دور پرسیده شده باشند.
 */
async function refreshCampaigns(budget: number) {
  const now = Date.now();
  const campaigns = await prisma.smsCampaign.findMany({
    where: {
      status: { in: ['DONE', 'FAILED'] },
      recIds: { not: '[]' },
      finishedAt: { gte: new Date(now - TRACK_FOR_MS), lte: new Date(now - FIRST_CHECK_MS) },
      OR: [{ deliveryCheckedAt: null }, { deliveryCheckedAt: { lt: new Date(now - RECHECK_MS) } }],
    },
    orderBy: { finishedAt: 'desc' },
    select: { id: true, recIds: true, deliveries: true },
  });

  for (const campaign of campaigns) {
    if (budget <= 0) return;
    const deliveries = parseJson<Record<string, number>>(campaign.deliveries, {});
    const recIds = parseJson<string[]>(campaign.recIds, []);
    const unchecked = recIds.filter((id) => deliveries[id] === undefined);
    const pending = recIds.filter((id) => deliveries[id] !== undefined && !isFinal(deliveries[id]));
    const batch = [...unchecked, ...pending].slice(0, budget);
    budget -= batch.length;

    const codes = batch.length ? await query(batch) : new Map<string, number>();
    const roundDone = unchecked.length <= batch.length;
    await prisma.smsCampaign.update({
      where: { id: campaign.id },
      data: {
        deliveries: JSON.stringify({ ...deliveries, ...Object.fromEntries(codes) }),
        ...(roundDone && { deliveryCheckedAt: new Date() }),
      },
    });
  }
}

/** یک نوبت به‌روزرسانی وضعیت تحویل — از زمان‌بند پیامک */
export async function refreshDeliveries() {
  if (!isSmsConfigured()) return;
  const used = await refreshLogs(CHECKS_PER_TICK);
  await refreshCampaigns(CHECKS_PER_TICK - used);
}

export type DeliverySummary = Record<SmsDeliveryGroup, number>;

/** خلاصه تحویل یک ارسال گروهی برای پنل؛ null = شناسه ارسالی ثبت نشده (ارسال‌های قبل از این قابلیت) */
export function campaignDeliverySummary(recIds: string, deliveries: string): DeliverySummary | null {
  const ids = parseJson<string[]>(recIds, []);
  if (!ids.length) return null;
  const codes = parseJson<Record<string, number>>(deliveries, {});
  const summary: DeliverySummary = { delivered: 0, failed: 0, blacklist: 0, pending: 0 };
  for (const id of ids) summary[deliveryGroup(codes[id])] += 1;
  return summary;
}
