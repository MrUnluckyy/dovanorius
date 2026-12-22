import { describe, it } from "node:test";
import assert from "node:assert/strict";

/** Minimal expect() over node:assert, so the cases read like the rest of lib/**.test.ts. */
function expect<T>(actual: T) {
  return {
    toEqual: (v: unknown) => assert.deepEqual(actual, v),
    toBe: (v: unknown) => assert.equal(actual, v),
    toHaveLength: (n: number) => assert.equal((actual as unknown as unknown[]).length, n),
    toMatchObject: (v: Record<string, unknown>) => {
      for (const [k, x] of Object.entries(v)) assert.deepEqual((actual as Record<string, unknown>)[k], x);
    },
  };
}
import { bluffDisplay, buildBluffOptions, normText, roundRanking, score, scrambleWord, type ScoreInput } from "./scoring";
import type { Submission } from "../types";

let id = 0;
const T0 = Date.parse("2026-12-24T18:00:00Z");
function sub(user_id: string, payload: Record<string, unknown>, atSec: number, extra: Partial<Submission> = {}): Submission {
  return {
    id: ++id, session_id: "e", item_id: "i", user_id, phase: "answer", attempt: 1, payload,
    is_correct: null, created_at: new Date(T0 + atSec * 1000).toISOString(), ...extra,
  };
}
const base = (over: Partial<ScoreInput>): ScoreInput => ({
  game: "quiz", secret: {}, config: {}, answers: [], votes: [],
  answerStartedAt: new Date(T0).toISOString(), players: ["a", "b", "c", "d"], ...over,
});

describe("score", () => {
  it("quiz: correct + speed bonus, wrong = 0, kicked ignored", () => {
    const r = score(base({
      secret: { correct: 1 }, config: { seconds: 20 },
      answers: [sub("a", { choice: 1 }, 0), sub("b", { choice: 1 }, 10), sub("c", { choice: 0 }, 1), sub("zz", { choice: 1 }, 0)],
    }));
    expect(r.reveal.points).toEqual({ a: 1000, b: 750 });
    expect(r.reveal.counts).toEqual({ 0: 1, 1: 2 });
  });

  it("song: scored exactly like the quiz (correct + speed)", () => {
    const r = score(base({
      game: "song", secret: { correct: 0 }, config: { seconds: 20 },
      answers: [sub("a", { choice: 0 }, 0), sub("b", { choice: 1 }, 2)],
    }));
    expect(r.reveal.points).toEqual({ a: 1000 });
  });

  it("most likely: majority voters get 300, ties all win", () => {
    const r = score(base({
      game: "most_likely",
      answers: [sub("a", { user_id: "b" }, 1), sub("b", { user_id: "c" }, 1), sub("c", { user_id: "b" }, 1), sub("d", { user_id: "c" }, 1)],
    }));
    expect(r.reveal.winners?.sort()).toEqual(["b", "c"]);
    expect(r.reveal.points).toEqual({ a: 300, b: 300, c: 300, d: 300 });
  });

  it("bluff: truth +1000, author +500 per fooled (not self)", () => {
    const r = score(base({
      game: "bluff",
      secret: { answer: "T", truth_id: "t", options: [{ id: "t", authors: [] }, { id: "x", authors: ["a", "b"] }] },
      votes: [sub("c", { option_id: "x" }, 1, { phase: "vote" }), sub("d", { option_id: "t" }, 1, { phase: "vote" }), sub("a", { option_id: "t" }, 1, { phase: "vote" })],
    }));
    expect(r.reveal.points).toEqual({ a: 1500, b: 500, d: 1000 });
  });

  it("emoji/draw: order of first correct; drawer +250 each", () => {
    const answers = [
      sub("b", { text: "x" }, 1, { is_correct: false }), sub("c", { text: "y" }, 2, { is_correct: true }),
      sub("b", { text: "y" }, 3, { is_correct: true }),
    ];
    expect(score(base({ game: "emoji", answers, secret: { answers: ["Y"] } })).reveal).toMatchObject({ order: ["c", "b"], points: { c: 1000, b: 800 }, answer: "Y" });
    expect(score(base({ game: "draw", answers, drawerId: "a" })).reveal.points).toEqual({ c: 1000, b: 800, a: 500 });
  });

  it("race: finishers by time, then by taps", () => {
    const r = score(base({
      game: "race", config: { taps: 50 },
      answers: [sub("a", { taps: 50 }, 9), sub("b", { taps: 50 }, 8), sub("c", { taps: 30 }, 29), sub("d", { taps: 41 }, 29)],
    }));
    expect(r.reveal.order).toEqual(["b", "a", "d", "c"]);
    expect(r.reveal.points).toEqual({ b: 1000, a: 700, d: 500, c: 300 });
  });

  it("estimate: closest wins, ties share, exact bonus", () => {
    const r = score(base({
      game: "estimate", secret: { answer: 100 },
      answers: [sub("a", { value: 100 }, 1), sub("b", { value: 90 }, 1), sub("c", { value: 110 }, 1), sub("d", { value: 300 }, 1)],
    }));
    expect(r.reveal.points).toEqual({ a: 1500, b: 700, c: 700, d: 300 });
  });

  it("photo: 200 per vote, no self votes", () => {
    const v = (p: string, t: string) => sub(p, { user_id: t }, 1, { phase: "vote" });
    const r = score(base({ game: "photo", votes: [v("a", "b"), v("c", "b"), v("b", "a"), v("d", "d")] }));
    expect(r.reveal.points).toEqual({ b: 400, a: 200 });
    expect(r.reveal.winners).toEqual(["b"]);
  });
});

describe("buildBluffOptions", () => {
  it("merges identical fakes, adds truth, hides authors from public options", () => {
    const answers = [sub("a", { text: "Elnias" }, 1), sub("b", { text: "elnias!" }, 2), sub("c", { text: "Ožys" }, 3)];
    const r = buildBluffOptions(answers, "Šiaudai");
    expect(r.options).toHaveLength(3);
    expect(r.options.every((o) => !("authors" in o))).toBe(true);
    expect(r.secretOptions.find((o) => o.id === r.truthId)?.authors).toEqual([]);
    expect(r.secretOptions.map((o) => o.authors.length).sort()).toEqual([0, 1, 2]);
  });
  it("shows every option in lower case so the truth doesn't stand out", () => {
    const answers = [sub("a", { text: "  Kojines. " }, 1), sub("b", { text: "ŠLUOTAS!" }, 2)];
    const r = buildBluffOptions(answers, "KFC");
    expect(r.options.map((o) => o.text).sort()).toEqual(["kfc", "kojines", "šluotas"]);
    expect(bluffDisplay("Kentucky   Fried Chicken")).toBe("kentucky fried chicken");
  });
});

it("normText mirrors SQL norm", () => {
  expect(normText("Šiaudų Ožys!")).toBe("siauduozys");
});

describe("roundRanking", () => {
  const row = (id: string, name: string, points: number) => ({ user_id: id, display_name: name, avatar_kind: "emoji" as const, avatar: "🦊", points, rank: 0 });
  it("ranks by this round's points only, ties share a place, players with none get 0", () => {
    const totals = [row("a", "Ona", 5000), row("b", "Jonas", 3000), row("c", "Rūta", 100), row("d", "Eglė", 0)];
    const scores = [{ user_id: "c", points: 800 }, { user_id: "c", points: 200 }, { user_id: "b", points: 1000 }, { user_id: "a", points: 300 }];
    const r = roundRanking(totals, scores);
    expect(r.map((x) => [x.display_name, x.points, x.rank])).toEqual([["Jonas", 1000, 1], ["Rūta", 1000, 1], ["Ona", 300, 3], ["Eglė", 0, 4]]);
  });
});

describe("scrambleWord", () => {
  const sorted = (s: string) => [...s].sort().join("");
  it("keeps every letter in capitals, shuffles each word on its own, never the word itself", () => {
    for (let n = 0; n < 200; n++) {
      const out = scrambleWord("Kalėdų Senelis");
      const [a, b] = out.split(" ");
      expect(sorted(a)).toBe(sorted("KALĖDŲ"));
      expect(sorted(b)).toBe(sorted("SENELIS"));
      expect(out === "KALĖDŲ SENELIS").toBe(false);
    }
  });
  it("leaves a word with one repeated letter alone and trims spaces", () => {
    expect(scrambleWord("  aaa ")).toBe("AAA");
    expect(scrambleWord("ab", () => 0.99)).toBe("BA");
  });
});

