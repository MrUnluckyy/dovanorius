import { getTranslations } from "next-intl/server";
import { loadPartyByCode } from "@/lib/party/server";
import { NotFound } from "../_components/NoAccess";
import { PlayClient } from "../_components/PlayClient";

/** The phone: join with the code (guest or account) and play. The owner also gets their tools here. */
export default async function PartyPlayPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const ctx = await loadPartyByCode(code);
  const t = await getTranslations("Party");
  if (!ctx.peek && !ctx.session) return <NotFound text={t("errors.session_not_found")} back={t("backToGames")} />;
  return (
    <PlayClient code={code.toUpperCase()} userId={ctx.user?.id ?? null} isHost={ctx.isHost}
      peek={ctx.peek} initialSession={ctx.session} me={ctx.me} />
  );
}
