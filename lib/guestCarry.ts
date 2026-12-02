/**
 * "This browser was guest X" across a Google/Apple sign-in round trip.
 *
 * Seats used to follow a guest into their account only when the account's
 * email matched the one typed at join. Sign in with Apple usually gives a
 * private relay address, and people often pick a different Google account,
 * so the seat stayed with the guest (2026-12-02, "Kalėdinis").
 *
 * Before the OAuth redirect, /api/auth/guest-carry checks the session is an
 * anonymous guest and sets this cookie; the callback verifies it and moves
 * that guest's seats (ss_merge_guest_uid). HMAC-signed, so nobody can name
 * someone else's guest uid; 20 minutes, httpOnly. Server-only.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const GUEST_CARRY_COOKIE = "nr_guest_carry";
export const GUEST_CARRY_TTL_S = 20 * 60;

function key(): string {
  const k = process.env.SUPABASE_SECRET_KEY;
  if (!k) throw new Error("SUPABASE_SECRET_KEY not set");
  return k;
}

const sign = (payload: string) =>
  createHmac("sha256", key()).update(`guest-carry:${payload}`).digest("base64url");

export function makeGuestCarry(guestId: string, now = Date.now()): string {
  const payload = `${guestId}.${Math.floor(now / 1000) + GUEST_CARRY_TTL_S}`;
  return `${payload}.${sign(payload)}`;
}

/** The guest uid in a valid, unexpired cookie value; otherwise null. */
export function readGuestCarry(value: string | undefined, now = Date.now()): string | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [guestId, exp, mac] = parts;
  if (!/^[0-9a-f-]{36}$/i.test(guestId) || !/^\d+$/.test(exp)) return null;
  if (Number(exp) * 1000 < now) return null;
  const want = Buffer.from(sign(`${guestId}.${exp}`));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  return guestId;
}
