import { prisma } from '@/shared/lib/prisma';
import type { Prisma } from '@/generated/prisma/client';
import { FATAL_SMS_ERRORS, SmsError, getSmsConfig, isSmsConfigured, sendText } from '@/shared/lib/sms';
import { newLinkCode } from '@/shared/lib/sms-links';
import { refreshDeliveries } from '@/shared/lib/sms-delivery';
import { addBulk, getBulkCount, getBulkStatus, removeBulk } from '@/shared/lib/sms-bulk';
import {
  BULK_RANGES,
  MAX_BULK_COUNT,
  MAX_CAMPAIGN_RECIPIENTS,
  MAX_CAMPAIGN_TEXT,
  composeCampaignText,
  isBulkCancelable,
  isBulkPending,
  isBulkRange,
  normalizeMobile,
  parseMobileList,
  parseSitePath,
  shortLinkUrl,
} from '@/shared/lib/sms-config';

/**
 * ارسال گروهی (پیامک تبلیغاتی) از خط اختصاصی ملی پیامک: هر درخواست SendSMS حداکثر ۱۰۰ گیرنده دارد.
 * ارسال فوری بعد از پاسخ API (after) انجام می‌شود و پیشرفتش در SmsCampaign ثبت می‌شود تا پنل نشانش دهد.
 * ارسال زمان‌دار (scheduledAt) با وضعیت SCHEDULED ثبت می‌شود و زمان‌بند سرور (startSmsScheduler، از instrumentation)
 * هر دقیقه ارسال‌های موعدرسیده را برمی‌دارد. هر ارسال با یک UPDATE شرطی «برداشته» می‌شود، پس با راه‌اندازی مجدد
 * یا چند نسخه سرور هم دو بار فرستاده نمی‌شود. گیرنده‌ها همان لحظه ثبت ثابت می‌شوند (همان تعدادی که ادمین دید).
 */

const BATCH_SIZE = 100;
const BATCH_PAUSE_MS = 1000;
/** ارسالی که این مدت در وضعیت «در حال ارسال» مانده یعنی سرور وسط کار راه‌اندازی مجدد شده */
const STALE_AFTER_MS = 30 * 60_000;
/** کلید قفل pg_advisory برای شروع ارسال گروهی (عدد دلخواه ثابت) */
const CAMPAIGN_LOCK_ID = 740_231;
/** زمان ارسال زمان‌دار: حداقل چند دقیقه بعد و حداکثر چند روز بعد */
const MIN_SCHEDULE_AHEAD_MS = 2 * 60_000;
const MAX_SCHEDULE_AHEAD_MS = 90 * 86_400_000;
const SCHEDULER_INTERVAL_MS = 60_000;

/** موبایل مشتری‌هایی که در سایت فرم تماس/مشاوره یا درخواست پیش‌فاکتور ثبت کرده‌اند — بدون تکرار */
export async function customerMobiles(): Promise<string[]> {
  const [messages, quotes] = await Promise.all([
    prisma.contactMessage.findMany({ where: { phone: { not: null } }, select: { phone: true }, distinct: ['phone'] }),
    prisma.quote.findMany({ select: { customerPhone: true }, distinct: ['customerPhone'] }),
  ]);
  const mobiles = [...messages.map((m) => m.phone ?? ''), ...quotes.map((q) => q.customerPhone)]
    .map(normalizeMobile)
    .filter((m): m is string => m !== null);
  return [...new Set(mobiles)];
}

export async function expireStaleCampaigns() {
  const cutoff = new Date(Date.now() - STALE_AFTER_MS);
  await prisma.smsCampaign.updateMany({
    // ارسال زمان‌دار مدت‌ها قبل ثبت شده؛ ملاک شروع واقعی ارسال است
    where: { status: 'SENDING', OR: [{ startedAt: { lt: cutoff } }, { startedAt: null, createdAt: { lt: cutoff } }] },
    data: { status: 'FAILED', error: 'ارسال نیمه‌کاره ماند (سرور وسط ارسال راه‌اندازی مجدد شد)', finishedAt: new Date() },
  });
}

/** زمان ارسال زمان‌دار؛ null = فوری، رشته = پیام خطا */
function parseSchedule(value: unknown): Date | null | string {
  if (value === undefined || value === null || value === '') return null;
  const date = typeof value === 'string' ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return 'زمان ارسال نامعتبر است';
  const ahead = date.getTime() - Date.now();
  if (ahead < MIN_SCHEDULE_AHEAD_MS) return 'زمان ارسال باید دست‌کم چند دقیقه بعد باشد';
  if (ahead > MAX_SCHEDULE_AHEAD_MS) return 'زمان ارسال حداکثر ۹۰ روز بعد';
  return date;
}

type BulkTarget = { branch: number; range: keyof typeof BULK_RANGES; count: number; target: string };

/** گیرنده تصادفی از بانک شماره: { branch, range, count, target }؛ رشته = پیام خطا */
function parseBulk(value: unknown): BulkTarget | string {
  if (!value || typeof value !== 'object') return 'منطقه ارسال تصادفی نامعتبر است';
  const { branch, range, count, target } = value as Record<string, unknown>;
  if (!Number.isInteger(branch) || (branch as number) <= 0) return 'منطقه ارسال را انتخاب کنید';
  if (!isBulkRange(range)) return 'اپراتور نامعتبر است';
  if (!Number.isInteger(count) || (count as number) < 1) return 'تعداد گیرنده را وارد کنید';
  if ((count as number) > MAX_BULK_COUNT) return `حداکثر ${MAX_BULK_COUNT} گیرنده در هر ارسال تصادفی`;
  const label = typeof target === 'string' ? target.trim().slice(0, 200) : '';
  return { branch: branch as number, range, count: count as number, target: `${label} · ${BULK_RANGES[range].label}` };
}

/**
 * ارسال تصادفی از بانک شماره ملی پیامک: ملی پیامک خودش شماره‌ها را برمی‌دارد و بعد از تأییدش در زمان ارسال می‌فرستد.
 * اول ردیف ثبت می‌شود و بعد AddBulk — تا ارسالی در ملی پیامک بی‌ردیف (و بی‌امکان لغو از پنل) نماند.
 */
async function createBulkCampaign(
  bulk: BulkTarget,
  data: { text: string; createdBy: string },
  line: string,
  sendAt: Date,
  addLink: (tx: Prisma.TransactionClient, campaignId: string) => unknown,
): Promise<{ id: string; scheduled: boolean } | string> {
  const range = BULK_RANGES[bulk.range];
  const available = await getBulkCount(bulk.branch, range.from, range.to).catch(() => null);
  if (available === null) return 'ملی پیامک برای این شاخه تعداد نمی‌دهد؛ یکی از زیرشاخه‌ها (مثلاً یک استان) را انتخاب کنید';
  if (bulk.count > available) return `در این منطقه و اپراتور فقط ${available} شماره هست`;

  const campaign = await prisma.$transaction(async (tx) => {
    const row = await tx.smsCampaign.create({
      data: { ...data, total: bulk.count, status: 'BULK', target: bulk.target, scheduledAt: sendAt },
      select: { id: true },
    });
    await addLink(tx, row.id);
    return row;
  });
  try {
    const bulkId = await addBulk({
      from: line,
      branch: bulk.branch,
      title: bulk.target,
      message: data.text,
      rangeFrom: range.from,
      rangeTo: range.to,
      sendAt,
      count: bulk.count,
    });
    await prisma.smsCampaign.update({ where: { id: campaign.id }, data: { bulkId, bulkStatus: 0 } });
    return { id: campaign.id, scheduled: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await prisma.smsCampaign.update({ where: { id: campaign.id }, data: { status: 'FAILED', error: message, finishedAt: new Date() } });
    return message;
  }
}

/** ثبت ارسال گروهی تازه (فوری یا زمان‌دار، به فهرست شماره‌ها یا تصادفی از بانک شماره)؛ رشته = پیام خطا برای ادمین */
export async function createCampaign(
  input: { text: unknown; includeCustomers: unknown; manual: unknown; scheduledAt?: unknown; link?: unknown; bulk?: unknown },
  createdBy: string,
): Promise<{ id: string; scheduled: boolean } | string> {
  const text = typeof input.text === 'string' ? input.text.trim() : '';
  if (!text) return 'متن پیامک خالی است';
  if (text.length > MAX_CAMPAIGN_TEXT) return `متن پیامک حداکثر ${MAX_CAMPAIGN_TEXT} نویسه`;
  const scheduledAt = parseSchedule(input.scheduledAt);
  if (typeof scheduledAt === 'string') return scheduledAt;
  const linkInput = typeof input.link === 'string' ? input.link.trim() : '';
  const linkPath = linkInput ? parseSitePath(linkInput) : null;
  if (linkInput && !linkPath) return 'لینک باید آدرس صفحه‌ای از همین سایت باشد (مثلاً /blog/...)';
  if (!isSmsConfigured()) return 'اتصال ملی پیامک روی سرور تنظیم نشده است';
  const config = await getSmsConfig();
  if (!config.line) return 'برای ارسال گروهی ابتدا خط اختصاصی را در تنظیمات وارد کنید';

  // لینک کوتاه همراه همان ارسال ساخته می‌شود تا کلیک و درخواست‌ها در گزارش همان ارسال بیاید
  const code = linkPath ? newLinkCode() : null;
  const finalText = composeCampaignText(text, code ? shortLinkUrl(code) : null);
  const addLink = (tx: Prisma.TransactionClient, campaignId: string) =>
    code && linkPath ? tx.smsLink.create({ data: { code, path: linkPath, campaignId } }) : null;

  if (input.bulk != null) {
    const bulk = parseBulk(input.bulk);
    if (typeof bulk === 'string') return bulk;
    return createBulkCampaign(bulk, { text: finalText, createdBy }, config.line, scheduledAt ?? new Date(), addLink);
  }

  const manual = typeof input.manual === 'string' ? parseMobileList(input.manual).valid : [];
  const customers = input.includeCustomers === true ? await customerMobiles() : [];
  const recipients = [...new Set([...customers, ...manual])];
  if (!recipients.length) return 'هیچ گیرنده معتبری انتخاب نشده است';
  if (recipients.length > MAX_CAMPAIGN_RECIPIENTS) return `حداکثر ${MAX_CAMPAIGN_RECIPIENTS} گیرنده در هر ارسال`;

  const data = {
    text: finalText,
    recipients: JSON.stringify(recipients),
    total: recipients.length,
    createdBy,
  };

  if (scheduledAt) {
    return prisma.$transaction(async (tx) => {
      const campaign = await tx.smsCampaign.create({ data: { ...data, status: 'SCHEDULED', scheduledAt }, select: { id: true } });
      await addLink(tx, campaign.id);
      return { id: campaign.id, scheduled: true };
    });
  }

  await expireStaleCampaigns();
  // دو کلیک یا دو تب هم‌زمان نباید دو بار برای همه بفرستد: بررسی و ثبت زیر یک قفل دیتابیس
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CAMPAIGN_LOCK_ID})`;
    if (await tx.smsCampaign.count({ where: { status: 'SENDING' } })) return 'یک ارسال گروهی دیگر هنوز در جریان است';
    const campaign = await tx.smsCampaign.create({ data: { ...data, startedAt: new Date() }, select: { id: true } });
    await addLink(tx, campaign.id);
    return { id: campaign.id, scheduled: false };
  });
}

/** لغو ارسال زمان‌داری که هنوز شروع نشده؛ false = پیدا نشد یا دیگر زمان‌دار نیست */
export async function cancelCampaign(id: string): Promise<boolean> {
  const campaign = await prisma.smsCampaign.findUnique({ where: { id }, select: { status: true, bulkId: true, bulkStatus: true } });
  if (campaign?.status === 'BULK') {
    if (!campaign.bulkId || !isBulkCancelable(campaign.bulkStatus)) return false;
    // خطای ملی پیامک (مثلاً ارسال همین حالا شروع شده) به ادمین نشان داده می‌شود
    await removeBulk(campaign.bulkId);
    await prisma.smsCampaign.update({ where: { id }, data: { status: 'CANCELED', bulkStatus: 6, finishedAt: new Date() } });
    return true;
  }
  const { count } = await prisma.smsCampaign.updateMany({
    where: { id, status: 'SCHEDULED' },
    data: { status: 'CANCELED', finishedAt: new Date() },
  });
  return count === 1;
}

/**
 * برداشتن یک ارسال زمان‌دارِ موعدرسیده (قدیمی‌ترین) — زیر همان قفل ارسال فوری: تا ارسال دیگری در جریان است شروع نمی‌شود
 * (دقیقه بعد دوباره)، تا یک مشتری دو پیامک هم‌زمان نگیرد. UPDATE شرطی یعنی هر ارسال فقط یک بار برداشته می‌شود.
 */
async function claimDueCampaign(): Promise<string | null> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CAMPAIGN_LOCK_ID})`;
    if (await tx.smsCampaign.count({ where: { status: 'SENDING' } })) return null;
    const due = await tx.smsCampaign.findFirst({
      where: { status: 'SCHEDULED', scheduledAt: { lte: new Date() } },
      orderBy: { scheduledAt: 'asc' },
      select: { id: true },
    });
    if (!due) return null;
    const { count } = await tx.smsCampaign.updateMany({
      where: { id: due.id, status: 'SCHEDULED' },
      data: { status: 'SENDING', startedAt: new Date() },
    });
    return count === 1 ? due.id : null;
  });
}

/** ارسال تصادفی بیش از این مدت پیگیری نمی‌شود (ملی پیامک تأیید یا ردش کرده) */
const BULK_TRACK_MS = 30 * 86_400_000;
const BULK_CHECKS_PER_TICK = 10;

/** وضعیت و آمار ارسال‌های تصادفیِ هنوز تمام‌نشده از ملی پیامک (GetBulkStatus) */
async function refreshBulkCampaigns() {
  const campaigns = await prisma.smsCampaign.findMany({
    where: {
      status: 'BULK',
      bulkId: { not: null },
      createdAt: { gte: new Date(Date.now() - BULK_TRACK_MS) },
      OR: [{ bulkStatus: null }, { bulkStatus: { lte: 2 } }],
    },
    orderBy: { createdAt: 'desc' },
    take: BULK_CHECKS_PER_TICK,
    select: { id: true, bulkId: true },
  });
  for (const c of campaigns) {
    if (c.bulkId === null) continue;
    try {
      const { status, sent, failed } = await getBulkStatus(c.bulkId);
      await prisma.smsCampaign.update({
        where: { id: c.id },
        data: { bulkStatus: status, sent, failed, ...(!isBulkPending(status) && { finishedAt: new Date() }) },
      });
    } catch (error) {
      console.warn(`[sms] bulk status ${c.bulkId} failed:`, error);
    }
  }
}

/** ارسال‌های زمان‌دارِ موعدرسیده، یکی پس از دیگری به ترتیب زمان */
export async function runDueCampaigns() {
  for (let id = await claimDueCampaign(); id; id = await claimDueCampaign()) await runCampaign(id);
}

let schedulerStarted = false;
let ticking = false;

/** زمان‌بند ارسال زمان‌دار — یک بار هنگام بالا آمدن سرور (instrumentation)؛ هر دقیقه موعدرسیده‌ها را می‌فرستد و وضعیت تحویل را می‌پرسد */
export function startSmsScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;
  const tick = async () => {
    // ارسال طولانی (چند هزار گیرنده) نباید با دقیقه بعد هم‌پوشانی کند
    if (ticking) return;
    ticking = true;
    try {
      await expireStaleCampaigns();
      await runDueCampaigns();
      await refreshBulkCampaigns();
      await refreshDeliveries();
    } catch (error) {
      console.error('[sms] scheduler tick failed:', error);
    } finally {
      ticking = false;
    }
  };
  setInterval(tick, SCHEDULER_INTERVAL_MS).unref();
  void tick();
}

/** ارسال دسته‌دسته؛ خطای جدی (اعتبار، خط، حساب) ادامه را متوقف می‌کند و بقیه ناموفق ثبت می‌شوند */
export async function runCampaign(id: string) {
  const campaign = await prisma.smsCampaign.findUnique({ where: { id } });
  if (!campaign || campaign.status !== 'SENDING') return;

  const recipients: string[] = JSON.parse(campaign.recipients);
  // شناسه‌های ارسال برای وضعیت تحویل (lib/sms-delivery.ts)
  const recIds: string[] = [];
  let sent = 0;
  let failed = 0;
  let lastError = '';
  try {
    const { line } = await getSmsConfig();
    for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
      const batch = recipients.slice(i, i + BATCH_SIZE);
      try {
        recIds.push(...(await sendText(batch, line, campaign.text)));
        sent += batch.length;
      } catch (error) {
        if (error instanceof SmsError && FATAL_SMS_ERRORS.has(error.code)) throw error;
        failed += batch.length;
        lastError = error instanceof Error ? error.message : String(error);
      }
      await prisma.smsCampaign.update({ where: { id }, data: { sent, failed, recIds: JSON.stringify(recIds) } });
      if (i + BATCH_SIZE < recipients.length) await new Promise((resolve) => setTimeout(resolve, BATCH_PAUSE_MS));
    }
    await prisma.smsCampaign.update({ where: { id }, data: { status: 'DONE', error: lastError, finishedAt: new Date() } });
  } catch (error) {
    console.error('[sms] campaign failed:', error);
    await prisma.smsCampaign
      .update({
        where: { id },
        data: {
          status: 'FAILED',
          sent,
          failed: recipients.length - sent,
          error: error instanceof Error ? error.message : String(error),
          finishedAt: new Date(),
        },
      })
      .catch((e) => console.error('[sms] campaign status update failed:', e));
  }
}
