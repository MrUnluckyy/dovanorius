// Party games (TV + phones), standalone game nights joined by code.
// PGlite on base_schema.sql + party_shim.sql + the real migration. Nothing touches Supabase.
//
//   pnpm test:sql

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { fuzzystrmatch } from "@electric-sql/pglite/contrib/fuzzystrmatch";

const here = new URL(".", import.meta.url);
const read = (p) => readFileSync(new URL(p, here), "utf8");
const uid = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const OWNER = 0;
const GUESTS = new Set([1, 2, 3, 4, 9]); // anonymous sessions; 0 and 5 are accounts

async function freshDb() {
  const db = new PGlite({ extensions: { fuzzystrmatch } });
  await db.exec(read("fixtures/base_schema.sql"));
  await db.exec(read("fixtures/party_shim.sql"));
  await db.exec(read("../migrations/20261127120000_party_games.sql"));
  await db.exec(read("../migrations/20261127130000_party_trigger_privileges.sql"));
  await db.exec(read("../migrations/20261127140000_party_song.sql"));
  await db.exec(read("../migrations/20261127150000_party_items_visibility_fix.sql"));
  await db.exec(read("../migrations/20261127160000_party_open_vote_atomic.sql"));
  await db.exec(read("../migrations/20261206120000_party_characters.sql"));
  return db;
}

/** Run as user n with RLS on (null = superuser). Users in GUESTS are anonymous. */
async function as(db, n, fn, { topic } = {}) {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [n == null ? "" : uid(n)]);
  await db.query(`select set_config('request.jwt.claim.is_anonymous', $1, false)`, [String(GUESTS.has(n))]);
  await db.query(`select set_config('realtime.topic', $1, false)`, [topic ?? ""]);
  if (n == null) return fn();
  await db.exec("set role authenticated");
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
}
const one = async (db, n, sql, args = []) => as(db, n, async () => (await db.query(sql, args)).rows[0]);
const err = async (p) => {
  try { await p; } catch (e) { return e.message; }
  throw new Error("expected failure");
};

/** Owner (account) creates a lobby session with one round/item, through RLS like the app. */
async function setup(db, { game = "quiz", content = {}, secret = {}, avatarMode = "either" } = {}) {
  const s = await one(db, OWNER, `insert into party_sessions (status, settings) values ('lobby', $1) returning *`, [{ avatar_mode: avatarMode }]);
  const r = await one(db, OWNER, `insert into party_rounds (session_id, idx, game) values ($1, 0, $2) returning *`, [s.id, game]);
  const it = await one(db, OWNER, `insert into party_items (round_id, idx, content) values ($1, 0, $2) returning *`, [r.id, content]);
  await one(db, OWNER, `insert into party_item_secrets (item_id, secret) values ($1, $2) returning item_id`, [it.id, secret]);
  return { s, r, it };
}
const join = (db, n, code, name = `P${n}`) => one(db, n, `select party_join($1, $2, 'emoji', '🎅') as r`, [code, name]);
const goLive = (db, session, phase = "answer", state = {}) =>
  one(db, OWNER, `update party_sessions set status='live', round_idx=0, item_idx=0, phase=$2, state=$3, phase_started_at=now(), phase_deadline=now() + interval '30 seconds' where id=$1 returning version`, [session, phase, state]);
const submit = (db, n, item, payload, phase = "answer") =>
  one(db, n, `select party_submit($1, $2, $3) as r`, [item, phase, payload]).then((x) => x.r);

test("create: accounts only, owner is the creator, a 5-letter code is generated", async () => {
  const db = await freshDb();
  const { s } = await setup(db);
  assert.equal(s.owner_id, uid(OWNER));
  assert.match(s.code, /^[A-Z]{5}$/);
  await assert.rejects(as(db, 1, () => db.query(`insert into party_sessions default values`))); // guest
  await assert.rejects(as(db, 5, () => db.query(`insert into party_sessions (owner_id) values ($1)`, [uid(OWNER)]))); // someone else's
  const mine = await one(db, 5, `insert into party_sessions default values returning owner_id`);
  assert.equal(mine.owner_id, uid(5));
});

test("peek + join by code (case-insensitive); drafts hidden; kicked stay out; avatar mode", async () => {
  const db = await freshDb();
  const { s } = await setup(db, { avatarMode: "emoji" });
  const peek = await one(db, 9, `select party_peek($1) as p`, [s.code.toLowerCase()]);
  assert.equal(peek.p.id, s.id);
  assert.equal(peek.p.owner_id, undefined);
  assert.deepEqual((await join(db, 1, ` ${s.code.toLowerCase()} `)).r, { ok: true, session_id: s.id });
  assert.match(await err(join(db, 2, "ZZZZZ")), /session_not_found/);
  assert.match(await err(one(db, 2, `select party_join($1, 'X', 'photo', 'avatars/x.jpg')`, [s.code])), /bad_avatar/);
  assert.match(await err(join(db, 2, s.code, "   ")), /bad_name/);
  await one(db, OWNER, `update party_players set kicked = true where user_id = $1 returning 1`, [uid(1)]);
  assert.match(await err(join(db, 1, s.code)), /kicked/);
  await one(db, OWNER, `update party_sessions set status='draft' where id=$1 returning 1`, [s.id]);
  assert.match(await err(join(db, 2, s.code)), /session_not_found/);
  assert.equal((await one(db, 2, `select party_peek($1) as p`, [s.code])).p, null);
  await one(db, OWNER, `update party_sessions set status='finished' where id=$1 returning 1`, [s.id]);
  assert.match(await err(join(db, 2, s.code)), /session_finished/);
});

test("RLS: owner writes; players read what's reached; outsiders see nothing; secrets never", async () => {
  const db = await freshDb();
  const { s, it } = await setup(db);
  await join(db, 1, s.code);
  const count = (n, sql, args = []) => as(db, n, async () => (await db.query(sql, args)).rows.length);
  assert.equal(await count(1, `select * from party_sessions where id=$1`, [s.id]), 1);
  assert.equal(await count(2, `select * from party_sessions where id=$1`, [s.id]), 0); // has not joined
  assert.equal(await count(5, `select * from party_players where session_id=$1`, [s.id]), 0);
  assert.equal(await count(1, `select * from party_items where id=$1`, [it.id]), 0);
  await goLive(db, s.id);
  assert.equal(await count(1, `select * from party_items where id=$1`, [it.id]), 1);
  assert.equal(await count(1, `select * from party_item_secrets`), 0);
  assert.equal(await count(OWNER, `select * from party_item_secrets`), 1);
  await assert.rejects(as(db, 1, () => db.query(`insert into party_scores (session_id, user_id, points) values ($1, $2, 9999)`, [s.id, uid(1)])));
  const upd = await as(db, 1, () => db.query(`update party_sessions set title='x' where id=$1`, [s.id]));
  assert.equal(upd.affectedRows, 0);
  const steal = await as(db, 5, () => db.query(`update party_sessions set owner_id=$2 where id=$1`, [s.id, uid(5)]));
  assert.equal(steal.affectedRows, 0);
});

test("players see exactly the items reached, in every round (not just round 0)", async () => {
  const db = await freshDb();
  const s = await one(db, OWNER, `insert into party_sessions (status) values ('lobby') returning *`);
  // three rounds of three items each, like a real program
  const items = [];
  for (let r = 0; r < 3; r++) {
    const round = await one(db, OWNER, `insert into party_rounds (session_id, idx, game) values ($1, $2, 'emoji') returning id`, [s.id, r]);
    for (let i = 0; i < 3; i++) {
      items.push({ r, i, ...(await one(db, OWNER, `insert into party_items (round_id, idx) values ($1, $2) returning id`, [round.id, i])) });
    }
  }
  await join(db, 1, s.code);
  const visible = async () => (await as(db, 1, async () => (await db.query(`select id from party_items`)).rows)).map((x) => x.id).sort();
  const expected = (round, item) => items.filter((x) => x.r < round || (x.r === round && x.i <= item)).map((x) => x.id).sort();
  for (let r = 0; r < 3; r++) {
    await one(db, OWNER, `update party_sessions set status='live', round_idx=$2, item_idx=-1, phase='intro' where id=$1 returning 1`, [s.id, r]);
    assert.deepEqual(await visible(), expected(r, -1), `intro of round ${r}`);
    for (let i = 0; i < 3; i++) {
      await one(db, OWNER, `update party_sessions set round_idx=$2, item_idx=$3, phase='answer' where id=$1 returning 1`, [s.id, r, i]);
      assert.deepEqual(await visible(), expected(r, i), `round ${r}, item ${i}`);
    }
  }
});

test("quiz: one answer; current item, phase and deadline enforced", async () => {
  const db = await freshDb();
  const { s, it } = await setup(db, { secret: { correct: 2 } });
  await join(db, 1, s.code);
  await join(db, 2, s.code);
  assert.match(await err(submit(db, 1, it.id, { choice: 2 })), /not_live/);
  await goLive(db, s.id);
  assert.deepEqual(await submit(db, 1, it.id, { choice: 2 }), { ok: true, is_correct: null });
  assert.match(await err(submit(db, 1, it.id, { choice: 1 })), /already_submitted/);
  assert.match(await err(submit(db, 3, it.id, { choice: 1 })), /not_player/);
  const row = await one(db, null, `select is_correct from party_submissions where item_id=$1`, [it.id]);
  assert.equal(row.is_correct, true);
  await one(db, OWNER, `update party_sessions set phase_deadline = now() - interval '5 seconds' where id=$1 returning 1`, [s.id]);
  assert.match(await err(submit(db, 2, it.id, { choice: 2 })), /too_late/);
  await one(db, OWNER, `update party_sessions set phase='reveal', phase_deadline=null where id=$1 returning 1`, [s.id]);
  assert.match(await err(submit(db, 2, it.id, { choice: 2 })), /phase_closed/);
});

test("emoji + draw: typo-tolerant multi-try, diacritics ignored, drawer can't guess", async () => {
  const db = await freshDb();
  const e = await setup(db, { game: "emoji", secret: { answers: ["Vienas namuose", "Home Alone"] } });
  await join(db, 1, e.s.code);
  await join(db, 2, e.s.code);
  await goLive(db, e.s.id);
  assert.equal((await submit(db, 1, e.it.id, { text: "Grinch" })).is_correct, false);
  assert.equal((await submit(db, 1, e.it.id, { text: "vienas namuos" })).is_correct, true);
  assert.match(await err(submit(db, 1, e.it.id, { text: "x" })), /already_correct/);
  assert.equal((await submit(db, 2, e.it.id, { text: "HOME-ALONE!" })).is_correct, true);

  const d = await setup(db, { game: "draw", secret: { answers: ["Sniego senis", "snowman"] } });
  await join(db, 1, d.s.code);
  await join(db, 2, d.s.code);
  await goLive(db, d.s.id, "answer", { drawer_id: uid(1) });
  assert.match(await err(submit(db, 1, d.it.id, { text: "sniego senis" })), /is_drawer/);
  assert.equal((await submit(db, 2, d.it.id, { text: "Sniego Senis" })).is_correct, true);
  assert.equal((await one(db, 1, `select party_my_draw_word($1) as w`, [d.it.id])).w, "Sniego senis");
  assert.equal((await one(db, 2, `select party_my_draw_word($1) as w`, [d.it.id])).w, null);
});

test("bluff: fake = truth refused; can't vote own fake; votes need a real option", async () => {
  const db = await freshDb();
  const { s, it } = await setup(db, { game: "bluff", secret: { answer: "šluotas" } });
  await join(db, 1, s.code);
  await join(db, 2, s.code);
  await goLive(db, s.id);
  assert.deepEqual(await submit(db, 1, it.id, { text: "Šluotas" }), { ok: false, reason: "matches_truth" });
  assert.equal((await submit(db, 1, it.id, { text: "kojines" })).ok, true);
  await one(db, OWNER, `update party_sessions set phase='vote', state=$2 where id=$1 returning 1`, [s.id, { options: [{ id: "o1", text: "kojines" }, { id: "t", text: "šluotas" }] }]);
  await one(db, OWNER, `update party_item_secrets set secret = secret || $2 where item_id=$1 returning 1`, [it.id, { options: [{ id: "o1", authors: [uid(1)] }, { id: "t", authors: [] }], truth_id: "t" }]);
  assert.match(await err(submit(db, 1, it.id, { option_id: "o1" }, "vote")), /own_option/);
  assert.match(await err(submit(db, 1, it.id, { option_id: "zz" }, "vote")), /bad_payload/);
  assert.equal((await submit(db, 2, it.id, { option_id: "o1" }, "vote")).ok, true);
});

test("bluff: two hosts opening the vote at once can't split options from their secret", async () => {
  const db = await freshDb();
  const { s, it } = await setup(db, { game: "bluff", secret: { answer: "šluotas" } });
  await join(db, 1, s.code);
  await join(db, 2, s.code);
  const { version } = await goLive(db, s.id);
  await submit(db, 1, it.id, { text: "kojines" });
  const open = (ids) => one(db, OWNER, `select party_host_open_vote($1, $2, $3, $4, $5, now(), now() + interval '30 seconds') as ok`, [
    s.id, version, it.id,
    { options: [{ id: ids[0], text: "kojines" }, { id: ids[1], text: "šluotas" }] },
    { answer: "šluotas", options: [{ id: ids[0], authors: [uid(1)] }, { id: ids[1], authors: [] }], truth_id: ids[1] },
  ]).then((x) => x.ok);
  // the auto-advance and the "next" button race with the same expected version
  assert.equal(await open(["aaa111", "bbb222"]), true);
  assert.equal(await open(["ccc333", "ddd444"]), false);
  // what players see and what the database checks votes against still agree
  assert.equal((await submit(db, 2, it.id, { option_id: "aaa111" }, "vote")).ok, true);
  const sec = await one(db, null, `select secret from party_item_secrets where item_id=$1`, [it.id]);
  assert.equal(sec.secret.truth_id, "bbb222");
  // only the host may call it
  await assert.rejects(one(db, 2, `select party_host_open_vote($1, 0, $2, '{}', '{}', now(), now())`, [s.id, it.id]), /not_host/);
});

test("most likely + photo + race payload rules", async () => {
  const db = await freshDb();
  const m = await setup(db, { game: "most_likely" });
  await join(db, 1, m.s.code);
  await join(db, 2, m.s.code);
  await goLive(db, m.s.id);
  assert.match(await err(submit(db, 1, m.it.id, { user_id: uid(1) })), /self_vote/);
  assert.match(await err(submit(db, 1, m.it.id, { user_id: "nope" })), /bad_payload/);
  assert.match(await err(submit(db, 1, m.it.id, { user_id: uid(3) })), /bad_payload/); // not playing
  assert.equal((await submit(db, 1, m.it.id, { user_id: uid(2) })).ok, true);

  const p = await setup(db, { game: "photo" });
  await join(db, 1, p.s.code);
  await goLive(db, p.s.id);
  assert.match(await err(submit(db, 1, p.it.id, { path: `uploads/${uid(2)}/x.jpg` })), /bad_payload/);
  assert.equal((await submit(db, 1, p.it.id, { path: `uploads/${uid(1)}/x.jpg` })).ok, true);

  const r = await setup(db, { game: "race" });
  await join(db, 1, r.s.code);
  await goLive(db, r.s.id);
  assert.match(await err(submit(db, 1, r.it.id, { taps: "80" })), /bad_payload/);
  assert.equal((await submit(db, 1, r.it.id, { taps: 80 })).ok, true);
});

test("realtime: broadcasts carry no answers or owner; topic open to owner + players only", async () => {
  const db = await freshDb();
  const { s, it } = await setup(db, { game: "emoji", secret: { answers: ["x"] } });
  await join(db, 1, s.code);
  await goLive(db, s.id);
  await submit(db, 1, it.id, { text: "secret guess" });
  const { rows } = await db.query(`select event, payload from realtime.messages where topic=$1 order by id`, [`party:${s.id}`]);
  assert.deepEqual(rows.map((r) => r.event), ["players", "session", "submission"]);
  assert.ok(!JSON.stringify(rows.at(-1).payload).includes("secret guess"));
  assert.ok(rows[1].payload.server_now);
  assert.equal(rows[1].payload.owner_id, undefined);

  const topic = `party:${s.id}`;
  const visible = (n) => as(db, n, async () => (await db.query(`select count(*)::int n from realtime.messages`)).rows[0].n, { topic });
  assert.ok((await visible(1)) >= 3);
  assert.ok((await visible(OWNER)) >= 3);
  assert.equal(await visible(2), 0);
  await assert.rejects(as(db, 2, () => db.query(`insert into realtime.messages (topic, event, payload) values ($1, 'tap', '{}')`, [topic]), { topic }));
  await as(db, 1, () => db.query(`insert into realtime.messages (topic, event, payload) values ($1, 'tap', '{}')`, [topic]), { topic });
  assert.equal(await as(db, 1, async () => (await db.query(`select party_can_use_topic('draft:abc') ok`)).rows[0].ok), false);
});

test("song: answered like a quiz, one pick, correctness stored", async () => {
  const db = await freshDb();
  const { s, it } = await setup(db, { game: "song", content: { youtube: "https://youtu.be/yXQViqx6GMY", options: ["a", "b"] }, secret: { correct: 1 } });
  await join(db, 1, s.code);
  await goLive(db, s.id);
  assert.deepEqual(await submit(db, 1, it.id, { choice: 1 }), { ok: true, is_correct: null });
  assert.match(await err(submit(db, 1, it.id, { choice: 0 })), /already_submitted/);
  assert.equal((await one(db, null, `select is_correct from party_submissions where item_id=$1`, [it.id])).is_correct, true);
});

test("trigger functions are not callable by app roles", async () => {
  const db = await freshDb();
  for (const fn of ["party_broadcast()", "party_bump_version()"]) {
    const { rows } = await db.query(`select has_function_privilege('authenticated', 'public.${fn}', 'execute') ok`);
    assert.equal(rows[0].ok, false, fn);
  }
});

test("storage: own avatar/uploads, owner's session assets, nothing else", async () => {
  const db = await freshDb();
  const { s } = await setup(db);
  const can = (n, name) => as(db, n, async () => (await db.query(`select party_can_write_object($1) ok`, [name])).rows[0].ok);
  assert.equal(await can(1, `avatars/${uid(1)}.123.jpg`), true);
  assert.equal(await can(1, `avatars/${uid(2)}.123.jpg`), false);
  assert.equal(await can(1, `uploads/${uid(1)}/a.jpg`), true);
  assert.equal(await can(1, `sessions/${s.id}/q.jpg`), false);
  assert.equal(await can(OWNER, `sessions/${s.id}/q.jpg`), true);
});

test("version bumps; leaderboard + per-round points for owner and players", async () => {
  const db = await freshDb();
  const { s, r, it } = await setup(db);
  await join(db, 1, s.code, "A");
  await join(db, 2, s.code, "B");
  const v1 = await one(db, OWNER, `update party_sessions set title='t' where id=$1 returning version`, [s.id]);
  const v2 = await one(db, OWNER, `update party_sessions set title='u' where id=$1 returning version`, [s.id]);
  assert.equal(v2.version, v1.version + 1);
  await one(db, OWNER, `insert into party_scores (session_id, round_id, item_id, user_id, points) values ($1,$2,$3,$4,700),($1,$2,$3,$5,300) returning 1`, [s.id, r.id, it.id, uid(1), uid(2)]);
  const board = await as(db, 2, async () => (await db.query(`select * from party_leaderboard($1)`, [s.id])).rows);
  assert.deepEqual(board.map((x) => [x.display_name, Number(x.points), Number(x.rank)]), [["A", 700, 1], ["B", 300, 2]]);
  assert.equal((await as(db, OWNER, async () => (await db.query(`select * from party_round_points($1)`, [s.id])).rows)).length, 2);
  assert.equal((await as(db, 3, async () => (await db.query(`select * from party_leaderboard($1)`, [s.id])).rows)).length, 0);
});

test("characters: one per game night, shown as taken before joining, freed when kicked", async () => {
  const db = await freshDb();
  const { s } = await setup(db, { avatarMode: "emoji" });
  const pick = (n, c, name = `P${n}`) => one(db, n, `select party_join($1, $2, 'character', $3) as r`, [s.code, name, c]);
  const taken = async (n) => (await one(db, n, `select party_peek($1) as p`, [s.code])).p.taken;
  assert.equal((await pick(1, "fox")).r.ok, true);
  assert.deepEqual(await taken(2), ["fox"]);
  assert.deepEqual(await taken(1), [], "your own pick is not 'taken' for you");
  assert.match(await err(pick(2, "fox")), /avatar_taken/);
  assert.equal((await pick(2, "owl")).r.ok, true);
  assert.equal((await pick(1, "fox", "Renamed")).r.ok, true, "re-joining with your own character");
  assert.match(await err(pick(1, "owl")), /avatar_taken/, "can't switch onto someone else's");
  assert.match(await err(pick(3, "Fox!")), /bad_avatar/);
  assert.match(await err(one(db, 3, `select party_join($1, 'X', 'photo', 'avatars/x.jpg')`, [s.code])), /bad_avatar/, "mode 'emoji' = characters only");
  assert.equal((await join(db, 3, s.code)).r.ok, true, "old emoji joins keep working");
  await one(db, OWNER, `update party_players set kicked = true where user_id = $1 returning 1`, [uid(1)]);
  assert.deepEqual(await taken(4), ["owl"]);
  assert.equal((await pick(4, "fox")).r.ok, true, "a kicked player's character is free again");
});

test("a player can change their name and picture after joining", async () => {
  const db = await freshDb();
  const { s } = await setup(db);
  const put = (n, kind, value, name) => one(db, n, `select party_join($1, $2, $3, $4) as r`, [s.code, name, kind, value]);
  await put(1, "character", "fox", "Ona");
  await put(1, "photo", `avatars/${uid(1)}.1.jpg`, "Onutė");
  const rows = (await db.query(`select display_name, avatar_kind, avatar from party_players where session_id = $1`, [s.id])).rows;
  assert.deepEqual(rows, [{ display_name: "Onutė", avatar_kind: "photo", avatar: `avatars/${uid(1)}.1.jpg` }], "same player, not a second one");
  assert.equal((await put(2, "character", "fox", "Jonas")).r.ok, true, "the character they left is free");
  assert.match(await err(put(1, "character", "fox", "Onutė")), /avatar_taken/);
});
