"use client";

import { useEffect, useRef, useState } from "react";
import { msLeft } from "@/lib/party/clock";
import { DEFAULT_RACE_TAPS } from "@/lib/party/engine/scoring";
import { Avatar, Fit } from "@/components/party/ui";
import { skinOf } from "@/lib/party/theme";
import { MyPoints, Waiting, activePlayers, submit, usePlayerMap, type GameProps } from "./common";

const SEND_EVERY_MS = 300;

export function RacePhone({ live, d, me }: GameProps) {
  const item = live.item;
  const ev = live.event;
  const target = live.round?.config.taps ?? DEFAULT_RACE_TAPS;
  const [taps, setTaps] = useState(0);
  const [done, setDone] = useState(false);
  const tapsRef = useRef(0);
  const sentRef = useRef(false);
  const lastSent = useRef(0);

  const finish = async (n: number) => {
    if (sentRef.current || !item) return;
    sentRef.current = true;
    setDone(true);
    live.send("tap", { p: me, i: item.id, n });
    try { await submit(item.id, "answer", { taps: n }); } catch { /* too late is fine */ }
  };

  // stream progress; auto-submit just before the deadline
  useEffect(() => {
    if (!item || ev?.phase !== "answer") return;
    const id = setInterval(() => {
      if (sentRef.current) return;
      if (tapsRef.current !== lastSent.current) {
        lastSent.current = tapsRef.current;
        live.send("tap", { p: me, i: item.id, n: tapsRef.current });
      }
      const left = msLeft(ev.phase_deadline);
      if (left !== null && left < 900 && tapsRef.current > 0) void finish(tapsRef.current);
    }, SEND_EVERY_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item, ev?.phase, ev?.phase_deadline]);

  if (!item || !ev) return null;
  if (ev.phase === "reveal") {
    const place = me ? ev.state.reveal?.order?.indexOf(me) ?? -1 : -1;
    const n = me ? ev.state.reveal?.counts?.[me] ?? tapsRef.current : 0;
    return (
      <div className="flex flex-col items-center gap-3">
        {place >= 0 && <div className="pg-title text-5xl">{["🥇", "🥈", "🥉"][place] ?? `#${place + 1}`}</div>}
        <div className="text-lg text-pg-muted tabular-nums">{n} / {target}</div>
        <MyPoints live={live} d={d} me={me} />
      </div>
    );
  }
  const already = live.mine.some((s) => s.phase === "answer");
  if (done || already) {
    return <div className="pg-pop flex flex-col items-center gap-3"><Fit max={44} min={22} className="pg-title w-full text-center">{d.finished}</Fit><Waiting text={d.waitingOthers} /></div>;
  }
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <div className="h-4 w-full overflow-hidden rounded-full bg-black/30">
        <div className="h-full bg-pg-accent2 transition-[width]" style={{ width: `${(taps / target) * 100}%` }} />
      </div>
      <button
        className="pg-answer pg-answer-0 aspect-square w-full max-w-xs select-none flex-col justify-center text-center text-3xl"
        style={{ touchAction: "manipulation" }}
        onPointerDown={(e) => {
          e.preventDefault();
          const n = tapsRef.current + 1;
          tapsRef.current = n;
          setTaps(n);
          if (navigator.vibrate) navigator.vibrate(8);
          if (n >= target) void finish(n);
        }}
      >
        <span className="text-6xl">{skinOf(ev.theme).racer}</span><br />{d.tapFast}
      </button>
      <div className="text-2xl font-bold tabular-nums">{taps} / {target}</div>
    </div>
  );
}

export function RaceTv({ live }: GameProps) {
  const item = live.item;
  const ev = live.event;
  const byId = usePlayerMap(live.players);
  const target = live.round?.config.taps ?? DEFAULT_RACE_TAPS;
  const [progress, setProgress] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!item) return;
    return live.on("tap", (m) => {
      if (m.i !== item.id) return;
      setProgress((cur) => ({ ...cur, [String(m.p)]: Math.max(cur[String(m.p)] ?? 0, Number(m.n)) }));
    });
  }, [live, item]);

  if (!item || !ev) return null;
  const reveal = ev.phase === "reveal" ? ev.state.reveal : undefined;
  const lanes = activePlayers(live.players);
  const skin = skinOf(ev.theme);
  // one lane per player: past 6 they get thinner (by screen height) instead of
  // the whole race being scaled down to half size
  const dense = lanes.length > 6;
  const laneH = dense ? `clamp(2.5rem, calc((100dvh - 21rem) / ${lanes.length}), 4rem)` : undefined;
  return (
    <div className={`flex w-full max-w-7xl flex-col ${dense ? "gap-1" : "gap-2"}`}>
      {item.content.label && <Fit as="h2" max={56} min={26} maxHeight={dense ? 90 : 140} className={`${dense ? "mb-2" : "mb-4"} w-full text-center font-bold`}>{item.content.label}</Fit>}
      {lanes.map((p) => {
        const n = reveal?.counts?.[p.user_id] ?? progress[p.user_id] ?? 0;
        const pct = Math.min(1, n / target);
        const place = reveal?.order?.indexOf(p.user_id) ?? -1;
        return (
          // the name has its own column: on the track the racer starts on top of it
          <div key={p.user_id} className="grid grid-cols-[12rem_minmax(0,1fr)] items-center gap-4">
            <span className="truncate text-right text-2xl font-bold">{p.display_name}</span>
            <div className={`pg-lane relative flex items-center ${dense ? "" : "h-16"}`} style={{ height: laneH }}>
              <span className={`absolute right-3 ${dense ? "text-3xl" : "text-4xl"}`}>{skin.finish}</span>
              <div className="pg-lane-fill absolute inset-y-0 left-0 transition-[width] duration-300" style={{ width: `${pct * 100}%` }} />
              <div className="absolute flex items-center gap-1 transition-[left] duration-300 ease-out" style={{ left: `calc(${pct * 88}% + 4px)` }}>
                <span className={dense ? "text-4xl" : "text-5xl"} style={{ transform: "scaleX(-1)" }}>{skin.racer}</span>
                <Avatar kind={p.avatar_kind} value={p.avatar} size={dense ? 32 : 40} />
                {place >= 0 && place < 3 && <span className={dense ? "text-3xl" : "text-4xl"}>{["🥇", "🥈", "🥉"][place]}</span>}
              </div>
            </div>
          </div>
        );
      })}
      {reveal && reveal.order && reveal.order.length > 0 && (
        <Fit max={56} min={24} className={`pg-title pg-pop ${dense ? "mt-3" : "mt-6"} w-full text-center`}>{byId.get(reveal.order[0])?.display_name}</Fit>
      )}
    </div>
  );
}
