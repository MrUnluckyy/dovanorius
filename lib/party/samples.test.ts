import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PACKS, packRounds, type Lang } from "./samples";
import { normText } from "./engine/scoring";

/** Every ready-made pack must be playable as-is, in both languages. */
describe("party packs", () => {
  for (const pack of PACKS) {
    for (const lang of ["lt", "en"] as Lang[]) {
      it(`${pack.id} (${lang}) is well-formed`, () => {
        const rounds = packRounds(lang, pack.id);
        assert.ok(rounds.length >= 6, "a pack fills an evening");
        for (const r of rounds) {
          assert.ok(r.title.trim(), `${r.game} has a title`);
          assert.ok(r.items.length > 0, `${r.title} has items`);
          for (const { content, secret = {} } of r.items) {
            const where = `${pack.id}/${lang}/${r.title}`;
            switch (r.game) {
              case "quiz":
              case "song":
                assert.ok(content.options && content.options.length >= 2 && content.options.length <= 4, `${where}: 2–4 options`);
                assert.equal(new Set(content.options).size, content.options.length, `${where}: options are distinct`);
                assert.ok(secret.correct !== undefined && secret.correct >= 0 && secret.correct < content.options.length, `${where}: correct index in range`);
                if (r.game === "song") assert.match(content.youtube ?? "", /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/, `${where}: youtube link`);
                else assert.ok(content.question, `${where}: question`);
                break;
              case "emoji":
              case "draw":
                if (r.game === "emoji") assert.ok(content.emojis, `${where}: emojis`);
                assert.ok(secret.answers?.length && secret.answers.every((a) => normText(a)), `${where}: answers`);
                break;
              case "bluff":
                assert.match(content.question ?? "", /___/, `${where}: blank in question`);
                assert.ok(secret.answers?.map(normText).includes(normText(String(secret.answer ?? ""))), `${where}: the truth matches its own answers`);
                break;
              case "estimate":
                assert.ok(content.question && Number.isFinite(secret.answer), `${where}: numeric answer`);
                break;
              case "most_likely":
              case "photo":
                assert.ok(content.prompt, `${where}: prompt`);
                break;
              case "race":
                assert.ok(content.label, `${where}: label`);
                break;
            }
          }
        }
      });
    }
  }
});
