"use client";

import { useEffect, useRef, useState } from "react";
import type { Live } from "@/lib/party/live";
import { errorText, type T } from "@/lib/party/i18n";
import { msLeft } from "@/lib/party/clock";
import { MULTI_TRY } from "@/lib/party/engine/scoring";
import { addTime, advance, pause, playAgain, restartItem, resume } from "@/lib/party/engine/host";

/** Buttons for the host (TV bottom bar and the remote). */
export function HostControls({ live, d, compact = false }: { live: Live; d: T; compact?: boolean }) {
  const ev = live.event;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // play again wipes the scores, repeat wipes this question's answers: the first tap
  // arms, a second one (within 4 s) does it
  const [armed, setArmed] = useState<"again" | "restart" | null>(null);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(null), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  const version = ev?.version;
  useEffect(() => { setArmed(null); }, [version]);
  if (!ev) return null;
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    // a button that silently does nothing looks exactly like a frozen game
    try { await fn(); setErr(null); } catch (e) { console.error(e); setErr(errorText(d, e)); } finally { setBusy(false); }
  };
  const timed = ev.phase === "answer" || ev.phase === "vote";
  const cls = compact ? "pg-btn py-4 text-lg" : "pg-btn";
  return (
    <div className={`flex flex-wrap items-center gap-2 ${compact ? "grid grid-cols-2" : ""}`}>
      {ev.status !== "draft" && ev.status !== "finished" && (
        <button className={`${cls} ${compact ? "col-span-2 py-6 text-2xl" : ""}`} disabled={busy || ev.status === "paused"} onClick={() => run(() => advance(ev.id, ev.version))}>
          {ev.phase === "lobby" ? `▶ ${d.start}` : `⏭ ${d.next}`}
        </button>
      )}
      {ev.status === "live" && timed && <button className={`${cls} pg-btn-ghost`} disabled={busy} onClick={() => run(() => pause(ev.id))}>⏸ {d.pause}</button>}
      {ev.status === "paused" && <button className={cls} disabled={busy} onClick={() => run(() => resume(ev.id))}>▶ {d.resume}</button>}
      {timed && ev.status === "live" && <button className={`${cls} pg-btn-ghost`} disabled={busy} onClick={() => run(() => addTime(ev.id, 15))}>⏱ {d.plus15}</button>}
      {ev.status === "finished" && (
        <button className={`${cls} ${compact ? "col-span-2 py-6 text-2xl" : ""}`} disabled={busy}
          onClick={() => armed === "again" ? run(() => playAgain(ev.id)).then(() => setArmed(null)) : setArmed("again")}>
          {armed === "again" ? `⚠️ ${d.playAgainConfirm}` : `↺ ${d.playAgain}`}
        </button>
      )}
      {(timed || ev.phase === "reveal") && <button className={`${cls} ${armed === "restart" ? "" : "pg-btn-ghost"}`} disabled={busy}
        onClick={() => armed === "restart" ? run(() => restartItem(ev.id)).then(() => setArmed(null)) : setArmed("restart")}>{armed === "restart" ? `⚠️ ${d.restartConfirm}` : `↺ ${d.restart}`}</button>}
      {err && <span role="alert" className={`text-sm font-bold text-red-500 ${compact ? "col-span-2" : ""}`}>{err}</span>}
    </div>
  );
}

/**
 * TV-only: advance automatically when the timer runs out or everyone is done.
 * CAS on version means a simultaneous manual press is harmless.
 */
export function useAutoAdvance(live: Live) {
  const tried = useRef(-1);
  const { event: ev, round, players, answered, solved } = live;
  useEffect(() => {
    if (!ev || ev.status !== "live" || (ev.phase !== "answer" && ev.phase !== "vote") || !round) return;
    const active = players.filter((p) => !p.kicked).map((p) => p.user_id);
    const eligible = round.game === "draw" ? active.filter((p) => p !== ev.state.drawer_id) : active;
    const allDone = eligible.length > 0 && (
      ev.phase === "answer" && MULTI_TRY[round.game]
        ? eligible.every((p) => solved.includes(p))
        : eligible.every((p) => answered.has(p))
    );
    // One attempt per version, but a failed or no-op attempt (network blip,
    // expired session, item not loaded yet) unlocks again after 3 s. Locking
    // forever on a failure left the TV stuck until someone reloaded it.
    const version = ev.version;
    const go = () => {
      if (tried.current === version) return;
      tried.current = version;
      const unlock = () => setTimeout(() => { if (tried.current === version) tried.current = -1; }, 3000);
      advance(ev.id, version).then((ok) => { if (!ok) unlock(); }, (e) => { console.error(e); unlock(); });
    };
    // Polling (rather than a one-shot timer) is what lets the retry happen.
    // grace for in-flight submissions: the DB accepts until deadline + 1.5 s
    const armedAt = Date.now();
    const id = setInterval(() => {
      if (allDone ? Date.now() - armedAt >= 1200 : (msLeft(ev.phase_deadline) ?? 1) <= -1600) go();
    }, 250);
    return () => clearInterval(id);
  }, [ev, round, players, answered, solved]);
}
