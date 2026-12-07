import type { SmsConfig } from '@/shared/lib/sms-config';

/** خروجی GET /api/admin/sms */
export type SmsCampaignRow = {
  id: string;
  text: string;
  total: number;
  sent: number;
  failed: number;
  status: 'SCHEDULED' | 'SENDING' | 'DONE' | 'FAILED' | 'CANCELED';
  error: string;
  createdAt: string;
  /** ارسال زمان‌دار؛ null = فوری */
  scheduledAt: string | null;
  finishedAt: string | null;
  /** لینک کوتاه همین ارسال و آمارش؛ null = بدون لینک */
  link: { path: string; clicks: number; leads: number } | null;
};

export type SmsLogRow = { id: string; kind: string; to: string; ok: boolean; ref: string; detail: string; createdAt: string };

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
