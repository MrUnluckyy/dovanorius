import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { isAccountUser } from "@/utils/auth/account";
import { canUseReveal } from "@/lib/gifts/revealGate";
import { recipientFromSlug } from "@/lib/discover/routes";
import { recipientSubject } from "@/lib/gifts/revealSubject";
import { RevealClient } from "../../_components/RevealClient";
import { SignInGate } from "../../_components/SignInGate";

export const metadata: Metadata = { title: "NoriuTo - Atverk dovanas", robots: { index: false } };

// What the "thinking" scene shuffles when there is no wish list to show.
const HINTS = ["Pomėgiai", "Kasdieniai ritualai", "Jaukūs vakarai", "Mažos prabangos", "Netikėtumai", "Praktiški dalykai"];

/** The game for a kind of person ("Mamai"), when there is no list to read. */
export default async function RecipientRevealPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!isAccountUser(user)) return <SignInGate next={`/idejos/atverk/kam/${key}`} />;
  if (!(await canUseReveal(user.id))) notFound();

  // URL uses the Discover slug ("mamai"); the subject uses the key ("mom").
  const recipient = recipientFromSlug(key);
  const subject = recipient ? recipientSubject(recipient) : null;
  if (!subject) notFound();

  return <RevealClient subject={subject.key} recipient={{ name: subject.name, avatarUrl: null }} wishTitles={HINTS} />;
}
