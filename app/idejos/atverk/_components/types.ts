/** One AI gift pick as the reveal game shows it. */
export type RevealIdea = {
  id: string;
  title: string;
  brand: string | null;
  price: number | null;
  shop: string;
  imageUrl: string | null;
  /** One sentence tying the gift to the person. */
  reason: string;
  /** Direct partner (small Lithuanian shop). */
  local: boolean;
  /** Tracked shop link (/out…), or null in the preview. */
  href?: string | null;
};

export type RevealAnswers = {
  occasion: string | null;
  budget: string | null;
  style: string | null;
};
