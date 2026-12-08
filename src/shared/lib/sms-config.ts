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

/** سقف تعداد یک ارسال تصادفی از بانک شماره ملی پیامک */
export const MAX_BULK_COUNT = 100_000;

/**
 * بازه پیش‌شماره ارسال تصادفی (rangeFrom/rangeTo در AddBulk/GetBulkCount: شش رقم اول موبایل بدون صفر).
 * هر ارسال فقط یک بازه پیوسته می‌گیرد و هر اپراتور دو بازه دارد، پس اپراتورها به همان دو بازه جدا شده‌اند.
 * با حساب واقعی روی خراسان رضوی بررسی شد (۱۴۰۵/۰۹/۱۸): مجموع بازه‌ها با «همه» برابر است و 0941 خالی است.
 */
export const BULK_RANGES = {
  all: { label: 'همه اپراتورها', from: '900000', to: '999999' },
  mci91: { label: 'همراه اول ۰۹۱', from: '910000', to: '919999' },
  mci99: { label: 'همراه اول ۰۹۹', from: '990000', to: '994999' },
  irancell93: { label: 'ایرانسل ۰۹۳', from: '930000', to: '939999' },
  irancell90: { label: 'ایرانسل ۰۹۰', from: '900000', to: '905999' },
  rightel: { label: 'رایتل ۰۹۲', from: '920000', to: '922999' },
} as const;

export type BulkRangeKey = keyof typeof BULK_RANGES;
export const isBulkRange = (value: unknown): value is BulkRangeKey => typeof value === 'string' && Object.hasOwn(BULK_RANGES, value);

/** وضعیت ارسال تصادفی در ملی پیامک (GetBulkStatus)؛ ۰ تا ۲ هنوز تمام نشده */
export const BULK_STATUS: Record<number, string> = {
  0: 'منتظر تأیید ملی پیامک',
  1: 'منتظر زمان ارسال',
  2: 'در حال ارسال',
  3: 'ارسال شد',
  4: 'ارسال نشد',
  5: 'انصراف از ارسال',
  6: 'حذف شد',
  7: 'تأیید نشد',
};
export const isBulkPending = (status: number | null) => status === null || status <= 2;
/** ارسالی که هنوز شروع نشده با RemoveBulk لغو می‌شود */
export const isBulkCancelable = (status: number | null) => status === null || status <= 1;

/**
 * وضعیت تحویل ملی پیامک (GetDeliveries2) و گروه نمایشی آن در پنل:
 * delivered رسید، failed نرسید، blacklist لیست سیاه، pending هنوز گزارش نهایی نیامده (دوباره پرسیده می‌شود)
 */
export const SMS_DELIVERY: Record<number, { label: string; group: 'delivered' | 'failed' | 'blacklist' | 'pending' }> = {
  0: { label: 'ارسال‌شده به مخابرات', group: 'pending' },
  1: { label: 'رسیده به گوشی', group: 'delivered' },
  2: { label: 'نرسیده به گوشی', group: 'failed' },
  3: { label: 'خطای مخابراتی', group: 'failed' },
  5: { label: 'خطای نامشخص', group: 'failed' },
  8: { label: 'رسیده به مخابرات', group: 'pending' },
  16: { label: 'نرسیده به مخابرات', group: 'failed' },
  35: { label: 'لیست سیاه (دریافت تبلیغ را بسته)', group: 'blacklist' },
  100: { label: 'نامشخص', group: 'pending' },
  200: { label: 'ارسال‌شده', group: 'pending' },
  300: { label: 'فیلتر شد', group: 'failed' },
  400: { label: 'در صف ارسال', group: 'pending' },
  500: { label: 'پذیرفته نشد', group: 'failed' },
};

export type SmsDeliveryGroup = (typeof SMS_DELIVERY)[number]['group'];

export const deliveryGroup = (code: number | null | undefined): SmsDeliveryGroup =>
  code == null ? 'pending' : (SMS_DELIVERY[code]?.group ?? 'pending');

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

/** طول کد لینک کوتاه ارسال گروهی (/s/<code>) */
export const SHORT_CODE_LENGTH = 6;
const MAX_LINK_PATH = 500;

/** آدرس لینک کوتاه در متن پیامک — بدون https تا کوتاه‌تر باشد (گوشی‌ها دامنه را خودشان لینک می‌کنند) */
export const shortLinkUrl = (code: string) => `${host}/s/${code}`;

/** متن نهایی ارسال گروهی: متن + لینک کوتاه (اگر هست) + «لغو11» */
export function composeCampaignText(text: string, linkUrl: string | null): string {
  const body = text.trim();
  return withOptOut(linkUrl ? `${body}\n${linkUrl}` : body);
}

/**
 * مسیر داخلی سایت از ورودی ادمین («/blog/x» یا آدرس کامل همین سایت)؛ null = نامعتبر یا سایت دیگر.
 * لینک کوتاه فقط به صفحه‌های خود سایت می‌رود — وگرنه /s/ ریدایرکت باز (open redirect) می‌شد.
 */
export function parseSitePath(input: string): string | null {
  const value = input.trim();
  if (!value || value.length > MAX_LINK_PATH) return null;
  try {
    const base = new URL(siteConfig.url);
    const url = new URL(value.startsWith('/') || /^https?:\/\//i.test(value) ? value : `https://${value}`, base);
    if (![base.host, ...siteConfig.altDomains].includes(url.host)) return null;
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}

/** قالب آماده متن پیامک؛ title عنوان محتوای انتخاب‌شده است (قالب‌های عمومی آن را نمی‌خواهند) */
export type SmsTextTemplate = { id: string; label: string; text: (title: string) => string };

const brand = siteConfig.name;

/**
 * محتوایی که در «سازنده پیامک» از سایت انتخاب و معرفی می‌شود، با چند قالب متن برای هر کدام.
 * متن‌ها کوتاه‌اند تا با لینک کوتاه و «لغو11» در حدود ۲ بخش بمانند؛ ادمین بعد از انتخاب ویرایششان می‌کند.
 */
export const SMS_CONTENT_KINDS = {
  blog: {
    label: 'مقاله',
    templates: [
      { id: 'new', label: 'مقاله تازه', text: (t) => `مقاله تازه ${brand}:\n${t}` },
      { id: 'guide', label: 'راهنمای کاربردی', text: (t) => `راهنمای کاربردی برای پروژه شما:\n${t}\n${brand}` },
      { id: 'read', label: 'دعوت به خواندن', text: (t) => `پیش از خرید لوله این را بخوانید:\n${t}` },
      { id: 'short', label: 'کوتاه', text: (t) => `${t} | ${brand}` },
    ],
  },
  product: {
    label: 'محصول',
    templates: [
      { id: 'price', label: 'قیمت روز', text: (t) => `${brand}\n${t}؛ قیمت روز و مشخصات فنی:` },
      { id: 'quote', label: 'پیش‌فاکتور آنلاین', text: (t) => `پیش‌فاکتور ${t} را با قیمت امروز آنلاین بگیرید.\n${brand}` },
      { id: 'stock', label: 'آماده تحویل', text: (t) => `${t} آماده بارگیری از کارخانه.\n${brand}` },
      { id: 'specs', label: 'مشخصات فنی', text: (t) => `مشخصات فنی و کاتالوگ ${t}:\n${brand}` },
    ],
  },
  project: {
    label: 'پروژه',
    templates: [
      { id: 'new', label: 'پروژه تازه', text: (t) => `پروژه تازه ${brand}:\n${t}` },
      { id: 'proof', label: 'نمونه‌کار', text: (t) => `${t}؛ اجراشده با لوله‌های ${brand}.` },
      { id: 'media', label: 'عکس و فیلم', text: (t) => `عکس و فیلم اجرای پروژه ${t}:\n${brand}` },
    ],
  },
} as const satisfies Record<string, { label: string; templates: readonly SmsTextTemplate[] }>;

/** قالب‌های عمومی برای «لینک دلخواه» و «بدون لینک» — بدون محتوای انتخاب‌شده */
export const SMS_GENERAL_TEMPLATES: readonly SmsTextTemplate[] = [
  { id: 'prices', label: 'قیمت روز', text: () => `قیمت روز لوله کاروگیت و اسپیرال به‌روز شد.\n${brand}` },
  { id: 'before-rise', label: 'قبل از گرانی', text: () => `قبل از افزایش قیمت، پیش‌فاکتور را با قیمت امروز بگیرید.\n${brand}` },
  { id: 'season', label: 'فصل پروژه‌ها', text: () => `فصل اجرای پروژه‌های فاضلاب و زهکشی است؛ مشاوره انتخاب سایز با ما.\n${brand}` },
  { id: 'consult', label: 'مشاوره', text: () => `برای انتخاب لوله و اتصالات پروژه‌تان با کارشناسان ما مشورت کنید.\n${brand}` },
  { id: 'greeting', label: 'تبریک مناسبت', text: () => `سالی پرکار و پررونق برایتان آرزو داریم.\n${brand}` },
];

export type SmsContentKind = keyof typeof SMS_CONTENT_KINDS;
export const SMS_CONTENT_KIND_KEYS = Object.keys(SMS_CONTENT_KINDS) as SmsContentKind[];
export const isSmsContentKind = (value: unknown): value is SmsContentKind =>
  typeof value === 'string' && value in SMS_CONTENT_KINDS;

/** یک ردیف فهرست انتخاب محتوا (GET /api/admin/sms/content) */
export type SmsContentItem = {
  id: string;
  kind: SmsContentKind;
  title: string;
  /** مسیر صفحه در سایت — همان که لینک کوتاه به آن می‌رود */
  path: string;
  image: string | null;
  /** توضیح کوتاه زیر عنوان: دسته محصول یا تاریخ */
  meta: string;
};

/** قالب‌های متن یک نوع محتوا؛ null = قالب‌های عمومی (لینک دلخواه / بدون لینک) */
export const smsTemplatesFor = (kind: SmsContentKind | null): readonly SmsTextTemplate[] =>
  kind ? SMS_CONTENT_KINDS[kind].templates : SMS_GENERAL_TEMPLATES;

/** متن پیامک از قالب انتخاب‌شده (قالب ناموجود = اولین قالب همان نوع) */
export function contentSmsText(kind: SmsContentKind | null, title: string, templateId?: string): string {
  const templates = smsTemplatesFor(kind);
  const template = templates.find((t) => t.id === templateId) ?? templates[0];
  return template.text(title.trim());
}
