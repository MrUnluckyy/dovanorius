"use client";

import { Fit } from "@/components/party/ui";
import { useState } from "react";
import { errorText } from "@/lib/party/i18n";
import { Chip, MyPoints, submit, usePlayerMap, type GameProps } from "./common";

/** The round is also used for words and lyric lines ("Užbaik eilutę"): size those as text, not as emoji. */
function isText(clue = "") {
  return /\p{L}{2}/u.test(clue) && (clue.includes(" ") || clue.length > 10);
}

export function EmojiPhone({ live, d, me }: GameProps) {
  const item = live.item;
  const ev = live.event;
  const [guess, setGuess] = useState("");
  const [result, setResult] = useState<"" | "wrong" | "right">("");
  const [err, setErr] = useState("");
  if (!item || !ev) return null;
  if (ev.phase === "reveal") {
    return (
      <div className="flex flex-col items-center gap-3">
        {isText(item.content.emojis)
          ? <Fit as="p" max={20} min={13} maxHeight={110} className="w-full text-center leading-snug">{item.content.emojis}</Fit>
          : <Fit max={48} min={24} maxHeight={110} className="w-full text-center leading-none">{item.content.emojis}</Fit>}
        <Fit max={32} min={18} className="w-full text-center font-bold">{String(ev.state.reveal?.answer ?? "")}</Fit>
        <MyPoints live={live} d={d} me={me} />
      </div>
    );
  }
  const solved = result === "right" || (!!me && live.solved.includes(me)) || live.mine.some((s) => s.is_correct);
  return (
    <div className="flex w-full flex-col items-center gap-5">
      {isText(item.content.emojis)
        ? <Fit as="p" max={22} min={13} maxHeight={170} className="w-full text-center font-semibold leading-snug">{item.content.emojis}</Fit>
        : <Fit max={64} min={28} maxHeight={170} className="w-full text-center leading-snug">{item.content.emojis}</Fit>}
      {item.content.hint && <div className="text-pg-muted">{item.content.hint}</div>}
      {solved ? (
        <div className="pg-pop text-3xl font-bold text-pg-good">{d.solvedIt}</div>
      ) : (
        <form className="flex w-full gap-2" onSubmit={async (e) => {
          e.preventDefault();
          const g = guess.trim();
          if (!g) return;
          setGuess("");
          try {
            const r = await submit(item.id, "answer", { text: g });
            setResult(r.is_correct ? "right" : "wrong");
            if (r.is_correct && navigator.vibrate) navigator.vibrate([30, 40, 30]);
          } catch (x) { setErr(errorText(d, x)); }
        }}>
          <input className="pg-input" value={guess} placeholder={d.typeAnswer} onChange={(e) => { setGuess(e.target.value); setResult(""); }} maxLength={80} autoFocus />
          <button className="pg-btn shrink-0 whitespace-nowrap">{d.submit}</button>
        </form>
      )}
      {result === "wrong" && <p className="text-pg-bad">{d.tryAgain}</p>}
      {err && <p className="text-pg-bad">{err}</p>}
    </div>
  );
}

export function EmojiTv({ live, d }: GameProps) {
  const item = live.item;
  const ev = live.event;
  const byId = usePlayerMap(live.players);
  if (!item || !ev) return null;
  const reveal = ev.phase === "reveal" ? ev.state.reveal : undefined;
  const solvers = reveal?.order ?? live.solved;
  return (
    <div className="flex w-full max-w-6xl flex-col items-center gap-10">
      {isText(item.content.emojis)
        ? <Fit as="h2" max={84} min={28} maxHeight={340} className="pg-pop w-full text-center font-bold leading-tight">{item.content.emojis}</Fit>
        : <Fit max={150} min={60} maxHeight={260} className="pg-pop w-full text-center leading-none">{item.content.emojis}</Fit>}
      {item.content.hint && <div className="text-3xl text-pg-muted">{item.content.hint}</div>}
      {reveal && <Fit max={72} min={30} className="pg-title pg-pop w-full text-center">{String(reveal.answer ?? "")}</Fit>}
      <div className="flex flex-wrap justify-center gap-3">
        {solvers.map((p, i) => (
          <div key={p} className="pg-card pg-pop flex items-center gap-3 px-4 py-2 text-2xl">
            <span className="font-bold">{i + 1}.</span><Chip p={byId.get(p)} size={40} />
          </div>
        ))}
      </div>
      {!reveal && solvers.length === 0 && <p className="text-2xl text-pg-muted">{d.games.emoji.rules}</p>}
    </div>
  );
}
