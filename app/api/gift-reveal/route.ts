import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/utils/supabase/server";
import { isAccountUser } from "@/utils/auth/account";
import { claudeConfigured } from "@/lib/anthropic/client";
import {
  getRevealIdeas,
  RevealEmptyError,
  RevealRateLimitError,
  type RevealWish,
} from "@/lib/gifts/reveal";

export const dynamic = "force-dynamic";
// Two model calls + a dozen searches: give it room on Vercel.
export const maxDuration = 60;

const Body = z.object({
  slug: z.string().min(1).max(80),
  answers: z.object({
    occasion: z.enum(["christmas", "birthday", "any"]),
    budget: z.enum(["under20", "b20to50", "over50"]),
    style: z.enum(["practical", "surprise", "cosy"]),
  }),
});

/**
 * POST /api/gift-reveal  { slug, answers } → { ideas }
 *
 * Accounts only: every cache miss is two paid model calls, and anonymous
 * guests are free to mint. The board and its wishes are read with the
 * VIEWER's client, so RLS and get_board_items decide what the model sees:
 * exactly what this person could see on the board page, nothing more.
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!isAccountUser(user)) {
    return NextResponse.json({ error: "sign_in" }, { status: 401 });
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const { slug, answers } = parsed.data;

  if (!claudeConfigured()) {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }

  const { data: board } = await supabase
    .from("boards")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (!board) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const { data: items, error: itemsErr } = await supabase.rpc("get_board_items", {
    p_board_id: board.id,
  });
  if (itemsErr) {
    console.error("[gift-reveal] items", itemsErr.message);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  const wishes: RevealWish[] = ((items ?? []) as { title?: string | null; price?: number | null }[])
    .filter((i) => i.title?.trim())
    .map((i) => ({ title: i.title!.trim(), price: i.price ?? null }));
  if (wishes.length === 0) {
    return NextResponse.json({ error: "no_wishes" }, { status: 422 });
  }

  try {
    const { ideas, fromCache, cost } = await getRevealIdeas({
      viewerId: user.id,
      boardId: board.id,
      wishes,
      answers,
    });
    if (!fromCache) console.info(`[gift-reveal] ${ideas.length} ideas, $${cost.toFixed(4)}`);
    return NextResponse.json({ ideas });
  } catch (e) {
    if (e instanceof RevealRateLimitError) {
      return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": "3600" } });
    }
    if (e instanceof RevealEmptyError) {
      return NextResponse.json({ error: "no_matches" }, { status: 422 });
    }
    console.error("[gift-reveal]", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
