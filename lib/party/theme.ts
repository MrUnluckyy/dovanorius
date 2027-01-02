import type { GameKind, Theme } from "@/lib/party/types";

/**
 * A skin is a whole art direction (type, surfaces, frame, motion, details),
 * not a palette. Components stay the same; app/zaidimai/party.css styles them
 * per `data-skin`, and a few skin parts (backdrops, the 90s desktop icons) are
 * React in components/party/skins.
 */
export type SkinId = "noriuto" | "nineties" | "sweater";

export type Skin = {
  id: SkinId;
  /** shown in the editor's skin picker */
  label: { lt: string; en: string };
  blurb: { lt: string; en: string };
  /** emoji avatars that fit the skin */
  avatars: string[];
  /** quiz answer markers, one per option */
  answerMarks: string[];
  /** the Race game: who runs, and where to */
  racer: string;
  finish: string;
  /** phone reactions, floating up the TV */
  reactions: string[];
  /** a Christmas look: says "Merry Christmas" at the end and plays carols */
  festive?: boolean;
  /** window title per screen (8.3 DOS names in Dial-up '98); skins without window chrome omit it */
  windowTitle?: (screen: ScreenKey) => string;
};

export type ScreenKey = GameKind | "lobby" | "scores" | "podium" | "paused" | "join";

/** Every screen is a "program" on the 90s desktop. */
const DOS_NAMES: Record<ScreenKey, string> = {
  lobby: "SETUP.EXE", join: "SETUP.EXE", scores: "HISCORE.TXT", podium: "WINNER.BMP", paused: "PAUSE.COM",
  quiz: "QUIZ.EXE", most_likely: "VOTE.EXE", bluff: "FIBS.EXE", draw: "PAINT.EXE", race: "MODEM.EXE",
  estimate: "CALC.EXE", photo: "PHOTOS.EXE", emoji: "MOVIES.EXE", song: "JUKEBOX.EXE",
};

const REACTIONS = ["❤️", "🎉", "😂", "🔥", "👏", "😱"];

export const SKINS: Record<SkinId, Skin> = {
  noriuto: {
    id: "noriuto",
    label: { lt: "Noriuto", en: "Noriuto" },
    blurb: { lt: "Švarus noriuto stilius: kreminis fonas, balti blokai, viena geltona spalva.", en: "Clean noriuto look: cream page, white blocks, one yellow accent." },
    avatars: ["🎁", "🦊", "🐻", "🐼", "🦉", "🐧", "🐨", "🐿️", "🌻", "🍋", "🍪", "🧁", "🎈", "⭐", "🌙", "☕", "🍓", "🌵", "🐝", "🐳"],
    answerMarks: ["A", "B", "C", "D"],
    racer: "🚀",
    finish: "🏁",
    reactions: REACTIONS,
  },
  nineties: {
    id: "nineties",
    label: { lt: "90-ieji", en: "The 90s" },
    blurb: { lt: "90-ųjų kompiuterio darbalaukis: WordArt, VHS kasetės nuotaika ir Disketis padėjėjas. Žaidėjai atsiranda kaip darbalaukio ikonos.", en: "A 90s computer desktop: WordArt, a home-video feel and Floppy the assistant. Players show up as desktop icons." },
    avatars: ["💾", "📼", "📟", "🕹️", "👾", "📺", "☎️", "🎧", "🛹", "🦖", "🍕", "🧃", "💿", "🖥️", "🌈", "😎", "🤘", "🐬", "👽", "🍭"],
    answerMarks: ["▲", "●", "■", "★"],
    racer: "🛹",
    finish: "🌐",
    reactions: REACTIONS,
    windowTitle: (screen) => DOS_NAMES[screen],
  },
  sweater: {
    id: "sweater",
    label: { lt: "Bjaurus megztinis", en: "Ugly sweater" },
    blurb: { lt: "Kalėdinis megztinis: mezgimo tekstūra, šiaurietiški raštai, prisiūti lopai.", en: "A Christmas jumper: knit texture, Fair Isle bands, stitched-on patches." },
    avatars: ["🦌", "⛄", "🎄", "🧦", "🍪", "🔔", "🎅", "🤶", "🧝", "🕯️", "❄️", "🎁", "🥛", "🐧", "🦊", "🍫", "🧣", "🌟", "🫖", "🐻‍❄️"],
    answerMarks: ["❄", "♥", "✦", "♣"],
    racer: "🦌",
    finish: "🏠",
    reactions: ["❄️", "🎄", "😂", "🔥", "👏", "😱"],
    festive: true,
  },
};

/** Older rows stored `preset` (palette names); anything unknown becomes Noriuto. */
export function skinOf(theme: Theme | undefined | null): Skin {
  const id = theme?.skin ?? theme?.preset;
  return (id && SKINS[id as SkinId]) || SKINS.noriuto;
}

export const SKIN_LIST = Object.values(SKINS);
