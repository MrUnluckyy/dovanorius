"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

/**
 * "Play a game" from the event lobby. Game nights live on their own
 * (/zaidimai); this only opens the hub with the event's name as a title.
 */
export default function PartyLobbyCard({ title }: { title: string }) {
  const t = useTranslations("Party");
  return (
    <Link href={`/zaidimai?title=${encodeURIComponent(title)}`} className="nr-card flex items-center gap-4 px-5 py-4">
      <span className="text-3xl">🎮</span>
      <span className="flex-1">
        <span className="block text-[16px] font-semibold">{t("playGame")}</span>
        <span className="block text-[14px] text-(--nr-muted)">{t("lobbyCardBody")}</span>
      </span>
      <span className="text-(--nr-muted)">→</span>
    </Link>
  );
}
