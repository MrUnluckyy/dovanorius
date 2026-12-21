"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { sb } from "@/lib/party/supabase";
import { setServerNow } from "@/lib/party/clock";
import { roundRanking } from "@/lib/party/engine/scoring";
import { playable, type PartyPlayer, type SessionRow, type Item, type LeaderRow, type Round, type Submission } from "@/lib/party/types";

/**
 * Live view of one event (SPEC §3.3).
 * DB is the truth; broadcasts are notifications. Refetch on (re)connect and on position changes.
 */

export type Role = "tv" | "host" | "player";
type EphemeralHandler = (payload: Record<string, unknown>) => void;
export type SubmissionPing = { item_id: string; user_id: string; phase: string; attempt: number; is_correct: boolean | null; at: string };

export type Live = {
  event: SessionRow | null;
  players: PartyPlayer[];
  rounds: Round[];
  round: Round | null;
  item: Item | null;
  itemsInRound: number;
  /** overall totals: kept for the podium, the remote and results */
  leaderboard: LeaderRow[];
  /** the current round only: shown during the night, so the overall winner stays a surprise */
  roundBoard: LeaderRow[];
  /** player ids that submitted in the current item+phase */
  answered: Set<string>;
  /** players who solved the current item (multi-try games), in order */
  solved: string[];
  /** this player's own submissions for the current item */
  mine: Submission[];
  online: Set<string>;
  connection: "connecting" | "live" | "reconnecting";
  send: (event: string, payload: Record<string, unknown>) => void;
  on: (event: string, handler: EphemeralHandler) => () => void;
  refetch: () => Promise<void>;
};

const EPHEMERAL = ["tap", "stroke", "clear", "draw_sync", "draw_sync_req", "react"];

export function useLiveEvent(eventId: string | null, role: Role, playerId?: string | null): Live {
  const [event, setEvent] = useState<SessionRow | null>(null);
  const [players, setPlayers] = useState<PartyPlayer[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [roundItems, setRoundItems] = useState<Item[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderRow[]>([]);
  const [roundBoard, setRoundBoard] = useState<LeaderRow[]>([]);
  const [subs, setSubs] = useState<SubmissionPing[]>([]);
  const [mineAll, setMine] = useState<Submission[]>([]);
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [connection, setConnection] = useState<Live["connection"]>("connecting");

  const eventRef = useRef<SessionRow | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const handlers = useRef(new Map<string, Set<EphemeralHandler>>());
  const roundsRef = useRef<Round[]>([]);

  // Every load is numbered; a response from an older load never overwrites a newer one.
  // (Out-of-order responses used to leave a phone without the current item: no buttons.)
  const loadSeq = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadPosition = useCallback(async (ev: SessionRow, allRounds: Round[], attempt = 0): Promise<void> => {
    const seq = ++loadSeq.current;
    const fresh = () => seq === loadSeq.current;
    const round = allRounds.find((r) => r.idx === ev.round_idx);
    const client = sb();

    const wantBoard = ["reveal", "scores", "podium", "intro", "lobby"].includes(ev.phase) || role !== "player";
    const [itemsRes, boardRes, roundRes] = await Promise.all([
      round ? client.from("party_items").select("*").eq("round_id", round.id).order("idx") : Promise.resolve({ data: [] }),
      wantBoard ? client.rpc("party_leaderboard", { p_session: ev.id }) : Promise.resolve({ data: null }),
      wantBoard && round
        ? client.from("party_scores").select("user_id, points").eq("session_id", ev.id).eq("round_id", round.id)
        : Promise.resolve({ data: null }),
    ]);
    if (!fresh()) return;
    const list = (itemsRes.data ?? []) as Item[];
    setRoundItems(list);
    if (boardRes.data) {
      const totals = (boardRes.data as LeaderRow[]).map((r) => ({ ...r, points: Number(r.points), rank: Number(r.rank) }));
      setLeaderboard(totals);
      setRoundBoard(roundRanking(totals, (roundRes.data ?? []) as { user_id: string; points: number }[]));
    }

    const current = ev.item_idx >= 0 ? list.find((i) => i.idx === ev.item_idx) : undefined;
    if (ev.item_idx >= 0 && round && !current) {
      // the item isn't visible yet (commit/replication lag): try again shortly, never give up silently
      if (retryTimer.current) clearTimeout(retryTimer.current);
      retryTimer.current = setTimeout(() => {
        if (fresh() && eventRef.current?.version === ev.version) void loadPosition(ev, allRounds, attempt + 1);
      }, Math.min(400 * (attempt + 1), 2000));
      return;
    }
    if (!current) {
      setSubs([]);
      setMine([]);
      return;
    }
    // who already answered the current item (hosts see all rows, players only their own: RLS)
    const { data } = await client.from("party_submissions")
      .select("id, item_id, user_id, phase, attempt, is_correct, created_at, payload, session_id")
      .eq("item_id", current.id).order("id");
    if (!fresh()) return;
    const rows = (data ?? []) as Submission[];
    setSubs(rows.map((s) => ({ item_id: s.item_id, user_id: s.user_id, phase: s.phase, attempt: s.attempt, is_correct: s.is_correct, at: s.created_at })));
    setMine(playerId ? rows.filter((s) => s.user_id === playerId) : []);
  }, [role, playerId]);

  /** The only way the event row changes: never backwards. Returns whether the show moved. */
  const applyEvent = useCallback((next: SessionRow): "stale" | "moved" | "same" => {
    const cur = eventRef.current;
    if (cur && next.version < cur.version) return "stale";
    if (cur && next.version === cur.version) return "same";
    const moved = !cur || cur.round_idx !== next.round_idx || cur.item_idx !== next.item_idx || cur.phase !== next.phase || cur.status !== next.status;
    eventRef.current = next;
    setEvent(next);
    return moved ? "moved" : "same";
  }, []);

  const refetch = useCallback(async () => {
    if (!eventId) return;
    const client = sb();
    const t0 = Date.now();
    const [{ data: ev }, { data: ps }, { data: rs }, { data: now }] = await Promise.all([
      client.from("party_sessions").select("*").eq("id", eventId).single(),
      client.from("party_players").select("*").eq("session_id", eventId).order("joined_at"),
      client.from("party_rounds").select("*").eq("session_id", eventId).order("idx"),
      client.rpc("party_server_now"),
    ]);
    if (typeof now === "string") setServerNow(now, (t0 + Date.now()) / 2);
    if (!ev) return;
    roundsRef.current = playable((rs ?? []) as Round[]);
    setPlayers((ps ?? []) as PartyPlayer[]);
    setRounds(roundsRef.current);
    if (applyEvent(ev as SessionRow) === "stale") return;
    await loadPosition(eventRef.current!, roundsRef.current);
  }, [eventId, loadPosition, applyEvent]);

  // Safety net: realtime is a notification, not a guarantee. Check the row every few
  // seconds so a dropped message costs ~2 s instead of a whole question.
  useEffect(() => {
    if (!eventId) return;
    const id = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const { data } = await sb().from("party_sessions").select("*").eq("id", eventId).maybeSingle();
      if (!data) return;
      const res = applyEvent(data as SessionRow);
      if (res === "moved") void loadPosition(data as SessionRow, roundsRef.current);
      else if (res === "same" && role !== "player") void loadPosition(eventRef.current!, roundsRef.current);
    }, role === "tv" ? 3000 : 2000);
    return () => clearInterval(id);
  }, [eventId, role, applyEvent, loadPosition]);

  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;
    let channel: RealtimeChannel | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;
    const client = sb();
    const presenceKey = role === "player" && playerId ? playerId : `${role}-${Math.random().toString(36).slice(2, 10)}`;

    // (Re)build the private channel. Called again whenever it errors, times out or
    // closes on its own (phone slept, network blip, expired token): the library does
    // not always recover a private channel by itself, so we never rely on it.
    const connect = async () => {
      if (cancelled) return;
      if (channel) { const old = channel; channel = null; void client.removeChannel(old); }
      await client.realtime.setAuth(); // current token, refreshed if it expired
      if (cancelled) return;
      const ch = client.channel(`party:${eventId}`, {
        config: { private: true, broadcast: { self: false }, presence: { key: presenceKey, enabled: true } },
      });
      channel = ch;
      channelRef.current = ch;

      ch.on("broadcast", { event: "session" }, ({ payload }) => {
        const next = payload as SessionRow;
        setServerNow(next.server_now);
        const prev = eventRef.current?.version ?? -1;
        const res = applyEvent(next);
        if (res === "stale") return;
        if (next.version > prev + 1) void refetch(); // missed something: reload everything
        else if (res === "moved" || next.phase === "reveal" || next.phase === "scores" || role !== "player") {
          void loadPosition(next, roundsRef.current);
        }
      });
      ch.on("broadcast", { event: "players" }, ({ payload }) => {
        const p = payload as PartyPlayer;
        setPlayers((cur) => {
          const i = cur.findIndex((x) => x.user_id === p.user_id);
          if (i < 0) return [...cur, p];
          const copy = cur.slice();
          copy[i] = p;
          return copy;
        });
      });
      ch.on("broadcast", { event: "submission" }, ({ payload }) => {
        const sp = payload as SubmissionPing;
        setSubs((cur) => [...cur, sp]);
      });
      for (const name of EPHEMERAL) {
        ch.on("broadcast", { event: name }, ({ payload }) => {
          handlers.current.get(name)?.forEach((h) => h(payload as Record<string, unknown>));
        });
      }
      ch.on("presence", { event: "sync" }, () => {
        setOnline(new Set(Object.keys(ch.presenceState() ?? {})));
      });
      ch.subscribe(async (status) => {
        if (cancelled || channel !== ch) return; // an old channel we already replaced
        if (status === "SUBSCRIBED") {
          attempts = 0;
          setConnection("live");
          await ch.track({ role, at: new Date().toISOString() });
          await refetch(); // anything that happened while we were away
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setConnection("reconnecting");
          if (retry) clearTimeout(retry);
          attempts += 1;
          retry = setTimeout(() => void connect(), Math.min(1000 * attempts, 10_000));
        }
      });
    };

    void (async () => {
      await refetch();
      await connect();
    })();

    // phones sleep: on wake, resync now and reconnect if the channel is not live
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      void refetch();
      if (channel?.state !== "joined") { attempts = 0; void connect(); }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);

    return () => {
      cancelled = true;
      if (retry) clearTimeout(retry);
      if (retryTimer.current) clearTimeout(retryTimer.current);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
      if (channel) void client.removeChannel(channel);
      channelRef.current = null;
    };
  }, [eventId, role, playerId, refetch, loadPosition, applyEvent]);

  const send = useCallback((name: string, payload: Record<string, unknown>) => {
    void channelRef.current?.send({ type: "broadcast", event: name, payload });
  }, []);

  const on = useCallback((name: string, handler: EphemeralHandler) => {
    const set = handlers.current.get(name) ?? new Set();
    set.add(handler);
    handlers.current.set(name, set);
    return () => {
      set.delete(handler);
    };
  }, []);

  const round = useMemo(() => rounds.find((r) => r.idx === event?.round_idx) ?? null, [rounds, event?.round_idx]);
  const item = useMemo(() => roundItems.find((i) => i.idx === event?.item_idx) ?? null, [roundItems, event?.item_idx]);

  // Only ever the current item's: when the show moves on, the previous item's
  // answers must not leak into the new one while its own are still loading.
  const mine = useMemo(() => (item ? mineAll.filter((m) => m.item_id === item.id) : []), [mineAll, item]);

  const { answered, solved } = useMemo(() => {
    const a = new Set<string>();
    const s: string[] = [];
    for (const x of subs) {
      if (!item || x.item_id !== item.id) continue;
      if (x.phase === event?.phase) a.add(x.user_id);
      if (x.is_correct && x.phase === "answer" && !s.includes(x.user_id)) s.push(x.user_id);
    }
    return { answered: a, solved: s };
  }, [subs, item, event?.phase]);

  return {
    event, players, rounds, round, item, itemsInRound: roundItems.length, leaderboard, roundBoard,
    answered, solved, mine, online, connection, send, on, refetch,
  };
}

