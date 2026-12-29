"use client";

import { useState } from "react";
import { errorText, type T } from "@/lib/party/i18n";

/** Kalėdos '98 set pieces. Each renders for every skin but is only visible under data-skin="nineties" (party.css). */

const BULBS = ["#ff3ea5", "#ffd23f", "#35d6ff", "#e0263f", "#28c26b", "#7b2cff"];

export function Garland({ count = 22 }: { count?: number }) {
  return (
    <div aria-hidden className="pg-garland">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} style={{ "--c": BULBS[i % BULBS.length], animationDelay: `${(i % 4) * 0.4}s` } as React.CSSProperties} />
      ))}
    </div>
  );
}

/** Scanlines + the VHS on-screen display of a home video of a 1998 Christmas party. */
export function TvOverlay({ d }: { d: T }) {
  return (
    <>
      <div aria-hidden className="pg-crt" />
      <div aria-hidden className="pg-vhs pg-vhs-play">▶ PLAY</div>
      <div aria-hidden className="pg-vhs pg-vhs-date">{d.vhsDate}</div>
    </>
  );
}

/** Snaigiukas, the pixel snowman assistant (an original character, in a Win95 tooltip bubble). */
export function Assistant({ d, game, tip }: { d: T; game: string; tip: string }) {
  return (
    <div className="pg-assistant pg-rise" style={{ animationDelay: "600ms" }}>
      <div className="pg-assistant-bubble">
        <b>{d.assistantHello.replace("{game}", game)}</b>
        <div className="mt-1">{d.assistantTip} {tip}</div>
      </div>
      <div aria-hidden className="pg-assistant-who">⛄</div>
    </div>
  );
}

export function DesktopExtras({ d }: { d: T }) {
  const icons: [string, string][] = [["🖥️", d.iconComputer], ["📝", d.iconList], ["🗑️", d.iconBin]];
  return (
    <div aria-hidden className="pg-desktop-extras">
      {icons.map(([e, label]) => (
        <div key={label} className="pg-icon">
          <span className="text-5xl leading-none">{e}</span>
          <span className="pg-icon-label">{label.replaceAll("_", "_\u200b")}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * Pause: a blue screen in Kalėdos '98, a dimmed card elsewhere. It covers the whole
 * screen, host buttons included, so whoever may resume (`onResume`: the TV and the
 * host's own phone) gets the button right here. Players are told who can.
 */
export function PauseScreen({ d, nineties, compact = false, onResume }: { d: T; nineties: boolean; compact?: boolean; onResume?: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const action = onResume ? (
    <div className="flex flex-col items-center gap-3">
      <button type="button" autoFocus disabled={busy} className={`pg-btn ${compact ? "px-8 py-4 text-xl" : "px-12 py-5 text-3xl"}`}
        onClick={async () => {
          setBusy(true);
          setErr("");
          try { await onResume(); } catch (e) { console.error(e); setErr(errorText(d, e)); } finally { setBusy(false); }
        }}>▶ {d.resume}</button>
      {!compact && !nineties && <p className="text-lg text-pg-muted">{d.resumeAnyKey}</p>}
      {err && <p role="alert" className="font-bold">{err}</p>}
    </div>
  ) : null;
  if (!nineties) {
    return (
      <div className="pg-bsod p-6" role="status">
        <div className="pg-card flex flex-col items-center gap-6 px-10 py-8 text-center">
          <div className="pg-title text-5xl">{d.paused}</div>
          {action ?? <p className="text-lg">{d.pausedByHost}</p>}
        </div>
      </div>
    );
  }
  const lines = d.bsodText.split("\n");
  return (
    <div className="pg-bsod flex-col gap-8 p-6" role="status">
      <div className="pg-bsod-body" style={compact ? { fontSize: "1.25rem" } : undefined}>
        <div className="text-center"><span className="pg-bsod-head">{d.bsodTitle}</span></div>
        {/* "press any key" is only true on the TV */}
        {onResume && !compact ? (
          <>
            {lines.slice(0, -1).join("\n")}
            {"\n"}
            <span>{lines.at(-1)?.replace(/_$/, "")}</span><span data-blink>_</span>
          </>
        ) : [...lines.slice(0, 2), ...(onResume ? [] : ["", d.pausedByHost])].join("\n")}
      </div>
      {action}
    </div>
  );
}
