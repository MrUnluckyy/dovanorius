"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { LuArrowRight, LuSparkles } from "react-icons/lu";

/**
 * The door into "Atverk dovanas" (/idejos/atverk), on the Ideas page and the
 * dashboard. Three fanned card backs echo the game's table. Renders nothing
 * until GET /api/gift-reveal says this visitor may play (admin-only trial,
 * lib/gifts/revealGate.ts).
 */
export function RevealTeaser({ className = "" }: { className?: string }) {
  const { data } = useQuery({
    queryKey: ["gift-reveal-enabled"],
    queryFn: async () => {
      const res = await fetch("/api/gift-reveal");
      return res.ok ? ((await res.json()) as { enabled: boolean }) : { enabled: false };
    },
    staleTime: 10 * 60e3,
  });
  if (!data?.enabled) return null;

  return (
    <Link
      href="/idejos/atverk"
      className={`group relative flex items-center gap-4 overflow-hidden rounded-[22px] bg-(--nr-ink) py-4 pl-4 pr-5 text-(--nr-cream) transition-transform active:scale-[0.99] sm:max-w-[520px] ${className}`}
    >
      <span aria-hidden className="relative h-[68px] w-[72px] shrink-0">
        <Back className="left-1 top-2 -rotate-12 bg-(--nr-yellow)/80" />
        <Back className="left-5 top-1 rotate-6 bg-white/90" />
        <span className="absolute left-3 top-0 grid h-[64px] w-[46px] place-items-center rounded-[10px] border border-(--nr-yellow)/60 bg-(--nr-ink) shadow-lg transition-transform duration-300 group-hover:-translate-y-1 group-hover:rotate-[-4deg] motion-reduce:transition-none">
          <LuSparkles className="h-5 w-5 text-(--nr-yellow)" />
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-semibold leading-tight">Atverk dovanas</span>
        <span className="mt-0.5 block text-[14px] leading-snug text-(--nr-cream)/70">
          Pasirink žmogų, o DI pagal norų sąrašą atrinks šešias idėjas.
        </span>
      </span>
      <LuArrowRight className="h-5 w-5 shrink-0 text-(--nr-yellow) transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
    </Link>
  );
}

function Back({ className }: { className: string }) {
  return <span className={`absolute h-[60px] w-[42px] rounded-[9px] shadow ${className}`} />;
}
