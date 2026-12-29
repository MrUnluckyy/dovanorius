"use client";

import { useState } from "react";
import { useLiveEvent } from "@/lib/party/live";
import { errorText, usePartyT } from "@/lib/party/i18n";
import { adjustBonus, jumpToRound, kick } from "@/lib/party/engine/host";
import { DEFAULT_SECONDS, DEFAULT_VOTE_SECONDS } from "@/lib/party/engine/scoring";
import { Avatar, Countdown, Loading, ThemeRoot } from "@/components/party/ui";
import { HostControls } from "@/components/party/HostControls";
import { GAMES } from "@/components/party/games";

export function RemoteClient({ sessionId, tvHref }: { sessionId: string; tvHref: string }) {
  return <Remote eventId={sessionId} tvHref={tvHref} />;
}

function Remote({ eventId, tvHref }: { eventId: string; tvHref: string }) {
  const live = useLiveEvent(eventId, "host");
  const ev = live.event;
  const d = usePartyT();
  const [err, setErr] = useState("");
  if (!ev) return <ThemeRoot><Loading /></ThemeRoot>;
  const run = (fn: () => Promise<unknown>) => {
    setErr("");
    fn().catch((e) => { console.error(e); setErr(errorText(d, e)); });
  };
  const small = "min-h-11 min-w-11 rounded-lg bg-black/10 px-2 text-sm font-semibold active:scale-95";
  const round = live.round;
  const points = new Map((ev.phase === "podium" ? live.leaderboard : live.roundBoard).map((r) => [r.user_id, r.points]));
  const total = ev.phase === "vote" ? round?.config.vote_seconds ?? DEFAULT_VOTE_SECONDS : round ? round.config.seconds ?? DEFAULT_SECONDS[round.game] : undefined;
  return (
    <ThemeRoot theme={ev.theme}>
      <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 p-4">
        <header className="pg-card p-4">
          <div className="flex items-center justify-between">
            <span className="font-pg-display text-2xl text-pg-accent2">{ev.theme.title || ev.title}</span>
            <span className="text-sm text-pg-muted">{d.status[ev.status]}</span>
          </div>
          <div className="mt-1 text-sm text-pg-muted">
            {d.phases[ev.phase]}
            {round && ` · ${d.round} ${live.rounds.indexOf(round) + 1}: ${round.title || d.games[round.game].name}`}
            {ev.item_idx >= 0 && ` · ${ev.item_idx + 1}/${live.itemsInRound}`}
          </div>
          {(ev.phase === "answer" || ev.phase === "vote") && (
            <div className="mt-3"><Countdown deadline={ev.phase_deadline} total={total} started={ev.phase_started_at} /></div>
          )}
          {(ev.phase === "answer" || ev.phase === "vote") && (
            <div className="mt-2 text-sm">{live.answered.size} / {live.players.filter((p) => !p.kicked).length} {d.answered}</div>
          )}
        </header>
        {live.item && (
          <div className="pg-card p-3 text-sm">
            {live.item.content.question || live.item.content.prompt || live.item.content.emojis || live.item.content.label}
          </div>
        )}
        {ev.status === "draft" && (
          <div className="pg-card flex flex-col gap-3 p-4 text-center">
            <p>{d.remoteDraft}</p>
            <a className="pg-btn" href={tvHref} target="_blank" rel="noreferrer">📺 {d.openTv}</a>
          </div>
        )}
        <HostControls live={live} d={d} compact />
        {err && <p role="alert" className="pg-card p-3 text-center font-semibold text-pg-bad">{err}</p>}

        <section className="pg-card p-3">
          <h3 className="mb-2 font-semibold">{d.players} ({live.players.filter((p) => !p.kicked).length})</h3>
          <ul className="flex flex-col gap-2">
            {live.players.map((p) => (
              <li key={p.user_id} className={`flex items-center gap-2 ${p.kicked ? "opacity-40" : ""}`}>
                <Avatar kind={p.avatar_kind} value={p.avatar} size={32} online={live.online.has(p.user_id)} />
                <span className="flex-1 truncate">{p.display_name}</span>
                <span className="w-14 text-right tabular-nums text-pg-muted">{points.get(p.user_id) ?? 0}</span>
                <button className={small} aria-label={`${p.display_name}: −100`} onClick={() => run(() => adjustBonus(ev.id, p.user_id, -100))}>−100</button>
                <button className={small} aria-label={`${p.display_name}: +100`} onClick={() => run(() => adjustBonus(ev.id, p.user_id, 100))}>+100</button>
                <button className={small} onClick={() => { if (p.kicked || window.confirm(d.kickConfirm.replace("{name}", p.display_name))) run(() => kick(ev.id, p.user_id, !p.kicked)); }}>{p.kicked ? d.unkick : d.kick}</button>
              </li>
            ))}
          </ul>
        </section>

        <section className="pg-card p-3">
          <h3 className="mb-2 font-semibold">{d.editor.program}</h3>
          <ul className="flex flex-col gap-1">
            {live.rounds.map((r, n) => (
              <li key={r.id}>
                <button className={`w-full rounded-lg px-3 py-2 text-left ${r.idx === ev.round_idx ? "bg-pg-accent/40" : "bg-white/5"}`}
                  onClick={() => { if (window.confirm(d.jumpConfirm)) run(() => jumpToRound(ev.id, r.idx)); }}>
                  {GAMES[r.game].icon} {n + 1}. {r.title || d.games[r.game].name}
                </button>
              </li>
            ))}
          </ul>
        </section>
        <a className="text-center text-sm text-pg-muted underline" href={tvHref} target="_blank" rel="noreferrer">{d.openTv}</a>
      </div>
    </ThemeRoot>
  );
}

