import { NextResponse } from "next/server";
import { Resend } from "resend";
import { createClient } from "@/utils/supabase/server";
import { createBearerClient, bearerTokenFrom } from "@/utils/supabase/bearer";
import { supabaseAdmin } from "@/utils/supabase/admin";
import { EventWishRequestEmail } from "@/emails/EventWishRequestEmail";
import { INVITE_BASE_URL, MAIL_FROM } from "@/lib/events/emailInvite";

/**
 * A giver asks the person they drew for wishes ("Paprašyti norų").
 *
 * Web (cookie session) and the mobile app (Authorization: Bearer) both call
 * this. ss_request_wishes does the rules as the caller — only your own
 * draw, once a day, notification + app push without your name — and this adds
 * the email, which the database cannot send. Body: { eventId }.
 */
export async function POST(req: Request) {
  let eventId = "";
  try {
    eventId = String((await req.json())?.eventId ?? "");
  } catch {
    // fall through
  }
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) {
    return NextResponse.json({ ok: false, error: "bad_request" }, { status: 400 });
  }

  const token = bearerTokenFrom(req);
  const sb = token ? createBearerClient(token) : await createClient();
  const { data, error } = await sb.rpc("ss_request_wishes", { p_event_id: eventId });
  if (error || !data?.ok) {
    // No session or a bad token: the function isn't even callable (42501),
    // or PostgREST rejects the JWT (PGRST301 / PGRST303).
    const unauth = error && /42501|PGRST30[13]/.test(error.code ?? "");
    const code = unauth ? "not_signed_in" : error ? "failed" : String(data?.error ?? "failed");
    if (error && !unauth) console.error("[wish-request] rpc failed", error.code, error.message);
    const status = code === "not_signed_in" ? 401 : code === "failed" ? 500 : 403;
    return NextResponse.json({ ok: false, error: code }, { status });
  }
  if (data.already) return NextResponse.json({ ok: true, already: true });

  // Email: the account's address, or the one a guest typed when joining.
  try {
    const receiver = String(data.receiver);
    const [{ data: who }, { data: event }, { data: invite }] = await Promise.all([
      supabaseAdmin.auth.admin.getUserById(receiver),
      supabaseAdmin.from("ss_events").select("name, slug").eq("id", eventId).maybeSingle(),
      supabaseAdmin
        .from("ss_event_invites")
        .select("email")
        .eq("event_id", eventId)
        .eq("accepted_by", receiver)
        .not("email", "is", null)
        .limit(1)
        .maybeSingle(),
    ]);
    const to = who.user?.email || invite?.email || null;
    if (to && event) {
      const resend = new Resend(process.env.RESEND_API_KEY);
      const { error: sendError } = await resend.emails.send({
        from: MAIL_FROM,
        to,
        subject: `Kalėdų senelis laukia tavo norų – „${event.name}“`,
        react: EventWishRequestEmail({
          eventName: event.name,
          eventUrl: `${INVITE_BASE_URL}/renginiai/${event.slug}`,
        }),
      });
      if (sendError) console.error("[wish-request] email failed", sendError.message);
    }
  } catch (e) {
    // The notification and push already went out; email is the extra.
    console.error("[wish-request] email step failed", e);
  }

  return NextResponse.json({ ok: true, already: false });
}
