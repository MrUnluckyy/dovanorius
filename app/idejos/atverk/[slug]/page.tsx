import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { isAccountUser } from "@/utils/auth/account";
import { isRecipientSide } from "@/utils/boards/viewerSide";
import { RevealClient } from "./RevealClient";

export const metadata: Metadata = {
  title: "NoriuTo - Atverk dovanas",
  robots: { index: false },
};

/**
 * "Atverk dovanas" for one wish list: /idejos/atverk/<board code>.
 * Everything is read with the viewer's own client, so the game sees exactly
 * what the board page would show them.
 */
export default async function GiftRevealPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!isAccountUser(user)) {
    return <SignIn next={`/idejos/atverk/${slug}`} />;
  }

  const { data: board } = await supabase
    .from("boards")
    .select("id, owner_id, slug")
    .eq("slug", slug)
    .maybeSingle();
  if (!board) notFound();

  // Ideas for your own list make no sense: send the owner back to it.
  if (await isRecipientSide(supabase, board.id, board.owner_id, user.id)) {
    redirect(`/b/${board.slug}`);
  }

  const [{ data: owner }, { data: items }] = await Promise.all([
    supabase.from("profiles").select("display_name, avatar_url").eq("id", board.owner_id).maybeSingle(),
    supabase.rpc("get_board_items", { p_board_id: board.id }),
  ]);
  const wishTitles = ((items ?? []) as { title?: string | null }[])
    .map((i) => i.title?.trim())
    .filter((t): t is string => !!t);

  return (
    <RevealClient
      slug={board.slug}
      recipient={{ name: owner?.display_name?.split(" ")[0] || "Draugas", avatarUrl: owner?.avatar_url ?? null }}
      wishTitles={wishTitles}
    />
  );
}

function SignIn({ next }: { next: string }) {
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-(--nr-cream) px-6 text-center">
      <div className="max-w-sm">
        <p className="nr-overline text-(--nr-gold-strong)">Dovanų idėjos su DI</p>
        <h1 className="mt-2 font-(family-name:--font-heading) text-[34px] font-bold leading-tight text-(--nr-ink)">
          Atverk dovanas
        </h1>
        <p className="mt-3 text-[16px] leading-relaxed text-(--nr-muted)">
          Prisijunk, ir sudėsime šešias idėjas pagal norų sąrašą.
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
