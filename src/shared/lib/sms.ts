import { prisma } from '@/shared/lib/prisma';
import { siteConfig } from '@/shared/config/site';
import { latinDigits } from '@/shared/lib/utils';
import { ORDER_STEPS } from '@/shared/lib/order-status';
import {
  SMS_CONFIG_KEY,
  SMS_TEMPLATES,
  fillTemplate,
  normalizeMobile,
  parseSmsConfig,
  type SmsConfig,
  type SmsTemplateKey,
} from '@/shared/lib/sms-config';

/**
 * پیامک با API سامانه sms.ir (api.sms.ir/v1، هدر X-API-KEY).
 *  - پیام خدماتی با قالب تأییدشده از خط خدماتی (POST /send/verify) — شناسه قالب‌ها در پنل ادمین «پیامک»؛
 *    بدون شناسه قالب، اگر خط اختصاصی تنظیم شده باشد همان متن از آن خط می‌رود (POST /send/bulk).
 *  - ارسال گروهی تبلیغاتی فقط از خط اختصاصی (lib/sms-campaign.ts).
 *
 * متغیرهای محیطی سرور:
 *   SMSIR_API_KEY      کلید API پنل sms.ir (برنامه‌نویسان ← لیست کلیدهای API) — بدون آن هیچ پیامکی ارسال نمی‌شود
 *   SMS_ADMIN_MOBILE   موبایل(های) مدیر با کاما، وقتی در پنل ادمین موبایلی وارد نشده — پیش‌فرض: موبایل تنظیمات سایت
 *
 * خطای ارسال هیچ‌وقت ثبت درخواست مشتری را خراب نمی‌کند؛ نتیجه هر ارسال در SmsLog ثبت می‌شود.
 */

const API = 'https://api.sms.ir/v1';

/** خبر تکراری برای یک شماره در این بازه فرستاده نمی‌شود (فرم چندبار زده شده) */
const DUPLICATE_WINDOW_MS = 10 * 60_000;
/** سقف خبر درخواست به مدیر در هر ساعت — فرم عمومی است و اسپم نباید اعتبار پنل را تمام کند */
const HOURLY_ADMIN_NOTICES = 30;
/** سقف طول مقدار هر متغیر قالب در sms.ir (بیشتر از آن خطای 113) */
const MAX_PARAM_LENGTH = 25;

/** کدهای مستند وضعیت پاسخ sms.ir (status)؛ بقیه با پیام خود sms.ir نشان داده می‌شوند */
const ERRORS: Record<string, string> = {
  '0': 'خطای سامانه sms.ir',
  '10': 'کلید API نامعتبر است',
  '102': 'اعتبار پنل کافی نیست',
  '104': 'شماره موبایل نامعتبر است',
  '105': 'بیش از ۱۰۰ شماره در یک درخواست',
  '113': 'مقدار متغیر قالب بیش از ۲۵ نویسه است',
};

/** خطاهایی که ادامه ارسال گروهی را بی‌فایده می‌کنند */
export const FATAL_SMS_ERRORS = new Set(['10', '102']);

export class SmsError extends Error {
  constructor(message: string, readonly code = '') {
    super(message);
  }
}

export function isSmsConfigured(): boolean {
  return Boolean(process.env.SMSIR_API_KEY);
}

type SmsirResponse<T> = { status?: number; message?: string; data?: T };

async function call<T>(path: string, body?: object): Promise<T> {
  const key = process.env.SMSIR_API_KEY;
  if (!key) throw new SmsError('SMSIR_API_KEY روی سرور تنظیم نشده است');

  const res = await fetch(`${API}/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'X-API-KEY': key, Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const json: SmsirResponse<T> | null = await res.json().catch(() => null);
  if (!json) throw new SmsError(`پاسخ نامعتبر از sms.ir (HTTP ${res.status})`);
  if (json.status !== 1) {
    const code = String(json.status ?? res.status);
    throw new SmsError(ERRORS[code] ?? `خطای sms.ir: ${json.message || `کد ${code}`}`, code);
  }
  return json.data as T;
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** مقدار متغیر قالب: یک خط و حداکثر ۲۵ نویسه */
const cleanArg = (value: string) => latinDigits(value).replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_PARAM_LENGTH);

/** شناسه پیامک sms.ir (messageId) — شناسه‌های ۱۹ رقمی ملی پیامکِ گزارش‌های قدیمی را جدا می‌کند */
export const isMessageId = (value: string) => /^\d{1,15}$/.test(value);

/** پیام قالب‌دار از خط خدماتی؛ خروجی: شناسه پیامک */
async function sendTemplate(to: string, kind: SmsTemplateKey, templateId: number, args: readonly string[]): Promise<string> {
  const names: readonly string[] = SMS_TEMPLATES[kind].params;
  const parameters = names.map((name, i) => ({ name, value: cleanArg(args[i] ?? '') }));
  const data = await call<{ messageId: number }>('send/verify', { mobile: to, templateId, parameters });
  return String(data.messageId);
}

/** متن آزاد از خط اختصاصی به حداکثر ۱۰۰ شماره در یک درخواست؛ خروجی: شناسه پیامک هر گیرنده */
export async function sendText(to: readonly string[], from: string, text: string): Promise<string[]> {
  const data = await call<{ messageIds: number[] }>('send/bulk', { lineNumber: Number(from), messageText: text, mobiles: to });
  return (data.messageIds ?? []).map(String);
}

/** وضعیت تحویل یک پیامک (کدهای SMS_DELIVERY در sms-config)؛ null = هنوز گزارشی نیامده */
export async function getDelivery(messageId: string): Promise<number | null> {
  const data = await call<{ deliveryState: number | null } | null>(`send/${messageId}`);
  return typeof data?.deliveryState === 'number' ? data.deliveryState : null;
}

/** اعتبار باقی‌مانده پنل sms.ir */
export async function getCredit(): Promise<number> {
  return Number(await call<number>('credit')) || 0;
}

export async function getSmsConfig(): Promise<SmsConfig> {
  const row = await prisma.siteSettings.findUnique({ where: { key: SMS_CONFIG_KEY }, select: { value: true } });
  return parseSmsConfig(row?.value);
}

/** موبایل‌هایی که خبر درخواست جدید را می‌گیرند: پنل ادمین ← SMS_ADMIN_MOBILE ← موبایل تنظیمات سایت */
export async function adminMobiles(config: SmsConfig): Promise<string[]> {
  if (config.adminMobiles.length) return config.adminMobiles;
  const fromEnv = process.env.SMS_ADMIN_MOBILE?.split(',').map((m) => m.trim()).filter(Boolean);
  if (fromEnv?.length) return fromEnv;
  const setting = await prisma.siteSettings.findUnique({ where: { key: 'contact_mobile' }, select: { value: true } });
  return [setting?.value || siteConfig.mobile].filter(Boolean);
}

async function log(data: { kind: string; to: string; ok: boolean; ref: string; detail: string }) {
  await prisma.smsLog.create({ data: { ...data, detail: data.detail.slice(0, 300) } }).catch((e) => console.error('[sms] log failed:', e));
}

/**
 * یک پیام خدماتی: با شناسه قالب از خط خدماتی، وگرنه متن کامل از خط اختصاصی. نتیجه در SmsLog ثبت می‌شود.
 * بدون شناسه قالب و خط، ناموفق در گزارش ثبت می‌شود؛ خطای ارسال را برمی‌گرداند تا تست پنل نشانش دهد.
 */
export async function deliver(kind: SmsTemplateKey, to: string, args: readonly string[], ref = '', config?: SmsConfig) {
  const cfg = config ?? (await getSmsConfig());
  const mobile = normalizeMobile(to);
  const templateId = cfg.templates[kind];
  if (!isSmsConfigured()) return console.warn(`[sms] credentials not set — skipped ${kind}`);
  if (!mobile) return console.warn(`[sms] invalid mobile — skipped ${kind}`);
  if (!templateId && !cfg.line) {
    // تنظیمی است که خود ادمین در پنل «پیامک» درست می‌کند — در گزارش همان صفحه دیده شود
    return log({ kind, to: mobile, ok: false, ref, detail: 'شناسه قالب یا خط اختصاصی در پنل پیامک تنظیم نشده' });
  }

  try {
    const id = templateId
      ? await sendTemplate(mobile, kind, templateId, args)
      : ((await sendText([mobile], cfg.line, fillTemplate(kind, args.map(cleanArg))))[0] ?? '');
    await log({ kind, to: mobile, ok: true, ref, detail: id });
  } catch (error) {
    await log({ kind, to: mobile, ok: false, ref, detail: errorText(error) });
    throw error;
  }
}

/** ارسال بدون شکستن جریان اصلی — در after() صدا زده می‌شود */
async function safe(task: () => Promise<unknown>) {
  try {
    await task();
  } catch (error) {
    console.error('[sms] send failed:', error);
  }
}

/**
 * فرم‌های عمومی (تماس، پیش‌فاکتور) بدون ورود ارسال می‌شوند: برای یک موبایل در ۱۰ دقیقه فقط یک بار و در هر ساعت حداکثر
 * HOURLY_ADMIN_NOTICES پیامک از این نوع — تا اسپم اعتبار پنل را تمام نکند و شماره کسی بمباران نشود.
 * سقف نرم است (شمارش قبل از ارسال)؛ چند درخواست هم‌زمان ممکن است کمی از آن بگذرند.
 */
async function throttled(kind: SmsTemplateKey, ref: string): Promise<boolean> {
  const [duplicate, lastHour] = await Promise.all([
    ref ? prisma.smsLog.count({ where: { kind, ref, createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) } } }) : 0,
    prisma.smsLog.count({ where: { kind, createdAt: { gte: new Date(Date.now() - 3_600_000) } } }),
  ]);
  if (duplicate) console.warn(`[sms] ${kind} for the same mobile was just sent — skipped`);
  else if (lastHour >= HOURLY_ADMIN_NOTICES) console.warn(`[sms] hourly ${kind} limit reached — skipped`);
  return duplicate > 0 || lastHour >= HOURLY_ADMIN_NOTICES;
}

/** درخواست مشاوره / پیام فرم تماس: خبر به مدیر */
export function notifyConsultRequested(m: { name: string; phone: string | null; subject: string | null }) {
  return safe(async () => {
    const ref = normalizeMobile(m.phone ?? '') ?? '';
    if (await throttled('adminConsult', ref)) return;

    const config = await getSmsConfig();
    const admins = await adminMobiles(config);
    const args = [m.name, ref || '—', m.subject || 'درخواست مشاوره'];
    await Promise.all(admins.map((a) => safe(() => deliver('adminConsult', a, args, ref, config))));
  });
}

type QuoteInfo = { number: string; token: string; customerName: string; customerPhone: string };

/** درخواست پیش‌فاکتور جدید: خبر به مدیر + تأیید ثبت به مشتری */
export function notifyQuoteRequested(q: QuoteInfo) {
  return safe(async () => {
    // ref = موبایل مشتری: فرم عمومی است و شماره را هر کسی می‌تواند وارد کند
    const ref = normalizeMobile(q.customerPhone) ?? '';
    if (await throttled('adminNewQuote', ref)) return;
    const config = await getSmsConfig();
    const admins = await adminMobiles(config);
    await Promise.all([
      ...admins.map((a) => safe(() => deliver('adminNewQuote', a, [q.number, q.customerName, q.customerPhone], ref, config))),
      safe(() => deliver('quoteReceived', q.customerPhone, [q.customerName, q.number], ref, config)),
    ]);
  });
}

/** پیش‌فاکتور تأیید و صادر شد: لینک مشاهده به مشتری */
export function notifyQuoteIssued(q: QuoteInfo) {
  // لینک کامل در متغیر نمی‌آید؛ دامنه در متن قالب است و خود توکن (۲۴ نویسه، زیر سقف ۲۵ نویسه sms.ir) به /q/s/<token> می‌رود
  return safe(() => deliver('quoteIssued', q.customerPhone, [q.customerName, q.number, q.token], q.number));
}

/** مرحله جدید سفارش (آماده‌سازی، بارگیری، ارسال، تحویل) */
export function notifyOrderStatus(q: QuoteInfo, status: string) {
  const step = ORDER_STEPS.find((s) => s.key === status);
  if (!step) return Promise.resolve();
  return safe(() => deliver('orderStatus', q.customerPhone, [q.number, step.label], q.number));
}

/** پیام آزمایشی از پنل ادمین: یک الگو با مقدارهای نمونه، یا متن ساده از خط اختصاصی */
export async function sendTest(to: string, kind: SmsTemplateKey | 'line'): Promise<void> {
  const config = await getSmsConfig();
  const mobile = normalizeMobile(to);
  if (!isSmsConfigured()) throw new SmsError('SMSIR_API_KEY روی سرور تنظیم نشده است');
  if (!mobile) throw new SmsError('شماره موبایل نامعتبر است');

  if (kind !== 'line') {
    if (!config.templates[kind] && !config.line) throw new SmsError('برای این پیام نه شناسه قالب وارد شده و نه خط اختصاصی');
    return deliver(kind, mobile, SMS_TEMPLATES[kind].sample, 'test', config);
  }

  if (!config.line) throw new SmsError('خط اختصاصی تنظیم نشده است');
  try {
    const [id = ''] = await sendText([mobile], config.line, `پیام آزمایشی پنل پیامک ${siteConfig.name}`);
    await log({ kind: 'test', to: mobile, ok: true, ref: 'test', detail: id });
  } catch (error) {
    await log({ kind: 'test', to: mobile, ok: false, ref: 'test', detail: errorText(error) });
    throw error;
  }
}
