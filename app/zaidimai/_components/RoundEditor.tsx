"use client";

import { useEffect, useId, useRef, useState } from "react";
import { publicUrl } from "@/lib/party/supabase";
import { errorText, type T } from "@/lib/party/i18n";
import { DEFAULT_RACE_TAPS, DEFAULT_SECONDS, DEFAULT_VOTE_SECONDS, HAS_VOTE_PHASE, scrambleWord } from "@/lib/party/engine/scoring";
import { saveRound, setRoundDisabled, uploadAsset, type EditableItem, type ProgramRound } from "@/lib/party/admin";
import { answersText, dropLastOption, itemProblem, itemSummary, joinAnswers, parseAnswers } from "@/lib/party/editor";
import type { GameKind, SessionRow } from "@/lib/party/types";
import { GAMES } from "@/components/party/games";

/** `key` stays the same while a question is moved around or gets its database id. */
type LocalItem = EditableItem & { key: string };
let keySeq = 0;
const local = (it: EditableItem): LocalItem => ({ ...it, key: `k${++keySeq}` });

/** No option starts marked as right: a forgotten mark should show up as unfinished, not as a wrong answer. */
function emptyItem(game: GameKind): EditableItem {
  switch (game) {
    case "quiz": return { content: { question: "", options: ["", "", "", ""] }, secret: {} };
    case "song": return { content: { youtube: "", start: 0, clip: 20, options: ["", "", "", ""] }, secret: {} };
    case "estimate": return { content: { question: "", unit: "" }, secret: {} };
    case "bluff": return { content: { question: "" }, secret: { answer: "", answers: [] } };
    case "emoji": return { content: { emojis: "", hint: "" }, secret: { answers: [] } };
    case "draw": return { content: {}, secret: { answers: [] } };
    case "race": return { content: { label: "🏁" }, secret: {} };
    default: return { content: { prompt: "" }, secret: {} };
  }
}

const iconBtn = "inline-flex size-11 items-center justify-center rounded-xl text-lg hover:bg-black/5 disabled:opacity-30";

export function RoundEditor({ ev, d, p, startOpen = false, onUp, onDown, onDelete, onSaved, onDirty, save = saveRound }: {
  ev: SessionRow; d: T; p: ProgramRound; startOpen?: boolean;
  onUp?: () => void; onDown?: () => void; onDelete: () => void; onSaved: () => Promise<void>;
  onDirty?: (roundId: string, dirty: boolean) => void;
  /** the design preview passes a fake one, so nothing is written */
  save?: typeof saveRound;
}) {
  const e = d.editor;
  const game = p.round.game;
  const [open, setOpen] = useState(startOpen);
  const [title, setTitle] = useState(p.round.title);
  const [seconds, setSeconds] = useState(p.round.config.seconds ?? DEFAULT_SECONDS[game]);
  const [vote, setVote] = useState(p.round.config.vote_seconds ?? DEFAULT_VOTE_SECONDS);
  const [taps, setTaps] = useState(p.round.config.taps ?? DEFAULT_RACE_TAPS);
  // a round that was just added starts with one question ready to fill in
  const [items, setItems] = useState<LocalItem[]>(() =>
    startOpen && !p.items.length ? [local(emptyItem(game))] : p.items.map((i) => local({ id: i.id, content: i.content, secret: i.secret })));
  // questions fold to one line each; the ones being written are open
  const [openKeys, setOpenKeys] = useState<ReadonlySet<string>>(() => new Set(items.length === 1 ? [items[0].key] : []));
  const toggle = (key: string) => setOpenKeys((cur) => { const n = new Set(cur); if (!n.delete(key)) n.add(key); return n; });
  const [dirty, setDirty] = useState(startOpen && !p.items.length);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState("");
  const [removed, setRemoved] = useState<{ item: LocalItem; at: number } | null>(null);
  // a round that was just added: the cursor goes straight to its first question
  const [focusKey, setFocusKey] = useState<string | null>(startOpen && !p.items.length ? items[0].key : null);
  const edits = useRef(0);
  const uid = useId();
  const isCurrent = ev.round_idx === p.round.idx && (ev.status === "live" || ev.status === "paused");
  const disabled = !!p.round.config.disabled;
  // questions still being written aren't nagged about; saved ones are
  const problems = items.map((it) => (it.id ? itemProblem(game, it) : null));
  const unfinished = problems.filter(Boolean).length;

  const roundId = p.round.id;
  useEffect(() => {
    onDirty?.(roundId, dirty);
    return () => onDirty?.(roundId, false);
  }, [roundId, dirty, onDirty]);

  const touch = () => { edits.current++; setDirty(true); setSaved(false); };
  const change = (fn: (xs: LocalItem[]) => LocalItem[]) => { setItems(fn); touch(); };
  const move = (i: number, by: number) => change((xs) => { const c = xs.slice(); [c[i], c[i + by]] = [c[i + by], c[i]]; return c; });

  const insert = (it: LocalItem, at: number) => {
    change((xs) => [...xs.slice(0, at), it, ...xs.slice(at)]);
    setOpenKeys((cur) => new Set(cur).add(it.key));
    setFocusKey(it.key);
  };

  const onSave = async () => {
    const at = edits.current;
    setSaving(true);
    setErr("");
    try {
      const ids = await save(p.round, {
        title,
        config: { seconds, ...(HAS_VOTE_PHASE[game] ? { vote_seconds: vote } : {}), ...(game === "race" ? { taps } : {}), ...(disabled ? { disabled } : {}) },
      }, items);
      // keep the new ids, or the next save would delete these questions and add them again
      const byKey = new Map(items.map((it, i) => [it.key, ids[i]]));
      setItems((xs) => xs.map((x) => ({ ...x, id: byKey.get(x.key) ?? x.id })));
      setRemoved(null);
      if (edits.current === at) { setDirty(false); setSaved(true); }
      await onSaved();
    } catch (x) {
      console.error(x);
      setErr(errorText(d, x));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={`pg-card p-4 ${disabled ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button type="button" className="min-w-0 flex-1 basis-60 text-left text-xl font-semibold" aria-expanded={open} aria-controls={`${uid}-body`} onClick={() => setOpen(!open)}>
          <span aria-hidden>{open ? "▾" : "▸"}</span> {p.round.idx + 1}. <span aria-hidden>{GAMES[game].icon}</span> {title || d.games[game].name}
          <span className="block text-sm font-normal text-pg-muted">{d.games[game].name} · {items.length} {e.items}</span>
        </button>
        {isCurrent && <Badge tone="good">{e.nowPlaying}</Badge>}
        {disabled && <Badge>{e.roundOff}</Badge>}
        {dirty && <Badge tone="warn">{e.unsaved}</Badge>}
        {items.length === 0 ? <Badge tone="warn">⚠️ {e.emptyRound}</Badge> : unfinished > 0 && <Badge tone="warn">⚠️ {e.unfinished.replace("{n}", String(unfinished))}</Badge>}
        <div className="ml-auto flex items-center">
          <button type="button" className="min-h-11 rounded-xl px-3 text-sm font-semibold hover:bg-black/5" title={disabled ? e.roundOnHint : e.roundOffHint} disabled={saving}
            onClick={async () => {
              setSaving(true);
              setErr("");
              try { await setRoundDisabled(p.round, !disabled); await onSaved(); }
              catch (x) { console.error(x); setErr(errorText(d, x)); } finally { setSaving(false); }
            }}>{disabled ? e.turnOn : e.turnOff}</button>
          <button type="button" className={iconBtn} aria-label={e.moveUp} title={e.moveUp} disabled={!onUp} onClick={onUp}>↑</button>
          <button type="button" className={iconBtn} aria-label={e.moveDown} title={e.moveDown} disabled={!onDown} onClick={onDown}>↓</button>
          <button type="button" className={iconBtn} aria-label={e.removeRound} title={e.removeRound} onClick={onDelete}>🗑</button>
        </div>
      </div>
      {!open && err && <p role="alert" className="mt-2 text-pg-bad">{err}</p>}
      {open && (
        <div id={`${uid}-body`} className="mt-4 flex flex-col gap-4">
          <p className="text-sm text-pg-muted text-pretty">{d.games[game].rules}</p>
          <fieldset className="grid grid-cols-2 items-end gap-3 md:grid-cols-4">
            <legend className="sr-only">{d.builder.roundSettings}</legend>
            <Field label={e.roundTitle} className="col-span-2"><input className="pg-input" value={title} onChange={(x) => { setTitle(x.target.value); touch(); }} placeholder={d.games[game].name} /></Field>
            <Field label={e.seconds}><NumberField min={5} fallback={DEFAULT_SECONDS[game]} value={seconds} onChange={(n) => { setSeconds(n!); touch(); }} /></Field>
            {HAS_VOTE_PHASE[game] && <Field label={e.voteSeconds}><NumberField min={5} fallback={DEFAULT_VOTE_SECONDS} value={vote} onChange={(n) => { setVote(n!); touch(); }} /></Field>}
            {game === "race" && <Field label={e.taps}><NumberField min={10} fallback={DEFAULT_RACE_TAPS} value={taps} onChange={(n) => { setTaps(n!); touch(); }} /></Field>}
          </fieldset>
          {items.map((it, i) => {
            const shown = openKeys.has(it.key);
            const sum = itemSummary(game, it);
            return (
              <div key={it.key} className="rounded-2xl bg-black/5 p-3" role="group" aria-label={`${e.item} ${i + 1}`}
                ref={focusKey === it.key ? (el) => { if (el) { el.querySelector("input")?.focus(); setFocusKey(null); } } : undefined}>
                <div className="flex flex-wrap items-center gap-x-2 text-pg-muted">
                  <button type="button" className="flex min-h-11 min-w-0 flex-1 basis-56 items-center gap-2 text-left" aria-expanded={shown}
                    aria-label={`${(shown ? d.builder.collapseQuestion : d.builder.editQuestion).replace("{n}", String(i + 1))}${sum.text ? `: ${sum.text}` : ""}`} onClick={() => toggle(it.key)}>
                    <span aria-hidden>{shown ? "▾" : "▸"}</span>
                    <span className="font-bold tabular-nums">{i + 1}.</span>
                    {!shown && (
                      <span className="min-w-0 flex-1">
                        <span className={`line-clamp-2 break-words ${sum.text ? "font-semibold text-pg-ink" : "italic"}`}>{sum.text || d.builder.newQuestion}</span>
                        {sum.answer && <span className="block truncate text-sm">✓ {sum.answer}</span>}
                      </span>
                    )}
                  </button>
                  <div className="ml-auto flex items-center">
                    <button type="button" className={iconBtn} aria-label={e.moveUp} title={e.moveUp} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                    <button type="button" className={iconBtn} aria-label={e.moveDown} title={e.moveDown} disabled={i === items.length - 1} onClick={() => move(i, 1)}>↓</button>
                    <button type="button" className={iconBtn} aria-label={d.builder.duplicate} title={d.builder.duplicate}
                      onClick={() => insert(local({ content: structuredClone(it.content), secret: copySecret(it.secret) }), i + 1)}>⧉</button>
                    <button type="button" className={iconBtn} aria-label={e.removeItem} title={e.removeItem}
                      onClick={() => { setRemoved({ item: it, at: i }); change((xs) => xs.filter((x) => x.key !== it.key)); }}>✕</button>
                  </div>
                </div>
                {shown && <div className="mt-1"><ItemFields game={game} it={it} d={d} sessionId={ev.id} onChange={(x) => change((xs) => xs.map((y) => (y.key === it.key ? { ...y, ...x } : y)))} /></div>}
                {problems[i] && <p className="mt-2 text-sm font-semibold text-pg-bad">⚠️ {e.problems[problems[i]!]}</p>}
              </div>
            );
          })}
          {removed && (
            <p role="status" className="flex flex-wrap items-center gap-3 text-sm text-pg-muted">
              {e.itemRemoved}
              <button type="button" className="min-h-11 font-bold text-pg-ink underline" onClick={() => {
                change((xs) => [...xs.slice(0, removed.at), removed.item, ...xs.slice(removed.at)]);
                setRemoved(null);
              }}>{e.undoRemove}</button>
            </p>
          )}
          {/* pinned: in a long round the save button is always in reach */}
          <div className="sticky bottom-0 -mx-4 -mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-b-[24px] border-t border-black/10 bg-white px-4 py-3">
            <button type="button" className="pg-btn pg-btn-ghost whitespace-nowrap py-2 max-sm:flex-1 max-sm:!px-2 max-sm:text-sm" onClick={() => insert(local(emptyItem(game)), items.length)}>+ {d.builder.addQuestion}</button>
            <button type="button" className="pg-btn whitespace-nowrap py-2 max-sm:flex-1 max-sm:!px-2 max-sm:text-sm" disabled={!dirty || saving} onClick={onSave}>{saving ? e.saving : e.saveRound}</button>
            <span role="status" className="font-bold text-pg-good empty:absolute">{saved && !dirty ? e.saved : ""}</span>
            {err && <p role="alert" className="w-full text-pg-bad">{err}</p>}
          </div>
        </div>
      )}
    </section>
  );
}

/** Bluff's vote options are written into the secret during play; a copied question starts clean. */
function copySecret(secret: EditableItem["secret"]): EditableItem["secret"] {
  const copy = structuredClone(secret);
  delete copy.options;
  delete copy.truth_id;
  return copy;
}

/** Enter goes on to the next answer option instead of doing nothing. */
function nextOption(x: React.KeyboardEvent<HTMLInputElement>) {
  if (x.key !== "Enter" || x.nativeEvent.isComposing) return;
  x.preventDefault();
  const all = [...(x.currentTarget.closest("fieldset")?.querySelectorAll<HTMLInputElement>("input:not([type=radio])") ?? [])];
  all[all.indexOf(x.currentTarget) + 1]?.focus();
}

function Badge({ tone, children }: { tone?: "good" | "warn"; children: React.ReactNode }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${tone === "good" ? "bg-pg-good/20" : tone === "warn" ? "bg-pg-accent/50" : "bg-black/10"}`}>{children}</span>;
}

function Field({ label, className = "", children }: { label: string; className?: string; children: React.ReactNode }) {
  return <label className={`block min-w-0 ${className}`}><span className="pg-label">{label}</span>{children}</label>;
}

/** A number you can clear and retype: a forced 0 used to come back into the emptied field. */
function NumberField({ value, onChange, min, max, fallback }: { value?: number; onChange: (n: number | undefined) => void; min?: number; max?: number; fallback?: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input className="pg-input tabular-nums" type="number" step="any" min={min} max={max} value={draft ?? value ?? ""}
      onChange={(x) => {
        setDraft(x.target.value);
        onChange(x.target.value === "" ? fallback : Number(x.target.value));
      }}
      onBlur={() => {
        setDraft(null);
        if (value === undefined) return;
        const ok = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, value));
        if (ok !== value) onChange(ok);
      }} />
  );
}

/** Accepted answers, separated by commas, with a preview of how they were understood. */
function AnswersField({ label, value, onChange, d, showFirst = false }: { label: string; value?: string[]; onChange: (xs: string[]) => void; d: T; showFirst?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const help = useId();
  const list = value ?? [];
  return (
    <div className="min-w-0">
      <Field label={label}>
        <input className="pg-input" aria-describedby={help} placeholder={d.editor.answersExample} value={answersText(draft, value)}
          onChange={(x) => { setDraft(x.target.value); onChange(parseAnswers(x.target.value)); }}
          onBlur={() => setDraft(joinAnswers(value))} />
      </Field>
      <div id={help} className="mt-1.5 text-sm text-pg-muted">
        {list.length > 0 && (
          <ul className="mb-1 flex flex-wrap gap-1.5">
            {list.map((a, i) => (
              <li key={i} className="max-w-full truncate rounded-full bg-black/10 px-2.5 py-0.5 text-pg-ink">{a}{showFirst && i === 0 && <span className="text-pg-muted"> · {d.editor.shownAnswer}</span>}</li>
            ))}
          </ul>
        )}
        {d.editor.answersHelp}
      </div>
    </div>
  );
}

function ItemFields({ game, it, d, sessionId, onChange }: { game: GameKind; it: EditableItem; d: T; sessionId: string; onChange: (it: EditableItem) => void }) {
  const e = d.editor;
  const c = it.content;
  const s = it.secret;
  const setC = (patch: Partial<typeof c>) => onChange({ ...it, content: { ...c, ...patch } });
  const setS = (patch: Partial<typeof s>) => onChange({ ...it, secret: { ...s, ...patch } });
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState("");
  const radio = useId();
  const link = "min-h-11 underline disabled:opacity-40";

  const upload = async (file: File | undefined, done: (path: string) => void) => {
    if (!file) return;
    setUploading(true);
    setUploadErr("");
    try { done(await uploadAsset(sessionId, file)); } catch (x) { console.error(x); setUploadErr(errorText(d, x)); } finally { setUploading(false); }
  };

  switch (game) {
    case "quiz":
    case "song": {
      const options = c.options ?? [];
      return (
        <div className="flex flex-col gap-3">
          {game === "song" && (
            <div className="grid items-end gap-3 md:grid-cols-[1fr_170px_170px]">
              <Field label={e.youtube}><input className="pg-input" type="url" value={c.youtube ?? ""} onChange={(x) => setC({ youtube: x.target.value })} /></Field>
              <Field label={e.start}><NumberField min={0} fallback={0} value={c.start ?? 0} onChange={(n) => setC({ start: n })} /></Field>
              <Field label={e.clip}><NumberField min={3} max={60} fallback={20} value={c.clip ?? 20} onChange={(n) => setC({ clip: n })} /></Field>
              <label className="cursor-pointer text-sm underline md:col-span-3">
                {uploading ? e.uploading : c.audio_url ? `✓ ${e.audio}` : e.audio}
                <input type="file" accept="audio/*" className="sr-only" onChange={(x) => void upload(x.target.files?.[0], (path) => setC({ audio_url: path, youtube: "" }))} />
              </label>
              <p className="text-sm text-pg-muted md:col-span-3">{e.songHint}</p>
            </div>
          )}
          <Field label={e.question}><input className="pg-input" value={c.question ?? ""} onChange={(x) => setC({ question: x.target.value })} /></Field>
          <fieldset className="flex flex-col gap-2">
            <legend className="pg-label">{e.markCorrect}</legend>
            {options.map((o, i) => (
              <div key={i} className="flex items-center gap-1">
                <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
                  <input type="radio" name={radio} className="size-5 accent-pg-good" checked={s.correct === i} onChange={() => setS({ correct: i })} aria-label={`${e.option} ${i + 1}: ${e.correctOption}`} />
                </label>
                <input className="pg-input py-2" style={s.correct === i ? { borderColor: "var(--pg-good)", borderWidth: 2 } : undefined}
                  aria-label={`${e.option} ${i + 1}`} placeholder={`${e.option} ${i + 1}`} value={o} onKeyDown={nextOption} onChange={(x) => setC({ options: options.map((y, j) => (j === i ? x.target.value : y)) })} />
              </div>
            ))}
          </fieldset>
          <div className="flex flex-wrap items-center gap-x-4 text-sm">
            <button type="button" className={link} disabled={options.length >= 4} onClick={() => setC({ options: [...options, ""] })}>{e.addOption}</button>
            <button type="button" className={link} disabled={options.length <= 2} onClick={() => onChange(dropLastOption(it))}>{e.removeOption}</button>
            <label className="ml-auto cursor-pointer underline">
              {uploading ? e.uploading : c.image_url ? e.replaceImage : e.image}
              <input type="file" accept="image/*" className="sr-only" onChange={(x) => void upload(x.target.files?.[0], (path) => setC({ image_url: path }))} />
            </label>
            {c.image_url && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={publicUrl(c.image_url)} alt="" className="h-10 rounded" />
                <button type="button" className={link} onClick={() => setC({ image_url: undefined })}>{e.remove}</button>
              </>
            )}
          </div>
          {uploadErr && <p role="alert" className="text-sm text-pg-bad">{uploadErr}</p>}
        </div>
      );
    }
    case "most_likely":
      return <Field label={e.prompt}><input className="pg-input" value={c.prompt ?? ""} onChange={(x) => setC({ prompt: x.target.value })} /></Field>;
    case "photo":
      return <Field label={e.photoChallenge}><input className="pg-input" value={c.prompt ?? ""} onChange={(x) => setC({ prompt: x.target.value })} /></Field>;
    case "race":
      return <Field label={e.raceLabel}><input className="pg-input" value={c.label ?? ""} onChange={(x) => setC({ label: x.target.value })} /></Field>;
    case "estimate":
      return (
        <div className="grid grid-cols-2 items-end gap-3 md:grid-cols-[1fr_160px_120px]">
          <Field label={e.question} className="col-span-2 md:col-span-1"><input className="pg-input" value={c.question ?? ""} onChange={(x) => setC({ question: x.target.value })} /></Field>
          <Field label={e.numberAnswer}><NumberField value={s.answer === undefined || s.answer === "" ? undefined : Number(s.answer)} onChange={(n) => setS({ answer: n })} /></Field>
          <Field label={e.unitLabel}><input className="pg-input" placeholder={e.unit} value={c.unit ?? ""} onChange={(x) => setC({ unit: x.target.value })} /></Field>
        </div>
      );
    case "bluff":
      return (
        <div className="flex flex-col gap-3">
          <Field label={e.question}><input className="pg-input" placeholder={e.bluffQuestion} value={c.question ?? ""} onChange={(x) => setC({ question: x.target.value })} /></Field>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label={e.bluffTruth}><input className="pg-input" value={String(s.answer ?? "")} onChange={(x) => setS({ answer: x.target.value })} /></Field>
            <AnswersField d={d} label={e.bluffAlt} value={s.answers} onChange={(xs) => setS({ answers: xs })} />
          </div>
        </div>
      );
    case "emoji":
      return (
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div className="min-w-0">
            <Field label={e.emojiClue}><input className="pg-input text-2xl" placeholder="🏠👦😱" value={c.emojis ?? ""} onChange={(x) => setC({ emojis: x.target.value })} /></Field>
            {/* "Raktažodžiai": shuffled capitals from the first answer; press again for another order */}
            <button type="button" className={`${link} text-sm`} disabled={!s.answers?.[0]?.trim()} title={e.scrambleHelp}
              onClick={() => setC({ emojis: scrambleWord(s.answers?.[0] ?? ""), hint: c.hint || e.scrambleHint })}>
              🔀 {e.scramble}
            </button>
          </div>
          <AnswersField d={d} label={e.emojiAnswers} value={s.answers} onChange={(xs) => setS({ answers: xs })} showFirst />
          <Field label={e.hint} className="md:col-span-2"><input className="pg-input" value={c.hint ?? ""} onChange={(x) => setC({ hint: x.target.value })} /></Field>
        </div>
      );
    case "draw":
      return <AnswersField d={d} label={e.drawWords} value={s.answers} onChange={(xs) => setS({ answers: xs })} showFirst />;
  }
}
