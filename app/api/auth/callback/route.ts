import { NextResponse, after } from "next/server";
import { cookies } from "next/headers";
import { captureServer } from "@/lib/analyticsServer";
import { SIGNUP_CONTEXT_COOKIE, parseSignupContext } from "@/lib/signupContext";
// The client you created from the Server-Side Auth instructions
import { createClient } from "@/utils/supabase/server";
import { supabaseAdmin } from "@/utils/supabase/admin";
import { GUEST_CARRY_COOKIE, readGuestCarry } from "@/lib/guestCarry";
import {
  claimGuestEventSeats,
  claimGuestReservations,
  withClaimedParam,
} from "@/lib/claimGuestReservations";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  // if "next" is in param, use it as the redirect URL
  let next = searchParams.get("next") ?? "/";
  if (!next.startsWith("/")) {
    // if "next" is not a relative URL, use the default
    next = "/";
  }

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Google and Apple land here for sign-up and sign-in alike. An account
      // created in the last minute is this sign-in's own doing: a sign-up.
      const signedIn = data.user;
      const method = signedIn?.app_metadata?.provider;
      if (signedIn && (method === "google" || method === "apple")) {
        const isNew = Date.now() - new Date(signedIn.created_at).getTime() < 60_000;
        const ctx = parseSignupContext(
          (await cookies()).get(SIGNUP_CONTEXT_COOKIE)?.value
        );
        // After the redirect is sent: PostHog must not slow down signing in.
        after(() =>
          isNew
            ? captureServer("sign_up", signedIn.id, {
                method,
                ...ctx,
                $set_once: ctx,
              })
            : captureServer("sign_in", signedIn.id, { method })
        );
      }

      // Same as the password path: guest holds carrying this address come home.
      const claimed = await claimGuestReservations(supabase);
      next = withClaimedParam(next, claimed);
      await claimGuestEventSeats(supabase);

      // The guest this browser was before signing in (signed cookie set by
      // /api/auth/guest-carry): their seats come along whatever the email.
      const jar = await cookies();
      const guestId = readGuestCarry(jar.get(GUEST_CARRY_COOKIE)?.value);
      if (guestId && signedIn && !signedIn.is_anonymous && guestId !== signedIn.id) {
        const { data: guest } = await supabaseAdmin.auth.admin.getUserById(guestId);
        if (guest.user?.is_anonymous) {
          const { error: mergeError } = await supabaseAdmin.rpc("ss_merge_guest_uid", {
            p_guest: guestId,
            p_account: signedIn.id,
          });
          if (mergeError) console.error("[auth callback] guest seat carry failed", mergeError.message);
        }
      }
      jar.delete(GUEST_CARRY_COOKIE);

      const forwardedHost = request.headers.get("x-forwarded-host"); // original origin before load balancer
      const isLocalEnv = process.env.NODE_ENV === "development";
      if (isLocalEnv) {
        // we can be sure that there is no load balancer in between, so no need to watch for X-Forwarded-Host
        return NextResponse.redirect(
          `${process.env.NEXT_PUBLIC_WEB_URL}${next}`
        );
      } else if (forwardedHost) {
        return NextResponse.redirect(`https://${forwardedHost}${next}`);
      } else {
        return NextResponse.redirect(`${origin}${next}`);
      }
    }
  }

  // return the user to an error page with instructions
  return NextResponse.redirect(`${origin}/auth/auth-code-error`);
}
