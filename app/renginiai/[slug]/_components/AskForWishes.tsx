"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { useTranslations } from "next-intl";

/**
 * "Paprašyti norų": the giver's way out of an empty reveal. The person they
 * drew gets a notification, an app push and an email that never name the
 * giver. Once a day; a second tap the same day just says it's been sent.
 */
export function AskForWishes({ eventId }: { eventId: string }) {
  const t = useTranslations("Events");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  // Asked in the last day already (from any device): say so instead of
  // offering the button again.
  useEffect(() => {
    let live = true;
    createClient()
      .rpc("ss_my_recipient_wishes", { p_event_id: eventId })
      .then(({ data }) => {
        const at = Array.isArray(data) ? data[0]?.requested_at : null;
        if (live && at && Date.now() - new Date(at).getTime() < 24 * 3600 * 1000) setState("sent");
      });
    return () => {
      live = false;
    };
  }, [eventId]);

  const ask = async () => {
    setState("sending");
    try {
      const res = await fetch("/api/events/wish-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId }),
      });
      setState(res.ok ? "sent" : "error");
    } catch {
      setState("error");
    }
  };

  if (state === "sent") {
    return (
      <p className="mt-3 text-[14px] leading-relaxed text-(--nr-muted)" role="status">
        ✉️ {t("askWishesSent")}
      </p>
    );
  }
  return (
    <div className="mt-3 flex flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={ask}
        disabled={state === "sending"}
        className="nr-btn nr-btn-dark nr-btn-sm"
      >
        {t("askWishesBtn")}
      </button>
      <p className="text-[12px] text-(--nr-faint)">
        {state === "error" ? t("askWishesError") : t("askWishesHint")}
      </p>
    </div>
  );
}
