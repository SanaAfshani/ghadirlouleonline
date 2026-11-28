'use client';

import { BookOpen, Download, FileText, Images } from 'lucide-react';
import type { CatalogFile } from '@/shared/types';
import { catalogPagePath, isImageCatalog } from '@/shared/lib/catalog-files';
import { Link } from '@/shared/i18n/Link';
import { useLocale, useMessages } from '@/shared/i18n/LocaleProvider';
import { defineMessages, fill } from '@/shared/i18n/messages';
import { digits } from '@/shared/i18n/format';

const messages = defineMessages({
  fa: {
    imagePages: '{n} صفحه تصویری · ورق‌زدنی',
    pdfFile: 'فایل PDF · ورق‌زدنی و قابل دانلود',
    view: 'مشاهده سه‌بعدی',
    download: 'دانلود',
  },
  en: {
    imagePages: '{n} image pages · flip-through',
    pdfFile: 'PDF file · flip-through and downloadable',
    view: 'View in 3D',
    download: 'Download',
  },
});

type Props = {
  catalogs: CatalogFile[];
  product: { slug: string; categorySlug: string };
};

/**
 * کاتالوگ‌های محصول — هم PDF و هم کاتالوگ تصویری (چند عکس = چند صفحه).
 * هر کاتالوگ صفحه ورق‌زدنی خودش را دارد (`/catalogs/...` یا `.../catalog/<n>`)؛ این‌جا فقط کارت و لینک است.
 */
export function ProductCatalogs({ catalogs, product }: Props) {
  const locale = useLocale();
  const t = useMessages(messages);

  return (
    <div className="space-y-3">
      {catalogs.map((file, index) => {
        const images = isImageCatalog(file);
        return (
          <div key={index} className="flex flex-wrap items-center gap-3 p-4 rounded-2xl border border-[var(--border)] bg-[var(--card)]">
            <span className="w-11 h-11 rounded-2xl bg-[var(--accent)]/12 grid place-items-center shrink-0">
              {images ? <Images className="w-5 h-5 text-[var(--accent-text)]" /> : <FileText className="w-5 h-5 text-[var(--accent-text)]" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-sm leading-6 truncate">{digits(file.title, locale)}</p>
              <p className="text-xs text-[var(--muted-foreground)] num">
                {images ? fill(t.imagePages, { n: digits(file.pages.length, locale) }) : t.pdfFile}
              </p>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Link
                href={catalogPagePath(file, index, product)}
                className="flex-1 sm:flex-none h-11 px-4 rounded-2xl border border-[var(--border)] text-sm font-bold flex items-center justify-center gap-2 hover:border-[var(--accent)] transition-colors"
              >
                <BookOpen className="w-4 h-4" />
                {t.view}
              </Link>
              {!images && (
                <a
                  href={file.url}
                  download
                  className="flex-1 sm:flex-none h-11 px-4 rounded-2xl bg-[var(--accent)] text-[var(--accent-foreground)] text-sm font-black flex items-center justify-center gap-2 hover:-translate-y-0.5 transition-transform"
                >
                  <Download className="w-4 h-4" />
                  {t.download}
                </a>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
