export type GameKind = "quiz" | "most_likely" | "bluff" | "draw" | "race" | "estimate" | "photo" | "emoji" | "song";
export type Phase = "lobby" | "intro" | "answer" | "vote" | "reveal" | "scores" | "podium";
export type Status = "draft" | "lobby" | "live" | "paused" | "finished";
/** "character" = a drawn character id (components/party/characters.tsx); "emoji" is legacy */
export type AvatarKind = "emoji" | "photo" | "character";
export type AvatarMode = "emoji" | "photo" | "either";

export type Theme = {
  /** see lib/party/theme.ts SKINS */
  skin?: "noriuto" | "nineties" | "sweater";
  /** legacy (palette era); read only as a fallback for `skin` */
  preset?: string;
  title?: string;
  subtitle?: string;
};
export type EventSettings = {
  avatar_mode?: AvatarMode;
  auto_advance?: boolean;
};

export type SessionRow = {
  id: string;
  code: string;
  owner_id?: string;
  title: string;
  year: number;
  theme: Theme;
  settings: EventSettings;
  status: Status;
  round_idx: number;
  item_idx: number;
  phase: Phase;
  phase_started_at: string | null;
  phase_deadline: string | null;
  paused_remaining_ms: number | null;
  state: EventState;
  version: number;
  created_at: string;
  updated_at: string;
  finished_at: string | null;
  server_now?: string;
};

export type PartyPlayer = {
  session_id: string;
  user_id: string;
  display_name: string;
  avatar_kind: AvatarKind;
  avatar: string;
  kicked: boolean;
  joined_at: string;
};

export type Round = {
  id: string;
  session_id: string;
  idx: number;
  game: GameKind;
  title: string;
  config: RoundConfig;
};
/** disabled: kept in the editor but skipped when the night is played (and not counted on screen). */
export type RoundConfig = { seconds?: number; vote_seconds?: number; taps?: number; disabled?: boolean };

/** Rounds that are actually played, in order. */
export const playable = <R extends { config: RoundConfig }>(rounds: R[]): R[] => rounds.filter((r) => !r.config?.disabled);

export type Item = { id: string; round_id: string; idx: number; content: ItemContent };
export type ItemContent = {
  question?: string;
  options?: string[];
  image_url?: string;
  prompt?: string;
  emojis?: string;
  hint?: string;
  unit?: string;
  label?: string;
  /** song: a YouTube link or an uploaded audio file, played from `start` for `clip` seconds */
  youtube?: string;
  audio_url?: string;
  start?: number;
  clip?: number;
};
export type ItemSecret = {
  correct?: number;
  answer?: string | number;
  answers?: string[];
  options?: BluffSecretOption[];
  truth_id?: string;
};

export type Submission = {
  id: number;
  session_id: string;
  item_id: string;
  user_id: string;
  phase: "answer" | "vote";
  attempt: number;
  payload: Record<string, unknown>;
  is_correct: boolean | null;
  created_at: string;
};

export type ScoreRow = { user_id: string; points: number; reason: string };

export type BluffOption = { id: string; text: string };
export type BluffSecretOption = { id: string; authors: string[] };
export type PhotoEntry = { user_id: string; url: string };

/** Public show state on the event row. Only contains what everyone may see. */
export type EventState = {
  drawer_id?: string;
  options?: BluffOption[];
  photos?: PhotoEntry[];
  reveal?: Reveal;
};

export type Reveal = {
  answer?: string | number;
  correct?: number;
  counts?: Record<string, number>;
  truth_id?: string;
  fooled?: Record<string, string[]>; // option id -> voter ids
  authors?: Record<string, string[]>; // option id -> author ids
  picks?: Record<string, string>; // player -> choice/option/target (stringified)
  guesses?: { user_id: string; value: number; diff: number }[];
  order?: string[]; // solvers / finishers in order
  winners?: string[];
  points: Record<string, number>;
};

export type LeaderRow = {
  user_id: string;
  display_name: string;
  avatar_kind: AvatarKind;
  avatar: string;
  points: number;
  rank: number;
};
