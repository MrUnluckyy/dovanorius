import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { GUEST_CARRY_COOKIE, GUEST_CARRY_TTL_S, makeGuestCarry } from "@/lib/guestCarry";

/**
 * Called right before a Google/Apple sign-in. If this browser is an anonymous
 * guest, remember it (signed cookie) so the callback can bring the guest's
 * event seats into whichever account comes back. Anyone else: no-op.
 */
export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const res = NextResponse.json({ ok: true });
  if (user?.is_anonymous) {
    res.cookies.set(GUEST_CARRY_COOKIE, makeGuestCarry(user.id), {
      httpOnly: true,
      secure: process.env.NODE_ENV !== "development",
      sameSite: "lax",
      path: "/",
      maxAge: GUEST_CARRY_TTL_S,
    });
  }
  return res;
}
