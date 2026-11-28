'use client';

import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { useLocale, useMessages } from '@/shared/i18n/LocaleProvider';
import { defineMessages } from '@/shared/i18n/messages';
import { localizePath } from '@/shared/i18n/config';
import { pageKey, savedCatalogPaths } from './offline-catalogs';

const messages = defineMessages({
  fa: { offline: 'آفلاین' },
  en: { offline: 'Offline' },
});

/** نشان «آفلاین» روی کارت کاتالوگی که بازدیدکننده در مرورگر خودش ذخیره کرده */
export function OfflineBadge({ path }: { path: string }) {
  const locale = useLocale();
  const t = useMessages(messages);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    savedCatalogPaths()
      .then((paths) => !cancelled && setSaved(paths.includes(pageKey(localizePath(path, locale)))))
      .catch((error: unknown) => console.error('Offline catalog index error', error));
    return () => {
      cancelled = true;
    };
  }, [path, locale]);

  if (!saved) return null;
  return (
    <span className="absolute top-3 start-3 z-10 h-7 px-2.5 rounded-full inline-flex items-center gap-1.5 bg-emerald-600 text-white text-xs font-bold shadow">
      <WifiOff className="w-3.5 h-3.5" />
      {t.offline}
    </span>
  );
}
