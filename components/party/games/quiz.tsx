"use client";

import { Fit } from "@/components/party/ui";
import { useState } from "react";
import { errorText } from "@/lib/party/i18n";
import { publicUrl } from "@/lib/party/supabase";
import { skinOf } from "@/lib/party/theme";
import { AnsweredBar, Chip, MyPoints, Waiting, submit, usePlayerMap, type GameProps } from "./common";

export function QuizPhone({ live, d, me }: GameProps) {
  const item = live.item;
  const ev = live.event;
  const mineChoice = live.mine.find((s) => s.phase === "answer")?.payload.choice as number | undefined;
  const [picked, setPicked] = useState<number | undefined>();
  const [err, setErr] = useState("");
  if (!item || !ev) return null;
  const marks = skinOf(ev.theme).answerMarks;
  const options = item.content.options ?? [];
  // after the reveal the scored result is the truth (a reloaded phone has no local pick)
  const revealed = ev.state.reveal?.picks?.[me ?? ""];
  const choice = picked ?? mineChoice ?? (revealed !== undefined ? Number(revealed) : undefined);

  if (ev.phase === "reveal") {
    const correct = ev.state.reveal?.correct;
    const right = choice === correct;
    return (
      <div className="flex w-full flex-col items-center gap-4">
        <Fit max={44} min={22} className="pg-title w-full text-center">{right ? d.correct : choice === undefined ? d.noAnswer : d.wrong}</Fit>
        {!right && choice !== undefined && (
          <div className="flex w-full flex-col gap-1">
            <span className="text-sm text-pg-muted">{d.yourAnswer}</span>
            <div className={`pg-answer pg-answer-${choice} w-full text-base leading-snug opacity-60 line-through`}>
              <span className="pg-answer-mark">{marks[choice]}</span>{options[choice]}
            </div>
          </div>
        )}
        {!right && correct !== undefined && (
          <div className="flex w-full flex-col gap-1">
            <span className="text-sm text-pg-muted">{d.rightAnswer}</span>
            <div className={`pg-answer pg-answer-${correct} w-full text-lg leading-snug`}>
              <span className="pg-answer-mark">{marks[correct]}</span>{options[correct]}
            </div>
          </div>
        )}
        <MyPoints live={live} d={d} me={me} />
      </div>
    );
  }
  if (choice !== undefined) {
    return (
      <div className="flex w-full flex-col items-center gap-5">
        <div className={`pg-answer pg-answer-${choice} pg-pop w-full text-lg leading-snug`}>
          <span className="pg-answer-mark">{marks[choice]}</span>{options[choice]}
        </div>
        <Waiting text={d.waitingOthers} />
      </div>
    );
  }
  return (
    <div className="flex w-full flex-col gap-4">
      <Fit as="p" max={20} min={14} maxHeight={130} className="w-full text-left font-bold leading-snug">{item.content.question || (live.round?.game === "song" ? d.whichSong : "")}</Fit>
      <div className="flex flex-col gap-3">
        {options.map((o, i) => (
          <button key={i} className={`pg-answer pg-answer-${i} min-h-14 text-left text-base leading-snug`}
            onClick={async () => {
              if (picked !== undefined) return;
              setPicked(i);
              if (navigator.vibrate) navigator.vibrate(15);
              try { await submit(item.id, "answer", { choice: i }); } catch (e) { setPicked(undefined); setErr(errorText(d, e)); }
            }}>
            <span className="pg-answer-mark">{marks[i]}</span>{o}
          </button>
        ))}
      </div>
      {err && <p className="pg-urgent">{err}</p>}
    </div>
  );
}

export function QuizTv({ live, d }: GameProps) {
  const item = live.item;
  const ev = live.event;
  const byId = usePlayerMap(live.players);
  if (!item || !ev) return null;
  const marks = skinOf(ev.theme).answerMarks;
  const options = item.content.options ?? [];
  const reveal = ev.phase === "reveal" ? ev.state.reveal : undefined;
  return (
    <div className="flex w-full flex-col items-center gap-8">
      <Fit as="h2" max={64} min={28} maxHeight={230} className="w-full text-center font-bold leading-tight">{item.content.question}</Fit>
      {item.content.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={publicUrl(item.content.image_url)} alt="" className="pg-sunken max-h-[30vh]" />
      )}
      <div className="grid w-full max-w-6xl grid-cols-2 gap-6">
        {options.map((o, i) => {
          const pickers = reveal ? Object.entries(reveal.picks ?? {}).filter(([, c]) => c === String(i)).map(([p]) => p) : [];
          const state = !reveal ? undefined : reveal.correct === i ? "right" : "dim";
          return (
            <div key={i} data-state={state} className={`pg-answer pg-answer-${i} min-h-28 min-w-0 transition-all duration-500`}>
              <span className="pg-answer-mark text-3xl" style={{ width: "3.6rem", height: "3.6rem" }}>{marks[i]}</span>
              <Fit max={40} min={18} maxHeight={120} className="flex-1 leading-tight">{o}</Fit>
              {reveal && (
                <span className="flex items-center gap-2">
                  <span className="flex -space-x-3">{pickers.slice(0, 7).map((p) => <Chip key={p} p={byId.get(p)} size={44} label={false} />)}</span>
                  <span className="pg-num text-4xl">{reveal.counts?.[i] ?? 0}</span>
                </span>
              )}
            </div>
          );
        })}
      </div>
      {!reveal && <AnsweredBar live={live} d={d} />}
    </div>
  );
}
