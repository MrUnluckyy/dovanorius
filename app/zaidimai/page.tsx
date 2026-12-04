import { getTranslations } from "next-intl/server";
import { createClient } from "@/utils/supabase/server";
import { isAccountUser } from "@/utils/auth/account";
import { NavigationV2 } from "@/components/navigation/NavigationV2";
import type { SessionRow } from "@/lib/party/types";
import { PartyHub } from "./_components/PartyHub";

/** Game nights hub: enter a code to play; account users also create and manage their own. */
export default async function PartyHubPage({ searchParams }: { searchParams: Promise<{ title?: string }> }) {
  const { title } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const account = isAccountUser(user);
  const { data: mine } = account
    ? await supabase.from("party_sessions").select("*").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(30)
    : { data: [] };
  const t = await getTranslations("Party");
  return (
    <main className="min-h-screen bg-(--nr-cream)">
      <NavigationV2 user={user} />
      <PartyHub account={account} mine={(mine ?? []) as SessionRow[]} defaultTitle={title?.slice(0, 60) ?? t("appName")} />
    </main>
  );
}
