"use client";

import { useMemo } from "react";
import { sb } from "@/lib/party/supabase";
import type { Live } from "@/lib/party/live";
import type { T } from "@/lib/party/i18n";
import type { PartyPlayer } from "@/lib/party/types";
import { Avatar } from "@/components/party/ui";
import { Burst, CountUp } from "@/components/party/Ambient";

export type GameProps = { live: Live; d: T; me?: string | null };

export type SubmitResult = { ok: boolean; is_correct?: boolean | null; reason?: string };

export async function submit(itemId: string, phase: "answer" | "vote", payload: Record<string, unknown>): Promise<SubmitResult> {
  const { data, error } = await sb().rpc("party_submit", { p_item_id: itemId, p_phase: phase, p_payload: payload });
  if (error) throw error;
  return data as SubmitResult;
}

export function usePlayerMap(players: PartyPlayer[]) {
  return useMemo(() => new Map(players.filter((p) => !p.kicked).map((p) => [p.user_id, p])), [players]);
}

export function activePlayers(players: PartyPlayer[]) {
  return players.filter((p) => !p.kicked);
}

export function Chip({ p, size = 40, label = true, dim = false }: { p?: PartyPlayer; size?: number; label?: boolean; dim?: boolean }) {
  if (!p) return null;
  return (
    <span className={`inline-flex items-center gap-2 ${dim ? "opacity-40" : ""}`}>
      <Avatar kind={p.avatar_kind} value={p.avatar} size={size} />
      {label && <span className="font-semibold">{p.display_name}</span>}
    </span>
  );
}

/** "5 / 8 answered" with avatars of who's done. */
export function AnsweredBar({ live, d, exclude = [] }: { live: Live; d: T; exclude?: string[] }) {
  const list = activePlayers(live.players).filter((p) => !exclude.includes(p.user_id));
  const done = list.filter((p) => live.answered.has(p.user_id)).length;
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {list.map((p) => (
        <span key={p.user_id} className={live.answered.has(p.user_id) ? "pg-pop" : "opacity-30 grayscale"}>
          <Avatar kind={p.avatar_kind} value={p.avatar} size={44} />
        </span>
      ))}
      <span className="ml-3 text-2xl font-bold"><span className="pg-num text-4xl">{done}/{list.length}</span> {d.answered}</span>
    </div>
  );
}

export function MyPoints({ live, d, me }: GameProps) {
  const pts = me ? live.event?.state.reveal?.points?.[me] ?? 0 : 0;
  return (
    <div className="pg-pop relative flex flex-col items-center gap-1">
      {pts > 0 && <Burst />}
      <div className={`pg-num text-7xl font-bold ${pts > 0 ? "text-pg-good" : "opacity-60"}`}>{pts > 0 ? <>+<CountUp value={pts} from={0} /></> : "0"}</div>
      <div className="opacity-70">{d.points}</div>
    </div>
  );
}

/** "Locked in, waiting for the others" — a small dialog in every skin. */
export function Waiting({ text }: { text: string }) {
  return (
    <div className="pg-card pg-dialog w-full px-6 py-7">
      <p className="text-lg font-semibold">{text}</p>
      <span aria-hidden className="pg-dots"><i /><i /><i /></span>
    </div>
  );
}

/** Bump this when a phone should forget local state between items. */
export function itemKey(live: Live) {
  return `${live.item?.id ?? "none"}:${live.event?.phase ?? ""}`;
}
