"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { usePartyT } from "@/lib/party/i18n";
import { mockLive, PREVIEW_GAMES, PREVIEW_PHASES } from "@/lib/party/preview";
import { SKIN_LIST, SKINS, type SkinId } from "@/lib/party/theme";
import type { GameKind, PartyPlayer, Phase } from "@/lib/party/types";
import { TvView } from "@/components/party/TvView";
import { PlayerScreen } from "../_components/PlayClient";
import { PhoneView } from "@/components/party/PhoneView";
import { ThemeRoot } from "@/components/party/ui";
import { JoinForm } from "../_components/PlayClient";
import { RoundEditor } from "../_components/RoundEditor";
import { Program } from "../_components/EditorClient";
import { CreateNight } from "../_components/CreateNight";
import type { ProgramRound } from "@/lib/party/admin";
import type { SessionRow } from "@/lib/party/types";
import type { T } from "@/lib/party/i18n";
import { packRounds } from "@/lib/party/samples";

export function PreviewClient(props: { skin?: string; game?: string; phase?: string; view?: string; bare: boolean; long?: boolean; host?: boolean; paused?: boolean; players?: number }) {
  const d = usePartyT();
  const lang = useLocale() === "en" ? "en" : "lt";
  const router = useRouter();
  const skin = (props.skin && props.skin in SKINS ? props.skin : "nineties") as SkinId;
  const game = (PREVIEW_GAMES.includes(props.game as GameKind) ? props.game : "quiz") as GameKind;
  const phase = (PREVIEW_PHASES.includes(props.phase as Phase) ? props.phase : "answer") as Phase;
  const view = props.view === "phone" || props.view === "join" || props.view === "editor" || props.view === "program" || props.view === "empty" || props.view === "create" ? props.view : "tv";
  // browser-only: the fake timer is relative to "now", which differs between server and client
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); }, []);
  const base = useMemo(() => (now ? mockLive({ skin, game, phase, lang, now, long: props.long, players: props.players }) : null), [skin, game, phase, lang, now, props.long, props.players]);
  // ?host=1: the TV as its owner sees it (kick buttons), kicking only in this tab
  const [kicked, setKicked] = useState<Set<string>>(new Set());
  const [edited, setEdited] = useState<Partial<PartyPlayer> | null>(null);
  const [paused, setPaused] = useState(!!props.paused);
  const onResume = props.host ? async () => setPaused(false) : undefined;
  const live = useMemo(() => (base ? { ...base, event: paused && base.event ? { ...base.event, status: "paused" as const } : base.event, players: base.players.map((p) => ({ ...p, kicked: kicked.has(p.user_id) })) } : null), [base, kicked, paused]);
  const onKick = props.host ? async (id: string, k: boolean) => setKicked((cur) => { const n = new Set(cur); if (k) n.add(id); else n.delete(id); return n; }) : undefined;

  const set = (k: string, v: string) => {
    const q = new URLSearchParams({ skin, game, phase, view, [k]: v });
    router.replace(`/zaidimai/perziura?${q}`);
  };

  if (!live) return null;
  const ev = live.event!;
  // ?view=me: the lobby phone with its "change name or picture" form; saving changes only this tab
  if (props.view === "me") {
    return <PlayerScreen live={edited ? { ...live, players: live.players.map((p) => (p.user_id === "u1" ? { ...p, ...edited } : p)) } : live} d={d} userId="u1" code={ev.code}
      me={{ name: "Ona", avatarUrl: null }} preview save={async (x) => setEdited({ display_name: x.name, avatar_kind: x.kind, avatar: x.avatar })} />;
  }
  const join = (
    <ThemeRoot theme={ev.theme}>
      <JoinForm preview code="NORIU" d={d} userId={null} me={{ name: "Ona", avatarUrl: null }} onJoined={() => {}}
        peek={{ id: ev.id, code: "NORIU", title: ev.title, year: ev.year, theme: ev.theme, avatar_mode: "emoji", status: "lobby", taken: live.players.slice(1).map((p) => p.avatar) }} />
    </ThemeRoot>
  );
  // the create form and the program editor: nothing is written
  const builder = view === "create"
    ? <div className="mx-auto max-w-[720px] bg-(--nr-cream) p-4"><CreateNight defaultTitle={ev.title} create={async () => { throw new Error("preview"); }} /></div>
    : view === "program" || view === "empty"
      ? <ThemeRoot theme={{ skin: "noriuto" }}><div className="mx-auto max-w-5xl p-4"><ProgramPreview key={view} ev={{ ...ev, status: "draft" }} d={d} lang={lang} empty={view === "empty"} /></div></ThemeRoot>
      : null;
  if (builder && props.bare) return builder;
  // the question editor with a sample round; saving only pretends
  const sample = view === "editor" ? packRounds(lang, "nineties").find((r) => r.game === game) : undefined;
  const editor = (
    <ThemeRoot theme={{ skin: "noriuto" }}>
      <div className="mx-auto max-w-5xl p-4">
        <RoundEditor key={game} ev={{ ...ev, status: "draft" }} d={d} startOpen onDelete={() => {}} onSaved={async () => {}}
          save={async (_r, _p, items) => items.map((it, i) => it.id ?? `new-${i}-${items.length}`)}
          p={{ round: { id: "preview", session_id: ev.id, idx: 0, game, title: sample?.title ?? "", config: {} }, items: (sample?.items ?? []).slice(0, 2).map((it, i) => ({ id: `i${i}`, round_id: "preview", idx: i, content: it.content, secret: it.secret ?? {} })) }} />
      </div>
    </ThemeRoot>
  );
  const screen = view === "editor" ? editor : view === "tv"
    ? <TvView live={live} d={d} url="https://noriuto.lt/zaidimai/NORIU" onKick={onKick} onResume={onResume} />
    : <div className={props.bare ? "" : "mx-auto w-[390px] overflow-hidden rounded-[2.5rem] border-[10px] border-black"}>{view === "join" ? join : <PhoneView live={live} d={d} userId="u1" code="NORIU" onResume={onResume} />}</div>;
  if (props.bare) return screen;

  return (
    <div className="min-h-screen bg-neutral-200">
      <div className="sticky top-0 z-[60] flex flex-wrap items-center gap-2 bg-white px-4 py-2 text-sm shadow">
        <Select label="Skin" value={skin} options={SKIN_LIST.map((s) => [s.id, s.label[lang]])} onChange={(v) => set("skin", v)} />
        <Select label="View" value={view} options={[["tv", "TV"], ["phone", "Phone"], ["join", "Join"], ["editor", "Editor"], ["program", "Program"], ["empty", "Empty program"], ["create", "Create"]]} onChange={(v) => set("view", v)} />
        <Select label="Game" value={game} options={PREVIEW_GAMES.map((g) => [g, d.games[g].name])} onChange={(v) => set("game", v)} />
        <Select label="Phase" value={phase} options={PREVIEW_PHASES.map((p) => [p, p])} onChange={(v) => set("phase", v)} />
      </div>
      <div className={view === "phone" ? "py-6" : ""}>{builder ?? screen}</div>
    </div>
  );
}

/** The whole program editor on sample rounds, kept in this tab only. */
function ProgramPreview({ ev, d, lang, empty }: { ev: SessionRow; d: T; lang: "lt" | "en"; empty: boolean }) {
  const [program, setProgram] = useState<ProgramRound[]>(() => (empty ? [] : packRounds(lang, "pop").map((r, idx) => ({
    round: { id: `r${idx}`, session_id: ev.id, idx, game: r.game, title: r.title, config: r.config ?? {} },
    items: r.items.map((it, i) => ({ id: `r${idx}i${i}`, round_id: `r${idx}`, idx: i, content: it.content, secret: it.secret ?? {} })),
  }))));
  // like the database: a change shows up on the next reload, not before
  const stored = useRef(program);
  const store = (fn: (xs: ProgramRound[]) => ProgramRound[]) => { stored.current = fn(stored.current); };
  const reindex = (xs: ProgramRound[]) => xs.map((p, idx) => ({ ...p, round: { ...p.round, idx } }));
  return (
    <Program ev={ev} d={d} program={program} reload={async () => setProgram(stored.current)} onDirty={() => {}} api={{
      addRound: async (_s, game, title, idx) => {
        const id = `new${Date.now()}`;
        store((xs) => [...xs, { round: { id, session_id: ev.id, idx, game, title, config: {} }, items: [] }]);
        return id;
      },
      swapRounds: async (a, b) => store((xs) => reindex(xs.map((p) => (p.round.id === a.id ? xs.find((x) => x.round.id === b.id)! : p.round.id === b.id ? xs.find((x) => x.round.id === a.id)! : p)))),
      deleteRound: async (_s, id) => store((xs) => reindex(xs.filter((p) => p.round.id !== id))),
      saveRound: async (round, patch, items) => {
        const ids = items.map((it, i) => it.id ?? `${round.id}n${Date.now()}${i}`);
        store((xs) => xs.map((p) => (p.round.id === round.id ? { round: { ...p.round, ...patch }, items: items.map((it, idx) => ({ id: ids[idx], round_id: round.id, idx, content: it.content, secret: it.secret })) } : p)));
        return ids;
      },
    }} />
  );
}

function Select({ label, value, options, onChange }: { label: string; value: string; options: string[][]; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-1">
      {label}
      <select className="rounded border px-2 py-1" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}
