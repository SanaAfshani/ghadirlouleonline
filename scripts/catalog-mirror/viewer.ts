/**
 * نمایشگر ورق‌زدنی نسخه پشتیبان کاتالوگ‌ها (بدون Next/React، بدون سرور سایت).
 * همان رفتار src/features/catalogs/CatalogFlipbook.tsx به‌صورت ساده: page-flip + pdfjs، ترتیب فارسی برعکس،
 * جلد بسته وسط، نوار ابزار شناور، کلید فلش، ناحیه لمس ۴۴ پیکسلی. با esbuild در assets/viewer.js بسته می‌شود.
 */
import { PageFlip } from 'page-flip/dist/js/page-flip.module.js';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

type Source = { kind: 'pdf'; file: string } | { kind: 'images'; pages: string[] };
type Data = { title: string; source: Source };

const RENDER_WIDTH = 1100;
const toFa = (n: number) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

async function loadPages(source: Source, onPage: (i: number, url: string) => void): Promise<{ count: number; aspect: number }> {
  if (source.kind === 'images') {
    const probe = new Image();
    probe.src = source.pages[0];
    await probe.decode();
    source.pages.forEach((url, i) => onPage(i, url));
    return { count: source.pages.length, aspect: probe.naturalWidth / probe.naturalHeight || 0.707 };
  }
  // همان ?v= نمایشگر روی worker هم، تا بعد از به‌روزرسانی نسخه کهنه از cache نیاید
  const worker = new URL('./pdf.worker.min.mjs', import.meta.url);
  worker.search = new URL(import.meta.url).search;
  pdfjs.GlobalWorkerOptions.workerSrc = worker.href;
  // یک درخواست کامل به‌جای تکه‌تکه (Range): پاسخ ۲۰۶ در حافظه آفلاین (sw.js) ذخیره نمی‌شود
  const doc = await pdfjs.getDocument({ url: source.file, disableRange: true }).promise;
  const first = (await doc.getPage(1)).getViewport({ scale: 1 });
  // رندر پس‌زمینه، صفحه به صفحه
  (async () => {
    for (let i = 0; i < doc.numPages; i++) {
      const page = await doc.getPage(i + 1);
      const viewport = page.getViewport({ scale: RENDER_WIDTH / page.getViewport({ scale: 1 }).width });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
      if (blob) onPage(i, URL.createObjectURL(blob));
    }
  })().catch((error: unknown) => console.error('page render error', error));
  return { count: doc.numPages, aspect: first.width / first.height };
}

async function main() {
  const data = JSON.parse(document.getElementById('catalog-data')!.textContent!) as Data;
  const book = document.getElementById('book')!;
  const frame = document.getElementById('book-frame') as HTMLElement;
  const counter = document.getElementById('counter')!;
  const status = document.getElementById('status')!;
  const imgs: HTMLImageElement[] = [];
  const urls: string[] = [];

  const { count, aspect } = await loadPages(data.source, (i, url) => {
    urls[i] = url;
    const img = imgs[i];
    if (img && !img.src) {
      img.src = url;
      img.alt = `${data.title}، صفحه ${toFa(i + 1)}`;
    }
    status.textContent = '';
  });

  // ترتیب فارسی: آخرین صفحه فیزیکی جلد است تا ورق از چپ به راست برگردد
  const toPhysical = (logical: number) => count - 1 - logical;
  const elements = Array.from({ length: count }, (_, physical) => {
    const logical = toPhysical(physical);
    const div = document.createElement('div');
    div.className = 'page';
    const img = document.createElement('img');
    img.draggable = false;
    if (urls[logical]) {
      img.src = urls[logical];
      img.alt = `${data.title}، صفحه ${toFa(logical + 1)}`;
    }
    imgs[logical] = img;
    div.append(img);
    const cover = logical === 0 || logical === count - 1;
    if (cover) div.dataset.density = 'hard';
    else div.classList.add(physical % 2 === 1 ? 'spine-right' : 'spine-left');
    return div;
  });

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  frame.style.maxWidth = `calc(min(72vh, 860px) * ${aspect * 2})`;
  const flip = new PageFlip(book, {
    width: 500, height: Math.round(500 / aspect), size: 'stretch', minWidth: 280, maxWidth: 1400, minHeight: 200, maxHeight: 2400,
    startPage: toPhysical(0), showCover: true, usePortrait: true, maxShadowOpacity: 0.45, flippingTime: reduced ? 1 : 800, mobileScrollSupport: true,
  });
  flip.loadFromHTML(elements);

  const sync = () => {
    const physical = flip.getCurrentPageIndex();
    const landscape = flip.getOrientation() === 'landscape';
    const visible = landscape ? [physical, physical + 1] : [physical];
    const logical = Math.min(...visible.filter((p) => p < count).map(toPhysical));
    counter.textContent = `${toFa(logical + 1)} / ${toFa(count)}`;
    const shift = !landscape ? 0 : physical === 0 ? -1 : physical === count - 1 && count % 2 === 0 ? 1 : 0;
    frame.style.setProperty('--shift', String(shift));
  };
  flip.on('flip', sync);
  flip.on('changeOrientation', sync);
  sync();

  document.getElementById('prev')!.addEventListener('click', () => flip.flipPrev());
  document.getElementById('next')!.addEventListener('click', () => flip.flipNext());
  addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') flip.flipPrev();
    else if (e.key === 'ArrowRight') flip.flipNext();
  });
  const fullscreen = document.getElementById('fullscreen') as HTMLButtonElement;
  if (document.fullscreenEnabled) {
    fullscreen.hidden = false;
    fullscreen.addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : document.getElementById('stage')!.requestFullscreen()));
    document.addEventListener('fullscreenchange', () => requestAnimationFrame(() => flip.update()));
  }
}

main().catch((error: unknown) => {
  console.error(error);
  const status = document.getElementById('status');
  if (status) status.textContent = 'نمایش ورق‌زدنی ممکن نشد؛ فایل را از دکمه دانلود باز کنید.';
});
