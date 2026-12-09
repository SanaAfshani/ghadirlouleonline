'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, Loader2, MapPin } from 'lucide-react';
import { cn, faDigits } from '@/shared/lib/utils';
import { BULK_RANGES, MAX_BULK_COUNT, type BulkRangeKey } from '@/shared/lib/sms-config';
import type { BulkBranch } from '@/shared/lib/sms-bulk';
import { inputCls, ltrStyle } from './types';

/** انتخاب ادمین برای ارسال تصادفی؛ available = تعداد شماره‌های قابل ارسال (از ملی پیامک) */
export type BulkChoice = { path: BulkBranch[]; range: BulkRangeKey; count: string; available: number | null };

export const EMPTY_BULK: BulkChoice = { path: [], range: 'all', count: '', available: null };

export const bulkTargetLabel = (path: readonly BulkBranch[]) => path.map((b) => b.name).join(' › ');

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const json = await res.json().catch(() => null);
  // پاسخ غیر JSON (صفحه خطای سرور یا پراکسی) — کد HTTP برای پیگیری نشان داده می‌شود
  if (!json) throw new Error(`پاسخ نامعتبر از سرور سایت (HTTP ${res.status})`);
  if (!json.success) throw new Error(json.error || 'پاسخ ملی پیامک دریافت نشد');
  return json.data as T;
}

/**
 * گیرنده‌های تصادفی از بانک شماره ملی پیامک: منطقه (شاخه و زیرشاخه)، اپراتور و تعداد.
 * ملی پیامک خودش شماره‌ها را برمی‌دارد؛ سایت هیچ شماره‌ای نمی‌بیند.
 */
export function SmsBulkTarget({ value, onChange }: { value: BulkChoice; onChange: (update: (prev: BulkChoice) => BulkChoice) => void }) {
  // نتیجه هر پرسش با کلید خودش نگه داشته می‌شود؛ نتیجه منطقه قبلی برای منطقه تازه نشان داده نمی‌شود
  const [loaded, setLoaded] = useState<{ owner: number; list: BulkBranch[] } | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const selected = value.path.at(-1) ?? null;
  const owner = selected?.id ?? 0;
  const branches = loaded?.owner === owner ? loaded.list : null;
  const countKey = `${owner}:${value.range}`;
  const error = failure && (failure.key === `owner:${owner}` || failure.key === countKey) ? failure.message : '';

  useEffect(() => {
    let active = true;
    getJson<BulkBranch[]>(`/api/admin/sms/bulk?owner=${owner}`)
      .then((list) => active && setLoaded({ owner, list }))
      .catch((e: Error) => active && setFailure({ key: `owner:${owner}`, message: e.message }));
    return () => {
      active = false;
    };
  }, [owner]);

  // تعداد شماره‌های قابل ارسال همین منطقه و اپراتور (available با هر تغییر منطقه/اپراتور در همان رویداد خالی می‌شود)
  useEffect(() => {
    if (!owner) return;
    let active = true;
    getJson<{ count: number }>(`/api/admin/sms/bulk?branch=${owner}&range=${value.range}`)
      .then(({ count }) => active && onChange((prev) => ({ ...prev, available: count })))
      .catch((e: Error) => active && setFailure({ key: `${owner}:${value.range}`, message: e.message }));
    return () => {
      active = false;
    };
  }, [owner, value.range, onChange]);

  // همان منطقه/اپراتور دوباره زده شود پرسش تکرار نمی‌شود، پس شمارش قبلی می‌ماند
  const goTo = (path: BulkBranch[]) =>
    onChange((prev) => (prev.path.at(-1)?.id === path.at(-1)?.id ? { ...prev, path } : { ...prev, path, available: null }));
  const max = Math.min(value.available ?? MAX_BULK_COUNT, MAX_BULK_COUNT);

  return (
    <div className="space-y-3">
      <div>
        <p className="text-xs font-bold mb-1.5">منطقه</p>
        <nav aria-label="مسیر منطقه" className="flex flex-wrap items-center gap-1 text-xs mb-2">
          <button type="button" onClick={() => goTo([])} className={cn('rounded-lg px-2 py-1', value.path.length ? 'hover:bg-[var(--muted)]' : 'font-bold')}>
            همه مناطق
          </button>
          {value.path.map((b, i) => (
            <span key={b.id} className="flex items-center gap-1">
              <ChevronLeft className="w-3.5 h-3.5 text-[var(--muted-foreground)] ltr:rotate-180" aria-hidden />
              <button
                type="button"
                onClick={() => goTo(value.path.slice(0, i + 1))}
                aria-current={i === value.path.length - 1 ? 'location' : undefined}
                className={cn('rounded-lg px-2 py-1', i === value.path.length - 1 ? 'font-bold bg-[var(--accent)]/10 text-[var(--accent-text)]' : 'hover:bg-[var(--muted)]')}
              >
                {b.name}
              </button>
            </span>
          ))}
        </nav>
        {error ? (
          <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
        ) : !branches ? (
          <p className="flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            در حال گرفتن فهرست از ملی پیامک…
          </p>
        ) : branches.length === 0 ? (
          <p className="text-xs text-[var(--muted-foreground)]">{selected ? 'زیرمنطقه‌ای ندارد؛ همین منطقه انتخاب شده است.' : 'ملی پیامک منطقه‌ای برنگرداند.'}</p>
        ) : (
          <ul className="grid gap-1.5 sm:grid-cols-2 max-h-56 overflow-y-auto">
            {branches.map((b) => (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={() => goTo([...value.path, b])}
                  className="w-full flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm text-start hover:border-[var(--accent)]/50"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-[var(--muted-foreground)]" aria-hidden />
                    <span className="truncate">{b.name}</span>
                  </span>
                  {/* شاخه مادر گاهی تعداد ۰ دارد ولی زیرشاخه‌هایش پرند — ۰ نشان داده نمی‌شود */}
                  {b.count > 0 && <span className="text-xs text-[var(--muted-foreground)] num shrink-0">{faDigits(b.count.toLocaleString('en-US'))}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="اپراتور">
        {(Object.keys(BULK_RANGES) as BulkRangeKey[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => onChange((prev) => (prev.range === key ? prev : { ...prev, range: key, available: null }))}
            aria-pressed={value.range === key}
            className={cn(
              'h-9 px-3 rounded-xl text-xs font-bold',
              value.range === key ? 'bg-[var(--foreground)] text-[var(--background)]' : 'bg-[var(--muted)] text-[var(--muted-foreground)]',
            )}
          >
            {BULK_RANGES[key].label}
          </button>
        ))}
      </div>

      <div>
        <label htmlFor="sms-bulk-count" className="block text-xs font-bold mb-1">تعداد گیرنده</label>
        <input
          id="sms-bulk-count"
          type="number"
          inputMode="numeric"
          min={1}
          max={max}
          value={value.count}
          onChange={(e) => onChange((prev) => ({ ...prev, count: e.target.value }))}
          disabled={!selected}
          placeholder={selected ? 'مثلاً ۱۰۰۰' : 'اول منطقه را انتخاب کنید'}
          style={ltrStyle}
          className={`${inputCls} h-11 text-sm`}
        />
        {selected && (
          <p className="mt-1 text-xs text-[var(--muted-foreground)] num" aria-live="polite">
            {value.available === null ? 'در حال شمارش شماره‌ها…' : `${faDigits(value.available.toLocaleString('en-US'))} شماره قابل ارسال در ${bulkTargetLabel(value.path)} (${BULK_RANGES[value.range].label})`}
          </p>
        )}
      </div>
    </div>
  );
}
