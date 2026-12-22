"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { sb, publicUrl } from "@/lib/party/supabase";
import { SKINS, SKIN_LIST, skinOf, type SkinId } from "@/lib/party/theme";
import { useLocale } from "next-intl";
import { usePartyT, type T } from "@/lib/party/i18n";
import { DEFAULT_RACE_TAPS, DEFAULT_SECONDS, DEFAULT_VOTE_SECONDS, HAS_VOTE_PHASE, scrambleWord } from "@/lib/party/engine/scoring";
import { addRound, deleteRound, deleteSession, loadProgram, resetSession, saveRound, setRoundDisabled, swapRounds, updateSession, uploadAsset, type EditableItem, type ProgramRound } from "@/lib/party/admin";
import type { AvatarMode, SessionRow, GameKind, Theme } from "@/lib/party/types";
import { ThemeRoot, Window } from "@/components/party/ui";
import { GAMES } from "@/components/party/games";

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
  const reload = useCallback(async () => {
    const { data } = await sb().from("party_sessions").select("*").eq("id", sessionId).single();
    setEv(data as SessionRow);
    setProgram(await loadProgram(sessionId));
  }, [sessionId]);
  useEffect(() => { void Promise.resolve().then(reload); }, [reload]);
  if (!ev) return null;
  const locked = ev.status === "live" || ev.status === "paused";
  const base = `/zaidimai/${code}`;

  return (
    <ThemeRoot theme={{ skin: "noriuto" }}>
      <div className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-5 p-4 md:p-6">
        <header className="flex flex-col gap-4">
          <Link href="/zaidimai" className="w-fit text-[15px] text-pg-muted hover:text-pg-ink">← {d.backToGames}</Link>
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
              <Link className="pg-btn pg-btn-ghost px-5 py-2.5 text-[15px]" href={`${base}/valdymas`}>{d.openRemote}</Link>
              {ev.status !== "draft" && (
                <button className="px-2 py-2.5 text-[15px] font-semibold text-pg-muted underline-offset-4 hover:text-pg-bad hover:underline"
                  onClick={async () => { if (confirm(d.resetConfirm)) { await resetSession(ev.id); await reload(); } }}>{d.reset}</button>
              )}
              <button className="px-2 py-2.5 text-[15px] font-semibold text-pg-muted underline-offset-4 hover:text-pg-bad hover:underline"
                onClick={async () => { if (confirm(d.deleteNightAsk)) { await deleteSession(ev.id); window.location.assign("/zaidimai"); } }}>{d.deleteNight}</button>
            </div>
          </div>
        </header>
        {locked && <p className="pg-card p-3">{d.editor.runningNote}</p>}
        <nav className="flex gap-6 border-b border-black/10" role="tablist">
          {(["program", "settings"] as const).map((x) => (
            <button key={x} role="tab" aria-selected={tab === x} onClick={() => setTab(x)}
              className={`-mb-px border-b-[3px] pb-2.5 pt-1 text-[16px] font-bold transition-colors ${tab === x ? "border-pg-ink text-pg-ink" : "border-transparent text-pg-muted hover:text-pg-ink"}`}>
              {x === "program" ? d.editor.program : d.editor.settings}
            </button>
          ))}
        </nav>
        {tab === "settings" ? <Settings ev={ev} d={d} onSaved={reload} /> : <Program ev={ev} d={d} program={program} reload={reload} />}
      </div>
    </ThemeRoot>
  );
}

function Settings({ ev, d, onSaved }: { ev: SessionRow; d: T; onSaved: () => void }) {
  const e = d.editor;
  const locale = useLocale() === "en" ? "en" : "lt";
  const [year, setYear] = useState(ev.year);
  const [mode, setMode] = useState<AvatarMode>(ev.settings.avatar_mode ?? "either");
  const [theme, setTheme] = useState<Theme>({ ...ev.theme, skin: skinOf(ev.theme).id });
  const [saved, setSaved] = useState(false);

  return (
    <form className="pg-card flex flex-col gap-6 p-5" onSubmit={async (x) => {
      x.preventDefault();
      await updateSession(ev.id, { title: theme.title || ev.title, year, theme, settings: { ...ev.settings, avatar_mode: mode } });
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
      onSaved();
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
        <button className="pg-btn">{e.save}</button>
        {saved && <span className="font-bold text-pg-good">{e.saved}</span>}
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

function Program({ ev, d, program, reload }: { ev: SessionRow; d: T; program: ProgramRound[]; reload: () => Promise<void> }) {
  const [newGame, setNewGame] = useState<GameKind>("quiz");
  return (
    <div className="flex flex-col gap-4">
      {program.map((p, i) => (
        <RoundEditor key={`${p.round.id}:${p.round.idx}`} ev={ev} d={d} p={p}
          onUp={i > 0 ? async () => { await swapRounds(program[i - 1].round, p.round); await reload(); } : undefined}
          onDown={i < program.length - 1 ? async () => { await swapRounds(p.round, program[i + 1].round); await reload(); } : undefined}
          onDelete={async () => { if (confirm(d.editor.deleteRound)) { await deleteRound(ev.id, p.round.id); await reload(); } }}
          onSaved={reload} />
      ))}
      <div className="pg-card flex flex-wrap items-center gap-3 p-4">
        <span className="font-semibold">{d.editor.addRound}:</span>
        <select className="pg-input w-auto" value={newGame} onChange={(e) => setNewGame(e.target.value as GameKind)}>
          {GAME_LIST.map((g) => <option key={g} value={g}>{GAMES[g].icon} {d.games[g].name}</option>)}
        </select>
        <button className="pg-btn py-2" onClick={async () => { await addRound(ev.id, newGame, "", program.length); await reload(); }}>+ {d.editor.add}</button>
      </div>
    </div>
  );
}

function emptyItem(game: GameKind): EditableItem {
  switch (game) {
    case "quiz": return { content: { question: "", options: ["", "", "", ""] }, secret: { correct: 0 } };
    case "song": return { content: { youtube: "", start: 0, clip: 20, options: ["", "", "", ""] }, secret: { correct: 0 } };
    case "estimate": return { content: { question: "", unit: "" }, secret: { answer: 0 } };
    case "bluff": return { content: { question: "" }, secret: { answer: "", answers: [] } };
    case "emoji": return { content: { emojis: "", hint: "" }, secret: { answers: [] } };
    case "draw": return { content: {}, secret: { answers: [] } };
    case "race": return { content: { label: "🏁" }, secret: {} };
    default: return { content: { prompt: "" }, secret: {} };
  }
}

function RoundEditor({ ev, d, p, onUp, onDown, onDelete, onSaved }: {
  ev: SessionRow; d: T; p: ProgramRound; onUp?: () => void; onDown?: () => void; onDelete: () => void; onSaved: () => Promise<void>;
}) {
  const game = p.round.game;
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(p.round.title);
  const [seconds, setSeconds] = useState(p.round.config.seconds ?? DEFAULT_SECONDS[game]);
  const [vote, setVote] = useState(p.round.config.vote_seconds ?? DEFAULT_VOTE_SECONDS);
  const [taps, setTaps] = useState(p.round.config.taps ?? DEFAULT_RACE_TAPS);
  const [items, setItems] = useState<EditableItem[]>(p.items.map((i) => ({ id: i.id, content: i.content, secret: i.secret })));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const isCurrent = ev.round_idx === p.round.idx && (ev.status === "live" || ev.status === "paused");
  const disabled = !!p.round.config.disabled;

  const set = (i: number, it: EditableItem) => { setItems((xs) => xs.map((x, j) => (j === i ? it : x))); setDirty(true); };

  return (
    <section className={`pg-card p-4 ${disabled ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-3">
        <button className="text-left text-xl font-semibold" onClick={() => setOpen(!open)}>
          {open ? "▾" : "▸"} {p.round.idx + 1}. {GAMES[game].icon} {title || d.games[game].name}
          <span className="ml-2 text-sm text-pg-muted">{d.games[game].name} · {items.length} {d.editor.items}</span>
        </button>
        {isCurrent && <span className="rounded-full bg-pg-good/40 px-2 text-sm">{d.editor.nowPlaying}</span>}
        {disabled && <span className="rounded-full bg-black/20 px-2 text-sm">{d.editor.roundOff}</span>}
        <div className="ml-auto flex gap-1">
          <button className="pg-btn pg-btn-ghost px-3 py-1" title={disabled ? d.editor.roundOnHint : d.editor.roundOffHint} disabled={saving}
            onClick={async () => {
              setSaving(true);
              try { await setRoundDisabled(p.round, !disabled); await onSaved(); }
              catch (e) { alert((e as Error).message); } finally { setSaving(false); }
            }}>{disabled ? d.editor.turnOn : d.editor.turnOff}</button>
          <button className="pg-btn pg-btn-ghost px-3 py-1" disabled={!onUp} onClick={onUp}>↑</button>
          <button className="pg-btn pg-btn-ghost px-3 py-1" disabled={!onDown} onClick={onDown}>↓</button>
          <button className="pg-btn pg-btn-ghost px-3 py-1" onClick={onDelete}>🗑</button>
        </div>
      </div>
      {open && (
        <div className="mt-4 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="col-span-2"><label className="pg-label">{d.editor.roundTitle}</label><input className="pg-input" value={title} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} placeholder={d.games[game].name} /></div>
            <div><label className="pg-label">{d.editor.seconds}</label><input className="pg-input" type="number" min={5} value={seconds} onChange={(e) => { setSeconds(Number(e.target.value)); setDirty(true); }} /></div>
            {HAS_VOTE_PHASE[game] && <div><label className="pg-label">{d.editor.voteSeconds}</label><input className="pg-input" type="number" min={5} value={vote} onChange={(e) => { setVote(Number(e.target.value)); setDirty(true); }} /></div>}
            {game === "race" && <div><label className="pg-label">{d.editor.taps}</label><input className="pg-input" type="number" min={10} value={taps} onChange={(e) => { setTaps(Number(e.target.value)); setDirty(true); }} /></div>}
          </div>
          <p className="text-sm text-pg-muted">{d.games[game].rules}</p>
          {items.map((it, i) => (
            <div key={it.id ?? `new-${i}`} className="rounded-2xl bg-black/15 p-3">
              <div className="mb-2 flex items-center gap-2 text-sm text-pg-muted">
                #{i + 1}
                <button className="ml-auto" disabled={i === 0} onClick={() => { setItems((xs) => { const c = xs.slice(); [c[i - 1], c[i]] = [c[i], c[i - 1]]; return c; }); setDirty(true); }}>↑</button>
                <button disabled={i === items.length - 1} onClick={() => { setItems((xs) => { const c = xs.slice(); [c[i + 1], c[i]] = [c[i], c[i + 1]]; return c; }); setDirty(true); }}>↓</button>
                <button onClick={() => { setItems((xs) => xs.filter((_, j) => j !== i)); setDirty(true); }}>✕</button>
              </div>
              <ItemFields game={game} it={it} d={d} sessionId={ev.id} onChange={(x) => set(i, x)} />
            </div>
          ))}
          <div className="flex gap-3">
            <button className="pg-btn pg-btn-ghost py-2" onClick={() => { setItems((xs) => [...xs, emptyItem(game)]); setDirty(true); }}>+ {d.editor.item}</button>
            <button className="pg-btn py-2" disabled={!dirty || saving} onClick={async () => {
              setSaving(true);
              try {
                await saveRound(p.round, { title, config: { seconds, ...(HAS_VOTE_PHASE[game] ? { vote_seconds: vote } : {}), ...(game === "race" ? { taps } : {}), ...(disabled ? { disabled } : {}) } }, items);
                setDirty(false);
                await onSaved();
              } catch (e) { alert((e as Error).message); } finally { setSaving(false); }
            }}>{saving ? d.editor.saving : d.editor.saveRound}</button>
          </div>
        </div>
      )}
    </section>
  );
}

const csv = (xs?: string[]) => (xs ?? []).join(", ");
const fromCsv = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

function ItemFields({ game, it, d, sessionId, onChange }: { game: GameKind; it: EditableItem; d: T; sessionId: string; onChange: (it: EditableItem) => void }) {
  const e = d.editor;
  const c = it.content;
  const s = it.secret;
  const setC = (patch: Partial<typeof c>) => onChange({ ...it, content: { ...c, ...patch } });
  const setS = (patch: Partial<typeof s>) => onChange({ ...it, secret: { ...s, ...patch } });
  const [uploading, setUploading] = useState(false);

  switch (game) {
    case "quiz":
    case "song":
      return (
        <div className="flex flex-col gap-2">
          {game === "song" && (
            <div className="grid gap-2 md:grid-cols-[1fr_150px_150px]">
              <input className="pg-input" placeholder={e.youtube} value={c.youtube ?? ""} onChange={(x) => setC({ youtube: x.target.value })} />
              <input className="pg-input" type="number" min={0} aria-label={e.start} placeholder={e.start} value={c.start ?? 0} onChange={(x) => setC({ start: Number(x.target.value) })} />
              <input className="pg-input" type="number" min={3} max={60} aria-label={e.clip} placeholder={e.clip} value={c.clip ?? 20} onChange={(x) => setC({ clip: Number(x.target.value) })} />
              <label className="cursor-pointer text-sm underline md:col-span-3">
                {uploading ? e.uploading : c.audio_url ? `✓ ${e.audio}` : e.audio}
                <input type="file" accept="audio/*" className="hidden" onChange={async (x) => {
                  const f = x.target.files?.[0];
                  if (!f) return;
                  setUploading(true);
                  try { setC({ audio_url: await uploadAsset(sessionId, f), youtube: "" }); } finally { setUploading(false); }
                }} />
              </label>
              <p className="text-sm opacity-75 md:col-span-3">{e.songHint}</p>
            </div>
          )}
          <input className="pg-input" placeholder={e.question} value={c.question ?? ""} onChange={(e) => setC({ question: e.target.value })} />
          {(c.options ?? []).map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <input type="radio" checked={s.correct === i} onChange={() => setS({ correct: i })} title={e.answer} />
              <input className="pg-input py-2" placeholder={`${e.option} ${i + 1}`} value={o} onChange={(e) => setC({ options: (c.options ?? []).map((x, j) => (j === i ? e.target.value : x)) })} />
            </div>
          ))}
          <div className="flex items-center gap-2 text-sm">
            <button className="underline" disabled={(c.options?.length ?? 0) >= 4} onClick={() => setC({ options: [...(c.options ?? []), ""] })}>{e.addOption}</button>
            <button className="underline" disabled={(c.options?.length ?? 0) <= 2} onClick={() => { const opts = (c.options ?? []).slice(0, -1); onChange({ content: { ...c, options: opts }, secret: { ...s, correct: Math.min(s.correct ?? 0, opts.length - 1) }, id: it.id }); }}>{e.removeOption}</button>
            <label className="ml-auto cursor-pointer underline">
              {uploading ? e.uploading : c.image_url ? e.replaceImage : e.image}
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setUploading(true);
                try { setC({ image_url: await uploadAsset(sessionId, f) }); } finally { setUploading(false); }
              }} />
            </label>
            {c.image_url && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={publicUrl(c.image_url)} alt="" className="h-10 rounded" />
                <button className="underline" onClick={() => setC({ image_url: undefined })}>{e.remove}</button>
              </>
            )}
          </div>
        </div>
      );
    case "most_likely":
      return <input className="pg-input" placeholder={e.prompt} value={c.prompt ?? ""} onChange={(e) => setC({ prompt: e.target.value })} />;
    case "photo":
      return <input className="pg-input" placeholder={e.photoChallenge} value={c.prompt ?? ""} onChange={(e) => setC({ prompt: e.target.value })} />;
    case "race":
      return <input className="pg-input" placeholder={e.raceLabel} value={c.label ?? ""} onChange={(e) => setC({ label: e.target.value })} />;
    case "estimate":
      return (
        <div className="grid grid-cols-[1fr_140px_100px] gap-2">
          <input className="pg-input" placeholder={e.question} value={c.question ?? ""} onChange={(e) => setC({ question: e.target.value })} />
          <input className="pg-input" type="number" placeholder={e.answer} value={String(s.answer ?? "")} onChange={(e) => setS({ answer: Number(e.target.value) })} />
          <input className="pg-input" placeholder={e.unit} value={c.unit ?? ""} onChange={(e) => setC({ unit: e.target.value })} />
        </div>
      );
    case "bluff":
      return (
        <div className="flex flex-col gap-2">
          <input className="pg-input" placeholder={e.bluffQuestion} value={c.question ?? ""} onChange={(e) => setC({ question: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <input className="pg-input" placeholder={e.bluffTruth} value={String(s.answer ?? "")} onChange={(e) => setS({ answer: e.target.value })} />
            <input className="pg-input" placeholder={e.bluffAlt} value={csv(s.answers)} onChange={(e) => setS({ answers: fromCsv(e.target.value) })} />
          </div>
        </div>
      );
    case "emoji":
      return (
        <div className="flex flex-col gap-1.5">
          <div className="grid grid-cols-[220px_1fr_1fr] gap-2">
            <input className="pg-input text-2xl" placeholder="🏠👦😱" value={c.emojis ?? ""} onChange={(e) => setC({ emojis: e.target.value })} />
            <input className="pg-input" placeholder={e.emojiAnswers} value={csv(s.answers)} onChange={(e) => setS({ answers: fromCsv(e.target.value) })} />
            <input className="pg-input" placeholder={e.hint} value={c.hint ?? ""} onChange={(e) => setC({ hint: e.target.value })} />
          </div>
          {/* "Raktažodžiai": shuffled capitals from the first answer; press again for another order */}
          <button type="button" className="self-start text-sm underline disabled:opacity-40" disabled={!s.answers?.[0]?.trim()}
            title={e.scrambleHelp}
            onClick={() => setC({ emojis: scrambleWord(s.answers?.[0] ?? ""), hint: c.hint || e.scrambleHint })}>
            🔀 {e.scramble}
          </button>
        </div>
      );
    case "draw":
      return <input className="pg-input" placeholder={e.drawWords} value={csv(s.answers)} onChange={(e) => setS({ answers: fromCsv(e.target.value) })} />;
  }
}
