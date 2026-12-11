/**
 * Tiny synthesized sounds for the reveal: no audio files, nothing to load.
 * Every sound is a few oscillators through one gain envelope, so it can't
 * stack up or keep playing (the party-games lesson: own the bus, cut it).
 * Muted state persists in localStorage; browsers only allow audio after a tap,
 * and the game always starts with one.
 */
let ctx: AudioContext | null = null;
const KEY = "nr-reveal-sound";

export function soundOn(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(KEY) !== "off";
}

export function setSoundOn(on: boolean) {
  window.localStorage.setItem(KEY, on ? "on" : "off");
}

function audio(): AudioContext | null {
  if (typeof window === "undefined" || !soundOn()) return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(freq: number, at: number, dur: number, type: OscillatorType = "sine", vol = 0.08, glideTo?: number) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  /** A chip or answer tapped. */
  tap: () => tone(660, 0, 0.07, "triangle", 0.05),
  /** A card lands on the table. */
  deal: (i: number) => tone(320 + i * 30, 0, 0.09, "triangle", 0.04, 220 + i * 20),
  /** A card flips open: a small rising pop. */
  flip: () => {
    tone(520, 0, 0.12, "sine", 0.07, 880);
    tone(1320, 0.05, 0.1, "sine", 0.03);
  },
  /** The top pick: a short major arpeggio. */
  fanfare: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.07, 0.35, "triangle", 0.06)),
  /** Saved to the wish list. */
  save: () => {
    tone(784, 0, 0.1, "sine", 0.06);
    tone(1175, 0.06, 0.14, "sine", 0.05);
  },
};

export function buzz(ms = 12) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(ms);
}
