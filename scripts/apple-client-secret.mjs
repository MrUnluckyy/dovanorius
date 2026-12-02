/**
 * The "Secret Key (for OAuth)" Supabase needs for Sign in with Apple on the
 * web: a JWT signed with the Apple key (.p8). Apple caps it at 6 months, so
 * this must be re-run and pasted into Supabase before it expires (the script
 * prints the date). No dependencies; the .p8 never leaves this machine.
 *
 *   node scripts/apple-client-secret.mjs <AuthKey_XXXX.p8> <KEY_ID> <TEAM_ID> <SERVICES_ID>
 */
import { createPrivateKey, sign } from "node:crypto";
import { readFileSync } from "node:fs";

const [file, keyId, teamId, servicesId] = process.argv.slice(2);
if (!file || !keyId || !teamId || !servicesId) {
  console.error("usage: node scripts/apple-client-secret.mjs <AuthKey.p8> <KEY_ID> <TEAM_ID> <SERVICES_ID>");
  process.exit(1);
}

const now = Math.floor(Date.now() / 1000);
const exp = now + 180 * 24 * 3600; // Apple's maximum is ~6 months
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const head = b64({ alg: "ES256", kid: keyId, typ: "JWT" });
const body = b64({ iss: teamId, iat: now, exp, aud: "https://appleid.apple.com", sub: servicesId });
const sig = sign("sha256", Buffer.from(`${head}.${body}`), {
  key: createPrivateKey(readFileSync(file)),
  dsaEncoding: "ieee-p1363",
}).toString("base64url");

console.log(`${head}.${body}.${sig}`);
console.error(`\nExpires ${new Date(exp * 1000).toISOString().slice(0, 10)} — regenerate before then.`);
