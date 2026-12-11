import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { isAccountUser } from "@/utils/auth/account";
import { canUseReveal } from "@/lib/gifts/revealGate";
import { personSubject } from "@/lib/gifts/revealSubject";
import { RevealClient } from "../../_components/RevealClient";
import { SignInGate } from "../../_components/SignInGate";

export const metadata: Metadata = { title: "NoriuTo - Atverk dovanas", robots: { index: false } };

/** Buying for someone: every list of theirs the viewer can open + 3 questions. */
export default async function PersonRevealPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!isAccountUser(user)) return <SignInGate next={`/idejos/atverk/zmogus/${id}`} />;
  if (!(await canUseReveal(user.id))) notFound();
  if (id === user.id) redirect("/idejos/atverk/sau");

  const subject = await personSubject(supabase, user.id, id);
  if (!subject) notFound();

  return (
    <RevealClient
      mode="other"
      userId={id}
      recipient={{ name: subject.name, avatarUrl: subject.avatarUrl }}
      wishTitles={subject.wishes.map((w) => w.title)}
      backHref={`/zmones/${id}`}
    />
  );
}
