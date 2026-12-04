import { getTranslations } from "next-intl/server";
import { loginRedirect } from "@/utils/auth/account";
import { loadPartyByCode } from "@/lib/party/server";
import { HostOnly } from "../../_components/NoAccess";
import { EditorClient } from "../../_components/EditorClient";

/** Program + theme editor (owner only). */
export default async function PartyEditPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const ctx = await loadPartyByCode(code);
  const t = await getTranslations("Party");
  if (!ctx.isHost || !ctx.session) {
    return <HostOnly text={t("hostOnly")} back={t("backToGames")} loginHref={ctx.user && !ctx.user.is_anonymous ? undefined : loginRedirect(`/zaidimai/${code}/redaguoti`)} />;
  }
  return <EditorClient sessionId={ctx.session.id} code={ctx.session.code} />;
}
