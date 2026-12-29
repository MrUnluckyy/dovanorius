"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { Live } from "@/lib/party/live";
import type { T } from "@/lib/party/i18n";
import { skinOf, type ScreenKey } from "@/lib/party/theme";
import { DEFAULT_SECONDS, DEFAULT_VOTE_SECONDS } from "@/lib/party/engine/scoring";
import type { LeaderRow, PartyPlayer } from "@/lib/party/types";
import { Avatar, Countdown, Leaderboard, ThemeRoot, Window, useTick, Fit, ScaleToFit } from "@/components/party/ui";
import { msLeft } from "@/lib/party/clock";
import { ReactionLayer } from "@/components/party/Reactions";
import { GAMES } from "@/components/party/games";
import { Assistant, DesktopExtras, Garland, PauseScreen, TvOverlay } from "@/components/party/Nineties";
import { Ambient, CountUp } from "@/components/party/Ambient";

/** The whole big screen for any skin. Pure: everything comes from `live` (real or a preview mock). */
export function TvView({ live, d, url, controls, tray, onKick, onResume }: {
  live: Live; d: T; url: string; controls?: React.ReactNode; tray?: React.ReactNode; onResume?: () => Promise<unknown>;
  /** host's TV only (never the preview or phones): remove / let back in a player from the lobby */
  onKick?: (userId: string, kicked: boolean) => Promise<unknown>;
}) {
  useTick(500);
  const iconRows = useIconRows();
  const ev = live.event;
  if (!ev) return null;
  const skin = skinOf(ev.theme);
  const nineties = skin.id === "nineties";
  const round = live.round;
  const Game = round ? GAMES[round.game].Tv : null;
  const active = live.players.filter((p) => !p.kicked);
  const timed = (ev.phase === "answer" || ev.phase === "vote") && ev.status === "live";
  const total = ev.phase === "vote" ? round?.config.vote_seconds ?? DEFAULT_VOTE_SECONDS : round ? round.config.seconds ?? DEFAULT_SECONDS[round.game] : undefined;
  const title = ev.theme.title || ev.title;
  const exe = (screen: ScreenKey) => skin.windowTitle?.(screen);

  let windowTitle: string | undefined;
  let body: React.ReactNode = null;
  let desktop: React.ReactNode = null;
  let iconCols = 0;

  if (ev.phase === "lobby" || ev.status === "draft") {
    windowTitle = exe("lobby");
    const icons = <PlayerIcons players={active} online={live.online} onKick={onKick} d={d} />;
    const kickedRow = onKick && <KickedRow players={live.players.filter((p) => p.kicked)} onKick={onKick} d={d} />;
    // desktop icons fill columns of six from the left, like a real desktop; the window moves over
    if (nineties) desktop = <><div className="pg-desktop-icons">{icons}</div><DesktopExtras d={d} /></>;
    iconCols = nineties ? Math.max(1, Math.ceil(active.length / iconRows)) : 0;
    body = (
      <div className="grid w-full grid-cols-[auto_1fr] items-center gap-14">
        <div className="flex flex-col items-center gap-4">
          <div className="pg-sunken"><QRCodeSVG value={url} size={nineties ? 260 : 300} bgColor="#ffffff" fgColor="#000000" /></div>
          <div className="text-xl font-semibold">{d.scanToJoin}</div>
          <div className="pg-num text-2xl opacity-80">{url.replace(/^https?:\/\//, "")}</div>
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <div>
            <div className="pg-num text-3xl opacity-70">{ev.year}</div>
            <Fit as="h1" max={130} min={44} maxHeight={300} className="pg-title w-full">{title}</Fit>
            {ev.theme.subtitle && <p className="mt-4 text-3xl opacity-80">{ev.theme.subtitle}</p>}
          </div>
          {nineties ? (
            <div className="flex items-center gap-4 text-xl font-bold">
              {d.players}
              <span className="pg-num bg-black px-3 py-1 text-4xl tracking-[0.2em] text-[#39ff14]">{String(active.length).padStart(4, "0")}</span>
              {kickedRow}
            </div>
          ) : (
            <>
              <div className="text-2xl font-bold">{d.players} <span className="pg-num">{active.length}</span></div>
              <div className="flex flex-wrap gap-4">{icons}</div>
              {kickedRow}
            </>
          )}
        </div>
      </div>
    );
  } else if (ev.phase === "intro" && round) {
    windowTitle = exe(round.game);
    body = (
      <div className="flex max-w-5xl flex-col items-center gap-7 py-6 text-center">
        <div className="text-2xl font-bold opacity-80">{d.round} <span className="pg-num text-4xl">{live.rounds.indexOf(round) + 1}</span> {d.of} <span className="pg-num text-4xl">{live.rounds.length}</span></div>
        <Fit as="h1" max={128} min={44} maxHeight={300} className="pg-title w-full text-center">{round.title || d.games[round.game].name}</Fit>
        {round.title && <div className="text-3xl font-semibold opacity-80">{d.games[round.game].name}</div>}
        {nineties
          ? <Assistant d={d} game={d.games[round.game].name} tip={d.games[round.game].rules} />
          : <Fit as="p" max={40} min={22} maxHeight={170} className="max-w-4xl text-center leading-snug">{d.games[round.game].rules}</Fit>}
      </div>
    );
  } else if ((ev.phase === "answer" || ev.phase === "vote" || ev.phase === "reveal") && Game && round) {
    windowTitle = exe(round.game);
    body = (
      <div className="flex w-full flex-col items-center gap-6">
        <Game live={live} d={d} />
      </div>
    );
  } else if (ev.phase === "scores") {
    windowTitle = exe("scores");
    body = (
      <div className={`w-full ${live.leaderboard.length > 6 ? "max-w-7xl" : "max-w-4xl"}`}>
        <Fit as="h1" max={88} min={40} className="pg-title mb-8 w-full text-center">{d.roundResults}{round ? `: ${round.title || d.games[round.game].name}` : ""}</Fit>
        {/* this round only: overall totals wait for the podium */}
        <Leaderboard rows={live.roundBoard} big limit={10} online={live.online} />
      </div>
    );
  } else if (ev.phase === "podium") {
    windowTitle = exe("podium");
    body = <Podium rows={live.leaderboard} title={d.finalResults} thanks={d.thanks} />;
  }

  const roundInfo = round && ev.phase !== "lobby" && ev.phase !== "podium"
    ? `${d.round} ${live.rounds.indexOf(round) + 1}/${live.rounds.length} — ${round.title || d.games[round.game].name}${ev.item_idx >= 0 && live.itemsInRound > 1 ? `, ${ev.item_idx + 1}/${live.itemsInRound}` : ""}`
    : null;

  return (
    <ThemeRoot theme={ev.theme} className="cursor-default">
      <Ambient on={ev.phase === "lobby" || ev.phase === "intro" || ev.phase === "scores" || ev.status === "draft"} />
      <Garland count={26} />
      <TvOverlay d={d} />
      <div style={{ "--pg-icon-rows": iconRows } as React.CSSProperties}>{desktop}</div>
      <div className="pg-tv" style={iconCols ? ({ "--pg-icon-cols": iconCols, "--pg-icon-rows": iconRows } as React.CSSProperties) : undefined} data-desktop={iconCols || undefined}>
        <header className="pg-tv-bar">
          {nineties ? (
            <>
              <span className="pg-start"><span className="text-xl">🎄</span> Start</span>
              <span className="pg-task">{windowTitle ?? title}</span>
              {roundInfo && <span className="pg-task hidden xl:block">{roundInfo}</span>}
            </>
          ) : (
            <>
              <Fit as="span" max={32} min={18} className="pg-title max-w-[40vw] whitespace-nowrap">{title}</Fit>
              {roundInfo && <span className="text-xl font-semibold opacity-75">{roundInfo}</span>}
            </>
          )}
          <span className="pg-tray">
            {tray}
            {ev.phase !== "lobby" && <span className="bg-white p-1 leading-none"><QRCodeSVG value={url} size={56} /></span>}
            {nineties && <Clock />}
          </span>
        </header>
        <main className="pg-tv-main">
          <Window title={windowTitle} urgent={timed && (msLeft(ev.phase_deadline) ?? Infinity) < 5000} className={nineties ? "max-w-[1500px]" : ""}>
            {/* the timer sits outside ScaleToFit at a fixed width, so it never grows or
                shrinks with whatever question or option list is under it */}
            {timed && body && (ev.phase === "answer" || ev.phase === "vote") && (
              <div className="mb-4 shrink-0" style={{ width: "min(48rem, 80vw)" }}>
                <Countdown deadline={ev.phase_deadline} total={total} started={ev.phase_started_at} big />
              </div>
            )}
            <ScaleToFit>{body}</ScaleToFit>
          </Window>
        </main>
        {controls && <footer className="pg-tv-controls">{controls}</footer>}
      </div>
      <ReactionLayer live={live} />
      {ev.status === "paused" && <PauseScreen d={d} nineties={nineties} onResume={onResume} />}
      {live.connection === "reconnecting" && <div className="fixed inset-x-0 top-0 z-50 bg-pg-bad py-1 text-center text-white">{d.connection}</div>}
    </ThemeRoot>
  );
}

/**
 * How many desktop icons fit in a column: the screen minus the garland, the
 * taskbar and the VHS date in the bottom-left corner (~117px per icon).
 */
function useIconRows() {
  const [rows, setRows] = useState(6);
  useEffect(() => {
    const fit = () => setRows(Math.max(2, Math.min(8, Math.floor((window.innerHeight - 190) / 117))));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return rows;
}

/** Players as icons; the newest one is "selected" (90s desktop) / highlighted. With onKick (host's TV) each has a ✕. */
function PlayerIcons({ players, online, onKick, d }: { players: PartyPlayer[]; online: Set<string>; onKick?: (userId: string, kicked: boolean) => Promise<unknown>; d: T }) {
  const newest = players.reduce<PartyPlayer | null>((a, p) => (!a || p.joined_at > a.joined_at ? p : a), null);
  // a stray click must not remove a guest: the first click arms, the second (within 3 s) kicks
  const [armed, setArmed] = useState<string | null>(null);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(null), 3000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <>
      {players.map((p) => (
        <div key={p.user_id} className="pg-icon pg-pop relative" data-new={p.user_id === newest?.user_id || undefined}>
          <Avatar kind={p.avatar_kind} value={p.avatar} size={76} online={online.has(p.user_id)} />
          <span className="pg-icon-label">{armed === p.user_id ? `${d.kick}?` : p.display_name}</span>
          {onKick && (
            <button type="button" className="pg-kick" data-armed={armed === p.user_id || undefined}
              aria-label={`${d.kick}: ${p.display_name}`} title={`${d.kick}: ${p.display_name}`}
              onClick={() => {
                if (armed !== p.user_id) return setArmed(p.user_id);
                setArmed(null);
                void onKick(p.user_id, true).catch(console.error);
              }}>
              {armed === p.user_id ? "✓" : "✕"}
            </button>
          )}
        </div>
      ))}
    </>
  );
}

/** Host's TV lobby: who was kicked, with a way back in (mis-clicks happen). */
function KickedRow({ players, onKick, d }: { players: PartyPlayer[]; onKick: (userId: string, kicked: boolean) => Promise<unknown>; d: T }) {
  if (!players.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-base font-normal opacity-80">
      <span>{d.kickedList}:</span>
      {players.map((p) => (
        <button key={p.user_id} type="button" className="pg-btn pg-btn-ghost px-3 py-1 text-sm"
          onClick={() => void onKick(p.user_id, false).catch(console.error)}>
          {p.display_name} · {d.unkick}
        </button>
      ))}
    </div>
  );
}

function Clock() {
  const [now, setNow] = useState<string>("");
  useEffect(() => {
    const tick = () => setNow(new Date().toLocaleTimeString("lt-LT", { hour: "2-digit", minute: "2-digit" }));
    tick();
    const id = setInterval(tick, 10_000);
    return () => clearInterval(id);
  }, []);
  return <span className="pg-num text-2xl">{now}</span>;
}

export function Podium({ rows, title, thanks }: { rows: LeaderRow[]; title: string; thanks: string }) {
  // 2nd, 1st, 3rd on the steps; each step wears one of the skin's answer colours
  const order = [1, 0, 2];
  // steps sized by the screen height, so the 4th+ places below stay readable
  // instead of the whole podium being scaled down to half size
  const heights = ["min(13rem, 15dvh)", "min(18rem, 22dvh)", "min(9rem, 10dvh)"];
  return (
    <div className="flex w-full max-w-6xl flex-col items-center gap-5">
      <Fit as="h1" max={88} min={40} className="pg-title w-full text-center">{title}</Fit>
      <div className="flex items-end gap-6">
        {order.map((idx, i) => {
          const r = rows[idx];
          if (!r) return null;
          return (
            <div key={r.user_id} className="pg-rise flex w-64 flex-col items-center gap-3" style={{ animationDelay: `${[1200, 2400, 0][i]}ms` }}>
              <Avatar kind={r.avatar_kind} value={r.avatar} size={idx === 0 ? 120 : 90} />
              <Fit max={30} min={16} className="w-full text-center font-bold">{r.display_name}</Fit>
              <CountUp value={r.points} className="text-3xl" />
              <div className={`pg-answer pg-answer-${idx} w-full items-start justify-center pt-3`} style={{ height: heights[i] }}>
                <span className="pg-num text-6xl">{idx + 1}</span>
              </div>
            </div>
          );
        })}
      </div>
      {rows.length > 3 && (
        <div className="flex flex-wrap justify-center gap-3 text-xl">
          {rows.slice(3).map((r) => <span key={r.user_id} className="pg-card px-4 py-2"><span className="pg-num">{r.rank}</span> {r.display_name} <span className="pg-num">{r.points}</span></span>)}
        </div>
      )}
      <Fit as="p" max={60} min={28} className="pg-title w-full text-center">{thanks}</Fit>
    </div>
  );
}
