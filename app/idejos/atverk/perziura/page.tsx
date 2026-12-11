import type { Metadata } from "next";
import { PreviewClient } from "./PreviewClient";
import { PersonPicker } from "../_components/PersonPicker";

export const metadata: Metadata = { title: "NoriuTo - Atverk dovanas (peržiūra)", robots: { index: false } };

/**
 * Prototype of the AI gift reveal, on fake data, no AI call.
 *   ?delay=8000   how long the fake model "thinks" (ms, default 7000)
 *   ?phase=reveal jump to intro | questions | thinking | deal | reveal | done
 *   ?name=Tomas   who the gifts are for
 *   ?mode=self    ideas for yourself: no questions, nine cards
 *   ?view=picker  the "Kam ieškai dovanos?" screen, with fake people (&empty=1)
 */
export default async function GiftRevealPreviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const q = await searchParams;
  if (q.view === "picker") {
    const p = (id: string, name: string, note: string | null = null) => ({ id, name, avatarUrl: null, note });
    return (
      <PersonPicker
        santa={q.empty ? [] : [p("00000000-0000-4000-8000-000000000001", "Tomas", "Kalėdos biure 2026")]}
        people={
          q.empty
            ? []
            : ["Rugilė", "Erikas", "Asta", "Mantas", "Ieva", "Jonas", "Gabija", "Lukas"].map((n, i) =>
                p(`00000000-0000-4000-8000-00000000001${i}`, n)
              )
        }
      />
    );
  }
  const delay = Math.min(Math.max(Number(q.delay) || 7000, 0), 60000);
  return <PreviewClient delay={delay} phase={q.phase} name={q.name || "Tomas"} mode={q.mode === "self" ? "self" : "other"} />;
}
