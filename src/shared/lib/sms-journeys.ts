import { prisma } from '@/shared/lib/prisma';
import { cleanPath, isBotUserAgent } from '@/shared/lib/leads';
import { isLinkCode, SMS_REF_MAX_AGE } from '@/shared/lib/sms-links';

/**
 * مسیر بازدیدکننده‌ای که از لینک کوتاه پیامک (/s/<code>) آمده: هر باز شدن لینک یک SmsVisit است (ok، ربات
 * پیش‌نمایش‌گر یا کد اشتباه) و قدم‌های بعدی (صفحه‌ها، تماس، واتس‌اپ، فرم، پیش‌فاکتور) SmsVisitEvent.
 * بدون IP، شماره یا user-agent کامل؛ فقط نوع دستگاه.
 */

/** شناسه بازدید (httpOnly) — قدم‌ها فقط با همین به بازدید وصل می‌شوند */
export const SMS_VISIT_COOKIE = 'sms_visit';
/** کوکی قابل‌خواندن در مرورگر: ردیاب کلاینت فقط برای بازدیدکننده پیامکی درخواست می‌فرستد */
export const SMS_JOURNEY_FLAG = 'sms_j';
/** صفحه‌های بازدیدشده تا این مدت بعد از کلیک ثبت می‌شوند؛ تماس/فرم/پیش‌فاکتور تا SMS_REF_MAX_AGE */
export const JOURNEY_VIEW_WINDOW = 86_400;
/** سقف قدم‌های ثبت‌شده هر بازدید — جلوی پر شدن جدول با رفرش‌های پشت سر هم */
const MAX_EVENTS_PER_VISIT = 60;
/** همان صفحه در این فاصله دوباره ثبت نمی‌شود */
const REPEAT_VIEW_MS = 10_000;
const MAX_CODE_LOG = 40;
/** لینک خراب فقط اگر شبیه کد لینک باشد (اشتباه تایپ/کپی) ثبت می‌شود، و روزی حداکثر این تعداد — /s/ عمومی است */
const INVALID_CODE_LOGGABLE = /^[a-z0-9]{3,12}$/i;
const MAX_INVALID_PER_DAY = 200;
/** بازدیدها و قدم‌هایشان بعد از این مدت پاک می‌شوند تا جدول بی‌انتها بزرگ نشود */
const VISIT_RETENTION_DAYS = 180;
const DAY_MS = 86_400_000;
const VISIT_ID = /^[a-z0-9]{20,32}$/;

export const JOURNEY_EVENT_TYPES = ['view', 'phone', 'whatsapp', 'form', 'quote'] as const;
export type JourneyEventType = (typeof JOURNEY_EVENT_TYPES)[number];

function deviceOf(ua: string): string {
  if (/ipad|tablet/i.test(ua)) return 'tablet';
  if (/mobi|android|iphone/i.test(ua)) return 'mobile';
  return 'desktop';
}

/**
 * باز شدن لینک کوتاه: کد ناموجود → invalid (برای پیدا کردن لینک خراب/اشتباه‌تایپ‌شده)، پیش‌نمایش‌گر → bot (کلیک
 * شمرده نمی‌شود)، بقیه → کلیک + بازدید تازه. path = مقصد (null یعنی چنین لینکی نیست)، visitId فقط برای بازدید واقعی.
 */
export async function startSmsVisit(code: string, userAgent: string | null): Promise<{ path: string | null; visitId: string | null }> {
  const link = isLinkCode(code) ? await prisma.smsLink.findUnique({ where: { code }, select: { path: true } }) : null;
  if (!link) {
    if (INVALID_CODE_LOGGABLE.test(code)) {
      const today = await prisma.smsVisit.count({ where: { status: 'invalid', createdAt: { gte: new Date(Date.now() - DAY_MS) } } });
      if (today < MAX_INVALID_PER_DAY) await prisma.smsVisit.create({ data: { code: code.slice(0, MAX_CODE_LOG), status: 'invalid' } });
    }
    return { path: null, visitId: null };
  }
  if (isBotUserAgent(userAgent)) {
    await prisma.smsVisit.create({ data: { code, status: 'bot' } });
    return { path: link.path, visitId: null };
  }
  const [visit] = await prisma.$transaction([
    prisma.smsVisit.create({ data: { code, status: 'ok', device: deviceOf(userAgent ?? '') }, select: { id: true } }),
    prisma.smsLink.update({ where: { code }, data: { clicks: { increment: 1 } } }),
  ]);
  return { path: link.path, visitId: visit.id };
}

/** یک قدم مسیر؛ بازدید باید واقعی (ok) و در بازه باشد — صفحه‌ها یک روز، اقدام مشتری تا پایان اعتبار کوکی پیامک */
export async function recordSmsJourneyEvent(visitId: string | undefined, type: JourneyEventType, path: unknown): Promise<void> {
  if (!visitId || !VISIT_ID.test(visitId)) return;
  const visit = await prisma.smsVisit.findUnique({ where: { id: visitId }, select: { status: true, createdAt: true } });
  if (!visit || visit.status !== 'ok') return;
  const windowSeconds = type === 'view' ? JOURNEY_VIEW_WINDOW : SMS_REF_MAX_AGE;
  if (Date.now() - visit.createdAt.getTime() > windowSeconds * 1000) return;
  if ((await prisma.smsVisitEvent.count({ where: { visitId } })) >= MAX_EVENTS_PER_VISIT) return;
  const cleaned = cleanPath(path);
  if (type === 'view') {
    // رفرش یا اجرای دوباره همان صفحه چند ثانیه بعد، صفحه تازه نیست
    const last = await prisma.smsVisitEvent.findFirst({ where: { visitId }, orderBy: { createdAt: 'desc' }, select: { type: true, path: true, createdAt: true } });
    if (last?.type === 'view' && last.path === cleaned && Date.now() - last.createdAt.getTime() < REPEAT_VIEW_MS) return;
  }
  await prisma.smsVisitEvent.create({ data: { visitId, type, path: cleaned } });
}

let lastPrune = 0;

/** پاک‌کردن بازدیدهای قدیمی؛ از زمان‌بند پیامک (هر دقیقه) صدا زده می‌شود ولی روزی یک بار اجرا می‌شود */
export async function pruneOldSmsVisits(): Promise<void> {
  if (Date.now() - lastPrune < DAY_MS) return;
  lastPrune = Date.now();
  const cutoff = new Date(Date.now() - VISIT_RETENTION_DAYS * DAY_MS);
  const old = await prisma.smsVisit.findMany({ where: { createdAt: { lt: cutoff } }, select: { id: true }, take: 5000 });
  if (!old.length) return;
  const ids = old.map((v) => v.id);
  await prisma.$transaction([
    prisma.smsVisitEvent.deleteMany({ where: { visitId: { in: ids } } }),
    prisma.smsVisit.deleteMany({ where: { id: { in: ids } } }),
  ]);
}

// ───────────────────────────── گزارش پنل ─────────────────────────────

/** تعداد ارسال‌های اخیری که در جدول خلاصه می‌آیند */
const REPORT_LINKS = 30;
/** تعداد مسیرهای اخیر در فهرست جزئیات */
const REPORT_JOURNEYS = 50;
const REPORT_INVALID = 20;

export type SmsLinkJourneyStats = {
  code: string;
  path: string;
  createdAt: string;
  /** متن، منطقه و آمار ارسال (اگر لینک به ارسالی وصل است) */
  campaign: { text: string; target: string; status: string; total: number; sent: number } | null;
  visits: number;
  bots: number;
  /** میانگین صفحه دیده‌شده در هر بازدید */
  pagesPerVisit: number;
  /** بازدیدهایی که دست‌کم یک تماس/واتس‌اپ/فرم/پیش‌فاکتور داشتند */
  converted: number;
  actions: Record<Exclude<JourneyEventType, 'view'>, number>;
};

export type SmsJourney = {
  id: string;
  code: string;
  device: string;
  createdAt: string;
  events: { type: JourneyEventType; path: string; at: string }[];
};

export type SmsJourneyReport = {
  links: SmsLinkJourneyStats[];
  journeys: SmsJourney[];
  invalid: { code: string; at: string }[];
};

type LinkAgg = { code: string; visits: bigint; bots: bigint; views: bigint; converted: bigint; phone: bigint; whatsapp: bigint; form: bigint; quote: bigint };

export async function getSmsJourneyReport(code?: string): Promise<SmsJourneyReport> {
  const links = await prisma.smsLink.findMany({
    where: code ? { code } : undefined,
    orderBy: { createdAt: 'desc' },
    take: REPORT_LINKS,
    select: { code: true, path: true, campaignId: true, createdAt: true },
  });
  const codes = links.map((l) => l.code);

  const [campaigns, aggs, visits, invalid] = await Promise.all([
    prisma.smsCampaign.findMany({
      where: { id: { in: links.map((l) => l.campaignId).filter((id): id is string => Boolean(id)) } },
      select: { id: true, text: true, target: true, status: true, total: true, sent: true },
    }),
    codes.length
      ? prisma.$queryRaw<LinkAgg[]>`
          SELECT v."code",
            COUNT(DISTINCT v."id") FILTER (WHERE v."status" = 'ok') AS "visits",
            COUNT(DISTINCT v."id") FILTER (WHERE v."status" = 'bot') AS "bots",
            COUNT(e."id") FILTER (WHERE e."type" = 'view') AS "views",
            COUNT(DISTINCT v."id") FILTER (WHERE e."type" IN ('phone', 'whatsapp', 'form', 'quote')) AS "converted",
            COUNT(e."id") FILTER (WHERE e."type" = 'phone') AS "phone",
            COUNT(e."id") FILTER (WHERE e."type" = 'whatsapp') AS "whatsapp",
            COUNT(e."id") FILTER (WHERE e."type" = 'form') AS "form",
            COUNT(e."id") FILTER (WHERE e."type" = 'quote') AS "quote"
          FROM "SmsVisit" v
          LEFT JOIN "SmsVisitEvent" e ON e."visitId" = v."id"
          WHERE v."code" = ANY(${codes})
          GROUP BY v."code"`
      : Promise.resolve([] as LinkAgg[]),
    prisma.smsVisit.findMany({
      where: { status: 'ok', ...(code ? { code } : {}) },
      orderBy: { createdAt: 'desc' },
      take: REPORT_JOURNEYS,
      select: { id: true, code: true, device: true, createdAt: true },
    }),
    code
      ? Promise.resolve([])
      : prisma.smsVisit.findMany({ where: { status: 'invalid' }, orderBy: { createdAt: 'desc' }, take: REPORT_INVALID, select: { code: true, createdAt: true } }),
  ]);

  const events = visits.length
    ? await prisma.smsVisitEvent.findMany({
        where: { visitId: { in: visits.map((v) => v.id) } },
        orderBy: { createdAt: 'asc' },
        select: { visitId: true, type: true, path: true, createdAt: true },
      })
    : [];

  const campaignOf = new Map(campaigns.map(({ id, ...c }) => [id, c]));
  const aggOf = new Map(aggs.map((a) => [a.code, a]));
  const eventsOf = new Map<string, SmsJourney['events']>();
  for (const e of events) {
    const list = eventsOf.get(e.visitId) ?? [];
    list.push({ type: e.type as JourneyEventType, path: e.path, at: e.createdAt.toISOString() });
    eventsOf.set(e.visitId, list);
  }

  return {
    links: links.map((l) => {
      const a = aggOf.get(l.code);
      const visitCount = Number(a?.visits ?? 0);
      return {
        code: l.code,
        path: l.path,
        createdAt: l.createdAt.toISOString(),
        campaign: l.campaignId ? (campaignOf.get(l.campaignId) ?? null) : null,
        visits: visitCount,
        bots: Number(a?.bots ?? 0),
        pagesPerVisit: visitCount ? Math.round((Number(a?.views ?? 0) / visitCount) * 10) / 10 : 0,
        converted: Number(a?.converted ?? 0),
        actions: { phone: Number(a?.phone ?? 0), whatsapp: Number(a?.whatsapp ?? 0), form: Number(a?.form ?? 0), quote: Number(a?.quote ?? 0) },
      };
    }),
    journeys: visits.map((v) => ({
      id: v.id,
      code: v.code,
      device: v.device,
      createdAt: v.createdAt.toISOString(),
      events: eventsOf.get(v.id) ?? [],
    })),
    invalid: invalid.map((i) => ({ code: i.code, at: i.createdAt.toISOString() })),
  };
}
