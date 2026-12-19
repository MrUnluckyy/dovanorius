"use client";

import { Fit } from "@/components/party/ui";
import { useState } from "react";
import { errorText } from "@/lib/party/i18n";
import { normText } from "@/lib/party/engine/scoring";
import { AnsweredBar, Chip, MyPoints, Waiting, submit, usePlayerMap, type GameProps } from "./common";

export function BluffPhone({ live, d, me }: GameProps) {
  const item = live.item;
  const ev = live.event;
  const myFake = live.mine.find((s) => s.phase === "answer")?.payload.text as string | undefined;
  const myVote = live.mine.find((s) => s.phase === "vote")?.payload.option_id as string | undefined;
  const [text, setText] = useState("");
  const [sent, setSent] = useState<string | undefined>();
  const [voted, setVoted] = useState<string | undefined>();
  const [msg, setMsg] = useState("");
  if (!item || !ev) return null;
  const fake = sent ?? myFake;

  if (ev.phase === "answer") {
    if (fake) return <Waiting text={d.waitingOthers} />;
    return (
      <form className="flex w-full flex-col gap-4" onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim()) return;
        try {
          const r = await submit(item.id, "answer", { text: text.trim() });
          if (!r.ok && r.reason === "matches_truth") setMsg(d.tooClose);
          else setSent(text.trim());
        } catch (err) { setMsg(errorText(d, err)); }
      }}>
        <p className="text-lg font-semibold leading-snug">{item.content.question}</p>
        <label className="pg-label">{d.writeFake}</label>
        <input className="pg-input" maxLength={80} value={text} onChange={(e) => { setText(e.target.value); setMsg(""); }} autoFocus />
        {msg && <p className="text-pg-accent2">{msg}</p>}
        <button className="pg-btn" disabled={!text.trim()}>{d.submit}</button>
      </form>
    );
  }
  if (ev.phase === "vote") {
    const vote = voted ?? myVote;
    if (vote) return <Waiting text={d.waitingOthers} />;
    const opts = ev.state.options ?? [];
    // a big group means up to one option per player: two columns keep them all on screen
    const many = opts.length > 6;
    return (
      <div className="flex w-full flex-col gap-3">
        <p className="text-lg font-semibold">{d.pickTruth}</p>
        <div className={many ? "grid grid-cols-2 gap-2" : "flex flex-col gap-3"}>
        {opts.map((o) => {
          const own = fake !== undefined && normText(o.text) === normText(fake);
          return (
            <button key={o.id} disabled={own} className={`pg-card text-left font-semibold leading-snug active:scale-95 disabled:opacity-40 ${many ? "min-h-14 px-3 py-2 text-base" : "px-4 py-4 text-lg"}`}
              onClick={async () => {
                setVoted(o.id);
                try { await submit(item.id, "vote", { option_id: o.id }); } catch (e) { setVoted(undefined); setMsg(errorText(d, e)); }
              }}>
              {o.text} {own && <span className="text-sm text-pg-muted">({d.yourFake})</span>}
            </button>
          );
        })}
        </div>
        {msg && <p className="text-pg-bad">{msg}</p>}
      </div>
    );
  }
  return <MyPoints live={live} d={d} me={me} />;
}

export function BluffTv({ live, d }: GameProps) {
  const item = live.item;
  const ev = live.event;
  const byId = usePlayerMap(live.players);
  if (!item || !ev) return null;
  const reveal = ev.phase === "reveal" ? ev.state.reveal : undefined;
  const options = ev.state.options ?? [];
  // reveal order: fakes first (most fooled last), truth at the very end
  const ordered = reveal
    ? [...options].sort((a, b) => (a.id === reveal.truth_id ? 1 : b.id === reveal.truth_id ? -1 : (reveal.fooled?.[a.id]?.length ?? 0) - (reveal.fooled?.[b.id]?.length ?? 0)))
    : options;
  // up to one option per player: past 6, three columns and tighter cards
  const many = options.length > 6;
  return (
    <div className={`flex w-full max-w-6xl flex-col items-center ${many && ev.phase !== "answer" ? "gap-5" : "gap-8"}`}>
      <Fit as="h2" max={64} min={28} maxHeight={many && ev.phase !== "answer" ? 150 : 230} className="w-full text-center font-bold leading-tight">{item.content.question}</Fit>
      {ev.phase === "answer" && <AnsweredBar live={live} d={d} />}
      {ev.phase !== "answer" && (
        <div className={`grid w-full ${many ? "grid-cols-3 gap-3" : "grid-cols-2 gap-4"}`}>
          {ordered.map((o, i) => {
            const truth = reveal?.truth_id === o.id;
            const voters = reveal?.fooled?.[o.id] ?? [];
            const authors = reveal?.authors?.[o.id] ?? [];
            return (
              <div key={o.id} className={`pg-card pg-rise flex flex-col ${many ? "gap-2 px-4 py-3" : "gap-3 p-5"} ${truth ? "ring-4 ring-pg-good" : ""}`} style={{ animationDelay: reveal ? `${i * 900}ms` : `${i * 80}ms` }}>
                <Fit max={many ? 32 : 36} min={18} maxHeight={many ? 80 : 110} className="font-semibold">{o.text}</Fit>
                {reveal && (
                  <div className={`flex flex-wrap items-center ${many ? "gap-2 text-base" : "gap-3 text-lg"}`}>
                    {truth ? <span className="font-bold text-pg-good">✓ {d.truth}</span> : (
                      <span className="flex items-center gap-2 text-pg-muted">{authors.map((a) => <Chip key={a} p={byId.get(a)} size={many ? 28 : 32} />)} {voters.length > 0 && `${d.fooled}:`}</span>
                    )}
                    {voters.map((v) => <Chip key={v} p={byId.get(v)} size={many ? 28 : 32} label={false} />)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {ev.phase === "vote" && <AnsweredBar live={live} d={d} />}
    </div>
  );
}
