import { randomInt } from 'node:crypto';
import { prisma } from '@/shared/lib/prisma';
import { SHORT_CODE_LENGTH } from '@/shared/lib/sms-config';

/**
 * لینک کوتاه ارسال گروهی: /s/<code> به صفحه سایت می‌رود، کلیک را می‌شمارد و کوکی sms_ref می‌گذارد؛
 * اگر همان بازدیدکننده بعداً فرم مشاوره/تماس یا پیش‌فاکتور بفرستد، یک «درخواست» به همان لینک (و ارسالش) نسبت داده می‌شود.
 */

/** بدون حروف و اعداد شبیه هم (l/1، o/0) تا از روی پیامک هم درست تایپ شود */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const CODE_PATTERN = new RegExp(`^[${ALPHABET}]{${SHORT_CODE_LENGTH}}$`);

export const SMS_REF_COOKIE = 'sms_ref';
/** چند روز بعد از کلیک، درخواست مشتری هنوز به پیامک نسبت داده شود */
export const SMS_REF_MAX_AGE = 30 * 86_400;

export const isLinkCode = (code: string) => CODE_PATTERN.test(code);

export function newLinkCode(): string {
  return Array.from({ length: SHORT_CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
}

/** یک کلیک ثبت می‌کند و مسیر مقصد را برمی‌گرداند؛ null = چنین لینکی نیست */
export async function recordSmsClick(code: string): Promise<string | null> {
  if (!isLinkCode(code)) return null;
  // update روی کد ناموجود خطای Prisma در لاگ سرور می‌نوشت (هر لینک اشتباه‌تایپ‌شده)؛ اول پیدا، بعد شمارش
  const link = await prisma.smsLink.findUnique({ where: { code }, select: { path: true } });
  if (!link) return null;
  await prisma.smsLink.update({ where: { code }, data: { clicks: { increment: 1 } } });
  return link.path;
}

/** درخواست تازه مشتری؛ اگر قبلاً از لینک پیامک آمده بود به همان لینک نسبت داده می‌شود */
export async function recordSmsLead(ref: string | undefined) {
  if (!ref || !isLinkCode(ref)) return;
  await prisma.smsLink.updateMany({ where: { code: ref }, data: { leads: { increment: 1 } } });
}
