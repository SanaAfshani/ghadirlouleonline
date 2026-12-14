'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Bot, FileSpreadsheet, FileText, Link2Off, Loader2, MessageCircle, Monitor, MousePointerClick, Phone, RefreshCw, Smartphone, Tablet } from 'lucide-react';
import { cn, faDigits, safeDecode } from '@/shared/lib/utils';
import { card, timeLabel } from '@/features/admin/sms/types';
import type { JourneyEventType, SmsJourney, SmsJourneyReport, SmsLinkJourneyStats } from '@/shared/lib/sms-journeys';

const EVENT: Record<JourneyEventType, { label: string; icon: typeof Phone; cls: string }> = {
  view: { label: 'صفحه', icon: MousePointerClick, cls: 'bg-[var(--muted)] text-[var(--foreground)]' },
  phone: { label: 'تماس تلفنی', icon: Phone, cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  whatsapp: { label: 'واتس‌اپ', icon: MessageCircle, cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  form: { label: 'فرم مشاوره/تماس', icon: FileText, cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  quote: { label: 'پیش‌فاکتور', icon: FileSpreadsheet, cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
};
const DEVICE: Record<string, { label: string; icon: typeof Phone }> = {
  mobile: { label: 'موبایل', icon: Smartphone },
  tablet: { label: 'تبلت', icon: Tablet },
  desktop: { label: 'کامپیوتر', icon: Monitor },
};

const percent = (part: number, whole: number) => (whole > 0 ? `${faDigits(Math.round((part / whole) * 1000) / 10)}٪` : '—');
/** فاصله هر قدم از ورود: «+۳ دقیقه» */
const offset = (from: string, at: string) => {
  const minutes = Math.round((new Date(at).getTime() - new Date(from).getTime()) / 60_000);
  return minutes < 1 ? 'همان لحظه' : minutes < 60 ? `+${faDigits(minutes)} دقیقه` : `+${faDigits(Math.round(minutes / 60))} ساعت`;
};

/** عنوان هر لینک: منطقه/صنف ارسال بانک شماره یا ابتدای متن پیامک */
const linkTitle = (l: SmsLinkJourneyStats) => l.campaign?.target || l.campaign?.text.split('\n')[0].slice(0, 60) || safeDecode(l.path);

function LinksTable({ links }: { links: SmsLinkJourneyStats[] }) {
  if (!links.length) return <p className="text-sm text-[var(--muted-foreground)]">هنوز لینک کوتاهی ساخته نشده است.</p>;
  return (
    <div className="overflow-x-auto -mx-1">
      <table className="w-full min-w-[46rem] text-sm">
        <thead>
          <tr className="text-xs text-[var(--muted-foreground)]">
            <th className="p-2 text-start font-medium">ارسال</th>
            <th className="p-2 font-medium">رسیده / ارسال</th>
            <th className="p-2 font-medium">ورود به سایت</th>
            <th className="p-2 font-medium">درصد ورود</th>
            <th className="p-2 font-medium">صفحه در هر بازدید</th>
            <th className="p-2 font-medium">اقدام مشتری</th>
            <th className="p-2 font-medium">پیش‌نمایش ربات</th>
            <th className="p-2"><span className="sr-only">جزئیات</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)] num">
          {links.map((l) => {
            // ارسال بانک شماره: sent = رسیده به گوشی که ادمین وارد کرده؛ ارسال از خط اختصاصی: sent = ارسال‌شده
            const base = l.campaign?.sent || l.campaign?.total || 0;
            const actions = l.actions.phone + l.actions.whatsapp + l.actions.form + l.actions.quote;
            return (
              <tr key={l.code} className="align-top">
                <td className="p-2 max-w-64">
                  <p className="font-bold truncate">{linkTitle(l)}</p>
                  <p className="text-[11px] text-[var(--muted-foreground)] truncate" dir="ltr">/s/{l.code} → {safeDecode(l.path)}</p>
                  <p className="text-[11px] text-[var(--muted-foreground)]">{timeLabel.format(new Date(l.createdAt))}</p>
                </td>
                <td className="p-2 text-center">{l.campaign ? `${faDigits(l.campaign.sent)} / ${faDigits(l.campaign.total)}` : '—'}</td>
                <td className="p-2 text-center font-bold">{faDigits(l.visits)}</td>
                <td className="p-2 text-center font-bold text-[var(--accent-text)]">{percent(l.visits, base)}</td>
                <td className="p-2 text-center">{l.visits ? faDigits(l.pagesPerVisit) : '—'}</td>
                <td className="p-2 text-center">
                  <span className={cn('font-bold', actions > 0 && 'text-emerald-700 dark:text-emerald-400')}>{faDigits(l.converted)} نفر</span>
                  {actions > 0 && (
                    <span className="block text-[11px] text-[var(--muted-foreground)]">
                      {(['phone', 'whatsapp', 'form', 'quote'] as const).filter((t) => l.actions[t] > 0).map((t) => `${EVENT[t].label} ${faDigits(l.actions[t])}`).join(' · ')}
                    </span>
                  )}
                </td>
                <td className="p-2 text-center text-[var(--muted-foreground)]">{faDigits(l.bots)}</td>
                <td className="p-2 text-center">
                  {l.visits > 0 && (
                    <Link href={`/admin/sms/journeys?code=${l.code}`} className="text-xs font-bold text-[var(--accent-text)] hover:underline whitespace-nowrap">
                      مسیرها
                    </Link>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function JourneyItem({ j }: { j: SmsJourney }) {
  const device = DEVICE[j.device] ?? DEVICE.desktop;
  const DeviceIcon = device.icon;
  return (
    <li className="p-3 sm:p-4 space-y-2">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs num">
        <span className="font-bold">{timeLabel.format(new Date(j.createdAt))}</span>
        <span className="inline-flex items-center gap-1 text-[var(--muted-foreground)]">
          <DeviceIcon className="w-3.5 h-3.5" aria-hidden />
          {device.label}
        </span>
        <span className="text-[var(--muted-foreground)]" dir="ltr">/s/{j.code}</span>
      </p>
      {j.events.length === 0 ? (
        <p className="text-xs text-[var(--muted-foreground)]">بعد از ورود هیچ قدمی ثبت نشد (صفحه را بست یا فقط همان صفحه اول را دید)</p>
      ) : (
        <ol className="flex flex-wrap items-center gap-1.5" aria-label="قدم‌های بازدید">
          {j.events.map((e, i) => {
            const meta = EVENT[e.type] ?? EVENT.view;
            const Icon = meta.icon;
            return (
              <li key={i} className={cn('inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px]', meta.cls)}>
                <Icon className="w-3 h-3 shrink-0" aria-hidden />
                <span className="font-bold" dir={e.type === 'view' ? 'ltr' : undefined}>{e.type === 'view' ? safeDecode(e.path) || '/' : meta.label}</span>
                <span className="opacity-70 num">{offset(j.createdAt, e.at)}</span>
              </li>
            );
          })}
        </ol>
      )}
    </li>
  );
}

async function fetchReport(code: string): Promise<SmsJourneyReport | string> {
  try {
    const res = await fetch(`/api/admin/sms/journeys${code ? `?code=${encodeURIComponent(code)}` : ''}`);
    const json = await res.json();
    return json.success ? json.data : json.error || 'بارگذاری گزارش ناموفق بود';
  } catch {
    return 'خطا در ارتباط با سرور';
  }
}

function JourneysContent() {
  const code = useSearchParams().get('code') ?? '';
  const [report, setReport] = useState<SmsJourneyReport | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const apply = useCallback((result: SmsJourneyReport | string) => {
    if (typeof result === 'string') return setError(result);
    setReport(result);
    setError('');
  }, []);

  useEffect(() => {
    let active = true;
    fetchReport(code).then((result) => active && apply(result));
    return () => {
      active = false;
    };
  }, [code, apply]);

  const load = async () => {
    setLoading(true);
    apply(await fetchReport(code));
    setLoading(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/admin/sms" className="inline-flex items-center gap-1 text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)]">
            <ArrowRight className="w-3.5 h-3.5" aria-hidden />
            پنل پیامک
          </Link>
          <h1 className="mt-1 text-xl font-bold">مسیر ورود از پیامک</h1>
          <p className="mt-1 text-xs text-[var(--muted-foreground)] leading-6 max-w-2xl">
            هر باز شدن لینک کوتاه پیامک یک «بازدید» است؛ صفحه‌هایی که تا ۲۴ ساعت بعد دیده می‌شود و تماس، واتس‌اپ، فرم یا پیش‌فاکتور (تا ۳۰ روز) در مسیر همان بازدید ثبت می‌شود.
            پیش‌نمایش لینک در پیام‌رسان‌ها (ربات) جدا شمرده می‌شود و در «ورود به سایت» نیست. اطلاعات شخصی (IP، شماره) ذخیره نمی‌شود.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="h-10 px-4 rounded-xl bg-[var(--muted)] text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          به‌روزرسانی
        </button>
      </div>

      {code && (
        <p className="text-sm">
          فقط لینک <span className="font-bold num" dir="ltr">/s/{code}</span> ·{' '}
          <Link href="/admin/sms/journeys" className="text-[var(--accent-text)] font-bold hover:underline">همه لینک‌ها</Link>
        </p>
      )}

      {error && <p className="rounded-xl bg-red-500/10 text-red-700 dark:text-red-400 text-sm px-4 py-3">{error}</p>}
      {!report && !error && <Loader2 className="w-6 h-6 animate-spin text-[var(--muted-foreground)]" aria-label="در حال بارگذاری" />}

      {report && (
        <>
          <section className={`${card} p-5 sm:p-6 space-y-3`} aria-labelledby="sms-links-title">
            <h2 id="sms-links-title" className="font-bold">ارسال‌ها و لینک‌ها</h2>
            <p className="text-xs text-[var(--muted-foreground)] leading-6">
              درصد ورود = ورود به سایت ÷ رسیده به گوشی (برای بانک شماره همان عددی که از گزارش sms.ir وارد کرده‌اید؛ برای ارسال از خط اختصاصی، تعداد ارسال‌شده).
            </p>
            <LinksTable links={report.links} />
          </section>

          <section className={`${card} p-5 sm:p-6 space-y-3`} aria-labelledby="sms-journeys-title">
            <h2 id="sms-journeys-title" className="font-bold">مسیر بازدیدکننده‌ها {code ? '' : '(۵۰ بازدید اخیر)'}</h2>
            {report.journeys.length === 0 ? (
              <p className="text-sm text-[var(--muted-foreground)]">هنوز کسی از لینک پیامک وارد سایت نشده است.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                {report.journeys.map((j) => <JourneyItem key={j.id} j={j} />)}
              </ul>
            )}
          </section>

          {!code && (
            <section className={`${card} p-5 sm:p-6 space-y-3`} aria-labelledby="sms-invalid-title">
              <h2 id="sms-invalid-title" className="font-bold flex items-center gap-1.5">
                <Link2Off className="w-4 h-4" aria-hidden />
                لینک‌های خراب یا اشتباه
              </h2>
              {report.invalid.length === 0 ? (
                <p className="text-sm text-[var(--muted-foreground)] flex items-center gap-1.5">
                  <Bot className="w-4 h-4" aria-hidden />
                  هیچ لینک خرابی باز نشده — لینک‌های پیامک درست به سایت می‌رسند.
                </p>
              ) : (
                <>
                  <p className="text-xs text-[var(--muted-foreground)] leading-6">این آدرس‌ها باز شده‌اند ولی چنین لینکی وجود ندارد (کد ناقص یا اشتباه در متن پیامک). بازدیدکننده به صفحه اول سایت رفته است.</p>
                  <ul className="flex flex-wrap gap-2 text-xs num">
                    {report.invalid.map((i, n) => (
                      <li key={n} className="rounded-lg bg-red-500/10 text-red-700 dark:text-red-400 px-2 py-1">
                        <span dir="ltr">/s/{i.code}</span> · {timeLabel.format(new Date(i.at))}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}

/** useSearchParams در Next باید داخل Suspense باشد */
export default function AdminSmsJourneysPage() {
  return (
    <Suspense fallback={null}>
      <JourneysContent />
    </Suspense>
  );
}
