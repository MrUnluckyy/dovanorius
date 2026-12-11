import { supabaseAdmin } from "@/utils/supabase/admin";

/**
 * "Atverk dovanas" is admin-only while it is being tried on prod (Claude
 * only runs on Vercel production, so previews can't test it). Flip to false
 * to launch: the entry cards (via GET /api/gift-reveal), the pages and the
 * API all read this.
 */
export const REVEAL_ADMIN_ONLY = true;

export async function canUseReveal(userId: string): Promise<boolean> {
  if (!REVEAL_ADMIN_ONLY) return true;
  // Service role: is_admin is read the same way as lib/carousel/deck.ts.
  const { data } = await supabaseAdmin.from("profiles").select("is_admin").eq("id", userId).maybeSingle();
  return !!data?.is_admin;
}
