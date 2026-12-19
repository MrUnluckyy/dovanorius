"use client";

import { useEffect, useRef, useState } from "react";
import type { Live } from "@/lib/party/live";
import type { T } from "@/lib/party/i18n";
import { msLeft } from "@/lib/party/clock";
import { MULTI_TRY } from "@/lib/party/engine/scoring";
import { addTime, advance, openLobby, pause, playAgain, restartItem, resume } from "@/lib/party/engine/host";

/** Buttons for the host (TV bottom bar and the remote). */
export function HostControls({ live, d, compact = false }: { live: Live; d: T; compact?: boolean }) {
  const ev = live.event;
  const [busy, setBusy] = useState(false);
  // play again wipes the scores: first tap arms, second tap (within 4 s) does it
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  if (!ev) return null;
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); } catch (e) { console.error(e); } finally { setBusy(false); }
  };
  const timed = ev.phase === "answer" || ev.phase === "vote";
  const cls = compact ? "pg-btn py-4 text-lg" : "pg-btn";
  return (
    <div className={`flex flex-wrap items-center gap-2 ${compact ? "grid grid-cols-2" : ""}`}>
      {ev.status === "draft" && <button className={cls} disabled={busy} onClick={() => run(() => openLobby(ev.id))}>{d.openLobby}</button>}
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
          onClick={() => armed ? run(() => playAgain(ev.id)).then(() => setArmed(false)) : setArmed(true)}>
          {armed ? `⚠️ ${d.playAgainConfirm}` : `↺ ${d.playAgain}`}
        </button>
      )}
      {(timed || ev.phase === "reveal") && <button className={`${cls} pg-btn-ghost`} disabled={busy} onClick={() => run(() => restartItem(ev.id))}>↺ {d.restart}</button>}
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
    const go = () => {
      if (tried.current === ev.version) return;
      tried.current = ev.version;
      void advance(ev.id, ev.version).catch(console.error);
    };
    if (allDone) {
      const t = setTimeout(go, 1200);
      return () => clearTimeout(t);
    }
    const id = setInterval(() => {
      const left = msLeft(ev.phase_deadline);
      if (left !== null && left <= 0) {
        // grace for in-flight submissions (DB accepts until deadline + 1.5 s)
        setTimeout(go, 1600);
        clearInterval(id);
      }
    }, 200);
    return () => clearInterval(id);
  }, [ev, round, players, answered, solved]);
}
