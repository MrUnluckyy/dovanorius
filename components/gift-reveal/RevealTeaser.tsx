"use client";

import Link from "next/link";
import { LuSparkles } from "react-icons/lu";
import { useRevealEnabled } from "./useRevealEnabled";

/**
 * The Ideas page door into "Atverk dovanas": ideas for yourself (no
 * questions) or for someone else (pick a person). Three fanned card backs
 * echo the game's table. Hidden until the trial gate says this visitor may
 * play (lib/gifts/revealGate.ts).
 */
export function RevealTeaser({ className = "" }: { className?: string }) {
  if (!useRevealEnabled()) return null;
  return (
    <div
      className={`flex flex-col gap-4 rounded-[24px] bg-(--nr-ink) p-4 text-(--nr-cream) sm:flex-row sm:items-center sm:gap-5 sm:p-5 sm:pr-6 lg:max-w-[720px] ${className}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <FannedCards />
        <div className="min-w-0">
          <p className="text-[17px] font-semibold leading-tight">Atverk dovanas</p>
          <p className="mt-0.5 text-[14px] leading-snug text-(--nr-cream)/70">
            DI pagal norų sąrašą atrinks idėjas, o tu atversi jas po vieną.
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
        <Link
          href="/idejos/atverk/sau"
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-(--nr-yellow) px-5 text-[15px] font-semibold text-(--nr-ink) transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--nr-yellow) active:scale-[0.97]"
        >
          Sau
        </Link>
        <Link
          href="/idejos/atverk"
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-(--nr-cream)/25 px-5 text-[15px] font-semibold text-(--nr-cream) transition-colors hover:border-(--nr-cream)/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--nr-yellow)"
        >
          Kitam
        </Link>
      </div>
    </div>
  );
}

function FannedCards() {
  return (
    <span aria-hidden className="relative h-[60px] w-[64px] shrink-0">
      <span className="absolute left-1 top-2 h-[52px] w-[38px] -rotate-12 rounded-[8px] bg-(--nr-yellow)/80" />
      <span className="absolute left-5 top-1 h-[52px] w-[38px] rotate-6 rounded-[8px] bg-white/90" />
      <span className="absolute left-3 top-0 grid h-[56px] w-[40px] place-items-center rounded-[9px] border border-(--nr-yellow)/60 bg-(--nr-ink) shadow-lg">
        <LuSparkles className="h-4 w-4 text-(--nr-yellow)" />
      </span>
    </span>
  );
}
