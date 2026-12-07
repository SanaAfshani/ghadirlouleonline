'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { Ban, Building2, Check, Link2, Newspaper, Package, RefreshCw, Search, type LucideIcon } from 'lucide-react';
import { cn, safeDecode } from '@/shared/lib/utils';
import { SMS_CONTENT_KINDS, SMS_CONTENT_KIND_KEYS, type SmsContentItem, type SmsContentKind } from '@/shared/lib/sms-config';
import { inputCls, ltrStyle } from './types';

/** منبع لینک پیامک: محتوای سایت، لینک دلخواه یا بدون لینک */
export type SmsLinkSource = SmsContentKind | 'custom' | 'none';

const SOURCES: { key: SmsLinkSource; label: string; icon: LucideIcon }[] = [
  { key: 'blog', label: SMS_CONTENT_KINDS.blog.label, icon: Newspaper },
  { key: 'product', label: SMS_CONTENT_KINDS.product.label, icon: Package },
  { key: 'project', label: SMS_CONTENT_KINDS.project.label, icon: Building2 },
  { key: 'custom', label: 'لینک دلخواه', icon: Link2 },
  { key: 'none', label: 'بدون لینک', icon: Ban },
];

const SEARCH_DELAY_MS = 250;

type ListState = { status: 'loading' } | { status: 'error'; error: string } | { status: 'ready'; items: SmsContentItem[] };

type Props = {
  source: SmsLinkSource;
  onSource: (source: SmsLinkSource) => void;
  selected: SmsContentItem | null;
  onSelect: (item: SmsContentItem) => void;
  customLink: string;
  onCustomLink: (value: string) => void;
  customInvalid: boolean;
};

export const isContentSource = (source: SmsLinkSource): source is SmsContentKind =>
  SMS_CONTENT_KIND_KEYS.includes(source as SmsContentKind);

/** عکس کوچک کارت؛ بدون عکس یا عکسِ پاک‌شده، آیکن ساده به جای تصویر شکسته */
function Thumb({ src }: { src: string | null }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <Newspaper className="w-5 h-5 text-[var(--muted-foreground)]" aria-hidden />;
  return <Image src={src} alt="" fill sizes="56px" className="object-cover" onError={() => setFailed(true)} />;
}

/** قدم «چه چیزی معرفی شود»: انتخاب مقاله/محصول/پروژه منتشرشده از فهرست با جستجو، یا لینک دلخواه */
export function SmsContentPicker({ source, onSource, selected, onSelect, customLink, onCustomLink, customInvalid }: Props) {
  const [query, setQuery] = useState('');
  const [list, setList] = useState<ListState>({ status: 'loading' });
  const [reload, setReload] = useState(0);
  const kind = isContentSource(source) ? source : null;

  useEffect(() => {
    if (!kind) return;
    const controller = new AbortController();
    // جستجو با کمی تأخیر تا با هر حرف درخواست نرود
    const timer = setTimeout(async () => {
      setList({ status: 'loading' });
      try {
        const res = await fetch(`/api/admin/sms/content?${new URLSearchParams({ kind, q: query })}`, { signal: controller.signal });
        const json = await res.json();
        setList(json.success ? { status: 'ready', items: json.data } : { status: 'error', error: json.error || 'فهرست بارگذاری نشد' });
      } catch {
        if (!controller.signal.aborted) setList({ status: 'error', error: 'خطا در ارتباط با سرور' });
      }
    }, query ? SEARCH_DELAY_MS : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [kind, query, reload]);

  const pickSource = (next: SmsLinkSource) => {
    if (next === source) return;
    setQuery('');
    onSource(next);
  };

  // انتخاب قبلی (مثلاً از دکمه «پیامک برای این مقاله») که در صفحه فعلی فهرست نیست
  const selectedHidden =
    kind && selected?.kind === kind && !(list.status === 'ready' && list.items.some((i) => i.path === selected.path));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="نوع محتوا">
        {SOURCES.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => pickSource(key)}
            aria-pressed={source === key}
            className={cn(
              'h-9 px-3.5 rounded-xl text-sm font-bold flex items-center gap-1.5 transition-colors',
              source === key ? 'bg-[var(--foreground)] text-[var(--background)]' : 'bg-[var(--muted)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]',
            )}
          >
            <Icon className="w-4 h-4" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {kind && (
        <>
          <div className="relative">
            <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`جستجو در ${SMS_CONTENT_KINDS[kind].label}‌ها…`}
              aria-label={`جستجوی ${SMS_CONTENT_KINDS[kind].label}`}
              className={cn(inputCls, 'h-10 ps-10 text-sm')}
            />
          </div>

          {selectedHidden && selected && (
            <p className="flex items-center gap-1.5 text-xs rounded-lg bg-[var(--accent)]/10 px-3 py-2 min-w-0">
              <Check className="w-3.5 h-3.5 shrink-0 text-[var(--accent-text)]" aria-hidden />
              <span className="shrink-0">انتخاب‌شده:</span>
              <b className="truncate">{selected.title}</b>
            </p>
          )}

          <div className="max-h-[22rem] overflow-y-auto overscroll-contain -mx-1 px-1" aria-live="polite" aria-busy={list.status === 'loading'}>
            {list.status === 'loading' ? (
              <ul className="grid gap-2 sm:grid-cols-2">
                {Array.from({ length: 4 }, (_, i) => (
                  <li key={i} className="h-[4.5rem] rounded-xl bg-[var(--muted)] animate-pulse" />
                ))}
              </ul>
            ) : list.status === 'error' ? (
              <div className="py-8 text-center text-sm text-[var(--muted-foreground)] space-y-2">
                <p>{list.error}</p>
                <button type="button" onClick={() => setReload((n) => n + 1)} className="inline-flex items-center gap-1 font-bold text-[var(--accent-text)]">
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden /> تلاش دوباره
                </button>
              </div>
            ) : list.items.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">
                {query ? 'چیزی با این عنوان پیدا نشد.' : `هنوز ${SMS_CONTENT_KINDS[kind].label} منتشرشده‌ای نیست.`}
              </p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {list.items.map((item) => {
                  const active = selected?.path === item.path;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => onSelect(item)}
                        aria-pressed={active}
                        className={cn(
                          'w-full flex items-center gap-3 rounded-xl border p-2 text-start transition-[border-color,background-color]',
                          active ? 'border-[var(--accent)] bg-[var(--accent)]/10' : 'border-[var(--border)] hover:border-[var(--accent)]/50',
                        )}
                      >
                        <span className="relative w-14 h-14 shrink-0 overflow-hidden rounded-lg bg-[var(--muted)] grid place-items-center">
                          <Thumb src={item.image} />
                          {active && (
                            <span className="absolute inset-0 grid place-items-center bg-[var(--accent)]/70">
                              <Check className="w-5 h-5 text-[var(--accent-foreground)]" aria-hidden />
                            </span>
                          )}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-bold leading-6 line-clamp-2">{item.title}</span>
                          <span className="block text-[11px] text-[var(--muted-foreground)] truncate">{item.meta}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}

      {source === 'custom' && (
        <div>
          <label htmlFor="sms-custom-link" className="sr-only">آدرس صفحه سایت</label>
          <div className="relative">
            <Link2 className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]" aria-hidden />
            <input
              id="sms-custom-link"
              value={customLink}
              onChange={(e) => onCustomLink(e.target.value)}
              placeholder="/prices یا آدرس کامل یک صفحه سایت"
              aria-invalid={customInvalid}
              aria-describedby="sms-custom-link-hint"
              style={ltrStyle}
              className={cn(inputCls, 'h-11 ps-10 text-sm', customInvalid && 'border-red-500')}
            />
          </div>
          <p id="sms-custom-link-hint" className={cn('mt-1.5 text-xs leading-6', customInvalid ? 'text-red-600 dark:text-red-400' : 'text-[var(--muted-foreground)]')}>
            {customInvalid ? 'فقط صفحه‌های همین سایت؛ مثلاً /prices یا آدرس کامل از ghadirlouleonline.ir' : 'مثلاً تابلوی قیمت، صفحه کارخانه یا کاتالوگ‌ها.'}
          </p>
        </div>
      )}

      {kind && selected?.kind === kind && (
        <p className="text-xs text-[var(--muted-foreground)] leading-6">
          لینک
          <bdi dir="ltr" className="mx-1 font-bold">{safeDecode(selected.path)}</bdi>
          کوتاه و ته پیامک گذاشته می‌شود؛ کلیک‌ها و درخواست‌های بعد از کلیک در گزارش همین ارسال شمرده می‌شود.
        </p>
      )}
    </div>
  );
}
