/** تعداد حلقه‌های مقطع لوله — شاخص هر حلقه (--i) عمق و رنگ و شفافیتش را تعیین می‌کند */
const RINGS = Array.from({ length: 13 }, (_, i) => i);

/**
 * مقطع سه‌بعدی لوله کاروگیت که آرام در فضا می‌چرخد — تزئین سربرگ صفحات داخلی.
 * فقط CSS (کلاس‌های pipe-3d در globals.css)، بدون جاوااسکریپت؛ با «کاهش حرکت» ثابت می‌ماند.
 */
export function PipeRings3D({ className }: { className?: string }) {
  return (
    <div aria-hidden className={`pipe-3d ${className ?? ''}`}>
      <div className="pipe-3d__tube">
        <span className="pipe-3d__core" />
        {RINGS.map((i) => (
          <span key={i} className="pipe-3d__ring" style={{ '--i': i } as React.CSSProperties} />
        ))}
      </div>
    </div>
  );
}
