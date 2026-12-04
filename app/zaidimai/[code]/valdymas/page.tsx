import { getTranslations } from "next-intl/server";
import { loginRedirect } from "@/utils/auth/account";
import { loadPartyByCode } from "@/lib/party/server";
import { HostOnly } from "../../_components/NoAccess";
import { RemoteClient } from "../../_components/RemoteClient";

/** Host remote on the owner's phone: next / pause / kick / bonus / jump. */
export default async function PartyRemotePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const ctx = await loadPartyByCode(code);
  const t = await getTranslations("Party");
  if (!ctx.isHost || !ctx.session) {
    return <HostOnly text={t("hostOnly")} back={t("backToGames")} loginHref={ctx.user && !ctx.user.is_anonymous ? undefined : loginRedirect(`/zaidimai/${code}/valdymas`)} />;
  }
  return <RemoteClient sessionId={ctx.session.id} tvHref={`/zaidimai/${ctx.session.code}/tv`} />;
}
