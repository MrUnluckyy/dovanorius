/**
 * Fake players for a game night, to see how the TV and the rounds feel with a full room.
 *
 *   npx tsx scripts/party-bots.ts <CODE> [count=9]     join and play until the night ends (Ctrl-C to stop)
 *   npx tsx scripts/party-bots.ts --cleanup            delete the bot accounts made by earlier runs
 *
 * Each bot is its own anonymous account (like a guest phone), joins with a name and a
 * character, then plays every round the way a person would: answers at a random moment
 * in the timer, makes up bluffs, votes, taps through the race, scribbles when it is the
 * drawer. With SUPABASE_SECRET_KEY in .env.local bots read the answers and get roughly
 * half of them right, so reveals and the scoreboard look like a real night; without it
 * they guess blind.
 *
 * Bot accounts are listed in scripts/.party-bots.json so --cleanup can remove them. The
 * night itself is not touched by cleanup: use a copy, not the real one.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createClient, type SupabaseClient, type RealtimeChannel } from "@supabase/supabase-js";

// ---- env -------------------------------------------------------------------------
function loadEnv(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
loadEnv(".env.local");
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SECRET = process.env.SUPABASE_SECRET_KEY;
if (!URL || !KEY) throw new Error("NEXT_PUBLIC_SUPABASE_URL / publishable key missing (.env.local)");
const admin = SECRET ? createClient(URL, SECRET, { auth: { persistSession: false } }) : null;
const LEDGER = "scripts/.party-bots.json";

// ---- helpers ---------------------------------------------------------------------
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];
const chance = (p: number) => Math.random() < p;

const NAMES = ["Ona", "Jonas", "Rūta", "Mantas", "Eglė", "Tomas", "Gabija", "Lukas", "Aleksandra", "Konstantinas", "Šarūnė", "Žygimantas"];
const CHARS = ["fox", "bear", "owl", "penguin", "reindeer", "snowman", "bunny", "cat", "frog", "raccoon", "hedgehog", "mouse", "piglet", "polar", "elf", "ginger"]; // ids from components/party/characters.tsx
const FAKES = ["kojines", "slides", "pyragus", "batus", "raktus", "eglutes", "pirštines", "kepures", "rogutes", "žvakes", "meduolius", "dovanas", "šaukštus", "lempas"];
const WRONG = ["nežinau", "elnias", "eglutė", "senis", "sniegas", "žvaigždė", "dovana", "kalėdos"];

type Session = { id: string; code: string; status: string; phase: string; round_idx: number; item_idx: number; version: number; phase_deadline: string | null; state: Record<string, unknown> };
type Round = { id: string; idx: number; game: string; config: Record<string, unknown> };
type Item = { id: string; idx: number; round_id: string; content: Record<string, unknown> };

let serverSkew = 0; // server now - local now
const msLeft = (deadline: string | null) => (deadline ? Date.parse(deadline) - (Date.now() + serverSkew) : null);

async function secretOf(itemId: string): Promise<Record<string, unknown> | null> {
  if (!admin) return null;
  const { data } = await admin.from("party_item_secrets").select("secret").eq("item_id", itemId).maybeSingle();
  return (data?.secret as Record<string, unknown>) ?? null;
}

// ---- one bot ---------------------------------------------------------------------
class Bot {
  sb: SupabaseClient;
  uid = "";
  ch: RealtimeChannel | null = null;
  done = new Set<string>(); // `${itemId}:${phase}` already handled
  constructor(public name: string, public avatar: string, public skill: number) {
    this.sb = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: true } });
  }
  log(msg: string) { console.log(`  ${this.name.padEnd(13)} ${msg}`); }

  async join(code: string) {
    const { data, error } = await this.sb.auth.signInAnonymously();
    if (error) throw error;
    this.uid = data.user!.id;
    const { error: e2 } = await this.sb.rpc("party_join", { p_code: code, p_name: this.name, p_avatar_kind: "character", p_avatar: this.avatar });
    if (e2) throw new Error(`${this.name}: ${e2.message}`);
  }

  async openChannel(sessionId: string) {
    await this.sb.realtime.setAuth();
    this.ch = this.sb.channel(`party:${sessionId}`, { config: { private: true, broadcast: { self: false } } });
    await new Promise<void>((res) => this.ch!.subscribe((s) => { if (s === "SUBSCRIBED" || s === "CHANNEL_ERROR" || s === "TIMED_OUT") res(); }));
  }
  send(event: string, payload: Record<string, unknown>) { void this.ch?.send({ type: "broadcast", event, payload }); }

  async submit(itemId: string, phase: "answer" | "vote", payload: Record<string, unknown>) {
    const { data, error } = await this.sb.rpc("party_submit", { p_item_id: itemId, p_phase: phase, p_payload: payload });
    if (error) return { ok: false, reason: error.message } as { ok: boolean; reason?: string; is_correct?: boolean };
    return data as { ok: boolean; reason?: string; is_correct?: boolean };
  }

  /** Called on every poll; starts at most one task per item+phase. */
  tick(s: Session, round: Round, item: Item, players: string[]) {
    const once = `${item.id}:${s.phase}`;
    if (this.done.has(once)) return;
    if (s.phase !== "answer" && s.phase !== "vote") return;
    this.done.add(once);
    void this.play(s, round, item, players).catch((e) => this.log(`! ${e.message ?? e}`));
  }

  /** wait a human-ish moment inside the timer (leaves the last 2.5 s for the network) */
  async think(s: Session, min = 2000, max = 0.8) {
    const left = msLeft(s.phase_deadline) ?? 15000;
    await sleep(Math.max(500, Math.min(rnd(min, Math.max(min + 500, left * max)), left - 2500)));
  }

  async play(s: Session, round: Round, item: Item, players: string[]) {
    const c = item.content;
    const others = players.filter((p) => p !== this.uid);
    const secret = await secretOf(item.id);
    const g = round.game;

    if (s.phase === "answer" && (g === "quiz" || g === "song")) {
      await this.think(s, 1500, g === "song" ? 0.7 : 0.6);
      const n = (c.options as string[] | undefined)?.length ?? 4;
      const correct = typeof secret?.correct === "number" ? (secret.correct as number) : -1;
      const choice = correct >= 0 && chance(this.skill) ? correct : Math.floor(Math.random() * n);
      await this.submit(item.id, "answer", { choice });
    } else if (s.phase === "answer" && g === "most_likely") {
      await this.think(s, 2000, 0.6);
      if (others.length) await this.submit(item.id, "answer", { user_id: pick(others) });
    } else if (s.phase === "answer" && g === "estimate") {
      await this.think(s, 3000, 0.75);
      const truth = Number(secret?.answer);
      const value = Number.isFinite(truth) && truth !== 0
        ? Math.max(1, Math.round(truth * rnd(1 - (1.2 - this.skill), 1 + (1.6 - this.skill))))
        : Math.round(10 ** rnd(1, 4));
      await this.submit(item.id, "answer", { value });
    } else if (s.phase === "answer" && g === "bluff") {
      await this.think(s, 4000, 0.8);
      for (const text of [...FAKES].sort(() => Math.random() - 0.5).slice(0, 4)) {
        const r = await this.submit(item.id, "answer", { text: chance(0.3) ? text[0].toUpperCase() + text.slice(1) : text });
        if (r.ok || !/matches_truth|already/.test(r.reason ?? "")) break;
      }
    } else if (s.phase === "vote" && g === "bluff") {
      await this.think(s, 2500, 0.7);
      const opts = (s.state.options as { id: string; text: string }[] | undefined) ?? [];
      const truthText = String(secret?.answer ?? "").toLocaleLowerCase("lt");
      const truth = opts.find((o) => truthText && o.text.toLocaleLowerCase("lt") === truthText);
      const fakes = opts.filter((o) => o !== truth);
      const target = truth && chance(this.skill * 0.8) ? truth : pick(fakes.length ? fakes : opts);
      for (const o of [target, ...opts.sort(() => Math.random() - 0.5)]) {
        if (!o) continue;
        const r = await this.submit(item.id, "vote", { option_id: o.id }); // own fake is refused: try another
        if (r.ok) break;
      }
    } else if (s.phase === "vote" && g === "photo") {
      await this.think(s, 2000, 0.6);
      const photos = ((s.state.photos as { user_id: string }[] | undefined) ?? []).filter((p) => p.user_id !== this.uid);
      if (photos.length) await this.submit(item.id, "vote", { user_id: pick(photos).user_id });
    } else if (s.phase === "answer" && (g === "emoji" || g === "draw")) {
      if (g === "draw" && s.state.drawer_id === this.uid) return this.drawScribble(s, item);
      const answers = (secret?.answers as string[] | undefined) ?? [];
      const solves = answers.length > 0 && chance(this.skill);
      const left = msLeft(s.phase_deadline) ?? 30000;
      const solveAt = solves ? rnd(left * 0.15, left * 0.75) : Infinity;
      const started = Date.now();
      while ((msLeft(s.phase_deadline) ?? 0) > 2500) {
        await sleep(rnd(4000, 9000));
        if (Date.now() - started >= solveAt) { await this.submit(item.id, "answer", { text: answers[0] }); return; }
        if (chance(0.5)) await this.submit(item.id, "answer", { text: pick(WRONG) });
      }
    } else if (s.phase === "answer" && g === "race") {
      const target = Number(round.config.taps ?? 80);
      const speed = rnd(5, 11) * (0.6 + this.skill * 0.6); // taps per second
      await sleep(rnd(600, 2000));
      let n = 0;
      while (n < target && (msLeft(s.phase_deadline) ?? 0) > 1200) {
        await sleep(300);
        n = Math.min(target, n + Math.round(speed * 0.3 * rnd(0.6, 1.4)));
        this.send("tap", { p: this.uid, i: item.id, n });
      }
      this.send("tap", { p: this.uid, i: item.id, n });
      await this.submit(item.id, "answer", { taps: n });
    }
    // photo answers (uploading a picture) are skipped: bots just don't send one
  }

  /** The drawer: a few wobbly strokes streamed like a real phone does. */
  async drawScribble(s: Session, item: Item) {
    this.log("draws");
    const colors = ["#231f18", "#c8463d", "#2f6f4f", "#2a6fdb"];
    for (let k = 0; k < 7 && (msLeft(s.phase_deadline) ?? 0) > 3000; k++) {
      const sId = `${this.uid.slice(0, 4)}${k}`;
      const cx = rnd(0.25, 0.75), cy = rnd(0.25, 0.75), r = rnd(0.08, 0.2);
      const p: number[] = [];
      for (let t = 0; t <= 24; t++) {
        const a = (t / 24) * Math.PI * 2 * (k % 2 ? 1 : 0.5);
        p.push(+(cx + Math.cos(a) * r + rnd(-0.01, 0.01)).toFixed(3), +(cy + Math.sin(a) * r * 0.8 + rnd(-0.01, 0.01)).toFixed(3));
      }
      for (let i = 0; i < p.length; i += 8) {
        this.send("stroke", { i: item.id, s: sId, c: colors[k % colors.length], w: 0.012, p: p.slice(i, i + 8) });
        await sleep(120);
      }
      await sleep(rnd(800, 2000));
    }
  }
}

// ---- main ------------------------------------------------------------------------
async function cleanup() {
  if (!admin) throw new Error("--cleanup needs SUPABASE_SECRET_KEY in .env.local");
  const ids: string[] = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, "utf8")) : [];
  let n = 0;
  for (const id of ids) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (!error) n++;
  }
  writeFileSync(LEDGER, "[]\n");
  console.log(`deleted ${n}/${ids.length} bot accounts`);
}

async function main() {
  if (process.argv.includes("--cleanup")) return cleanup();
  const code = (process.argv[2] ?? "").toUpperCase();
  const count = Math.min(Math.max(Number(process.argv[3] ?? 9), 1), NAMES.length);
  if (!/^[A-Z]{5}$/.test(code)) throw new Error("usage: npx tsx scripts/party-bots.ts <CODE> [count]");

  const probe = createClient(URL, KEY, { auth: { persistSession: false } });
  const { data: now } = await probe.rpc("party_server_now");
  if (typeof now === "string") serverSkew = Date.parse(now) - Date.now();

  console.log(`joining ${code} with ${count} bots${admin ? " (they know ~half the answers)" : " (guessing blind)"}`);
  const ledger: string[] = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, "utf8")) : [];
  const bots: Bot[] = [];
  for (let i = 0; i < count; i++) {
    const bot = new Bot(NAMES[i], CHARS[i % CHARS.length], rnd(0.35, 0.8));
    try {
      await bot.join(code);
    } catch (e) {
      // the character may be taken by a real player: try the rest of the list
      const msg = (e as Error).message;
      if (!/avatar_taken/.test(msg)) throw e;
      bot.avatar = CHARS[(i + count) % CHARS.length];
      const { error } = await bot.sb.rpc("party_join", { p_code: code, p_name: bot.name, p_avatar_kind: "character", p_avatar: bot.avatar });
      if (error) throw error;
    }
    ledger.push(bot.uid);
    writeFileSync(LEDGER, JSON.stringify(ledger, null, 1) + "\n");
    bots.push(bot);
    bot.log(`joined as ${bot.avatar}`);
    await sleep(rnd(300, 900)); // trickle in like people do
  }

  const lead = bots[0].sb; // reads the shared state; every bot reads its own item visibility the same way
  const { data: sess } = await lead.from("party_sessions").select("id").eq("code", code).single();
  const sessionId = (sess as { id: string }).id;
  await Promise.all(bots.map((b) => b.openChannel(sessionId)));
  console.log("in the lobby — start the night on the TV");

  let lastLine = "";
  const items = new Map<string, Item[]>();
  for (;;) {
    const [{ data: s }, { data: rs }, { data: ps }] = await Promise.all([
      lead.from("party_sessions").select("*").eq("id", sessionId).single(),
      lead.from("party_rounds").select("id, idx, game, config").eq("session_id", sessionId).order("idx"),
      lead.from("party_players").select("user_id, kicked").eq("session_id", sessionId),
    ]);
    const ev = s as Session | null;
    if (!ev) { await sleep(1000); continue; }
    const line = `${ev.status} · ${ev.phase} · round ${ev.round_idx} · item ${ev.item_idx}`;
    if (line !== lastLine) { console.log(line); lastLine = line; }
    if (ev.status === "finished") { console.log("night finished — run with --cleanup to delete the bot accounts"); break; }

    const round = (rs as Round[] | null)?.find((r) => r.idx === ev.round_idx);
    if (round && ev.item_idx >= 0 && ev.status === "live") {
      if (!items.has(round.id)) {
        const { data } = await lead.from("party_items").select("id, idx, round_id, content").eq("round_id", round.id).order("idx");
        items.set(round.id, (data as Item[]) ?? []);
      }
      const item = items.get(round.id)!.find((i) => i.idx === ev.item_idx);
      const active = ((ps as { user_id: string; kicked: boolean }[]) ?? []).filter((p) => !p.kicked).map((p) => p.user_id);
      if (!item) items.delete(round.id); // item added after we cached the round: refetch
      else for (const b of bots) if (active.includes(b.uid)) b.tick(ev, round, item, active);
    }
    await sleep(700);
  }
  process.exit(0);
}

process.on("SIGINT", () => { console.log("\nstopped — run with --cleanup to delete the bot accounts"); process.exit(0); });
main().catch((e) => { console.error(e); process.exit(1); });
