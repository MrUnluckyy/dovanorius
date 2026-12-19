"use client";

import { Fit } from "@/components/party/ui";
import { useState } from "react";
import { errorText } from "@/lib/party/i18n";
import { bluffDisplay, normText } from "@/lib/party/engine/scoring";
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
              {bluffDisplay(o.text)} {own && <span className="text-sm text-pg-muted">({d.yourFake})</span>}
            </button>
          );
        })}
        </div>
        {msg && <p className="text-pg-bad">{msg}</p>}
      </div>
    );
  }
  const reveal = ev.phase === "reveal" ? ev.state.reveal : undefined;
  if (!reveal) return <MyPoints live={live} d={d} me={me} />;
  // your own story of this question: the truth, whether you got it, who believed you
  const opts = ev.state.options ?? [];
  const truthText = opts.find((o) => o.id === reveal.truth_id)?.text ?? String(reveal.answer ?? "");
  const myPick = me ? reveal.picks?.[me] : undefined;
  const mine = me ? opts.find((o) => (reveal.authors?.[o.id] ?? []).includes(me)) : undefined;
  const believers = mine ? (reveal.fooled?.[mine.id] ?? []).filter((u) => u !== me) : [];
  const fooledBy = myPick && myPick !== reveal.truth_id ? (reveal.authors?.[myPick] ?? []) : [];
  const byId = new Map(live.players.map((p) => [p.user_id, p]));
  const names = (ids: string[]) => ids.map((u) => byId.get(u)?.display_name).filter(Boolean).join(", ");
  return (
    <div className="flex w-full flex-col items-center gap-3 text-center">
      <span className="pg-bluff-badge">✓ {d.truth}</span>
      <Fit max={34} min={18} maxHeight={90} className="pg-title w-full text-center">{bluffDisplay(truthText)}</Fit>
      {myPick && (
        <p className="text-lg font-semibold">
          {myPick === reveal.truth_id ? `🎯 ${d.bluffYouGuessed}` : `🙈 ${d.bluffYouWereFooled.replace("{names}", names(fooledBy) || "?")}`}
        </p>
      )}
      {mine && (
        <p className="text-lg">{believers.length ? `😈 ${d.bluffYouFooled.replace("{names}", names(believers))}` : d.bluffNobodyBelievedYou}</p>
      )}
      <MyPoints live={live} d={d} me={me} />
    </div>
  );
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
  const chip = many ? 28 : 32;
  // the lie that fooled the most people, for the closing line
  const best = reveal && ordered.filter((o) => o.id !== reveal.truth_id && (reveal.fooled?.[o.id]?.length ?? 0) > 0).at(-1);
  const step = options.length > 6 ? 450 : 700;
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
              <div key={o.id} data-truth={truth || undefined}
                className={`pg-card pg-rise pg-bluff-card flex flex-col ${many ? "gap-2 px-4 py-3" : "gap-3 p-5"} ${truth ? "pg-bluff-truth col-span-full items-center text-center" : ""}`}
                style={{ animationDelay: reveal ? `${(truth ? i + 1 : i) * step}ms` : `${i * 80}ms` }}>
                {truth ? (
                  <div className="flex items-center justify-center gap-4">
                    <span className="pg-bluff-badge shrink-0 text-xl">✓ {d.truth}</span>
                    <span className="pg-title text-5xl">{bluffDisplay(o.text)}</span>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <Fit max={many ? 30 : 36} min={18} maxHeight={many ? 70 : 110} className="font-semibold">{bluffDisplay(o.text)}</Fit>
                    {reveal && (
                      <span className="flex shrink-0 flex-col items-end gap-1" title={d.bluffWroteIt}>
                        {authors.map((a) => <Chip key={a} p={byId.get(a)} size={chip} />)}
                      </span>
                    )}
                  </div>
                )}
                {reveal && (truth ? (
                  <Line label={voters.length ? d.bluffGuessed : d.bluffNobodyGuessed} ids={voters} byId={byId} size={chip} center />
                ) : (
                  <Line label={voters.length ? d.bluffFooled : d.bluffNobodyFooled} ids={voters} byId={byId} size={chip} strong={voters.length > 0} />
                ))}
              </div>
            );
          })}
        </div>
      )}
      {best && reveal && (
        <p className="pg-pop text-center text-2xl font-bold" style={{ animationDelay: `${(ordered.length + 1) * step}ms` }}>
          🏆 {d.bluffBest}: {(reveal.authors?.[best.id] ?? []).map((a) => byId.get(a)?.display_name).filter(Boolean).join(", ")}
          {" "}({d.bluffFooledCount.replace("{n}", String(reveal.fooled?.[best.id]?.length ?? 0))})
        </p>
      )}
      {ev.phase === "vote" && <AnsweredBar live={live} d={d} />}
    </div>
  );
}

/** "Melavo: [Ona]" / "Patikėjo: [Jonas] [Rūta]" with names, so who fooled whom reads at a glance. */
function Line({ label, ids, byId, size, strong = false, center = false }: { label: string; ids: string[]; byId: ReturnType<typeof usePlayerMap>; size: number; strong?: boolean; center?: boolean }) {
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${center ? "justify-center" : ""} ${size < 30 ? "text-base" : "text-lg"}`}>
      <span className={strong ? "font-bold" : "opacity-75"}>{label}{ids.length ? ":" : ""}</span>
      {ids.map((id) => <Chip key={id} p={byId.get(id)} size={size} />)}
    </div>
  );
}
