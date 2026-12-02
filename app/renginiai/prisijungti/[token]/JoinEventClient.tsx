"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { formatEventDate } from "@/lib/events/formatEventDate";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import toast from "react-hot-toast";
import { createClient } from "@/utils/supabase/client";
import { getEventTypeMeta } from "@/utils/events/typeMeta";
import { sendJoinedEmail } from "@/app/actions/events/invite";
import {
  AccessSent,
  EventAccessGate,
  requestAccessLink,
} from "@/app/renginiai/_components/EventAccessGate";
import { reportError } from "@/lib/report";
import { rememberSignupContext } from "@/lib/analytics";
import type { SsJoinInfo } from "@/types/secret-santa";
import { OpenInAppNotice } from "@/components/events/OpenInAppNotice";

type AcceptResult = {
  ok?: boolean;
  error?: string;
  slug?: string;
  event_name?: string;
  already_member?: boolean;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function JoinEventClient({
  token,
  info,
  isRealUser,
  knownName,
  signedInEmail,
}: {
  token: string;
  info: SsJoinInfo;
  isRealUser: boolean;
  knownName: string | null;
  signedInEmail: string | null;
}) {
  const supabase = createClient();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("Events");
  const turnstileRef = useRef<TurnstileInstance>(null);

  const [name, setName] = useState(knownName ?? "");
  const [email, setEmail] = useState("");
  const [joining, setJoining] = useState(false);
  // Set when the address they typed already belongs to a real account. Not a
  // toast: it needs a button, and it must not scroll away.
  const [emailHasAccount, setEmailHasAccount] = useState<string | null>(null);
  // Set when the address already holds a seat: no second joining, just the link.
  const [seatEmail, setSeatEmail] = useState<string | null>(null);

  // An invite is a reason to make an account; remember it in case they do.
  useEffect(() => {
    if (!isRealUser) rememberSignupContext("ss_invite");
  }, [isRealUser]);

  const meta = getEventTypeMeta(info.event_type);
  const closed = ["locked", "drawn", "archived"].includes(info.status);
  const guestReady = name.trim().length > 0 && EMAIL_RE.test(email.trim());
  const canJoin = !joining && !closed && (isRealUser || guestReady);

  const join = async () => {
    setJoining(true);
    try {
      // Ask BEFORE creating anything. Typing the address of your own account
      // used to join you as a second, anonymous person: the roster gained a
      // ghost, the real account stayed outside the event, and the "you're in"
      // email pointed somewhere that account could not open.
      if (!isRealUser && email.trim()) {
        const { data: status } = await supabase.rpc("ss_join_email_status", {
          p_token: token,
          p_email: email.trim(),
        });
        if (status === "account") {
          setEmailHasAccount(email.trim());
          setJoining(false);
          return;
        }
        if (status === "member") {
          await requestAccessLink({ token }, email.trim());
          setSeatEmail(email.trim());
          setJoining(false);
          return;
        }
      }

      // A guest gets a silent anonymous session; a signed-in visitor keeps the
      // one they have. Either way accept_ss_join runs with a real auth.uid().
      if (!isRealUser) {
        let captchaToken: string | undefined;
        try {
          captchaToken = await turnstileRef.current?.getResponsePromise();
        } catch {
          /* no captcha configured — carry on without one */
        }
        const { error: authError } = await supabase.auth.signInAnonymously({
          options: { captchaToken },
        });
        if (authError) {
          turnstileRef.current?.reset();
          throw authError;
        }
      }

      const { data, error } = await supabase.rpc("accept_ss_join", {
        p_token: token,
        p_display_name: name.trim() || null,
        p_email: email.trim() || null,
      });
      if (error) throw error;

      const res = data as AcceptResult;
      if (!res?.ok) {
        if (res?.error === "email_has_account") {
          setEmailHasAccount(email.trim());
          setJoining(false);
          return;
        }
        toast.error(
          res?.error === "event_closed"
            ? t("joinErrorClosed")
            : res?.error === "invalid_token"
            ? t("joinErrorInvalid")
            : t("joinErrorGeneric")
        );
        setJoining(false);
        return;
      }

      if (!isRealUser && email.trim() && res.slug) {
        // The address is how they get back from another device, so it has to
        // be on record. An emailed invite stores the address it was sent to,
        // which is not necessarily the one they just typed.
        const { error: linkError } = await supabase.rpc("ss_set_my_guest_email", {
          p_event_id: info.event_id,
          p_email: email.trim(),
        });
        // They are in the event regardless, so this never blocks the join.
        if (linkError) {
          reportError({
            area: "auth",
            reason: "guest_email_link_failed",
            detail: { code: linkError.code, message: linkError.message },
            contactEmail: email.trim(),
          });
        }

        // Awaited, not fired and forgotten: this is a POST that navigating away
        // can cut short, and it is the guest's only durable record of where
        // the event lives. It reports failure rather than throwing, so a dead
        // mail server still lets them through.
        await sendJoinedEmail(res.slug, email.trim(), name.trim());
      }

      router.push(`/renginiai/${res.slug}`);
    } catch (err) {
      console.error("Join event failed:", err);
      toast.error(t("joinErrorGeneric"));
      setJoining(false);
    }
  };

  return (
    <main className="min-h-screen bg-(--nr-cream) px-4 py-10 md:py-16">
      <div className="mx-auto w-full max-w-[440px]">
        <OpenInAppNotice className="mb-4" />
        {/* The event introduces itself before it asks for anything. */}
        <section className="nr-card overflow-hidden">
          <div
            className="relative flex min-h-[168px] flex-col items-center justify-center gap-3 bg-(--nr-tile) bg-cover bg-center px-6 py-8 text-center"
            style={
              info.cover_image_url
                ? { backgroundImage: `url('${info.cover_image_url}')` }
                : undefined
            }
          >
            {info.cover_image_url && (
              <div className="absolute inset-0 bg-(--nr-ink)/45" aria-hidden />
            )}
            <div className="relative flex flex-col items-center gap-3">
              <span
                className="grid h-12 w-12 place-items-center rounded-full bg-(--nr-surface) text-2xl shadow-[var(--nr-shadow-hover)]"
                aria-hidden
              >
                {meta.emoji}
              </span>
              <h1
                className={`nr-h2 text-[26px] leading-tight ${
                  info.cover_image_url ? "text-white" : ""
                }`}
              >
                {info.event_name}
              </h1>
              <p
                className={`text-[14px] ${
                  info.cover_image_url
                    ? "text-white/85"
                    : "text-(--nr-gold-strong)"
                }`}
              >
                {info.owner_name
                  ? t("joinInvitedBy", { name: info.owner_name })
                  : t(meta.labelKey)}
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-2 divide-x divide-(--nr-border) border-t border-(--nr-border)">
            <div className="px-5 py-4">
              <dt className="text-[12px] text-(--nr-faint)">
                {t("joinPeopleLabel")}
              </dt>
              <dd className="mt-1 font-heading text-[17px] font-bold text-(--nr-ink)">
                {t("joinPeopleCount", { count: info.member_count })}
              </dd>
            </div>
            <div className="px-5 py-4">
              <dt className="text-[12px] text-(--nr-faint)">
                {meta.showBudget && info.budget != null
                  ? t("fieldBudget")
                  : t("fieldDate")}
              </dt>
              <dd className="mt-1 font-heading text-[17px] font-bold text-(--nr-ink)">
                {meta.showBudget && info.budget != null
                  ? `${info.budget} ${info.currency ?? "EUR"}`
                  : formatEventDate(info.event_date, locale) ?? t("joinNoDate")}
              </dd>
            </div>
          </dl>
        </section>

        {seatEmail ? (
          <div className="nr-card mt-4 p-7">
            <p className="mb-5 text-center text-[15px] font-semibold text-(--nr-ink)">
              {t("accessAlreadyIn")}
            </p>
            <AccessSent
              known
              email={seatEmail}
              onChange={() => {
                setSeatEmail(null);
                setEmail("");
              }}
              onResend={() => requestAccessLink({ token }, seatEmail)}
            />
          </div>
        ) : closed ? (
          <div className="mt-4">
            <EventAccessGate
              target={{ token }}
              loginNext={`/renginiai/${info.event_slug}`}
              title={t("accessClosedTitle")}
              body={
                info.status === "drawn"
                  ? t("accessClosedDrawn")
                  : t("accessClosedLocked")
              }
              signedInAs={isRealUser ? signedInEmail : null}
            />
          </div>
        ) : (
          <section className="nr-card mt-4 p-6">
            {isRealUser ? (
              <p className="mb-5 text-[15px] leading-relaxed text-(--nr-muted)">
                {t("joinSignedInBody")}
              </p>
            ) : (
              <>
                <p className="mb-5 text-[15px] leading-relaxed text-(--nr-muted)">
                  {t("joinGuestBody")}
                </p>

                <label className="mb-4 block">
                  <span className="mb-1.5 block text-[13px] font-semibold text-(--nr-ink)">
                    {t("joinNameLabel")}
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t("joinNamePlaceholder")}
                    autoComplete="name"
                    className="w-full rounded-[var(--nr-radius-input)] border border-(--nr-border) bg-(--nr-cream) px-3.5 py-2.5 text-[15px] outline-none transition placeholder:text-(--nr-faint) focus:border-(--nr-yellow-deep)"
                  />
                </label>

                <label className="mb-2 block">
                  <span className="mb-1.5 block text-[13px] font-semibold text-(--nr-ink)">
                    {t("joinEmailLabel")}
                  </span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setEmailHasAccount(null);
                    }}
                    placeholder={t("joinEmailPlaceholder")}
                    autoComplete="email"
                    inputMode="email"
                    className="w-full rounded-[var(--nr-radius-input)] border border-(--nr-border) bg-(--nr-cream) px-3.5 py-2.5 text-[15px] outline-none transition placeholder:text-(--nr-faint) focus:border-(--nr-yellow-deep)"
                  />
                </label>
                <p className="mb-5 text-[13px] leading-relaxed text-(--nr-faint)">
                  {t("joinEmailHelp")}
                </p>

                {process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && (
                  <Turnstile
                    ref={turnstileRef}
                    siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
                    options={{ size: "invisible" }}
                  />
                )}
              </>
            )}

            {emailHasAccount ? (
              <div className="rounded-[20px] bg-(--nr-tile) px-5 py-4">
                <p className="font-heading text-[15px] font-bold text-(--nr-ink)">
                  {t("joinEmailHasAccountTitle")}
                </p>
                <p className="mt-1 text-[14px] leading-relaxed text-(--nr-on-yellow-muted)">
                  {t("joinEmailHasAccountBody", { email: emailHasAccount })}
                </p>
                <Link
                  href={`/prisijungti?next=${encodeURIComponent(
                    `/renginiai/prisijungti/${token}`
                  )}`}
                  className="nr-btn nr-btn-dark nr-btn-sm mt-4 w-full"
                >
                  {t("joinEmailHasAccountCta")}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setEmailHasAccount(null);
                    setEmail("");
                  }}
                  className="mt-3 w-full text-center text-[14px] font-semibold text-(--nr-gold-strong) underline underline-offset-2"
                >
                  {t("joinEmailUseAnother")}
                </button>
              </div>
            ) : (
            <button
              onClick={join}
              disabled={!canJoin}
              className="nr-btn nr-btn-primary w-full disabled:cursor-not-allowed disabled:opacity-50"
            >
              {joining ? (
                <span className="loading loading-dots loading-md" />
              ) : (
                t("joinCta")
              )}
            </button>
            )}

            {!isRealUser && !emailHasAccount && (
              <p className="mt-4 text-center text-[14px] text-(--nr-muted)">
                {t("joinHaveAccount")}{" "}
                <Link
                  href={`/prisijungti?next=${encodeURIComponent(
                    `/renginiai/prisijungti/${token}`
                  )}`}
                  className="font-semibold text-(--nr-gold-strong) underline underline-offset-2"
                >
                  {t("joinSignIn")}
                </Link>
              </p>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
