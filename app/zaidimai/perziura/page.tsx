import type { Metadata } from "next";
import { PreviewClient } from "./PreviewClient";

export const metadata: Metadata = { title: "NoriuTo - Žaidimų vakaro peržiūra", robots: { index: false } };

/** Any skin × game × phase on TV or phone, from fake data. ?paused=1 pauses it (with host=1: as the host sees it). ?bare=1 hides the toolbar (screenshots), ?players=N (2–12) fakes a bigger or smaller crowd. */
export default async function PreviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  return <PreviewClient skin={q.skin} game={q.game} phase={q.phase} view={q.view} bare={q.bare === "1"} long={q.long === "1"} host={q.host === "1"} paused={q.paused === "1"} players={q.players ? Number(q.players) : undefined} />;
}
