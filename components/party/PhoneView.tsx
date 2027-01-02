"use client";

import Link from "next/link";
import type { Live } from "@/lib/party/live";
import type { T } from "@/lib/party/i18n";
import { skinOf, type ScreenKey } from "@/lib/party/theme";
import { DEFAULT_SECONDS, DEFAULT_VOTE_SECONDS } from "@/lib/party/engine/scoring";
import { Avatar, Countdown, ThemeRoot, Window, Fit, ScaleToFit } from "@/components/party/ui";
import { ReactionBar } from "@/components/party/Reactions";
import { GAMES } from "@/components/party/games";
import { itemKey } from "@/components/party/games/common";
import { Garland, PauseScreen } from "@/components/party/Nineties";
import { Ambient, CountUp } from "@/components/party/Ambient";

/** One player's phone for any skin. Pure: everything comes from `live` (real or a preview mock). */
export function PhoneView({ live, d, userId, code, top, onResume, onEditMe }: { live: Live; d: T; userId: string; code: string; top?: React.ReactNode; onResume?: () => Promise<unknown>; /** lobby only: change name or picture */ onEditMe?: () => void }) {
  const ev = live.event;
  if (!ev) return null;
  const skin = skinOf(ev.theme);
  const exe = (screen: ScreenKey) => skin.windowTitle?.(screen);
  const me = live.players.find((p) => p.user_id === userId);
  const round = live.round;
  const Game = round ? GAMES[round.game].Phone : null;
  // during the night a phone shows this round's points and place; the total waits for the podium
  const myRow = (ev.phase === "podium" ? live.leaderboard : live.roundBoard).find((r) => r.user_id === userId);
  const total = ev.phase === "vote" ? round?.config.vote_seconds ?? DEFAULT_VOTE_SECONDS : round ? round.config.seconds ?? DEFAULT_SECONDS[round.game] : undefined;

  let title: string | undefined = exe("lobby");
  let body: React.ReactNode = null;
  if (ev.phase === "lobby") {
    body = (
      <div className="flex flex-col items-center gap-5">
        {me && <span className="pg-pop"><Avatar kind={me.avatar_kind} value={me.avatar} size={128} className="pg-idle" /></span>}
        <Fit max={44} min={22} className="pg-title w-full text-center">{me?.display_name}</Fit>
        {onEditMe && <button type="button" className="pg-btn pg-btn-ghost px-5 py-2.5 text-base" onClick={onEditMe}>✏️ {d.editMe}</button>}
        <p className="text-lg">{d.waitingStart}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {live.players.filter((p) => !p.kicked && p.user_id !== userId).map((p) => (
            <Avatar key={p.user_id} kind={p.avatar_kind} value={p.avatar} size={40} online={live.online.has(p.user_id)} />
          ))}
        </div>
      </div>
    );
  } else if (ev.phase === "intro" && round) {
    title = exe(round.game);
    body = (
      <div className="flex flex-col items-center gap-4">
        <div className="font-bold opacity-80">{d.round} <span className="pg-num text-2xl">{live.rounds.indexOf(round) + 1}</span></div>
        <Fit as="h2" max={42} min={20} maxHeight={150} className="pg-title w-full text-center">{round.title || d.games[round.game].name}</Fit>
        <p className="text-lg leading-snug">{d.games[round.game].rules}</p>
        <p className="pg-card px-4 py-2 text-base font-semibold">{d.lookAtTv}</p>
      </div>
    );
  } else if ((ev.phase === "answer" || ev.phase === "vote" || ev.phase === "reveal") && Game && round) {
    title = exe(round.game);
    body = <Game key={itemKey(live)} live={live} d={d} me={userId} />;
  } else if (ev.phase === "scores" || ev.phase === "podium") {
    title = exe(ev.phase === "podium" ? "podium" : "scores");
    body = (
      <div className="flex flex-col items-center gap-3">
        <div className="font-bold opacity-80">{ev.phase === "podium" ? d.finalResults : d.roundResults}</div>
        <div className="pg-title pg-pop text-[7rem]">{myRow ? `#${myRow.rank}` : "…"}</div>
        <div className="text-2xl font-bold"><CountUp value={myRow?.points ?? 0} className="text-5xl" /> {d.points}</div>
        {ev.phase === "podium" && <Fit as="p" max={36} min={20} className="pg-title mt-4 w-full text-center">{d.thanks}</Fit>}
        {ev.phase === "podium" && <Link className="pg-btn pg-btn-ghost" href={`/zaidimai/${code}/rezultatai`}>{d.finalResults}</Link>}
      </div>
    );
  }

  const showTimer = (ev.phase === "answer" || ev.phase === "vote") && ev.status === "live";
  const showReactions = ["lobby", "intro", "reveal", "scores", "podium"].includes(ev.phase);
  return (
    <ThemeRoot theme={ev.theme}>
      <Ambient on={["lobby", "intro", "scores", "podium"].includes(ev.phase)} />
      <Garland count={9} />
      {top}
      <div className="pg-phone">
        <header className="pg-phone-bar">
          {me && <Avatar kind={me.avatar_kind} value={me.avatar} size={36} />}
          <span className="font-bold">{me?.display_name}</span>
          <span className="ml-auto font-bold"><CountUp value={myRow?.points ?? 0} className="text-2xl" /> {d.points}</span>
        </header>
        <Window title={title}>
          {showTimer && <div className="mb-4 w-full"><Countdown deadline={ev.phase_deadline} total={total} started={ev.phase_started_at} /></div>}
          <div className="pg-phone-body w-full"><ScaleToFit>{body}</ScaleToFit></div>
        </Window>
        {showReactions && <ReactionBar live={live} me={userId} />}
      </div>
      {live.connection === "reconnecting" && <div className="fixed inset-x-0 top-0 z-50 bg-pg-bad py-1 text-center text-sm text-white">{d.connection}</div>}
      {ev.status === "paused" && <PauseScreen d={d} nineties={skin.id === "nineties"} compact onResume={onResume} />}
    </ThemeRoot>
  );
}
