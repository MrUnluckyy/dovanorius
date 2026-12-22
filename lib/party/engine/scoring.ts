import type { GameKind, ItemSecret, LeaderRow, Reveal, RoundConfig, ScoreRow, Submission } from "@/lib/party/types";

/** Points for 1st, 2nd, … place; everyone after the table gets the last value. */
export const PLACE_POINTS = [1000, 800, 600, 500, 400, 300, 200];
export const PODIUM_POINTS = [1000, 700, 500, 300, 200, 100];

export const DEFAULT_SECONDS: Record<GameKind, number> = {
  quiz: 20, song: 25, most_likely: 25, bluff: 60, draw: 80, race: 30, estimate: 30, photo: 120, emoji: 45,
};
export const DEFAULT_VOTE_SECONDS = 30;
export const DEFAULT_RACE_TAPS = 80;
export const HAS_VOTE_PHASE: Record<GameKind, boolean> = {
  quiz: false, song: false, most_likely: false, bluff: true, draw: false, race: false, estimate: false, photo: true, emoji: false,
};
/** Games where players can keep guessing until right. */
export const MULTI_TRY: Record<GameKind, boolean> = {
  quiz: false, song: false, most_likely: false, bluff: false, draw: true, race: false, estimate: false, photo: false, emoji: true,
};

export type ScoreInput = {
  game: GameKind;
  secret: ItemSecret;
  config: RoundConfig;
  /** answer-phase submissions (all attempts) */
  answers: Submission[];
  /** vote-phase submissions */
  votes: Submission[];
  /** when the answer phase opened (ISO) */
  answerStartedAt: string | null;
  /** active players (not kicked) */
  players: string[];
  drawerId?: string;
};

export type ScoreResult = { reveal: Reveal; scores: ScoreRow[] };

const byTime = (a: Submission, b: Submission) =>
  new Date(a.created_at).getTime() - new Date(b.created_at).getTime() || a.id - b.id;

function place(table: number[], i: number) {
  return table[Math.min(i, table.length - 1)];
}

function toScores(points: Record<string, number>, reason = "answer"): ScoreRow[] {
  return Object.entries(points)
    .filter(([, p]) => p !== 0)
    .map(([user_id, p]) => ({ user_id, points: p, reason }));
}

function add(points: Record<string, number>, id: string, p: number) {
  points[id] = (points[id] ?? 0) + p;
}

export function score(input: ScoreInput): ScoreResult {
  const active = new Set(input.players);
  const answers = input.answers.filter((s) => active.has(s.user_id)).sort(byTime);
  const votes = input.votes.filter((s) => active.has(s.user_id)).sort(byTime);
  const points: Record<string, number> = {};

  switch (input.game) {
    case "quiz":
    case "song": {
      const seconds = input.config.seconds ?? DEFAULT_SECONDS[input.game];
      const start = input.answerStartedAt ? new Date(input.answerStartedAt).getTime() : 0;
      const counts: Record<string, number> = {};
      const picks: Record<string, string> = {};
      for (const s of answers) {
        const choice = Number(s.payload.choice);
        counts[choice] = (counts[choice] ?? 0) + 1;
        picks[s.user_id] = String(choice);
        if (choice === input.secret.correct) {
          const elapsed = Math.max(0, (new Date(s.created_at).getTime() - start) / 1000);
          const speed = Math.max(0, 1 - elapsed / seconds);
          add(points, s.user_id, 500 + Math.round(500 * speed));
        }
      }
      return { reveal: { correct: input.secret.correct, counts, picks, points }, scores: toScores(points) };
    }

    case "most_likely": {
      const counts: Record<string, number> = {};
      const picks: Record<string, string> = {};
      for (const s of answers) {
        const target = String(s.payload.user_id);
        counts[target] = (counts[target] ?? 0) + 1;
        picks[s.user_id] = target;
      }
      const max = Math.max(0, ...Object.values(counts));
      const winners = max > 0 ? Object.keys(counts).filter((k) => counts[k] === max) : [];
      for (const [voter, target] of Object.entries(picks)) {
        if (winners.includes(target)) add(points, voter, 300);
      }
      return { reveal: { counts, picks, winners, points }, scores: toScores(points) };
    }

    case "bluff": {
      const secretOptions = input.secret.options ?? [];
      const authors: Record<string, string[]> = {};
      for (const o of secretOptions) authors[o.id] = o.authors;
      const truthId = input.secret.truth_id ?? "";
      const fooled: Record<string, string[]> = {};
      const picks: Record<string, string> = {};
      for (const v of votes) {
        const opt = String(v.payload.option_id);
        picks[v.user_id] = opt;
        (fooled[opt] ??= []).push(v.user_id);
        if (opt === truthId) {
          add(points, v.user_id, 1000);
        } else {
          for (const a of authors[opt] ?? []) if (a !== v.user_id && active.has(a)) add(points, a, 500);
        }
      }
      return {
        reveal: { answer: input.secret.answer, truth_id: truthId, fooled, authors, picks, points },
        scores: toScores(points),
      };
    }

    case "draw":
    case "emoji": {
      const order: string[] = [];
      for (const s of answers) if (s.is_correct && !order.includes(s.user_id)) order.push(s.user_id);
      order.forEach((id, i) => add(points, id, place(PLACE_POINTS, i)));
      if (input.game === "draw" && input.drawerId && active.has(input.drawerId)) {
        add(points, input.drawerId, 250 * order.length);
      }
      const answer = input.secret.answers?.[0];
      return { reveal: { answer, order, points }, scores: toScores(points) };
    }

    case "race": {
      const target = input.config.taps ?? DEFAULT_RACE_TAPS;
      const last = new Map<string, Submission>();
      for (const s of answers) last.set(s.user_id, s);
      const entries = [...last.values()];
      const finished = entries.filter((s) => Number(s.payload.taps) >= target).sort(byTime);
      const rest = entries
        .filter((s) => Number(s.payload.taps) < target)
        .sort((a, b) => Number(b.payload.taps) - Number(a.payload.taps));
      const order = [...finished, ...rest].map((s) => s.user_id);
      order.forEach((id, i) => {
        if (i < PODIUM_POINTS.length) add(points, id, PODIUM_POINTS[i]);
      });
      const counts = Object.fromEntries(entries.map((s) => [s.user_id, Number(s.payload.taps)]));
      return { reveal: { order, counts, points }, scores: toScores(points) };
    }

    case "estimate": {
      const truth = Number(input.secret.answer);
      const guesses = answers
        .map((s) => ({ user_id: s.user_id, value: Number(s.payload.value), diff: Math.abs(Number(s.payload.value) - truth) }))
        .filter((g) => Number.isFinite(g.value))
        .sort((a, b) => a.diff - b.diff);
      // ties share the better place
      let rank = 0;
      guesses.forEach((g, i) => {
        if (i > 0 && g.diff !== guesses[i - 1].diff) rank = i;
        if (rank < PODIUM_POINTS.length) add(points, g.user_id, PODIUM_POINTS[rank]);
        if (g.diff === 0) add(points, g.user_id, 500);
      });
      return { reveal: { answer: truth, guesses, points }, scores: toScores(points) };
    }

    case "photo": {
      const counts: Record<string, number> = {};
      const picks: Record<string, string> = {};
      for (const v of votes) {
        const target = String(v.payload.user_id);
        if (!active.has(target) || target === v.user_id) continue;
        counts[target] = (counts[target] ?? 0) + 1;
        picks[v.user_id] = target;
      }
      for (const [id, n] of Object.entries(counts)) add(points, id, 200 * n);
      const max = Math.max(0, ...Object.values(counts));
      const winners = max > 0 ? Object.keys(counts).filter((k) => counts[k] === max) : [];
      return { reveal: { counts, picks, winners, points }, scores: toScores(points) };
    }
  }
}

/** Bluff: merge identical fakes, add the truth, shuffle. Public options + private authorship. */
/**
 * How a bluff option is shown: lower case, single spaces, no trailing full stop or
 * "!". Otherwise the truth gives itself away ("KFC" among "kojines", "slides") and
 * so do fakes typed with a capital or a dot.
 */
export function bluffDisplay(text: string): string {
  return text.trim().replace(/\s+/g, " ").replace(/[.!]+$/u, "").toLocaleLowerCase("lt");
}

export function buildBluffOptions(
  answers: Submission[],
  truth: string,
  rand: () => number = Math.random,
  norm: (s: string) => string = normText,
) {
  const groups = new Map<string, { text: string; authors: string[] }>();
  for (const s of [...answers].sort(byTime)) {
    const text = bluffDisplay(String(s.payload.text ?? ""));
    const key = norm(text);
    if (!key) continue;
    const g = groups.get(key);
    if (g) g.authors.push(s.user_id);
    else groups.set(key, { text, authors: [s.user_id] });
  }
  const id = () => Math.floor(rand() * 36 ** 6).toString(36).padStart(6, "0");
  const all = [...groups.values()].map((g) => ({ id: id(), ...g }));
  const truthOpt = { id: id(), text: bluffDisplay(truth), authors: [] as string[] };
  all.push(truthOpt);
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return {
    options: all.map(({ id, text }) => ({ id, text })),
    secretOptions: all.map(({ id, authors }) => ({ id, authors })),
    truthId: truthOpt.id,
  };
}

/** Mirrors public.party_norm() in SQL. */
export function normText(p: string): string {
  const from = "ąčęėįšųūžäöüéèàáíóúñ";
  const to = "aceeisuuzaoueeaaioun";
  let s = p.toLowerCase();
  s = [...s].map((c) => {
    const i = from.indexOf(c);
    return i >= 0 ? to[i] : c;
  }).join("");
  return s.replace(/[^a-z0-9]+/g, "");
}

/** Pick the drawer for item idx: rotate through players by join order. */
export function pickDrawer(playersByJoin: string[], itemIdx: number, roundIdx: number): string | undefined {
  if (playersByJoin.length === 0) return undefined;
  return playersByJoin[(itemIdx + roundIdx) % playersByJoin.length];
}

/** The same players as the overall board, ranked by points scored in one round only. */
export function roundRanking(players: LeaderRow[], scores: { user_id: string; points: number }[]): LeaderRow[] {
  const sum = new Map<string, number>();
  for (const s of scores) sum.set(s.user_id, (sum.get(s.user_id) ?? 0) + Number(s.points));
  const rows = players
    .map((p) => ({ ...p, points: sum.get(p.user_id) ?? 0 }))
    .sort((a, b) => b.points - a.points || a.display_name.localeCompare(b.display_name, "lt"));
  return rows.map((r) => ({ ...r, rank: 1 + rows.filter((o) => o.points > r.points).length }));
}

/**
 * "Raktažodžiai": a word as shuffled capital letters ("Kūčios" → "ČIOKŪS"). Each word
 * of a phrase is shuffled on its own so the word lengths stay a clue ("Kalėdų Senelis"
 * → "DŲLAKĖ LISENES"). Never returns the word itself when its letters allow another order.
 */
export function scrambleWord(text: string, random: () => number = Math.random): string {
  const words = text.trim().toLocaleUpperCase("lt").split(/\s+/).filter(Boolean);
  const shuffleOne = (w: string) => {
    const chars = [...w];
    if (new Set(chars).size < 2) return w;
    for (let attempt = 0; attempt < 30; attempt++) {
      const a = [...chars];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      const out = a.join("");
      if (out !== w) return out;
    }
    return [...chars.slice(1), chars[0]].join("");
  };
  return words.map(shuffleOne).join(" ");
}

