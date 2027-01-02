"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import type { Live } from "@/lib/party/live";
import type { T } from "@/lib/party/i18n";
import { msLeft } from "@/lib/party/clock";
import { skinOf } from "@/lib/party/theme";
import { onSoundChange, play, resumeIfEnabled, setFestiveMusic, setSound, soundState, type SoundState } from "@/lib/party/sound";

export function useSoundState(): SoundState {
  return useSyncExternalStore(onSoundChange, soundState, () => "off");
}

/**
 * Speaker toggle for the TV (90s: lives in the system tray).
 * After a reload the browser keeps audio muted until the first click, so a
 * remembered "on" shows as "blocked" and a click wakes it rather than turning it off.
 */
export function SoundToggle({ d }: { d: T }) {
  const state = useSoundState();
  const label = state === "on" ? d.soundOn : state === "blocked" ? d.soundBlocked : d.soundOff;
  return (
    <button type="button" className="pg-tray-btn" data-state={state} onClick={() => setSound(state !== "on")} aria-pressed={state === "on"} title={label}>
      <span aria-hidden>{state === "on" ? "🔊" : state === "blocked" ? "🔈" : "🔇"}</span>
      {state === "blocked" ? <span className="pg-tray-hint">{d.soundBlocked}</span> : <span className="sr-only">{d.sound}</span>}
    </button>
  );
}

/** Plays the TV's cues as the show moves: joins, rounds, ticks, reveals, podium. */
export function useTvSound(live: Live) {
  const ev = live.event;
  const prev = useRef<{ phase?: string; players: number; item?: string }>({ players: -1 });

  const festive = !!skinOf(ev?.theme).festive;
  useEffect(() => { setFestiveMusic(festive); }, [festive]);

  // browsers need a gesture before audio: the host's first key/click resumes it
  useEffect(() => {
    const wake = () => resumeIfEnabled();
    window.addEventListener("keydown", wake, { once: true });
    window.addEventListener("pointerdown", wake, { once: true });
    return () => { window.removeEventListener("keydown", wake); window.removeEventListener("pointerdown", wake); };
  }, []);

  const active = live.players.filter((p) => !p.kicked).length;
  useEffect(() => {
    const p = prev.current;
    if (p.players >= 0 && active > p.players) play("join");
    p.players = active;
  }, [active]);

  useEffect(() => {
    if (!ev) return;
    const p = prev.current;
    const key = `${ev.round_idx}:${ev.item_idx}:${ev.phase}`;
    if (p.item === key) return;
    const first = p.item === undefined;
    p.item = key;
    if (first) return;
    if (ev.phase === "intro") play("round");
    else if (ev.phase === "answer") play(live.round?.game === "race" ? "modem" : "go");
    else if (ev.phase === "vote") play("go");
    else if (ev.phase === "reveal") play("reveal");
    else if (ev.phase === "scores") play("scores");
    else if (ev.phase === "podium") play("podium");
  }, [ev, live.round?.game]);

  // last five seconds tick, then a buzzer
  useEffect(() => {
    if (!ev || ev.status !== "live" || (ev.phase !== "answer" && ev.phase !== "vote") || !ev.phase_deadline) return;
    let last = -1;
    const id = setInterval(() => {
      const left = msLeft(ev.phase_deadline);
      if (left === null) return;
      const s = Math.ceil(left / 1000);
      if (s !== last && s <= 5 && s > 0) play("tick");
      if (s === 0 && last > 0) play("timeup");
      last = s;
    }, 200);
    return () => clearInterval(id);
  }, [ev]);
}
