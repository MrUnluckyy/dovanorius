"use client";

import { Fit } from "@/components/party/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { sb } from "@/lib/party/supabase";
import type { Live } from "@/lib/party/live";
import type { T } from "@/lib/party/i18n";
import { Chip, MyPoints, usePlayerMap, type GameProps } from "./common";
import { GuessForm, GuessOutcome } from "./guess";
import { SolvedNote } from "./emoji";

type Stroke = { s: string; c: string; w: number; p: number[] }; // p = flat [x,y,x,y…] in 0..1
const COLORS = ["#1b1b1b", "#e03b3b", "#2e9d5b", "#2f7dd1", "#e8a317", "#8a4fff", "#ffffff"];
const ASPECT = 4 / 3;

function paint(ctx: CanvasRenderingContext2D, w: number, h: number, strokes: Iterable<Stroke>) {
  ctx.fillStyle = "#fffdf7";
  ctx.fillRect(0, 0, w, h);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const st of strokes) {
    ctx.strokeStyle = st.c;
    ctx.lineWidth = st.w * w;
    ctx.beginPath();
    for (let i = 0; i < st.p.length; i += 2) {
      const x = st.p[i] * w, y = st.p[i + 1] * h;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    if (st.p.length === 2) ctx.lineTo(st.p[0] * w + 0.1, st.p[1] * h);
    ctx.stroke();
  }
}

/** Live drawing surface. Drawer streams strokes over client broadcast; viewers render them. */
function Board({ live, itemId, editable, d }: { live: Live; itemId: string; editable: boolean; d: T }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokes = useRef(new Map<string, Stroke>());
  const pending = useRef(new Map<string, number[]>());
  const current = useRef<Stroke | null>(null);
  const [color, setColor] = useState(COLORS[0]);
  const [width, setWidth] = useState(0.012);
  const [count, setCount] = useState(0);
  const [clearArmed, setClearArmed] = useState(false);
  useEffect(() => {
    if (!clearArmed) return;
    const t = setTimeout(() => setClearArmed(false), 3000);
    return () => clearTimeout(t);
  }, [clearArmed]);

  const redraw = useCallback(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint(ctx, cv.clientWidth, cv.clientHeight, strokes.current.values());
  }, []);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const fit = () => {
      const dpr = window.devicePixelRatio || 1;
      cv.width = cv.clientWidth * dpr;
      cv.height = cv.clientHeight * dpr;
      redraw();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [redraw]);

  // network
  useEffect(() => {
    const offs: (() => void)[] = [];
    if (editable) {
      offs.push(live.on("draw_sync_req", (m) => {
        if (m.i !== itemId) return;
        live.send("draw_sync", { i: itemId, strokes: [...strokes.current.values()] });
      }));
      const flush = setInterval(() => {
        for (const [s, p] of pending.current) {
          const st = strokes.current.get(s);
          if (st && p.length) live.send("stroke", { i: itemId, s, c: st.c, w: st.w, p });
        }
        pending.current.clear();
      }, 70);
      offs.push(() => clearInterval(flush));
    } else {
      offs.push(live.on("stroke", (m) => {
        if (m.i !== itemId) return;
        const s = String(m.s);
        const st = strokes.current.get(s) ?? { s, c: String(m.c), w: Number(m.w), p: [] };
        st.p.push(...(m.p as number[]));
        strokes.current.set(s, st);
        redraw();
      }));
      offs.push(live.on("draw_sync", (m) => {
        if (m.i !== itemId) return;
        strokes.current = new Map((m.strokes as Stroke[]).map((s) => [s.s, s]));
        redraw();
      }));
      live.send("draw_sync_req", { i: itemId });
    }
    offs.push(live.on("undo", (m) => {
      if (m.i !== itemId || editable) return;
      strokes.current.delete(String(m.s));
      redraw();
    }));
    offs.push(live.on("clear", (m) => {
      if (m.i !== itemId || editable) return;
      strokes.current.clear();
      redraw();
    }));
    return () => offs.forEach((f) => f());
  }, [live, itemId, editable, redraw]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * 1000) / 1000, Math.round(((e.clientY - r.top) / r.height) * 1000) / 1000];
  };

  return (
    <div className="flex w-full flex-col gap-3">
      <canvas ref={canvasRef}
        className="pg-canvas w-full touch-none"
        style={{ aspectRatio: ASPECT }}
        onPointerDown={editable ? (e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const st: Stroke = { s: Math.random().toString(36).slice(2, 8), c: color, w: width, p: point(e) };
          current.current = st;
          strokes.current.set(st.s, st);
          pending.current.set(st.s, [...st.p]);
          setCount(strokes.current.size);
          setClearArmed(false);
          redraw();
        } : undefined}
        onPointerMove={editable ? (e) => {
          const st = current.current;
          if (!st) return;
          const p = point(e);
          st.p.push(...p);
          (pending.current.get(st.s) ?? pending.current.set(st.s, []).get(st.s)!).push(...p);
          redraw();
        } : undefined}
        onPointerUp={editable ? () => { current.current = null; } : undefined}
      />
      {editable && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {COLORS.map((c, i) => (
            <button key={c} type="button" aria-label={d.drawColors[i]} aria-pressed={color === c} onClick={() => setColor(c)}
              className={`size-10 rounded-full border-2 ${color === c ? "scale-110 border-pg-accent2" : "border-white/20"}`} style={{ background: c }} />
          ))}
          {[0.006, 0.012, 0.03].map((w, i) => (
            <button key={w} type="button" aria-label={d.drawSizes[i]} aria-pressed={width === w} onClick={() => setWidth(w)}
              className={`flex size-10 items-center justify-center rounded-full ${width === w ? "bg-pg-accent2/40" : "bg-white/10"}`}>
              <span className="rounded-full bg-pg-ink" style={{ width: w * 600, height: w * 600 }} />
            </button>
          ))}
          <button type="button" className="pg-btn pg-btn-ghost py-2" aria-label={d.undo} title={d.undo} disabled={count === 0} onClick={() => {
            const last = [...strokes.current.keys()].pop();
            if (!last) return;
            strokes.current.delete(last);
            pending.current.delete(last);
            setCount(strokes.current.size);
            redraw();
            live.send("undo", { i: itemId, s: last });
          }}>↶</button>
          <button type="button" className={`pg-btn py-2 ${clearArmed ? "" : "pg-btn-ghost"}`} aria-label={d.clear} disabled={count === 0} onClick={() => {
            // a stray tap shouldn't wipe a whole drawing: the first tap asks
            if (!clearArmed) { setClearArmed(true); return; }
            setClearArmed(false);
            strokes.current.clear();
            pending.current.clear();
            setCount(0);
            redraw();
            live.send("clear", { i: itemId });
          }}>🧽{clearArmed ? ` ${d.clearConfirm}` : ""}</button>
        </div>
      )}
    </div>
  );
}

export function DrawPhone({ live, d, me }: GameProps) {
  const item = live.item;
  const ev = live.event;
  const byId = usePlayerMap(live.players);
  const [word, setWord] = useState<string | null>(null);
  const [right, setRight] = useState(false);
  const isDrawer = !!me && ev?.state.drawer_id === me;
  const solvedBefore = !!me && live.solved.includes(me);

  useEffect(() => {
    if (!isDrawer || !item) return;
    void sb().rpc("party_my_draw_word", { p_item_id: item.id }).then(({ data }) => setWord((data as string | null) ?? null));
  }, [isDrawer, item]);

  if (!item || !ev) return null;
  if (ev.phase === "reveal") {
    return (
      <div className="flex flex-col items-center gap-4">
        <Fit max={32} min={18} className="w-full text-center font-bold">{String(ev.state.reveal?.answer ?? "")}</Fit>
        {!isDrawer && <GuessOutcome live={live} d={d} me={me} />}
        <MyPoints live={live} d={d} me={me} />
      </div>
    );
  }
  if (isDrawer) {
    return (
      <div className="flex w-full flex-col items-center gap-3">
        <div className="text-pg-muted">{d.yourDrawing}</div>
        <Fit max={34} min={18} className="w-full text-center font-bold">{word ?? "…"}</Fit>
        <Board live={live} itemId={item.id} editable d={d} />
      </div>
    );
  }
  const solved = right || solvedBefore || live.mine.some((s) => s.is_correct);
  return (
    <div className="flex w-full flex-col gap-3">
      <div className="flex items-center justify-center gap-2 text-pg-muted"><Chip p={byId.get(ev.state.drawer_id ?? "")} size={28} /> {d.drawingNow}</div>
      <Board live={live} itemId={item.id} editable={false} d={d} />
      {solved
        ? <SolvedNote live={live} d={d} me={me} />
        : <GuessForm live={live} d={d} itemId={item.id} onSolved={() => setRight(true)} />}
    </div>
  );
}

export function DrawTv({ live, d }: GameProps) {
  const item = live.item;
  const ev = live.event;
  const byId = usePlayerMap(live.players);
  if (!item || !ev) return null;
  const reveal = ev.phase === "reveal" ? ev.state.reveal : undefined;
  const solvers = reveal?.order ?? live.solved;
  return (
    <div className="grid w-full max-w-7xl grid-cols-[1fr_320px] items-start gap-8">
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3 text-3xl"><Chip p={byId.get(ev.state.drawer_id ?? "")} size={56} /> <span className="text-pg-muted">{d.drawingNow}</span></div>
        {/* bounded by the screen height, so the TV never has to scroll or shrink the whole page */}
        <div className="mx-auto w-full" style={{ maxWidth: `calc((100dvh - 22rem) * ${ASPECT})` }}>
          <Board live={live} itemId={item.id} editable={false} d={d} />
        </div>
      </div>
      <div className="flex flex-col gap-3">
        {reveal && <div className="pg-pop pg-card p-5"><Fit max={52} min={22} className="w-full text-center font-bold">{String(reveal.answer ?? "")}</Fit></div>}
        {solvers.map((p, i) => (
          <div key={p} className="pg-card pg-pop flex items-center gap-3 px-4 py-3 text-2xl">
            <span className="w-8 font-bold">{i + 1}.</span><Chip p={byId.get(p)} size={44} /><span className="ml-auto">✓</span>
          </div>
        ))}
      </div>
    </div>
  );
}
