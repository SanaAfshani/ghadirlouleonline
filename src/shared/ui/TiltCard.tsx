'use client';

import { useRef, type PointerEvent, type ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';

/** بیشینه کج‌شدن بر حسب درجه — «متعادل»: حس عمق بدون اینکه کارت تکان‌خوردن به نظر برسد */
const MAX_TILT = 7;

const canTilt = () =>
  window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * کارت با کج‌شدن سه‌بعدی زیر نشانگر موس + درخشش نوری که دنبال موس می‌آید (کلاس‌های tilt-card در globals.css).
 * مقدارها مستقیم روی متغیرهای CSS نوشته می‌شوند، نه state — حرکت موس هیچ رندر React‌ای نمی‌سازد.
 * روی لمسی و با «کاهش حرکت» کاری نمی‌کند و کارت صاف می‌ماند. فرزندی با کلاس tilt-pop کمی جلوتر از کارت می‌نشیند.
 */
export function TiltCard({ children, className, max = MAX_TILT }: { children: ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || e.pointerType !== 'mouse' || !canTilt()) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    el.style.setProperty('--rx', `${((0.5 - y) * max * 2).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${((x - 0.5) * max * 2).toFixed(2)}deg`);
    el.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
    el.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
    el.dataset.tilting = '';
  };

  const leave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    delete el.dataset.tilting;
  };

  return (
    <div ref={ref} onPointerMove={move} onPointerLeave={leave} className={cn('tilt-card', className)}>
      {children}
      <span aria-hidden className="tilt-glare" />
    </div>
  );
}
