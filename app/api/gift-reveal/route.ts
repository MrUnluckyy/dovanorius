import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/utils/supabase/server";
import { isAccountUser } from "@/utils/auth/account";
import { claudeConfigured } from "@/lib/anthropic/client";
import { getRevealIdeas, RevealEmptyError, RevealRateLimitError } from "@/lib/gifts/reveal";
import { personSubject, recipientSubject } from "@/lib/gifts/revealSubject";
import { canUseReveal, REVEAL_ADMIN_ONLY } from "@/lib/gifts/revealGate";

export const dynamic = "force-dynamic";
// Two model calls + a dozen searches: give it room on Vercel.
export const maxDuration = 60;

const Body = z.object({
  /** user:<uuid> or for:<recipient key> */
  subject: z.string().min(5).max(60),
  answers: z.object({
    occasion: z.enum(["christmas", "birthday", "any"]),
    budget: z.enum(["under20", "b20to50", "over50"]),
    style: z.enum(["practical", "surprise", "cosy"]),
  }),
});

/**
 * POST /api/gift-reveal  { subject, answers } → { ideas }
 *
 * Accounts only: every cache miss is two paid model calls, and anonymous
 * guests are free to mint. A person's wishes are read with the VIEWER's
 * client (lib/gifts/revealSubject.ts), so RLS decides what the model sees:
 * exactly the lists this viewer could open themselves, nothing more.
 */
/** GET → { enabled }: whether to show the entry card to this visitor. */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // Signed-out visitors see the card once it launches (the game asks them to
  // sign in); during the admin-only trial only admins do.
  const enabled = user ? await canUseReveal(user.id) : !REVEAL_ADMIN_ONLY;
  return NextResponse.json({ enabled }, { headers: { "Cache-Control": "private, no-store" } });
}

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
  const { answers } = parsed.data;

  if (!claudeConfigured()) {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }

  const raw = parsed.data.subject;
  const subject = raw.startsWith("user:")
    ? await personSubject(supabase, user.id, raw.slice(5))
    : raw.startsWith("for:")
      ? recipientSubject(raw.slice(4))
      : null;
  if (!subject) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (!subject.wishes.length && !subject.about) {
    return NextResponse.json({ error: "no_wishes" }, { status: 422 });
  }

  try {
    const { ideas, fromCache, cost } = await getRevealIdeas({
      viewerId: user.id,
      subject: subject.key,
      wishes: subject.wishes,
      about: subject.about,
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
