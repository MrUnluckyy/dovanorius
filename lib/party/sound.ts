"use client";

/**
 * Game-night sound, synthesised with Web Audio: no files, nothing to license.
 * - music: a soft music-box loop of public-domain carols (Jingle Bells, 1857;
 *   Deck the Halls, traditional), very quiet, ducked under song clips;
 * - sfx: short cues for joins, rounds, ticks, reveals and the podium.
 * Browsers only allow audio after a user gesture, so the TV turns it on from a
 * button (remembered per device).
 */

type Note = [midi: number, beats: number];

// melody notes (MIDI), one octave up later for the music-box sound
const JINGLE: Note[] = [
  [64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2], [64, 1], [67, 1], [60, 1.5], [62, 0.5], [64, 4],
  [65, 1], [65, 1], [65, 1.5], [65, 0.5], [65, 1], [64, 1], [64, 1], [64, 0.5], [64, 0.5], [64, 1], [62, 1], [62, 1], [64, 1], [62, 2], [67, 2],
  [64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2], [64, 1], [67, 1], [60, 1.5], [62, 0.5], [64, 4],
  [65, 1], [65, 1], [65, 1], [65, 1], [65, 1], [64, 1], [64, 1], [64, 0.5], [64, 0.5], [67, 1], [67, 1], [65, 1], [62, 1], [60, 4],
];
const DECK: Note[] = [
  [67, 1.5], [65, 0.5], [64, 1], [62, 1], [60, 1], [62, 1], [64, 1], [60, 1],
  [62, 0.5], [64, 0.5], [65, 0.5], [62, 0.5], [64, 1.5], [62, 0.5], [60, 1], [59, 1], [60, 2],
  [67, 1.5], [65, 0.5], [64, 1], [62, 1], [60, 1], [62, 1], [64, 1], [60, 1],
  [62, 0.5], [64, 0.5], [65, 0.5], [62, 0.5], [64, 1.5], [62, 0.5], [60, 1], [59, 1], [60, 2],
];
const SONGS = [JINGLE, DECK];
const BEAT = 0.36; // seconds: slow and cosy

const KEY = "pg-sound";
let ctx: AudioContext | null = null;
let master: GainNode, music: GainNode, sfx: GainNode;
let musicOn = false;
let musicTimer: ReturnType<typeof setTimeout> | null = null;
let ducked = false;
const listeners = new Set<() => void>();

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export function soundEnabled(): boolean {
  try { return localStorage.getItem(KEY) === "on"; } catch { return false; }
}

function ensure(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    music = ctx.createGain(); music.gain.value = 0.05; music.connect(master);
    sfx = ctx.createGain(); sfx.gain.value = 0.32; sfx.connect(master);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Call from a click/keypress. */
export function setSound(on: boolean) {
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* private mode */ }
  if (on) { ensure(); startMusic(); play("join"); } else stopMusic();
  listeners.forEach((l) => l());
}
export function onSoundChange(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }

/** Resume after a reload once the page has been interacted with (autoplay rules). */
export function resumeIfEnabled() {
  if (soundEnabled()) { ensure(); startMusic(); }
}

/** Quieter (or silent) music while something else needs the room, e.g. a song clip. */
export function duckMusic(on: boolean) {
  ducked = on;
  if (!ctx) return;
  music.gain.cancelScheduledValues(ctx.currentTime);
  music.gain.linearRampToValueAtTime(on ? 0 : 0.05, ctx.currentTime + 0.6);
}

function startMusic() {
  if (musicOn || !ctx) return;
  musicOn = true;
  let song = 0;
  const playSong = () => {
    if (!musicOn || !ctx) return;
    let t = ctx.currentTime + 0.1;
    for (const [n, b] of SONGS[song % SONGS.length]) {
      musicBox(hz(n + 12), t, b * BEAT);
      t += b * BEAT;
    }
    const len = SONGS[song % SONGS.length].reduce((a, [, b]) => a + b * BEAT, 0);
    song++;
    musicTimer = setTimeout(playSong, (len + 3) * 1000); // a breath between carols
  };
  playSong();
}

function stopMusic() {
  musicOn = false;
  if (musicTimer) clearTimeout(musicTimer);
}

/** A music-box tine: sine + a quiet octave, quick attack, long soft decay. */
function musicBox(f: number, t: number, len: number) {
  if (!ctx || ducked) return;
  for (const [mult, vol] of [[1, 1], [2, 0.18]] as const) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = f * mult;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + Math.max(0.6, len * 1.6));
    o.connect(g).connect(music);
    o.start(t);
    o.stop(t + Math.max(0.7, len * 1.7));
  }
}

function tone(f: number, t: number, dur: number, type: OscillatorType = "square", vol = 1, slideTo?: number) {
  const c = ctx!;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(sfx);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(t: number, dur: number, from: number, to: number, vol = 0.6) {
  const c = ctx!;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(from, t);
  bp.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(bp).connect(g).connect(sfx);
  src.start(t);
}

export type Sfx = "join" | "round" | "go" | "tick" | "timeup" | "reveal" | "scores" | "podium" | "modem" | "tap";

export function play(name: Sfx) {
  if (!soundEnabled()) return;
  const c = ensure();
  const t = c.currentTime + 0.01;
  switch (name) {
    case "join": tone(1046, t, 0.09, "square", 0.5); tone(1568, t + 0.08, 0.14, "square", 0.5); break;
    case "tap": tone(880, t, 0.04, "square", 0.25); break;
    case "go": noise(t, 0.35, 400, 4000, 0.35); tone(523, t + 0.05, 0.25, "triangle", 0.6, 1046); break;
    case "tick": tone(1400, t, 0.03, "square", 0.35); break;
    case "timeup": tone(196, t, 0.35, "square", 0.6); tone(147, t + 0.12, 0.4, "square", 0.6); break;
    case "reveal": [523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * 0.08, 0.35, "triangle", 0.7)); break;
    case "round": // a warm, original "power on" swell
      [261.6, 329.6, 392, 493.9, 587.3].forEach((f, i) => tone(f, t + i * 0.12, 1.4 - i * 0.1, "triangle", 0.45));
      break;
    case "scores": [392, 523, 659].forEach((f, i) => tone(f, t + i * 0.1, 0.3, "square", 0.4)); tone(784, t + 0.32, 0.6, "square", 0.45); break;
    case "podium":
      [523, 523, 523, 698].forEach((f, i) => tone(f, t + i * 0.16, i === 3 ? 0.9 : 0.14, "square", 0.5));
      [698, 880, 1046].forEach((f) => tone(f, t + 0.7, 1.2, "triangle", 0.35));
      break;
    case "modem": { // dial tones, then the screech everyone remembers (synthesised, exaggerated)
      [[697, 1209], [770, 1336], [852, 1477]].forEach(([a, b], i) => { tone(a, t + i * 0.13, 0.1, "sine", 0.4); tone(b, t + i * 0.13, 0.1, "sine", 0.4); });
      tone(2100, t + 0.45, 0.35, "sawtooth", 0.25, 980);
      noise(t + 0.75, 0.5, 2500, 900, 0.4);
      tone(1200, t + 1.0, 0.3, "square", 0.2, 2400);
      break;
    }
  }
}
