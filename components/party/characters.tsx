"use client";

import { useId } from "react";

/**
 * The cast players pick from on the join screen: 24 original winter characters,
 * drawn as stickers (ink outline, flat colour, a coloured disc behind) so they sit
 * well on all three skins. Each is a recipe of shared parts, which keeps the set
 * consistent and makes adding one a matter of a few lines.
 *
 * Stored as party_players.avatar_kind = 'character', avatar = id. One character
 * per player per game night (unique index in the DB).
 */

const INK = "#231f18";
const SW = 3; // outline width in the 100×100 viewBox

type Ears = "round" | "pointy" | "long" | "antlers" | "palmate" | "tufts" | "tiny" | "spikes" | "horns" | "lynx" | "none";
type Muzzle = "snout" | "beak" | "carrot" | "button" | "pig" | "stork" | "smile";
type Hat = "beanie" | "santa" | "tophat" | "earmuffs" | "crown" | "elf" | "headphones" | "bow" | "cap" | "none";
type Extra = "scarf" | "glasses" | "mask" | "face" | "spots" | "beard" | "icing" | "belly" | "stripe";

export type CharacterDef = {
  id: string;
  name: { lt: string; en: string };
  bg: string;
  body: string;
  /** muzzle, inner ears, face patch */
  light: string;
  ears: Ears;
  muzzle: Muzzle;
  hat?: Hat;
  hatColor?: string;
  extras?: Extra[];
  extraColor?: string;
  nose?: string;
};

export const CHARACTERS: CharacterDef[] = [
  { id: "fox", name: { lt: "Lapė", en: "Fox" }, bg: "#cfe8d5", body: "#e8743b", light: "#fff4e6", ears: "pointy", muzzle: "snout", extras: ["scarf"], extraColor: "#2f6f4f" },
  { id: "bear", name: { lt: "Meškis", en: "Bear" }, bg: "#ffd166", body: "#9a6a43", light: "#e9c9a0", ears: "round", muzzle: "snout", hat: "beanie", hatColor: "#c8463d" },
  { id: "owl", name: { lt: "Pelėda", en: "Owl" }, bg: "#b9dcf2", body: "#a67c52", light: "#f3e2c4", ears: "tufts", muzzle: "beak", extras: ["face", "glasses"] },
  { id: "penguin", name: { lt: "Pingvinas", en: "Penguin" }, bg: "#f6b8a2", body: "#2c3a4f", light: "#ffffff", ears: "none", muzzle: "beak", hat: "earmuffs", hatColor: "#c8463d", extras: ["face"] },
  { id: "reindeer", name: { lt: "Elniukas", en: "Reindeer" }, bg: "#cfe8d5", body: "#b98552", light: "#f0dcc0", ears: "antlers", muzzle: "button", nose: "#e0263f" },
  { id: "snowman", name: { lt: "Besmegenis", en: "Snowman" }, bg: "#b9dcf2", body: "#ffffff", light: "#ffffff", ears: "none", muzzle: "carrot", hat: "tophat", hatColor: "#231f18", extras: ["scarf"], extraColor: "#c8463d" },
  { id: "bunny", name: { lt: "Kiškis", en: "Bunny" }, bg: "#d9c8f0", body: "#d8d2cc", light: "#f7d6dc", ears: "long", muzzle: "button", nose: "#e88aa0", extras: ["scarf"], extraColor: "#ffd166" },
  { id: "cat", name: { lt: "Katinas", en: "Cat" }, bg: "#ffd166", body: "#3a3633", light: "#f1e6d8", ears: "pointy", muzzle: "button", nose: "#e88aa0", hat: "santa", hatColor: "#c8463d" },
  { id: "frog", name: { lt: "Varlė", en: "Frog" }, bg: "#f7c6cf", body: "#6dbb5a", light: "#d6efc8", ears: "none", muzzle: "smile", hat: "crown", hatColor: "#f2b632" },
  { id: "raccoon", name: { lt: "Meškėnas", en: "Raccoon" }, bg: "#ffd166", body: "#9a9893", light: "#f2efe9", ears: "round", muzzle: "snout", extras: ["mask"] },
  { id: "hedgehog", name: { lt: "Ežiukas", en: "Hedgehog" }, bg: "#cfe8d5", body: "#e7c9a0", light: "#f6e7d1", ears: "spikes", muzzle: "button", nose: INK, extraColor: "#7a5534" },
  { id: "mouse", name: { lt: "Pelytė", en: "Mouse" }, bg: "#b9dcf2", body: "#b8b2ad", light: "#f7d6dc", ears: "round", muzzle: "button", nose: "#e88aa0", hat: "bow", hatColor: "#c8463d" },
  { id: "piglet", name: { lt: "Paršiukas", en: "Piglet" }, bg: "#cfe8d5", body: "#f4a9b8", light: "#f7c6cf", ears: "pointy", muzzle: "pig", hat: "headphones", hatColor: "#2c3a4f" },
  { id: "polar", name: { lt: "Baltasis lokys", en: "Polar bear" }, bg: "#9ec9e6", body: "#fbf8f2", light: "#ffffff", ears: "round", muzzle: "snout", extras: ["scarf"], extraColor: "#2f6f4f" },
  { id: "elf", name: { lt: "Nykštukas", en: "Elf" }, bg: "#f6b8a2", body: "#f2c7a5", light: "#f7d6c0", ears: "pointy", muzzle: "smile", hat: "elf", hatColor: "#2f8f5b" },
  { id: "ginger", name: { lt: "Meduolis", en: "Gingerbread" }, bg: "#b9dcf2", body: "#b9773f", light: "#d9a06a", ears: "none", muzzle: "smile", extras: ["icing"] },
  { id: "bullfinch", name: { lt: "Sniegena", en: "Bullfinch" }, bg: "#cfe8d5", body: "#8f9aa6", light: "#e8584a", ears: "none", muzzle: "beak", hat: "cap", hatColor: INK, extras: ["belly"] },
  { id: "stork", name: { lt: "Gandras", en: "Stork" }, bg: "#ffd166", body: "#ffffff", light: "#ffffff", ears: "none", muzzle: "stork", hat: "beanie", hatColor: "#2c3a4f" },
  { id: "wolf", name: { lt: "Vilkas", en: "Wolf" }, bg: "#d9c8f0", body: "#7d8790", light: "#e6e8ea", ears: "pointy", muzzle: "snout", hat: "headphones", hatColor: "#c8463d" },
  { id: "moose", name: { lt: "Briedis", en: "Moose" }, bg: "#f7c6cf", body: "#6b4a33", light: "#b88a66", ears: "palmate", muzzle: "snout" },
  { id: "lynx", name: { lt: "Lūšis", en: "Lynx" }, bg: "#b9dcf2", body: "#d4a56a", light: "#f6ead6", ears: "lynx", muzzle: "snout", extras: ["spots"], extraColor: "#7a5534" },
  { id: "badger", name: { lt: "Barsukas", en: "Badger" }, bg: "#cfe8d5", body: "#5b5550", light: "#f3efe8", ears: "tiny", muzzle: "snout", extras: ["stripe", "scarf"], extraColor: "#ffd166" },
  { id: "cow", name: { lt: "Karvutė", en: "Cow" }, bg: "#b9dcf2", body: "#fbf8f2", light: "#f4a9b8", ears: "horns", muzzle: "pig", extras: ["spots"], extraColor: "#231f18" },
  { id: "goat", name: { lt: "Ožiukas", en: "Goat" }, bg: "#f6b8a2", body: "#ece4d6", light: "#f7efe2", ears: "horns", muzzle: "button", nose: "#8a6a55", extras: ["beard"], hat: "bow", hatColor: "#2f8f5b" },
];

/** Dark faces get white eyes with a pupil, or the eyes vanish (cat, penguin). */
function isDark(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 90;
}

const BY_ID = new Map(CHARACTERS.map((c) => [c.id, c]));
export const characterOf = (id: string) => BY_ID.get(id);

/** A stable small number per id, so each character blinks on its own rhythm. */
function seed(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

const o = { stroke: INK, strokeWidth: SW, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

function EarsPart({ c }: { c: CharacterDef }) {
  switch (c.ears) {
    case "round":
      return <g {...o}><circle cx="27" cy="38" r="11" fill={c.body} /><circle cx="73" cy="38" r="11" fill={c.body} /><circle cx="27" cy="38" r="5.5" fill={c.light} strokeWidth={0} /><circle cx="73" cy="38" r="5.5" fill={c.light} strokeWidth={0} /></g>;
    case "tiny":
      return <g {...o}><circle cx="30" cy="38" r="7" fill={c.body} /><circle cx="70" cy="38" r="7" fill={c.body} /></g>;
    case "pointy":
      return <g {...o}><path d="M22 50 L26 18 L46 36 Z" fill={c.body} /><path d="M78 50 L74 18 L54 36 Z" fill={c.body} /><path d="M28 40 L29 27 L38 35 Z" fill={c.light} strokeWidth={0} /><path d="M72 40 L71 27 L62 35 Z" fill={c.light} strokeWidth={0} /></g>;
    case "lynx":
      return <g {...o}><path d="M22 50 L27 16 L46 36 Z" fill={c.body} /><path d="M78 50 L73 16 L54 36 Z" fill={c.body} /><path d="M27 17 L26 6 M73 17 L74 6" /></g>;
    case "tufts":
      return <g {...o}><path d="M26 44 L24 22 L40 34 Z" fill={c.body} /><path d="M74 44 L76 22 L60 34 Z" fill={c.body} /></g>;
    case "long":
      return <g {...o}><ellipse cx="38" cy="22" rx="8" ry="20" fill={c.body} transform="rotate(-10 38 22)" /><ellipse cx="62" cy="22" rx="8" ry="20" fill={c.body} transform="rotate(10 62 22)" /><ellipse cx="38" cy="24" rx="3.5" ry="13" fill={c.light} strokeWidth={0} transform="rotate(-10 38 24)" /><ellipse cx="62" cy="24" rx="3.5" ry="13" fill={c.light} strokeWidth={0} transform="rotate(10 62 24)" /></g>;
    case "antlers": {
      const d = "M36 36 L30 20 L22 14 M30 20 L33 10 M64 36 L70 20 L78 14 M70 20 L67 10";
      return <g fill="none" strokeLinecap="round" strokeLinejoin="round"><path d={d} stroke={INK} strokeWidth={8} /><path d={d} stroke="#8a5a2b" strokeWidth={3.5} /><g {...o}><ellipse cx="24" cy="44" rx="8" ry="5" fill={c.body} transform="rotate(-25 24 44)" /><ellipse cx="76" cy="44" rx="8" ry="5" fill={c.body} transform="rotate(25 76 44)" /></g></g>;
    }
    case "palmate":
      return <g {...o}><path d="M34 38 C20 36 10 28 12 16 L18 22 L20 12 L26 20 L30 12 L33 24 C35 28 36 32 34 38 Z" fill="#d9b98a" /><path d="M66 38 C80 36 90 28 88 16 L82 22 L80 12 L74 20 L70 12 L67 24 C65 28 64 32 66 38 Z" fill="#d9b98a" /></g>;
    case "horns":
      return <g {...o}><path d="M36 36 C32 24 34 16 40 12 C38 20 40 28 44 33 Z" fill="#efe3c8" /><path d="M64 36 C68 24 66 16 60 12 C62 20 60 28 56 33 Z" fill="#efe3c8" /><ellipse cx="22" cy="50" rx="9" ry="5" fill={c.body} transform="rotate(-15 22 50)" /><ellipse cx="78" cy="50" rx="9" ry="5" fill={c.body} transform="rotate(15 78 50)" /></g>;
    case "spikes":
      return <path {...o} fill={c.extraColor} d="M16 66 L12 54 L20 50 L14 38 L26 36 L24 24 L36 28 L40 16 L50 24 L60 16 L64 28 L76 24 L74 36 L86 38 L80 50 L88 54 L84 66 Z" />;
    default:
      return null;
  }
}

function HatPart({ c }: { c: CharacterDef }) {
  const h = c.hatColor ?? "#c8463d";
  switch (c.hat) {
    case "beanie":
      return <g {...o}><path d="M22 47 C22 22 34 16 50 16 C66 16 78 22 78 47 Z" fill={h} /><rect x="19" y="39" width="62" height="11" rx="5.5" fill="#fbf8f2" /><circle cx="50" cy="13" r="6" fill="#fbf8f2" /></g>;
    case "santa":
      return <g {...o}><path d="M24 44 C26 22 40 14 58 15 C72 16 82 26 86 38 L78 40 C74 32 68 28 62 28 C70 34 74 40 76 44 Z" fill={h} /><rect x="21" y="38" width="58" height="10" rx="5" fill="#fbf8f2" /><circle cx="84" cy="40" r="6" fill="#fbf8f2" /></g>;
    case "tophat":
      return <g {...o}><rect x="34" y="6" width="32" height="28" rx="3" fill={h} /><rect x="26" y="31" width="48" height="7" rx="3.5" fill={h} /><rect x="34" y="24" width="32" height="6" fill="#c8463d" strokeWidth={0} /></g>;
    case "earmuffs":
      return <g {...o}><path d="M22 52 C22 22 78 22 78 52" fill="none" stroke={INK} strokeWidth={7} /><path d="M22 52 C22 22 78 22 78 52" fill="none" stroke={h} strokeWidth={3} /><circle cx="21" cy="56" r="9" fill={h} /><circle cx="79" cy="56" r="9" fill={h} /></g>;
    case "headphones":
      return <g {...o}><path d="M20 56 C18 20 82 20 80 56" fill="none" stroke={INK} strokeWidth={7} /><path d="M20 56 C18 20 82 20 80 56" fill="none" stroke={h} strokeWidth={3} /><rect x="13" y="48" width="12" height="18" rx="5" fill={h} /><rect x="75" y="48" width="12" height="18" rx="5" fill={h} /></g>;
    case "crown":
      return <path {...o} fill={h} d="M32 36 L32 16 L41 25 L50 12 L59 25 L68 16 L68 36 Z" />;
    case "elf":
      return <g {...o}><path d="M24 44 C30 20 50 8 82 6 C68 16 66 28 76 44 Z" fill={h} /><rect x="21" y="38" width="58" height="10" rx="5" fill="#c8463d" /><circle cx="82" cy="7" r="5" fill="#f2b632" /></g>;
    case "bow":
      return <g {...o}><path d="M64 30 L52 22 L52 38 Z" fill={h} /><path d="M64 30 L76 22 L76 38 Z" fill={h} /><circle cx="64" cy="30" r="4" fill={h} /></g>;
    case "cap":
      return <path fill={h} d="M22 54 C22 34 34 32 50 32 C66 32 78 34 78 54 C70 44 60 42 50 42 C40 42 30 44 22 54 Z" />;
    default:
      return null;
  }
}

function MuzzlePart({ c }: { c: CharacterDef }) {
  const smile = (y: number) => <path d={`M44 ${y} Q50 ${y + 5} 56 ${y}`} fill="none" stroke={INK} strokeWidth={2.5} strokeLinecap="round" />;
  switch (c.muzzle) {
    case "snout":
      return <g><ellipse {...o} cx="50" cy="70" rx="14" ry="10" fill={c.light} /><ellipse cx="50" cy="65" rx="5" ry="3.5" fill={INK} />{smile(71)}</g>;
    case "beak":
      return <path {...o} fill="#f2a33a" d="M43 64 L57 64 L50 74 Z" />;
    case "stork":
      return <path {...o} fill="#e0473a" d="M45 63 L55 63 L50 92 Z" />;
    case "carrot":
      return <g><path {...o} fill="#f08a2c" d="M50 62 L50 70 L76 67 Z" />{smile(74)}</g>;
    case "button":
      return <g><ellipse {...o} cx="50" cy="66" rx="5.5" ry="4.5" fill={c.nose ?? INK} />{smile(71)}</g>;
    case "pig":
      return <g><ellipse {...o} cx="50" cy="68" rx="10" ry="7" fill={c.light} /><ellipse cx="46.5" cy="68" rx="1.8" ry="2.6" fill={INK} /><ellipse cx="53.5" cy="68" rx="1.8" ry="2.6" fill={INK} /></g>;
    default:
      return <path d="M40 68 Q50 78 60 68" fill="none" stroke={INK} strokeWidth={2.8} strokeLinecap="round" />;
  }
}

/** One character as an SVG sticker. `blink` adds the idle blink (off for tiny chips). */
export function Character({ id, size = 64, blink = true, className = "" }: { id: string; size?: number; blink?: boolean; className?: string }) {
  const c = BY_ID.get(id) ?? CHARACTERS[0];
  const clip = useId();
  const ex = new Set(c.extras ?? []);
  const s = seed(c.id);
  // eyes sit on the face patch when there is one, else on the fur
  const whites = ex.has("mask") || (!ex.has("face") && isDark(c.body));
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={`pg-char ${className}`} aria-hidden>
      <defs><clipPath id={clip}><circle cx="50" cy="50" r="48" /></clipPath></defs>
      <circle cx="50" cy="50" r="48" fill={c.bg} />
      <g clipPath={`url(#${clip})`}>
        {/* shoulders */}
        <ellipse {...o} cx="50" cy="112" rx="40" ry="28" fill={c.body} />
        {ex.has("belly") && <ellipse cx="50" cy="104" rx="24" ry="20" fill={c.light} />}
        {ex.has("scarf") && <g {...o}><path d="M22 84 Q50 96 78 84 L80 94 Q50 106 20 94 Z" fill={c.extraColor} /><rect x="58" y="90" width="11" height="18" rx="3" fill={c.extraColor} /></g>}
      </g>
      <EarsPart c={c} />
      {/* head */}
      <ellipse {...o} cx="50" cy="58" rx="30" ry="27" fill={c.body} />
      {ex.has("face") && <ellipse cx="50" cy="61" rx="22" ry="20" fill={c.light} />}
      {ex.has("belly") && <ellipse cx="50" cy="72" rx="16" ry="10" fill={c.light} />}
      {ex.has("spots") && <g fill={c.extraColor} opacity={0.85}><circle cx="30" cy="54" r="3" /><circle cx="70" cy="52" r="3.5" /><circle cx="66" cy="42" r="2.2" /><circle cx="34" cy="44" r="2.4" /></g>}
      {ex.has("icing") && <path d="M27 48 Q31 44 35 48 T43 48 T51 48 T59 48 T67 48 T75 48" fill="none" stroke="#fff" strokeWidth={2.5} strokeLinecap="round" />}
      {ex.has("stripe") && <path d="M44 33 C46 31 54 31 56 33 L54 64 L46 64 Z" fill={c.light} />}
      {ex.has("mask") && <g fill="#4a4743"><ellipse cx="39" cy="56" rx="10" ry="7" /><ellipse cx="61" cy="56" rx="10" ry="7" /></g>}
      <HatPart c={c} />
      {/* cheeks */}
      <ellipse cx="32" cy="66" rx="5" ry="3" fill="#ff7f8f" opacity={0.45} />
      <ellipse cx="68" cy="66" rx="5" ry="3" fill="#ff7f8f" opacity={0.45} />
      <g className={blink ? "pg-eyes" : undefined} style={blink ? { animationDelay: `${-(s % 70) / 10}s`, animationDuration: `${5 + (s % 4)}s` } : undefined}>
        <circle cx="40" cy="57" r="4.3" fill={whites ? "#fff" : INK} />
        <circle cx="60" cy="57" r="4.3" fill={whites ? "#fff" : INK} />
        {whites && <><circle cx="40" cy="57" r="2.6" fill={INK} /><circle cx="60" cy="57" r="2.6" fill={INK} /></>}
        <circle cx="41.4" cy="55.6" r="1.3" fill="#fff" />
        <circle cx="61.4" cy="55.6" r="1.3" fill="#fff" />
      </g>
      {ex.has("glasses") && <g fill="none" stroke={INK} strokeWidth={2.5}><circle cx="40" cy="57" r="8" /><circle cx="60" cy="57" r="8" /><path d="M48 57 L52 57" /></g>}
      <MuzzlePart c={c} />
      {ex.has("beard") && <path {...o} fill="#fbf8f2" d="M44 82 L56 82 L50 94 Z" />}
    </svg>
  );
}
