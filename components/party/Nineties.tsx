"use client";

import type { T } from "@/lib/party/i18n";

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

/** Pause: a blue screen in Kalėdos '98, a dimmed card elsewhere. */
export function PauseScreen({ d, nineties, compact = false }: { d: T; nineties: boolean; compact?: boolean }) {
  if (!nineties) {
    return (
      <div className="pg-bsod p-6">
        <div className="pg-card px-10 py-8"><div className="pg-title text-5xl">{d.paused}</div></div>
      </div>
    );
  }
  const lines = d.bsodText.split("\n");
  return (
    <div className="pg-bsod p-6" role="status">
      <div className="pg-bsod-body" style={compact ? { fontSize: "1.25rem" } : undefined}>
        <div className="text-center"><span className="pg-bsod-head">{d.bsodTitle}</span></div>
        {lines.slice(0, -1).join("\n")}
        {"\n"}
        <span>{lines.at(-1)?.replace(/_$/, "")}</span><span data-blink>_</span>
      </div>
    </div>
  );
}
