import type { Live } from "@/lib/party/live";
import { SKINS, type SkinId } from "@/lib/party/theme";
import { CHARACTERS } from "@/components/party/characters";
import { samplePack } from "@/lib/party/samples";
import { buildBluffOptions, roundRanking, score, DEFAULT_SECONDS } from "@/lib/party/engine/scoring";
import type { GameKind, Item, ItemContent, LeaderRow, PartyPlayer, Phase, Round, SessionRow, Submission } from "@/lib/party/types";

/**
 * A believable game state for any skin × game × phase, without a database:
 * fake players and answers, reveal computed by the real scoring code.
 * Used by /zaidimai/perziura (design review, theme preview).
 */
export const PREVIEW_GAMES: GameKind[] = ["quiz", "song", "most_likely", "bluff", "draw", "race", "estimate", "photo", "emoji"];
export const PREVIEW_PHASES: Phase[] = ["lobby", "intro", "answer", "vote", "reveal", "scores", "podium"];

// the last few are long on purpose: ?players=12 is the crowded worst case
const NAMES = ["Ona", "Jonas", "Rūta", "Mantas", "Eglė", "Tomas", "Gabija", "Lukas", "Aleksandra", "Konstantinas", "Šarūnė", "Žygimantas"];
const cyc = <V,>(xs: V[], i: number): V => xs[i % xs.length];

function photo(color: string, label: string) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><rect width='400' height='400' fill='${color}'/><text x='200' y='225' font-size='120' text-anchor='middle'>${label}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** ?long=1: worst-case text, to check that nothing ever needs scrolling. */
const LONG: Partial<Record<GameKind, ItemContent>> = {
  emoji: { emojis: "Last Christmas I gave you my heart, but the very next day you ___ it away. This year, to save me from tears, I'll give it to someone special", hint: "Užbaik dainos eilutę" },
  quiz: { question: "Kurie du miestai iki šiol ginčijasi, kuris iš jų pirmasis pastatė viešą Kalėdų eglę miesto aikštėje (apie 1510 metus)?", options: ["Vilnius ir Krokuva, nes abu tada priklausė tai pačiai valstybei", "Ryga ir Talinas", "Talinas ir Helsinkis, nors Helsinkis tada dar buvo kaimas", "Ryga ir Strasbūras"] },
  song: { youtube: "https://www.youtube.com/watch?v=yXQViqx6GMY", options: ["All I Want for Christmas Is You (Super Festive Version)", "Do They Know It's Christmas? (Band Aid 1984)", "Rockin' Around the Christmas Tree", "Merry Christmas Everyone"] },
};

export function mockLive(opts: { skin: SkinId; game: GameKind; phase: Phase; lang: "lt" | "en"; now: number; long?: boolean; players?: number }): Live {
  const { skin, game, phase, lang, now } = opts;
  const at = (s: number) => new Date(now - 20_000 + s * 1000).toISOString();
  const players: PartyPlayer[] = NAMES.slice(0, Math.min(Math.max(opts.players ?? 7, 2), NAMES.length)).map((name, i) => ({
    session_id: "preview", user_id: `u${i + 1}`, display_name: name, avatar_kind: "character",
    avatar: CHARACTERS[(i * 5 + (skin === "nineties" ? 1 : skin === "sweater" ? 2 : 0)) % CHARACTERS.length].id, kicked: false, joined_at: at(i),
  }));
  const ids = players.map((p) => p.user_id);

  const pack = samplePack(lang, skin);
  const roundsData = PREVIEW_GAMES.map((g) => pack.find((r) => r.game === g) ?? samplePack(lang, "nineties").find((r) => r.game === g)!);
  const rounds: Round[] = roundsData.map((r, idx) => ({ id: `r${idx}`, session_id: "preview", idx, game: r.game, title: r.title, config: r.config ?? {} }));
  const round = rounds[PREVIEW_GAMES.indexOf(game)];
  const sample = roundsData[round.idx].items[0];
  const item: Item = { id: "i0", round_id: round.id, idx: 0, content: opts.long && LONG[game] ? { ...sample.content, ...LONG[game] } : sample.content };
  const secret = sample.secret ?? {};

  // fake answers that make a good reveal
  const sub = (user_id: string, payload: Record<string, unknown>, s: number, extra: Partial<Submission> = {}): Submission =>
    ({ id: Math.round(s * 100), session_id: "preview", item_id: "i0", user_id, phase: "answer", attempt: 1, payload, is_correct: null, created_at: at(s), ...extra });
  let answers: Submission[] = [];
  let votes: Submission[] = [];
  const state: SessionRow["state"] = {};
  switch (game) {
    case "song":
    case "quiz": answers = ids.slice(0, -1).map((u, i) => sub(u, { choice: cyc([secret.correct ?? 0, 1, secret.correct ?? 0, 2, secret.correct ?? 0, 3], i) }, 3 + i * 2)); break;
    case "most_likely": answers = ids.map((u, i) => sub(u, { user_id: i === 2 ? ids[4] : i % 3 === 1 ? ids[4] : ids[2] }, 2 + i)); break;
    case "bluff": {
      // typed the way people type (capitals, a full stop): options must still all look alike
      const fakes = lang === "lt"
        ? ["Kojines", "SLIDES", "pyragus.", "Batus", "raktus", "Kaktusus", "pirštines", "Kepures!", "rogutes", "Žvakes", "Lempas"]
        : ["Socks", "SKIS", "cakes.", "Shoes", "keys", "Plants", "gloves", "Hats!", "sleds", "Candles", "Lamps"];
      answers = ids.slice(0, Math.max(3, ids.length - 1)).map((u, i) => sub(u, { text: cyc(fakes, i) }, 4 + i));
      let seed = 7;
      const built = buildBluffOptions(answers, String(secret.answer ?? ""), () => ((seed = (seed * 9301 + 49297) % 233280) / 233280));
      state.options = built.options;
      Object.assign(secret, { options: built.secretOptions, truth_id: built.truthId });
      votes = ids.slice(1).map((u, i) => sub(u, { option_id: i % 2 ? built.truthId : built.options.filter((o) => o.id !== built.truthId)[i % (built.options.length - 1)].id }, 30 + i, { phase: "vote" }));
      break;
    }
    case "draw": state.drawer_id = ids[2]; answers = [sub(ids[1], { text: "x" }, 6, { is_correct: true }), sub(ids[4], { text: "x" }, 9, { is_correct: true }), sub(ids[0], { text: "x" }, 13, { is_correct: true })]; break;
    case "emoji": answers = [sub(ids[3], { text: "x" }, 4, { is_correct: true }), sub(ids[1], { text: "x" }, 7, { is_correct: true }), sub(ids[5], { text: "x" }, 11, { is_correct: true })]; break;
    case "race": answers = ids.map((u, i) => sub(u, { taps: cyc([80, 80, 64, 80, 51, 72, 39], i) }, 8 + cyc([3, 1, 0, 2, 0, 0, 0], i) + i * 0.1)); break;
    case "estimate": answers = ids.map((u, i) => sub(u, { value: Math.round(Number(secret.answer ?? 100) * cyc([0.7, 1.05, 1.6, 0.95, 2.2, 1.3, 0.4, 0.85, 1.15, 3], i)) }, 4 + i)); break;
    case "photo": {
      const colors = ["#ff3ea5", "#00d7ff", "#fff200", "#7b2cff", "#0f4d3a", "#e8b04a"];
      answers = ids.map((u, i) => sub(u, { path: photo(cyc(colors, i), cyc(SKINS[skin].avatars, i)) }, 10 + i));
      state.photos = answers.map((s) => ({ user_id: s.user_id, url: String(s.payload.path) }));
      votes = ids.map((u, i) => sub(u, { user_id: ids[(i + cyc([1, 2, 1, 3, 1, 2, 1], i)) % ids.length] }, 40 + i, { phase: "vote" }));
      break;
    }
  }
  if (phase === "reveal") {
    state.reveal = score({ game, secret, config: round.config, answers, votes, answerStartedAt: at(0), players: ids, drawerId: state.drawer_id }).reveal;
  }

  const lobbyish = phase === "lobby";
  const title = SKINS[skin].festive ? (lang === "lt" ? "Kalėdų vakarėlis" : "Christmas party") : lang === "lt" ? "Draugų vakaras" : "Friends' night";
  const event: SessionRow = {
    id: "preview", code: "NORIU", owner_id: "u0", title, year: 2026,
    theme: { skin, title, subtitle: lang === "lt" ? "Prisijunk telefonu ir žaidžiam" : "Join on your phone and let's play" },
    settings: { avatar_mode: "either" },
    status: phase === "podium" ? "finished" : lobbyish ? "lobby" : "live",
    round_idx: lobbyish ? -1 : round.idx, item_idx: phase === "answer" || phase === "vote" || phase === "reveal" ? 0 : -1, phase,
    phase_started_at: at(0),
    phase_deadline: phase === "answer" || phase === "vote" ? new Date(now + (DEFAULT_SECONDS[game] * 600)).toISOString() : null,
    paused_remaining_ms: null, state, version: 1, created_at: at(0), updated_at: at(0), finished_at: null,
  };

  const totals = [4120, 3680, 3680, 2950, 2210, 1840, 1500, 1210, 880, 640, 300, 120];
  const leaderboard: LeaderRow[] = players.map((p, i) => ({ user_id: p.user_id, display_name: p.display_name, avatar_kind: p.avatar_kind, avatar: p.avatar, points: totals[i], rank: i === 2 ? 2 : i + 1 }));
  const roundBoard = roundRanking(leaderboard, players.map((p, i) => ({ user_id: p.user_id, points: [1200, 900, 1500, 600, 300, 1100, 0, 450, 750, 200, 50, 950][i] ?? 0 })));
  const current = phase === "vote" ? votes : answers;

  return {
    event, players, rounds, round: lobbyish ? null : round,
    item: event.item_idx >= 0 ? item : null,
    itemsInRound: roundsData[round.idx].items.length,
    leaderboard,
    roundBoard,
    answered: new Set(phase === "answer" || phase === "vote" ? current.slice(0, Math.max(1, current.length - 2)).map((s) => s.user_id) : []),
    solved: game === "emoji" || game === "draw" ? answers.filter((a) => a.is_correct).map((a) => a.user_id) : [],
    // the previewed phone (u1) has two wrong tries in an emoji round, to show its guess list
    mine: game === "emoji" ? [sub("u1", { text: lang === "lt" ? "Avataras" : "Avatar" }, 5, { is_correct: false }), sub("u1", { text: lang === "lt" ? "Ledynmetis" : "Ice Age" }, 8, { is_correct: false })] : [],
    online: new Set(ids.slice(0, 6)),
    connection: "live",
    send: () => {},
    on: () => () => {},
    refetch: async () => {},
  };
}
