"use client";

import { useEffect, useState } from "react";
import { useLiveEvent } from "@/lib/party/live";
import { usePartyT } from "@/lib/party/i18n";
import { advance, kick, pause, resume } from "@/lib/party/engine/host";
import { Loading, ThemeRoot } from "@/components/party/ui";
import { HostControls, useAutoAdvance } from "@/components/party/HostControls";
import { TvView } from "@/components/party/TvView";
import { SoundToggle, useTvSound } from "@/components/party/Sound";

/** The big screen. Owner only (checked by the page); joinUrl = this game night's phone page (QR). */
export function TvClient({ sessionId, joinUrl }: { sessionId: string; joinUrl: string }) {
  const live = useLiveEvent(sessionId, "tv");
  const ev = live.event;
  const d = usePartyT();
  const [showControls, setShowControls] = useState(true);
  useAutoAdvance(live);
  useTvSound(live);

  // keyboard: Space/→ next, P pause, F fullscreen, H hide controls
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!ev || (e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === " " || e.key === "ArrowRight") { e.preventDefault(); void advance(ev.id, ev.version); }
      if (e.key === "p") void (ev.status === "paused" ? resume(ev.id) : pause(ev.id));
      if (e.key === "f") void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
      if (e.key === "h") setShowControls((x) => !x);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ev]);

  if (!ev) return <ThemeRoot><Loading /></ThemeRoot>;
  return (
    <TvView live={live} d={d} url={joinUrl} tray={<SoundToggle d={d} />}
      onKick={showControls ? (userId, kicked) => kick(ev.id, userId, kicked) : undefined}
      controls={showControls && (
        <>
          <HostControls live={live} d={d} />
          <span className="ml-auto text-sm opacity-80">{d.tvKeys}</span>
        </>
      )} />
  );
}
