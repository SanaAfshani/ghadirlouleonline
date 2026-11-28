'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, CloudDownload, Loader2, Trash2 } from 'lucide-react';
import { useMessages } from '@/shared/i18n/LocaleProvider';
import { defineMessages } from '@/shared/i18n/messages';
import { isOfflineSupported, pageKey, removeCatalogOffline, saveCatalogOffline, savedCatalogPaths } from './offline-catalogs';

const messages = defineMessages({
  fa: {
    save: 'ذخیره برای آفلاین',
    saving: 'در حال ذخیره…',
    saved: 'آفلاین ذخیره شد',
    savedHint: 'بدون اینترنت هم با همین آدرس باز می‌شود',
    remove: 'حذف نسخه آفلاین',
    failed: 'ذخیره نشد؛ اتصال را بررسی و دوباره امتحان کنید',
  },
  en: {
    save: 'Save for offline',
    saving: 'Saving…',
    saved: 'Saved for offline',
    savedHint: 'Opens at this same address without internet',
    remove: 'Remove offline copy',
    failed: 'Could not save; check your connection and try again',
  },
});

type Status = 'unsupported' | 'idle' | 'saving' | 'saved' | 'failed';

type Props = {
  title: string;
  /** فایل‌های خود کاتالوگ (PDF یا عکس صفحه‌ها) — بدون آن‌ها نسخه آفلاین بی‌فایده است */
  files: string[];
  /** کتاب و کتابخانه‌هایش بار شده‌اند؛ قبل از آن JS لازم برای اجرای آفلاین هنوز دانلود نشده */
  ready: boolean;
};

/** «ذخیره برای آفلاین» — فقط با همین دکمه service worker در مرورگر بازدیدکننده نصب می‌شود */
export function OfflineSaveButton({ title, files, ready }: Props) {
  const t = useMessages(messages);
  const [status, setStatus] = useState<Status>('unsupported');

  useEffect(() => {
    if (!isOfflineSupported()) return;
    let cancelled = false;
    savedCatalogPaths()
      .then((paths) => !cancelled && setStatus(paths.includes(pageKey(location.pathname)) ? 'saved' : 'idle'))
      .catch((error: unknown) => {
        console.error('Offline catalog index error', error);
        if (!cancelled) setStatus('idle');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (status === 'unsupported') return null;

  const save = async () => {
    setStatus('saving');
    try {
      await saveCatalogOffline(title, files);
      setStatus('saved');
    } catch (error) {
      console.error('Offline catalog save error', error);
      setStatus('failed');
    }
  };

  const remove = async () => {
    try {
      await removeCatalogOffline();
      setStatus('idle');
    } catch (error) {
      console.error('Offline catalog remove error', error);
    }
  };

  const chip = 'h-9 px-3.5 rounded-full inline-flex items-center gap-2 text-xs font-bold transition-colors';

  if (status === 'saved') {
    return (
      <div className="flex flex-wrap items-center justify-center gap-2" role="status">
        <span className={`${chip} bg-emerald-500/12 text-emerald-700 dark:text-emerald-400`}>
          <CheckCircle2 className="w-4 h-4" />
          {t.saved}
        </span>
        <span className="text-xs text-[var(--muted-foreground)]">{t.savedHint}</span>
        <button type="button" onClick={remove} className={`${chip} text-[var(--muted-foreground)] hover:bg-[var(--card)]`}>
          <Trash2 className="w-3.5 h-3.5" />
          {t.remove}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <button
        type="button"
        onClick={save}
        disabled={!ready || status === 'saving'}
        className={`${chip} bg-[var(--card)] ring-1 ring-[var(--border)] hover:ring-[var(--accent)] disabled:opacity-50`}
      >
        {status === 'saving' ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudDownload className="w-4 h-4" />}
        {status === 'saving' ? t.saving : t.save}
      </button>
      {status === 'failed' && (
        <span role="alert" className="text-xs text-red-600 dark:text-red-400">
          {t.failed}
        </span>
      )}
    </div>
  );
}
