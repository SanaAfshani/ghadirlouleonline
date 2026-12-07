import { siteConfig } from '@/shared/config/site';
import { latinDigits } from '@/shared/lib/utils';

/**
 * تعریف‌های پنل پیامک که سرور (lib/sms.ts) و صفحه «پیامک» ادمین هر دو لازم دارند — بدون وابستگی سرور.
 * نام کاربری و کلید وب‌سرویس ملی پیامک فقط در متغیرهای محیطی سرور است؛ این‌جا فقط تنظیمات قابل‌ویرایش در پنل.
 */

const host = new URL(siteConfig.url).host;

/**
 * پیامک‌های خدماتی. متن هر الگو یک بار در پنل ملی پیامک (وب‌سرویس خدماتی اشتراکی) ثبت و تأیید می‌شود و یک کد (bodyId)
 * می‌گیرد که در پنل ادمین وارد می‌شود؛ بعد از آن از خط خدماتی می‌رود و به شماره‌هایی که تبلیغ را بسته‌اند هم می‌رسد.
 * بدون کد، اگر خط اختصاصی تنظیم شده باشد همین متن (با متغیرهای پرشده) از آن خط می‌رود.
 * متغیرها {0}، {1}، ... — لینک کامل در متغیر رد می‌شود، پس دامنه در متن خود الگوست.
 * قوانین ملی پیامک برای تأیید الگو: متن تبلیغاتی نباشد، جمله با فعل تمام شود و نام شرکت (یا لینک سایت) در انتهای متن بیاید.
 * لینک فقط با «اینماد ستاره‌دار» پذیرفته می‌شود (الگوی 610622 به همین دلیل رد شد)؛ پس الگوها لینک ندارند و نام سایت داخل جمله است.
 * متن‌ها عیناً همان نسخه ثبت‌شده در پنل ملی پیامک‌اند (کدها: 610622، 610623، 610625، 610628).
 */
export const SMS_TEMPLATES = {
  adminConsult: {
    label: 'درخواست مشاوره / پیام تماس',
    to: 'مدیر',
    text: `مدیر گرامی، درخواست «{2}» از طرف {0} با شماره {1} در سایت ${siteConfig.name} ثبت شد. لطفاً پیگیری فرمایید.`,
    sample: ['علی رضایی', '09120000000', 'درخواست مشاوره'],
  },
  adminNewQuote: {
    label: 'درخواست پیش‌فاکتور',
    to: 'مدیر',
    text: `مدیر گرامی، درخواست پیش‌فاکتور {0} از طرف {1} با شماره {2} در سایت ${siteConfig.name} ثبت شد. لطفاً بررسی و صادر فرمایید.`,
    sample: ['Q-1405-0001', 'علی رضایی', '09120000000'],
  },
  quoteReceived: {
    label: 'ثبت درخواست پیش‌فاکتور',
    to: 'مشتری',
    text: `{0} عزیز، سلام\nدرخواست پیش‌فاکتور شما با شماره {1} در ${siteConfig.name} ثبت شد. کارشناسان ما به‌زودی آن را بررسی می‌کنند و با شما تماس می‌گیرند.`,
    sample: ['علی رضایی', 'Q-1405-0001'],
  },
  quoteIssued: {
    label: 'صدور پیش‌فاکتور',
    to: 'مشتری',
    text: `{0} عزیز، پیش‌فاکتور {1} شما در ${siteConfig.name} آماده شد. برای مشاهده و دریافت آن روی لینک زیر بزنید.\n${host}/q/s/{2}`,
    sample: ['علی رضایی', 'Q-1405-0001', 'a1b2c3'],
  },
  orderStatus: {
    label: 'تغییر مرحله سفارش',
    to: 'مشتری',
    text: `مشتری گرامی، وضعیت سفارش {0} شما در ${siteConfig.name} به «{1}» تغییر کرد. از اعتماد شما سپاسگزاریم.`,
    sample: ['Q-1405-0001', 'در حال بارگیری'],
  },
} as const satisfies Record<string, { label: string; to: string; text: string; sample: readonly string[] }>;

export type SmsTemplateKey = keyof typeof SMS_TEMPLATES;
export const SMS_TEMPLATE_KEYS = Object.keys(SMS_TEMPLATES) as SmsTemplateKey[];

/** ردیف تنظیمات پیامک در SiteSettings — از خروجی عمومی /api/settings حذف می‌شود (موبایل مدیر) */
export const SMS_CONFIG_KEY = 'sms_config';

export type SmsConfig = {
  /** موبایل(های) مدیر برای خبر درخواست جدید؛ خالی = SMS_ADMIN_MOBILE یا موبایل تنظیمات سایت */
  adminMobiles: string[];
  /** خط اختصاصی ملی پیامک (فرستنده ارسال گروهی و پیام بدون الگو) */
  line: string;
  /** کد الگوی تأییدشده هر پیام — ۰ یعنی هنوز ثبت نشده */
  templates: Record<SmsTemplateKey, number>;
};

/** پایان اجباری پیامک تبلیغاتی (لغو عضویت گیرنده) */
export const OPT_OUT = 'لغو11';
/** سقف گیرنده‌های یک ارسال گروهی */
export const MAX_CAMPAIGN_RECIPIENTS = 5000;
export const MAX_CAMPAIGN_TEXT = 500;

const MAX_ADMIN_MOBILES = 5;

export function normalizeMobile(raw: string): string | null {
  const digits = latinDigits(raw).replace(/\D/g, '');
  if (/^09\d{9}$/.test(digits)) return digits;
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  if (/^989\d{9}$/.test(digits)) return `0${digits.slice(2)}`;
  if (/^00989\d{9}$/.test(digits)) return `0${digits.slice(4)}`;
  return null;
}

/** فهرست شماره‌های واردشده (هر خط یا با کاما/فاصله) — تکراری‌ها یکی می‌شوند */
export function parseMobileList(text: string): { valid: string[]; invalid: number } {
  const tokens = latinDigits(text).split(/[\s,،;]+/).filter(Boolean);
  const valid = new Set<string>();
  let invalid = 0;
  for (const token of tokens) {
    const mobile = normalizeMobile(token);
    if (mobile) valid.add(mobile);
    else invalid++;
  }
  return { valid: [...valid], invalid };
}

const isLine = (value: string) => /^\d{4,20}$/.test(value);

function emptyTemplates(): Record<SmsTemplateKey, number> {
  return Object.fromEntries(SMS_TEMPLATE_KEYS.map((key) => [key, 0])) as Record<SmsTemplateKey, number>;
}

/** خواندن ردیف ذخیره‌شده — مقدار خراب یا ناقص به پیش‌فرض برمی‌گردد */
export function parseSmsConfig(raw: string | undefined): SmsConfig {
  const config: SmsConfig = { adminMobiles: [], line: '', templates: emptyTemplates() };
  if (!raw) return config;
  try {
    const result = validateSmsConfig(JSON.parse(raw));
    return typeof result === 'string' ? config : result;
  } catch {
    return config;
  }
}

/** اعتبارسنجی ورودی پنل؛ رشته = پیام خطا */
export function validateSmsConfig(input: unknown): SmsConfig | string {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return 'داده نامعتبر';
  const body = input as Record<string, unknown>;

  const mobilesRaw = Array.isArray(body.adminMobiles) ? body.adminMobiles : [];
  const adminMobiles: string[] = [];
  for (const value of mobilesRaw) {
    const mobile = typeof value === 'string' ? normalizeMobile(value) : null;
    if (!mobile) return `موبایل مدیر نامعتبر است: ${String(value).slice(0, 30)}`;
    if (!adminMobiles.includes(mobile)) adminMobiles.push(mobile);
  }
  if (adminMobiles.length > MAX_ADMIN_MOBILES) return `حداکثر ${MAX_ADMIN_MOBILES} موبایل مدیر`;

  const line = typeof body.line === 'string' ? latinDigits(body.line).replace(/\D/g, '') : '';
  if (line && !isLine(line)) return 'شماره خط اختصاصی نامعتبر است';

  const templatesRaw = body.templates && typeof body.templates === 'object' ? (body.templates as Record<string, unknown>) : {};
  const templates = emptyTemplates();
  for (const key of SMS_TEMPLATE_KEYS) {
    const value = Number(latinDigits(String(templatesRaw[key] ?? 0)) || 0);
    if (!Number.isSafeInteger(value) || value < 0) return `کد الگوی «${SMS_TEMPLATES[key].label}» نامعتبر است`;
    templates[key] = value;
  }

  return { adminMobiles, line, templates };
}

/** متن نهایی پیامک تبلیغاتی: «لغو11» اگر در انتها نباشد اضافه می‌شود */
export function withOptOut(text: string): string {
  const trimmed = text.trim();
  return latinDigits(trimmed).endsWith(OPT_OUT) ? trimmed : `${trimmed}\n${OPT_OUT}`;
}

/**
 * تعداد بخش (هزینه) هر پیامک: متن فارسی (یونی‌کد) ۷۰ نویسه در پیامک تک‌بخشی و ۶۷ در هر بخش پیامک چندبخشی؛ متن لاتین ۱۶۰ و ۱۵۳.
 */
export function smsParts(text: string): { chars: number; parts: number } {
  const chars = [...text].length;
  const unicode = /[^\x00-\x7F]/.test(text);
  const [single, multi] = unicode ? [70, 67] : [160, 153];
  return { chars, parts: chars === 0 ? 0 : chars <= single ? 1 : Math.ceil(chars / multi) };
}

/** متن الگو با متغیرهای پرشده — برای ارسال بدون کد الگو از خط اختصاصی */
export function fillTemplate(key: SmsTemplateKey, args: readonly string[]): string {
  return SMS_TEMPLATES[key].text.replace(/\{(\d+)\}/g, (_, i: string) => args[Number(i)] ?? '');
}
