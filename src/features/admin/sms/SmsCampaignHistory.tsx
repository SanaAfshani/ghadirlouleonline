'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2, MousePointerClick, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { cn, faDigits, latinDigits, safeDecode } from '@/shared/lib/utils';
import { useConfirm } from '@/shared/ui/ConfirmDialog';
import { faDateLong } from '@/shared/lib/jalali';
import { deliveryTone, inputCls, ltrStyle, timeLabel, type SmsCampaignRow } from './types';

const STATUS: Record<SmsCampaignRow['status'], { label: string; cls: string }> = {
  SCHEDULED: { label: 'زمان‌دار', cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  CANCELED: { label: 'لغو شد', cls: 'bg-[var(--muted)] text-[var(--muted-foreground)]' },
  SENDING: { label: 'در حال ارسال', cls: 'bg-blue-500/10 text-blue-700 dark:text-blue-400' },
  DONE: { label: 'ارسال شد', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  FAILED: { label: 'متوقف شد', cls: 'bg-red-500/10 text-red-700 dark:text-red-400' },
  // ارسال‌های تصادفی قبلی از بانک شماره ملی پیامک (پیش از رفتن به sms.ir) — فقط برای سابقه
  BULK: { label: 'منطقه‌ای (ملی پیامک)', cls: 'bg-[var(--muted)] text-[var(--muted-foreground)]' },
  BANK: { label: 'بانک شماره (sms.ir)', cls: 'bg-violet-500/10 text-violet-700 dark:text-violet-400' },
};

/** درصد ورود به سایت: کلیک لینک کوتاه نسبت به پیامک‌های رسیده به گوشی (یک رقم اعشار) */
const clickRate = (clicks: number, delivered: number) => Math.round((clicks / delivered) * 1000) / 10;

/**
 * ارسال بانک شماره در پنل sms.ir: تعداد «رسیده به گوشی» را ادمین از گزارش همان ارسال در sms.ir وارد می‌کند
 * (این ارسال API ندارد) تا درصد ورود به سایت از رسیده‌ها حساب شود.
 */
function BankStats({ c, onChanged }: { c: SmsCampaignRow; onChanged: () => void }) {
  const [value, setValue] = useState(c.sent > 0 ? String(c.sent) : '');
  const [saving, setSaving] = useState(false);
  const delivered = Number(latinDigits(value));
  const changed = value.trim() !== '' && delivered !== c.sent;

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/sms/campaigns/${encodeURIComponent(c.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delivered }),
      });
      const json = await res.json();
      if (!json.success) toast.error(json.error || 'ثبت نشد');
      else toast.success('تعداد رسیده ثبت شد');
      onChanged();
    } catch {
      toast.error('خطا در ارتباط با سرور');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <span>{faDigits(c.total)} گیرنده در sms.ir</span>
      {c.sent > 0 && (
        <span>
          <span className={cn('font-bold', deliveryTone.delivered)}>{faDigits(c.sent)} رسیده به گوشی</span>
          {c.link && <span className="font-bold text-[var(--accent-text)]"> · ورود به سایت {faDigits(clickRate(c.link.clicks, c.sent))}٪</span>}
        </span>
      )}
      <span className="flex items-center gap-1.5">
        <label htmlFor={`bank-delivered-${c.id}`} className="text-[var(--muted-foreground)] whitespace-nowrap">رسیده به گوشی:</label>
        <input
          id={`bank-delivered-${c.id}`}
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/[^\d۰-۹]/g, ''))}
          inputMode="numeric"
          placeholder="از گزارش sms.ir"
          style={ltrStyle}
          className={`${inputCls} h-8 w-28 text-xs`}
        />
        <button
          type="button"
          onClick={save}
          disabled={!changed || saving}
          className="h-8 px-2.5 rounded-lg bg-[var(--foreground)] text-[var(--background)] font-bold disabled:opacity-40 inline-flex items-center"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'ثبت'}
        </button>
      </span>
      <span className="text-[var(--muted-foreground)]">{timeLabel.format(new Date(c.createdAt))}</span>
    </>
  );
}

/** ارسال‌های زمان‌دار در انتظار (با لغو) و ارسال‌های اخیر با آمار کلیک و درخواست لینک کوتاه */
export function SmsCampaignHistory({ campaigns, onChanged }: { campaigns: SmsCampaignRow[]; onChanged: () => void }) {
  const confirm = useConfirm();
  const [canceling, setCanceling] = useState<string | null>(null);

  const cancel = async (c: SmsCampaignRow) => {
    const ok = await confirm({
      title: 'لغو ارسال زمان‌دار',
      message: `ارسال ${c.scheduledAt ? faDateLong(c.scheduledAt) : ''} به ${faDigits(c.total)} شماره لغو می‌شود.`,
      confirmLabel: 'لغو ارسال',
      cancelLabel: 'بازگشت',
      tone: 'danger',
    });
    if (!ok) return;

    setCanceling(c.id);
    try {
      const res = await fetch(`/api/admin/sms/campaigns/${encodeURIComponent(c.id)}`, { method: 'DELETE' });
      const json = await res.json();
      if (!json.success) toast.error(json.error || 'لغو نشد');
      else toast.success('ارسال زمان‌دار لغو شد');
      onChanged();
    } catch {
      toast.error('خطا در ارتباط با سرور');
    } finally {
      setCanceling(null);
    }
  };

  if (!campaigns.length) return null;

  return (
    <div className="space-y-2">
      <h3 className="font-bold text-sm">ارسال‌های زمان‌دار و اخیر</h3>
      <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
        {campaigns.map((c) => (
          <li key={c.id} className="p-3 sm:p-4 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-start">
            <div className="min-w-0">
              <p className="text-sm leading-7 whitespace-pre-wrap break-words line-clamp-3">{c.text}</p>
              {c.target && <p className="mt-1 text-xs font-bold">{c.status === 'BANK' ? 'بانک شماره' : 'تصادفی'}: {c.target}</p>}
              {c.error && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{c.error}</p>}
              {c.link && (
                <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs num">
                  <span className="inline-flex items-center gap-1 font-bold text-[var(--accent-text)]">
                    <MousePointerClick className="w-3.5 h-3.5" aria-hidden />
                    {faDigits(c.link.clicks)} کلیک
                  </span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">{faDigits(c.link.leads)} درخواست بعد از کلیک</span>
                  <span className="text-[var(--muted-foreground)] truncate max-w-full" dir="ltr">{safeDecode(c.link.path)}</span>
                  {c.link.clicks > 0 && (
                    <Link href={`/admin/sms/journeys?code=${c.link.code}`} className="font-bold text-[var(--accent-text)] hover:underline">
                      مسیر بازدیدکننده‌ها
                    </Link>
                  )}
                </p>
              )}
            </div>
            <div className="flex flex-wrap sm:flex-col sm:items-end gap-x-3 gap-y-1 text-xs num">
              <span className={cn('rounded-full px-2 py-0.5 font-bold', (STATUS[c.status] ?? STATUS.FAILED).cls)}>{STATUS[c.status]?.label ?? c.status}</span>
              {c.status === 'SCHEDULED' ? (
                <>
                  <span className="font-bold">{c.scheduledAt ? faDateLong(c.scheduledAt) : '—'}</span>
                  <span>{faDigits(c.total)} گیرنده</span>
                  <button
                    type="button"
                    onClick={() => cancel(c)}
                    disabled={canceling !== null}
                    className="inline-flex items-center gap-1 font-bold text-red-600 dark:text-red-400 hover:underline disabled:opacity-50"
                  >
                    {canceling === c.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                    لغو ارسال
                  </button>
                </>
              ) : c.status === 'BANK' ? (
                <BankStats c={c} onChanged={onChanged} />
              ) : (
                <>
                  <span>
                    {faDigits(c.sent)} از {faDigits(c.total)} ارسال
                    {c.failed > 0 && <span className="text-red-600 dark:text-red-400"> · {faDigits(c.failed)} ناموفق</span>}
                  </span>
                  {c.delivery && c.sent > 0 && (
                    <span>
                      <span className={cn('font-bold', deliveryTone.delivered)}>{faDigits(c.delivery.delivered)} رسیده به گوشی</span>
                      {c.delivery.failed > 0 && <span className={deliveryTone.failed}> · {faDigits(c.delivery.failed)} نرسید</span>}
                      {c.delivery.blacklist > 0 && <span className={deliveryTone.blacklist}> · {faDigits(c.delivery.blacklist)} لیست سیاه</span>}
                      {c.delivery.pending > 0 && <span className={deliveryTone.pending}> · {faDigits(c.delivery.pending)} در انتظار گزارش</span>}
                    </span>
                  )}
                  <span className="text-[var(--muted-foreground)]">{timeLabel.format(new Date(c.scheduledAt ?? c.createdAt))}</span>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
