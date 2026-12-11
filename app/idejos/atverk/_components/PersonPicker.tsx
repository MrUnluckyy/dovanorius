"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { AvatarImg } from "@/components/AvatarImg";
import { LuArrowRight, LuGift, LuX } from "react-icons/lu";

export type PickPerson = { id: string; name: string; avatarUrl: string | null; note: string | null };

/**
 * "Kam ieškai dovanos?": who you are buying for. Secret Santa matches first
 * (the giver HAS to buy something), then people you follow.
 */
export function PersonPicker({ santa, people }: { santa: PickPerson[]; people: PickPerson[] }) {
  const reduced = useReducedMotion() ?? false;
  const rise = (i: number) =>
    reduced
      ? { initial: { opacity: 0 }, animate: { opacity: 1 } }
      : {
          initial: { opacity: 0, y: 14 },
          animate: { opacity: 1, y: 0 },
          transition: { type: "spring" as const, stiffness: 260, damping: 24, delay: 0.04 + i * 0.05 },
        };
  let n = 0;

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-(--nr-cream)">
      <div className="mx-auto flex min-h-[100svh] w-full max-w-[1240px] flex-col px-5 pb-10 pt-4 lg:px-10 lg:pt-6">
        <div>
          <Link
            href="/idejos"
            aria-label="Uždaryti"
            className="-ml-2 grid h-11 w-11 place-items-center rounded-full text-(--nr-muted) hover:bg-(--nr-tile) hover:text-(--nr-ink)"
          >
            <LuX className="h-5 w-5" />
          </Link>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(300px,400px)_1fr] lg:gap-16 lg:pt-8">
          <motion.div {...rise(n++)}>
            <h1 className="font-(family-name:--font-heading) text-[34px] font-bold leading-[1.05] tracking-tight text-(--nr-ink) lg:text-[52px]">
              Kam ieškai dovanos?
            </h1>
            <p className="mt-2 max-w-[34ch] text-[16px] text-(--nr-muted) lg:mt-4 lg:text-[18px]">
              Pasirink žmogų, ir pagal norų sąrašus DI parinks šešias dovanų idėjas.
            </p>
          </motion.div>

          <div className="min-w-0">
            {santa.length > 0 && (
              <Section title="Slaptasis Kalėdų Senelis" rise={rise(n++)} first>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {santa.map((p) => (
                    <Link
                      key={`santa-${p.id}`}
                      href={`/idejos/atverk/zmogus/${p.id}`}
                      className="flex items-center gap-3 rounded-2xl bg-(--nr-ink) p-3 pr-4 text-(--nr-cream) transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--nr-ink) active:scale-[0.99]"
                    >
                      <Avatar person={p} size="lg" dark />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[18px] font-semibold">{p.name}</span>
                        <span className="block truncate text-[13px] text-(--nr-cream)/70">{p.note}</span>
                      </span>
                      <LuArrowRight className="h-5 w-5 shrink-0 text-(--nr-yellow)" />
                    </Link>
                  ))}
                </div>
              </Section>
            )}

            {people.length > 0 && (
              <Section title="Žmonės, kuriuos seki" rise={rise(n++)} first={!santa.length}>
                <div className="grid grid-cols-4 gap-x-2 gap-y-5 sm:grid-cols-6">
                  {people.map((p) => (
                    <Link
                      key={p.id}
                      href={`/idejos/atverk/zmogus/${p.id}`}
                      className="group flex flex-col items-center gap-1.5 rounded-2xl p-1 text-center focus-visible:outline-2 focus-visible:outline-(--nr-ink)"
                    >
                      <Avatar person={p} size="md" />
                      <span className="w-full truncate text-[13px] font-medium text-(--nr-ink)">{p.name}</span>
                    </Link>
                  ))}
                </div>
              </Section>
            )}

            {!santa.length && !people.length && (
              <motion.div {...rise(n++)} className="mt-8 rounded-2xl border border-(--nr-border) bg-white p-5 lg:mt-0">
                <p className="flex items-start gap-2 text-[16px] leading-snug text-(--nr-ink)">
                  <LuGift className="mt-0.5 h-5 w-5 shrink-0" />
                  Kol kas nieko neseki. Susirask draugą ir atverk dovanas iš draugo profilio.
                </p>
                <Link
                  href="/zmones"
                  className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-(--nr-ink) px-5 text-[15px] font-semibold text-white"
                >
                  Ieškoti žmonių <LuArrowRight className="h-4 w-4" />
                </Link>
              </motion.div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({
  title,
  rise,
  first = false,
  children,
}: {
  title: string;
  rise: Record<string, unknown>;
  first?: boolean;
  children: React.ReactNode;
}) {
  return (
    <motion.section className={`mt-8 ${first ? "lg:mt-0" : "lg:mt-10"}`} {...rise}>
      <h2 className="mb-3 text-[15px] font-semibold text-(--nr-ink)">{title}</h2>
      {children}
    </motion.section>
  );
}

function Avatar({ person, size, dark }: { person: PickPerson; size: "md" | "lg"; dark?: boolean }) {
  const box = size === "lg" ? "h-12 w-12 text-[18px]" : "h-16 w-16 text-[22px]";
  const ring = dark ? "ring-(--nr-yellow)" : "ring-transparent group-hover:ring-(--nr-yellow)";
  const initial = (
    <span className={`${box} grid shrink-0 place-items-center rounded-full bg-(--nr-yellow) font-bold text-(--nr-ink) ring-2 ${ring}`}>
      {person.name.charAt(0).toUpperCase()}
    </span>
  );
  // AvatarImg: old app uploads are raw HEIC; it falls back to the initial.
  return (
    <AvatarImg src={person.avatarUrl} alt="" fallback={initial} className={`${box} shrink-0 rounded-full object-cover ring-2 ${ring}`} />
  );
}
