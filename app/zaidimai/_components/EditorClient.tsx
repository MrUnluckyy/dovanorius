"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { sb } from "@/lib/party/supabase";
import { SKINS, SKIN_LIST, skinOf, type SkinId } from "@/lib/party/theme";
import { useLocale } from "next-intl";
import { errorText, usePartyT, type T } from "@/lib/party/i18n";
import { addRound, deleteRound, deleteSession, loadProgram, resetSession, saveRound, swapRounds, updateSession, type ProgramRound } from "@/lib/party/admin";
import type { AvatarMode, SessionRow, GameKind, Theme } from "@/lib/party/types";
import { Loading, ThemeRoot, Window } from "@/components/party/ui";
import { GAMES } from "@/components/party/games";
import { programCounts, programProblems } from "@/lib/party/editor";
import { RoundEditor } from "./RoundEditor";

const GAME_LIST = Object.keys(GAMES) as GameKind[];

/** Status dot next to the code: grey until people can join, green while open, red while playing. */
const STATUS_DOT: Record<SessionRow["status"], string> = {
  draft: "#b3aa9b", lobby: "#2f8f5b", live: "#c8463d", paused: "#e0b23f", finished: "#6b6357",
};

/** Organiser's editor for one game night: program (rounds + items + answers) and theme. */
export function EditorClient({ sessionId, code }: { sessionId: string; code: string }) {
  const d = usePartyT();
  const [ev, setEv] = useState<SessionRow | null>(null);
  const [program, setProgram] = useState<ProgramRound[]>([]);
  const [tab, setTab] = useState<"settings" | "program">("program");
  const [err, setErr] = useState("");
  const reload = useCallback(async () => {
    const { data } = await sb().from("party_sessions").select("*").eq("id", sessionId).single();
    setEv(data as SessionRow);
    setProgram(await loadProgram(sessionId));
  }, [sessionId]);
  useEffect(() => { void Promise.resolve().then(reload); }, [reload]);

  // rounds (and the settings form) with changes that aren't saved yet
  const [dirtyIds, setDirtyIds] = useState<ReadonlySet<string>>(new Set());
  const onDirty = useCallback((id: string, dirty: boolean) => setDirtyIds((cur) => {
    if (cur.has(id) === dirty) return cur;
    const next = new Set(cur);
    if (dirty) next.add(id); else next.delete(id);
    return next;
  }), []);
  const unsaved = dirtyIds.size > 0;
  const leaving = useRef(false);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => { if (!leaving.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  if (!ev) return <ThemeRoot theme={{ skin: "noriuto" }}><Loading /></ThemeRoot>;
  // links inside the app don't fire beforeunload
  const guard = (e: React.MouseEvent) => { if (unsaved && !confirm(d.editor.leaveUnsaved)) e.preventDefault(); };
  const act = async (fn: () => Promise<unknown>) => {
    setErr("");
    try { await fn(); } catch (e) { console.error(e); setErr(errorText(d, e)); }
  };
  const locked = ev.status === "live" || ev.status === "paused";
  const base = `/zaidimai/${code}`;

  return (
    <ThemeRoot theme={{ skin: "noriuto" }}>
      <div className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-5 p-4 md:p-6">
        <header className="flex flex-col gap-4">
          <Link href="/zaidimai" onClick={guard} className="w-fit text-[15px] text-pg-muted hover:text-pg-ink">← {d.backToGames}</Link>
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
            <div className="min-w-0 flex-1 basis-80">
              <h1 className="pg-title text-balance !px-0 text-4xl md:text-5xl">{ev.theme.title || ev.title}</h1>
              <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-pg-muted">
                <span className="pg-num">{ev.year}</span>
                <span aria-hidden>·</span>
                <span>{d.code} <b className="pg-num tracking-[0.12em] text-pg-ink">{ev.code}</b></span>
                <span aria-hidden>·</span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden className="size-2 rounded-full" style={{ background: STATUS_DOT[ev.status] }} />
                  {d.status[ev.status]}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a className="pg-btn px-5 py-2.5 text-[15px]" href={`${base}/tv`} target="_blank" rel="noreferrer">{d.openTv}</a>
              <Link className="pg-btn pg-btn-ghost px-5 py-2.5 text-[15px]" href={`${base}/valdymas`} onClick={guard}>{d.openRemote}</Link>
              {ev.status !== "draft" && (
                <button className="px-2 py-2.5 text-[15px] font-semibold text-pg-muted underline-offset-4 hover:text-pg-bad hover:underline"
                  onClick={() => { if (confirm(d.resetConfirm)) void act(async () => { await resetSession(ev.id); await reload(); }); }}>{d.reset}</button>
              )}
              <button className="px-2 py-2.5 text-[15px] font-semibold text-pg-muted underline-offset-4 hover:text-pg-bad hover:underline"
                onClick={() => { if (confirm(d.deleteNightAsk)) void act(async () => { await deleteSession(ev.id); leaving.current = true; window.location.assign("/zaidimai"); }); }}>{d.deleteNight}</button>
            </div>
          </div>
        </header>
        {err && <p role="alert" className="text-pg-bad">{err}</p>}
        {locked && <p className="pg-card p-3">{d.editor.runningNote}</p>}
        <nav className="flex gap-6 border-b border-black/10" role="tablist">
          {(["program", "settings"] as const).map((x) => (
            <button key={x} role="tab" aria-selected={tab === x} onClick={() => setTab(x)}
              className={`-mb-px border-b-[3px] pb-2.5 pt-1 text-[16px] font-bold transition-colors ${tab === x ? "border-pg-ink text-pg-ink" : "border-transparent text-pg-muted hover:text-pg-ink"}`}>
              {x === "program" ? d.editor.program : d.editor.settings}
            </button>
          ))}
        </nav>
        {/* both stay mounted: looking at the other tab must not lose what's typed here */}
        <div hidden={tab !== "program"}><Program ev={ev} d={d} program={program} reload={reload} onDirty={onDirty} /></div>
        <div hidden={tab !== "settings"}><Settings ev={ev} d={d} onSaved={reload} onDirty={onDirty} /></div>
      </div>
    </ThemeRoot>
  );
}

function Settings({ ev, d, onSaved, onDirty }: { ev: SessionRow; d: T; onSaved: () => Promise<void>; onDirty: (id: string, dirty: boolean) => void }) {
  const e = d.editor;
  const locale = useLocale() === "en" ? "en" : "lt";
  const [year, setYear] = useState(ev.year);
  const [mode, setMode] = useState<AvatarMode>(ev.settings.avatar_mode ?? "either");
  const [theme, setTheme] = useState<Theme>({ ...ev.theme, skin: skinOf(ev.theme).id });
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  return (
    <form className="pg-card flex flex-col gap-6 p-5" onChange={() => { onDirty("settings", true); setSaved(false); }} onSubmit={async (x) => {
      x.preventDefault();
      setSaving(true);
      setErr("");
      try {
        await updateSession(ev.id, { title: theme.title || ev.title, year, theme, settings: { ...ev.settings, avatar_mode: mode } });
        onDirty("settings", false);
        setSaved(true);
        await onSaved();
      } catch (e2) {
        console.error(e2);
        setErr(errorText(d, e2));
      } finally {
        setSaving(false);
      }
    }}>
      <fieldset>
        <legend className="mb-3 text-xl font-bold">{e.theme}</legend>
        <div className="grid gap-4 md:grid-cols-3">
          {SKIN_LIST.map((sk) => (
            <label key={sk.id} className={`block cursor-pointer overflow-hidden rounded-2xl border-4 ${theme.skin === sk.id ? "border-[#231f18]" : "border-transparent"}`}>
              <input type="radio" name="skin" className="sr-only" checked={theme.skin === sk.id} onChange={() => setTheme({ ...theme, skin: sk.id })} />
              <SkinSample skin={sk.id} title={theme.title || ev.title} />
              <span className="block bg-white p-3 text-[#231f18]">
                <span className="block font-bold">{sk.label[locale]}</span>
                <span className="block text-sm opacity-75">{sk.blurb[locale]}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 md:grid-cols-2">
        <div><label className="pg-label" htmlFor="pg-t">{e.title}</label><input id="pg-t" className="pg-input" value={theme.title ?? ""} placeholder={ev.title} onChange={(x) => setTheme({ ...theme, title: x.target.value })} /></div>
        <div><label className="pg-label" htmlFor="pg-st">{e.subtitle}</label><input id="pg-st" className="pg-input" value={theme.subtitle ?? ""} onChange={(x) => setTheme({ ...theme, subtitle: x.target.value })} /></div>
        <div><label className="pg-label" htmlFor="pg-y">{e.year}</label><input id="pg-y" className="pg-input" type="number" value={year} onChange={(x) => setYear(Number(x.target.value))} /></div>
        <div><label className="pg-label" htmlFor="pg-am">{e.avatarMode}</label>
          <select id="pg-am" className="pg-input" value={mode} onChange={(x) => setMode(x.target.value as AvatarMode)}>
            <option value="either">{e.avatarEither}</option>
            <option value="photo">{e.avatarPhoto}</option>
            <option value="emoji">{e.avatarEmoji}</option>
          </select></div>
      </div>
      <div className="flex items-center gap-3">
        <button className="pg-btn" disabled={saving}>{saving ? e.saving : e.save}</button>
        <span role="status" className="font-bold text-pg-good">{saved ? e.saved : ""}</span>
        {err && <span role="alert" className="text-pg-bad">{err}</span>}
      </div>
    </form>
  );
}

/** A thumbnail rendered with the skin's real CSS (title, two answers, a timer). */
function SkinSample({ skin, title }: { skin: SkinId; title: string }) {
  const marks = SKINS[skin].answerMarks;
  return (
    <ThemeRoot theme={{ skin }} className="!min-h-0">
      <div className="flex h-56 flex-col justify-center gap-3 p-4" style={{ paddingBlock: skin === "sweater" ? 76 : undefined }}>
        <Window title={SKINS[skin].windowTitle?.("quiz")}>
          <div className="pg-title mb-3 text-3xl">{title}</div>
          <div className="grid w-full grid-cols-2 gap-2 text-sm">
            <span className="pg-answer pg-answer-0 p-2"><span className="pg-answer-mark" style={{ width: 24, height: 24 }}>{marks[0]}</span>1998</span>
            <span className="pg-answer pg-answer-1 p-2"><span className="pg-answer-mark" style={{ width: 24, height: 24 }}>{marks[1]}</span>1999</span>
          </div>
          <div className="pg-progress mt-3 w-full"><div className="pg-progress-fill" style={{ width: "62%" }} /></div>
        </Window>
      </div>
    </ThemeRoot>
  );
}

/** The design preview passes fakes, so nothing is written. */
const REAL = { addRound, swapRounds, deleteRound, saveRound };

export function Program({ ev, d, program, reload, onDirty, api = REAL }: { ev: SessionRow; d: T; program: ProgramRound[]; reload: () => Promise<void>; onDirty: (id: string, dirty: boolean) => void; api?: typeof REAL }) {
  const b = d.builder;
  const [picking, setPicking] = useState(false);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  // one change at a time: a second tap on ↑ while the first is still saving would swap the wrong pair
  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setErr("");
    try { await fn(); } catch (e) { console.error(e); setErr(errorText(d, e)); }
    try { await reload(); } catch (e) { console.error(e); setErr(errorText(d, e)); }
    setBusy(false);
  };
  const empty = program.length === 0;
  const rounds = program.map((p) => ({ game: p.round.game, config: p.round.config, items: p.items }));
  const counts = programCounts(rounds);
  const toFix = programProblems(rounds);
  return (
    <div className="flex flex-col gap-4" aria-busy={busy}>
      {!empty && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums text-pg-muted">
          <span>{fill(b.counts, counts)}</span>
          {toFix > 0
            ? <span className="font-semibold text-pg-ink">⚠️ {b.toFix.replace("{n}", String(toFix))}</span>
            : counts.rounds > 0 && <span className="font-semibold text-pg-good">✓ {b.ready}</span>}
        </p>
      )}
      {program.map((p, i) => (
        // keyed by the round alone: moving it must not throw away what's typed but not saved
        <RoundEditor key={p.round.id} ev={ev} d={d} p={p} startOpen={p.round.id === addedId} onDirty={onDirty} save={api.saveRound}
          onUp={i > 0 ? () => void run(() => api.swapRounds(program[i - 1].round, p.round)) : undefined}
          onDown={i < program.length - 1 ? () => void run(() => api.swapRounds(p.round, program[i + 1].round)) : undefined}
          onDelete={() => { if (confirm(d.editor.deleteRound)) void run(() => api.deleteRound(ev.id, p.round.id)); }}
          onSaved={reload} />
      ))}
      {err && <p role="alert" className="text-pg-bad">{err}</p>}
      {empty || picking ? (
        <section className="pg-card flex flex-col gap-4 p-4 md:p-5" aria-labelledby="pg-pick-game">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="pg-pick-game" className="text-balance text-xl font-bold">{empty ? b.noRoundsTitle : b.chooseGame}</h2>
              {empty && <p className="mt-1 text-pretty text-pg-muted">{b.noRoundsBody}</p>}
            </div>
            {!empty && <button type="button" className="min-h-11 px-2 font-semibold underline" onClick={() => setPicking(false)}>{b.cancel}</button>}
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {GAME_LIST.map((g) => (
              <li key={g}>
                <button type="button" disabled={busy} className="flex h-full w-full items-start gap-3 rounded-2xl bg-black/5 p-3 text-left hover:bg-black/10 disabled:opacity-50"
                  onClick={() => void run(async () => { setAddedId(await api.addRound(ev.id, g, "", program.length)); setPicking(false); })}>
                  <span aria-hidden className="text-3xl leading-none">{GAMES[g].icon}</span>
                  <span className="min-w-0">
                    <span className="block font-bold">{d.games[g].name}</span>
                    <span className="block text-pretty text-sm text-pg-muted">{d.games[g].rules}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <button type="button" className="pg-btn pg-btn-ghost self-start" disabled={busy} onClick={() => setPicking(true)}>+ {d.editor.addRound}</button>
      )}
    </div>
  );
}

const fill = (text: string, values: Record<string, number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k]));
