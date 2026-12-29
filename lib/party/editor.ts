import { normText } from "./engine/scoring";
import type { GameKind, ItemContent, ItemSecret } from "./types";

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
