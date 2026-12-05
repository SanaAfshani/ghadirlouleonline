import 'server-only';

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { getMedia } from '@/shared/lib/media-cache';

/**
 * پیش‌نمایش محو و چندصدبایتی یک عکس (data URL) برای placeholder="blur" در next/image.
 * عکس تمام‌کیفیت هرو روی اینترنت کند چند ثانیه طول می‌کشد؛ با این پیش‌نمایش، که داخل خود HTML است، هرو از همان لحظه
 * اول رنگ و شکل عکس واقعی را دارد و عکس اصلی بعد از رسیدن رویش واضح می‌شود — کیفیت عکس اصلی دست نمی‌خورد.
 *
 * فقط عکس‌های خود سایت: آپلودهای پنل (/media/<id>) و فایل‌های public/images. آدرس بیرونی ساخته نمی‌شود
 * (درخواست سرور به آدرس دلخواه = SSRF). هر عکس یک بار ساخته و در حافظه نگه داشته می‌شود.
 */

/** عرض پیش‌نمایش — همین‌قدر برای یک لکه رنگی محو کافی است و data URL زیر نیم کیلوبایت می‌ماند */
const BLUR_WIDTH = 24;

const IMAGES_DIR = path.join(process.cwd(), 'public', 'images');
const cache = new Map<string, Promise<string | null>>();

async function source(src: string): Promise<Buffer | null> {
  const media = /^\/media\/([a-z0-9]{20,40})(?:\.[a-z0-9]+)?$/i.exec(src);
  if (media) return (await getMedia(media[1]))?.body ?? null;
  if (!src.startsWith('/images/')) return null;
  // مسیر نرمال‌شده باید داخل public/images بماند (../ بیرون نمی‌رود)
  const file = path.join(process.cwd(), 'public', path.normalize(src));
  if (!file.startsWith(IMAGES_DIR + path.sep)) return null;
  return readFile(file);
}

async function build(src: string): Promise<string | null> {
  const input = await source(src);
  if (!input) return null;
  const blur = await sharp(input).resize(BLUR_WIDTH).webp({ quality: 50 }).toBuffer();
  return `data:image/webp;base64,${blur.toString('base64')}`;
}

export function blurDataUrl(src: string): Promise<string | null> {
  let pending = cache.get(src);
  if (!pending) {
    pending = build(src).catch((error: unknown) => {
      // پیش‌نمایش اختیاری است: بدون آن عکس مثل قبل بارگذاری می‌شود؛ خطا ثبت می‌شود و دفعه بعد دوباره امتحان می‌شود
      console.error(`[image-blur] ${src}:`, error);
      cache.delete(src);
      return null;
    });
    cache.set(src, pending);
  }
  return pending;
}

/** پیش‌نمایش همه عکس‌ها به‌صورت { آدرس: data URL } — عکسی که پیش‌نمایش نگرفت در خروجی نیست */
export async function blurDataUrls(srcs: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(srcs)];
  const urls = await Promise.all(unique.map(blurDataUrl));
  return Object.fromEntries(unique.flatMap((src, i) => (urls[i] ? [[src, urls[i]]] : [])));
}
