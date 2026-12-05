'use client';

import { useCallback, useState } from 'react';
import Image from 'next/image';
import { Expand, ShieldCheck } from 'lucide-react';
import { ImageLightbox } from '@/shared/ui/ImageLightbox';
import { LtrCodes } from '@/shared/ui/LtrCodes';
import { digits } from '@/shared/i18n/format';
import { defineMessages, fill } from '@/shared/i18n/messages';
import { useLocale, useMessages } from '@/shared/i18n/LocaleProvider';
import type { ContentOf } from '@/shared/content/types';
import type { factoryQuality } from '@/shared/content/pages/factory';

type LabTest = ContentOf<typeof factoryQuality>['labTests'][number];

const messages = defineMessages({
  fa: { count: '{count} آزمون', enlarge: 'نمایش بزرگ: {title}' },
  en: { count: '{count} tests', enlarge: 'View larger: {title}' },
});

/** آزمون‌های پشت سر هم با «مرحله» یکسان، یک مرحله؛ آزمون بی‌مرحله به مرحله قبلی می‌پیوندد */
function groupByStage(tests: LabTest[]) {
  const stages: { name: string; tests: LabTest[] }[] = [];
  for (const test of tests) {
    const last = stages.at(-1);
    if (last && (!test.stage || last.name === test.stage)) last.tests.push(test);
    else stages.push({ name: test.stage, tests: [test] });
  }
  return stages;
}

/** مراحل آزمون آزمایشگاه کنترل کیفیت — کارت عکس‌دار هر آزمون، و نمایش تمام‌صفحه عکس‌ها با کلیک */
export function LabTests({ title, promise, tests, name }: { title: string; promise: string; tests: LabTest[]; name: string }) {
  const locale = useLocale();
  const t = useMessages(messages);
  const [index, setIndex] = useState<number | null>(null);
  const close = useCallback(() => setIndex(null), []);
  const images = tests.map((test) => test.image).filter(Boolean);

  return (
    <div className="mt-10">
      {title && <h3 className="text-lg sm:text-xl font-black">{title}</h3>}
      <ol className="mt-5 space-y-8">
        {groupByStage(tests).map((stage, i) => (
          <li key={stage.tests[0].id}>
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center font-black num shrink-0">{digits(i + 1, locale)}</span>
              {stage.name && <h4 className="font-black">{stage.name}</h4>}
              <span className="text-xs text-[var(--muted-foreground)] num shrink-0">{fill(t.count, { count: digits(stage.tests.length, locale) })}</span>
              <span aria-hidden className="flex-1 h-px bg-[var(--border)]" />
            </div>
            <ul className="mt-4 snap-row -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-4 sm:overflow-visible">
              {stage.tests.map((test) => (
                <li key={test.id} className="w-[72%] sm:w-auto">
                  <article className="h-full rounded-[var(--radius-panel)] border border-[var(--border)] bg-[var(--card)] overflow-hidden">
                    {test.image && (
                      <button
                        type="button"
                        onClick={() => setIndex(images.indexOf(test.image))}
                        aria-label={fill(t.enlarge, { title: test.title })}
                        className="group relative block w-full aspect-[4/5] overflow-hidden bg-[var(--muted)]"
                      >
                        <Image
                          src={test.image}
                          alt={test.title}
                          fill
                          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 72vw"
                          className="object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <span className="absolute top-2 end-2 w-8 h-8 rounded-lg bg-black/40 text-white grid place-items-center opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity">
                          <Expand className="w-4 h-4" />
                        </span>
                      </button>
                    )}
                    <div className="p-4">
                      <h5 className="font-black text-sm leading-6 flex items-start gap-2">
                        <ShieldCheck className="w-4 h-4 mt-1 shrink-0 text-emerald-600" />
                        {test.title}
                      </h5>
                      {test.standard && (
                        <span dir="ltr" className="mt-2 inline-block text-[11px] font-bold px-2 py-0.5 rounded-md bg-[var(--muted)] text-[var(--foreground)]">
                          {test.standard}
                        </span>
                      )}
                      <p className="mt-2 text-sm leading-7 text-[var(--muted-foreground)] num"><LtrCodes text={test.text} /></p>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {promise && (
        <p className="mt-8 flex items-start gap-3 rounded-[var(--radius-panel)] border border-emerald-600/25 bg-emerald-600/10 p-4 sm:p-5 text-sm sm:text-[15px] font-bold leading-8">
          <ShieldCheck className="w-5 h-5 mt-1.5 shrink-0 text-emerald-600" />
          <span>{promise}</span>
        </p>
      )}
      <ImageLightbox images={images} name={name} index={index} onIndex={setIndex} onClose={close} />
    </div>
  );
}
