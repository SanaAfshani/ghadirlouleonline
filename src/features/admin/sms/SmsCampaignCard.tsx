'use client';

import { useEffect, useState } from 'react';
import { CalendarClock, Check, Loader2, Megaphone, Shuffle, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { cn, faDigits } from '@/shared/lib/utils';
import { useConfirm } from '@/shared/ui/ConfirmDialog';
import {
  MAX_CAMPAIGN_TEXT,
  OPT_OUT,
  SHORT_CODE_LENGTH,
  composeCampaignText,
  contentSmsText,
  isSmsContentKind,
  smsTemplatesFor,
  parseMobileList,
  parseSitePath,
  shortLinkUrl,
  smsParts,
  type SmsContentItem,
} from '@/shared/lib/sms-config';
import { faDateLong, fromJalali, jalaliParts } from '@/shared/lib/jalali';
import { ValidUntilField } from '@/features/quotes/ValidUntilField';
import { SmsContentPicker, isContentSource, type SmsLinkSource } from './SmsContentPicker';
import { SmsPhonePreview } from './SmsPhonePreview';
import { SmsCampaignHistory } from './SmsCampaignHistory';
import { EMPTY_BULK, SmsBulkTarget, bulkTargetLabel, type BulkChoice } from './SmsBulkTarget';
import { card, inputCls, ltrStyle, type SmsCampaignRow } from './types';

/** ساعت پیش‌فرض ارسال محتوای تازه: فردا ساعت ۱۰ صبح به وقت تهران */
const DEFAULT_SEND_HOUR = 10;
/** کد نمونه هم‌طولِ کد واقعی — برای پیش‌نمایش و شمارش بخش‌ها؛ کد واقعی موقع ثبت ساخته می‌شود */
const SAMPLE_LINK = shortLinkUrl('a7k2m9'.slice(0, SHORT_CODE_LENGTH));

const tomorrowAt = (hour: number) => {
  const t = jalaliParts(new Date(Date.now() + 86_400_000));
  return fromJalali(t.year, t.month, t.day, hour, 0)?.toISOString() ?? null;
};

/**
 * دکمه «پیامک برای این مقاله» در ویرایش مقاله این صفحه را با ?kind=&title=&link= باز می‌کند:
 * همان محتوا انتخاب‌شده، متن معرفی و ارسال زمان‌دار فردا ساعت ۱۰ پر می‌شود.
 * کارت فقط بعد از بارگذاری داده در مرورگر رندر می‌شود، پس خواندن window این‌جا امن است.
 */
function readPrefill(): { item: SmsContentItem; scheduledAt: string | null } | null {
  const params = new URLSearchParams(window.location.search);
  const title = params.get('title')?.trim();
  const path = params.get('link')?.trim();
  const kind = params.get('kind') ?? 'blog';
  if (!title || !path || !isSmsContentKind(kind)) return null;
  return { item: { id: path, kind, title, path, image: null, meta: '' }, scheduledAt: tomorrowAt(DEFAULT_SEND_HOUR) };
}

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="grid grid-cols-[auto_1fr] gap-x-3" aria-labelledby={`sms-step-${n}`}>
      <span className="grid place-items-center w-7 h-7 rounded-full bg-[var(--accent)] text-[var(--accent-foreground)] text-sm font-black num" aria-hidden>
        {faDigits(n)}
      </span>
      <div className="min-w-0 space-y-3 pb-6 border-b border-[var(--border)] last:border-0 last:pb-0">
        <div>
          <h3 id={`sms-step-${n}`} className="font-bold leading-7">{title}</h3>
          {hint && <p className="text-xs text-[var(--muted-foreground)] leading-6">{hint}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}

type Props = {
  /** اتصال و خط اختصاصی تنظیم شده؛ وگرنه دلیلش */
  blocked: string | null;
  /** خط اختصاصی (فرستنده) برای پیش‌نمایش */
  line: string;
  customers: number;
  campaigns: SmsCampaignRow[];
  onStarted: () => void;
};

/** «سازنده پیامک»: انتخاب محتوای سایت، متن، گیرنده‌ها و زمان ارسال با پیش‌نمایش زنده روی گوشی */
export function SmsCampaignCard({ blocked, line, customers, campaigns, onStarted }: Props) {
  const confirm = useConfirm();
  const [prefill] = useState(readPrefill);
  const [source, setSource] = useState<SmsLinkSource>(prefill?.item.kind ?? 'blog');
  const [selected, setSelected] = useState<SmsContentItem | null>(prefill?.item ?? null);
  const [customLink, setCustomLink] = useState('');
  const [templateId, setTemplateId] = useState<string | undefined>();
  const [text, setText] = useState(prefill ? contentSmsText(prefill.item.kind, prefill.item.title) : '');
  const [includeCustomers, setIncludeCustomers] = useState(true);
  const [manual, setManual] = useState('');
  /** list = مشتری‌های سایت و شماره‌های دستی؛ bulk = تصادفی از بانک شماره ملی پیامک */
  const [audience, setAudience] = useState<'list' | 'bulk'>('list');
  const [bulk, setBulk] = useState<BulkChoice>(EMPTY_BULK);
  const [mode, setMode] = useState<'now' | 'scheduled'>(prefill ? 'scheduled' : 'now');
  const [scheduledAt, setScheduledAt] = useState<string | null>(prefill?.scheduledAt ?? null);
  const [sending, setSending] = useState(false);
  const scheduled = mode === 'scheduled';

  // پارامترهای پیش‌پر از آدرس پاک می‌شوند تا با رفرش صفحه دوباره پر نشوند
  useEffect(() => {
    if (prefill) window.history.replaceState(null, '', window.location.pathname);
  }, [prefill]);

  const contentSource = isContentSource(source);
  const link = contentSource ? (selected?.kind === source ? selected.path : '') : source === 'custom' ? customLink.trim() : '';
  const linkPath = link ? parseSitePath(link) : null;
  const customInvalid = source === 'custom' && Boolean(customLink.trim()) && !linkPath;
  const missingContent = contentSource && !linkPath;

  const finalText = text.trim() ? composeCampaignText(text, linkPath ? SAMPLE_LINK : null) : '';
  const { chars, parts } = smsParts(finalText);
  const list = parseMobileList(manual);
  const isBulk = audience === 'bulk';
  const bulkBranch = bulk.path.at(-1) ?? null;
  const bulkCount = Number(bulk.count);
  const bulkCountValid = Number.isInteger(bulkCount) && bulkCount > 0 && (bulk.available === null || bulkCount <= bulk.available);
  // سقف تقریبی؛ شماره‌های مشترک دستی و مشتری‌ها در سرور یکی می‌شوند
  const recipients = isBulk ? (bulkCountValid ? bulkCount : 0) : (includeCustomers ? customers : 0) + list.valid.length;
  // فقط ارسال فوری از خط خودمان منتظر ارسال در جریان می‌ماند؛ زمان‌دار و تصادفی (صف ملی پیامک) هر وقت ثبت می‌شوند
  const busy = !scheduled && !isBulk && campaigns.some((c) => c.status === 'SENDING');

  // قالب‌های متن همین نوع محتوا (یا عمومی برای لینک دلخواه / بدون لینک)
  const templateKind = contentSource ? source : null;
  const templates = smsTemplatesFor(templateKind);
  const contentTitle = contentSource && selected?.kind === source ? selected.title : '';
  const needsSelection = contentSource && !contentTitle;
  const activeTemplate = templates.find((t) => t.text(contentTitle.trim()) === text)?.id;

  const changeSource = (next: SmsLinkSource) => {
    setSource(next);
    setTemplateId(undefined);
  };

  const select = (item: SmsContentItem) => {
    setSelected(item);
    // قالبی که ادمین برای این نوع برگزیده، روی محتوای تازه هم می‌ماند
    setText(contentSmsText(item.kind, item.title, templateId));
  };

  const applyTemplate = (id: string) => {
    setTemplateId(id);
    setText(contentSmsText(templateKind, contentTitle, id));
  };

  const problem = blocked
    ? null
    : missingContent
      ? 'یک مورد از فهرست انتخاب کنید'
      : source === 'custom' && !customLink.trim()
        ? 'لینک دلخواه را وارد کنید (یا «بدون لینک» را بزنید)'
        : customInvalid
        ? 'لینک دلخواه درست نیست'
        : !text.trim()
          ? 'متن پیامک خالی است'
          : isBulk && !bulkBranch
            ? 'منطقه ارسال تصادفی را انتخاب کنید'
          : isBulk && bulk.available === null
            ? 'در حال شمارش شماره‌های منطقه…'
          : isBulk && !bulkCountValid
            ? `تعداد گیرنده باید بین ۱ و ${faDigits(bulk.available ?? 0)} باشد`
          : !recipients
            ? 'گیرنده‌ای انتخاب نشده'
            : scheduled && !scheduledAt
              ? 'زمان ارسال را انتخاب کنید'
              : null;

  const start = async () => {
    const target = bulkTargetLabel(bulk.path);
    const cost = isBulk
      ? `به ${faDigits(recipients)} شماره تصادفی در ${target}، هر پیام ${faDigits(parts)} بخش (حدود ${faDigits(recipients * parts)} پیامک از اعتبار پنل، با تعرفه ارسال منطقه‌ای ملی پیامک).`
      : `به حداکثر ${faDigits(recipients)} شماره، هر پیام ${faDigits(parts)} بخش (حدود ${faDigits(recipients * parts)} پیامک از اعتبار پنل).`;
    const ok = await confirm({
      title: isBulk ? 'ارسال تصادفی از بانک شماره' : scheduled ? 'زمان‌بندی ارسال گروهی' : 'ارسال گروهی پیامک',
      message: isBulk
        ? `${scheduled && scheduledAt ? `${faDateLong(scheduledAt)} ` : ''}${cost} ملی پیامک اول متن را بررسی و تأیید می‌کند؛ تا شروع ارسال از تاریخچه پایین قابل لغو است.`
        : scheduled && scheduledAt ? `${faDateLong(scheduledAt)} ${cost} تا پیش از آن زمان می‌توانید لغوش کنید.` : `${cost} ارسال برگشت‌پذیر نیست.`,
      confirmLabel: scheduled ? 'زمان‌بندی' : 'ارسال',
    });
    if (!ok) return;

    setSending(true);
    try {
      const res = await fetch('/api/admin/sms/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          link,
          includeCustomers,
          manual,
          scheduledAt: scheduled ? scheduledAt : null,
          bulk: isBulk && bulkBranch ? { branch: bulkBranch.id, range: bulk.range, count: bulkCount, target } : null,
        }),
      });
      const json = await res.json();
      if (!json.success) return toast.error(json.error || 'ارسال ثبت نشد');
      toast.success(isBulk ? 'ارسال تصادفی ثبت شد؛ منتظر تأیید ملی پیامک' : scheduled ? 'ارسال زمان‌دار ثبت شد' : 'ارسال گروهی شروع شد');
      setSelected(null);
      setCustomLink('');
      setText('');
      setManual('');
      setBulk((prev) => ({ ...prev, count: '' }));
      setScheduledAt(null);
      onStarted();
    } catch {
      toast.error('خطا در ارتباط با سرور');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className={`${card} p-5 sm:p-6 space-y-6`} aria-labelledby="sms-campaign-title">
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid place-items-center w-11 h-11 rounded-2xl bg-[var(--accent)]/15 text-[var(--accent-text)]" aria-hidden>
          <Megaphone className="w-5 h-5" />
        </span>
        <div className="flex-1 min-w-0">
          <h2 id="sms-campaign-title" className="text-lg font-bold">سازنده پیامک تبلیغاتی</h2>
          <p className="mt-0.5 text-xs text-[var(--muted-foreground)] leading-6">
            مقاله، محصول یا پروژه‌ای از سایت را انتخاب کنید تا متن و لینک کوتاهش ساخته شود؛ همین الان یا در زمان دلخواه از خط اختصاصی ارسال می‌شود.
            «{OPT_OUT}» خودکار ته پیامک می‌آید و شماره‌هایی که تبلیغ را بسته‌اند پیام را نمی‌گیرند.
          </p>
        </div>
      </div>

      {blocked && <p className="rounded-xl bg-amber-500/10 text-amber-800 dark:text-amber-300 text-sm px-4 py-3">{blocked}</p>}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="space-y-6 min-w-0">
          <Step n={1} title="چه چیزی را معرفی می‌کنید؟" hint="از فهرست محتوای منتشرشده سایت انتخاب کنید؛ متن پیامک خودکار نوشته می‌شود.">
            <SmsContentPicker
              source={source}
              onSource={changeSource}
              selected={selected}
              onSelect={select}
              customLink={customLink}
              onCustomLink={setCustomLink}
              customInvalid={customInvalid}
            />
          </Step>

          <Step n={2} title="متن پیامک" hint="یک قالب آماده انتخاب کنید و اگر لازم بود ویرایشش کنید. تا ۲ بخش (حدود ۱۳۰ حرف) بهترین بازده را دارد.">
            <div role="group" aria-label="قالب‌های آماده متن">
              {needsSelection && <p className="mb-2 text-xs text-[var(--muted-foreground)]">اول از قدم ۱ یک مورد انتخاب کنید تا قالب‌ها با عنوانش پر شوند.</p>}
              <ul className="grid gap-2 sm:grid-cols-2">
                {templates.map((t) => {
                  const active = activeTemplate === t.id;
                  return (
                    <li key={t.id}>
                      <button
                        type="button"
                        onClick={() => applyTemplate(t.id)}
                        disabled={needsSelection}
                        aria-pressed={active}
                        className={cn(
                          'w-full h-full rounded-xl border p-2.5 text-start transition-[border-color,background-color] disabled:opacity-50 disabled:cursor-not-allowed',
                          active ? 'border-[var(--accent)] bg-[var(--accent)]/10' : 'border-[var(--border)] hover:border-[var(--accent)]/50',
                        )}
                      >
                        <span className="flex items-center gap-1.5 text-xs font-bold">
                          {active && <Check className="w-3.5 h-3.5 text-[var(--accent-text)]" aria-hidden />}
                          {t.label}
                        </span>
                        <span className="mt-1 block text-[11px] leading-5 text-[var(--muted-foreground)] whitespace-pre-line line-clamp-3">
                          {t.text(contentTitle || '…')}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
            <label htmlFor="sms-campaign-text" className="block text-xs font-bold">متن نهایی (قابل ویرایش)</label>
            <textarea
              id="sms-campaign-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={MAX_CAMPAIGN_TEXT}
              rows={4}
              placeholder="مثلاً: قیمت روز لوله کاروگیت به‌روز شد..."
              className={`${inputCls} py-2.5 leading-7 resize-y`}
            />
            <p className={cn('text-xs num', parts > 2 ? 'text-amber-700 dark:text-amber-400' : 'text-[var(--muted-foreground)]')} aria-live="polite">
              {faDigits(chars)} نویسه {linkPath ? 'با لینک کوتاه و ' : 'با '}«{OPT_OUT}» · {faDigits(parts)} بخش
              {parts > 2 && ' — متن را کوتاه‌تر کنید تا هزینه کمتر شود'}
            </p>
          </Step>

          <Step n={3} title="گیرنده‌ها">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="نوع گیرنده‌ها">
              {(['list', 'bulk'] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setAudience(a)}
                  aria-pressed={audience === a}
                  className={cn(
                    'h-10 px-4 rounded-xl text-sm font-bold flex items-center gap-1.5',
                    audience === a ? 'bg-[var(--foreground)] text-[var(--background)]' : 'bg-[var(--muted)] text-[var(--muted-foreground)]',
                  )}
                >
                  {a === 'list' ? <Users className="w-4 h-4" /> : <Shuffle className="w-4 h-4" />}
                  {a === 'list' ? 'مشتری‌ها و شماره‌های من' : 'تصادفی از بانک شماره'}
                </button>
              ))}
            </div>
            {isBulk ? (
              <>
                <p className="text-xs text-[var(--muted-foreground)] leading-6">
                  ملی پیامک از بانک شماره همان منطقه و اپراتور به تعداد دلخواه، تصادفی می‌فرستد (شماره‌ها به سایت داده نمی‌شوند). هر ارسال اول باید تأیید ملی پیامک را بگیرد.
                </p>
                <SmsBulkTarget value={bulk} onChange={setBulk} />
              </>
            ) : (
              <>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={includeCustomers} onChange={(e) => setIncludeCustomers(e.target.checked)} className="w-4 h-4 accent-[var(--accent)]" />
                  مشتری‌های سایت (فرم مشاوره/تماس و پیش‌فاکتور) — <span className="num font-bold">{faDigits(customers)}</span> شماره
                </label>
                <div>
                  <label htmlFor="sms-campaign-manual" className="block text-xs text-[var(--muted-foreground)] mb-1">شماره‌های دیگر (هر خط یک شماره)</label>
                  <textarea
                    id="sms-campaign-manual"
                    value={manual}
                    onChange={(e) => setManual(e.target.value)}
                    rows={3}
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
              </>
            )}
          </Step>

          <Step n={4} title="زمان ارسال" hint="بهترین زمان: شنبه تا چهارشنبه، ۹ تا ۱۲ یا ۱۶ تا ۱۹.">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="زمان ارسال">
              {(['now', 'scheduled'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  aria-pressed={mode === m}
                  className={cn(
                    'h-10 px-4 rounded-xl text-sm font-bold flex items-center gap-1.5',
                    mode === m ? 'bg-[var(--foreground)] text-[var(--background)]' : 'bg-[var(--muted)] text-[var(--muted-foreground)]',
                  )}
                >
                  {m === 'now' ? <Megaphone className="w-4 h-4" /> : <CalendarClock className="w-4 h-4" />}
                  {m === 'now' ? 'همین الان' : 'زمان‌دار'}
                </button>
              ))}
            </div>
            {scheduled && (
              <ValidUntilField
                value={scheduledAt}
                onChange={setScheduledAt}
                allowEmpty={false}
                placeholder="انتخاب روز و ساعت ارسال"
                dialogLabel="انتخاب زمان ارسال پیامک"
                hint={(v) => `در ${faDateLong(v)} به وقت تهران ارسال می‌شود`}
              />
            )}
          </Step>
        </div>

        <aside className="lg:sticky lg:top-4 self-start space-y-4" aria-label="پیش‌نمایش و ارسال">
          <SmsPhonePreview text={finalText} sender={line} chars={chars} parts={parts} />

          <dl className="rounded-xl bg-[var(--muted)] p-3 text-xs space-y-1.5 num">
            <div className="flex justify-between gap-2">
              <dt className="flex items-center gap-1 text-[var(--muted-foreground)]"><Users className="w-3.5 h-3.5" aria-hidden />گیرنده‌ها</dt>
              <dd className="font-bold">{faDigits(recipients)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--muted-foreground)]">پیامک مصرفی (حدود)</dt>
              <dd className="font-bold">{faDigits(recipients * parts)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--muted-foreground)]">زمان</dt>
              <dd className="font-bold text-end">{scheduled ? (scheduledAt ? faDateLong(scheduledAt) : '—') : 'همین الان'}</dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={start}
            disabled={Boolean(blocked) || Boolean(problem) || busy || sending}
            className="w-full h-12 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : scheduled ? <CalendarClock className="w-4 h-4" /> : <Megaphone className="w-4 h-4" />}
            {busy ? 'ارسال قبلی در جریان است' : scheduled ? 'زمان‌بندی ارسال' : 'ارسال'}
          </button>
          {/* دلیل غیرفعال بودن همیشه کنار خود دکمه — قبلاً «اتصال/خط تنظیم نشده» فقط بالای کارت بود و دیده نمی‌شد */}
          {(blocked || problem) && (
            <p className={cn('text-center text-xs leading-6', blocked ? 'text-amber-700 dark:text-amber-400 font-bold' : 'text-[var(--muted-foreground)]')}>
              {blocked ?? problem}
            </p>
          )}
        </aside>
      </div>

      <SmsCampaignHistory campaigns={campaigns} onChanged={onStarted} />
    </section>
  );
}
