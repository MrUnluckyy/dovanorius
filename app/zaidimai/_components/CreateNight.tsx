"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { createSession, listHostedSessions } from "@/lib/party/admin";
import { errorText, usePartyT } from "@/lib/party/i18n";
import type { SessionRow } from "@/lib/party/types";
import { SKIN_LIST, type SkinId } from "@/lib/party/theme";
import { PACKS, packRounds, type PackId } from "@/lib/party/samples";
import { programCounts } from "@/lib/party/editor";

/** Create a game night: from a ready-made pack, a previous night, or empty. Account users only. */
export function CreateNight({ defaultTitle, create = createSession }: {
  defaultTitle: string;
  /** the design preview passes a fake one, so nothing is written */
  create?: typeof createSession;
}) {
  const d = usePartyT();
  const locale = useLocale();
  const router = useRouter();
  const [title, setTitle] = useState(defaultTitle);
  const [source, setSource] = useState<"pack" | "copy" | "empty">("pack");
  const [pack, setPack] = useState<PackId>("pop");
  const [skin, setSkin] = useState<SkinId>("noriuto");
  const lang = locale === "en" ? "en" : "lt";
  const [previous, setPrevious] = useState<SessionRow[]>([]);
  const [copyId, setCopyId] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    void listHostedSessions().then(setPrevious).catch(() => setPrevious([]));
  }, []);
  const b = d.builder;
  const copyFrom = previous.find((p) => p.id === copyId) ?? previous[0];
  const packs = useMemo(() => PACKS.map((p) => ({ ...p, counts: programCounts(packRounds(lang, p.id)) })), [lang]);

  return (
    <form className="nr-card flex flex-col gap-4 p-5" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      setErr("");
      try {
        const s = await create({
          title: title.trim() || defaultTitle,
          lang,
          skin,
          pack: source === "pack" ? pack : undefined,
          copyFrom: source === "copy" ? copyFrom?.id : undefined,
        });
        router.push(`/zaidimai/${s.code}/redaguoti`);
      } catch (x) {
        console.error(x);
        setErr(errorText(d, x));
        setBusy(false);
      }
    }}>
      <h2 className="nr-h3">{d.createNight}</h2>
      <fieldset>
        <legend className="mb-1 text-[15px] font-semibold">{b.whatToPlay}</legend>
        <p className="mb-3 text-pretty text-[14px] text-(--nr-muted)">{b.packHint}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {packs.map((p) => (
            <Choice key={p.id} emoji={p.emoji} title={p.label[lang]} checked={source === "pack" && pack === p.id}
              body={b.counts.replace("{rounds}", String(p.counts.rounds)).replace("{questions}", String(p.counts.questions)).replace("{minutes}", String(p.counts.minutes))}
              onPick={() => { setSource("pack"); setPack(p.id); setSkin(p.skin); }} />
          ))}
          {previous.length > 0 && <Choice emoji="📄" title={b.copyTitle} body={b.copyBody} checked={source === "copy"} onPick={() => setSource("copy")} />}
          <Choice emoji="✏️" title={b.emptyTitle} body={b.emptyBody} checked={source === "empty"} onPick={() => setSource("empty")} />
        </div>
      </fieldset>
      {source === "copy" && copyFrom && (
        <div>
          <label className="mb-1 block text-[15px] font-semibold" htmlFor="pg-copy">{b.copyWhich}</label>
          <select id="pg-copy" className="select select-bordered w-full" value={copyFrom.id} onChange={(e) => setCopyId(e.target.value)}>
            {previous.map((p) => <option key={p.id} value={p.id}>{p.theme.title || p.title} {p.year} · {p.code}</option>)}
          </select>
        </div>
      )}
      <div>
        <label className="mb-1 block text-[15px] font-semibold" htmlFor="pg-title">{b.nameIt}</label>
        <input id="pg-title" className="input input-bordered w-full" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} />
      </div>
      {/* a copy keeps the look of the night it comes from */}
      {source !== "copy" && (
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-1 text-[15px] font-semibold">{d.editor.theme}</legend>
          {SKIN_LIST.map((sk) => (
            <label key={sk.id} className={`nr-badge cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${skin === sk.id ? "nr-badge-solid" : "nr-badge-outline"}`}>
              <input type="radio" name="skin" className="sr-only" checked={skin === sk.id} onChange={() => setSkin(sk.id)} />
              {sk.label[lang]}
            </label>
          ))}
        </fieldset>
      )}
      {err && <p role="alert" className="text-[14px] text-red-600">{err}</p>}
      <button className="nr-btn nr-btn-primary self-start" disabled={busy}>{busy ? d.creatingNight : b.createAndEdit}</button>
    </form>
  );
}

function Choice({ emoji, title, body, checked, onPick }: { emoji: string; title: string; body: string; checked: boolean; onPick: () => void }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${checked ? "border-(--nr-ink)" : "border-black/10 hover:border-black/30"}`}>
      <input type="radio" name="source" className="sr-only" checked={checked} onChange={onPick} />
      <span aria-hidden className="text-2xl leading-none">{emoji}</span>
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold">{title}</span>
        <span className="block text-pretty text-[13px] tabular-nums text-(--nr-muted)">{body}</span>
      </span>
    </label>
  );
}
