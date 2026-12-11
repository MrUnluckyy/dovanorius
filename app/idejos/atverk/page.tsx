import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { isAccountUser } from "@/utils/auth/account";
import { canUseReveal } from "@/lib/gifts/revealGate";
import { RECIPIENT_SLUGS } from "@/lib/discover/routes";
import { FREE_RECIPIENTS, recipientLabel } from "@/lib/gifts/revealSubject";
import { PersonPicker, type PickPerson } from "./_components/PersonPicker";
import { SignInGate } from "./_components/SignInGate";

export const metadata: Metadata = { title: "NoriuTo - Atverk dovanas", robots: { index: false } };

const FOLLOWS_SHOWN = 24;

/**
 * "Kam ieškai dovanos?": the game's front door, reached from /idejos and the
 * dashboard. Everything is read with the viewer's own client (RLS): their own
 * Secret Santa matches (giver = me, pinned: event admins can read them all),
 * the people they follow who have a list they can open, and themselves.
 */
export default async function GiftRevealStartPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!isAccountUser(user)) return <SignInGate next="/idejos/atverk" />;
  if (!(await canUseReveal(user.id))) notFound();

  const since = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
  const [{ data: matches }, { data: follows }, { count: ownBoards }] = await Promise.all([
    supabase
      .from("ss_assignments")
      .select("receiver, event_id, ss_events!inner(name, status, event_date)")
      .eq("giver", user.id)
      .eq("ss_events.status", "drawn")
      .or(`event_date.is.null,event_date.gte.${since}`, { referencedTable: "ss_events" }),
    supabase
      .from("follows")
      .select("followee_id")
      .eq("follower_id", user.id)
      .order("created_at", { ascending: false })
      .limit(80),
    supabase.from("boards").select("id", { count: "exact", head: true }).eq("owner_id", user.id),
  ]);

  const santaIds = [...new Set((matches ?? []).map((m) => m.receiver as string))];
  const followIds = (follows ?? []).map((f) => f.followee_id as string).filter((id) => !santaIds.includes(id));

  // Only offer people whose lists this viewer can actually open.
  const { data: visibleBoards } = followIds.length
    ? await supabase.from("boards").select("owner_id").in("owner_id", followIds)
    : { data: [] as { owner_id: string }[] };
  const withLists = new Set((visibleBoards ?? []).map((b) => b.owner_id));
  const shownFollows = followIds.filter((id) => withLists.has(id)).slice(0, FOLLOWS_SHOWN);

  const ids = [...santaIds, ...shownFollows];
  const { data: profiles } = ids.length
    ? await supabase.from("profiles").select("id, display_name, avatar_url").in("id", ids)
    : { data: [] as { id: string; display_name: string | null; avatar_url: string | null }[] };
  const byId = new Map((profiles ?? []).map((p) => [p.id, p]));

  // Managed participants and private profiles may not resolve: fall back to
  // the name used in the event.
  const memberNames = new Map<string, string>();
  if (santaIds.length) {
    const { data: members } = await supabase
      .from("ss_members")
      .select("user_id, display_name")
      .in("event_id", (matches ?? []).map((m) => m.event_id))
      .in("user_id", santaIds);
    for (const m of members ?? []) if (m.display_name) memberNames.set(m.user_id, m.display_name);
  }

  const person = (id: string, note?: string): PickPerson => {
    const p = byId.get(id);
    return {
      id,
      name: (p?.display_name || memberNames.get(id) || "Draugas").split(" ")[0],
      avatarUrl: p?.avatar_url ?? null,
      note: note ?? null,
    };
  };

  const santa = (matches ?? []).map((m) => {
    const ev = m.ss_events as unknown as { name: string };
    return person(m.receiver as string, ev?.name ?? "Slaptasis Kalėdų Senelis");
  });

  return (
    <PersonPicker
      santa={santa}
      people={shownFollows.map((id) => person(id))}
      self={(ownBoards ?? 0) > 0 ? user.id : null}
      types={FREE_RECIPIENTS.map((k) => ({ slug: RECIPIENT_SLUGS[k], label: recipientLabel(k) }))}
    />
  );
}
