"use client";

import { sb } from "@/lib/party/supabase";
import { serverIso, serverNow } from "@/lib/party/clock";
import { playable, type SessionRow, type EventState, type Item, type ItemSecret, type Round, type Submission } from "@/lib/party/types";
import {
  DEFAULT_SECONDS, DEFAULT_VOTE_SECONDS, HAS_VOTE_PHASE, buildBluffOptions, pickDrawer, score,
} from "./scoring";

/**
 * Host engine (SPEC §3.4). Runs in the admin's browser under RLS.
 * Every transition is compare-and-swap on events.version, so two hosts pressing "next" is harmless.
 */

type Patch = Partial<Pick<SessionRow,
  "status" | "round_idx" | "item_idx" | "phase" | "phase_started_at" | "phase_deadline" | "paused_remaining_ms" | "state" | "finished_at">>;

async function fresh(eventId: string): Promise<SessionRow> {
  const { data, error } = await sb().from("party_sessions").select("*").eq("id", eventId).single();
  if (error) throw error;
  return data as SessionRow;
}

async function rounds(eventId: string): Promise<Round[]> {
  const { data, error } = await sb().from("party_rounds").select("*").eq("session_id", eventId).order("idx");
  if (error) throw error;
  // disabled rounds don't exist as far as playing goes: start, next round and podium skip them
  return playable(data as Round[]);
}

async function items(roundId: string): Promise<Item[]> {
  const { data, error } = await sb().from("party_items").select("*").eq("round_id", roundId).order("idx");
  if (error) throw error;
  return data as Item[];
}

async function activePlayers(eventId: string): Promise<string[]> {
  const { data, error } = await sb()
    .from("party_players").select("user_id, joined_at").eq("session_id", eventId).eq("kicked", false).order("joined_at");
  if (error) throw error;
  return (data as { user_id: string }[]).map((p) => p.user_id);
}

async function secretOf(itemId: string): Promise<ItemSecret> {
  const { data } = await sb().from("party_item_secrets").select("secret").eq("item_id", itemId).maybeSingle();
  return ((data as { secret: ItemSecret } | null)?.secret ?? {}) as ItemSecret;
}

async function submissionsOf(itemId: string): Promise<Submission[]> {
  const { data, error } = await sb().from("party_submissions").select("*").eq("item_id", itemId).order("id");
  if (error) throw error;
  return data as Submission[];
}

async function cas(ev: SessionRow, patch: Patch): Promise<boolean> {
  const { data, error } = await sb()
    .from("party_sessions").update(patch).eq("id", ev.id).eq("version", ev.version).select("id");
  if (error) throw error;
  return (data ?? []).length === 1;
}

function deadline(seconds: number) {
  return serverIso(seconds * 1000);
}

async function startItem(ev: SessionRow, round: Round, idx: number): Promise<Patch> {
  const state: EventState = {};
  if (round.game === "draw") {
    state.drawer_id = pickDrawer(await activePlayers(ev.id), idx, round.idx);
  }
  const seconds = round.config.seconds ?? DEFAULT_SECONDS[round.game];
  return {
    status: "live", item_idx: idx, phase: "answer", state,
    phase_started_at: serverIso(), phase_deadline: deadline(seconds), paused_remaining_ms: null,
  };
}

async function toVote(ev: SessionRow, round: Round, item: Item): Promise<Patch> {
  const subs = (await submissionsOf(item.id)).filter((s) => s.phase === "answer");
  const players = new Set(await activePlayers(ev.id));
  const answers = subs.filter((s) => players.has(s.user_id));
  const state: EventState = { ...ev.state };
  if (round.game === "photo") {
    state.photos = answers.map((s) => ({ user_id: s.user_id, url: String(s.payload.path) }));
  }
  return {
    phase: "vote", state, phase_started_at: serverIso(),
    phase_deadline: deadline(round.config.vote_seconds ?? DEFAULT_VOTE_SECONDS),
  };
}

/**
 * Bluff: the options shown to everyone and their secret authorship must come from
 * the same build. Both are written by one database call, and only if this host
 * wins the version check (the TV's auto-advance and "next" can race).
 */
async function openBluffVote(ev: SessionRow, round: Round, item: Item): Promise<boolean> {
  const subs = (await submissionsOf(item.id)).filter((s) => s.phase === "answer");
  const players = new Set(await activePlayers(ev.id));
  const answers = subs.filter((s) => players.has(s.user_id));
  const secret = await secretOf(item.id);
  const built = buildBluffOptions(answers, String(secret.answer ?? ""));
  const { data, error } = await sb().rpc("party_host_open_vote", {
    p_session: ev.id, p_version: ev.version, p_item: item.id,
    p_state: { ...ev.state, options: built.options },
    p_secret: { ...secret, options: built.secretOptions, truth_id: built.truthId },
    p_started_at: serverIso(), p_deadline: deadline(round.config.vote_seconds ?? DEFAULT_VOTE_SECONDS),
  });
  if (error) throw error;
  return data === true;
}

async function toReveal(ev: SessionRow, round: Round, item: Item): Promise<Patch> {
  const [secret, subs, players] = await Promise.all([secretOf(item.id), submissionsOf(item.id), activePlayers(ev.id)]);
  const answers = subs.filter((s) => s.phase === "answer");
  const votes = subs.filter((s) => s.phase === "vote");
  // the answer phase start: for vote games it's gone from the row, but quiz (the only timed scorer) has no vote phase
  const result = score({
    game: round.game, secret, config: round.config, answers, votes,
    answerStartedAt: ev.phase_started_at, players, drawerId: ev.state.drawer_id,
  });
  if (result.scores.length) {
    const rows = result.scores.map((s) => ({ ...s, session_id: ev.id, round_id: round.id, item_id: item.id }));
    const { error } = await sb().from("party_scores")
      .upsert(rows, { onConflict: "session_id,item_id,user_id,reason" });
    if (error) throw error;
  }
  return { phase: "reveal", state: { ...ev.state, reveal: result.reveal }, phase_deadline: null };
}

/** Move the show one step forward. Returns false if someone else moved it first. */
export async function advance(eventId: string, expectedVersion?: number): Promise<boolean> {
  const ev = await fresh(eventId);
  if (expectedVersion !== undefined && ev.version !== expectedVersion) return false;
  if (ev.status === "paused" || ev.status === "finished" || ev.status === "draft") return false;
  const all = await rounds(eventId);
  const round = all.find((r) => r.idx === ev.round_idx);

  let patch: Patch;
  if (ev.phase === "lobby" || !round) {
    patch = all.length
      ? { status: "live", round_idx: all[0].idx, item_idx: -1, phase: "intro", state: {}, phase_deadline: null, phase_started_at: serverIso() }
      : podium();
  } else {
    const list = await items(round.id);
    const item = list.find((i) => i.idx === ev.item_idx);
    switch (ev.phase) {
      case "intro":
        patch = list.length ? await startItem(ev, round, list[0].idx) : { phase: "scores", phase_deadline: null };
        break;
      case "answer":
        if (!item) return false;
        if (round.game === "bluff") return openBluffVote(ev, round, item);
        patch = HAS_VOTE_PHASE[round.game] ? await toVote(ev, round, item) : await toReveal(ev, round, item);
        break;
      case "vote":
        if (!item) return false;
        patch = await toReveal(ev, round, item);
        break;
      case "reveal": {
        const next = list.find((i) => i.idx > ev.item_idx);
        patch = next ? await startItem(ev, round, next.idx) : { phase: "scores", phase_deadline: null, phase_started_at: serverIso() };
        break;
      }
      case "scores": {
        const nextRound = all.find((r) => r.idx > ev.round_idx);
        patch = nextRound
          ? { round_idx: nextRound.idx, item_idx: -1, phase: "intro", state: {}, phase_deadline: null, phase_started_at: serverIso() }
          : podium();
        break;
      }
      default:
        return false;
    }
  }
  return cas(ev, patch);
}

function podium(): Patch {
  return { status: "finished", phase: "podium", phase_deadline: null, finished_at: serverIso() };
}

export async function openLobby(eventId: string) {
  const ev = await fresh(eventId);
  // only a night nobody can join yet: the TV calls this on load, and must never
  // reset a game that is already running
  if (ev.status !== "draft") return false;
  return cas(ev, { status: "lobby", phase: "lobby", round_idx: -1, item_idx: -1, state: {}, phase_deadline: null });
}

export async function pause(eventId: string) {
  const ev = await fresh(eventId);
  if (ev.status !== "live") return false;
  const remaining = ev.phase_deadline ? Math.max(0, Date.parse(ev.phase_deadline) - serverNow()) : null;
  return cas(ev, { status: "paused", paused_remaining_ms: remaining, phase_deadline: null });
}

export async function resume(eventId: string) {
  const ev = await fresh(eventId);
  if (ev.status !== "paused") return false;
  return cas(ev, {
    status: "live",
    phase_deadline: ev.paused_remaining_ms != null ? serverIso(ev.paused_remaining_ms) : null,
    paused_remaining_ms: null,
  });
}

/** Add time to the running phase. */
export async function addTime(eventId: string, seconds: number) {
  const ev = await fresh(eventId);
  if (!ev.phase_deadline) return false;
  return cas(ev, { phase_deadline: new Date(Date.parse(ev.phase_deadline) + seconds * 1000).toISOString() });
}

/** Wipe answers + scores of the current item and play it again. */
export async function restartItem(eventId: string) {
  const ev = await fresh(eventId);
  const all = await rounds(eventId);
  const round = all.find((r) => r.idx === ev.round_idx);
  if (!round) return false;
  const item = (await items(round.id)).find((i) => i.idx === ev.item_idx);
  if (!item) return false;
  await sb().from("party_submissions").delete().eq("item_id", item.id);
  await sb().from("party_scores").delete().eq("item_id", item.id);
  return cas(ev, await startItem(ev, round, item.idx));
}

/**
 * Play the whole night again: wipe every answer and score (bonuses too) and go back
 * to the lobby. Players stay joined, so phones drop straight back into the waiting room.
 */
export async function playAgain(eventId: string) {
  const ev = await fresh(eventId);
  if (ev.status !== "finished") return false;
  const client = sb();
  const [subs, scores] = await Promise.all([
    client.from("party_submissions").delete().eq("session_id", eventId),
    client.from("party_scores").delete().eq("session_id", eventId),
  ]);
  if (subs.error) throw subs.error;
  if (scores.error) throw scores.error;
  return cas(ev, {
    status: "lobby", phase: "lobby", round_idx: -1, item_idx: -1, state: {},
    phase_started_at: null, phase_deadline: null, paused_remaining_ms: null, finished_at: null,
  });
}

/** Jump to the intro of any round (scores so far are kept). */
export async function jumpToRound(eventId: string, roundIdx: number) {
  const ev = await fresh(eventId);
  return cas(ev, {
    status: "live", round_idx: roundIdx, item_idx: -1, phase: "intro", state: {},
    phase_deadline: null, phase_started_at: serverIso(), finished_at: null,
  });
}

export async function kick(eventId: string, playerId: string, kicked = true) {
  const { error } = await sb().from("party_players").update({ kicked }).eq("session_id", eventId).eq("user_id", playerId);
  if (error) throw error;
}

/** Host bonus/penalty (one running total per player). */
export async function adjustBonus(eventId: string, playerId: string, delta: number) {
  const { data } = await sb().from("party_scores").select("id, points")
    .eq("session_id", eventId).eq("user_id", playerId).eq("reason", "bonus").is("item_id", null).maybeSingle();
  const row = data as { id: number; points: number } | null;
  if (row) {
    await sb().from("party_scores").update({ points: row.points + delta }).eq("id", row.id);
  } else {
    await sb().from("party_scores").insert({ session_id: eventId, user_id: playerId, points: delta, reason: "bonus" });
  }
  // nudge everyone to refetch the leaderboard
  const ev = await fresh(eventId);
  await cas(ev, { state: { ...ev.state } });
}
