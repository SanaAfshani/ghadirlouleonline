'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import { useMessages } from '@/shared/i18n/LocaleProvider';
import { defineMessages } from '@/shared/i18n/messages';

const messages = defineMessages({
  fa: {
    title: 'اشتراک‌گذاری کاتالوگ',
    hint: 'QR را روی پیش‌فاکتور یا کارت ویزیت چاپ کنید؛ با اسکن آن همین کاتالوگ باز می‌شود.',
    qrAlt: 'QR کد صفحه کاتالوگ',
    copy: 'کپی لینک',
    copied: 'کپی شد',
    downloadQr: 'دانلود QR',
    share: 'ارسال…',
    close: 'بستن',
  },
  en: {
    title: 'Share the catalogue',
    hint: 'Print the QR code on a quote or business card; scanning it opens this catalogue.',
    qrAlt: 'QR code for the catalogue page',
    copy: 'Copy link',
    copied: 'Copied',
    downloadQr: 'Download QR',
    share: 'Send…',
    close: 'Close',
  },
});

type Props = { url: string; title: string; open: boolean; onClose: () => void };

/** لینک ثابت و QR صفحه کاتالوگ — مثل «لینک قابل ارسال» کاتالوگ‌سازها، با دامنه خود سایت */
export function CatalogShareDialog({ url, title, open, onClose }: Props) {
  const t = useMessages(messages);
  const ref = useRef<HTMLDialogElement>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  // dialog بومی: فوکوس داخل پنجره و بستن با Escape را خود مرورگر انجام می‌دهد
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open || qr) return;
    let cancelled = false;
    import('qrcode')
      .then(({ toDataURL }) => toDataURL(url, { width: 480, margin: 1, errorCorrectionLevel: 'M' }))
      .then((data) => !cancelled && setQr(data))
      .catch((error: unknown) => console.error('Catalog QR error', error));
    return () => {
      cancelled = true;
    };
  }, [open, qr, url]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('Catalog link copy error', error);
    }
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-labelledby="catalog-share-title"
      className="m-auto w-[min(92vw,380px)] rounded-3xl border border-[var(--border)] bg-[var(--card)] p-0 text-[var(--foreground)] backdrop:bg-black/60"
    >
      {/* محتوا فقط وقتی باز است: navigator در سرور نیست و دکمه «ارسال» نباید hydration را به هم بزند */}
      {open && (
        <div className="p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 id="catalog-share-title" className="font-black">{t.title}</h2>
            <button type="button" onClick={onClose} aria-label={t.close} className="w-10 h-10 rounded-2xl grid place-items-center hover:bg-[var(--muted)]">
              <X className="w-5 h-5" />
            </button>
          </div>
          <p className="mt-1 text-xs leading-6 text-[var(--muted-foreground)]">{t.hint}</p>

          <div className="mt-4 mx-auto w-52 h-52 rounded-2xl bg-white p-2 grid place-items-center">
            {qr && <Image src={qr} alt={t.qrAlt} width={192} height={192} unoptimized />}
          </div>

          <p role="status" className="sr-only">{copied ? t.copied : ''}</p>
          <p dir="ltr" className="mt-4 truncate rounded-xl bg-[var(--muted)] px-3 py-2 text-xs text-[var(--muted-foreground)]">{url}</p>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={copy} className="h-11 rounded-2xl bg-[var(--accent)] text-[var(--accent-foreground)] text-sm font-black flex items-center justify-center gap-2">
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? t.copied : t.copy}
            </button>
            {qr && (
              <a href={qr} download="catalog-qr.png" className="h-11 rounded-2xl border border-[var(--border)] text-sm font-bold flex items-center justify-center gap-2 hover:border-[var(--accent)]">
                <Download className="w-4 h-4" />
                {t.downloadQr}
              </a>
            )}
            {canShare && (
              <button
                type="button"
                // لغو پنجره اشتراک توسط کاربر هم reject می‌شود و خطا نیست
                onClick={() => navigator.share({ title, url }).catch(() => undefined)}
                className="col-span-2 h-11 rounded-2xl border border-[var(--border)] text-sm font-bold flex items-center justify-center gap-2 hover:border-[var(--accent)]"
              >
                <Share2 className="w-4 h-4" />
                {t.share}
              </button>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
