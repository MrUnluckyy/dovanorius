"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { GiftReveal } from "./GiftReveal";
import type { RevealAnswers, RevealIdea } from "./types";

const ERRORS: Record<string, string> = {
  rate_limited: "Šiandien jau daug atvertei. Pabandyk po valandos.",
  no_matches: "Neradome tinkamų idėjų šiam biudžetui. Pabandyk kitą.",
  no_wishes: "Nematome šio žmogaus norų, iš kurių galėtume spręsti.",
  not_found: "Šio žmogaus norų sąrašai tau nematomi.",
  sign_in: "Prisijunk iš naujo ir pabandyk dar kartą.",
};
const FALLBACK = "Nepavyko sudėlioti idėjų. Pabandyk dar kartą.";

/** The game wired to /api/gift-reveal. */
export function RevealClient({
  subject,
  recipient,
  wishTitles,
}: {
  /** user:<uuid> | for:<recipient key> */
  subject: string;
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
          body: JSON.stringify({ subject, answers }),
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
    [subject]
  );

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-(--nr-cream)">
      <GiftReveal
        recipient={recipient}
        wishTitles={wishTitles}
        ideas={ideas}
        error={error}
        onAnswers={ask}
        onClose={() => router.push("/idejos/atverk")}
      />
    </div>
  );
}
