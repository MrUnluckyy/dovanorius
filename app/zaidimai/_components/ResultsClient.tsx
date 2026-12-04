"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { sb } from "@/lib/party/supabase";
import { usePartyT } from "@/lib/party/i18n";
import type { GameKind, LeaderRow, SessionRow } from "@/lib/party/types";
import { Avatar, Centered, ThemeRoot } from "@/components/party/ui";
import { GAMES } from "@/components/party/games";

type RoundPts = { round_idx: number; title: string; game: GameKind; user_id: string; points: number };

/** Final standings + per-round table, for the owner and the players. */
export function ResultsClient({ session }: { session: SessionRow }) {
  const d = usePartyT();
  const [board, setBoard] = useState<LeaderRow[] | null>(null);
  const [rounds, setRounds] = useState<RoundPts[]>([]);
  useEffect(() => {
    void (async () => {
      const [{ data: b }, { data: r }] = await Promise.all([
        sb().rpc("party_leaderboard", { p_session: session.id }),
        sb().rpc("party_round_points", { p_session: session.id }),
      ]);
      setBoard(((b ?? []) as LeaderRow[]).map((x) => ({ ...x, points: Number(x.points), rank: Number(x.rank) })));
      setRounds(((r ?? []) as RoundPts[]).map((x) => ({ ...x, points: Number(x.points) })));
    })();
  }, [session.id]);
  if (!board) return <ThemeRoot theme={session.theme}><Centered>🎄</Centered></ThemeRoot>;
  const list = [...new Map(rounds.map((r) => [r.round_idx, r])).values()].sort((a, b) => a.round_idx - b.round_idx);
  const cell = (uid: string, idx: number) => rounds.find((r) => r.user_id === uid && r.round_idx === idx)?.points ?? 0;
  return (
    <ThemeRoot theme={session.theme}>
      <div className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-6 p-5">
        <header className="text-center">
          <div className="text-sm uppercase tracking-[0.3em] text-pg-muted">{session.year}</div>
          <h1 className="font-pg-display text-5xl text-pg-accent2">{session.theme.title || session.title}</h1>
          <p className="text-pg-muted">{session.status === "finished" ? d.finalResults : d.scoreboard}</p>
        </header>
        <ol className="flex flex-col gap-2">
          {board.map((r) => (
            <li key={r.user_id} className="pg-card flex items-center gap-3 px-4 py-3">
              <span className="w-8 text-xl font-bold">{["🥇", "🥈", "🥉"][r.rank - 1] ?? r.rank}</span>
              <Avatar kind={r.avatar_kind} value={r.avatar} size={44} />
              <span className="flex-1 text-lg font-semibold">{r.display_name}</span>
              <span className="text-xl font-bold tabular-nums">{r.points}</span>
            </li>
          ))}
        </ol>
        {list.length > 0 && (
          <div className="pg-card overflow-x-auto p-3">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-pg-muted">
                  <th className="p-2 text-left">{d.players}</th>
                  {list.map((r) => <th key={r.round_idx} className="p-2" title={r.title || d.games[r.game].name}>{GAMES[r.game].icon} {r.round_idx + 1}</th>)}
                </tr>
              </thead>
              <tbody>
                {board.map((p) => (
                  <tr key={p.user_id} className="border-t border-black/10">
                    <td className="p-2">{p.display_name}</td>
                    {list.map((r) => <td key={r.round_idx} className="p-2 text-center tabular-nums">{cell(p.user_id, r.round_idx)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Link className="text-center text-sm text-pg-muted underline" href="/zaidimai">{d.backToGames}</Link>
      </div>
    </ThemeRoot>
  );
}
