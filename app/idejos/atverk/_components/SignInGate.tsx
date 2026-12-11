import Link from "next/link";

/** Shown instead of the game to signed-out visitors and guests. */
export function SignInGate({ next }: { next: string }) {
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-(--nr-cream) px-6 text-center">
      <div className="max-w-sm">
        <p className="nr-overline text-(--nr-gold-strong)">Dovanų idėjos su DI</p>
        <h1 className="mt-2 font-(family-name:--font-heading) text-[34px] font-bold leading-tight text-(--nr-ink)">
          Atverk dovanas
        </h1>
        <p className="mt-3 text-[16px] leading-relaxed text-(--nr-muted)">
          Prisijunk, ir sudėsime šešias dovanų idėjas pagal norų sąrašą.
        </p>
        <Link
          href={`/prisijungti?next=${encodeURIComponent(next)}`}
          className="mt-8 inline-flex min-h-12 items-center rounded-full bg-(--nr-ink) px-7 text-[16px] font-semibold text-(--nr-cream)"
        >
          Prisijungti
        </Link>
      </div>
    </div>
  );
}
