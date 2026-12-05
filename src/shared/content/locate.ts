import type { Fields } from './types';

/**
 * «نمایش این بخش در سایت» از پنل محتوا: پنل صفحه را با این hash باز می‌کند و SectionLocator در سایت
 * متن‌ها یا عکس‌های همان بخش را در صفحه پیدا می‌کند، تا آن قسمت اسکرول می‌کند و دورش کادر می‌کشد.
 * چیزی به صفحه‌ها اضافه نمی‌شود؛ بخش از روی محتوای خودش پیدا می‌شود.
 */
export const LOCATE_HASH = '#cms-locate=';

export type LocateTarget = { label: string; texts: string[]; images: string[] };

/** بیشترین تعداد متن و عکسی که برای پیدا کردن یک بخش امتحان می‌شود */
const MAX_HINTS = 12;
/** متن چندخطی فقط با ابتدایش جستجو می‌شود (پاراگراف‌ها در صفحه جدا رندر می‌شوند) */
const PREFIX_LENGTH = 60;
/** متن کوتاه‌تر از این در صفحه زیاد تکرار می‌شود و نشانه خوبی نیست */
const MIN_TEXT_LENGTH = 4;

/** بلندترین تکه متن بدون جای‌خالی ({year}) — جای‌خالی در صفحه با مقدار دیگری پر می‌شود */
function literal(text: string): string {
  return text
    .split(/\{[^}]*\}/)
    .map((part) => part.trim())
    .sort((a, b) => b.length - a.length)[0] ?? '';
}

function prefix(text: string): string {
  const first = text.split(/\n/)[0].trim();
  if (first.length <= PREFIX_LENGTH) return first;
  const cut = first.slice(0, PREFIX_LENGTH);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), MIN_TEXT_LENGTH));
}

const stripHtml = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * متن‌ها و عکس‌های یک بخش برای پیدا کردنش در صفحه، از خاص به عام:
 * عنوان‌های یک‌خطی بخش (بلندتر اول)، بعد متن آیتم‌های فهرست و ابتدای متن‌های چندخطی.
 */
export function locateHints(fields: Fields, value: Record<string, unknown>): Pick<LocateTarget, 'texts' | 'images'> {
  const lines: string[] = [];
  const rest: string[] = [];
  const images: string[] = [];

  const walk = (defs: Fields, data: Record<string, unknown>, nested: boolean) => {
    for (const [name, field] of Object.entries(defs)) {
      const raw = data[name];
      if (field.type === 'list') {
        if (Array.isArray(raw)) for (const item of raw) if (item && typeof item === 'object') walk(field.fields, item as Record<string, unknown>, true);
        continue;
      }
      if (typeof raw !== 'string' || !raw.trim()) continue;
      if (field.type === 'image') images.push(raw);
      else if (field.type === 'html') rest.push(prefix(stripHtml(raw)));
      else if (field.type === 'text' && field.multiline) rest.push(prefix(raw));
      else if (field.type === 'text') (nested ? rest : lines).push(raw.trim());
    }
  };
  walk(fields, value, false);

  const texts = [...lines.sort((a, b) => b.length - a.length), ...rest]
    .map(literal)
    .filter((text, i, all) => text.length >= MIN_TEXT_LENGTH && all.indexOf(text) === i);
  return { texts: texts.slice(0, MAX_HINTS), images: images.slice(0, MAX_HINTS) };
}

export function locateHash(target: LocateTarget): string {
  return LOCATE_HASH + encodeURIComponent(JSON.stringify(target));
}

const strings = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(0, MAX_HINTS) : []);

/** hash آدرس را هر کسی می‌تواند بسازد — فقط رشته‌ها خوانده می‌شوند و جایی به‌صورت HTML نمی‌نشینند */
export function parseLocateHash(hash: string): LocateTarget | null {
  if (!hash.startsWith(LOCATE_HASH)) return null;
  try {
    const data: unknown = JSON.parse(decodeURIComponent(hash.slice(LOCATE_HASH.length)));
    if (!data || typeof data !== 'object') return null;
    const { label, texts, images } = data as Record<string, unknown>;
    return { label: typeof label === 'string' ? label.slice(0, 120) : '', texts: strings(texts), images: strings(images) };
  } catch {
    return null;
  }
}
