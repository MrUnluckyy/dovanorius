"use client";

import { useState } from "react";
import { errorText } from "@/lib/party/i18n";
import { Avatar, Fit } from "@/components/party/ui";
import { AnsweredBar, Chip, MyPoints, Waiting, activePlayers, submit, usePlayerMap, type GameProps } from "./common";

export function MostLikelyPhone({ live, d, me }: GameProps) {
  const item = live.item;
  const ev = live.event;
  const already = live.mine.find((s) => s.phase === "answer")?.payload.user_id as string | undefined;
  const [voted, setVoted] = useState<string | undefined>();
  const [err, setErr] = useState("");
  const byId = usePlayerMap(live.players);
  if (!item || !ev) return null;
  const target = voted ?? already ?? (me ? ev?.state.reveal?.picks?.[me] : undefined);

  if (ev.phase === "reveal") {
    return (
      <div className="flex w-full flex-col items-center gap-4">
        <p className="text-center text-pg-muted text-pretty">{item.content.prompt}</p>
        <div className="flex flex-wrap justify-center gap-3">{(ev.state.reveal?.winners ?? []).map((w) => <Chip key={w} p={byId.get(w)} size={64} />)}</div>
        {target
          ? <div className="flex items-center gap-2 text-pg-muted">{d.youVotedFor} <Chip p={byId.get(target)} size={28} /></div>
          : <div className="text-pg-muted">{d.noAnswer}</div>}
        <MyPoints live={live} d={d} me={me} />
      </div>
    );
  }
  if (target) {
    return (
      <div className="flex w-full flex-col items-center gap-4">
        <p className="text-center text-pg-muted text-pretty">{item.content.prompt}</p>
        <Chip p={byId.get(target)} size={88} />
        <Waiting text={d.waitingOthers} />
      </div>
    );
  }
  return (
    <div className="flex w-full flex-col gap-4">
      <p className="text-lg font-semibold leading-snug">{item.content.prompt}</p>
      <p className="text-pg-muted">{d.mostLikelyPick}</p>
      <div className="grid grid-cols-3 gap-2">
        {/* you can vote for yourself too: you come first, marked "Aš" */}
        {[...activePlayers(live.players)].sort((a, b) => Number(b.user_id === me) - Number(a.user_id === me)).map((p) => (
          <button key={p.user_id} className="pg-card flex min-w-0 flex-col items-center gap-1 p-2 active:scale-95"
            onClick={async () => {
              if (voted) return;
              setVoted(p.user_id);
              if (navigator.vibrate) navigator.vibrate(15);
              try { await submit(item.id, "answer", { user_id: p.user_id }); } catch (e) { setVoted(undefined); setErr(errorText(d, e)); }
            }}>
            <Avatar kind={p.avatar_kind} value={p.avatar} size={52} />
            <span className="w-full truncate text-sm font-semibold">{p.user_id === me ? d.meLabel : p.display_name}</span>
          </button>
        ))}
      </div>
      {err && <p className="pg-urgent">{err}</p>}
    </div>
  );
}

export function MostLikelyTv({ live, d }: GameProps) {
  const item = live.item;
  const ev = live.event;
  const byId = usePlayerMap(live.players);
  if (!item || !ev) return null;
  const reveal = ev.phase === "reveal" ? ev.state.reveal : undefined;
  const ranked = Object.entries(reveal?.counts ?? {}).sort((a, b) => b[1] - a[1]);
  const max = ranked[0]?.[1] ?? 1;
  return (
    <div className="flex w-full max-w-5xl flex-col items-center gap-10">
      <Fit as="h2" max={72} min={30} maxHeight={250} className="w-full text-center font-bold leading-tight">{item.content.prompt}</Fit>
      {!reveal && <AnsweredBar live={live} d={d} />}
      {reveal && (
        <div className="flex w-full flex-col gap-4">
          {ranked.map(([pid, n], i) => {
            const voters = Object.entries(reveal.picks ?? {}).filter(([, t]) => t === pid).map(([v]) => v);
            const win = reveal.winners?.includes(pid);
            return (
              <div key={pid} className="pg-rise flex items-center gap-5" style={{ animationDelay: `${i * 150}ms` }}>
                <div className="relative">
                  {win && <span className="absolute -top-9 left-1/2 -translate-x-1/2 text-5xl">👑</span>}
                  <Chip p={byId.get(pid)} size={win ? 96 : 64} label={false} />
                </div>
                <div className="flex-1">
                  <div className={`font-bold ${win ? "text-4xl" : "text-2xl"}`}>{byId.get(pid)?.display_name}</div>
                  <div className="mt-2 flex h-10 items-center gap-1 rounded-full bg-pg-accent px-2 transition-all duration-700" style={{ width: `${Math.max(12, (n / max) * 100)}%` }}>
                    {voters.map((v) => <Chip key={v} p={byId.get(v)} size={32} label={false} />)}
                  </div>
                </div>
                <div className="text-5xl font-bold tabular-nums">{n}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
