import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { answersText, dropLastOption, itemProblem, itemSummary, parseAnswers, programCounts, programProblems } from "./editor";

/** Type into the field one key at a time, the way the editor wires it up. */
function type(text: string) {
  let shown = "", value: string[] = [];
  for (const ch of text) {
    const draft = shown + ch;
    value = parseAnswers(draft);
    shown = answersText(draft, value);
  }
  return { shown, value };
}

describe("answers field", () => {
  it("keeps commas and spaces while typing", () => {
    assert.deepEqual(type("Sniego senis, besmegenis, "), { shown: "Sniego senis, besmegenis, ", value: ["Sniego senis", "besmegenis"] });
    assert.equal(type("Kakava,").shown, "Kakava,");
  });
  it("follows a list changed from outside", () => {
    assert.equal(answersText("a, ", ["b", "c"]), "b, c");
    assert.equal(answersText(null, ["b", "c"]), "b, c");
  });
  it("splits pasted lists on commas, semicolons and lines", () => {
    assert.deepEqual(parseAnswers("a; b,,c\nd"), ["a", "b", "c", "d"]);
  });
});

describe("itemProblem", () => {
  it("finds what's missing", () => {
    assert.equal(itemProblem("quiz", { content: { question: "?", options: ["a", ""] }, secret: { correct: 0 } }), "options");
    assert.equal(itemProblem("quiz", { content: { question: "?", options: ["a", "b"] }, secret: { correct: 3 } }), "correct");
    assert.equal(itemProblem("emoji", { content: { emojis: "🎄" }, secret: { answers: [] } }), "answers");
    assert.equal(itemProblem("estimate", { content: { question: "?" }, secret: {} }), "answer");
  });
  it("accepts finished questions", () => {
    assert.equal(itemProblem("quiz", { content: { question: "?", options: ["a", "b"] }, secret: { correct: 1 } }), null);
    assert.equal(itemProblem("estimate", { content: { question: "?" }, secret: { answer: 0 } }), null);
    assert.equal(itemProblem("song", { content: { youtube: "x", options: ["a", "b"] }, secret: { correct: 0 } }), null);
    assert.equal(itemProblem("race", { content: {}, secret: {} }), null);
  });
});

describe("program overview", () => {
  const quiz = (correct?: number) => ({ content: { question: "Sostinė?", options: ["Vilnius", "Kaunas"] }, secret: { correct } });
  it("counts only rounds that are played", () => {
    const rounds = [{ game: "quiz" as const, config: { seconds: 18 }, items: [1, 2] }, { game: "quiz" as const, config: { disabled: true }, items: [1] }];
    assert.deepEqual(programCounts(rounds), { rounds: 1, questions: 2, minutes: 2 }); // 30 + 2 × (18 + 12) = 90 s
    assert.deepEqual(programCounts([]), { rounds: 0, questions: 0, minutes: 0 });
  });
  it("counts unfinished questions and empty rounds", () => {
    assert.equal(programProblems([{ game: "quiz", items: [quiz(0), quiz()] }, { game: "draw", items: [] }]), 2);
    assert.equal(programProblems([{ game: "draw", config: { disabled: true }, items: [] }]), 0);
  });
  it("sums a question up in one line", () => {
    assert.deepEqual(itemSummary("quiz", quiz(1)), { text: "Sostinė?", answer: "Kaunas" });
    assert.deepEqual(itemSummary("quiz", quiz()), { text: "Sostinė?", answer: "" });
    assert.deepEqual(itemSummary("estimate", { content: { question: "?", unit: "km" }, secret: { answer: 0 } }), { text: "?", answer: "0 km" });
  });
  it("never marks another answer right when the right one is removed", () => {
    assert.equal(dropLastOption(quiz(1)).secret.correct, undefined);
    assert.equal(dropLastOption(quiz(0)).secret.correct, 0);
  });
});
