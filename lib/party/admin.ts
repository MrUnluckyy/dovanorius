"use client";

import { sb } from "@/lib/party/supabase";
import { packRounds, type Lang, type PackId, type SampleRound } from "@/lib/party/samples";
import type { SessionRow, GameKind, Item, ItemContent, ItemSecret, Round, RoundConfig } from "@/lib/party/types";

function check<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data;
}

/** Game nights this account owns, newest first (for "copy program from…"). */
export async function listHostedSessions(): Promise<SessionRow[]> {
  const { data: u } = await sb().auth.getUser();
  return check(await sb().from("party_sessions").select("*").eq("owner_id", u.user?.id ?? "").order("created_at", { ascending: false }).limit(30)) as SessionRow[];
}

async function insertRounds(sessionId: string, rounds: SampleRound[], startIdx = 0) {
  for (const [i, r] of rounds.entries()) {
    const round = check(await sb().from("party_rounds").insert({ session_id: sessionId, idx: startIdx + i, game: r.game, title: r.title, config: r.config ?? {} }).select("id").single()) as { id: string };
    if (!r.items.length) continue;
    const items = check(await sb().from("party_items").insert(r.items.map((it, j) => ({ round_id: round.id, idx: j, content: it.content }))).select("id, idx")) as { id: string; idx: number }[];
    const secrets = items.map((it) => ({ item_id: it.id, secret: r.items[it.idx].secret ?? {} }));
    check(await sb().from("party_item_secrets").insert(secrets));
  }
}

export async function createSession(opts: { title: string; lang: Lang; skin: string; pack?: PackId; copyFrom?: string }): Promise<SessionRow> {
  const src = opts.copyFrom
    ? (check(await sb().from("party_sessions").select("*").eq("id", opts.copyFrom).single()) as SessionRow)
    : null;
  const row = {
    title: opts.title,
    theme: src ? { ...src.theme, title: opts.title } : { skin: opts.skin, title: opts.title },
    settings: src?.settings ?? { avatar_mode: "either" },
  };
  // owner_id and the code are filled in by the database; retry once on a code clash
  let res = await sb().from("party_sessions").insert(row).select("*").single();
  if (res.error?.code === "23505") res = await sb().from("party_sessions").insert(row).select("*").single();
  const s = check(res) as SessionRow;
  if (src) {
    const program = await loadProgram(src.id);
    await insertRounds(s.id, program.map((r) => ({
      game: r.round.game, title: r.round.title, config: r.round.config,
      items: r.items.map((i) => ({ content: i.content, secret: stripRuntime(i.secret) })),
    })));
  } else if (opts.pack) {
    await insertRounds(s.id, packRounds(opts.lang, opts.pack));
  }
  return s;
}

/** Bluff vote options are written into the secret during play; never copy them. */
function stripRuntime(secret: ItemSecret): ItemSecret {
  const rest = { ...secret };
  delete rest.options;
  delete rest.truth_id;
  return rest;
}

/**
 * Delete a game night for good: rounds, questions, players, answers and scores go
 * with it (FK cascades). RLS lets only the owner delete, and a refused delete is
 * silent (0 rows), so ask for the row back and fail loudly if nothing went.
 */
export async function deleteSession(id: string) {
  const rows = check(await sb().from("party_sessions").delete().eq("id", id).select("id")) as { id: string }[];
  if (!rows.length) throw new Error("delete_refused");
}

export async function updateSession(id: string, patch: Partial<SessionRow>) {
  check(await sb().from("party_sessions").update(patch).eq("id", id));
}

/** Reset a played event back to a draft (keeps program, wipes players' answers & scores). */
export async function resetSession(id: string) {
  check(await sb().from("party_submissions").delete().eq("session_id", id));
  check(await sb().from("party_scores").delete().eq("session_id", id));
  check(await sb().from("party_players").delete().eq("session_id", id));
  check(await sb().from("party_sessions").update({ status: "draft", phase: "lobby", round_idx: -1, item_idx: -1, state: {}, phase_deadline: null, finished_at: null }).eq("id", id));
}

export type EditableItem = { id?: string; content: ItemContent; secret: ItemSecret };
export type ProgramRound = { round: Round; items: (Item & { secret: ItemSecret })[] };

export async function loadProgram(sessionId: string): Promise<ProgramRound[]> {
  const rounds = check(await sb().from("party_rounds").select("*").eq("session_id", sessionId).order("idx")) as Round[];
  if (!rounds.length) return [];
  const items = check(await sb().from("party_items").select("*").in("round_id", rounds.map((r) => r.id)).order("idx")) as Item[];
  const secrets = items.length
    ? (check(await sb().from("party_item_secrets").select("*").in("item_id", items.map((i) => i.id))) as { item_id: string; secret: ItemSecret }[])
    : [];
  const sec = new Map(secrets.map((s) => [s.item_id, s.secret]));
  return rounds.map((round) => ({
    round,
    items: items.filter((i) => i.round_id === round.id).map((i) => ({ ...i, secret: sec.get(i.id) ?? {} })),
  }));
}

export async function addRound(sessionId: string, game: GameKind, title: string, idx: number): Promise<string> {
  return (check(await sb().from("party_rounds").insert({ session_id: sessionId, idx, game, title, config: {} }).select("id").single()) as { id: string }).id;
}

export async function deleteRound(sessionId: string, roundId: string) {
  check(await sb().from("party_rounds").delete().eq("id", roundId));
  // compact idx
  const rest = check(await sb().from("party_rounds").select("id, idx").eq("session_id", sessionId).order("idx")) as { id: string; idx: number }[];
  for (const [i, r] of rest.entries()) if (r.idx !== i) check(await sb().from("party_rounds").update({ idx: i }).eq("id", r.id));
}

export async function swapRounds(a: Round, b: Round) {
  check(await sb().from("party_rounds").update({ idx: -1000 - a.idx }).eq("id", a.id));
  check(await sb().from("party_rounds").update({ idx: a.idx }).eq("id", b.id));
  check(await sb().from("party_rounds").update({ idx: b.idx }).eq("id", a.id));
}

/** Switch a round off (kept, but skipped when playing) or back on. */
export async function setRoundDisabled(round: Round, disabled: boolean) {
  const config: RoundConfig = { ...round.config };
  if (disabled) config.disabled = true; else delete config.disabled;
  check(await sb().from("party_rounds").update({ config }).eq("id", round.id));
}

/** Save a round's title/config and replace its item list (items keep ids where possible). Returns the items' ids, in order. */
export async function saveRound(round: Round, patch: { title: string; config: RoundConfig }, items: EditableItem[]): Promise<string[]> {
  check(await sb().from("party_rounds").update(patch).eq("id", round.id));
  const existing = check(await sb().from("party_items").select("id").eq("round_id", round.id)) as { id: string }[];
  const keep = new Set(items.map((i) => i.id).filter(Boolean) as string[]);
  const gone = existing.map((e) => e.id).filter((id) => !keep.has(id));
  if (gone.length) check(await sb().from("party_items").delete().in("id", gone));
  // move kept items out of the way first so idx stays unique
  for (const [i, it] of items.entries()) {
    if (it.id) check(await sb().from("party_items").update({ idx: 10000 + i }).eq("id", it.id));
  }
  const ids: string[] = [];
  for (const [i, it] of items.entries()) {
    let id = it.id;
    if (id) {
      check(await sb().from("party_items").update({ idx: i, content: it.content }).eq("id", id));
    } else {
      id = (check(await sb().from("party_items").insert({ round_id: round.id, idx: i, content: it.content }).select("id").single()) as { id: string }).id;
    }
    check(await sb().from("party_item_secrets").upsert({ item_id: id, secret: it.secret }));
    ids.push(id);
  }
  return ids;
}

export async function uploadAsset(sessionId: string, file: File): Promise<string> {
  const folder = `sessions/${sessionId}`;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "jpg";
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  check(await sb().storage.from("party").upload(path, file, { contentType: file.type, upsert: false }));
  return path;
}
