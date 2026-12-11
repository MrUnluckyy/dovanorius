import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { isAccountUser } from "@/utils/auth/account";
import { canUseReveal } from "@/lib/gifts/revealGate";
import { personSubject } from "@/lib/gifts/revealSubject";
import { RevealClient } from "../../_components/RevealClient";
import { SignInGate } from "../../_components/SignInGate";

export const metadata: Metadata = { title: "NoriuTo - Atverk dovanas", robots: { index: false } };

/** The game for one person: every list of theirs the viewer can open. */
export default async function PersonRevealPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!isAccountUser(user)) return <SignInGate next={`/idejos/atverk/zmogus/${id}`} />;
  if (!(await canUseReveal(user.id))) notFound();

  const subject = await personSubject(supabase, user.id, id);
  if (!subject) notFound();

  return (
    <RevealClient
      subject={subject.key}
      recipient={{ name: id === user.id ? "Sau" : subject.name, avatarUrl: subject.avatarUrl }}
      wishTitles={subject.wishes.map((w) => w.title)}
    />
  );
}
