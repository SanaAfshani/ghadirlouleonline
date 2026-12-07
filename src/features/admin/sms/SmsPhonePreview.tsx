import { faDigits } from '@/shared/lib/utils';

type Props = {
  /** متن نهایی همان‌طور که به گوشی می‌رسد (با لینک کوتاه نمونه و «لغو11») */
  text: string;
  /** شماره خط فرستنده */
  sender: string;
  chars: number;
  parts: number;
};

/** لینک‌های متن (دامنه/مسیر) آبی دیده شوند، مثل پیام‌رسان گوشی */
const LINK = /([a-z0-9.-]+\.[a-z]{2,}\/\S*)/gi;

/** پیش‌نمایش پیامک روی گوشی — همان چیزی که مشتری می‌بیند */
export function SmsPhonePreview({ text, sender, chars, parts }: Props) {
  return (
    <figure className="mx-auto w-full max-w-[17rem]">
      <div className="rounded-[2.2rem] border-[7px] border-slate-800 dark:border-slate-600 bg-slate-100 dark:bg-slate-900 shadow-xl overflow-hidden">
        <div className="flex justify-center pt-2">
          <span className="h-1.5 w-16 rounded-full bg-slate-800/80 dark:bg-slate-600" aria-hidden />
        </div>
        <div className="flex items-center gap-2 border-b border-black/5 dark:border-white/10 px-4 py-2.5">
          <span className="grid place-items-center w-8 h-8 rounded-full bg-[var(--accent)] text-[var(--accent-foreground)] text-xs font-black" aria-hidden>
            SMS
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-bold num truncate" dir="ltr">{sender ? faDigits(sender) : 'خط اختصاصی'}</span>
            <span className="block text-[10px] text-slate-500">پیامک</span>
          </span>
        </div>
        <div className="min-h-[15rem] px-3 py-4">
          {text ? (
            <p className="max-w-[92%] rounded-2xl rounded-ss-md bg-white dark:bg-slate-800 px-3 py-2 text-[13px] leading-6 whitespace-pre-wrap break-words shadow-sm text-slate-900 dark:text-slate-100">
              {text.split(LINK).map((part, i) =>
                i % 2 ? (
                  <span key={i} dir="ltr" className="text-blue-600 dark:text-blue-400 underline">
                    {part}
                  </span>
                ) : (
                  part
                ),
              )}
            </p>
          ) : (
            <p className="pt-16 text-center text-xs text-slate-400">پیش‌نمایش پیامک این‌جا دیده می‌شود</p>
          )}
        </div>
      </div>
      <figcaption className="mt-2 text-center text-xs text-[var(--muted-foreground)] num">
        {faDigits(chars)} نویسه · {faDigits(parts)} بخش
      </figcaption>
    </figure>
  );
}
