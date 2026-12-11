"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion, type Transition } from "framer-motion";
import { LuArrowRight, LuSparkles, LuX, LuExternalLink, LuRotateCcw } from "react-icons/lu";
import { AvatarImg } from "@/components/AvatarImg";
import { buzz } from "./haptics";
import type { RevealAnswers, RevealIdea } from "./types";

/**
 * "Atverk dovanas": AI gift ideas as a small reveal game.
 *
 *   other: intro → questions (3 taps, the request's input) → thinking → deal
 *   self:  thinking → deal (no questions: ideas for yourself, from your lists)
 *
 *   thinking: the person's real wishes fly into the box while the model works
 *   deal → reveal: tap to flip; the last card, the top pick, opens only after
 *   the others → done.
 *
 * Layout: one column on phones; from lg a two-pane stage, the words on the
 * left and the scene on the right, where the cards are dealt onto a dark
 * table sized so every row fits the screen.
 *
 * Motion rules (memory: snowfall perf, party games): transform and opacity
 * only, few ambient elements, everything reduced to fades under
 * prefers-reduced-motion. Overlays portal to <body>. No sound.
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
  /** self: ideas for yourself, no questions. other: buying for someone. */
  mode: "self" | "other";
  recipient: { name: string; avatarUrl?: string | null };
  /** Titles from the person's wish lists: what the thinking scene shows. */
  wishTitles: string[];
  /** null while the model works. The last idea is the top pick. */
  ideas: RevealIdea[] | null;
  /** Starts the request: answers for "other", null for "self". */
  onStart?: (a: RevealAnswers | null) => void;
  /** Shown instead of the thinking scene when the request failed. */
  error?: string | null;
  onClose?: () => void;
  /** Preview only: start in a given phase. */
  initialPhase?: Phase;
};

const EMPTY: RevealAnswers = { occasion: null, budget: null, style: null };

export function GiftReveal({ mode, recipient, wishTitles, ideas, onStart, error, onClose, initialPhase }: GiftRevealProps) {
  const reduced = useReducedMotion() ?? false;
  const self = mode === "self";
  const [phase, setPhase] = useState<Phase>(initialPhase ?? (self ? "thinking" : "intro"));
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<RevealAnswers>(EMPTY);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [open, setOpen] = useState<number | null>(null);
  const thinkingSince = useRef<number>(Date.now());

  // For yourself the game starts the moment it opens: no questions.
  const started = useRef(false);
  useEffect(() => {
    if (self && !initialPhase && !started.current) {
      started.current = true;
      onStart?.(null);
    }
  }, [self, initialPhase, onStart]);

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
    const t = setTimeout(() => setPhase("reveal"), reduced ? 0 : 400 + ideas.length * 110 + 350);
    return () => clearTimeout(t);
  }, [phase, ideas, reduced]);

  const answer = (key: keyof RevealAnswers, value: string) => {
    buzz(8);
    const next = { ...answers, [key]: value };
    setAnswers(next);
    if (step < QUESTIONS.length - 1) {
      setTimeout(() => setStep((s) => s + 1), 220);
    } else {
      setTimeout(() => {
        thinkingSince.current = Date.now();
        setPhase("thinking");
        onStart?.(next);
      }, 260);
    }
  };

  const retry = () => {
    thinkingSince.current = Date.now();
    onStart?.(self ? null : answers);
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
        buzz(40);
        // The top pick's reason is the payoff: show it without another tap.
        setTimeout(() => setOpen(i), reduced ? 0 : 1100);
      } else {
        buzz(12);
      }
      setRevealed((r) => new Set(r).add(i));
    },
    [ideas, revealed, topIndex, othersOpen, reduced]
  );

  // Opens the rest one after another (a cascade reads as a reveal, a
  // simultaneous flip as a page refresh). The top pick stays closed.
  const flipAll = () => {
    if (!ideas) return;
    const hidden = ideas.map((_, i) => i).filter((i) => i !== topIndex && !revealed.has(i));
    hidden.forEach((i, n) => setTimeout(() => setRevealed((r) => new Set(r).add(i)), reduced ? 0 : n * 140));
  };

  useEffect(() => {
    if (phase === "reveal" && ideas && revealed.size === ideas.length) {
      const t = setTimeout(() => setPhase("done"), 1400);
      return () => clearTimeout(t);
    }
  }, [phase, ideas, revealed]);

  const restart = () => {
    setPhase("questions");
    setStep(0);
    setAnswers(EMPTY);
    setRevealed(new Set());
  };

  const tableTitle =
    phase === "done"
      ? self
        ? "Idėjos tau"
        : "Idėjos dovanai"
      : othersOpen
        ? "O dabar – geriausia"
        : "Atverk korteles";
  const tableLead =
    phase === "done"
      ? "Paspausk kortelę, kad pamatytum, kodėl ją parinkome."
      : othersOpen
        ? "Tamsioji kortelė – mūsų pirmas pasirinkimas."
        : ideas
          ? `Atversta ${revealed.size} iš ${ideas.length}. Tamsioji atsivers paskutinė.`
          : "";

  return (
    <div className="relative mx-auto flex min-h-[100svh] w-full max-w-[1240px] flex-col px-5 pb-8 pt-4 lg:px-10 lg:pb-10 lg:pt-6">
      {/* top bar */}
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

      <AnimatePresence mode="wait" initial={false}>
        {phase === "intro" && (
          <Scene key="intro" reduced={reduced}>
            <Split
              mainFirst
              aside={
                <div className="text-center lg:text-left">
                  <h1 className="font-(family-name:--font-heading) text-[40px] font-bold leading-[1.02] tracking-tight text-(--nr-ink) lg:text-[56px]">
                    Atverk dovanas
                  </h1>
                  <p className="mx-auto mt-3 max-w-[32ch] text-[16px] leading-relaxed text-(--nr-muted) lg:mx-0 lg:text-[18px]">
                    Trys greiti klausimai, ir pagal norų sąrašą sudėsime šešias dovanų idėjas.
                  </p>
                  <PrimaryButton
                    className="mx-auto mt-8 lg:mx-0"
                    onClick={() => {
                      buzz(8);
                      setPhase("questions");
                    }}
                  >
                    Pradėti <LuArrowRight className="h-5 w-5" />
                  </PrimaryButton>
                </div>
              }
              main={
                <div className="grid place-items-center pt-6 lg:pt-0">
                  <GiftBox state="idle" reduced={reduced} big />
                </div>
              }
            />
          </Scene>
        )}

        {phase === "questions" && (
          <Scene key="questions" reduced={reduced}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step}
                className="flex flex-1 flex-col"
                initial={reduced ? { opacity: 0 } : { opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, x: -40 }}
                transition={SPRING}
              >
                <Split
                  aside={
                    <div>
                      <Dots total={QUESTIONS.length} current={step} />
                      <h2 className="mt-6 font-(family-name:--font-heading) text-[30px] font-bold leading-tight text-(--nr-ink) lg:text-[44px]">
                        {QUESTIONS[step].title}
                      </h2>
                    </div>
                  }
                  main={
                    <div className="grid w-full gap-3 lg:max-w-[460px]">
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
                            className={`flex min-h-16 items-center gap-4 rounded-2xl border px-5 text-left text-[18px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--nr-ink) lg:min-h-[72px] ${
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
                  }
                />
              </motion.div>
            </AnimatePresence>
          </Scene>
        )}

        {phase === "thinking" && (
          <Scene key="thinking" reduced={reduced}>
            {error ? (
              <Split
                mainFirst
                aside={
                  <div className="text-center lg:text-left">
                    <p className="mx-auto max-w-[30ch] text-[18px] leading-relaxed text-(--nr-ink) lg:mx-0 lg:text-[22px]">
                      {error}
                    </p>
                    <div className="mt-6 flex flex-col items-center gap-2 lg:items-start">
                      <PrimaryButton onClick={retry}>
                        <LuRotateCcw className="h-5 w-5" /> Bandyti dar kartą
                      </PrimaryButton>
                      {!self && (
                        <button
                          type="button"
                          onClick={restart}
                          className="min-h-11 rounded-full px-4 text-[15px] font-semibold text-(--nr-muted) hover:text-(--nr-ink)"
                        >
                          Keisti atsakymus
                        </button>
                      )}
                    </div>
                  </div>
                }
                main={
                  <div className="grid place-items-center pt-6 lg:pt-0">
                    <GiftBox state="idle" reduced={reduced} big />
                  </div>
                }
              />
            ) : (
              <Thinking wishTitles={wishTitles} reduced={reduced} self={self} />
            )}
          </Scene>
        )}

        {(phase === "deal" || phase === "reveal" || phase === "done") && ideas && (
          <Scene key="table" reduced={reduced}>
            <Split
              top
              aside={
                <div className="pt-4 lg:pt-0">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={phase === "done" ? "done" : othersOpen ? "top" : "tap"}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2 }}
                    >
                      <h2 className="font-(family-name:--font-heading) text-[26px] font-bold leading-tight text-(--nr-ink) lg:text-[44px]">
                        {tableTitle}
                      </h2>
                      <p className="mt-1 text-[15px] text-(--nr-muted) lg:mt-3 lg:text-[17px]">{tableLead}</p>
                    </motion.div>
                  </AnimatePresence>

                  {wishTitles.length > 0 && (
                    <div className="mt-10 hidden lg:block">
                      <p className="text-[14px] font-semibold text-(--nr-ink)">Parinkta pagal norus</p>
                      <ul className="mt-3 flex flex-wrap gap-1.5">
                        {wishTitles.slice(0, 6).map((w) => (
                          <li
                            key={w}
                            className="max-w-[240px] truncate rounded-full border border-(--nr-border) bg-white px-3 py-1 text-[13px] text-(--nr-ink)"
                          >
                            {w}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="mt-4 hidden flex-col items-start gap-3 lg:mt-10 lg:flex">
                    <TableActions
                      phase={phase}
                      self={self}
                      canFlipAll={phase === "reveal" && !othersOpen && revealed.size < ideas.length - 1}
                      onFlipAll={flipAll}
                      onClose={onClose}
                      onRestart={restart}
                      reduced={reduced}
                    />
                  </div>
                </div>
              }
              main={
                <div className="mt-5 lg:mt-0">
                  <Table count={ideas.length}>
                    {ideas.map((idea, i) => (
                      <Card
                        key={idea.id}
                        idea={idea}
                        index={i}
                        top={i === topIndex}
                        locked={i === topIndex && !othersOpen}
                        beckon={i === topIndex && othersOpen && !revealed.has(i)}
                        revealed={revealed.has(i)}
                        dealing={phase === "deal"}
                        reduced={reduced}
                        onFlip={() => flip(i)}
                        onOpen={() => setOpen(i)}
                      />
                    ))}
                  </Table>
                  <div className="mt-6 flex flex-col items-center gap-3 lg:hidden">
                    <TableActions
                      phase={phase}
                      self={self}
                      canFlipAll={phase === "reveal" && !othersOpen && revealed.size < ideas.length - 1}
                      onFlipAll={flipAll}
                      onClose={onClose}
                      onRestart={restart}
                      reduced={reduced}
                    />
                  </div>
                </div>
              }
            />
          </Scene>
        )}
      </AnimatePresence>

      <DetailSheet
        idea={open != null && ideas ? ideas[open] : null}
        top={open === topIndex}
        onClose={() => setOpen(null)}
        reduced={reduced}
      />
    </div>
  );
}

/* ----------------------------------------------------------------- layout */

/**
 * Phones: one column (`mainFirst` puts the scene above the words).
 * lg: words in a fixed left column, the scene filling the right.
 */
function Split({
  aside,
  main,
  mainFirst = false,
  top = false,
}: {
  aside: React.ReactNode;
  main: React.ReactNode;
  mainFirst?: boolean;
  /** Align to the top instead of centring (the card table). */
  top?: boolean;
}) {
  return (
    <div
      className={`mx-auto flex w-full max-w-[560px] flex-1 flex-col lg:mx-0 lg:grid lg:max-w-none lg:grid-cols-[minmax(300px,400px)_1fr] lg:gap-16 ${
        top ? "lg:items-start lg:pt-8" : "justify-center lg:items-center"
      }`}
    >
      <div className={mainFirst ? "order-2 lg:order-none" : ""}>{aside}</div>
      <div className={`${mainFirst ? "order-1 lg:order-none" : "mt-8 lg:mt-0"} flex min-w-0 flex-col ${top ? "" : "lg:items-center"}`}>
        {main}
      </div>
    </div>
  );
}

/**
 * The card table. Phones: cards straight on the page. lg: a dark ink table
 * whose grid is capped so every row fits the viewport (cards are 3:4).
 */
function Table({ count, children }: { count: number; children: React.ReactNode }) {
  const rows = Math.ceil(count / 3);
  // Height left for rows on lg: viewport minus top bar, padding and table
  // padding (~13rem), minus row gaps. Card width = row height * 3/4.
  const width = `calc(((100svh - 13rem - ${(rows - 1) * 1.25}rem) / ${rows}) * 0.75 * 3 + 2.5rem)`;
  return (
    <div className="lg:flex lg:justify-center lg:rounded-[36px] lg:bg-(--nr-ink) lg:px-10 lg:py-9">
      <div
        className="mx-auto grid w-full grid-cols-3 gap-2.5 lg:max-w-(--table-w) lg:gap-5"
        style={{ perspective: 1200, ["--table-w" as string]: width }}
      >
        {children}
      </div>
    </div>
  );
}

function TableActions({
  phase,
  self,
  canFlipAll,
  onFlipAll,
  onClose,
  onRestart,
  reduced,
}: {
  phase: Phase;
  self: boolean;
  canFlipAll: boolean;
  onFlipAll: () => void;
  onClose?: () => void;
  onRestart: () => void;
  reduced: boolean;
}) {
  if (canFlipAll) {
    return (
      <button
        type="button"
        onClick={onFlipAll}
        className="min-h-11 rounded-full px-1 text-[15px] font-semibold text-(--nr-ink) underline decoration-(--nr-yellow-deep) decoration-2 underline-offset-4"
      >
        Atversti visas iš karto
      </button>
    );
  }
  if (phase !== "done") return null;
  return (
    <motion.div
      className="flex w-full flex-col items-center gap-2 lg:items-start"
      initial={reduced ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING}
    >
      {onClose && (
        <PrimaryButton onClick={onClose} className="w-full lg:w-auto">
          {self ? "Grįžti į idėjas" : "Grįžti"}
        </PrimaryButton>
      )}
      {!self && (
        <button
          type="button"
          onClick={onRestart}
          className="flex min-h-11 items-center gap-2 rounded-full px-1 text-[15px] font-semibold text-(--nr-muted) hover:text-(--nr-ink)"
        >
          <LuRotateCcw className="h-4 w-4" /> Atsakyti kitaip
        </button>
      )}
    </motion.div>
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
      <AvatarImg
        src={recipient.avatarUrl}
        alt=""
        className="h-8 w-8 rounded-full object-cover"
        fallback={
          <span className="grid h-8 w-8 place-items-center rounded-full bg-(--nr-yellow) text-[14px] font-bold text-(--nr-ink)">
            {recipient.name.slice(0, 1)}
          </span>
        }
      />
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

function GiftBox({ state, reduced, big = false }: { state: "idle" | "thinking"; reduced: boolean; big?: boolean }) {
  const thinking = state === "thinking";
  return (
    <div className={`relative ${big ? "h-44 w-44 lg:h-72 lg:w-72" : "h-40 w-40"}`}>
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
const STATUS = (self: boolean) =>
  self
    ? ["Peržiūrime tavo norus…", "Ieškome to, ko dar neturi…", "Renkame iš 65 000 idėjų…", "Dedame į dėžutę…"]
    : ["Peržiūrime norų sąrašą…", "Ieškome to, ko dar neturi…", "Renkame iš 65 000 idėjų…", "Dedame į dėžutę…"];

function Thinking({ wishTitles, reduced, self }: { wishTitles: string[]; reduced: boolean; self: boolean }) {
  const lines = useMemo(() => STATUS(self), [self]);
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

  const scene = (
      <div className="relative h-[300px] w-full lg:h-[520px]">
        <div className="absolute left-1/2 top-[52%] -translate-x-1/2 -translate-y-1/2">
          <GiftBox state="thinking" reduced={reduced} big />
        </div>
        {!reduced &&
          visible.map((n) => {
            const fromLeft = n % 2 === 0;
            const row = (n * 37) % 4;
            return (
              <motion.span
                key={n}
                className="absolute left-1/2 top-[52%] max-w-[60%] truncate rounded-full border border-(--nr-border) bg-white px-3 py-1.5 text-[13px] font-medium text-(--nr-ink) shadow-sm lg:max-w-[340px] lg:px-4 lg:py-2 lg:text-[15px]"
                initial={{ x: fromLeft ? -230 : 90, y: -120 + row * 26, opacity: 0, scale: 1 }}
                animate={{ x: -40, y: -10, opacity: [0, 1, 1, 0], scale: [1, 1, 0.8, 0.3] }}
                transition={{ duration: 2.4, ease: [0.3, 0, 0.2, 1], times: [0, 0.15, 0.7, 1] }}
              >
                {wishTitles[n % wishTitles.length]}
              </motion.span>
            );
          })}
      </div>
  );

  return (
    <Split
      mainFirst
      main={scene}
      aside={
    <div className="text-center lg:text-left">
      <div className="h-8 lg:h-auto">
        <AnimatePresence mode="wait">
          <motion.p
            key={line}
            className="text-[17px] font-semibold text-(--nr-ink) lg:font-(family-name:--font-heading) lg:text-[40px] lg:font-bold lg:leading-tight"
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
      <p className="mt-1 text-[14px] text-(--nr-muted) lg:mt-4 lg:text-[16px]">Paprastai užtrunka iki 20 sekundžių</p>
    </div>
      }
    />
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
  dealing,
  reduced,
  onFlip,
  onOpen,
}: {
  idea: RevealIdea;
  index: number;
  top: boolean;
  locked: boolean;
  beckon: boolean;
  revealed: boolean;
  dealing: boolean;
  reduced: boolean;
  onFlip: () => void;
  onOpen: () => void;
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
        className="absolute inset-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-(--nr-ink) focus-visible:ring-offset-2 focus-visible:ring-offset-(--nr-cream) lg:focus-visible:ring-(--nr-yellow) lg:focus-visible:ring-offset-(--nr-ink)"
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
          className={`absolute inset-0 overflow-hidden rounded-2xl ${top ? "bg-(--nr-ink) lg:bg-[#3a342a] lg:ring-2 lg:ring-inset lg:ring-(--nr-yellow)/70" : "bg-(--nr-yellow)"} ${reduced && revealed ? "hidden" : ""}`}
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
            className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-(--nr-yellow) px-1.5 py-0.5 text-[9px] font-bold text-(--nr-ink) lg:left-2.5 lg:top-2.5 lg:px-2 lg:text-[11px]"
            initial={reduced ? false : { scale: 0.4, opacity: 0 }}
            animate={revealed ? { scale: 1, opacity: 1 } : {}}
            transition={{ ...SPRING, delay: 0.4 }}
          >
            <LuSparkles className="h-2.5 w-2.5" /> Geriausia
          </motion.span>
        )}
        {idea.local && (
          <span className="absolute bottom-1.5 left-1.5 rounded-full bg-white/90 px-1.5 py-0.5 text-[9px] font-semibold text-(--nr-ink) lg:bottom-2.5 lg:left-2.5 lg:px-2 lg:text-[11px]">
            LT parduotuvė
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-2 text-left lg:p-3.5">
        {idea.brand && <span className="truncate text-[11px] font-semibold text-(--nr-ink) lg:text-[13px]">{idea.brand}</span>}
        <span className="line-clamp-2 text-[11px] leading-snug text-(--nr-muted) lg:text-[13px]">{idea.title}</span>
        <span className="mt-auto pt-0.5 text-[12.5px] font-bold tabular-nums text-(--nr-ink) lg:text-[16px]">{formatPrice(idea.price)}</span>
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
  onClose,
  reduced,
}: {
  idea: RevealIdea | null;
  top: boolean;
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
                  <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-(--nr-yellow) px-2 py-0.5 text-[11px] font-bold text-(--nr-ink)">
                    <LuSparkles className="h-3 w-3" /> Geriausia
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
            <div className="mt-5">
              <a
                href={idea.href ?? "#"}
                target={idea.href ? "_blank" : undefined}
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (!idea.href) e.preventDefault();
                }}
                className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-(--nr-ink) text-[15px] font-semibold text-white hover:bg-(--nr-ink-soft)"
              >
                Žiūrėti parduotuvėje <LuExternalLink className="h-4 w-4" />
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
