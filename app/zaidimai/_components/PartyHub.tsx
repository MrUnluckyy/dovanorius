"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePartyT } from "@/lib/party/i18n";
import { loginRedirect } from "@/utils/auth/account";
import type { SessionRow } from "@/lib/party/types";
import { CreateNight } from "./CreateNight";

export function PartyHub({ account, mine, defaultTitle }: { account: boolean; mine: SessionRow[]; defaultTitle: string }) {
  const d = usePartyT();
  const router = useRouter();
  const [code, setCode] = useState("");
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
          <CreateNight defaultTitle={defaultTitle} />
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
                </div>
              ))}
            </section>
          )}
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
