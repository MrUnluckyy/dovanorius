"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { GiftReveal } from "../_components/GiftReveal";
import type { RevealIdea } from "../_components/types";
import { MOCK_IDEAS, MOCK_WISHES } from "./mock";

type Phase = "intro" | "questions" | "thinking" | "deal" | "reveal" | "done";

/** The game with fake data: the "AI" answers after `delay` ms. */
export function PreviewClient({ delay, phase, name }: { delay: number; phase?: string; name: string }) {
  const start = (["intro", "questions", "thinking", "deal", "reveal", "done"] as const).find((p) => p === phase) as
    | Phase
    | undefined;
  const [ideas, setIdeas] = useState<RevealIdea[] | null>(
    start && ["deal", "reveal", "done"].includes(start) ? MOCK_IDEAS : null
  );
  const [run, setRun] = useState(0);

  return (
    // Full-screen layer over the Ideas chrome: the game is a moment, not a page section.
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-(--nr-cream)">
      <GiftReveal
        key={run}
        recipient={{ name }}
        wishTitles={MOCK_WISHES}
        ideas={ideas}
        initialPhase={start}
        onAnswers={() => {
          setIdeas(null);
          setTimeout(() => setIdeas(MOCK_IDEAS), delay);
        }}
        onSave={(ids) => {
          toast.success(`Išsaugota: ${ids.length}`);
          setIdeas(null);
          setRun((r) => r + 1);
        }}
      />
    </div>
  );
}
