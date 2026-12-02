"use client";

import { createClient } from "@/utils/supabase/client";

export type OAuthProvider = "google" | "apple";

/**
 * Google/Apple sign-in from the web. A guest's event seats come along even
 * when the account's email differs from the one typed at join (Apple's relay
 * addresses always do): see lib/guestCarry.ts.
 */
export async function oauthSignIn(provider: OAuthProvider, next?: string) {
  try {
    await fetch("/api/auth/guest-carry", { method: "POST" });
  } catch {
    // Best effort: the email-based merge still runs in the callback.
  }
  const callback = `${process.env.NEXT_PUBLIC_WEB_URL}/api/auth/callback`;
  return createClient().auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: next ? `${callback}?next=${encodeURIComponent(next)}` : callback,
    },
  });
}

/** Apple on the web needs its own setup in Supabase; until then, no button. */
export const appleWebEnabled = process.env.NEXT_PUBLIC_APPLE_WEB_SIGNIN === "1";
