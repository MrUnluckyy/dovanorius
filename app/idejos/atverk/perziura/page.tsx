import type { Metadata } from "next";
import { PreviewClient } from "./PreviewClient";
import { PersonPicker } from "../_components/PersonPicker";

export const metadata: Metadata = { title: "NoriuTo - Atverk dovanas (peržiūra)", robots: { index: false } };

/**
 * Prototype of the AI gift reveal, on fake data, no AI call.
 *   ?delay=8000   how long the fake model "thinks" (ms, default 7000)
 *   ?phase=reveal jump to intro | questions | thinking | deal | reveal | done
 *   ?name=Tomas   who the gifts are for
 *   ?view=picker  the "Kam ieškai dovanos?" screen, with fake people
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
        santa={[p("00000000-0000-4000-8000-000000000001", "Tomas", "Kalėdos biure 2026")]}
        people={["Rugilė", "Erikas", "Asta", "Mantas", "Ieva", "Jonas"].map((n, i) => p(`00000000-0000-4000-8000-00000000001${i}`, n))}
        self="00000000-0000-4000-8000-000000000099"
        types={[["mamai", "Mamai"], ["partneriui", "Partneriui"], ["draugei", "Draugei"], ["vyrui", "Vyrui"], ["moteriai", "Moteriai"], ["vaikui", "Vaikui"], ["paaugliui", "Paaugliui"], ["kudikiui", "Kūdikiui"], ["porai", "Porai"]].map(([slug, label]) => ({ slug, label }))}
      />
    );
  }
  const delay = Math.min(Math.max(Number(q.delay) || 7000, 0), 60000);
  return <PreviewClient delay={delay} phase={q.phase} name={q.name || "Tomas"} />;
}
