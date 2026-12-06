import "server-only";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";
import type { SessionRow, Theme, AvatarMode, Status } from "@/lib/party/types";

/** What anyone with the code may know before joining (party_peek). */
export type PartyPeek = { id: string; code: string; title: string; year: number; theme: Theme; avatar_mode: AvatarMode; status: Status; /** characters other players already hold */ taken?: string[] };

export type PartyContext = {
  user: User | null;
  /** full row when you own it or play in it (RLS), else null */
  session: SessionRow | null;
  peek: PartyPeek | null;
  isHost: boolean;
  me: { name: string; avatarUrl: string | null };
};

/** Resolve a game night by code for the current visitor (signed out, guest or account). */
export async function loadPartyByCode(rawCode: string): Promise<PartyContext> {
  const code = rawCode.toUpperCase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [{ data: session }, { data: peek }, { data: profile }] = await Promise.all([
    user ? supabase.from("party_sessions").select("*").eq("code", code).maybeSingle() : Promise.resolve({ data: null }),
    supabase.rpc("party_peek", { p_code: code }),
    user ? supabase.from("profiles").select("display_name, avatar_url").eq("id", user.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const row = (session as (SessionRow & { owner_id: string }) | null) ?? null;
  return {
    user,
    session: row,
    peek: (peek as PartyPeek | null) ?? null,
    isHost: !!row && !!user && row.owner_id === user.id,
    me: {
      name: ((profile as { display_name?: string } | null)?.display_name ?? "").slice(0, 24),
      avatarUrl: (profile as { avatar_url?: string | null } | null)?.avatar_url ?? null,
    },
  };
}
