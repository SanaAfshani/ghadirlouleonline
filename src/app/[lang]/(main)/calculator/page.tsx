/** قیمت‌ها مثل صفحه لیست قیمت در هر درخواست تازه خوانده می‌شوند */
export const dynamic = 'force-dynamic';

import type { Metadata } from 'next';
import { PageHero } from '@/shared/ui/PageHero';
import { RichText } from '@/shared/ui/RichText';
import { JsonLd } from '@/shared/ui/JsonLd';
import { PipeCostCalculator } from '@/features/calculator/PipeCostCalculator';
import { PricesEmptyState } from '@/features/prices/PricesEmptyState';
import { getPriceBoard } from '@/shared/lib/price-board';
import { breadcrumbSchema } from '@/shared/lib/seo';
import { resolveLocale } from '@/shared/i18n/server';
import { getSection } from '@/shared/content/server';
import { staticPageMetadata } from '@/shared/content/metadata';
import { calculatorGuide, calculatorHero, calculatorSeo } from '@/shared/content/pages/calculator';

/** فقط لوله‌ها متری قیمت دارند؛ اتصالات عددی‌اند و در این محاسبه نمی‌آیند */
const PIPE_CATEGORIES = ['corrugated-pipes', 'spiral-pipes'];

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  return staticPageMetadata(await getSection(calculatorSeo, locale), '/calculator', locale);
}

export default async function CalculatorPage({ params }: Props) {
  const locale = await resolveLocale(params);
  const [board, hero, guide] = await Promise.all([
    getPriceBoard(locale),
    getSection(calculatorHero, locale),
    getSection(calculatorGuide, locale),
  ]);
  const pipeBoard = { ...board, lines: board.lines.filter((l) => PIPE_CATEGORIES.includes(l.categorySlug)) };

  return (
    <>
      <JsonLd data={breadcrumbSchema([{ name: hero.title, path: '/calculator' }], locale)} />
      <PageHero label={hero.label} title={hero.title} description={hero.description} />
      <div className="container-main section-padding-sm max-w-4xl space-y-10">
        {pipeBoard.lines.length ? <PipeCostCalculator board={pipeBoard} /> : <PricesEmptyState />}
        <section aria-labelledby="calculator-guide-title">
          <h2 id="calculator-guide-title" className="text-lg sm:text-xl font-black mb-3">{guide.title}</h2>
          <RichText html={guide.body} className="text-[15px] leading-8 text-[var(--foreground)]/85 [&_p]:mb-3" />
        </section>
      </div>
    </>
  );
}
