"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { createSession, listHostedSessions } from "@/lib/party/admin";
import { errorText, usePartyT } from "@/lib/party/i18n";
import type { SessionRow } from "@/lib/party/types";
import { SKIN_LIST, type SkinId } from "@/lib/party/theme";
import { PACKS, type PackId } from "@/lib/party/samples";

/** Create a game night: from a ready-made pack, a previous night, or empty. Account users only. */
export function CreateNight({ defaultTitle }: { defaultTitle: string }) {
  const d = usePartyT();
  const locale = useLocale();
  const router = useRouter();
  const [title, setTitle] = useState(defaultTitle);
  const [source, setSource] = useState<string>("sample");
  const [pack, setPack] = useState<PackId>("nineties");
  const [skin, setSkin] = useState<SkinId>("nineties");
  const lang = locale === "en" ? "en" : "lt";
  const [previous, setPrevious] = useState<SessionRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    void listHostedSessions().then(setPrevious).catch(() => setPrevious([]));
  }, []);
  const copying = source !== "sample" && source !== "empty";

  return (
    <form className="nr-card flex flex-col gap-4 p-5" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      setErr("");
      try {
        const s = await createSession({
          title: title.trim() || defaultTitle,
          lang,
          skin,
          pack: source === "sample" ? pack : undefined,
          copyFrom: copying ? source : undefined,
        });
        router.push(`/zaidimai/${s.code}/redaguoti`);
      } catch (x) {
        console.error(x);
        setErr(errorText(d, x));
        setBusy(false);
      }
    }}>
      <h2 className="nr-h3">{d.createNight}</h2>
      <div>
        <label className="mb-1 block text-[14px] text-(--nr-muted)" htmlFor="pg-title">{d.editor.title}</label>
        <input id="pg-title" className="input input-bordered w-full" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} />
      </div>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-1 text-[14px] text-(--nr-muted)">{d.editor.theme}</legend>
        {SKIN_LIST.map((sk) => (
          <label key={sk.id} className={`nr-badge cursor-pointer ${skin === sk.id ? "nr-badge-solid" : "nr-badge-outline"}`}>
            <input type="radio" name="skin" className="sr-only" checked={skin === sk.id} onChange={() => setSkin(sk.id)} />
            {sk.label[locale === "en" ? "en" : "lt"]}
          </label>
        ))}
      </fieldset>
      <div className="flex flex-col gap-2 text-[15px]">
        <label className="flex items-center gap-2"><input type="radio" className="radio radio-sm" checked={source === "sample"} onChange={() => setSource("sample")} /> {d.withSample}</label>
        {source === "sample" && (
          <fieldset className="flex flex-wrap gap-2 pl-6">
            <legend className="sr-only">{d.withSample}</legend>
            {PACKS.map((p) => (
              <label key={p.id} className={`nr-badge cursor-pointer ${pack === p.id ? "nr-badge-solid" : "nr-badge-outline"}`}>
                <input type="radio" name="pack" className="sr-only" checked={pack === p.id} onChange={() => { setPack(p.id); setSkin(p.skin); }} />
                <span aria-hidden>{p.emoji}</span> {p.label[lang]}
              </label>
            ))}
          </fieldset>
        )}
        {previous.length > 0 && (
          <label className="flex flex-wrap items-center gap-2">
            <input type="radio" className="radio radio-sm" checked={copying} onChange={() => setSource(previous[0].id)} /> {d.copyFrom}
            <select className="select select-bordered select-sm" value={copying ? source : previous[0].id} onChange={(e) => setSource(e.target.value)}>
              {previous.map((p) => <option key={p.id} value={p.id}>{p.theme.title || p.title} {p.year} · {p.code}</option>)}
            </select>
          </label>
        )}
        <label className="flex items-center gap-2"><input type="radio" className="radio radio-sm" checked={source === "empty"} onChange={() => setSource("empty")} /> {d.emptyProgram}</label>
      </div>
      {err && <p className="text-[14px] text-red-600">{err}</p>}
      <button className="nr-btn nr-btn-primary self-start" disabled={busy}>{busy ? d.creatingNight : d.createNight}</button>
    </form>
  );
}
