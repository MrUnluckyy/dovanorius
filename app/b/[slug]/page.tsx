import { createClient } from "@/utils/supabase/server";
import { isRecipientSide } from "@/utils/boards/viewerSide";
import { BoardBar } from "@/app/lentos/[boardId]/components/BoardBar";
import { NavigationV2 } from "@/components/navigation/NavigationV2";

import { Metadata } from "next";
import { notFound } from "next/navigation";
import BreadCrumbsManual from "@/components/navigation/BreadCrumbsManual";
import { WishList } from "@/app/lentos/[boardId]/components/WishList";
import { BoardViewBeacon } from "@/components/boards/BoardViewBeacon";
import Footer from "@/components/footer/Footer";
import { GiftRevealEntry } from "@/components/boards/GiftRevealEntry";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const supabase = await createClient();
  const { data: board } = await supabase
    .from("boards")
    .select("id, name, is_public, created_at, slug, description")
    .eq("slug", slug)
    .eq("is_public", true)
    .single();

  if (!board) {
    return {
      title: "Noriuto - Lenta nerasta",
    };
  }

  return {
    title: board.name,
    description: "Mano norų lenta Noriuto platformoje",
    openGraph: {
      title: board.name,
      description: "Pažiūrėk mano Noriuto norų lentą 👇",
      url: `https://noriuto.lt/b/${board.slug}`,
      siteName: "Noriuto",
      images: [
        {
          url: "https://noriuto.lt/assets/meta/noriuto-meta.jpg",
          width: 1200,
          height: 630,
        },
      ],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: board.name,
      description: "Pažiūrėk mano Noriuto norų lentą 👇",
      images: "https://noriuto.lt/assets/meta/noriuto-meta.jpg",
    },
  };
}

export default async function SharedBoardView({
  params,
}: {
  params: Promise<{ slug: string; userId?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { slug, userId } = await params;

  const { data: board, error: bErr } = await supabase
    .from("boards")
    .select("id, name, owner_id, is_public, created_at, slug, description")
    // No is_public filter: RLS (boards_select_owner_member_or_public) already
    // returns public boards, the owner's and boards the viewer is a member of,
    // and nothing for anyone else (-> 404). Filtering on is_public 404'd a
    // collaborator opening a private board shared with them (2026-12-02,
    // Erikas on Rugilė's board, linked from her profile).
    .eq("slug", slug)
    .maybeSingle();

  if (!board || bErr) {
    notFound();
  }

  // A collaborator opening a board they co-own is NOT a gift-giver, however
  // they navigated here. Gating on the route alone showed them Reserve on their
  // own wishlist.
  const recipientSide = await isRecipientSide(
    supabase,
    board.id,
    board.owner_id,
    user?.id
  );

  return (
    <>
      <NavigationV2 user={user} />
      <main className="pb-20">
        <div className="max-w-[1440px] mx-auto min-h-screen px-4">
          <BreadCrumbsManual
            crumbs={[
              {
                label: "userBoards",
                href: `/zmones/${userId || board?.owner_id}`,
              },
              { label: "board", href: `/b/${board.slug}` },
            ]}
          />

          <div className="py-8 mb-10">
            <BoardBar userId={user?.id} boardId={board.id} inPublicView />
          </div>
          <BoardViewBeacon
            boardId={board.id}
            ownerId={board.owner_id}
            userId={user?.id}
            isGuest={user?.is_anonymous === true}
          />
          {!recipientSide && <GiftRevealEntry slug={board.slug} />}
          <WishList
            ownerId={board.owner_id}
            boardId={board.id}
            user={user}
            isPublic={!recipientSide}
            boardName={board.name}
          />
        </div>
      </main>
      <Footer />
    </>
  );
}
