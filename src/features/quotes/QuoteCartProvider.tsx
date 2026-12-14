'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { ShoppingBag } from 'lucide-react';
import toast from 'react-hot-toast';
import { formatNumber } from '@/shared/i18n/format';
import { defineMessages } from '@/shared/i18n/messages';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { useIdlePreload } from '@/shared/hooks/useIdlePreload';

const loadPanel = () => import('./QuoteCartPanel');
// پنل فقط با «سفارش» یا دکمه پیش‌فاکتور باز می‌شود؛ کدش در بار اول صفحه نیست (useIdlePreload بعد از بارگذاری می‌گیردش)
const QuoteCartPanel = dynamic(() => loadPanel().then((m) => m.QuoteCartPanel), { ssr: false });

const messages = defineMessages({
  fa: {
    added: 'به پیش‌فاکتور اضافه شد',
    quote: 'پیش‌فاکتور',
  },
  en: {
    added: 'Added to your quote',
    quote: 'Quote',
  },
});

export type CartLine = {
  priceItemId: string;
  productId: string;
  productName: string;
  title: string;
  unitPrice: number;
  quantity: number;
  note: string;
};

type QuoteCartContext = {
  lines: CartLine[];
  count: number;
  /** افزودن به سبد؛ اگر ردیف بود، یک متر اضافه می‌شود و پنل باز می‌شود */
  add: (line: Omit<CartLine, 'quantity'> & { quantity?: number }) => void;
  open: () => void;
};

const Ctx = createContext<QuoteCartContext>({ lines: [], count: 0, add: () => {}, open: () => {} });
export const useQuoteCart = () => useContext(Ctx);

export const STORAGE_KEY = 'quote-cart-v1';

function loadCart(): CartLine[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CartLine[];
    return Array.isArray(parsed) ? parsed.filter((l) => l.priceItemId && l.unitPrice > 0) : [];
  } catch {
    return [];
  }
}

export function QuoteCartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [panelOpen, setPanelOpen] = useState(false);
  // پنل تا اولین باز شدن اصلاً ساخته نمی‌شود؛ بعد از آن می‌ماند تا انیمیشن بسته شدن اجرا شود
  const [panelUsed, setPanelUsed] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const locale = useLocale();
  const t = messages[locale];
  useIdlePreload(loadPanel);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setLines(loadCart());
      setHydrated(true);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  }, [lines, hydrated]);

  const openPanel = useCallback(() => {
    setPanelUsed(true);
    setPanelOpen(true);
  }, []);

  const add = useCallback((line: Omit<CartLine, 'quantity'> & { quantity?: number }) => {
    setLines((prev) => {
      const i = prev.findIndex((l) => l.priceItemId === line.priceItemId);
      if (i >= 0) {
        const next = [...prev];
        next[i] = { ...next[i], quantity: next[i].quantity + (line.quantity ?? 1) };
        return next;
      }
      return [...prev, { ...line, quantity: line.quantity ?? 1 }];
    });
    openPanel();
    toast.success(t.added);
  }, [t, openPanel]);

  const value = useMemo(
    () => ({ lines, count: lines.reduce((s, l) => s + l.quantity, 0), add, open: openPanel }),
    [lines, add, openPanel],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {hydrated && lines.length > 0 && !panelOpen && (
        <button
          onClick={openPanel}
          className="fixed z-40 bottom-24 end-4 sm:bottom-8 sm:end-8 h-14 pe-4 ps-5 rounded-2xl bg-[var(--accent)] text-[var(--accent-foreground)] shadow-lg flex items-center gap-2.5 font-bold text-sm print:hidden"
        >
          <ShoppingBag className="w-5 h-5 shrink-0" />
          <span>{t.quote}</span>
          <span className="grid place-items-center min-w-6 h-6 px-1.5 rounded-lg bg-black/15 text-xs num leading-none">
            {formatNumber(Math.round(value.count), locale)}
          </span>
        </button>
      )}
      {panelUsed && <QuoteCartPanel open={panelOpen} lines={lines} setLines={setLines} onClose={() => setPanelOpen(false)} />}
    </Ctx.Provider>
  );
}
