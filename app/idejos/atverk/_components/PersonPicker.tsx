"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { AvatarImg } from "@/components/AvatarImg";
import { LuArrowRight, LuGift, LuSparkles, LuX } from "react-icons/lu";

export type PickPerson = { id: string; name: string; avatarUrl: string | null; note: string | null };

/**
 * "Kam ieškai dovanos?": who the reveal game is for. Secret Santa matches
 * first (the giver HAS to buy something), then people they follow, then a
 * kind of person when there is no list at all.
 */
export function PersonPicker({
  santa,
  people,
  self,
  types,
}: {
  santa: PickPerson[];
  people: PickPerson[];
  self: string | null;
  types: { slug: string; label: string }[];
}) {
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
      <div className="mx-auto flex min-h-[100svh] w-full max-w-[560px] flex-col px-5 pb-10 pt-5">
        <div className="flex justify-end">
          <Link
            href="/idejos"
            aria-label="Uždaryti"
            className="-mr-2 grid h-11 w-11 place-items-center rounded-full text-(--nr-muted) hover:bg-(--nr-tile) hover:text-(--nr-ink)"
          >
            <LuX className="h-5 w-5" />
          </Link>
        </div>

        <motion.div {...rise(n++)}>
          <p className="nr-overline text-(--nr-gold-strong)">Atverk dovanas</p>
          <h1 className="mt-1 font-(family-name:--font-heading) text-[34px] font-bold leading-[1.05] tracking-tight text-(--nr-ink)">
            Kam ieškai dovanos?
          </h1>
          <p className="mt-2 text-[16px] text-(--nr-muted)">
            DI perskaitys norų sąrašą ir sudės šešias idėjas.
          </p>
        </motion.div>

        {santa.length > 0 && (
          <Section title="Tavo slaptasis draugas" rise={rise(n++)}>
            <div className="grid gap-2.5">
              {santa.map((p) => (
                <Link
                  key={`santa-${p.id}`}
                  href={`/idejos/atverk/zmogus/${p.id}`}
                  className="flex items-center gap-3 rounded-2xl bg-(--nr-ink) p-3 pr-4 text-(--nr-cream) transition-transform active:scale-[0.99]"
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
          <Section title="Žmonės, kuriuos seki" rise={rise(n++)}>
            <div className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-5">
              {people.map((p) => (
                <Link
                  key={p.id}
                  href={`/idejos/atverk/zmogus/${p.id}`}
                  className="group flex flex-col items-center gap-1.5 text-center"
                >
                  <Avatar person={p} size="md" />
                  <span className="w-full truncate text-[13px] font-medium text-(--nr-ink)">{p.name}</span>
                </Link>
              ))}
            </div>
          </Section>
        )}

        <Section title={santa.length || people.length ? "Kažkam kitam" : "Kam?"} rise={rise(n++)}>
          <div className="flex flex-wrap gap-2">
            {self && (
              <Chip href={`/idejos/atverk/zmogus/${self}`}>
                <LuSparkles className="h-4 w-4" /> Sau
              </Chip>
            )}
            {types.map((t) => (
              <Chip key={t.slug} href={`/idejos/atverk/kam/${t.slug}`}>
                {t.label}
              </Chip>
            ))}
          </div>
          {!santa.length && !people.length && (
            <p className="mt-4 flex items-start gap-2 text-[14px] leading-snug text-(--nr-muted)">
              <LuGift className="mt-0.5 h-4 w-4 shrink-0" />
              Sekamų žmonių norų sąrašai čia atsiras patys: tada idėjos bus pagal jų norus.
            </p>
          )}
        </Section>
      </div>
    </div>
  );
}

function Section({
  title,
  rise,
  children,
}: {
  title: string;
  rise: Record<string, unknown>;
  children: React.ReactNode;
}) {
  return (
    <motion.section className="mt-8" {...rise}>
      <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.12em] text-(--nr-gold-text)">{title}</h2>
      {children}
    </motion.section>
  );
}

function Chip({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-(--nr-border) bg-white px-4 text-[15px] font-semibold text-(--nr-ink) transition-colors hover:border-(--nr-ink)/40 active:bg-(--nr-yellow)"
    >
      {children}
    </Link>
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
