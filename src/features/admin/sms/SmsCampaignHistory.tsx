'use client';

import { useState } from 'react';
import { Loader2, MousePointerClick, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { cn, faDigits, safeDecode } from '@/shared/lib/utils';
import { useConfirm } from '@/shared/ui/ConfirmDialog';
import { faDateLong } from '@/shared/lib/jalali';
import { BULK_STATUS, isBulkCancelable, isBulkPending } from '@/shared/lib/sms-config';
import { deliveryTone, timeLabel, type SmsCampaignRow } from './types';

const STATUS: Record<Exclude<SmsCampaignRow['status'], 'BULK'>, { label: string; cls: string }> = {
  SCHEDULED: { label: 'زمان‌دار', cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  CANCELED: { label: 'لغو شد', cls: 'bg-[var(--muted)] text-[var(--muted-foreground)]' },
  SENDING: { label: 'در حال ارسال', cls: 'bg-blue-500/10 text-blue-700 dark:text-blue-400' },
  DONE: { label: 'ارسال شد', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  FAILED: { label: 'متوقف شد', cls: 'bg-red-500/10 text-red-700 dark:text-red-400' },
};

/** برچسب وضعیت هر ارسال؛ ارسال تصادفی وضعیتش را از ملی پیامک می‌گیرد */
function statusOf(c: SmsCampaignRow): { label: string; cls: string } {
  if (c.status !== 'BULK') return STATUS[c.status] ?? { label: c.status, cls: STATUS.FAILED.cls };
  const label = BULK_STATUS[c.bulkStatus ?? 0] ?? `کد ${c.bulkStatus}`;
  if (isBulkPending(c.bulkStatus)) return { label, cls: STATUS.SCHEDULED.cls };
  return { label, cls: c.bulkStatus === 3 ? STATUS.DONE.cls : c.bulkStatus === 4 || c.bulkStatus === 7 ? STATUS.FAILED.cls : STATUS.CANCELED.cls };
}

const canCancel = (c: SmsCampaignRow) => c.status === 'SCHEDULED' || (c.status === 'BULK' && isBulkCancelable(c.bulkStatus));

/** ارسال‌های زمان‌دار در انتظار (با لغو) و ارسال‌های اخیر با آمار کلیک و درخواست لینک کوتاه */
export function SmsCampaignHistory({ campaigns, onChanged }: { campaigns: SmsCampaignRow[]; onChanged: () => void }) {
  const confirm = useConfirm();
  const [canceling, setCanceling] = useState<string | null>(null);

  const cancel = async (c: SmsCampaignRow) => {
    const ok = await confirm({
      title: c.status === 'BULK' ? 'لغو ارسال تصادفی' : 'لغو ارسال زمان‌دار',
      message: `ارسال ${c.scheduledAt ? faDateLong(c.scheduledAt) : ''} به ${faDigits(c.total)} شماره${c.target ? ` (${c.target})` : ''} لغو می‌شود.`,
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
      else toast.success('ارسال لغو شد');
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
              {c.target && <p className="mt-1 text-xs font-bold">تصادفی: {c.target}</p>}
              {c.error && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{c.error}</p>}
              {c.link && (
                <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs num">
                  <span className="inline-flex items-center gap-1 font-bold text-[var(--accent-text)]">
                    <MousePointerClick className="w-3.5 h-3.5" aria-hidden />
                    {faDigits(c.link.clicks)} کلیک
                  </span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">{faDigits(c.link.leads)} درخواست بعد از کلیک</span>
                  <span className="text-[var(--muted-foreground)] truncate max-w-full" dir="ltr">{safeDecode(c.link.path)}</span>
                </p>
              )}
            </div>
            <div className="flex flex-wrap sm:flex-col sm:items-end gap-x-3 gap-y-1 text-xs num">
              <span className={cn('rounded-full px-2 py-0.5 font-bold', statusOf(c).cls)}>{statusOf(c).label}</span>
              {canCancel(c) ? (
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
