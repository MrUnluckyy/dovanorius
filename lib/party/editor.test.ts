import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { answersText, itemProblem, parseAnswers } from "./editor";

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
