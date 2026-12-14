'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, KeyRound, Loader2, RefreshCw, Route, Wallet, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { cn, faDigits } from '@/shared/lib/utils';
import { SMS_DELIVERY, SMS_TEMPLATES, deliveryGroup, type SmsTemplateKey } from '@/shared/lib/sms-config';
import { SmsSettingsCard } from '@/features/admin/sms/SmsSettingsCard';
import { SmsCampaignCard } from '@/features/admin/sms/SmsCampaignCard';
import { card, deliveryTone, timeLabel, type SmsLogRow, type SmsStatus } from '@/features/admin/sms/types';

/** پیشرفت ارسال گروهی هر چند ثانیه یک بار پرسیده می‌شود (بدون پرسیدن اعتبار از sms.ir) */
const POLL_MS = 4000;
/** تا ارسال زمان‌داری در انتظار است، دقیقه‌ای یک بار — تا شروعش (زمان‌بند سرور هر دقیقه) در صفحه دیده شود */
const SCHEDULED_POLL_MS = 60_000;

function DeliveryCell({ log }: { log: SmsLogRow }) {
  if (!log.ok) return <span className="text-[var(--muted-foreground)]">—</span>;
  if (log.delivery != null) {
    return <span className={cn('font-bold', deliveryTone[deliveryGroup(log.delivery)])}>{SMS_DELIVERY[log.delivery]?.label ?? `کد ${faDigits(log.delivery)}`}</span>;
  }
  // ردیف‌های قبل از این قابلیت شناسه ارسال ندارند و وضعیتشان پرسیده نمی‌شود
  const tracked = /^\d{15,}$/.test(log.detail);
  return <span className="text-[var(--muted-foreground)]">{tracked ? 'در انتظار گزارش' : '—'}</span>;
}

const kindLabel = (kind: string) => (kind in SMS_TEMPLATES ? SMS_TEMPLATES[kind as SmsTemplateKey].label : 'آزمایش خط اختصاصی');

async function fetchStatus(withCredit: boolean): Promise<SmsStatus | string> {
  try {
    const res = await fetch(`/api/admin/sms${withCredit ? '' : '?credit=0'}`);
    const json = await res.json();
    return json.success ? json.data : json.error || 'بارگذاری پنل پیامک ناموفق بود';
  } catch {
    return 'خطا در ارتباط با سرور';
  }
}

export default function AdminSmsPage() {
  const [status, setStatus] = useState<SmsStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const apply = useCallback((result: SmsStatus | string) => {
    if (typeof result === 'string') {
      toast.error(result);
      setFailed(true);
      return;
    }
    // پرسش بدون اعتبار، اعتبار قبلی را پاک نمی‌کند
    setStatus((prev) => ({ ...result, credit: result.credit ?? prev?.credit ?? null }));
  }, []);

  const load = useCallback((withCredit: boolean) => fetchStatus(withCredit).then(apply), [apply]);

  useEffect(() => {
    fetchStatus(true).then(apply);
  }, [apply]);

  const sending = status?.campaigns.some((c) => c.status === 'SENDING') ?? false;
  const waiting = status?.campaigns.some((c) => c.status === 'SCHEDULED') ?? false;
  const pollMs = sending ? POLL_MS : waiting ? SCHEDULED_POLL_MS : null;
  useEffect(() => {
    if (!pollMs) return;
    const timer = setInterval(() => load(false), pollMs);
    return () => clearInterval(timer);
  }, [pollMs, load]);

  const refresh = async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  };

  if (!status) {
    return failed ? (
      <p className="py-24 text-center text-sm text-[var(--muted-foreground)]">پنل پیامک بارگذاری نشد. صفحه را دوباره باز کنید.</p>
    ) : (
      <div className="flex items-center justify-center py-24 text-[var(--muted-foreground)] gap-2">
        <Loader2 className="w-6 h-6 animate-spin" />
        در حال بارگذاری…
      </div>
    );
  }

  const blocked = !status.configured
    ? 'اتصال sms.ir روی سرور تنظیم نشده است.'
    : !status.config.line
      ? 'برای ارسال گروهی ابتدا خط اختصاصی را در تنظیمات بالا وارد و ذخیره کنید.'
      : null;

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">پیامک (sms.ir)</h1>
          <p className="text-[var(--muted-foreground)] text-sm mt-1 leading-7">
            خبر درخواست مشاوره و پیش‌فاکتور به مدیر، پیامک‌های سفارش به مشتری و ارسال گروهی تبلیغاتی
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/sms/journeys"
            className="h-10 px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] text-sm font-bold flex items-center gap-1.5"
          >
            <Route className="w-4 h-4" />
            مسیر ورود از پیامک
          </Link>
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            className="h-10 px-4 rounded-xl border border-[var(--border)] text-sm font-bold flex items-center gap-1.5 hover:border-[var(--accent)] disabled:opacity-50"
          >
            <RefreshCw className={cn('w-4 h-4', refreshing && 'animate-spin')} />
            به‌روزرسانی
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className={`${card} p-4 sm:p-5`}>
          <p className="flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
            <KeyRound className="w-4 h-4" />
            اتصال وب‌سرویس
          </p>
          {status.configured ? (
            <p className="mt-2 flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-5 h-5" />
              {status.credit?.error ? 'تنظیم شده، ولی sms.ir خطا داد' : 'وصل است'}
            </p>
          ) : (
            <p className="mt-2 flex items-center gap-1.5 font-bold text-red-700 dark:text-red-400">
              <XCircle className="w-5 h-5" />
              تنظیم نشده
            </p>
          )}
          {status.credit?.error && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{status.credit.error}</p>}
        </div>
        <div className={`${card} p-4 sm:p-5`}>
          <p className="flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
            <Wallet className="w-4 h-4" />
            اعتبار پنل
          </p>
          <p className="mt-2 text-3xl font-black num">{status.credit?.value != null ? faDigits(status.credit.value.toLocaleString('en-US')) : '—'}</p>
        </div>
      </div>

      {!status.configured && (
        <div className={`${card} p-5 text-sm leading-7 space-y-2`}>
          <p className="font-bold">راه‌اندازی اتصال</p>
          <p>
            در پنل sms.ir از «برنامه‌نویسان ← لیست کلیدهای API ← افزودن کلید جدید» یک کلید بسازید، سپس در تنظیمات سرور این متغیر را بگذارید و سرور را دوباره اجرا کنید:
          </p>
          <pre dir="ltr" className="text-xs bg-[var(--muted)] rounded-lg px-3 py-2 text-left">
            SMSIR_API_KEY=…
          </pre>
          <p className="text-[var(--muted-foreground)]">کلید API فقط روی سرور نگه داشته می‌شود و در پنل ادمین نمایش داده نمی‌شود.</p>
        </div>
      )}

      <SmsSettingsCard
        config={status.config}
        admins={status.admins}
        configured={status.configured}
        onSaved={(config) => {
          // همان لحظه، تا فرم بعد از ذخیره «تغییر ذخیره‌نشده» حساب نشود؛ بارگذاری بعدی موبایل‌های مؤثر را به‌روز می‌کند
          setStatus((s) => s && { ...s, config });
          load(false);
        }}
      />

      <SmsCampaignCard
        blocked={blocked}
        line={status.config.line}
        customers={status.customers}
        campaigns={status.campaigns}
        onStarted={() => load(false)}
      />

      <section className={`${card} p-5 sm:p-6 space-y-3`} aria-labelledby="sms-log-title">
        <h2 id="sms-log-title" className="text-lg font-bold">گزارش پیامک‌های خودکار</h2>
        {status.logs.length === 0 ? (
          <p className="text-sm text-[var(--muted-foreground)]">هنوز پیامکی ارسال نشده است.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-[var(--muted-foreground)]">
                <tr className="border-b border-[var(--border)]">
                  <th scope="col" className="text-start font-medium py-2 px-1">زمان</th>
                  <th scope="col" className="text-start font-medium py-2 px-1">پیام</th>
                  <th scope="col" className="text-start font-medium py-2 px-1">گیرنده</th>
                  <th scope="col" className="text-start font-medium py-2 px-1">نتیجه</th>
                  <th scope="col" className="text-start font-medium py-2 px-1">تحویل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {status.logs.map((l) => (
                  <tr key={l.id} className="align-top">
                    <td className="py-2 px-1 whitespace-nowrap num text-[var(--muted-foreground)]">{timeLabel.format(new Date(l.createdAt))}</td>
                    <td className="py-2 px-1">
                      {kindLabel(l.kind)}
                      {l.ref === 'test' && <span className="ms-1.5 text-[11px] rounded-full bg-[var(--muted)] px-2 py-0.5">آزمایشی</span>}
                    </td>
                    <td className="py-2 px-1 num whitespace-nowrap" dir="ltr">{faDigits(l.to)}</td>
                    <td className="py-2 px-1">
                      {l.ok ? (
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold">ارسال شد</span>
                      ) : (
                        <span className="text-red-600 dark:text-red-400">{l.detail || 'ناموفق'}</span>
                      )}
                    </td>
                    <td className="py-2 px-1 whitespace-nowrap">
                      <DeliveryCell log={l} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
