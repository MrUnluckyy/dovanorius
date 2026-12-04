"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import type { Live } from "@/lib/party/live";
import type { T } from "@/lib/party/i18n";
import { msLeft } from "@/lib/party/clock";
import { onSoundChange, play, resumeIfEnabled, setSound, soundEnabled } from "@/lib/party/sound";

export function useSoundOn() {
  return useSyncExternalStore(onSoundChange, soundEnabled, () => false);
}

/** Speaker toggle for the TV (90s: lives in the system tray). */
export function SoundToggle({ d }: { d: T }) {
  const on = useSoundOn();
  return (
    <button type="button" className="pg-tray-btn" onClick={() => setSound(!on)} aria-pressed={on} title={on ? d.soundOn : d.soundOff}>
      <span aria-hidden>{on ? "🔊" : "🔇"}</span>
      <span className="sr-only">{d.sound}</span>
    </button>
  );
}

/** Plays the TV's cues as the show moves: joins, rounds, ticks, reveals, podium. */
export function useTvSound(live: Live) {
  const ev = live.event;
  const prev = useRef<{ phase?: string; players: number; item?: string }>({ players: -1 });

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
