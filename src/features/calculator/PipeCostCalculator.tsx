'use client';

import { useState } from 'react';
import { MessageSquareText, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { Select } from '@/shared/ui/Select';
import { latinDigits } from '@/shared/lib/utils';
import { gradeLabel, itemLabel } from '@/shared/lib/price-item';
import type { PriceBoard } from '@/shared/lib/price-board-types';
import { useConsult } from '@/features/consult/ConsultProvider';
import { useQuoteCart } from '@/features/quotes/QuoteCartProvider';
import { digits, formatDate, formatNumber } from '@/shared/i18n/format';
import { defineMessages, fill } from '@/shared/i18n/messages';
import { useLocale } from '@/shared/i18n/LocaleProvider';

const messages = defineMessages({
  fa: {
    size: 'سایز لوله',
    grade: 'کلاس',
    meters: 'متراژ (متر)',
    perMeter: 'هر متر {price} تومان',
    inquiry: 'قیمت این ردیف استعلامی است',
    lineTotal: 'هزینه این ردیف',
    remove: 'حذف ردیف {n}',
    addRow: 'افزودن سایز دیگر',
    total: 'جمع هزینه لوله',
    toman: 'تومان',
    excludes: 'بدون ارزش افزوده و هزینه حمل',
    closed: 'فروش الان بسته است؛ محاسبه با آخرین قیمت ثبت‌شده ({date}) است، نه قیمت قطعی امروز.',
    addToQuote: 'افزودن به پیش‌فاکتور',
    consult: 'استعلام قیمت این پروژه',
    consultText: 'محاسبه هزینه: {lines}',
    row: 'ردیف {n}',
  },
  en: {
    size: 'Pipe size',
    grade: 'Class',
    meters: 'Length (m)',
    perMeter: '{price} Toman per metre',
    inquiry: 'Price on request for this row',
    lineTotal: 'Cost of this row',
    remove: 'Remove row {n}',
    addRow: 'Add another size',
    total: 'Total pipe cost',
    toman: 'Toman',
    excludes: 'Excluding VAT and shipping',
    closed: 'Sales are closed now; this uses the last recorded price ({date}), not today’s confirmed price.',
    addToQuote: 'Add to quote',
    consult: 'Request a price for this project',
    consultText: 'Cost calculation: {lines}',
    row: 'Row {n}',
  },
});

/** سقف ردیف‌ها — پروژه واقعی چند سایز دارد، نه ده‌ها */
const MAX_ROWS = 8;

type Row = { key: number; productId: string; itemId: string; meters: string };

/** متراژ ورودی (ارقام فارسی یا لاتین، ممیز «٫» یا «.») → عدد مثبت، یا null */
function parseMeters(value: string): number | null {
  const n = Number(latinDigits(value).replace(/[٫,]/g, '.').trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * ماشین‌حساب هزینه لوله: برای هر ردیف سایز (محصول)، کلاس (ردیف قیمت) و متراژ؛ هزینه = متراژ × قیمت هر متر.
 * قیمت‌ها از تابلوی سرور می‌آیند؛ بیرون از ساعت فروش همان آخرین قیمت ثبت‌شده است و به‌جای پیش‌فاکتور استعلام پیشنهاد می‌شود.
 */
export function PipeCostCalculator({ board }: { board: PriceBoard }) {
  const locale = useLocale();
  const t = messages[locale];
  const { open: openConsult } = useConsult();
  const { add: addToQuote, open: openCart } = useQuoteCart();
  const lines = board.lines.filter((l) => l.items.length > 0);
  const first = lines[0];
  const [rows, setRows] = useState<Row[]>(() => (first ? [{ key: 0, productId: first.productId, itemId: first.items[0].id, meters: '' }] : []));

  if (!first) return null;

  const lineOf = (productId: string) => lines.find((l) => l.productId === productId) ?? first;
  const update = (key: number, patch: Partial<Row>) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const addRow = () =>
    setRows((prev) => [...prev, { key: Math.max(...prev.map((r) => r.key)) + 1, productId: first.productId, itemId: first.items[0].id, meters: '' }]);

  const computed = rows.map((r) => {
    const line = lineOf(r.productId);
    const item = line.items.find((i) => i.id === r.itemId) ?? line.items[0];
    const meters = parseMeters(r.meters);
    return { row: r, line, item, meters, cost: item.price != null && meters != null ? Math.round(item.price * meters) : null };
  });
  const filled = computed.flatMap((c) => (c.meters != null ? [{ ...c, meters: c.meters }] : []));
  const total = filled.reduce((sum, c) => sum + (c.cost ?? 0), 0);
  const canQuote = board.market.open && filled.length > 0 && filled.every((c) => c.item.price != null);
  const latestChange = lines.flatMap((l) => l.items).reduce((a, i) => (i.priceChangedAt > a ? i.priceChangedAt : a), '');

  const sendToQuote = () => {
    for (const c of filled) {
      if (c.item.price == null) continue;
      addToQuote({
        priceItemId: c.item.id,
        productId: c.line.productId,
        productName: c.line.productName,
        title: itemLabel(c.item, locale),
        unitPrice: c.item.price,
        note: c.item.note,
        quantity: c.meters,
      });
    }
    openCart();
  };
  // بدون متراژ فرم مشاوره خالی باز می‌شود، نه با «محاسبه هزینه: » نیمه‌کاره
  const requestPrice = () =>
    openConsult(
      filled.length
        ? fill(t.consultText, {
            lines: filled.map((c) => `${c.line.productName} ${gradeLabel(c.item.grade, locale)} × ${formatNumber(c.meters, locale)}`).join('، '),
          })
        : undefined,
    );

  const field = 'w-full h-11 rounded-xl bg-[var(--muted)] border border-[var(--border)] px-3 text-sm';

  return (
    <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-6">
      {!board.market.open && latestChange && (
        <p className="mb-4 rounded-xl bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs leading-6 px-3 py-2">
          {fill(t.closed, { date: formatDate(latestChange, locale) })}
        </p>
      )}

      <ol className="space-y-3">
        {computed.map(({ row, line, item, cost }, index) => (
          <li key={row.key} className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-3 sm:p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-[var(--muted-foreground)] num">{fill(t.row, { n: digits(index + 1, locale) })}</span>
              {rows.length > 1 && (
                <button
                  type="button"
                  onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
                  aria-label={fill(t.remove, { n: digits(index + 1, locale) })}
                  className="grid place-items-center w-8 h-8 rounded-lg text-[var(--muted-foreground)] hover:text-red-600 hover:bg-red-500/10"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-[1.4fr_1.4fr_1fr] gap-2.5">
              <div>
                <span className="block mb-1 text-xs font-bold" aria-hidden>{t.size}</span>
                <Select
                  value={row.productId}
                  onChange={(productId) => update(row.key, { productId, itemId: lineOf(productId).items[0].id })}
                  options={lines.map((l) => ({ value: l.productId, label: digits(l.productName, locale) }))}
                  aria-label={t.size}
                  className={field}
                />
              </div>
              <div>
                <span className="block mb-1 text-xs font-bold" aria-hidden>{t.grade}</span>
                <Select
                  value={item.id}
                  onChange={(itemId) => update(row.key, { itemId })}
                  options={line.items.map((i) => ({ value: i.id, label: digits([gradeLabel(i.grade, locale), i.spec].filter(Boolean).join(' · ') || i.title, locale) }))}
                  aria-label={t.grade}
                  className={field}
                />
              </div>
              <label className="block">
                <span className="block mb-1 text-xs font-bold">{t.meters}</span>
                <input
                  value={row.meters}
                  onChange={(e) => update(row.key, { meters: e.target.value })}
                  inputMode="decimal"
                  dir="ltr"
                  placeholder="100"
                  className={`${field} num focus:border-[var(--accent)]`}
                />
              </label>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs num">
              <span className="text-[var(--muted-foreground)]">
                {item.price != null ? fill(t.perMeter, { price: formatNumber(item.price, locale) }) : t.inquiry}
              </span>
              {cost != null && (
                <span>
                  {t.lineTotal}: <strong className="text-sm">{formatNumber(cost, locale)}</strong> {t.toman}
                </span>
              )}
            </div>
          </li>
        ))}
      </ol>

      {rows.length < MAX_ROWS && (
        <button type="button" onClick={addRow} className="mt-3 h-10 px-4 rounded-xl border border-dashed border-[var(--border)] text-sm font-bold inline-flex items-center gap-1.5 hover:border-[var(--accent)]">
          <Plus className="w-4 h-4" /> {t.addRow}
        </button>
      )}

      <div className="mt-5 pt-5 border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div aria-live="polite">
          <p className="text-xs text-[var(--muted-foreground)]">{t.total}</p>
          <p className="mt-0.5 text-2xl font-black num">
            {formatNumber(total, locale)} <span className="text-sm font-bold">{t.toman}</span>
          </p>
          <p className="text-[11px] text-[var(--muted-foreground)]">{t.excludes}</p>
        </div>
        {canQuote ? (
          <button type="button" onClick={sendToQuote} className="h-12 px-6 rounded-2xl bg-[var(--accent)] text-[var(--accent-foreground)] font-bold inline-flex items-center justify-center gap-2">
            <ShoppingBag className="w-4 h-4" /> {t.addToQuote}
          </button>
        ) : (
          <button type="button" onClick={requestPrice} className="h-12 px-6 rounded-2xl bg-[var(--foreground)] text-[var(--background)] font-bold inline-flex items-center justify-center gap-2">
            <MessageSquareText className="w-4 h-4" /> {t.consult}
          </button>
        )}
      </div>
    </div>
  );
}
