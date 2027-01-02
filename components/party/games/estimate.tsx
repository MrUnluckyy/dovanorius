"use client";

import { useState } from "react";
import { errorText } from "@/lib/party/i18n";
import { Avatar, Fit } from "@/components/party/ui";
import { AnsweredBar, Chip, MyPoints, Waiting, submit, usePlayerMap, type GameProps } from "./common";

const fmt = (n: number) => n.toLocaleString("lt-LT");

export function EstimatePhone({ live, d, me }: GameProps) {
  const item = live.item;
  const ev = live.event;
  const prev = live.mine.find((s) => s.phase === "answer")?.payload.value as number | undefined;
  const [value, setValue] = useState("");
  const [sent, setSent] = useState<number | undefined>();
  const [err, setErr] = useState("");
  if (!item || !ev) return null;
  const mineVal = sent ?? prev ?? ev.state.reveal?.guesses?.find((g) => g.user_id === me)?.value;
  if (ev.phase === "reveal") {
    return (
      <div className="flex flex-col items-center gap-3">
        <div className="text-pg-muted">{d.truth}</div>
        <div className="text-5xl font-bold tabular-nums">{fmt(Number(ev.state.reveal?.answer))} {item.content.unit}</div>
        {mineVal !== undefined
          ? <div className="text-lg text-pg-muted tabular-nums">{d.yourGuess}: <b>{fmt(mineVal)}</b> · {d.offBy} {fmt(Math.abs(mineVal - Number(ev.state.reveal?.answer)))}</div>
          : <div className="text-lg text-pg-muted">{d.noAnswer}</div>}
        <MyPoints live={live} d={d} me={me} />
      </div>
    );
  }
  const done = sent ?? prev;
  if (done !== undefined) {
    return (
      <div className="flex w-full flex-col items-center gap-3">
        <p className="text-center text-pg-muted text-pretty">{item.content.question}</p>
        <div className="pg-pop text-5xl font-bold tabular-nums">{fmt(done)} {item.content.unit}</div>
        <Waiting text={d.waitingOthers} />
      </div>
    );
  }
  return (
    <form className="flex w-full flex-col gap-4" onSubmit={async (e) => {
      e.preventDefault();
      const n = Number(value.replace(/\s/g, "").replace(",", "."));
      if (!value.trim() || !Number.isFinite(n)) { setErr(d.notANumber); return; }
      setErr("");
      setSent(n);
      try { await submit(item.id, "answer", { value: n }); } catch (x) { setSent(undefined); setErr(errorText(d, x)); }
    }}>
      <p className="text-lg font-semibold leading-snug text-pretty">{item.content.question}</p>
      <label className="pg-label" htmlFor="pg-estimate">{d.yourGuess}{item.content.unit ? ` (${item.content.unit})` : ""}</label>
      <input id="pg-estimate" className="pg-input text-center text-3xl tabular-nums" inputMode="decimal" enterKeyHint="send" autoComplete="off"
        value={value} onChange={(e) => { setValue(e.target.value); setErr(""); }} autoFocus aria-invalid={!!err || undefined} aria-describedby="pg-estimate-err" />
      <p id="pg-estimate-err" role="alert" className="pg-urgent min-h-[1.5rem] text-center">{err}</p>
      <button className="pg-btn" disabled={!value.trim()}>{d.submit}</button>
    </form>
  );
}

export function EstimateTv({ live, d }: GameProps) {
  const item = live.item;
  const ev = live.event;
  const byId = usePlayerMap(live.players);
  if (!item || !ev) return null;
  const reveal = ev.phase === "reveal" ? ev.state.reveal : undefined;
  const guesses = reveal?.guesses ?? [];
  const truth = Number(reveal?.answer);
  const values = [truth, ...guesses.map((g) => g.value)].filter(Number.isFinite);
  const lo = Math.min(...values), hi = Math.max(...values);
  const pos = (v: number) => (hi === lo ? 50 : ((v - lo) / (hi - lo)) * 100);
  return (
    <div className="flex w-full max-w-6xl flex-col items-center gap-[min(2.5rem,2.5dvh)]">
      <Fit as="h2" max={64} min={28} maxHeight={230} className="w-full text-center font-bold leading-tight">{item.content.question}</Fit>
      {!reveal && <AnsweredBar live={live} d={d} />}
      {reveal && (
        <>
          <div className="pg-pop text-[min(4.5rem,8dvh)] font-bold leading-none text-pg-accent2">{fmt(truth)} <span className="text-4xl">{item.content.unit}</span></div>
          <div className="relative mx-10 mt-14 h-2 w-full rounded-full bg-white/20">
            <div className="absolute -top-6 h-14 w-1 bg-pg-accent2" style={{ left: `${pos(truth)}%` }} />
            {guesses.map((g, i) => (
              <div key={g.user_id} className="pg-rise absolute -translate-x-1/2" style={{ left: `${pos(g.value)}%`, top: i % 2 ? 18 : -72, animationDelay: `${i * 120}ms` }}>
                <Avatar kind={byId.get(g.user_id)?.avatar_kind ?? "emoji"} value={byId.get(g.user_id)?.avatar ?? "?"} size={48} />
              </div>
            ))}
          </div>
          <ol className="mt-12 grid w-full grid-cols-2 gap-x-3 gap-y-[min(.75rem,1dvh)]">
            {guesses.slice(0, 8).map((g, i) => (
              <li key={g.user_id} className="pg-card flex items-center gap-3 px-4 py-[min(.75rem,.6dvh)] text-2xl">
                <span className="w-8 font-bold">{i + 1}.</span><Chip p={byId.get(g.user_id)} size={40} />
                <span className="ml-auto tabular-nums">{fmt(g.value)}</span>
                <span className="w-24 text-right font-bold tabular-nums text-pg-good">+{reveal.points[g.user_id] ?? 0}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
