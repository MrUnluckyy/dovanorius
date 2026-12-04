// End-to-end check from a GUEST phone's point of view (anonymous session, RLS, realtime).
//
//   node --env-file=.env.local scripts/party-guest-check.mjs CODE [guests=2]
//
// Each guest signs in anonymously, joins, subscribes to the private realtime channel,
// and for every question the host opens: loads it exactly like a phone does and answers.
// Run the TV in a browser and press Space through the show. Prints a line per question
// and a summary at the podium; prints the guest user ids so they can be cleaned up.
import { createClient } from "@supabase/supabase-js";

const [code = "", n = "2"] = process.argv.slice(2);
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!code || !URL || !KEY) { console.error("usage: node --env-file=.env.local scripts/party-guest-check.mjs CODE [guests]"); process.exit(1); }

const results = [];
const ids = [];

async function guest(i) {
  const sb = createClient(URL, KEY, { auth: { persistSession: false } });
  const { data: auth, error: authErr } = await sb.auth.signInAnonymously();
  if (authErr) throw authErr;
  const me = auth.user.id;
  ids.push(me);
  const { data: joined, error } = await sb.rpc("party_join", { p_code: code, p_name: `Bot ${i + 1}`, p_avatar_kind: "emoji", p_avatar: ["🤖", "👾"][i % 2] });
  if (error) throw error;
  const sid = joined.session_id;
  let last = "";
  let via = { realtime: 0, poll: 0 };

  const handle = async (ev, source) => {
    if (!ev || !["answer", "vote"].includes(ev.phase) || ev.status !== "live") return;
    const key = `${ev.round_idx}:${ev.item_idx}:${ev.phase}`;
    if (key === last) return;
    last = key;
    via[source]++;
    // exactly what the phone does: rounds, then this round's items (RLS decides what's visible)
    const { data: rounds } = await sb.from("party_rounds").select("*").eq("session_id", sid).order("idx");
    const round = rounds?.find((r) => r.idx === ev.round_idx);
    const { data: items } = round ? await sb.from("party_items").select("*").eq("round_id", round.id).order("idx") : { data: [] };
    const item = items?.find((x) => x.idx === ev.item_idx);
    const label = `${round?.game ?? "?"} r${ev.round_idx}#${ev.item_idx} ${ev.phase}`;
    if (!item) { results.push({ i, label, ok: false, why: "item not visible" }); console.log(`✖ bot${i + 1} ${label}: NO ITEM (visible: ${items?.length ?? 0})`); return; }
    const { data: players } = await sb.from("party_players").select("user_id").eq("session_id", sid).eq("kicked", false);
    const other = players?.map((p) => p.user_id).find((u) => u !== me);
    const g = round.game;
    let payload = null;
    if (ev.phase === "vote") {
      if (g === "bluff") payload = { option_id: (ev.state.options ?? [])[i % Math.max(1, (ev.state.options ?? []).length)]?.id };
      if (g === "photo") payload = { user_id: other };
    } else {
      payload = {
        quiz: { choice: 0 }, song: { choice: 0 }, emoji: { text: "nežinau" }, draw: { text: "nežinau" },
        race: { taps: 60 + i }, estimate: { value: 100 + i }, bluff: { text: `melas ${i}` },
        most_likely: { user_id: other }, photo: { path: `uploads/${me}/bot.jpg` },
      }[g];
    }
    if (g === "draw" && ev.state.drawer_id === me && ev.phase === "answer") { results.push({ i, label, ok: true, why: "drawer" }); console.log(`✔ bot${i + 1} ${label}: item ok (drawing)`); return; }
    await new Promise((r) => setTimeout(r, 400 + i * 300));
    const { error: subErr } = await sb.rpc("party_submit", { p_item_id: item.id, p_phase: ev.phase, p_payload: payload });
    const ok = !subErr;
    results.push({ i, label, ok, why: subErr?.message });
    console.log(`${ok ? "✔" : "✖"} bot${i + 1} ${label}: item ok, answer ${ok ? "accepted" : `REJECTED ${subErr.message}`} (${source})`);
  };

  await sb.realtime.setAuth();
  const ch = sb.channel(`party:${sid}`, { config: { private: true } });
  ch.on("broadcast", { event: "session" }, ({ payload }) => {
    void handle(payload, "realtime");
    if (payload.phase === "podium") setTimeout(() => done(), 500);
  });
  ch.subscribe((s) => console.log(`bot${i + 1} realtime: ${s}`));
  // the phone's 2 s safety net
  setInterval(async () => {
    const { data } = await sb.from("party_sessions").select("*").eq("id", sid).maybeSingle();
    if (data) void handle(data, "poll");
    if (data?.phase === "podium") done();
  }, 2000);
  console.log(`bot${i + 1} joined ${code} as ${me}`);
  return () => via;
}

let finished = false;
function done() {
  if (finished) return;
  finished = true;
  const bad = results.filter((r) => !r.ok);
  console.log(`\nSUMMARY: ${results.length - bad.length}/${results.length} ok`);
  for (const b of bad) console.log(`  ✖ bot${b.i + 1} ${b.label}: ${b.why}`);
  console.log(`guest user ids (for cleanup): ${ids.join(",")}`);
  process.exit(bad.length ? 1 : 0);
}

for (let i = 0; i < Number(n); i++) await guest(i);
console.log("bots ready — start the show on the TV");
