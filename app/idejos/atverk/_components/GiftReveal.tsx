"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion, type Transition } from "framer-motion";
import { LuArrowRight, LuHeart, LuSparkles, LuVolume2, LuVolumeX, LuX, LuExternalLink, LuRotateCcw } from "react-icons/lu";
import { buzz, setSoundOn, sfx, soundOn } from "./sfx";
import type { RevealAnswers, RevealIdea } from "./types";

/**
 * "Atverk dovanas": AI gift ideas as a small reveal game.
 *
 *   intro → questions (3 taps, they are the request's input)
 *         → thinking (the person's real wishes fly into the box while the
 *           model works; never longer than the model actually takes)
 *         → deal → reveal (tap to flip; the last card, the top pick, opens
 *           only after the others) → done (keep what you liked)
 *
 * Motion rules (see memory: snowfall perf, party games): transform and
 * opacity only, at most ~10 ambient elements at a time, everything reduced to
 * fades under prefers-reduced-motion. Overlays portal to <body>.
 *
 * The component knows nothing about the network: the parent passes `ideas`
 * once they exist and `onAnswers` starts the request. The preview page fakes
 * both with a timer.
 */

const SPRING: Transition = { type: "spring", stiffness: 260, damping: 24 };
const FLIP: Transition = { type: "spring", stiffness: 170, damping: 19, mass: 0.9 };

const QUESTIONS: { key: keyof RevealAnswers; title: string; options: { value: string; label: string; emoji: string }[] }[] = [
  {
    key: "occasion",
    title: "Kokia proga?",
    options: [
      { value: "christmas", label: "Kalėdos", emoji: "🎄" },
      { value: "birthday", label: "Gimtadienis", emoji: "🎂" },
      { value: "any", label: "Be progos", emoji: "💛" },
    ],
  },
  {
    key: "budget",
    title: "Kiek nori skirti?",
    options: [
      { value: "under20", label: "Iki 20 €", emoji: "🪙" },
      { value: "b20to50", label: "20–50 €", emoji: "💶" },
      { value: "over50", label: "50 €+", emoji: "💎" },
    ],
  },
  {
    key: "style",
    title: "Kokia turėtų būti dovana?",
    options: [
      { value: "practical", label: "Praktiška", emoji: "🧰" },
      { value: "surprise", label: "Netikėta", emoji: "🎁" },
      { value: "cosy", label: "Jauki", emoji: "🕯️" },
    ],
  },
];

type Phase = "intro" | "questions" | "thinking" | "deal" | "reveal" | "done";

export type GiftRevealProps = {
  recipient: { name: string; avatarUrl?: string | null };
  /** Titles from the person's wish list: what the "thinking" scene shows. */
  wishTitles: string[];
  /** null while the model works. The last idea is the top pick. */
  ideas: RevealIdea[] | null;
  onAnswers?: (a: RevealAnswers) => void;
  /** Hearts + "save" only exist when this is given. */
  onSave?: (ids: string[]) => void;
  /** Shown instead of the thinking scene when the request failed. */
  error?: string | null;
  /** Leaves the game (top-left button, and the last screen's main action without onSave). */
  onClose?: () => void;
  /** Preview only: start in a given phase. */
  initialPhase?: Phase;
};

export function GiftReveal({
  recipient,
  wishTitles,
  ideas,
  onAnswers,
  onSave,
  error,
  onClose,
  initialPhase = "intro",
}: GiftRevealProps) {
  const canKeep = !!onSave;
  const reduced = useReducedMotion() ?? false;
  const [phase, setPhase] = useState<Phase>(initialPhase);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<RevealAnswers>({ occasion: null, budget: null, style: null });
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<number | null>(null);
  const [sound, setSound] = useState(true);
  const thinkingSince = useRef<number>(0);

  useEffect(() => setSound(soundOn()), []);

  // Leave "thinking" once the ideas exist, but not before the scene has had
  // ~2.4 s to read: a reveal that snaps open feels like a glitch, not a gift.
  useEffect(() => {
    if (phase !== "thinking" || !ideas) return;
    const wait = Math.max(0, 2400 - (Date.now() - thinkingSince.current));
    const t = setTimeout(() => setPhase("deal"), reduced ? 0 : wait);
    return () => clearTimeout(t);
  }, [phase, ideas, reduced]);

  useEffect(() => {
    if (phase !== "deal" || !ideas) return;
    ideas.forEach((_, i) => setTimeout(() => sfx.deal(i), 180 + i * 110));
    const t = setTimeout(() => setPhase("reveal"), reduced ? 0 : 400 + ideas.length * 110 + 350);
    return () => clearTimeout(t);
  }, [phase, ideas, reduced]);

  const answer = (key: keyof RevealAnswers, value: string) => {
    sfx.tap();
    buzz(8);
    const next = { ...answers, [key]: value };
    setAnswers(next);
    if (step < QUESTIONS.length - 1) {
      setTimeout(() => setStep((s) => s + 1), 220);
    } else {
      setTimeout(() => {
        thinkingSince.current = Date.now();
        setPhase("thinking");
        onAnswers?.(next);
      }, 260);
    }
  };

  const topIndex = ideas ? ideas.length - 1 : -1;
  const othersOpen = ideas ? revealed.size >= ideas.length - 1 : false;

  const flip = useCallback(
    (i: number) => {
      if (!ideas || revealed.has(i)) return;
      if (i === topIndex && !othersOpen) {
        buzz(30);
        return;
      }
      if (i === topIndex) {
        sfx.fanfare();
        buzz(40);
        // The top pick's reason is the payoff: show it without another tap.
        setTimeout(() => setOpen(i), reduced ? 0 : 1100);
      } else {
        sfx.flip();
        buzz(12);
      }
      setRevealed((r) => new Set(r).add(i));
    },
    [ideas, revealed, topIndex, othersOpen, reduced]
  );

  // Opens the rest one after another (not all at once: a cascade reads as a
  // reveal, a simultaneous flip as a page refresh). The top pick stays closed.
  const flipAll = () => {
    if (!ideas) return;
    const hidden = ideas.map((_, i) => i).filter((i) => i !== topIndex && !revealed.has(i));
    hidden.forEach((i, n) =>
      setTimeout(() => {
        sfx.flip();
        setRevealed((r) => new Set(r).add(i));
      }, reduced ? 0 : n * 140)
    );
  };

  useEffect(() => {
    if (phase === "reveal" && ideas && revealed.size === ideas.length) {
      const t = setTimeout(() => setPhase("done"), 1400);
      return () => clearTimeout(t);
    }
  }, [phase, ideas, revealed]);

  const toggleKeep = (id: string) => {
    setKept((k) => {
      const n = new Set(k);
      if (n.has(id)) n.delete(id);
      else {
        n.add(id);
        sfx.save();
        buzz(10);
      }
      return n;
    });
  };

  const restart = () => {
    setPhase("intro");
    setStep(0);
    setAnswers({ occasion: null, budget: null, style: null });
    setRevealed(new Set());
    setKept(new Set());
  };

  return (
    <div className="relative mx-auto flex min-h-[100svh] w-full max-w-[560px] flex-col px-5 pb-8 pt-5">
      {/* top bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Uždaryti"
              className="-ml-2 grid h-11 w-11 place-items-center rounded-full text-(--nr-muted) transition-colors hover:bg-(--nr-tile) hover:text-(--nr-ink)"
            >
              <LuX className="h-5 w-5" />
            </button>
          )}
          <RecipientChip recipient={recipient} />
        </div>
        <button
          type="button"
          onClick={() => {
            setSoundOn(!sound);
            setSound(!sound);
          }}
          className="grid h-11 w-11 place-items-center rounded-full text-(--nr-muted) transition-colors hover:bg-(--nr-tile) hover:text-(--nr-ink)"
          aria-label={sound ? "Išjungti garsą" : "Įjungti garsą"}
        >
          {sound ? <LuVolume2 className="h-5 w-5" /> : <LuVolumeX className="h-5 w-5" />}
        </button>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {phase === "intro" && (
          <Scene key="intro" reduced={reduced}>
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <GiftBox state="idle" reduced={reduced} />
              <p className="nr-overline mt-10 text-(--nr-gold-strong)">Dovanų idėjos su DI</p>
              <h1 className="mt-2 font-(family-name:--font-heading) text-[40px] font-bold leading-[1.05] tracking-tight text-(--nr-ink)">
                Atverk dovanas
              </h1>
              <p className="mt-3 max-w-[30ch] text-[16px] leading-relaxed text-(--nr-muted)">
                Trys greiti klausimai, ir sudėsime šešias idėjas pagal norų sąrašą.
              </p>
              <PrimaryButton
                className="mt-8"
                onClick={() => {
                  sfx.tap();
                  setPhase("questions");
                }}
              >
                Pradėti <LuArrowRight className="h-5 w-5" />
              </PrimaryButton>
            </div>
          </Scene>
        )}

        {phase === "questions" && (
          <Scene key="questions" reduced={reduced}>
            <div className="flex flex-1 flex-col justify-center">
              <Dots total={QUESTIONS.length} current={step} />
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={step}
                  initial={reduced ? { opacity: 0 } : { opacity: 0, x: 40 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, x: -40 }}
                  transition={SPRING}
                >
                  <h2 className="mt-6 font-(family-name:--font-heading) text-[30px] font-bold leading-tight text-(--nr-ink)">
                    {QUESTIONS[step].title}
                  </h2>
                  <div className="mt-6 grid gap-3">
                    {QUESTIONS[step].options.map((o, i) => {
                      const picked = answers[QUESTIONS[step].key] === o.value;
                      return (
                        <motion.button
                          key={o.value}
                          type="button"
                          onClick={() => answer(QUESTIONS[step].key, o.value)}
                          initial={reduced ? false : { opacity: 0, y: 14 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ ...SPRING, delay: reduced ? 0 : 0.05 + i * 0.06 }}
                          whileTap={reduced ? undefined : { scale: 0.97 }}
                          className={`flex min-h-16 items-center gap-4 rounded-2xl border px-5 text-left text-[18px] font-semibold transition-colors ${
                            picked
                              ? "border-(--nr-ink) bg-(--nr-yellow) text-(--nr-ink)"
                              : "border-(--nr-border) bg-white text-(--nr-ink) hover:border-(--nr-ink)/40"
                          }`}
                        >
                          <span className="text-2xl" aria-hidden>
                            {o.emoji}
                          </span>
                          {o.label}
                        </motion.button>
                      );
                    })}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </Scene>
        )}

        {phase === "thinking" && (
          <Scene key="thinking" reduced={reduced}>
            {error ? (
              <div className="flex flex-1 flex-col items-center justify-center text-center">
                <GiftBox state="idle" reduced={reduced} />
                <p className="mt-8 max-w-[30ch] text-[17px] leading-relaxed text-(--nr-ink)">{error}</p>
                <PrimaryButton
                  className="mt-6"
                  onClick={() => {
                    sfx.tap();
                    thinkingSince.current = Date.now();
                    onAnswers?.(answers);
                  }}
                >
                  <LuRotateCcw className="h-5 w-5" /> Bandyti dar kartą
                </PrimaryButton>
                <button
                  type="button"
                  onClick={() => {
                    setStep(0);
                    setPhase("questions");
                  }}
                  className="mt-3 min-h-11 rounded-full px-4 text-[15px] font-semibold text-(--nr-muted) hover:text-(--nr-ink)"
                >
                  Keisti atsakymus
                </button>
              </div>
            ) : (
              <Thinking wishTitles={wishTitles} reduced={reduced} />
            )}
          </Scene>
        )}

        {(phase === "deal" || phase === "reveal" || phase === "done") && ideas && (
          <Scene key="table" reduced={reduced}>
            <div className="pt-6">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={phase === "done" ? "done" : othersOpen ? "top" : "tap"}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                >
                  <h2 className="font-(family-name:--font-heading) text-[26px] font-bold leading-tight text-(--nr-ink)">
                    {phase === "done"
                      ? "Štai tavo šešios idėjos"
                      : othersOpen
                        ? "O dabar – geriausia"
                        : "Liesk kortelę, kad atverstum"}
                  </h2>
                  <p className="mt-1 text-[15px] text-(--nr-muted)">
                    {phase === "done"
                      ? canKeep
                        ? "Pažymėk širdele tas, kurias nori išsaugoti."
                        : "Liesk kortelę, kad pamatytum, kodėl ją parinkome."
                      : othersOpen
                        ? "Paskutinė kortelė – mūsų pirmas pasirinkimas."
                        : `Atversta ${revealed.size} iš ${ideas.length} · tamsioji atsivers paskutinė`}
                  </p>
                </motion.div>
              </AnimatePresence>

              <div className="mt-5 grid grid-cols-3 gap-2.5" style={{ perspective: 1200 }}>
                {ideas.map((idea, i) => (
                  <Card
                    key={idea.id}
                    idea={idea}
                    index={i}
                    top={i === topIndex}
                    locked={i === topIndex && !othersOpen}
                    beckon={i === topIndex && othersOpen && !revealed.has(i)}
                    revealed={revealed.has(i)}
                    kept={kept.has(idea.id)}
                    canKeep={canKeep}
                    dealing={phase === "deal"}
                    reduced={reduced}
                    onFlip={() => flip(i)}
                    onOpen={() => setOpen(i)}
                    onKeep={() => toggleKeep(idea.id)}
                  />
                ))}
              </div>

              <div className="mt-6 flex flex-col items-center gap-3">
                {phase === "reveal" && !othersOpen && revealed.size < ideas.length - 1 && (
                  <button
                    type="button"
                    onClick={flipAll}
                    className="min-h-11 rounded-full px-4 text-[15px] font-semibold text-(--nr-ink) underline decoration-(--nr-yellow-deep) decoration-2 underline-offset-4"
                  >
                    Atversti visas iš karto
                  </button>
                )}
                {phase === "done" && (
                  <motion.div
                    className="flex w-full flex-col items-center gap-3"
                    initial={reduced ? false : { opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={SPRING}
                  >
                    {canKeep ? (
                      <PrimaryButton disabled={!kept.size} onClick={() => onSave?.([...kept])} className="w-full">
                        <LuHeart className="h-5 w-5" />
                        {kept.size ? `Išsaugoti ${kept.size} į norų sąrašą` : "Pažymėk bent vieną"}
                      </PrimaryButton>
                    ) : (
                      onClose && (
                        <PrimaryButton onClick={onClose} className="w-full">
                          Grįžti į norų sąrašą
                        </PrimaryButton>
                      )
                    )}
                    <button
                      type="button"
                      onClick={restart}
                      className="flex min-h-11 items-center gap-2 rounded-full px-4 text-[15px] font-semibold text-(--nr-muted) hover:text-(--nr-ink)"
                    >
                      <LuRotateCcw className="h-4 w-4" /> Bandyti dar kartą
                    </button>
                  </motion.div>
                )}
              </div>
            </div>
          </Scene>
        )}
      </AnimatePresence>

      <DetailSheet
        idea={open != null && ideas ? ideas[open] : null}
        top={open === topIndex}
        kept={open != null && ideas ? kept.has(ideas[open].id) : false}
        canKeep={canKeep}
        onKeep={() => open != null && ideas && toggleKeep(ideas[open].id)}
        onClose={() => setOpen(null)}
        reduced={reduced}
      />
    </div>
  );
}

/* ------------------------------------------------------------------------ */

function Scene({ children, reduced }: { children: React.ReactNode; reduced: boolean }) {
  return (
    <motion.section
      className="flex flex-1 flex-col"
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -12 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.section>
  );
}

function RecipientChip({ recipient }: { recipient: GiftRevealProps["recipient"] }) {
  return (
    <div className="flex items-center gap-2 rounded-full border border-(--nr-border) bg-white py-1 pl-1 pr-3">
      {recipient.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={recipient.avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
      ) : (
        <span className="grid h-8 w-8 place-items-center rounded-full bg-(--nr-yellow) text-[14px] font-bold text-(--nr-ink)">
          {recipient.name.slice(0, 1)}
        </span>
      )}
      <span className="text-[14px] font-semibold text-(--nr-ink)">{recipient.name}</span>
    </div>
  );
}

function PrimaryButton({
  children,
  className = "",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.97 }}
      className={`flex min-h-14 items-center justify-center gap-2 rounded-full bg-(--nr-ink) px-8 text-[17px] font-semibold text-white shadow-[0_10px_30px_-12px_rgba(35,31,24,0.6)] transition-colors hover:bg-(--nr-ink-soft) disabled:bg-(--nr-ink)/30 disabled:shadow-none ${className}`}
      {...(rest as React.ComponentProps<typeof motion.button>)}
    >
      {children}
    </motion.button>
  );
}

function Dots({ total, current }: { total: number; current: number }) {
  return (
    <div className="flex gap-1.5" aria-label={`Klausimas ${current + 1} iš ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <motion.span
          key={i}
          className="h-1.5 rounded-full bg-(--nr-ink)"
          animate={{ width: i === current ? 28 : 8, opacity: i <= current ? 1 : 0.2 }}
          transition={SPRING}
        />
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- the box */

function GiftBox({ state, reduced }: { state: "idle" | "thinking"; reduced: boolean }) {
  const thinking = state === "thinking";
  return (
    <div className="relative h-40 w-40">
      {/* glow */}
      <motion.div
        className="absolute inset-0 rounded-full bg-(--nr-yellow)"
        style={{ filter: "blur(28px)" }}
        animate={reduced ? { opacity: 0.35 } : { opacity: thinking ? [0.35, 0.7, 0.35] : 0.35, scale: thinking ? [0.9, 1.08, 0.9] : 1 }}
        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute inset-0"
        animate={
          reduced
            ? undefined
            : thinking
              ? { rotate: [0, -3, 3, -2, 0], y: [0, -2, 0] }
              : { y: [0, -6, 0] }
        }
        transition={thinking ? { duration: 0.9, repeat: Infinity, repeatDelay: 0.8 } : { duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
      >
        <svg viewBox="0 0 160 160" className="h-full w-full" aria-hidden>
          {/* base */}
          <rect x="30" y="70" width="100" height="72" rx="10" fill="#ffd166" />
          <rect x="30" y="70" width="100" height="72" rx="10" fill="url(#shade)" />
          <rect x="72" y="70" width="16" height="72" fill="#231f18" opacity="0.88" />
          {/* lid */}
          <motion.g
            animate={reduced || !thinking ? undefined : { y: [0, -5, 0] }}
            transition={{ duration: 0.9, repeat: Infinity, repeatDelay: 0.8 }}
          >
            <rect x="24" y="52" width="112" height="24" rx="8" fill="#ffc94d" />
            <rect x="72" y="52" width="16" height="24" fill="#231f18" />
            <path d="M80 52 C 64 30, 44 36, 54 50 C 60 56, 72 54, 80 52 Z" fill="#231f18" />
            <path d="M80 52 C 96 30, 116 36, 106 50 C 100 56, 88 54, 80 52 Z" fill="#231f18" />
            <circle cx="80" cy="52" r="6" fill="#3a342a" />
          </motion.g>
          <defs>
            <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity="0.25" />
              <stop offset="1" stopColor="#e0b23f" stopOpacity="0.35" />
            </linearGradient>
          </defs>
        </svg>
      </motion.div>
    </div>
  );
}

/* ----------------------------------------------------------- thinking */

// No name inside sentences: Lithuanian names decline (Tomas, Tomo, Tomui),
// and guessing the case from a display name goes wrong often enough.
const STATUS = () => [
  "Peržiūrime norų sąrašą…",
  "Ieškome to, ko dar neturi…",
  "Renkame iš 69 000 idėjų…",
  "Dedame į dėžutę…",
];

function Thinking({ wishTitles, reduced }: { wishTitles: string[]; reduced: boolean }) {
  const lines = useMemo(() => STATUS(), []);
  const [line, setLine] = useState(0);
  const [wish, setWish] = useState(0);

  useEffect(() => {
    const a = setInterval(() => setLine((l) => (l + 1) % lines.length), 1700);
    const b = setInterval(() => setWish((w) => w + 1), 650);
    return () => {
      clearInterval(a);
      clearInterval(b);
    };
  }, [lines.length]);

  // At most four chips in flight: each enters from a side, drifts into the box
  // and shrinks away. Transform/opacity only.
  const visible = wishTitles.length ? [0, 1, 2, 3].map((k) => wish - k).filter((n) => n >= 0) : [];

  return (
    <div className="flex flex-1 flex-col items-center justify-center text-center">
      <div className="relative h-[300px] w-full">
        <div className="absolute left-1/2 top-[52%] -translate-x-1/2 -translate-y-1/2">
          <GiftBox state="thinking" reduced={reduced} />
        </div>
        {!reduced &&
          visible.map((n) => {
            const fromLeft = n % 2 === 0;
            const row = (n * 37) % 4;
            return (
              <motion.span
                key={n}
                className="absolute left-1/2 top-[52%] max-w-[60%] truncate rounded-full border border-(--nr-border) bg-white px-3 py-1.5 text-[13px] font-medium text-(--nr-ink) shadow-sm"
                initial={{ x: fromLeft ? -230 : 90, y: -120 + row * 26, opacity: 0, scale: 1 }}
                animate={{ x: -40, y: -10, opacity: [0, 1, 1, 0], scale: [1, 1, 0.8, 0.3] }}
                transition={{ duration: 2.4, ease: [0.3, 0, 0.2, 1], times: [0, 0.15, 0.7, 1] }}
              >
                {wishTitles[n % wishTitles.length]}
              </motion.span>
            );
          })}
      </div>
      <div className="h-8">
        <AnimatePresence mode="wait">
          <motion.p
            key={line}
            className="text-[17px] font-semibold text-(--nr-ink)"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            aria-live="polite"
          >
            {lines[line]}
          </motion.p>
        </AnimatePresence>
      </div>
      <p className="mt-1 text-[14px] text-(--nr-muted)">Paprastai užtrunka iki 20 sekundžių</p>
    </div>
  );
}

/* --------------------------------------------------------------- card */

function Card({
  idea,
  index,
  top,
  locked,
  beckon,
  revealed,
  kept,
  canKeep,
  dealing,
  reduced,
  onFlip,
  onOpen,
  onKeep,
}: {
  idea: RevealIdea;
  index: number;
  top: boolean;
  locked: boolean;
  beckon: boolean;
  revealed: boolean;
  kept: boolean;
  canKeep: boolean;
  dealing: boolean;
  reduced: boolean;
  onFlip: () => void;
  onOpen: () => void;
  onKeep: () => void;
}) {
  // Deal: each card flies in from above the table with a little spin, staggered.
  const tilt = ((index * 53) % 11) - 5;
  const [burst, setBurst] = useState(0);
  const [shake, setShake] = useState(0);
  const wasRevealed = useRef(revealed);
  useEffect(() => {
    if (revealed && !wasRevealed.current) setBurst((b) => b + 1);
    wasRevealed.current = revealed;
  }, [revealed]);

  return (
    <motion.div
      className="relative aspect-[3/4]"
      initial={reduced ? { opacity: 0 } : dealing ? { opacity: 0, y: -260, rotate: tilt * 4, scale: 0.6 } : false}
      animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
      transition={{ ...SPRING, delay: reduced ? 0 : dealing ? 0.18 + index * 0.11 : 0 }}
    >
      <motion.div
        key={`shake-${shake}`}
        className="absolute inset-0"
        style={{ transformStyle: "preserve-3d" }}
        animate={shake && !reduced ? { x: [0, -9, 9, -6, 6, -2, 0] } : undefined}
        transition={{ duration: 0.45 }}
      >
      <motion.button
        type="button"
        onClick={() => {
          if (revealed) return onOpen();
          if (locked) setShake((k) => k + 1);
          onFlip();
        }}
        aria-label={revealed ? `${idea.title}, ${formatPrice(idea.price)}` : locked ? "Atversk kitas korteles" : "Atversti kortelę"}
        className="absolute inset-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-(--nr-ink) focus-visible:ring-offset-2 focus-visible:ring-offset-(--nr-cream)"
        style={{ transformStyle: "preserve-3d" }}
        animate={
          reduced
            ? undefined
            : {
                rotateY: revealed ? 180 : 0,
                scale: beckon ? [1, 1.03, 1] : 1,
              }
        }
        transition={beckon ? { scale: { duration: 1.2, repeat: Infinity }, rotateY: FLIP } : FLIP}
        whileTap={reduced || revealed ? undefined : { scale: 0.96 }}
      >
        {/* back */}
        <div
          className={`absolute inset-0 overflow-hidden rounded-2xl ${top ? "bg-(--nr-ink)" : "bg-(--nr-yellow)"} ${reduced && revealed ? "hidden" : ""}`}
          style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}
        >
          <CardBack top={top} index={index} reduced={reduced} />
        </div>
        {/* front */}
        <div
          className={`absolute inset-0 overflow-hidden rounded-2xl border border-(--nr-border) bg-white ${reduced && !revealed ? "hidden" : ""}`}
          style={{
            backfaceVisibility: "hidden",
            WebkitBackfaceVisibility: "hidden",
            transform: reduced ? undefined : "rotateY(180deg)",
          }}
        >
          <CardFront idea={idea} top={top} revealed={revealed} reduced={reduced} />
        </div>
      </motion.button>
      </motion.div>

      {revealed && canKeep && (
        <motion.button
          type="button"
          onClick={onKeep}
          aria-pressed={kept}
          aria-label={kept ? "Nebesaugoti" : "Išsaugoti"}
          className="absolute right-0 top-0 z-10 p-1.5"
          initial={reduced ? false : { scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ ...SPRING, delay: reduced ? 0 : 0.35 }}
        >
          <motion.span
            className={`grid h-8 w-8 place-items-center rounded-full shadow-sm ${kept ? "bg-(--nr-ink) text-(--nr-yellow)" : "bg-white/95 text-(--nr-ink)"}`}
            animate={kept && !reduced ? { scale: [1, 1.25, 1] } : { scale: 1 }}
            transition={{ duration: 0.3 }}
          >
            <LuHeart className={`h-4 w-4 ${kept ? "fill-current" : ""}`} />
          </motion.span>
        </motion.button>
      )}

      {!reduced && burst > 0 && <Burst key={`burst-${burst}`} big={top} />}
    </motion.div>
  );
}

function CardBack({ top, index, reduced }: { top: boolean; index: number; reduced: boolean }) {
  return (
    <div className="relative h-full w-full">
      {/* ribbon cross */}
      <div className={`absolute inset-y-0 left-1/2 -translate-x-1/2 ${top ? "w-[5%] bg-(--nr-yellow)" : "w-[9%] bg-(--nr-ink)/80"}`} />
      <div className={`absolute inset-x-0 top-1/2 -translate-y-1/2 ${top ? "h-[9%] bg-(--nr-yellow)" : "h-[7%] bg-(--nr-ink)/80"}`} />
      {/* soft pattern */}
      <div
        className="absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage: `radial-gradient(${top ? "#ffd166" : "#231f18"} 1.2px, transparent 1.3px)`,
          backgroundSize: "14px 14px",
        }}
      />
      {/* shine sweep, once in a while */}
      {!reduced && (
        <motion.div
          className="absolute inset-y-0 -left-1/2 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent"
          animate={{ x: ["0%", "480%"] }}
          transition={{ duration: 1.1, repeat: Infinity, repeatDelay: 3.5 + index * 0.4, ease: "easeInOut", delay: index * 0.3 }}
        />
      )}
      <div className="absolute inset-0 grid place-items-center">
        <span
          className={`grid place-items-center rounded-full ${top ? "h-14 w-14 bg-(--nr-yellow) text-(--nr-ink) ring-4 ring-(--nr-ink)" : "h-9 w-9 bg-(--nr-yellow) text-(--nr-ink) ring-[3px] ring-(--nr-ink)/80"}`}
        >
          {top ? <LuSparkles className="h-7 w-7" /> : <span className="text-[14px] font-bold">{index + 1}</span>}
        </span>
      </div>
    </div>
  );
}

function CardFront({ idea, top, revealed, reduced }: { idea: RevealIdea; top: boolean; revealed: boolean; reduced: boolean }) {
  return (
    <div className="flex h-full flex-col">
      <div className="relative h-[58%] bg-(--nr-stage)">
        {idea.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={idea.imageUrl}
            alt=""
            className="h-full w-full object-contain p-[10%] mix-blend-multiply"
            loading="eager"
            decoding="async"
          />
        )}
        {top && (
          <motion.span
            className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-(--nr-yellow) px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-(--nr-ink)"
            initial={reduced ? false : { scale: 0.4, opacity: 0 }}
            animate={revealed ? { scale: 1, opacity: 1 } : {}}
            transition={{ ...SPRING, delay: 0.4 }}
          >
            <LuSparkles className="h-2.5 w-2.5" /> Geriausia
          </motion.span>
        )}
        {idea.local && (
          <span className="absolute bottom-1.5 left-1.5 rounded-full bg-white/90 px-1.5 py-0.5 text-[9px] font-semibold text-(--nr-ink)">
            Lietuvos kūrėjas
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-2 text-left">
        {idea.brand && <span className="truncate text-[11px] font-semibold text-(--nr-ink)">{idea.brand}</span>}
        <span className="line-clamp-2 text-[11px] leading-snug text-(--nr-muted)">{idea.title}</span>
                <span className="mt-auto pt-0.5 text-[12.5px] font-bold tabular-nums text-(--nr-ink)">{formatPrice(idea.price)}</span>
      </div>
    </div>
  );
}

/** Ten sparks from the card's centre. Removed by its parent re-keying. */
function Burst({ big }: { big: boolean }) {
  const parts = useMemo(
    () =>
      Array.from({ length: big ? 14 : 10 }, (_, i) => {
        const a = (i / (big ? 14 : 10)) * Math.PI * 2 + (i % 2 ? 0.3 : 0);
        const d = (big ? 120 : 80) + (i % 3) * 18;
        return { x: Math.cos(a) * d, y: Math.sin(a) * d, star: i % 3 === 0, c: i % 2 ? "#ffd166" : "#231f18" };
      }),
    [big]
  );
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 z-20" aria-hidden>
      {parts.map((p, i) => (
        <motion.span
          key={i}
          className="absolute block"
          style={{
            width: p.star ? 10 : 7,
            height: p.star ? 10 : 7,
            marginLeft: -4,
            marginTop: -4,
            background: p.c,
            borderRadius: p.star ? 2 : 999,
            rotate: p.star ? 45 : 0,
          }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }}
          animate={{ x: p.x, y: p.y, opacity: 0, scale: 1 }}
          transition={{ duration: 0.75, ease: [0.2, 0.7, 0.3, 1], delay: 0.12 }}
        />
      ))}
    </div>
  );
}

/* -------------------------------------------------------- detail sheet */

function DetailSheet({
  idea,
  top,
  kept,
  canKeep,
  onKeep,
  onClose,
  reduced,
}: {
  idea: RevealIdea | null;
  top: boolean;
  kept: boolean;
  canKeep: boolean;
  onKeep: () => void;
  onClose: () => void;
  reduced: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!idea) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [idea, onClose]);
  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {idea && (
        <motion.div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.button
            type="button"
            aria-label="Uždaryti"
            className="absolute inset-0 bg-(--nr-ink)/45"
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={idea.title}
            className="relative w-full max-w-[520px] rounded-t-3xl bg-white p-5 pb-8 sm:rounded-3xl"
            initial={reduced ? { opacity: 0 } : { y: "100%" }}
            animate={reduced ? { opacity: 1 } : { y: 0 }}
            exit={reduced ? { opacity: 0 } : { y: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            drag={reduced ? false : "y"}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 500) onClose();
            }}
          >
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-(--nr-border) sm:hidden" />
            <button
              type="button"
              onClick={onClose}
              aria-label="Uždaryti"
              className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full text-(--nr-muted) hover:bg-(--nr-tile) hover:text-(--nr-ink)"
            >
              <LuX className="h-5 w-5" />
            </button>
            <div className="flex gap-4">
              <div className="h-32 w-28 shrink-0 overflow-hidden rounded-2xl bg-(--nr-stage)">
                {idea.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={idea.imageUrl} alt="" className="h-full w-full object-contain p-2 mix-blend-multiply" />
                )}
              </div>
              <div className="min-w-0 pr-8">
                {top && (
                  <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-(--nr-yellow) px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-(--nr-ink)">
                    <LuSparkles className="h-3 w-3" /> Geriausias
                  </span>
                )}
                {idea.brand && <div className="text-[14px] font-semibold text-(--nr-ink)">{idea.brand}</div>}
                <div className="text-[15px] leading-snug text-(--nr-muted)">{idea.title}</div>
                <div className="mt-2 text-[20px] font-bold tabular-nums text-(--nr-ink)">{formatPrice(idea.price)}</div>
                <div className="text-[13px] text-(--nr-muted)">{idea.shop}</div>
              </div>
            </div>
            <div className="mt-4 flex gap-2 rounded-2xl bg-(--nr-tile) p-3.5 text-[15px] leading-snug text-(--nr-ink)">
              <LuSparkles className="mt-0.5 h-4 w-4 shrink-0 text-(--nr-gold-strong)" />
              {idea.reason}
            </div>
            <div className={`mt-5 grid gap-2 ${canKeep ? "grid-cols-2" : "grid-cols-1"}`}>
              {canKeep && (
              <button
                type="button"
                onClick={onKeep}
                className={`flex min-h-12 items-center justify-center gap-2 rounded-full text-[15px] font-semibold ${
                  kept ? "bg-(--nr-ink) text-white" : "bg-(--nr-yellow) text-(--nr-ink)"
                }`}
              >
                <LuHeart className={`h-4 w-4 ${kept ? "fill-current" : ""}`} />
                {kept ? "Išsaugota" : "Išsaugoti"}
              </button>
              )}
              <a
                href={idea.href ?? "#"}
                target={idea.href ? "_blank" : undefined}
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (!idea.href) e.preventDefault();
                }}
                className="flex min-h-12 items-center justify-center gap-2 rounded-full border border-(--nr-border) text-[15px] font-semibold text-(--nr-ink)"
              >
                Parduotuvėje <LuExternalLink className="h-4 w-4" />
              </a>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

function formatPrice(p: number | null) {
  return p == null ? "" : `${p.toFixed(2).replace(".", ",")} €`;
}
