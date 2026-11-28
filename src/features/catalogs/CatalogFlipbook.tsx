'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Download, ExternalLink, LayoutGrid, Loader2, Maximize2, Minimize2, Share2 } from 'lucide-react';
import type { PageFlip } from 'page-flip/dist/js/page-flip.module.js';
import type { CatalogSource } from '@/shared/lib/catalog-pages';
import { cn } from '@/shared/lib/utils';
import { useLocale, useMessages } from '@/shared/i18n/LocaleProvider';
import { defineMessages, fill } from '@/shared/i18n/messages';
import { digits } from '@/shared/i18n/format';
import { openPdfPages, type PdfPages } from './pdf-pages';
import { CatalogShareDialog } from './CatalogShareDialog';
import { OfflineSaveButton } from './OfflineSaveButton';

const messages = defineMessages({
  fa: {
    region: 'کاتالوگ ورق‌زدنی {title}',
    loading: 'در حال آماده‌سازی صفحه‌های کاتالوگ…',
    error: 'نمایش ورق‌زدنی این کاتالوگ ممکن نشد. فایل را مستقیم باز یا دانلود کنید.',
    openFile: 'باز کردن فایل',
    pageAlt: '{title}، صفحه {n}',
    pageOf: 'صفحه {n} از {total}',
    pageShort: '{n} / {total}',
    preparing: '{n} از {total} صفحه آماده شد',
    pageInput: 'رفتن به صفحه',
    go: 'برو',
    prev: 'صفحه قبل',
    next: 'صفحه بعد',
    thumbs: 'فهرست صفحه‌ها',
    thumbAlt: 'صفحه {n}',
    fullscreen: 'تمام‌صفحه',
    exitFullscreen: 'خروج از تمام‌صفحه',
    download: 'دانلود PDF',
    share: 'لینک و QR',
    hint: 'برای ورق زدن، گوشه صفحه را بکشید یا روی آن بزنید؛ کلیدهای فلش چپ و راست هم کار می‌کنند.',
    badPage: 'شماره صفحه باید بین ۱ و {total} باشد.',
  },
  en: {
    region: 'Flip-through catalogue: {title}',
    loading: 'Preparing the catalogue pages…',
    error: 'This catalogue could not be shown as a flipbook. Open or download the file directly.',
    openFile: 'Open file',
    pageAlt: '{title}, page {n}',
    pageOf: 'Page {n} of {total}',
    pageShort: '{n} / {total}',
    preparing: '{n} of {total} pages ready',
    pageInput: 'Go to page',
    go: 'Go',
    prev: 'Previous page',
    next: 'Next page',
    thumbs: 'Page list',
    thumbAlt: 'Page {n}',
    fullscreen: 'Full screen',
    exitFullscreen: 'Exit full screen',
    download: 'Download PDF',
    share: 'Link and QR',
    hint: 'Drag or tap a page corner to turn the page, or use the left and right arrow keys.',
    badPage: 'The page number must be between 1 and {total}.',
  },
});

/** عرض پایه صفحه — فقط نسبت ابعاد مهم است؛ اندازه واقعی را حالت stretch از عرض ظرف می‌گیرد */
const BASE_WIDTH = 500;
/** زیر دو برابر این عرض (موبایل) کتاب تک‌صفحه‌ای می‌شود */
const MIN_PAGE_WIDTH = 280;
const FLIP_MS = 800;

type Props = {
  source: CatalogSource;
  title: string;
  /** فایل PDF برای دانلود؛ کاتالوگ تصویری دانلود ندارد */
  downloadUrl: string | null;
  /** آدرس مطلق همین صفحه برای لینک و QR */
  shareUrl: string;
};

/** شماره صفحه از هش آدرس (#page=5) — لینک صفحه مشخص قابل ارسال است */
function pageFromHash(count: number) {
  const n = Number(window.location.hash.match(/^#page=(\d+)$/)?.[1]);
  return Number.isInteger(n) && n >= 1 && n <= count ? n - 1 : 0;
}

/**
 * ظاهر هر صفحه. side: لبه‌ای از صفحه که به عطف کتاب چسبیده (در دوصفحه‌ای صفحه چپ عطفش راست است) —
 * سایه ملایم همان لبه، تا خط وسط کتاب مثل کاغذ واقعی گود به نظر برسد. جلد سایه عطف ندارد.
 */
function pageStyle(div: HTMLElement, img: HTMLImageElement, side: 'left' | 'right' | null) {
  div.style.background = '#fff';
  div.style.boxShadow = '0 18px 40px -18px rgba(15,23,42,.45)';
  img.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;user-select:none;pointer-events:none';
  img.draggable = false;
  if (!side) return;
  const spine = document.createElement('span');
  spine.setAttribute('aria-hidden', 'true');
  spine.style.cssText = `position:absolute;inset:0;pointer-events:none;background:linear-gradient(to ${side === 'left' ? 'right' : 'left'}, rgba(15,23,42,.16), rgba(15,23,42,.04) 6%, transparent 14%)`;
  div.append(spine);
}

/**
 * کاتالوگ به شکل کتاب سه‌بعدی ورق‌زدنی (page-flip).
 *
 * page-flip فقط کتاب چپ‌به‌راست می‌شناسد؛ در فارسی ترتیب صفحه‌ها برعکس داده می‌شود و کتاب از
 * آخرین «صفحه فیزیکی» (= جلد) شروع می‌شود، پس ورق مثل کتاب فارسی از چپ به راست برمی‌گردد.
 * عنصرهای صفحه را خود page-flip جابه‌جا می‌کند، پس دستی ساخته می‌شوند و React به آن‌ها دست نمی‌زند.
 */
export function CatalogFlipbook({ source, title, downloadUrl, shareUrl }: Props) {
  const locale = useLocale();
  const t = useMessages(messages);
  const rtl = locale === 'fa';

  const frameRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<PageFlip | null>(null);
  const imgRefs = useRef<HTMLImageElement[]>([]);
  const urlsRef = useRef<(string | null)[]>([]);
  const currentRef = useRef(0);

  const [doc, setDoc] = useState<{ count: number; aspect: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [urls, setUrls] = useState<(string | null)[]>([]);
  const [current, setCurrent] = useState(0);
  // جلد بسته در دوصفحه‌ای فقط نیمی از کتاب است؛ کتاب نیم‌صفحه جابه‌جا می‌شود تا جلد وسط بنشیند (-۱ چپ، ۱ راست)
  const [shift, setShift] = useState(0);
  const [showThumbs, setShowThumbs] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  // کتاب و کتابخانه‌هایش بار شده‌اند — شرط ذخیره آفلاین (JS لازم باید دانلود شده باشد)
  const [bookReady, setBookReady] = useState(false);
  const [jump, setJump] = useState('');
  const [badJump, setBadJump] = useState(false);

  // ۱) صفحه‌ها: کاتالوگ تصویری آماده است؛ PDF صفحه‌به‌صفحه و از نزدیک‌ترین صفحه به صفحه فعلی رندر می‌شود
  useEffect(() => {
    let cancelled = false;
    let pdf: PdfPages | null = null;
    const created: string[] = [];

    const publish = (list: (string | null)[]) => {
      urlsRef.current = list;
      setUrls(list);
    };

    if (source.kind === 'images') {
      const probe = new window.Image();
      probe.onload = () => {
        if (cancelled) return;
        publish(source.pages);
        setDoc({ count: source.pages.length, aspect: probe.naturalWidth / probe.naturalHeight || 0.707 });
      };
      probe.onerror = () => !cancelled && setFailed(true);
      probe.src = source.pages[0];
    } else {
      (async () => {
        const opened = await openPdfPages(source.url);
        // اگر cleanup پیش از باز شدن فایل اجرا شده، pdf آن موقع null بود و سند را همین‌جا می‌بندیم
        if (cancelled) {
          opened.destroy();
          return;
        }
        pdf = opened;
        const list: (string | null)[] = Array(opened.count).fill(null);
        publish(list);
        setDoc({ count: opened.count, aspect: opened.aspect });
        const pending = new Set(list.keys());
        while (pending.size && !cancelled) {
          const target = currentRef.current;
          const next = [...pending].reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
          pending.delete(next);
          const url = await opened.render(next);
          if (cancelled) {
            URL.revokeObjectURL(url);
            return;
          }
          created.push(url);
          const updated = [...urlsRef.current];
          updated[next] = url;
          publish(updated);
        }
      })().catch((error: unknown) => {
        console.error('Catalog PDF render error', error);
        if (!cancelled) setFailed(true);
      });
    }

    return () => {
      cancelled = true;
      pdf?.destroy();
      created.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [source]);

  // ۲) کتاب: وقتی تعداد و نسبت صفحه معلوم شد
  useEffect(() => {
    const book = bookRef.current;
    if (!doc || !book) return;
    let disposed = false;
    const { count } = doc;
    const toPhysical = (logical: number) => (rtl ? count - 1 - logical : logical);

    const elements = Array.from({ length: count }, (_, physical) => {
      const logical = toPhysical(physical);
      const div = document.createElement('div');
      const img = document.createElement('img');
      const cover = logical === 0 || logical === count - 1;
      // با showCover صفحه فیزیکی فرد سمت چپ دوصفحه‌ای است، پس عطفش لبه راست آن است
      pageStyle(div, img, cover ? null : physical % 2 === 1 ? 'right' : 'left');
      // جلد و پشت جلد سخت ورق می‌خورند، مثل کتاب واقعی
      if (cover) div.dataset.density = 'hard';
      const url = urlsRef.current[logical];
      if (url) {
        img.src = url;
        img.alt = fill(t.pageAlt, { title, n: digits(logical + 1, locale) });
      }
      imgRefs.current[logical] = img;
      div.prepend(img);
      return div;
    });

    const start = pageFromHash(count);
    currentRef.current = start;

    import('page-flip/dist/js/page-flip.module.js').then(({ PageFlip }) => {
      if (disposed) return;
      setCurrent(start);
      // iPhone فقط ویدیو را تمام‌صفحه می‌کند؛ آن‌جا دکمه نشان داده نمی‌شود
      setCanFullscreen(document.fullscreenEnabled === true);
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const flip = new PageFlip(book, {
        width: BASE_WIDTH,
        height: Math.round(BASE_WIDTH / doc.aspect),
        size: 'stretch',
        minWidth: MIN_PAGE_WIDTH,
        maxWidth: 1400,
        minHeight: 200,
        maxHeight: 2400,
        startPage: toPhysical(start),
        showCover: true,
        usePortrait: true,
        maxShadowOpacity: 0.45,
        flippingTime: reduced ? 1 : FLIP_MS,
        mobileScrollSupport: true,
      });
      flip.loadFromHTML(elements);

      // در حالت دوصفحه‌ای کمترین شماره صفحه پیداشده ملاک «صفحه فعلی» است
      const sync = () => {
        const physical = flip.getCurrentPageIndex();
        const landscape = flip.getOrientation() === 'landscape';
        const visible = landscape ? [physical, physical + 1] : [physical];
        // جلد اول (فیزیکی ۰) نیمه راست است؛ صفحه آخرِ تنها (تعداد زوج) نیمه چپ
        setShift(!landscape ? 0 : physical === 0 ? -1 : physical === count - 1 && count % 2 === 0 ? 1 : 0);
        const logical = Math.min(...visible.filter((p) => p < count).map(toPhysical));
        currentRef.current = logical;
        setCurrent(logical);
        history.replaceState(null, '', logical > 0 ? `#page=${logical + 1}` : window.location.pathname + window.location.search);
      };
      flip.on('flip', sync);
      flip.on('changeOrientation', sync);
      flipRef.current = flip;
      sync();
      setBookReady(true);
    }).catch((error: unknown) => {
      console.error('Catalog flipbook error', error);
      setFailed(true);
    });

    return () => {
      disposed = true;
      flipRef.current?.destroy();
      flipRef.current = null;
      imgRefs.current = [];
    };
    // متن‌های alt به زبان صفحه‌اند و با آن عوض نمی‌شوند؛ کتاب فقط با سند تازه از نو ساخته می‌شود
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, rtl]);

  // ۳) صفحه‌ای که تازه رندر شد، در جای خودش در کتاب می‌نشیند
  useEffect(() => {
    urls.forEach((url, logical) => {
      const img = imgRefs.current[logical];
      if (!img || !url || img.src === url) return;
      img.src = url;
      img.alt = fill(t.pageAlt, { title, n: digits(logical + 1, locale) });
    });
  }, [urls, t.pageAlt, title, locale]);

  // ۴) کلیدهای فلش جهت فیزیکی دارند: چپ همیشه ورق را به چپ می‌برد (در فارسی یعنی صفحه بعد)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      // فقط وقتی فوکوس روی خود کتاب یا هیچ‌جا (body) است؛ فلش روی لینک‌های دیگر صفحه کار خودش را بکند
      const inBook = target === document.body || !!frameRef.current?.contains(target);
      if (shareOpen || !inBook || target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (e.key === 'ArrowLeft') flipRef.current?.flipPrev();
      else if (e.key === 'ArrowRight') flipRef.current?.flipNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shareOpen]);

  useEffect(() => {
    const onChange = () => {
      setFullscreen(document.fullscreenElement === frameRef.current);
      // page-flip اندازه را فقط با resize پنجره به‌روز می‌کند
      requestAnimationFrame(() => flipRef.current?.update());
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const goTo = (logical: number) => {
    const flip = flipRef.current;
    if (!flip || !doc) return;
    flip.flip(rtl ? doc.count - 1 - logical : logical);
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void frameRef.current?.requestFullscreen().catch((error: unknown) => console.error('Fullscreen error', error));
  };

  const submitJump = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(jump.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))));
    if (!doc || !Number.isInteger(n) || n < 1 || n > doc.count) {
      setBadJump(true);
      return;
    }
    goTo(n - 1);
    setJump('');
    setBadJump(false);
  };

  const fileUrl = source.kind === 'pdf' ? source.url : null;

  if (failed) {
    return (
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 text-center">
        <p className="text-sm leading-7 text-[var(--muted-foreground)]">{t.error}</p>
        {fileUrl && (
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="h-11 px-4 rounded-2xl border border-[var(--border)] text-sm font-bold inline-flex items-center gap-2">
              <ExternalLink className="w-4 h-4" />
              {t.openFile}
            </a>
            {downloadUrl && (
              <a href={downloadUrl} download className="h-11 px-4 rounded-2xl bg-[var(--accent)] text-[var(--accent-foreground)] text-sm font-black inline-flex items-center gap-2">
                <Download className="w-4 h-4" />
                {t.download}
              </a>
            )}
          </div>
        )}
      </div>
    );
  }

  const pillButton =
    'h-9 min-w-9 px-2 sm:h-10 sm:min-w-10 sm:px-2.5 rounded-full inline-flex items-center justify-center gap-2 text-sm font-bold text-[var(--foreground)] hover:bg-[var(--muted)] transition-colors disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]';
  const sideArrow =
    'hidden lg:grid absolute top-1/2 -translate-y-1/2 z-10 w-12 h-12 rounded-full place-items-center bg-[var(--card)] text-[var(--foreground)] shadow-lg ring-1 ring-[var(--border)] hover:scale-105 transition-transform disabled:opacity-0';
  // ارتفاع کتاب تا جای خالی صفحه؛ در تمام‌صفحه کل ارتفاع منهای نوار ابزار
  const bookHeight = fullscreen ? 'calc(100dvh - 9rem)' : 'min(72vh, 860px)';
  const ready = urls.filter(Boolean).length;

  return (
    <div
      ref={frameRef}
      role="region"
      aria-label={fill(t.region, { title })}
      className={cn(
        // نور ملایم پشت کتاب روی زمینه خاکستری روشن — حس ویترین
        'relative isolate overflow-hidden rounded-[2rem] border border-[var(--border)] [background:radial-gradient(55%_60%_at_50%_42%,var(--card)_0%,transparent_100%),var(--muted)]',
        fullscreen && 'rounded-none border-0 flex flex-col justify-center',
      )}
    >
      {/* صحنه کتاب — dir=ltr عمداً: دکمه‌ها و ورق‌خوردن جهت فیزیکی دارند و ترتیب فارسی را خود کتاب برعکس کرده است */}
      <div dir="ltr" className="relative px-3 sm:px-10 lg:px-24 pt-8 sm:pt-12">
        <button type="button" onClick={() => flipRef.current?.flipPrev()} aria-label={rtl ? t.next : t.prev} disabled={!doc} className={cn(sideArrow, 'start-5')}>
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button type="button" onClick={() => flipRef.current?.flipNext()} aria-label={rtl ? t.prev : t.next} disabled={!doc} className={cn(sideArrow, 'end-5')}>
          <ChevronRight className="w-5 h-5" />
        </button>

        <div className="mx-auto" style={doc ? { maxWidth: `calc(${bookHeight} * ${doc.aspect * 2})` } : { height: bookHeight }}>
          {doc ? (
            <div className="transition-transform duration-500 ease-out motion-reduce:transition-none" style={{ transform: `translateX(${shift * 25}%)` }}>
              <div ref={bookRef} />
            </div>
          ) : (
            /* اسکلت کتاب بسته تا فایل باز شود */
            <div className="h-full grid place-items-center">
              <div className="h-[80%] aspect-[7/10] rounded-e-xl bg-[var(--card)] shadow-xl ring-1 ring-[var(--border)] grid place-items-center animate-pulse">
                <Loader2 className="w-7 h-7 animate-spin text-[var(--muted-foreground)]" />
              </div>
            </div>
          )}
        </div>
        {/* سایه کتاب روی زمین — در جلد بسته باریک‌تر، چون فقط یک صفحه دیده می‌شود */}
        <div
          aria-hidden
          className="mx-auto h-6 -mt-2 rounded-[50%] bg-slate-900/35 blur-2xl transition-[width] duration-500"
          style={{ width: shift ? '32%' : '70%' }}
        />
      </div>

      {/* نوار ابزار شناور */}
      <div className="flex justify-center px-3 pt-4 pb-3">
        <div className="inline-flex flex-wrap items-center justify-center gap-0.5 sm:gap-1 rounded-full bg-[var(--card)] p-1 sm:p-1.5 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.35)] ring-1 ring-[var(--border)]">
          <div dir="ltr" className="flex items-center">
            <button type="button" onClick={() => flipRef.current?.flipPrev()} aria-label={rtl ? t.next : t.prev} disabled={!doc} className={pillButton}>
              <ChevronLeft className="w-5 h-5" />
            </button>
            <p className="min-w-14 sm:min-w-20 px-1 sm:px-2 text-center text-sm font-black num" aria-live="polite">
              {doc ? (
                <>
                  <span aria-hidden>{fill(t.pageShort, { n: digits(current + 1, locale), total: digits(doc.count, locale) })}</span>
                  <span className="sr-only">{fill(t.pageOf, { n: digits(current + 1, locale), total: digits(doc.count, locale) })}</span>
                </>
              ) : (
                <Loader2 className="w-4 h-4 animate-spin inline" />
              )}
            </p>
            <button type="button" onClick={() => flipRef.current?.flipNext()} aria-label={rtl ? t.prev : t.next} disabled={!doc} className={pillButton}>
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
          <span aria-hidden className="mx-0.5 sm:mx-1 h-6 w-px bg-[var(--border)]" />
          <button type="button" onClick={() => setShowThumbs((v) => !v)} aria-pressed={showThumbs} aria-label={t.thumbs} title={t.thumbs} disabled={!doc} className={cn(pillButton, showThumbs && 'bg-[var(--muted)]')}>
            <LayoutGrid className="w-[18px] h-[18px]" />
          </button>
          <button type="button" onClick={() => setShareOpen(true)} aria-label={t.share} title={t.share} className={pillButton}>
            <Share2 className="w-[18px] h-[18px]" />
          </button>
          {canFullscreen && (
            <button type="button" onClick={toggleFullscreen} aria-label={fullscreen ? t.exitFullscreen : t.fullscreen} title={fullscreen ? t.exitFullscreen : t.fullscreen} className={pillButton}>
              {fullscreen ? <Minimize2 className="w-[18px] h-[18px]" /> : <Maximize2 className="w-[18px] h-[18px]" />}
            </button>
          )}
          {downloadUrl && (
            <a href={downloadUrl} download className="h-9 min-w-9 px-2.5 sm:h-10 sm:px-4 rounded-full justify-center inline-flex items-center gap-2 bg-[var(--accent)] text-[var(--accent-foreground)] text-sm font-black hover:brightness-105 transition">
              <Download className="w-[18px] h-[18px]" />
              <span className="hidden sm:inline">{t.download}</span>
              <span className="sr-only sm:hidden">{t.download}</span>
            </a>
          )}
        </div>
      </div>

      <div className="px-3 pb-3">
        <OfflineSaveButton title={title} files={source.kind === 'pdf' ? [source.url] : source.pages} ready={bookReady} />
      </div>

      <p className="px-4 pb-5 text-center text-xs text-[var(--muted-foreground)] num">
        {doc && source.kind === 'pdf' && ready < doc.count
          ? fill(t.preparing, { n: digits(ready, locale), total: digits(doc.count, locale) })
          : doc
            ? t.hint
            : t.loading}
      </p>

      {doc && showThumbs && (
        <div className="mx-3 sm:mx-6 mb-6 rounded-2xl bg-[var(--card)] p-3 ring-1 ring-[var(--border)] shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <p className="text-sm font-black">{t.thumbs}</p>
            <form onSubmit={submitJump} className="flex items-center gap-1">
              <label className="sr-only" htmlFor="catalog-page-jump">{t.pageInput}</label>
              <input
                id="catalog-page-jump"
                inputMode="numeric"
                value={jump}
                onChange={(e) => {
                  setJump(e.target.value);
                  setBadJump(false);
                }}
                aria-invalid={badJump || undefined}
                aria-describedby={badJump ? 'catalog-page-jump-error' : undefined}
                placeholder={t.pageInput}
                className="h-9 w-28 rounded-full bg-[var(--muted)] px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              />
              <button type="submit" className="h-9 px-3 rounded-full text-sm font-bold hover:bg-[var(--muted)]">{t.go}</button>
            </form>
            {badJump && (
              <p id="catalog-page-jump-error" role="alert" className="w-full text-xs text-red-600 dark:text-red-400">
                {fill(t.badPage, { total: digits(doc.count, locale) })}
              </p>
            )}
          </div>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {urls.map((url, i) => (
              <button
                key={i}
                type="button"
                onClick={() => goTo(i)}
                aria-current={i === current ? 'page' : undefined}
                aria-label={fill(t.thumbAlt, { n: digits(i + 1, locale) })}
                className="group shrink-0 w-20 text-center"
              >
                <span
                  className={cn(
                    'block rounded-lg overflow-hidden bg-[var(--muted)] shadow-sm ring-2 transition',
                    i === current ? 'ring-[var(--accent)]' : 'ring-transparent group-hover:ring-[var(--border)]',
                  )}
                  style={{ aspectRatio: String(doc.aspect) }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- object URL صفحه رندرشده؛ next/image آن را بهینه نمی‌کند */}
                  {url && <img src={url} alt="" className="w-full h-full object-cover" />}
                </span>
                <span className={cn('mt-1 block text-[11px] num', i === current ? 'font-black text-[var(--accent-text)]' : 'text-[var(--muted-foreground)]')}>
                  {digits(i + 1, locale)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <CatalogShareDialog url={shareUrl} title={title} open={shareOpen} onClose={() => setShareOpen(false)} />
    </div>
  );
}
