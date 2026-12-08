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
 * پیامک با وب‌سرویس ملی پیامک (rest.payamak-panel.com).
 *  - پیام خدماتی با الگوی تأییدشده از «خط خدماتی اشتراکی» (BaseServiceNumber) — کد الگوها در پنل ادمین «پیامک»؛
 *    بدون کد الگو، اگر خط اختصاصی تنظیم شده باشد همان متن از آن خط می‌رود (SendSMS).
 *  - ارسال گروهی تبلیغاتی فقط از خط اختصاصی (lib/sms-campaign.ts).
 *
 * متغیرهای محیطی سرور:
 *   MELIPAYAMAK_USERNAME   نام کاربری پنل ملی پیامک
 *   MELIPAYAMAK_PASSWORD   کلید وب‌سرویس (توسعه دهندگان ← وب سرویس & API) — بدون این دو هیچ پیامکی ارسال نمی‌شود
 *   SMS_ADMIN_MOBILE       موبایل(های) مدیر با کاما، وقتی در پنل ادمین موبایلی وارد نشده — پیش‌فرض: موبایل تنظیمات سایت
 *
 * خطای ارسال هیچ‌وقت ثبت درخواست مشتری را خراب نمی‌کند؛ نتیجه هر ارسال در SmsLog ثبت می‌شود.
 */

const API = 'https://rest.payamak-panel.com/api/SendSMS';

/** خبر تکراری برای یک شماره در این بازه فرستاده نمی‌شود (فرم چندبار زده شده) */
const DUPLICATE_WINDOW_MS = 10 * 60_000;
/** سقف خبر درخواست به مدیر در هر ساعت — فرم عمومی است و اسپم نباید اعتبار پنل را تمام کند */
const HOURLY_ADMIN_NOTICES = 30;

/** کدهای خطای مستند ملی پیامک (Value/RetStatus) */
const ERRORS: Record<string, string> = {
  '0': 'نام کاربری یا کلید وب‌سرویس اشتباه است',
  '2': 'اعتبار پنل کافی نیست',
  '3': 'سقف ارسال روزانه پر شده است',
  '4': 'سقف حجم ارسال پر شده است',
  '5': 'شماره خط فرستنده معتبر نیست',
  '6': 'سامانه ملی پیامک در حال به‌روزرسانی است',
  '7': 'متن حاوی کلمه فیلترشده است',
  '9': 'ارسال از خط عمومی با وب‌سرویس ممکن نیست',
  '10': 'حساب کاربری فعال نیست',
  '11': 'ارسال نشد',
  '12': 'مدارک حساب کاربری کامل نیست',
  '14': 'متن حاوی لینک است',
  '15': 'برای ارسال به چند شماره «لغو11» در انتهای متن لازم است',
  '16': 'شماره گیرنده‌ای پیدا نشد',
  '17': 'متن پیامک خالی است',
  '35': 'شماره در لیست سیاه مخابرات است',
  '-1': 'دسترسی وب‌سرویس غیرفعال است',
  '-4': 'کد الگو نامعتبر است یا هنوز تأیید نشده',
  '-5': 'متغیرها با متن الگو نمی‌خوانند',
  '-10': 'در متغیرها لینک هست',
};

/** خطاهایی که ادامه ارسال گروهی را بی‌فایده می‌کنند */
export const FATAL_SMS_ERRORS = new Set(['0', '2', '5', '9', '10', '12', '-1']);

export class SmsError extends Error {
  constructor(message: string, readonly code = '') {
    super(message);
  }
}

export function isSmsConfigured(): boolean {
  return Boolean(process.env.MELIPAYAMAK_USERNAME && process.env.MELIPAYAMAK_PASSWORD);
}

type MeliResponse = { Value?: string | number; RetStatus?: number; StrRetStatus?: string };

async function call(method: string, params: Record<string, string>): Promise<MeliResponse> {
  const username = process.env.MELIPAYAMAK_USERNAME;
  const password = process.env.MELIPAYAMAK_PASSWORD;
  if (!username || !password) throw new SmsError('MELIPAYAMAK_USERNAME / MELIPAYAMAK_PASSWORD روی سرور تنظیم نشده است');

  const res = await fetch(`${API}/${method}`, {
    method: 'POST',
    body: new URLSearchParams({ username, password, ...params }),
    signal: AbortSignal.timeout(15_000),
  });
  const data: MeliResponse | null = await res.json().catch(() => null);
  if (!res.ok || !data) throw new SmsError(`پاسخ نامعتبر از ملی پیامک (HTTP ${res.status})`);
  return data;
}

function apiError(data: MeliResponse): SmsError {
  const code = String(data.Value ?? data.RetStatus ?? '');
  return new SmsError(ERRORS[code] ?? `خطای ملی پیامک (کد ${code || '?'} ${data.StrRetStatus ?? ''})`.trim(), code);
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** متغیرهای الگو با «;» از هم جدا می‌شوند — «;» و خط جدید داخل مقدار نباید باشد */
const cleanArg = (value: string) => latinDigits(value).replace(/[;\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);

/** پیام الگودار از خط خدماتی اشتراکی؛ خروجی: شناسه ارسال */
async function sendTemplate(to: string, bodyId: number, args: readonly string[]): Promise<string> {
  const data = await call('BaseServiceNumber', { to, bodyId: String(bodyId), text: args.map(cleanArg).join(';') });
  // موفق: Value شناسه پیامک است (بیش از ۱۵ رقم)؛ در غیر این صورت کد خطا
  const value = String(data.Value ?? '');
  if (!isRecId(value)) throw apiError(data);
  return value;
}

/** شناسه ارسال ملی پیامک (recId) عددی بلند است؛ کد خطا یک تا سه رقم */
export const isRecId = (value: string) => /^\d{15,}$/.test(value);

/** متن آزاد از خط اختصاصی به حداکثر ۱۰۰ شماره در یک درخواست؛ خروجی: شناسه‌های ارسال (recId) که ملی پیامک برگرداند */
export async function sendText(to: readonly string[], from: string, text: string): Promise<string[]> {
  const data = await call('SendSMS', { to: to.join(','), from, text, isFlash: 'false' });
  // RetStatus=1 با Value کد خطا هم برمی‌گردد (مثلاً «11» = ارسال نشد) — آن را موفق حساب نکن
  const value = String(data.Value ?? '');
  if (data.RetStatus !== 1 || Object.hasOwn(ERRORS, value)) throw apiError(data);
  return value.split(',').map((id) => id.trim()).filter(isRecId);
}

/** وضعیت تحویل یک پیامک با شناسه ارسالش (کدهای SMS_DELIVERY در sms-config) */
export async function getDelivery(recId: string): Promise<number> {
  const data = await call('GetDeliveries2', { recId });
  const code = Number(data.Value);
  if (data.RetStatus !== 1 || !Number.isInteger(code)) throw apiError(data);
  return code;
}

/** اعتبار باقی‌مانده پنل (همان عددی که پنل ملی پیامک نشان می‌دهد) */
export async function getCredit(): Promise<number> {
  const data = await call('GetCredit', {});
  if (data.RetStatus !== 1) throw apiError(data);
  return Number(data.Value) || 0;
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
 * یک پیام خدماتی: با کد الگو از خط خدماتی، وگرنه متن کامل از خط اختصاصی. نتیجه در SmsLog ثبت می‌شود.
 * بدون کد الگو و خط، ناموفق در گزارش ثبت می‌شود؛ خطای ارسال را برمی‌گرداند تا تست پنل نشانش دهد.
 */
export async function deliver(kind: SmsTemplateKey, to: string, args: readonly string[], ref = '', config?: SmsConfig) {
  const cfg = config ?? (await getSmsConfig());
  const mobile = normalizeMobile(to);
  const bodyId = cfg.templates[kind];
  if (!isSmsConfigured()) return console.warn(`[sms] credentials not set — skipped ${kind}`);
  if (!mobile) return console.warn(`[sms] invalid mobile — skipped ${kind}`);
  if (!bodyId && !cfg.line) {
    // تنظیمی است که خود ادمین در پنل «پیامک» درست می‌کند — در گزارش همان صفحه دیده شود
    return log({ kind, to: mobile, ok: false, ref, detail: 'کد الگو یا خط اختصاصی در پنل پیامک تنظیم نشده' });
  }

  try {
    const id = bodyId
      ? await sendTemplate(mobile, bodyId, args)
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
  // لینک کامل در متغیر رد می‌شود (خطای ‎-10)؛ دامنه در متن الگوست و فقط کد hex توکن به /q/s/<hex> می‌رود
  const code = Buffer.from(q.token, 'base64url').toString('hex');
  return safe(() => deliver('quoteIssued', q.customerPhone, [q.customerName, q.number, code], q.number));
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
  if (!isSmsConfigured()) throw new SmsError('MELIPAYAMAK_USERNAME / MELIPAYAMAK_PASSWORD روی سرور تنظیم نشده است');
  if (!mobile) throw new SmsError('شماره موبایل نامعتبر است');

  if (kind !== 'line') {
    if (!config.templates[kind] && !config.line) throw new SmsError('برای این پیام نه کد الگو وارد شده و نه خط اختصاصی');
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
