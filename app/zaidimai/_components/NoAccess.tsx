import Link from "next/link";

/** A code that doesn't exist, isn't open yet, or isn't yours to run. Same screen either way. */
export function NotFound({ text, back }: { text: string; back: string }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-(--nr-cream) p-6 text-center">
      <div className="text-5xl">🤷</div>
      <p className="text-lg">{text}</p>
      <Link className="nr-btn nr-btn-dark" href="/zaidimai">{back}</Link>
    </main>
  );
}

export function HostOnly({ text, back, loginHref }: { text: string; back: string; loginHref?: string }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-(--nr-cream) p-6 text-center">
      <p className="text-lg">{text}</p>
      {loginHref && <Link className="nr-btn nr-btn-primary" href={loginHref}>→</Link>}
      <Link className="nr-btn nr-btn-dark" href="/zaidimai">{back}</Link>
    </main>
  );
}
