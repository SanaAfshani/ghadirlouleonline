import { siteConfig } from '@/shared/config/site';
import { latinDigits } from '@/shared/lib/utils';

/**
 * تعریف‌های پنل پیامک که سرور (lib/sms.ts) و صفحه «پیامک» ادمین هر دو لازم دارند — بدون وابستگی سرور.
 * کلید API سامانه sms.ir فقط در متغیر محیطی سرور است (SMSIR_API_KEY)؛ این‌جا فقط تنظیمات قابل‌ویرایش در پنل.
 */

const host = new URL(siteConfig.url).host;

/**
 * پیامک‌های خدماتی. متن هر قالب یک بار در پنل sms.ir (برنامه‌نویسان ← لیست قالب‌ها) ثبت و تأیید می‌شود و یک شناسه (templateId)
 * می‌گیرد که در پنل ادمین وارد می‌شود؛ بعد از آن با /send/verify از خط خدماتی می‌رود و به شماره‌هایی که تبلیغ را بسته‌اند هم می‌رسد.
 * بدون شناسه، اگر خط اختصاصی تنظیم شده باشد همین متن (با متغیرهای پرشده) از آن خط می‌رود.
 * متغیرها #NAME# به ترتیب params؛ مقدار هر متغیر در sms.ir حداکثر ۲۵ نویسه است (خطای 113) — sms.ts کوتاهش می‌کند.
 * لینک کامل در متغیر نمی‌آید، پس دامنه در متن خود قالب است.
 */
export const SMS_TEMPLATES = {
  adminConsult: {
    label: 'درخواست مشاوره / پیام تماس',
    to: 'مدیر',
    params: ['NAME', 'MOBILE', 'SUBJECT'],
    text: `مدیر گرامی، درخواست «#SUBJECT#» از طرف #NAME# با شماره #MOBILE# در سایت ${siteConfig.name} ثبت شد. لطفاً پیگیری فرمایید.`,
    sample: ['علی رضایی', '09120000000', 'درخواست مشاوره'],
  },
  adminNewQuote: {
    label: 'درخواست پیش‌فاکتور',
    to: 'مدیر',
    params: ['NUMBER', 'NAME', 'MOBILE'],
    text: `مدیر گرامی، درخواست پیش‌فاکتور #NUMBER# از طرف #NAME# با شماره #MOBILE# در سایت ${siteConfig.name} ثبت شد. لطفاً بررسی و صادر فرمایید.`,
    sample: ['Q-1405-0001', 'علی رضایی', '09120000000'],
  },
  quoteReceived: {
    label: 'ثبت درخواست پیش‌فاکتور',
    to: 'مشتری',
    params: ['NAME', 'NUMBER'],
    text: `#NAME# عزیز، سلام\nدرخواست پیش‌فاکتور شما با شماره #NUMBER# در ${siteConfig.name} ثبت شد. کارشناسان ما به‌زودی آن را بررسی می‌کنند و با شما تماس می‌گیرند.`,
    sample: ['علی رضایی', 'Q-1405-0001'],
  },
  quoteIssued: {
    label: 'صدور پیش‌فاکتور',
    to: 'مشتری',
    params: ['NAME', 'NUMBER', 'CODE'],
    text: `#NAME# عزیز، پیش‌فاکتور #NUMBER# شما در ${siteConfig.name} آماده شد. برای مشاهده و دریافت آن روی لینک زیر بزنید.\n${host}/q/s/#CODE#`,
    sample: ['علی رضایی', 'Q-1405-0001', 'a1b2c3'],
  },
  orderStatus: {
    label: 'تغییر مرحله سفارش',
    to: 'مشتری',
    params: ['NUMBER', 'STEP'],
    text: `مشتری گرامی، وضعیت سفارش #NUMBER# شما در ${siteConfig.name} به «#STEP#» تغییر کرد. از اعتماد شما سپاسگزاریم.`,
    sample: ['Q-1405-0001', 'در حال بارگیری'],
  },
} as const satisfies Record<string, { label: string; to: string; params: readonly string[]; text: string; sample: readonly string[] }>;

export type SmsTemplateKey = keyof typeof SMS_TEMPLATES;
export const SMS_TEMPLATE_KEYS = Object.keys(SMS_TEMPLATES) as SmsTemplateKey[];

/**
 * ردیف تنظیمات پیامک در SiteSettings — از خروجی عمومی /api/settings حذف می‌شود (موبایل مدیر).
 * با رفتن از ملی پیامک به sms.ir کلید عوض شد تا کدهای الگوی ملی پیامک به sms.ir فرستاده نشوند؛ ردیف قدیمی هم عمومی نمی‌شود.
 */
export const SMS_CONFIG_KEY = 'smsir_config';
export const PRIVATE_SMS_KEYS = [SMS_CONFIG_KEY, 'sms_config'];

export type SmsConfig = {
  /** موبایل(های) مدیر برای خبر درخواست جدید؛ خالی = SMS_ADMIN_MOBILE یا موبایل تنظیمات سایت */
  adminMobiles: string[];
  /** خط اختصاصی sms.ir (فرستنده ارسال گروهی و پیام بدون قالب) */
  line: string;
  /** شناسه قالب تأییدشده هر پیام در sms.ir — ۰ یعنی هنوز ثبت نشده */
  templates: Record<SmsTemplateKey, number>;
};

/** پایان اجباری پیامک تبلیغاتی (لغو عضویت گیرنده) */
export const OPT_OUT = 'لغو11';
/** سقف گیرنده‌های یک ارسال گروهی */
export const MAX_CAMPAIGN_RECIPIENTS = 5000;
export const MAX_CAMPAIGN_TEXT = 500;

/**
 * وضعیت تحویل sms.ir (deliveryState در GET /send/{messageId}) و گروه نمایشی آن در پنل:
 * delivered رسید، failed نرسید، blacklist لیست سیاه، pending هنوز گزارش نهایی نیامده (دوباره پرسیده می‌شود)
 */
export const SMS_DELIVERY: Record<number, { label: string; group: 'delivered' | 'failed' | 'blacklist' | 'pending' }> = {
  1: { label: 'رسیده به گوشی', group: 'delivered' },
  2: { label: 'نرسیده به گوشی', group: 'failed' },
  3: { label: 'پردازش در مخابرات', group: 'pending' },
  4: { label: 'نرسیده به مخابرات', group: 'failed' },
  5: { label: 'رسیده به مخابرات', group: 'pending' },
  6: { label: 'خطا در ارسال', group: 'failed' },
  7: { label: 'لیست سیاه (دریافت تبلیغ را بسته)', group: 'blacklist' },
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
    if (!Number.isSafeInteger(value) || value < 0) return `شناسه قالب «${SMS_TEMPLATES[key].label}» نامعتبر است`;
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
 * نویسه‌ها مثل اپراتور شمرده می‌شوند (واحد UTF-16): هر ایموجی دو نویسه است — همان شمارش پنل sms.ir.
 */
export function smsParts(text: string): { chars: number; parts: number } {
  const chars = text.length;
  const unicode = /[^\x00-\x7F]/.test(text);
  const [single, multi] = unicode ? [70, 67] : [160, 153];
  return { chars, parts: chars === 0 ? 0 : chars <= single ? 1 : Math.ceil(chars / multi) };
}

/** متن قالب با متغیرهای پرشده (#NAME# → مقدار هم‌ردیف در params) — برای ارسال بدون شناسه قالب از خط اختصاصی */
export function fillTemplate(key: SmsTemplateKey, args: readonly string[]): string {
  const params: readonly string[] = SMS_TEMPLATES[key].params;
  return SMS_TEMPLATES[key].text.replace(/#([A-Z]+)#/g, (match, name: string) => {
    const i = params.indexOf(name);
    return i === -1 ? match : (args[i] ?? '');
  });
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
const phone = siteConfig.phone;
/**
 * الگوی متن‌های پیشنهادی (همان قالب پیامک‌های ارسال‌شده به مشهد و گرمسار): سلام، معرفی برند، پیشنهاد، دعوت به تماس با شماره.
 * لینک کوتاه (اگر انتخاب شده) و «لغو11» را composeCampaignText بعد از متن اضافه می‌کند.
 */
const hello = 'سلام! 👋';
const representative = `${brand}، نماینده انحصاری قدیر لوله پاسارگاد`;
const callUs = `برای دریافت مشاوره رایگان و اطلاع از قیمت‌ها، با ما تماس بگیرید:\n📞 ${phone}`;

/**
 * محتوایی که در «سازنده پیامک» از سایت انتخاب و معرفی می‌شود، با چند قالب متن برای هر کدام.
 * ادمین بعد از انتخاب، متن را ویرایش می‌کند؛ شمارنده بخش‌ها هزینه را نشان می‌دهد.
 */
export const SMS_CONTENT_KINDS = {
  blog: {
    label: 'مقاله',
    templates: [
      { id: 'new', label: 'مقاله تازه', text: (t) => `${hello}\nمقاله تازه ${brand}:\n«${t}»\n${callUs}` },
      { id: 'guide', label: 'راهنمای خرید', text: (t) => `${hello}\nپیش از خرید لوله، این راهنما را بخوانید:\n«${t}»\n${callUs}` },
    ],
  },
  product: {
    label: 'محصول',
    templates: [
      { id: 'price', label: 'قیمت روز', text: (t) => `${hello}\n${representative}، ${t} را با بهترین قیمت روز در اختیار شما قرار می‌دهد.\n${callUs}` },
      { id: 'quote', label: 'پیش‌فاکتور', text: (t) => `${hello}\nپیش‌فاکتور ${t} را با قیمت امروز از ${brand} بگیرید.\n${callUs}` },
      { id: 'stock', label: 'آماده تحویل', text: (t) => `${hello}\n${t} آماده بارگیری از کارخانه است.\n${representative}\n📞 ${phone}` },
    ],
  },
  project: {
    label: 'پروژه',
    templates: [
      { id: 'new', label: 'پروژه تازه', text: (t) => `${hello}\nپروژه «${t}» با لوله‌های ${brand} اجرا شد.\nبرای پروژه شما هم در کنارتان هستیم.\n${callUs}` },
      { id: 'proof', label: 'نمونه‌کار', text: (t) => `${hello}\n${representative}، تأمین‌کننده لوله پروژه «${t}».\n${callUs}` },
    ],
  },
} as const satisfies Record<string, { label: string; templates: readonly SmsTextTemplate[] }>;

/** قالب‌های عمومی برای «لینک دلخواه» و «بدون لینک» — بدون محتوای انتخاب‌شده */
export const SMS_GENERAL_TEMPLATES: readonly SmsTextTemplate[] = [
  {
    id: 'intro',
    label: 'معرفی',
    text: () => `${hello}\n${representative}، مفتخر است که لوله‌های کاروگیت، اسپیرال و اتصالات را با بهترین قیمت روز در اختیار شما قرار دهد.\n${callUs}`,
  },
  { id: 'prices', label: 'قیمت روز', text: () => `${hello}\nقیمت روز لوله‌های کاروگیت، اسپیرال و اتصالات در ${brand} به‌روز شد.\n${callUs}` },
  { id: 'before-rise', label: 'قبل از گرانی', text: () => `${hello}\nپیش از افزایش قیمت، پیش‌فاکتور لوله و اتصالات را با قیمت امروز از ${brand} بگیرید.\n${callUs}` },
  { id: 'consult', label: 'مشاوره', text: () => `${hello}\nکارشناسان ${representative}، برای انتخاب لوله و اتصالات پروژه شما در کنارتان هستند.\n${callUs}` },
  { id: 'greeting', label: 'تبریک مناسبت', text: () => `${hello}\n${brand} سالی پرکار و پررونق برای شما آرزو می‌کند.\n📞 ${phone}` },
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
