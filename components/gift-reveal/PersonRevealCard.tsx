"use client";

import Link from "next/link";
import { LuArrowRight, LuSparkles } from "react-icons/lu";
import { useRevealEnabled } from "./useRevealEnabled";

/**
 * On someone's profile: "what could I get them?" Opens the reveal game for
 * this person (/idejos/atverk/zmogus/<id>). Rendered only for other people's
 * profiles, and only when the trial gate allows.
 */
export function PersonRevealCard({ userId }: { userId: string }) {
  if (!useRevealEnabled()) return null;
  return (
    <Link
      href={`/idejos/atverk/zmogus/${userId}`}
      className="group mb-8 flex items-center gap-4 rounded-[22px] bg-(--nr-ink) py-3.5 pl-4 pr-5 text-(--nr-cream) transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--nr-ink) active:scale-[0.99] sm:max-w-[520px]"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-(--nr-yellow) text-(--nr-ink)">
        <LuSparkles className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold leading-tight">Atverk dovanas</span>
        <span className="mt-0.5 block text-[14px] leading-snug text-(--nr-cream)/70">
          Šešios DI dovanų idėjos pagal šio žmogaus norus
        </span>
      </span>
      <LuArrowRight className="h-5 w-5 shrink-0 text-(--nr-yellow) transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
    </Link>
  );
}
