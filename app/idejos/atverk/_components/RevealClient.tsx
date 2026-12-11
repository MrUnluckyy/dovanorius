"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { GiftReveal } from "./GiftReveal";
import type { RevealAnswers, RevealIdea } from "./types";

const ERRORS: Record<string, string> = {
  rate_limited: "Per valandą galima atverti 6 kartus. Pabandyk vėliau.",
  no_matches: "Neradome tinkamų idėjų. Pabandyk kitą biudžetą.",
  no_wishes: "Šio žmogaus norų sąrašai tušti arba tau nematomi.",
  no_own_wishes: "Tavo norų sąrašai dar tušti. Įsidėk kelis norus, ir pagal juos parinksime idėjų.",
  not_found: "Šio žmogaus norų sąrašai tau nematomi.",
  sign_in: "Prisijunk iš naujo ir pabandyk dar kartą.",
};
const FALLBACK = "Nepavyko sudėlioti idėjų. Pabandyk dar kartą.";

/** The game wired to /api/gift-reveal. */
export function RevealClient({
  mode,
  userId,
  recipient,
  wishTitles,
  backHref,
}: {
  mode: "self" | "other";
  /** The person, for mode "other". */
  userId?: string;
  recipient: { name: string; avatarUrl: string | null };
  wishTitles: string[];
  backHref: string;
}) {
  const router = useRouter();
  const [ideas, setIdeas] = useState<RevealIdea[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = useCallback(
    async (answers: RevealAnswers | null) => {
      setIdeas(null);
      setError(null);
      try {
        const res = await fetch("/api/gift-reveal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(mode === "self" ? { for: "self" } : { for: "other", userId, answers }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok || !Array.isArray(body.ideas)) {
          setError(ERRORS[body.error as string] ?? FALLBACK);
          return;
        }
        setIdeas(body.ideas);
      } catch {
        setError(FALLBACK);
      }
    },
    [mode, userId]
  );

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-(--nr-cream)">
      <GiftReveal
        mode={mode}
        recipient={recipient}
        wishTitles={wishTitles}
        ideas={ideas}
        error={error}
        onStart={start}
        onClose={() => router.push(backHref)}
      />
    </div>
  );
}
