import { DEFAULT_SECONDS, DEFAULT_VOTE_SECONDS, HAS_VOTE_PHASE, normText } from "./engine/scoring";
import type { GameKind, ItemContent, ItemSecret, RoundConfig } from "./types";

/** "Varpelis, varpeliai" → ["Varpelis", "varpeliai"]. A semicolon works too. */
export function parseAnswers(text: string): string[] {
  return text.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
}

export const joinAnswers = (xs?: string[]) => (xs ?? []).join(", ");

/**
 * What the answers field shows. The typed text stays exactly as typed for as long as it
 * means the same list: rebuilding it from the list on every key ate a trailing comma or
 * space the moment it was typed. A list changed from outside wins over the old text.
 */
export function answersText(draft: string | null, value?: string[]): string {
  const list = value ?? [];
  if (draft === null) return joinAnswers(list);
  const typed = parseAnswers(draft);
  return typed.length === list.length && typed.every((t, i) => t === list[i]) ? draft : joinAnswers(list);
}

export type ItemProblem = "question" | "options" | "correct" | "answer" | "answers" | "emojis" | "prompt" | "song";

/** Why a question can't be played yet (it can still be saved half-done), or null when it's ready. */
export function itemProblem(game: GameKind, { content: c, secret: s }: { content: ItemContent; secret: ItemSecret }): ItemProblem | null {
  const blank = (x: unknown) => !String(x ?? "").trim();
  switch (game) {
    case "quiz":
    case "song": {
      if (game === "quiz" && blank(c.question)) return "question";
      if (game === "song" && blank(c.youtube) && blank(c.audio_url)) return "song";
      const opts = c.options ?? [];
      if (opts.length < 2 || opts.some(blank)) return "options";
      return s.correct === undefined || !(s.correct in opts) ? "correct" : null;
    }
    case "estimate":
      if (blank(c.question)) return "question";
      return blank(s.answer) || !Number.isFinite(Number(s.answer)) ? "answer" : null;
    case "bluff":
      if (blank(c.question)) return "question";
      return blank(s.answer) ? "answer" : null;
    case "emoji":
    case "draw":
      if (game === "emoji" && blank(c.emojis)) return "emojis";
      // an answer without a single letter or digit can never be matched
      return (s.answers ?? []).some((a) => normText(a)) ? null : "answers";
    case "most_likely":
    case "photo":
      return blank(c.prompt) ? "prompt" : null;
    case "race":
      return null;
  }
}

type AnyItem = { content: ItemContent; secret?: ItemSecret };

/** One line that tells questions apart while they're collapsed: what is asked, and the right answer. */
export function itemSummary(game: GameKind, { content: c, secret: s = {} }: AnyItem): { text: string; answer: string } {
  const str = (x: unknown) => String(x ?? "").trim();
  switch (game) {
    case "quiz": return { text: str(c.question), answer: str(c.options?.[s.correct ?? -1]) };
    // the song's name says more than its link
    case "song": { const name = str(c.options?.[s.correct ?? -1]); return { text: name || str(c.question) || str(c.youtube), answer: "" }; }
    case "estimate": return { text: str(c.question), answer: [str(s.answer), str(c.unit)].filter(Boolean).join(" ") };
    case "bluff": return { text: str(c.question), answer: str(s.answer) };
    case "emoji": return { text: str(c.emojis), answer: str(s.answers?.[0]) };
    case "draw": return { text: str(s.answers?.[0]), answer: "" };
    case "race": return { text: str(c.label), answer: "" };
    case "most_likely":
    case "photo": return { text: str(c.prompt), answer: "" };
  }
}

/** Seconds around each question that no timer shows: the reveal and the talk about it. */
const REVEAL_S = 12;
/** Round intro and round results. */
const ROUND_S = 30;

/** What an evening adds up to. Turned-off rounds aren't played, so they don't count. */
export function programCounts(rounds: { game: GameKind; config?: RoundConfig; items: unknown[] }[]) {
  const on = rounds.filter((r) => !r.config?.disabled);
  const seconds = on.reduce((sum, { game, config, items }) => {
    const each = (config?.seconds ?? DEFAULT_SECONDS[game]) + (HAS_VOTE_PHASE[game] ? config?.vote_seconds ?? DEFAULT_VOTE_SECONDS : 0) + REVEAL_S;
    return sum + ROUND_S + items.length * each;
  }, 0);
  return { rounds: on.length, questions: on.reduce((n, r) => n + r.items.length, 0), minutes: Math.ceil(seconds / 60) };
}

/** Things to fix before playing: unfinished questions, and rounds with none. */
export function programProblems(rounds: { game: GameKind; config?: RoundConfig; items: { content: ItemContent; secret: ItemSecret }[] }[]): number {
  return rounds.filter((r) => !r.config?.disabled)
    .reduce((n, r) => n + (r.items.length ? r.items.filter((it) => itemProblem(r.game, it)).length : 1), 0);
}

/** Take the last option away. If it was the right one, nothing is marked: guessing another would be a wrong answer. */
export function dropLastOption<I extends { content: ItemContent; secret: ItemSecret }>(it: I): I {
  const options = (it.content.options ?? []).slice(0, -1);
  const secret = { ...it.secret };
  if (secret.correct !== undefined && secret.correct >= options.length) delete secret.correct;
  return { ...it, content: { ...it.content, options }, secret };
}
