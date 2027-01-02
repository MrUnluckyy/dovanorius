"use client";

import { useEffect, useState } from "react";

/**
 * Slow background motion for the waiting moments (lobby, round intro, scores).
 * 14 CSS-animated elements, transform/opacity only; each skin decides what they
 * are in party.css (Noriuto: drifting soft dots, 90s: pixel confetti, sweater: knit
 * snowflakes). Hidden under prefers-reduced-motion. Positions are fixed per index
 * so server and client render the same thing.
 */
const COUNT = 14;

export function Ambient({ on }: { on: boolean }) {
  return (
    <div aria-hidden className="pg-ambient" data-on={on || undefined}>
      {Array.from({ length: COUNT }, (_, i) => {
        const x = (i * 37 + 11) % 100; // spread across the width without clumping
        const dur = 22 + ((i * 7) % 13); // 22–34 s per pass
        const delay = -((i * 5.3) % dur); // already mid-flight on first paint
        const size = 0.7 + ((i * 3) % 5) / 10;
        return <span key={i} style={{ left: `${x}%`, animationDuration: `${dur}s`, animationDelay: `${delay}s`, "--s": size } as React.CSSProperties} />;
      })}
    </div>
  );
}

/**
 * A number that counts up to `value` when it changes (points, scores), about
 * 0.7 s with ease-out. Jumps straight there under reduced motion.
 */
export function useCountUp(value: number, ms = 700, from?: number) {
  const [shown, setShown] = useState(from ?? value);
  useEffect(() => {
    if (shown === value) return;
    if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(value); return; }
    const from = shown;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setShown(Math.round(from + (value - from) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step); // stops at k = 1
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- animate from what is on screen now
  }, [value, ms]);
  return shown;
}

/** `from` counts up on first show too (e.g. "+250" from 0); without it only changes animate. */
export function CountUp({ value, from, className = "" }: { value: number; from?: number; className?: string }) {
  return <span className={`pg-num ${className}`}>{useCountUp(value, 700, from)}</span>;
}

/** A small one-off burst of confetti dots around its parent (points won). */
export function Burst() {
  return (
    <span aria-hidden className="pg-burst">
      {Array.from({ length: 10 }, (_, i) => <i key={i} style={{ "--a": `${i * 36 + 8}deg`, animationDelay: `${(i % 3) * 40}ms` } as React.CSSProperties} />)}
    </span>
  );
}
