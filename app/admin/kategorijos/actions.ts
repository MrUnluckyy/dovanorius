"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/utils/supabase/admin";
import { requireAdmin } from "@/app/admin/_lib/requireAdmin";

const VERDICTS = ["gift", "maybe", "not_gift"] as const;

/**
 * Overrule a category verdict. decided_by = 'admin' keeps the weekly
 * classifier away from it. The category's products are re-derived at once;
 * Discover shows the change after its next rebuild (nightly).
 */
export async function setCategoryVerdict(formData: FormData) {
  await requireAdmin();
  const category = String(formData.get("category") ?? "");
  const verdict = String(formData.get("verdict") ?? "");
  if (!category || !(VERDICTS as readonly string[]).includes(verdict)) return;

  const { error } = await supabaseAdmin
    .from("gift_category_verdicts")
    .update({ verdict, decided_by: "admin", decided_at: new Date().toISOString() })
    .eq("category_name", category);
  if (error) throw new Error(error.message);

  for (let i = 0; i < 50; i++) {
    const { data, error: apErr } = await supabaseAdmin.rpc("apply_category_verdicts", {
      p_categories: [category],
      p_batch: 5000,
    });
    if (apErr) throw new Error(apErr.message);
    if (!data) break;
  }
  revalidatePath("/admin/kategorijos");
}
