import Image from 'next/image';
import { ArrowLeft, MapPin, Quote, Star } from 'lucide-react';
import type { Project } from '@/shared/types';
import { Link } from '@/shared/i18n/Link';
import type { Locale } from '@/shared/i18n/config';
import { digits } from '@/shared/i18n/format';
import { projectYear } from '@/features/projects/localize';
import type { ContentOf } from '@/shared/content/types';
import type { homeTrust } from '@/shared/content/pages/home';

/** نام، شرکت و سمت نظردهنده در صفحه اصلی نمایش داده نمی‌شود — فقط متن و امتیاز */
type TestimonialItem = {
  id: string;
  content: string;
  rating: number;
};

type Props = {
  projects: Project[];
  testimonials: TestimonialItem[];
  content: ContentOf<typeof homeTrust>;
  locale: Locale;
};

/** بخش اعتماد صفحه اصلی: پروژه‌های واقعی با عکس و نظر منتشرشده مشتریان؛ هر کدام خالی باشد دیده نمی‌شود */
export function TrustSection({ projects, testimonials, content, locale }: Props) {
  if (!projects.length && !testimonials.length) return null;

  return (
    <section className="section-padding-sm" aria-labelledby="trust-title">
      <div className="container-main">
        <div className="flex items-end justify-between gap-4 mb-4">
          <div>
            <p className="tech-label">{content.eyebrow}</p>
            <h2 id="trust-title" className="mt-1.5 text-lg sm:text-xl font-black">{content.title}</h2>
          </div>
          {projects.length > 0 && (
            <Link href="/projects" className="tap shrink-0 flex items-center gap-1 text-sm font-bold text-[var(--muted-foreground)] hover:text-[var(--foreground)]">
              {content.allLabel} <ArrowLeft className="w-4 h-4 ltr:rotate-180" />
            </Link>
          )}
        </div>

        {projects.length > 0 && (
          // موبایل: ردیف کشیدنی مثل نظرها — سه کارت تمام‌عرض زیر هم صفحه را خیلی بلند می‌کرد
          <ul className="snap-row -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible">
            {projects.map((project) => (
              <li key={project.id} className="w-[84%] sm:w-auto">
                <Link href={`/projects/${project.slug}`} className="group relative block aspect-[4/3] rounded-2xl overflow-hidden bg-[var(--ink-2)]">
                  <Image
                    src={project.images[0].url}
                    alt={project.images[0].alt || project.title}
                    fill
                    sizes="(min-width: 640px) 33vw, 100vw"
                    className="object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                  />
                  <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" aria-hidden />
                  <span className="absolute inset-x-0 bottom-0 p-4 text-white">
                    <span className="block font-bold leading-7 line-clamp-2">{digits(project.title, locale)}</span>
                    <span className="mt-1 flex items-center gap-2 text-xs text-white/75 num">
                      {project.location && (
                        <span className="flex items-center gap-1 truncate"><MapPin className="w-3.5 h-3.5 shrink-0" />{project.location}</span>
                      )}
                      <span>{digits(projectYear(project.year, locale), locale)}</span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {testimonials.length > 0 && (
          <>
            <h3 className="mt-8 mb-4 font-black">{content.testimonialsTitle}</h3>
            <div className="snap-row -mx-4 px-4 sm:mx-0 sm:px-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible">
              {testimonials.map((t) => (
                <figure key={t.id} className="w-[84%] sm:w-[60%] md:w-auto relative rounded-2xl bg-[var(--background)] border border-[var(--border)] p-5 flex flex-col">
                  <Quote className="absolute top-4 end-4 w-8 h-8 text-[var(--accent-text)]/15" aria-hidden />
                  <div className="flex gap-0.5" role="img" aria-label={`${digits(t.rating, locale)}/${digits(5, locale)}`}>
                    {Array.from({ length: 5 }, (_, s) => (
                      <Star key={s} aria-hidden className={`w-4 h-4 ${s < t.rating ? 'fill-[var(--accent)] text-[var(--accent-text)]' : 'text-[var(--border)]'}`} />
                    ))}
                  </div>
                  <blockquote className="mt-3 text-[15px] leading-8 text-[var(--foreground)]/85">{t.content}</blockquote>
                </figure>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
