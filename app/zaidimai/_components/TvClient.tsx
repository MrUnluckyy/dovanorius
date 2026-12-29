"use client";

import { useEffect, useState } from "react";
import { useLiveEvent } from "@/lib/party/live";
import { usePartyT } from "@/lib/party/i18n";
import { advance, kick, openLobby, pause, resume } from "@/lib/party/engine/host";
import { Centered, Loading, ThemeRoot } from "@/components/party/ui";
import { createClient } from "@/utils/supabase/client";
import { HostControls, useAutoAdvance } from "@/components/party/HostControls";
import { TvView } from "@/components/party/TvView";
import { SoundToggle, useTvSound } from "@/components/party/Sound";

/** The big screen. Owner only (checked by the page); joinUrl = this game night's phone page (QR). */
export function TvClient({ sessionId, joinUrl }: { sessionId: string; joinUrl: string }) {
  const live = useLiveEvent(sessionId, "tv");
  const ev = live.event;
  const d = usePartyT();
  const [showControls, setShowControls] = useState(true);
  const signedOut = useSignedOut();
  useAutoAdvance(live);
  useTvSound(live);

  // Opening the TV means "we're playing": open the night for joining right away. It
  // used to sit in draft behind an extra "Atidaryti" click while the QR was already on
  // screen, so phones that scanned it were told the game wasn't open yet.
  const draftId = ev?.status === "draft" && !signedOut ? ev.id : null;
  useEffect(() => {
    if (draftId) openLobby(draftId).catch((e) => console.error(e));
  }, [draftId]);

  // keyboard: Space/→ next, P pause, F fullscreen, H hide controls
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // a held-down key would race through the questions
      if (!ev || e.repeat || (e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return; // browser shortcuts (reload, print, find)
      const key = e.key.toLowerCase(); // Caps Lock
      // paused: any key goes on, as the pause screen says (F still means fullscreen)
      if (ev.status === "paused" && key !== "f") {
        if (["shift", "tab", "capslock", "escape"].includes(key)) return;
        e.preventDefault();
        resume(ev.id).catch((x) => console.error(x));
        return;
      }
      if (e.key === " " || e.key === "ArrowRight") { e.preventDefault(); void advance(ev.id, ev.version); }
      if (key === "p") void pause(ev.id);
      if (key === "f") void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
      if (key === "h") setShowControls((x) => !x);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ev]);

  // The TV runs the game as the host, under RLS: without a session every read is
  // a 401 and the screen just stops (2026-12-19: signing out on another device
  // revoked this tab's refresh token mid-question). Say so instead of freezing.
  if (signedOut) {
    const next = typeof window === "undefined" ? "/zaidimai" : window.location.pathname + window.location.search;
    return (
      <ThemeRoot theme={ev?.theme}>
        <Centered className="max-w-xl">
          <div className="pg-card pg-dialog px-8 py-8" role="alert">
            <h1 className="pg-title text-4xl">{d.tvSignedOut}</h1>
            <p className="text-lg leading-snug">{d.tvSignedOutBody}</p>
            <a className="pg-btn text-xl" href={`/prisijungti?next=${encodeURIComponent(next)}`}>{d.tvSignIn}</a>
          </div>
        </Centered>
      </ThemeRoot>
    );
  }
  if (!ev) return <ThemeRoot><Loading /></ThemeRoot>;
  return (
    <TvView live={live} d={d} url={joinUrl} tray={<SoundToggle d={d} />} onResume={() => resume(ev.id)}
      onKick={showControls ? (userId, kicked) => kick(ev.id, userId, kicked) : undefined}
      controls={showControls && (
        <>
          <HostControls live={live} d={d} />
          <span className="ml-auto text-sm opacity-80">{d.tvKeys}</span>
        </>
      )} />
  );
}

/**
 * True once the browser session is gone (signed out here, or the refresh token was
 * revoked elsewhere and the refresh failed: supabase-js emits SIGNED_OUT for both).
 * Signing back in, e.g. in another tab, reloads the page so every query reruns.
 */
function useSignedOut(): boolean {
  const [out, setOut] = useState(false);
  useEffect(() => {
    let lost = false;
    const { data } = createClient().auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (event !== "INITIAL_SESSION" && !session)) {
        lost = true;
        setOut(true);
      } else if (session && lost) {
        window.location.reload();
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return out;
}
