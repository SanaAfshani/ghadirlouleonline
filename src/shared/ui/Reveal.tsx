'use client';

import { m as motion, type Variants } from 'framer-motion';
import { cn } from '@/shared/lib/utils';

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * ورود «متعادل» بخش‌ها: کمی از پایین با محوی که صاف می‌شود.
 * چرخش سه‌بعدی (rotateX) عمداً این‌جا نیست — فقط روی کارت‌های کوچک RevealItem: روی پوشش بلند یک صفحه (چند هزار پیکسل)
 * پرسپکتیو لبه پایین را پهن‌تر از صفحه می‌کرد (صفحه موبایل به پهلو می‌لغزید) و لبه بالا را صدها پیکسل پایین می‌برد؛
 * IntersectionObserver همان جعبه چرخیده را می‌سنجد، پس بخش تا اسکرول کاربر ظاهر نمی‌شد و زیر هدر سفید می‌ماند.
 * MotionConfig سایت reducedMotion="user" دارد؛ با «کاهش حرکت» فقط opacity می‌ماند.
 */
const hidden = (offset: { x?: number; y?: number }) => ({ opacity: 0, filter: 'blur(6px)', ...offset });
/**
 * بعد از پایان حرکت، transform و filter کاملاً برداشته می‌شوند: مقدار باقی‌مانده (perspective یا blur(0))
 * عنصر را «ظرف» position:fixed فرزندانش می‌کند و دیالوگ‌های داخل بخش (نمودار قیمت، لایت‌باکس گواهی‌ها)
 * به‌جای کل صفحه در همان بخش محبوس می‌شدند.
 */
const settle = { transitionEnd: { transform: 'none', filter: 'none' } };
const shown = { opacity: 1, x: 0, y: 0, filter: 'blur(0px)', ...settle };

/**
 * ظاهرشدن نرم هنگام اسکرول — همان حرکتی که SectionHeading و کارت‌های محصول از قبل دارند،
 * اینجا به‌صورت یک پوشش قابل استفاده برای بخش‌هایی که خودشان انیمیشن ندارند.
 *
 * `once` روشن است: هر بخش فقط بار اول ظاهر می‌شود و با اسکرول به بالا و پایین دوباره نمی‌پرد.
 * `margin` منفی یعنی کمی قبل از رسیدن بخش به کادر دید شروع شود، نه درست روی لبه.
 *
 * بخش‌های سرور هم می‌توانند داخلش قرار بگیرند؛ children از سرور می‌آید و فقط همین پوشش کلاینتی است.
 * عنوان اصلی صفحه (LCP) هرگز داخل Reveal نمی‌رود — تا اجرای JS دیده نمی‌شد.
 */
export function Reveal({
  children,
  className,
  delay = 0,
  /** جهت ورود — پیش‌فرض از پایین */
  from = 'bottom',
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  from?: 'bottom' | 'right' | 'left' | 'none';
}) {
  const offset =
    from === 'bottom' ? { y: 28 } : from === 'right' ? { x: 28 } : from === 'left' ? { x: -28 } : {};

  return (
    <motion.div
      className={cn(className)}
      initial={hidden(offset)}
      whileInView={shown}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.7, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

const group: Variants = { hidden: {}, shown: { transition: { staggerChildren: 0.07 } } };
const item: Variants = {
  hidden: { opacity: 0, y: 24, rotateX: 10, scale: 0.98 },
  shown: { opacity: 1, y: 0, rotateX: 0, scale: 1, transition: { duration: 0.6, ease: EASE }, ...settle },
};

/** فهرست/شبکه کارت‌ها که آیتم‌هایش (RevealItem) یکی‌یکی با فاصله کوتاه وارد می‌شوند */
export function RevealGroup({ children, className, as = 'div' }: { children: React.ReactNode; className?: string; as?: 'div' | 'ul' }) {
  const Tag = as === 'ul' ? motion.ul : motion.div;
  return (
    <Tag className={className} variants={group} initial="hidden" whileInView="shown" viewport={{ once: true, margin: '-60px' }}>
      {children}
    </Tag>
  );
}

export function RevealItem({ children, className, as = 'div' }: { children: React.ReactNode; className?: string; as?: 'div' | 'li' }) {
  const Tag = as === 'li' ? motion.li : motion.div;
  return (
    <Tag className={className} variants={item} style={{ transformPerspective: 1000 }}>
      {children}
    </Tag>
  );
}
