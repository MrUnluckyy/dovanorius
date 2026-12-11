import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/utils/supabase/server";
import { isAccountUser } from "@/utils/auth/account";
import { claudeConfigured } from "@/lib/anthropic/client";
import { getRevealIdeas, RevealEmptyError, RevealRateLimitError } from "@/lib/gifts/reveal";
import { personSubject } from "@/lib/gifts/revealSubject";
import { canUseReveal, REVEAL_ADMIN_ONLY } from "@/lib/gifts/revealGate";

export const dynamic = "force-dynamic";
// Two model calls + a dozen searches: give it room on Vercel.
export const maxDuration = 60;

const Answers = z.object({
  occasion: z.enum(["christmas", "birthday", "any"]),
  budget: z.enum(["under20", "b20to50", "over50"]),
  style: z.enum(["practical", "surprise", "cosy"]),
});
const Body = z.union([
  z.object({ for: z.literal("self") }),
  z.object({ for: z.literal("other"), userId: z.string().uuid(), answers: Answers }),
]);

/** GET → { enabled }: whether to show the entry cards to this visitor. */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // Signed-out visitors see the cards once it launches (the game asks them to
  // sign in); during the admin-only trial only admins do.
  const enabled = user ? await canUseReveal(user.id) : !REVEAL_ADMIN_ONLY;
  return NextResponse.json({ enabled }, { headers: { "Cache-Control": "private, no-store" } });
}

/**
 * POST /api/gift-reveal
 *   { for: "self" }                    → 9 ideas from your own lists
 *   { for: "other", userId, answers }  → 6 ideas for that person
 *
 * Accounts only: every cache miss is two paid model calls, and anonymous
 * guests are free to mint. Wishes are read with the VIEWER's client
 * (lib/gifts/revealSubject.ts), so RLS decides what the model sees.
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!isAccountUser(user)) {
    return NextResponse.json({ error: "sign_in" }, { status: 401 });
  }
  if (!(await canUseReveal(user.id))) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const body = parsed.data;
  if (!claudeConfigured()) {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }

  const personId = body.for === "self" ? user.id : body.userId;
  if (body.for === "other" && personId === user.id) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const subject = await personSubject(supabase, user.id, personId);
  if (!subject) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (!subject.wishes.length && !subject.about) {
    console.info(`[gift-reveal] ${body.for}: no visible wishes`);
    return NextResponse.json({ error: body.for === "self" ? "no_own_wishes" : "no_wishes" }, { status: 422 });
  }

  try {
    const { ideas, fromCache, cost } = await getRevealIdeas({
      viewerId: user.id,
      mode: body.for,
      subject: subject.key,
      wishes: subject.wishes,
      about: body.for === "other" ? subject.about : null,
      answers: body.for === "other" ? body.answers : null,
    });
    if (!fromCache) console.info(`[gift-reveal] ${body.for}: ${ideas.length} ideas, $${cost.toFixed(4)}`);
    return NextResponse.json({ ideas });
  } catch (e) {
    if (e instanceof RevealRateLimitError) {
      return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": "3600" } });
    }
    if (e instanceof RevealEmptyError) {
      console.warn(`[gift-reveal] empty at ${e.stage}`);
      return NextResponse.json({ error: "no_matches" }, { status: 422 });
    }
    console.error("[gift-reveal]", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
