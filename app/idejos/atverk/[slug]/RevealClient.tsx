"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { GiftReveal } from "../_components/GiftReveal";
import type { RevealAnswers, RevealIdea } from "../_components/types";

const ERRORS: Record<string, string> = {
  rate_limited: "Šiandien jau daug atvertei. Pabandyk po valandos.",
  no_matches: "Neradome tinkamų idėjų šiam biudžetui. Pabandyk kitą.",
  no_wishes: "Šiame sąraše dar nėra norų, iš kurių galėtume spręsti.",
  sign_in: "Prisijunk iš naujo ir pabandyk dar kartą.",
};
const FALLBACK = "Nepavyko sudėlioti idėjų. Pabandyk dar kartą.";

/** The game wired to /api/gift-reveal. */
export function RevealClient({
  slug,
  recipient,
  wishTitles,
}: {
  slug: string;
  recipient: { name: string; avatarUrl: string | null };
  wishTitles: string[];
}) {
  const router = useRouter();
  const [ideas, setIdeas] = useState<RevealIdea[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ask = useCallback(
    async (answers: RevealAnswers) => {
      setIdeas(null);
      setError(null);
      try {
        const res = await fetch("/api/gift-reveal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug, answers }),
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
    [slug]
  );

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-(--nr-cream)">
      <GiftReveal
        recipient={recipient}
        wishTitles={wishTitles}
        ideas={ideas}
        error={error}
        onAnswers={ask}
        onClose={() => router.push(`/b/${slug}`)}
      />
    </div>
  );
}
