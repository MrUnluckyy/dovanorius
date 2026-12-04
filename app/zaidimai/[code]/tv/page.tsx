import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { loginRedirect } from "@/utils/auth/account";
import { loadPartyByCode } from "@/lib/party/server";
import { HostOnly } from "../../_components/NoAccess";
import { TvClient } from "../../_components/TvClient";

async function origin() {
  if (process.env.NEXT_PUBLIC_PARTY_JOIN_ORIGIN) return process.env.NEXT_PUBLIC_PARTY_JOIN_ORIGIN;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : process.env.NEXT_PUBLIC_WEB_URL ?? "";
}

/** The big screen (owner only). Its QR opens the phone page for this code. */
export default async function PartyTvPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const ctx = await loadPartyByCode(code);
  const t = await getTranslations("Party");
  if (!ctx.isHost || !ctx.session) {
    return <HostOnly text={t("hostOnly")} back={t("backToGames")} loginHref={ctx.user && !ctx.user.is_anonymous ? undefined : loginRedirect(`/zaidimai/${code}/tv`)} />;
  }
  return <TvClient sessionId={ctx.session.id} joinUrl={`${await origin()}/zaidimai/${ctx.session.code}`} />;
}
