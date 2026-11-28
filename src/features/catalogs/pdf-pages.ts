/**
 * صفحه‌های PDF کاتالوگ به عکس (object URL) برای نمایشگر ورق‌زدنی.
 *
 * pdfjs فقط در همین صفحه و با import پویا بار می‌شود تا بقیه سایت سنگین نشود.
 * نسخه legacy: موبایل‌های قدیمی‌تر (Safari زیر ۱۷) با نسخه مدرن PDF را باز نمی‌کنند.
 */

/** عرض رندر هر صفحه بر حسب پیکسل — روی نمایشگر Retina هم واضح، بی‌آنکه حافظه موبایل پر شود */
const RENDER_WIDTH = 1100;
const JPEG_QUALITY = 0.85;

export type PdfPages = {
  count: number;
  /** نسبت عرض به ارتفاع صفحه اول */
  aspect: number;
  render: (index: number) => Promise<string>;
  destroy: () => void;
};

export async function openPdfPages(url: string): Promise<PdfPages> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();

  const task = pdfjs.getDocument({ url });
  const doc = await task.promise;
  const first = await doc.getPage(1);
  const base = first.getViewport({ scale: 1 });

  return {
    count: doc.numPages,
    aspect: base.width / base.height,
    async render(index) {
      const page = await doc.getPage(index + 1);
      const viewport = page.getViewport({ scale: RENDER_WIDTH / page.getViewport({ scale: 1 }).width });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      page.cleanup();
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
      if (!blob) throw new Error('page render failed');
      return URL.createObjectURL(blob);
    },
    destroy() {
      void task.destroy();
    },
  };
}
