import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { isAccountUser } from "@/utils/auth/account";
import { canUseReveal } from "@/lib/gifts/revealGate";
import { personSubject } from "@/lib/gifts/revealSubject";
import { RevealClient } from "../_components/RevealClient";
import { SignInGate } from "../_components/SignInGate";

export const metadata: Metadata = { title: "NoriuTo - Atverk dovanas sau", robots: { index: false } };

/** Ideas for yourself: no questions, nine cards from your own lists. */
export default async function SelfRevealPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!isAccountUser(user)) return <SignInGate next="/idejos/atverk/sau" />;
  if (!(await canUseReveal(user.id))) notFound();

  const me = await personSubject(supabase, user.id, user.id);
  return (
    <RevealClient
      mode="self"
      recipient={{ name: "Sau", avatarUrl: me?.avatarUrl ?? null }}
      wishTitles={me?.wishes.map((w) => w.title) ?? []}
      backHref="/idejos"
    />
  );
}
