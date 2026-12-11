import Link from "next/link";
import { LuSparkles } from "react-icons/lu";

/**
 * Giver-side door into "Atverk dovanas" from a wish list. Rendered only when
 * the viewer is NOT the list's owner or collaborator.
 */
export function GiftRevealEntry({ slug }: { slug: string }) {
  return (
    <Link
      href={`/idejos/atverk/${slug}`}
      className="mb-6 flex items-center gap-3 rounded-2xl border border-(--nr-border) bg-(--nr-ink) px-4 py-3.5 text-(--nr-cream) transition-transform active:scale-[0.99] sm:max-w-md"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-(--nr-yellow) text-(--nr-ink)">
        <LuSparkles className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-[16px] font-semibold">Atverk dovanas</span>
        <span className="block text-[13px] text-(--nr-cream)/70">
          Šešios DI idėjos pagal šį norų sąrašą
        </span>
      </span>
    </Link>
  );
}
