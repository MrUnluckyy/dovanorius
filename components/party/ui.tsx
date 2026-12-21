"use client";

import { createElement, useEffect, useLayoutEffect, useRef, useState } from "react";
import { publicUrl } from "@/lib/party/supabase";
import { msLeft } from "@/lib/party/clock";
import { skinOf } from "@/lib/party/theme";
import { Character } from "@/components/party/characters";
import { CountUp } from "@/components/party/Ambient";
import type { AvatarKind, LeaderRow, Theme } from "@/lib/party/types";

/** Root of every game screen: picks the skin (party.css styles everything under it). */
export function ThemeRoot({ theme, children, className = "" }: { theme?: Theme | null; children: React.ReactNode; className?: string }) {
  const skin = skinOf(theme);
  return (
    <div data-skin={skin.id} className={`pg-stage ${className}`}>
      <div aria-hidden className="pg-backdrop" />
      <div className="pg-content">{children}</div>
    </div>
  );
}

/**
 * Never scroll during a game: fills the space it is given and, if what is inside is
 * taller (or wider), scales it down until it fits. Text should already be sized by
 * <Fit>; this is the safety net for everything else (long options, small phones).
 * Transforms keep pointer maths right (draw uses getBoundingClientRect).
 */
export function ScaleToFit({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const outer = useRef<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement | null>(null);
  const [fit, setFit] = useState({ scale: 1, dy: 0 });
  useLayoutEffect(() => {
    const o = outer.current, i = inner.current;
    if (!o || !i) return;
    const measure = () => {
      const h = i.offsetHeight, w = i.scrollWidth;
      if (!h || !o.clientHeight) return;
      const scale = Math.min(1, o.clientHeight / h, o.clientWidth / Math.max(w, 1));
      // an overflowing grid item is start-aligned (safe alignment), so centre it ourselves
      const dy = scale < 1 ? (o.clientHeight - h * scale) / 2 : 0;
      setFit((cur) => (Math.abs(cur.scale - scale) < 0.005 && Math.abs(cur.dy - dy) < 1 ? cur : { scale, dy }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, []);
  const style: React.CSSProperties | undefined = fit.scale < 1
    ? { alignSelf: "start", transformOrigin: "top center", transform: `translateY(${fit.dy}px) scale(${fit.scale})` }
    : undefined;
  return (
    <div ref={outer} className={`pg-scale ${className}`}>
      <div ref={inner} className="pg-scale-inner" style={style}>{children}</div>
    </div>
  );
}

/**
 * The frame a game sits in. Dial-up '98 draws it as a Windows 95 window with a
 * title bar; the other skins only keep the body.
 */
export function Window({ title, urgent, children, className = "" }: { title?: string; urgent?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <section className={`pg-window ${className}`} data-urgent={urgent || undefined}>
      {title && (
        <div className="pg-window-title">
          <span className="truncate">{title}</span>
          <span aria-hidden className="pg-window-buttons"><span>_</span><span>□</span><span>×</span></span>
        </div>
      )}
      <div className="pg-window-body">{children}</div>
    </section>
  );
}

export function Avatar({ kind, value, size = 48, online, className = "" }: { kind: AvatarKind; value: string; size?: number; online?: boolean; className?: string }) {
  if (kind === "character") {
    // the sticker brings its own disc; no skin frame around it
    return (
      <span className={`pg-avatar pg-avatar-char ${className}`} style={{ width: size, height: size }} data-offline={online === false || undefined}>
        <Character id={value} size={size} blink={size >= 40} />
      </span>
    );
  }
  return (
    <span className={`pg-avatar ${className}`} style={{ width: size, height: size }}>
      {kind === "photo" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={publicUrl(value)} alt="" />
      ) : (
        <span style={{ fontSize: size * 0.62, lineHeight: 1 }}>{value}</span>
      )}
      {online === false && <span className="absolute inset-0 bg-white/55" />}
    </span>
  );
}

/** Re-render every `ms` (for countdowns). */
export function useTick(ms = 250) {
  const [, set] = useState(0);
  useEffect(() => {
    const id = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}

/**
 * The bar measures this phase's real length (started → deadline), so it starts full
 * and empties evenly; "+15 s" refills it a bit. `total` is only the fallback.
 */
export function Countdown({ deadline, total, started, big = false }: { deadline: string | null; total?: number; started?: string | null; big?: boolean }) {
  useTick(200);
  const left = msLeft(deadline);
  if (left === null) return null;
  const secs = Math.ceil(left / 1000);
  const span = started && deadline ? Date.parse(deadline) - Date.parse(started) : total ? total * 1000 : 0;
  const frac = span > 0 ? Math.max(0, Math.min(1, left / span)) : 1;
  const urgent = secs <= 5;
  return (
    <div className="flex w-full items-center gap-3" role="timer">
      <div className={`pg-progress flex-1 ${big ? "min-w-72" : ""}`} data-urgent={urgent || undefined}>
        <div className="pg-progress-fill" style={{ width: `${frac * 100}%` }} />
      </div>
      <span className={`pg-num shrink-0 text-right font-bold tabular-nums ${big ? "w-[2.2ch] text-5xl" : "w-[2.2ch] text-2xl"} ${urgent ? "pg-urgent" : ""}`}>
        {/* a new key each second re-runs the thump, only in the last five */}
        <span key={urgent ? secs : "calm"} className={urgent && secs > 0 ? "pg-thump" : undefined}>{secs}</span>
      </span>
    </div>
  );
}

export function Leaderboard({ rows, highlight, limit = 12, big = false, online }: { rows: LeaderRow[]; highlight?: string | null; limit?: number; big?: boolean; online?: Set<string> }) {
  const max = Math.max(1, ...rows.map((r) => r.points));
  const shown = rows.slice(0, limit);
  // a big board with many players reads down two columns instead of running off the TV
  const twoCols = big && shown.length > 6;
  return (
    <ol className={twoCols ? "grid w-full grid-flow-col gap-x-6 gap-y-2" : "flex w-full flex-col gap-2"}
      style={twoCols ? { gridTemplateRows: `repeat(${Math.ceil(shown.length / 2)}, auto)` } : undefined}>
      {shown.map((r, i) => (
        <li key={r.user_id} className={`pg-card pg-rise flex items-center gap-4 ${big ? "px-5 py-3" : "px-3 py-2"} ${r.user_id === highlight ? "ring-4 ring-pg-accent" : ""}`} style={{ animationDelay: `${i * 70}ms` }}>
          <span className={`pg-num min-w-10 shrink-0 whitespace-nowrap text-center font-bold ${big ? "text-4xl" : "text-xl"}`}>{r.rank}</span>
          <Avatar kind={r.avatar_kind} value={r.avatar} size={big ? 60 : 36} online={online ? online.has(r.user_id) : undefined} />
          <div className="min-w-0 flex-1">
            <div className={`truncate font-bold ${big ? "text-3xl" : "text-lg"}`}>{r.display_name}</div>
            {big && <div className="pg-progress mt-2" style={{ height: 10 }}><div className="pg-progress-fill" style={{ width: `${(r.points / max) * 100}%` }} /></div>}
          </div>
          <CountUp value={r.points} className={`font-bold ${big ? "text-5xl" : "text-2xl"}`} />
        </li>
      ))}
    </ol>
  );
}

export function Centered({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-5 p-6 text-center ${className}`}>{children}</div>;
}

/** Loading state that fits every skin. */
export function Loading() {
  return <Centered><div className="pg-progress w-48"><div className="pg-progress-fill" style={{ width: "60%" }} /></div></Centered>;
}

/**
 * Text that always fits its box: the largest font size (between min and max px)
 * at which no word overflows the width and the block stays under maxHeight.
 * Re-fits when the text or the box size changes. Words are never broken.
 */
export function Fit({ children, max, min = 14, maxHeight, as = "div", className = "", style }: {
  children: React.ReactNode; max: number; min?: number; maxHeight?: number;
  as?: "div" | "h1" | "h2" | "p" | "span"; className?: string; style?: React.CSSProperties;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [size, setSize] = useState(max);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const fits = (px: number) => {
        el.style.fontSize = `${px}px`;
        return el.scrollWidth <= el.clientWidth + 1 && (!maxHeight || el.scrollHeight <= maxHeight + 1);
      };
      let lo = min, hi = max, best = min;
      if (fits(max)) best = max;
      else {
        while (hi - lo > 1) {
          const mid = Math.floor((lo + hi) / 2);
          if (fits(mid)) { best = mid; lo = mid; } else hi = mid;
        }
      }
      el.style.fontSize = `${best}px`;
      setSize(best);
    };
    fit();
    const ro = new ResizeObserver(fit);
    if (el.parentElement) ro.observe(el.parentElement);
    return () => ro.disconnect();
  }, [children, max, min, maxHeight]);
  // "90-ųjų" must not break at its hyphen: use a non-breaking one inside words
  // and a short last word ("Kalėdos '98") stays with the one before instead of sitting alone on a line
  // (a no-wrap span, not U+00A0: display fonts without that glyph fall back to a much wider space)
  let content: React.ReactNode = children;
  if (typeof children === "string") {
    const text = children.replace(/(\p{L}|\d)-(?=\p{L}|\d)/gu, "$1\u2011");
    const m = /^([\s\S]*\s)?(\S+ \S{1,3})$/u.exec(text);
    content = m ? <>{m[1] ?? ""}<span className="whitespace-nowrap">{m[2]}</span></> : text;
  }
  return createElement(as, {
    ref, className: `pg-fit ${className}`,
    style: { fontSize: size, overflowWrap: "normal", wordBreak: "normal", minWidth: 0, maxWidth: "100%", ...style },
  }, content);
}
