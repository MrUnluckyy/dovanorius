"use client";

import { useState } from "react";
import { GiftReveal } from "../_components/GiftReveal";
import type { RevealIdea } from "../_components/types";
import { MOCK_IDEAS, MOCK_WISHES } from "./mock";

type Phase = "intro" | "questions" | "thinking" | "deal" | "reveal" | "done";

// Nine for "self": the six mocks plus three repeats, top pick still last.
const NINE: RevealIdea[] = [
  ...MOCK_IDEAS.slice(0, 5),
  ...MOCK_IDEAS.slice(0, 3).map((i) => ({ ...i, id: `${i.id}-b` })),
  MOCK_IDEAS[5],
];

/** The game with fake data: the "AI" answers after `delay` ms. */
export function PreviewClient({
  delay,
  phase,
  name,
  mode,
}: {
  delay: number;
  phase?: string;
  name: string;
  mode: "self" | "other";
}) {
  const start = (["intro", "questions", "thinking", "deal", "reveal", "done"] as const).find((p) => p === phase) as
    | Phase
    | undefined;
  const set = mode === "self" ? NINE : MOCK_IDEAS;
  const [ideas, setIdeas] = useState<RevealIdea[] | null>(start && ["deal", "reveal", "done"].includes(start) ? set : null);
  const [run, setRun] = useState(0);

  return (
    // Full-screen layer over the Ideas chrome: the game is a moment, not a page section.
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-(--nr-cream)">
      <GiftReveal
        key={run}
        mode={mode}
        recipient={{ name: mode === "self" ? "Sau" : name }}
        wishTitles={MOCK_WISHES}
        ideas={ideas}
        initialPhase={start}
        onStart={() => {
          setIdeas(null);
          setTimeout(() => setIdeas(set), delay);
        }}
        onClose={() => {
          setIdeas(null);
          setRun((r) => r + 1);
        }}
      />
    </div>
  );
}
