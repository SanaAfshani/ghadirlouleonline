'use client';

import { useState } from 'react';
import { CalendarClock, Loader2, Megaphone, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { cn, faDigits } from '@/shared/lib/utils';
import { useConfirm } from '@/shared/ui/ConfirmDialog';
import { MAX_CAMPAIGN_TEXT, OPT_OUT, parseMobileList, smsParts, withOptOut } from '@/shared/lib/sms-config';
import { faDateLong } from '@/shared/lib/jalali';
import { ValidUntilField } from '@/features/quotes/ValidUntilField';
import { card, inputCls, ltrStyle, timeLabel, type SmsCampaignRow } from './types';

const STATUS: Record<SmsCampaignRow['status'], { label: string; cls: string }> = {
  SCHEDULED: { label: 'زمان‌دار', cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  CANCELED: { label: 'لغو شد', cls: 'bg-[var(--muted)] text-[var(--muted-foreground)]' },
  SENDING: { label: 'در حال ارسال', cls: 'bg-blue-500/10 text-blue-700 dark:text-blue-400' },
  DONE: { label: 'ارسال شد', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  FAILED: { label: 'متوقف شد', cls: 'bg-red-500/10 text-red-700 dark:text-red-400' },
};

type Props = {
  /** اتصال و خط اختصاصی تنظیم شده؛ وگرنه دلیلش */
  blocked: string | null;
  customers: number;
  campaigns: SmsCampaignRow[];
  onStarted: () => void;
};

/** ارسال گروهی تبلیغاتی از خط اختصاصی + تاریخچه ارسال‌ها */
export function SmsCampaignCard({ blocked, customers, campaigns, onStarted }: Props) {
  const confirm = useConfirm();
  const [text, setText] = useState('');
  const [includeCustomers, setIncludeCustomers] = useState(true);
  const [manual, setManual] = useState('');
  const [sending, setSending] = useState(false);
  const [mode, setMode] = useState<'now' | 'scheduled'>('now');
  const [scheduledAt, setScheduledAt] = useState<string | null>(null);
  const [canceling, setCanceling] = useState<string | null>(null);
  const scheduled = mode === 'scheduled';

  const finalText = text.trim() ? withOptOut(text) : '';
  const { chars, parts } = smsParts(finalText);
  const list = parseMobileList(manual);
  // سقف تقریبی؛ شماره‌های مشترک دستی و مشتری‌ها در سرور یکی می‌شوند
  const recipients = (includeCustomers ? customers : 0) + list.valid.length;
  // فقط ارسال فوری منتظر ارسال در جریان می‌ماند؛ زمان‌دار هر وقت ثبت می‌شود
  const busy = !scheduled && campaigns.some((c) => c.status === 'SENDING');

  const start = async () => {
    const cost = `به حداکثر ${faDigits(recipients)} شماره، هر پیام ${faDigits(parts)} بخش (حدود ${faDigits(recipients * parts)} پیامک از اعتبار پنل).`;
    const ok = await confirm({
      title: scheduled ? 'زمان‌بندی ارسال گروهی' : 'ارسال گروهی پیامک',
      message: scheduled && scheduledAt
        ? `${faDateLong(scheduledAt)} ${cost} تا پیش از آن زمان می‌توانید لغوش کنید.`
        : `${cost} ارسال برگشت‌پذیر نیست.`,
      confirmLabel: scheduled ? 'زمان‌بندی' : 'ارسال',
    });
    if (!ok) return;

    setSending(true);
    try {
      const res = await fetch('/api/admin/sms/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, includeCustomers, manual, scheduledAt: scheduled ? scheduledAt : null }),
      });
      const json = await res.json();
      if (!json.success) return toast.error(json.error || 'ارسال ثبت نشد');
      toast.success(scheduled ? 'ارسال زمان‌دار ثبت شد' : 'ارسال گروهی شروع شد');
      setText('');
      setManual('');
      setScheduledAt(null);
      onStarted();
    } catch {
      toast.error('خطا در ارتباط با سرور');
    } finally {
      setSending(false);
    }
  };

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
      onStarted();
    } catch {
      toast.error('خطا در ارتباط با سرور');
    } finally {
      setCanceling(null);
    }
  };

  return (
    <section className={`${card} p-5 sm:p-6 space-y-5`} aria-labelledby="sms-campaign-title">
      <div>
        <h2 id="sms-campaign-title" className="text-lg font-bold">ارسال گروهی (تبلیغاتی)</h2>
        <p className="mt-1 text-xs text-[var(--muted-foreground)] leading-6">
          از خط اختصاصی ارسال می‌شود و «{OPT_OUT}» خودکار به انتهای متن اضافه می‌شود. شماره‌هایی که پیامک تبلیغاتی را در مخابرات بسته‌اند پیام را نمی‌گیرند.
        </p>
      </div>

      {blocked && <p className="rounded-xl bg-amber-500/10 text-amber-800 dark:text-amber-300 text-sm px-4 py-3">{blocked}</p>}

      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <label htmlFor="sms-campaign-text" className="block text-sm font-medium mb-1.5">متن پیامک</label>
          <textarea
            id="sms-campaign-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX_CAMPAIGN_TEXT}
            rows={6}
            placeholder="مثلاً: قیمت روز لوله کاروگیت به‌روز شد..."
            className={`${inputCls} py-2.5 leading-7 resize-y`}
          />
          <p className="mt-1.5 text-xs text-[var(--muted-foreground)] num" aria-live="polite">
            {faDigits(chars)} نویسه با «{OPT_OUT}» · {faDigits(parts)} بخش
          </p>
        </div>

        <fieldset className="space-y-3">
          <legend className="block text-sm font-medium mb-1.5">گیرنده‌ها</legend>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={includeCustomers} onChange={(e) => setIncludeCustomers(e.target.checked)} className="w-4 h-4 accent-[var(--accent)]" />
            مشتری‌های سایت (فرم مشاوره/تماس و پیش‌فاکتور) — <span className="num">{faDigits(customers)}</span> شماره
          </label>
          <div>
            <label htmlFor="sms-campaign-manual" className="block text-xs text-[var(--muted-foreground)] mb-1">شماره‌های دیگر (هر خط یک شماره)</label>
            <textarea
              id="sms-campaign-manual"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              rows={4}
              placeholder="09..."
              style={ltrStyle}
              className={`${inputCls} py-2.5 leading-7 resize-y text-sm`}
            />
            {manual.trim() && (
              <p className="mt-1 text-xs text-[var(--muted-foreground)] num">
                {faDigits(list.valid.length)} شماره معتبر
                {list.invalid > 0 && <span className="text-red-600 dark:text-red-400"> · {faDigits(list.invalid)} نامعتبر (ارسال نمی‌شود)</span>}
              </p>
            )}
          </div>
        </fieldset>
      </div>

      <div className="grid gap-3 sm:grid-cols-[auto_1fr] sm:items-start border-t border-[var(--border)] pt-4">
        <div className="flex gap-1.5" role="group" aria-label="زمان ارسال">
          {(['now', 'scheduled'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={cn(
                'h-11 px-4 rounded-xl text-sm font-bold flex items-center gap-1.5',
                mode === m ? 'bg-[var(--foreground)] text-[var(--background)]' : 'bg-[var(--muted)] text-[var(--muted-foreground)]',
              )}
            >
              {m === 'now' ? <Megaphone className="w-4 h-4" /> : <CalendarClock className="w-4 h-4" />}
              {m === 'now' ? 'همین الان' : 'زمان‌دار'}
            </button>
          ))}
        </div>
        {scheduled && (
          <div className="min-w-0">
            <ValidUntilField
              value={scheduledAt}
              onChange={setScheduledAt}
              allowEmpty={false}
              placeholder="انتخاب روز و ساعت ارسال"
              dialogLabel="انتخاب زمان ارسال پیامک"
              hint={(v) => `در ${faDateLong(v)} به وقت تهران ارسال می‌شود`}
            />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm num">
          گیرنده‌ها: <b>{faDigits(recipients)}</b>
        </p>
        <button
          type="button"
          onClick={start}
          disabled={Boolean(blocked) || busy || sending || !finalText || !recipients || (scheduled && !scheduledAt)}
          className="h-11 px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] text-sm font-bold flex items-center gap-1.5 disabled:opacity-50"
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : scheduled ? <CalendarClock className="w-4 h-4" /> : <Megaphone className="w-4 h-4" />}
          {busy ? 'ارسال قبلی در جریان است' : scheduled ? 'زمان‌بندی ارسال' : 'ارسال'}
        </button>
      </div>

      {campaigns.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-bold text-sm">ارسال‌های زمان‌دار و اخیر</h3>
          <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
            {campaigns.map((c) => (
              <li key={c.id} className="p-3 sm:p-4 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-start">
                <div className="min-w-0">
                  <p className="text-sm leading-7 whitespace-pre-wrap break-words line-clamp-3">{c.text}</p>
                  {c.error && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{c.error}</p>}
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
                  ) : (
                    <>
                      <span>
                        {faDigits(c.sent)} از {faDigits(c.total)} ارسال
                        {c.failed > 0 && <span className="text-red-600 dark:text-red-400"> · {faDigits(c.failed)} ناموفق</span>}
                      </span>
                      <span className="text-[var(--muted-foreground)]">{timeLabel.format(new Date(c.scheduledAt ?? c.createdAt))}</span>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
