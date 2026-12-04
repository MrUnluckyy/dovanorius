import { getTranslations } from "next-intl/server";
import { loadPartyByCode } from "@/lib/party/server";
import { NotFound } from "../../_components/NoAccess";
import { ResultsClient } from "../../_components/ResultsClient";

/** Standings of a game night, for its owner and players (RLS). */
export default async function PartyResultsPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const ctx = await loadPartyByCode(code);
  const t = await getTranslations("Party");
  if (!ctx.session) return <NotFound text={t("errors.session_not_found")} back={t("backToGames")} />;
  return <ResultsClient session={ctx.session} />;
}
