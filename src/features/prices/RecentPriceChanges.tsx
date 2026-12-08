'use client';

import { useCallback, useState } from 'react';
import { ChartLine } from 'lucide-react';
import { itemLabel } from '@/shared/lib/price-item';
import type { PriceBoard } from '@/shared/lib/price-board-types';
import { digits, formatDate, formatNumber } from '@/shared/i18n/format';
import { defineMessages, fill } from '@/shared/i18n/messages';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { findItems } from './live-store';
import { Change } from './LivePriceTable';
import { PriceChartDialog, type ChartTarget } from './PriceChartDialog';

const messages = defineMessages({
  fa: { title: 'آخرین تغییرات قیمت', toman: 'تومان', chartAria: 'نمودار قیمت {item}' },
  en: { title: 'Latest price changes', toman: 'Toman', chartAria: 'Price chart for {item}' },
});

const LIMIT = 6;

/**
 * آخرین ردیف‌هایی که قیمتشان عوض شده (قیمت قبلی ← فعلی)؛ کلیک نمودار نوسان همان ردیف را باز می‌کند.
 * بیرون از ساعت فروش سرور previousPrice را null می‌فرستد، پس این بخش خودبه‌خود پنهان می‌شود.
 */
export function RecentPriceChanges({ board }: { board: PriceBoard }) {
  const locale = useLocale();
  const t = messages[locale];
  const [chart, setChart] = useState<ChartTarget | null>(null);
  const closeChart = useCallback(() => setChart(null), []);

  if (!board.market.open) return null;
  const changes = findItems(board)
    .flatMap((i) => (i.price != null && i.previousPrice != null && i.price !== i.previousPrice ? [{ ...i, price: i.price }] : []))
    .sort((a, b) => b.priceChangedAt.localeCompare(a.priceChangedAt))
    .slice(0, LIMIT);
  if (!changes.length) return null;

  return (
    <section aria-labelledby="recent-changes-title" className="mb-6">
      <h2 id="recent-changes-title" className="mb-3 font-black">{t.title}</h2>
      <ul className="snap-row -mx-4 px-4 sm:mx-0 sm:px-0 md:grid md:grid-cols-3 md:gap-3 md:overflow-visible">
        {changes.map((r) => {
          const label = itemLabel(r, locale);
          return (
            <li key={r.id} className="w-[78%] sm:w-[45%] md:w-auto">
              <button
                onClick={() => setChart({ id: r.id, title: label, productName: r.productName, price: r.price })}
                aria-label={fill(t.chartAria, { item: label })}
                className="w-full h-full text-start rounded-2xl border border-[var(--border)] bg-[var(--background)] p-3.5 hover:border-[var(--accent)] transition-colors"
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block text-[11px] text-[var(--muted-foreground)] truncate">{r.productName}</span>
                    <span className="block font-bold text-[14px] leading-6 line-clamp-2">{digits(label, locale)}</span>
                  </span>
                  <ChartLine className="w-4.5 h-4.5 shrink-0 text-[var(--accent-text)]" aria-hidden />
                </span>
                <span className="mt-2 flex flex-wrap items-center gap-1.5 num">
                  <span className="font-black">{formatNumber(r.price, locale)}</span>
                  <span className="text-[11px] text-[var(--muted-foreground)]">{t.toman}</span>
                  <Change price={r.price} previous={r.previousPrice} />
                </span>
                <span className="mt-1 block text-[11px] text-[var(--muted-foreground)]">{formatDate(r.priceChangedAt, locale)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <PriceChartDialog target={chart} onClose={closeChart} />
    </section>
  );
}
