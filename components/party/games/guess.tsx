"use client";

import { useRef, useState } from "react";
import { errorText, type T } from "@/lib/party/i18n";
import type { Live } from "@/lib/party/live";
import { submit } from "./common";

export type GuessHint = "close" | "partial" | null;
type Tried = { text: string; hint: GuessHint };
type Feedback = { kind: "wrong" | "close" | "partial" | "repeat" | "error"; text: string; n: number };

/** Same folding as the server's party_norm, so "Kalėdos" and "kaledos" count as one try. */
export function normGuess(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "");
}

/**
 * Typed guesses for emoji and drawing rounds: guess until right.
 * A wrong guess says how wrong it was (close / part of it / no), the guesses you
 * already tried stay listed, and the keyboard stays open for the next one.
 */
export function GuessForm({ live, d, itemId, onSolved, align = "center" }: {
  live: Live; d: T; itemId: string; onSolved: () => void; align?: "center" | "start";
}) {
  const input = useRef<HTMLInputElement>(null);
  const [guess, setGuess] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [local, setLocal] = useState<Tried[]>([]);

  // after a reload the earlier tries come back from the server (no hints for those)
  const tried: Tried[] = [...local];
  for (const s of live.mine) {
    const text = s.phase === "answer" && !s.is_correct ? String(s.payload.text ?? "") : "";
    if (text && !tried.some((t) => normGuess(t.text) === normGuess(text))) tried.push({ text, hint: null });
  }

  const say = (kind: Feedback["kind"], text: string) => setFeedback((f) => ({ kind, text, n: (f?.n ?? 0) + 1 }));

  return (
    <div className={`flex w-full flex-col gap-3 ${align === "center" ? "items-center" : ""}`}>
      <form className="flex w-full gap-2" onSubmit={async (e) => {
        e.preventDefault();
        const g = guess.trim();
        if (!g || busy) return;
        // keep the keyboard up: iOS drops it when the focused input is disabled or re-rendered away
        input.current?.focus();
        if (tried.some((t) => normGuess(t.text) === normGuess(g))) {
          say("repeat", d.alreadyTried);
          setGuess("");
          return;
        }
        setBusy(true);
        setGuess("");
        try {
          const r = await submit(itemId, "answer", { text: g });
          if (r.is_correct) {
            if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
            onSolved();
            return;
          }
          const hint = (r as { hint?: GuessHint }).hint ?? null;
          setLocal((l) => [{ text: g, hint }, ...l]);
          if (navigator.vibrate) navigator.vibrate(hint ? 20 : 60);
          say(hint ?? "wrong", hint === "close" ? d.hintClose : hint === "partial" ? d.hintPartial : d.tryAgain);
        } catch (x) {
          if (String((x as { message?: string })?.message).includes("already_correct")) { onSolved(); return; }
          setGuess((cur) => cur || g);
          say("error", errorText(d, x));
        } finally {
          setBusy(false);
          input.current?.focus();
        }
      }}>
        <input ref={input} className="pg-input" value={guess} placeholder={d.typeAnswer} maxLength={80} autoFocus
          aria-label={d.typeAnswer} aria-describedby="pg-guess-feedback"
          autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="send"
          onChange={(e) => { setGuess(e.target.value); if (feedback?.kind === "repeat" || feedback?.kind === "error") setFeedback(null); }} />
        <button className="pg-btn shrink-0 whitespace-nowrap" disabled={busy || !guess.trim()} aria-busy={busy}>{busy ? "…" : d.submit}</button>
      </form>

      <p id="pg-guess-feedback" role="status" aria-live="polite" className="min-h-[1.75rem] text-center text-lg font-semibold text-pretty">
        {feedback && (
          <span key={feedback.n} data-kind={feedback.kind}
            className={`pg-guess-feedback inline-block ${feedback.kind === "close" || feedback.kind === "partial" ? "text-pg-accent2" : feedback.kind === "repeat" ? "text-pg-muted" : "pg-urgent"}`}>
            {feedback.kind === "close" ? "🔥 " : feedback.kind === "partial" ? "🧩 " : ""}{feedback.text}
          </span>
        )}
      </p>

      {tried.length > 0 && (
        <div className="flex w-full flex-col gap-1.5">
          <span className="text-center text-sm text-pg-muted">{d.yourGuesses} ({tried.length})</span>
          <ul className="flex flex-wrap justify-center gap-1.5">
            {tried.slice(0, 8).map((t) => (
              <li key={normGuess(t.text)} data-hint={t.hint ?? undefined}
                className={`pg-tried max-w-full truncate rounded-full px-3 py-1 text-sm ${t.hint ? "font-semibold" : "line-through opacity-60"}`}>
                {t.hint === "close" ? "🔥 " : t.hint === "partial" ? "🧩 " : ""}{t.text}
              </li>
            ))}
            {tried.length > 8 && <li className="px-2 py-1 text-sm text-pg-muted">+{tried.length - 8}</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

/** "You got it" / "You didn't get it this time" for the reveal of a guessing round. */
export function GuessOutcome({ live, d, me }: { live: Live; d: T; me?: string | null }) {
  const order = live.event?.state.reveal?.order ?? live.solved;
  const place = me ? order.indexOf(me) : -1;
  const tries = live.mine.filter((s) => s.phase === "answer").length;
  if (place >= 0) {
    return <p className="text-lg font-semibold text-pg-good">✓ {d.youSolvedPlace.replace("{place}", String(place + 1))}</p>;
  }
  return <p className="text-lg text-pg-muted">{tries > 0 ? d.notThisTime : d.noGuess}</p>;
}
