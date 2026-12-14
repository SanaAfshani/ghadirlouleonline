import type { SmsConfig, SmsDeliveryGroup } from '@/shared/lib/sms-config';

/** خروجی GET /api/admin/sms */
export type SmsCampaignRow = {
  id: string;
  text: string;
  total: number;
  sent: number;
  failed: number;
  /** BANK = ارسال بانک شماره در پنل sms.ir (فقط ثبت + لینک کوتاه؛ sent = رسیده به گوشی که ادمین وارد می‌کند) */
  status: 'SCHEDULED' | 'SENDING' | 'DONE' | 'FAILED' | 'CANCELED' | 'BULK' | 'BANK';
  error: string;
  createdAt: string;
  /** ارسال زمان‌دار؛ null = فوری */
  scheduledAt: string | null;
  finishedAt: string | null;
  /** لینک کوتاه همین ارسال و آمارش؛ null = بدون لینک */
  link: { code: string; path: string; clicks: number; leads: number } | null;
  /** شرح منطقه/صنف ارسال بانک شماره (BULK: ملی پیامک قبلی، BANK: پنل sms.ir)؛ برای ارسال‌های خط اختصاصی خالی */
  target: string;
  /** خلاصه وضعیت تحویل گیرنده‌ها؛ null = شناسه ارسالی ثبت نشده */
  delivery: Record<SmsDeliveryGroup, number> | null;
};

export type SmsLogRow = {
  id: string;
  kind: string;
  to: string;
  ok: boolean;
  ref: string;
  detail: string;
  createdAt: string;
  /** کد وضعیت تحویل (SMS_DELIVERY)؛ null = هنوز گزارشی نیامده */
  delivery: number | null;
};

export type SmsStatus = {
  configured: boolean;
  /** null وقتی پرسیده نشده (?credit=0) یا اتصال تنظیم نشده */
  credit: { value: number | null; error: string | null } | null;
  config: SmsConfig;
  /** موبایل‌هایی که واقعاً خبر می‌گیرند (با پیش‌فرض‌ها) */
  admins: string[];
  customers: number;
  campaigns: SmsCampaignRow[];
  logs: SmsLogRow[];
};

/** رنگ وضعیت تحویل در گزارش‌ها */
export const deliveryTone: Record<SmsDeliveryGroup, string> = {
  delivered: 'text-emerald-700 dark:text-emerald-400',
  failed: 'text-red-600 dark:text-red-400',
  blacklist: 'text-amber-700 dark:text-amber-400',
  pending: 'text-[var(--muted-foreground)]',
};

export const card = 'bg-[var(--card)] border border-[var(--border)] rounded-2xl';

export const inputCls =
  'w-full bg-[var(--muted)] border border-[var(--border)] rounded-xl px-4 text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--accent)] transition-colors';

/** قاعده سراسری input/textarea در globals.css جهت را rtl می‌کند؛ شماره‌ها صریحاً چپ‌چین */
export const ltrStyle = { direction: 'ltr', textAlign: 'left' } as const;

export const timeLabel = new Intl.DateTimeFormat('fa-IR', {
  timeZone: 'Asia/Tehran',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});
