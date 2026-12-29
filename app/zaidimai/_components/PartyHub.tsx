"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { errorText, usePartyT } from "@/lib/party/i18n";
import { loginRedirect } from "@/utils/auth/account";
import type { SessionRow } from "@/lib/party/types";
import { playAgain } from "@/lib/party/engine/host";
import { createSession, deleteSession } from "@/lib/party/admin";
import { useLocale } from "next-intl";
import { CreateNight } from "./CreateNight";

export function PartyHub({ account, mine, defaultTitle }: { account: boolean; mine: SessionRow[]; defaultTitle: string }) {
  const d = usePartyT();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const fail = (e: unknown) => { console.error(e); setErr(errorText(d, e)); };
  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-6 px-4 py-8">
      <header>
        <h1 className="nr-h2">{d.appName} 🎮</h1>
        <p className="nr-lead mt-2">{d.createNightHint}</p>
      </header>

      <form className="nr-card flex flex-wrap items-center gap-3 p-5" onSubmit={(e) => { e.preventDefault(); if (code.length === 5) router.push(`/zaidimai/${code}`); }}>
        <label className="w-full text-[15px] font-semibold" htmlFor="pg-code">{d.enterCode}</label>
        <input id="pg-code" className="input input-bordered flex-1 text-center text-2xl font-bold uppercase tracking-[0.4em]"
          maxLength={5} autoCapitalize="characters" placeholder="ABCDE" value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))} />
        <button className="nr-btn nr-btn-primary" disabled={code.length !== 5}>{d.join}</button>
      </form>

      {account ? (
        <>
          {mine.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="nr-h3">{d.myGames}</h2>
              {mine.map((s) => (
                <div key={s.id} className="nr-card flex flex-wrap items-center gap-3 px-5 py-4">
                  <div className="min-w-40 flex-1">
                    <div className="text-[16px] font-semibold">{s.theme.title || s.title} <span className="text-(--nr-muted)">{s.year}</span></div>
                    <div className="text-[13px] text-(--nr-muted)">{d.code} <b className="tracking-widest text-(--nr-ink)">{s.code}</b> · {d.status[s.status]}</div>
                  </div>
                  <Link className="nr-btn nr-btn-outline nr-btn-sm" href={`/zaidimai/${s.code}/redaguoti`}>✏️ {d.editProgram}</Link>
                  <a className="nr-btn nr-btn-primary nr-btn-sm" href={`/zaidimai/${s.code}/tv`} target="_blank" rel="noreferrer">📺 TV</a>
                  {s.status === "finished" && <Link className="nr-btn nr-btn-outline nr-btn-sm" href={`/zaidimai/${s.code}/rezultatai`}>🏆</Link>}
                  {s.status === "finished" && <PlayAgainButton id={s.id} label={d.playAgain} confirmLabel={d.playAgainConfirm} onError={fail} />}
                  <DuplicateNightButton source={s} label={d.duplicateNight} copyTitle={d.duplicateTitle} onError={fail} />
                  <DeleteNightButton id={s.id} label={d.deleteNight} confirmLabel={d.deleteNightConfirm} onError={fail} />
                </div>
              ))}
              {err && <p role="alert" className="text-[14px] text-red-600">{err}</p>}
            </section>
          )}
          <CreateNight defaultTitle={defaultTitle} />
        </>
      ) : (
        <div className="nr-card p-5">
          <p className="text-[15px]">{d.loginToCreate}</p>
          <Link className="nr-btn nr-btn-dark mt-3" href={loginRedirect("/zaidimai")}>{d.login}</Link>
        </div>
      )}
    </div>
  );
}

/** Reset a finished night to the lobby (scores wiped). Two taps, like on the TV. */
function PlayAgainButton({ id, label, confirmLabel, onError }: { id: string; label: string; confirmLabel: string; onError: (e: unknown) => void }) {
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <button className={`nr-btn nr-btn-sm ${armed ? "nr-btn-dark" : "nr-btn-outline"}`} disabled={busy}
      onBlur={() => setArmed(false)}
      onClick={async () => {
        if (!armed) return setArmed(true);
        setBusy(true);
        try { await playAgain(id); router.refresh(); } catch (e) { onError(e); } finally { setBusy(false); setArmed(false); }
      }}>
      ↺ {armed ? confirmLabel : label}
    </button>
  );
}

/** Delete a night for good. Two taps, the second one says what it costs. */
function DeleteNightButton({ id, label, confirmLabel, onError }: { id: string; label: string; confirmLabel: string; onError: (e: unknown) => void }) {
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <button className={`nr-btn nr-btn-sm ${armed ? "nr-btn-dark" : "nr-btn-outline"}`} disabled={busy} aria-label={armed ? confirmLabel : label}
      onBlur={() => setArmed(false)}
      onClick={async () => {
        if (!armed) return setArmed(true);
        setBusy(true);
        try { await deleteSession(id); router.refresh(); } catch (e) { onError(e); setBusy(false); setArmed(false); }
      }}>
      🗑️ {armed ? confirmLabel : label}
    </button>
  );
}

/**
 * Copy a night: same look, rounds, questions and answers (turned-off rounds stay off),
 * new code, fresh draft with no players. Opens the copy's editor to rename it.
 */
function DuplicateNightButton({ source, label, copyTitle, onError }: { source: SessionRow; label: string; copyTitle: string; onError: (e: unknown) => void }) {
  const router = useRouter();
  const lang = useLocale() === "en" ? "en" : "lt";
  const [busy, setBusy] = useState(false);
  return (
    <button className="nr-btn nr-btn-outline nr-btn-sm" disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const title = copyTitle.replace("{title}", source.theme.title || source.title);
          const copy = await createSession({ title, lang, skin: source.theme.skin ?? "noriuto", copyFrom: source.id });
          router.push(`/zaidimai/${copy.code}/redaguoti`);
        } catch (e) { onError(e); setBusy(false); }
      }}>
      📄 {busy ? "…" : label}
    </button>
  );
}
