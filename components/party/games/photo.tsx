"use client";

import { Avatar, Fit } from "@/components/party/ui";
import { useState } from "react";
import { sb, publicUrl } from "@/lib/party/supabase";
import { errorText } from "@/lib/party/i18n";
import { resizeImage } from "@/lib/party/image";
import { AnsweredBar, MyPoints, Waiting, submit, usePlayerMap, type GameProps } from "./common";

export function PhotoPhone({ live, d, me }: GameProps) {
  const item = live.item;
  const ev = live.event;
  const myPhoto = live.mine.find((s) => s.phase === "answer")?.payload.path as string | undefined;
  const myVote = live.mine.find((s) => s.phase === "vote")?.payload.user_id as string | undefined;
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | undefined>();
  const [voted, setVoted] = useState<string | undefined>();
  const [err, setErr] = useState("");
  if (!item || !ev) return null;

  if (ev.phase === "answer") {
    const path = sent ?? myPhoto;
    if (path) {
      return (
        <div className="flex flex-col items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={publicUrl(path)} alt="" className="max-h-72 rounded-2xl" />
          <div className="text-xl font-bold">{d.photoSent}</div>
        </div>
      );
    }
    return (
      <div className="flex w-full flex-col items-center gap-5">
        <p className="text-lg font-semibold leading-snug">{item.content.prompt}</p>
        <label className={`pg-btn w-full py-6 text-xl ${busy ? "opacity-50" : ""}`}>
          📸 {busy ? d.uploading : d.takeChallengePhoto}
          <input type="file" accept="image/*" capture="environment" className="hidden" disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setBusy(true);
              setErr("");
              try {
                const blob = await resizeImage(file, 1280);
                const { data: u } = await sb().auth.getUser();
                const p = `uploads/${u.user?.id}/${item.id}-${Date.now()}.jpg`;
                const { error } = await sb().storage.from("party").upload(p, blob, { contentType: "image/jpeg", upsert: true });
                if (error) throw error;
                await submit(item.id, "answer", { path: p });
                setSent(p);
              } catch (x) {
                setErr(errorText(d, x));
              } finally {
                setBusy(false);
              }
            }} />
        </label>
        {err && <p className="pg-urgent">{err}</p>}
      </div>
    );
  }
  if (ev.phase === "vote") {
    const v = voted ?? myVote;
    if (v) return <Waiting text={d.waitingOthers} />;
    const photos = (ev.state.photos ?? []).filter((p) => p.user_id !== me);
    if (!photos.length) return <Waiting text={d.noPhotos} />;
    return (
      <div className="flex w-full flex-col gap-3">
        <p className="text-lg font-semibold">{d.voteBest}</p>
        <div className={`grid gap-2 ${photos.length > 4 ? "grid-cols-3" : "grid-cols-2"}`}>
          {photos.map((p) => (
            <button key={p.user_id} className="overflow-hidden rounded-2xl active:scale-95"
              onClick={async () => {
                setVoted(p.user_id);
                try { await submit(item.id, "vote", { user_id: p.user_id }); } catch (x) { setVoted(undefined); setErr(errorText(d, x)); }
              }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={publicUrl(p.url)} alt="" className="aspect-square w-full object-cover" />
            </button>
          ))}
        </div>
        {err && <p className="pg-urgent">{err}</p>}
      </div>
    );
  }
  const best = ev.state.photos?.find((p) => ev.state.reveal?.winners?.includes(p.user_id));
  const author = live.players.find((p) => p.user_id === best?.user_id);
  return (
    <div className="flex w-full flex-col items-center gap-3">
      {best && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={publicUrl(best.url)} alt="" className="aspect-square w-48 rounded-2xl object-cover" />
          <p className="max-w-full truncate text-lg font-bold">👑 {best.user_id === me ? d.meLabel : author?.display_name}</p>
        </>
      )}
      <MyPoints live={live} d={d} me={me} />
    </div>
  );
}

export function PhotoTv({ live, d }: GameProps) {
  const item = live.item;
  const ev = live.event;
  const byId = usePlayerMap(live.players);
  if (!item || !ev) return null;
  const reveal = ev.phase === "reveal" ? ev.state.reveal : undefined;
  const photos = ev.state.photos ?? [];
  const sorted = reveal ? [...photos].sort((a, b) => (reveal.counts?.[b.user_id] ?? 0) - (reveal.counts?.[a.user_id] ?? 0)) : photos;
  // square tiles: cap the grid's width so every row fits the screen height (a winner takes 2×2)
  const cols = photos.length > 6 ? 4 : 3;
  const winners = reveal ? photos.filter((p) => reveal.winners?.includes(p.user_id)).length : 0;
  const rows = Math.max(1, Math.ceil((photos.length + winners * 3) / cols));
  return (
    <div className="flex w-full max-w-7xl flex-col items-center gap-8">
      <Fit as="h2" max={64} min={28} maxHeight={230} className="w-full text-center font-bold leading-tight">{item.content.prompt}</Fit>
      {ev.phase === "answer" && <AnsweredBar live={live} d={d} />}
      {ev.phase !== "answer" && (
        photos.length === 0 ? <p className="text-3xl text-pg-muted">{d.noPhotos}</p> : (
          <div className={`mx-auto grid w-full gap-4 ${cols === 4 ? "grid-cols-4" : "grid-cols-3"}`} style={{ maxWidth: `calc((100dvh - 24rem) * ${cols} / ${rows})` }}>
            {sorted.map((p, i) => {
              const win = reveal?.winners?.includes(p.user_id);
              const by = byId.get(p.user_id);
              return (
                <figure key={p.user_id} className={`pg-card pg-rise @container relative overflow-hidden ${win ? "col-span-2 row-span-2 ring-4 ring-pg-accent2" : ""}`} style={{ animationDelay: `${i * 90}ms` }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={publicUrl(p.url)} alt="" className="aspect-square w-full object-cover" />
                  {reveal && (
                    <>
                      {win && <span className="absolute left-2 top-1 text-4xl">👑</span>}
                      {/* a small tile has room for the face and the votes, not for the name */}
                      <figcaption className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-black/60 px-1.5 py-1 text-xl text-white @[9.5rem]:gap-2 @[9.5rem]:px-3 @[9.5rem]:py-2">
                        {by && <Avatar kind={by.avatar_kind} value={by.avatar} size={32} />}
                        <span className="hidden min-w-0 truncate font-semibold @[9.5rem]:block">{by?.display_name}</span>
                        <span className="ml-auto shrink-0 whitespace-nowrap font-bold">♥ {reveal.counts?.[p.user_id] ?? 0}</span>
                      </figcaption>
                    </>
                  )}
                </figure>
              );
            })}
          </div>
        )
      )}
      {ev.phase === "vote" && <AnsweredBar live={live} d={d} />}
    </div>
  );
}
