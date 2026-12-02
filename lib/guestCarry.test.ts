// pnpm test:unit — lib/guestCarry.ts
import { test } from "node:test";
import assert from "node:assert/strict";

import { makeGuestCarry, readGuestCarry, GUEST_CARRY_TTL_S } from "./guestCarry";

// The key is read when signing, not at import.
process.env.SUPABASE_SECRET_KEY ??= "test-secret";

const GUEST = "94ec8f94-d3e5-40e9-a223-d5a5a8cd4b2d";
const OTHER = "c8bbb1a2-d0ae-4d09-b761-a135f586577b";

test("a fresh cookie names its guest", () => {
  assert.equal(readGuestCarry(makeGuestCarry(GUEST)), GUEST);
});

test("expired cookies are ignored", () => {
  const old = makeGuestCarry(GUEST, Date.now() - (GUEST_CARRY_TTL_S + 5) * 1000);
  assert.equal(readGuestCarry(old), null);
});

test("nobody can point it at someone else's guest", () => {
  const [, exp, mac] = makeGuestCarry(GUEST).split(".");
  assert.equal(readGuestCarry(`${OTHER}.${exp}.${mac}`), null);
  const [g, , m2] = makeGuestCarry(GUEST).split(".");
  assert.equal(readGuestCarry(`${g}.9999999999.${m2}`), null);
  for (const junk of [undefined, "", "x", `${GUEST}.1.2.3`, `${GUEST}.abc.def`]) {
    assert.equal(readGuestCarry(junk), null, String(junk));
  }
});
