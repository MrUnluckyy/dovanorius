"use client";

import { useEffect, useState } from "react";

/**
 * Android only: Messenger, Facebook and Instagram open links in their own
 * web view, which never hands a link to an installed app (Android App Links
 * are ignored there; iPhone's universal links still work, which is why only
 * Android people got stuck).
 *
 * In that web view a person starts a NEW session: they join as a guest, or
 * sign in with whichever Google account it offers, and end up with a seat the
 * app — signed in as their real account — never sees. 2026-12-02,
 * "Kalėdinis": a seat landed on a second, empty Google account while the
 * person's wishes sat on the first.
 *
 * An intent:// link is the one thing these web views pass on to Android: it
 * opens the Noriuto app on the same page (Play Store if not installed), or
 * the page in Chrome.
 */
const IN_APP = /FBAN|FBAV|FB_IAB|FB4A|Messenger|Instagram|Line\/|; wv\)/i;
const PACKAGE = "com.justassobutas.noriutoapp";
const PLAY_URL = `https://play.google.com/store/apps/details?id=${PACKAGE}`;

export function inAppAndroid(ua: string): boolean {
  return /Android/i.test(ua) && IN_APP.test(ua);
}

/** intent:// for a page: opens it in `pkg`, or `fallback` if that's not installed. */
export function intentUrl(href: string, pkg: string, fallback: string): string {
  const u = new URL(href);
  return (
    `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(":", "")};` +
    `package=${pkg};S.browser_fallback_url=${encodeURIComponent(fallback)};end`
  );
}

export function OpenInAppNotice({ className = "" }: { className?: string }) {
  const [href, setHref] = useState<string | null>(null);

  useEffect(() => {
    if (inAppAndroid(navigator.userAgent)) setHref(window.location.href);
  }, []);

  if (!href) return null;

  return (
    <section
      role="alert"
      className={`nr-card border-2 border-(--nr-yellow) bg-(--nr-surface) p-5 ${className}`}
    >
      <p className="font-heading text-[17px] font-bold leading-snug">
        Atidarykite Noriuto programėlėje
      </p>
      <p className="mt-1.5 text-[14px] leading-relaxed text-(--nr-muted)">
        Ši nuoroda atsidarė Messenger naršyklėje. Čia jūs neprisijungę, todėl renginys gali
        atsidurti ne jūsų paskyroje. Atidarykite programėlėje — ten jau esate prisijungę.
      </p>
      <a href={intentUrl(href, PACKAGE, PLAY_URL)} className="nr-btn nr-btn-primary mt-4 w-full">
        Atidaryti programėlėje
      </a>
      <a
        href={intentUrl(href, "com.android.chrome", href)}
        className="nr-btn nr-btn-ghost nr-btn-sm mt-2 w-full"
      >
        Neturiu programėlės — atidaryti Chrome
      </a>
    </section>
  );
}
