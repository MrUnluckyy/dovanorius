import type { Metadata } from "next";
import { PreviewClient } from "./PreviewClient";

export const metadata: Metadata = { title: "NoriuTo - Atverk dovanas (peržiūra)", robots: { index: false } };

/**
 * Prototype of the AI gift reveal, on fake data, no AI call.
 *   ?delay=8000   how long the fake model "thinks" (ms, default 7000)
 *   ?phase=reveal jump to intro | questions | thinking | deal | reveal | done
 *   ?name=Tomas   who the gifts are for
 */
export default async function GiftRevealPreviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const q = await searchParams;
  const delay = Math.min(Math.max(Number(q.delay) || 7000, 0), 60000);
  return <PreviewClient delay={delay} phase={q.phase} name={q.name || "Tomas"} />;
}
