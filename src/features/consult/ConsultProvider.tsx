'use client';

import { createContext, useContext, useState } from 'react';
import dynamic from 'next/dynamic';
import { useIdlePreload } from '@/shared/hooks/useIdlePreload';

const loadSheet = () => import('./ConsultSheet');
// فرم فقط با کلیک باز می‌شود؛ کدش در بار اول صفحه نیست (useIdlePreload بعد از بارگذاری می‌گیردش)
const ConsultSheet = dynamic(() => loadSheet().then((m) => m.ConsultSheet), { ssr: false });

type ConsultContext = { open: (product?: string) => void };

const Ctx = createContext<ConsultContext>({ open: () => {} });

export const useConsult = () => useContext(Ctx);

/**
 * فرم «درخواست مشاوره و خرید» سراسری — از هدر، نوار پایین موبایل، هیرو و صفحه محصول باز می‌شود.
 * در موبایل به صورت bottom sheet و در دسکتاپ به صورت پنجره وسط صفحه.
 * درخواست در همان جدول پیام‌های تماس (ContactMessage) ثبت می‌شود و در پنل «پیام‌ها» دیده می‌شود.
 */
export function ConsultProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const [product, setProduct] = useState('');
  // هر بار باز شدن فرم را از نو mount می‌کند تا state قبلی (پیام موفقیت، خطا) پاک شود
  const [session, setSession] = useState(0);
  useIdlePreload(loadSheet);

  const open = (p?: string) => {
    setProduct(p ?? '');
    setSession((n) => n + 1);
    setOpen(true);
  };

  return (
    <Ctx.Provider value={{ open }}>
      {children}
      {session > 0 && <ConsultSheet key={session} open={isOpen} product={product} onClose={() => setOpen(false)} />}
    </Ctx.Provider>
  );
}
