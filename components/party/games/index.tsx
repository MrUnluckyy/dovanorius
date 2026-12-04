"use client";

import type { GameKind } from "@/lib/party/types";
import type { GameProps } from "./common";
import { QuizPhone, QuizTv } from "./quiz";
import { MostLikelyPhone, MostLikelyTv } from "./mostLikely";
import { BluffPhone, BluffTv } from "./bluff";
import { DrawPhone, DrawTv } from "./draw";
import { RacePhone, RaceTv } from "./race";
import { EstimatePhone, EstimateTv } from "./estimate";
import { PhotoPhone, PhotoTv } from "./photo";
import { EmojiPhone, EmojiTv } from "./emoji";
import { SongPhone, SongTv } from "./song";

type C = (p: GameProps) => React.ReactNode;
export const GAMES: Record<GameKind, { icon: string; Phone: C; Tv: C }> = {
  quiz: { icon: "❄️", Phone: QuizPhone, Tv: QuizTv },
  most_likely: { icon: "👉", Phone: MostLikelyPhone, Tv: MostLikelyTv },
  bluff: { icon: "🤥", Phone: BluffPhone, Tv: BluffTv },
  draw: { icon: "🖍️", Phone: DrawPhone, Tv: DrawTv },
  race: { icon: "🦌", Phone: RacePhone, Tv: RaceTv },
  estimate: { icon: "🎯", Phone: EstimatePhone, Tv: EstimateTv },
  photo: { icon: "📸", Phone: PhotoPhone, Tv: PhotoTv },
  emoji: { icon: "🎬", Phone: EmojiPhone, Tv: EmojiTv },
  song: { icon: "🎵", Phone: SongPhone, Tv: SongTv },
};
