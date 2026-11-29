import 'server-only';
import { after } from 'next/server';
import { getCatalogPdf } from '@/shared/lib/catalog-cache';
import { listMirrorCatalogs } from '@/shared/lib/catalog-mirror-data';
import { buildMirrorFiles, fetchMirrorSource, mirrorIndexUrl, readMirrorAssets, uploadMirrorFiles } from '@/shared/lib/catalog-mirror-build';

export type MirrorRunResult = { count: number; skipped: { id: string; reason: string }[]; url: string | null };

/** یک به‌روزرسانی در هر لحظه؛ تغییری که وسط کار برسد یک دور دیگر بعد از آن اجرا می‌شود */
let running: Promise<MirrorRunResult> | null = null;
let pending = false;

export class MirrorBusyError extends Error {}

export function isMirrorConfigured(): boolean {
  const e = process.env;
  return Boolean(e.CATALOG_MIRROR_S3_ENDPOINT && e.CATALOG_MIRROR_BUCKET && e.CATALOG_MIRROR_ACCESS_KEY && e.CATALOG_MIRROR_SECRET_KEY);
}

/** PDF کاتالوگ ساخته‌شده مستقیم از تابع ساخت؛ بقیه فقط از منابع مجاز (fetchMirrorSource) */
async function fetchFile(url: string): Promise<Buffer> {
  const generated = url.match(/^\/api\/catalogs\/([a-z0-9-]+)\/pdf$/)?.[1];
  if (generated) {
    const pdf = await getCatalogPdf(generated);
    if (!pdf) throw new Error('PDF کاتالوگ ساخته نشد');
    return pdf;
  }
  return fetchMirrorSource(url);
}

async function runOnce(): Promise<MirrorRunResult> {
  // اگر فهرست خوانده نشود خطا می‌دهد و چیزی آپلود نمی‌شود — نسخه سالم قبلی با فهرست خالی بازنویسی نمی‌شود
  const catalogs = await listMirrorCatalogs();
  const { files, count, skipped, version } = await buildMirrorFiles(catalogs, fetchFile, await readMirrorAssets());
  await uploadMirrorFiles(files);
  return { count, skipped, url: mirrorIndexUrl(version) };
}

/**
 * ساخت و آپلود نسخه پشتیبان روی فضای ابری.
 * - ifBusy: 'reject' (دکمه پنل): اگر به‌روزرسانی دیگری در جریان است خطای MirrorBusyError
 * - ifBusy: 'queue' (خودکار بعد از ذخیره محصول): بعد از تمام شدن دور فعلی یک دور دیگر اجرا می‌شود
 */
export async function runMirrorUpdate(ifBusy: 'reject' | 'queue'): Promise<MirrorRunResult | null> {
  if (running) {
    if (ifBusy === 'reject') throw new MirrorBusyError('به‌روزرسانی دیگری در جریان است؛ چند لحظه بعد دوباره امتحان کنید');
    pending = true;
    return null;
  }
  running = runOnce();
  try {
    return await running;
  } finally {
    running = null;
    if (pending) {
      pending = false;
      void runMirrorUpdate('queue').catch((error) => console.error('[catalog-mirror]', error instanceof Error ? error.message : error));
    }
  }
}

/**
 * بعد از ذخیره/حذف محصولی که کاتالوگ داشته یا دارد، نسخه پشتیبان در پس‌زمینه (after) به‌روز می‌شود —
 * پاسخ ذخیره منتظر آپلود نمی‌ماند. بدون کلیدهای فضای ابری کاری نمی‌کند. خطا فقط لاگ می‌شود؛ دکمه پنل همیشه هست.
 */
export function scheduleMirrorUpdate(): void {
  if (!isMirrorConfigured()) return;
  after(async () => {
    try {
      await runMirrorUpdate('queue');
    } catch (error) {
      console.error('[catalog-mirror]', error instanceof Error ? error.message : error);
    }
  });
}

/** آیا تغییر این محصول روی نسخه پشتیبان اثر دارد؟ (کاتالوگ قبل یا بعد از تغییر) */
export const affectsMirror = (...catalogs: (string | null | undefined)[]) => catalogs.some((c) => Boolean(c && c !== '[]'));
