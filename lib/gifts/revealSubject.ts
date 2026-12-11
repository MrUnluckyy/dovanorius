import type { SupabaseClient } from "@supabase/supabase-js";
import { isRecipientKey, type RecipientKey } from "@/lib/discover/recipients";
import type { RevealWish } from "./reveal";

/**
 * Who a reveal game is about, read with the VIEWER's own Supabase client so
 * RLS decides everything: the person's lists the viewer can open, and the
 * Secret Santa notes only when the viewer is that person's giver.
 */

export type RevealSubject = {
  key: string; // user:<uuid> | for:<recipient>
  name: string;
  avatarUrl: string | null;
  wishes: RevealWish[];
  about: string | null;
};

const MAX_BOARDS = 6;

/** Recipient types offered when there is no list ("Kažkam kitam"). */
export const FREE_RECIPIENTS: RecipientKey[] = ["mom", "partner", "friend", "man", "woman", "kid", "teen", "baby", "couple"];

const RECIPIENT_LT: Record<RecipientKey, string> = {
  self: "Sau",
  woman: "Moteriai",
  man: "Vyrui",
  couple: "Porai",
  home: "Namams",
  kid: "Vaikui",
  teen: "Paaugliui",
  baby: "Kūdikiui",
  partner: "Partneriui",
  mom: "Mamai",
  friend: "Draugei",
};

export function recipientLabel(key: RecipientKey): string {
  return RECIPIENT_LT[key];
}

export function recipientSubject(key: string): RevealSubject | null {
  if (!isRecipientKey(key) || !FREE_RECIPIENTS.includes(key)) return null;
  return { key: `for:${key}`, name: RECIPIENT_LT[key], avatarUrl: null, wishes: [], about: RECIPIENT_LT[key] };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function personSubject(
  supabase: SupabaseClient,
  viewerId: string,
  personId: string
): Promise<RevealSubject | null> {
  if (!UUID.test(personId)) return null;

  const [{ data: profile }, { data: boards }, { data: assignments }] = await Promise.all([
    supabase.from("profiles").select("display_name, avatar_url").eq("id", personId).maybeSingle(),
    supabase
      .from("boards")
      .select("id")
      .eq("owner_id", personId)
      .order("created_at", { ascending: false })
      .limit(MAX_BOARDS),
    // giver = me pinned explicitly: event admins can read every assignment.
    supabase.from("ss_assignments").select("event_id").eq("giver", viewerId).eq("receiver", personId),
  ]);

  const lists = await Promise.all(
    (boards ?? []).map(async (b) => {
      const { data } = await supabase.rpc("get_board_items", { p_board_id: b.id });
      return (data ?? []) as { title?: string | null; price?: number | null }[];
    })
  );
  const seen = new Set<string>();
  const wishes: RevealWish[] = [];
  for (const item of lists.flat()) {
    const title = item.title?.trim();
    if (!title || seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());
    wishes.push({ title, price: item.price ?? null });
  }

  // What they told their Secret Santa ("wants"), only for their own giver.
  let about: string | null = null;
  let santaName: string | null = null;
  const eventIds = (assignments ?? []).map((a) => a.event_id);
  if (eventIds.length) {
    const { data: members } = await supabase
      .from("ss_members")
      .select("display_name, wants")
      .in("event_id", eventIds)
      .eq("user_id", personId);
    about = (members ?? []).map((m) => m.wants?.trim()).filter(Boolean).join(" · ") || null;
    santaName = members?.find((m) => m.display_name)?.display_name ?? null;
  }

  const name = (profile?.display_name || santaName || "").split(" ")[0];
  if (!name && !wishes.length && !about) return null;
  return {
    key: `user:${personId}`,
    name: name || "Draugas",
    avatarUrl: profile?.avatar_url ?? null,
    wishes,
    about,
  };
}
