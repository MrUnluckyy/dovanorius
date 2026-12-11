import { createHash } from "node:crypto";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { supabaseAdmin } from "@/utils/supabase/admin";
import { claude } from "@/lib/anthropic/client";
import { cleanName, shopDisplayName } from "@/lib/discover/format";
import { shopHref } from "@/utils/affiliate/outHref";
import { GIFT_MODEL } from "./config";
import { usdCost } from "./cost";
import type { RevealAnswers, RevealIdea } from "@/app/idejos/atverk/_components/types";

/**
 * "Atverk dovanas": six gift ideas for someone, from the wishes the viewer can
 * see on their lists (or just a recipient type, "Mamai") plus three quick
 * answers. Two model calls:
 *
 *   1. plan:  wishes + answers → who this is (audience/gender) and 8-12 short
 *             catalog searches. Lithuanian, because product names are.
 *   2. pick:  ~60 retrieved products → exactly six, best LAST (the game's dark
 *             card), each with one Lithuanian sentence tying it to the wishes.
 *
 * Retrieval in between is plain SQL (search_products, which already enforces
 * giftable + in stock + the excluded-merchant rules), plus a handful of local
 * partner products so small shops get a fair chance at a card.
 *
 * Privacy: the caller passes only what the viewer's own RLS client returned.
 * Nothing here reads the board on its own.
 */

export const REVEAL_PICKS = 6;
const MIN_PICKS = 4;
const PER_QUERY = 6;
const MAX_CANDIDATES = 60;
const CACHE_DAYS = 7;
export const REVEAL_RUNS_PER_HOUR = 6;

export type RevealWish = { title: string; price: number | null };

export class RevealRateLimitError extends Error {
  constructor() {
    super("Too many gift reveals this hour");
    this.name = "RevealRateLimitError";
  }
}
export class RevealEmptyError extends Error {
  constructor() {
    super("Not enough matching products");
    this.name = "RevealEmptyError";
  }
}

const BUDGETS: Record<string, [number, number | null]> = {
  under20: [5, 20],
  b20to50: [20, 50],
  over50: [50, 300],
};
const OCCASION_LT: Record<string, string> = {
  christmas: "Kalėdos",
  birthday: "gimtadienis",
  any: "be ypatingos progos",
};
const STYLE_EN: Record<string, string> = {
  practical: "practical, something they will use every day",
  surprise: "surprising, something they would not think to buy themselves",
  cosy: "cosy and warm, something that makes home or evenings nicer",
};

const PlanSchema = z.object({
  audience: z.enum(["kid", "teen", "adult"]),
  gender: z.enum(["female", "male", "unknown"]),
  interests: z.array(z.string()),
  queries: z.array(z.string()),
});

const PicksSchema = z.object({
  picks: z.array(z.object({ product_id: z.string(), name: z.string(), reason: z.string() })),
});

const PLAN_SYSTEM = `You help a Lithuanian gift app find gifts for one person, using only the titles on their wish list (often Lithuanian), an optional "about" note (e.g. "Mamai" = for mum, or what they told their Secret Santa) and the giver's answers. When there are no wishes, work from "about" and the answers, and keep the searches broad and classic for that kind of person.

Return:
- audience: kid, teen or adult, judged from the wishes (toys, school things → kid/teen).
- gender: female, male, or unknown when the wishes don't make it clear. Never guess from nothing.
- interests: 3-8 short English phrases for the themes you see (e.g. "coffee", "running", "board games").
- queries: 8-12 SHORT Lithuanian catalog searches (1-3 words each, nominative, no brand unless a wish names one) for gifts that fit those themes but are NOT the wished items themselves: the giver can already buy those. Mix close matches with one or two adjacent ideas. Examples: "kavos malūnėlis", "termopuodelis", "stalo žaidimas", "sojų žvakė".`;

const PICK_SYSTEM = `You choose gifts for one person in a Lithuanian gift app. You get their wish list titles, the giver's answers (occasion, budget, style) and candidate products.

Choose exactly ${REVEAL_PICKS} different products, ordered so the BEST pick is LAST: the app reveals it last, as the top pick.

Rules:
- Only use product_id values from the candidates, and copy that candidate's name exactly into "name". Never invent products.
- Never pick an item that is already on the wish list or nearly identical to one.
- Variety: no two picks of the same kind (not two mugs, not two candles).
- Respect the audience and gender from the plan. When unsure about a gendered item, skip it.
- Prefer candidates marked local=true when they fit as well as the others.
- "reason": one short Lithuanian sentence (max ~110 characters) linking the gift to something concrete on the wish list, the "about" note, or the chosen style. Address the giver informally if at all. Do NOT use the person's name. Never say an item is handmade or made in Lithuania unless its name says so. No generic filler like "puiki dovana".`;

type Candidate = {
  id: string;
  product_name: string;
  brand_name: string | null;
  merchant_name: string | null;
  price: number | null;
  image_url: string | null;
  deep_link: string | null;
  partner_id: string | null;
  product_type: string | null;
  audience: string | null;
  gender: string | null;
};

const COLS =
  "id, product_name, brand_name, merchant_name, price, image_url, deep_link, partner_id, product_type, audience, gender";

function fold(v: string | null | undefined): string {
  return (v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function revealCacheKey(wishes: RevealWish[], about: string | null, answers: RevealAnswers): string {
  const titles = wishes.map((w) => fold(w.title)).sort();
  return createHash("sha256")
    .update(JSON.stringify({ titles, about, answers, v: 2 }))
    .digest("hex")
    .slice(0, 32);
}

export type RevealResult = { ideas: RevealIdea[]; fromCache: boolean; cost: number };

export async function getRevealIdeas(params: {
  viewerId: string;
  /** user:<uuid> | for:<recipient key> */
  subject: string;
  wishes: RevealWish[];
  /** Free text about the person when wishes are thin: "Mamai", Santa notes. */
  about?: string | null;
  answers: RevealAnswers;
}): Promise<RevealResult> {
  const { viewerId, subject, wishes, answers } = params;
  const about = params.about?.trim().slice(0, 400) || null;
  const cacheKey = revealCacheKey(wishes, about, answers);

  // Cache per viewer: two givers can see different lists of the same person.
  const { data: cached } = await supabaseAdmin
    .from("gift_reveal_runs")
    .select("ideas")
    .eq("viewer_id", viewerId)
    .eq("subject", subject)
    .eq("cache_key", cacheKey)
    .gt("created_at", new Date(Date.now() - CACHE_DAYS * 864e5).toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (cached) return { ideas: cached.ideas as RevealIdea[], fromCache: true, cost: 0 };

  const { count } = await supabaseAdmin
    .from("gift_reveal_runs")
    .select("id", { count: "exact", head: true })
    .eq("viewer_id", viewerId)
    .gt("created_at", new Date(Date.now() - 3600e3).toISOString());
  if ((count ?? 0) >= REVEAL_RUNS_PER_HOUR) throw new RevealRateLimitError();

  const [min, max] = BUDGETS[answers.budget ?? ""] ?? [5, null];
  const wishList = wishes.slice(0, 30).map((w) => w.title);
  const answersText = {
    occasion: OCCASION_LT[answers.occasion ?? ""] ?? "be ypatingos progos",
    budget_eur: max ? `${min}-${max}` : `${min}+`,
    style: STYLE_EN[answers.style ?? ""] ?? "any",
  };

  const client = claude();

  // 1. plan
  const planRes = await client.messages.parse({
    model: GIFT_MODEL,
    max_tokens: 600,
    thinking: { type: "disabled" },
    system: [{ type: "text", text: PLAN_SYSTEM, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: JSON.stringify({ wishes: wishList, about, answers: answersText }) }],
    output_config: { format: zodOutputFormat(PlanSchema) },
  });
  const plan = planRes.parsed_output;
  if (!plan) throw new Error("Reveal plan did not parse");

  // 2. retrieve
  const pool = await retrieve(plan, min, max);
  if (pool.length < MIN_PICKS) throw new RevealEmptyError();
  const byId = new Map(pool.map((c) => [c.id, c]));

  // 3. pick
  const pickRes = await client.messages.parse({
    model: GIFT_MODEL,
    max_tokens: 1200,
    thinking: { type: "disabled" },
    system: [{ type: "text", text: PICK_SYSTEM, cache_control: { type: "ephemeral" } }],
    messages: [
      {
        role: "user",
        content: JSON.stringify({
          wishes: wishList,
          about,
          answers: answersText,
          plan: { audience: plan.audience, gender: plan.gender, interests: plan.interests },
          candidates: pool.map((c) => ({
            id: c.id,
            name: c.product_name,
            brand: c.brand_name,
            price: c.price,
            type: c.product_type,
            local: c.partner_id != null,
          })),
        }),
      },
    ],
    output_config: { format: zodOutputFormat(PicksSchema) },
  });

  const seen = new Set<string>();
  const picks = (pickRes.parsed_output?.picks ?? []).filter((p) => {
    const c = byId.get(p.product_id);
    if (!c || seen.has(p.product_id)) return false;
    // Same guard as the persona curator: a pick whose echoed name isn't its
    // product's name carries another product's reason. Drop it.
    const want = fold(c.product_name);
    const got = fold(p.name);
    if (!got || !(want.startsWith(got.slice(0, 24)) || got.startsWith(want.slice(0, 24)))) return false;
    seen.add(p.product_id);
    return true;
  });
  if (picks.length < MIN_PICKS) throw new RevealEmptyError();

  // Keep the model's order, but make sure the LAST card is its last choice
  // even when a dropped pick shortened the list.
  const ideas: RevealIdea[] = picks.slice(-REVEAL_PICKS).map((p) => {
    const c = byId.get(p.product_id)!;
    return {
      id: c.id,
      title: cleanName(c.product_name, c.brand_name),
      brand: c.brand_name,
      price: c.price,
      shop: shopDisplayName(c.merchant_name ?? ""),
      imageUrl: c.image_url,
      reason: p.reason.trim(),
      local: c.partner_id != null,
      href: shopHref({ id: c.id, deepLink: c.deep_link! }),
    };
  });

  const cost = usdCost(GIFT_MODEL, planRes.usage) + usdCost(GIFT_MODEL, pickRes.usage);
  const { error } = await supabaseAdmin.from("gift_reveal_runs").insert({
    viewer_id: viewerId,
    subject,
    cache_key: cacheKey,
    ideas,
    model: GIFT_MODEL,
    cost_usd: Number(cost.toFixed(6)),
  });
  if (error) console.error("[gift-reveal] cache insert", error.message);

  return { ideas, fromCache: false, cost };
}

async function retrieve(
  plan: z.infer<typeof PlanSchema>,
  min: number,
  max: number | null
): Promise<Candidate[]> {
  const gender = plan.gender === "unknown" ? null : plan.gender;
  const fits = (c: Candidate) =>
    !!c.image_url &&
    !!c.deep_link &&
    (c.audience == null || c.audience === plan.audience) &&
    !(gender && c.gender && c.gender !== gender && c.gender !== "unisex");

  const queries = Array.from(new Set(plan.queries.map((q) => q.trim()).filter((q) => q.length >= 3))).slice(0, 12);
  const results = await Promise.all(
    queries.map(async (q) => {
      const { data, error } = await supabaseAdmin.rpc("search_products", {
        p_q: q,
        p_price_min: min,
        p_price_max: max,
        p_limit: PER_QUERY * 2,
        // 'fallback' skips log_search: these are the model's queries, not a
        // person's, and would pollute the search analytics.
        p_source: "fallback",
      });
      if (error) {
        console.warn("[gift-reveal] search", q, error.message);
        return [] as Candidate[];
      }
      return ((data ?? []) as Candidate[]).filter(fits).slice(0, PER_QUERY);
    })
  );

  // Local partners: a few of their best in-budget products for this audience,
  // so a small shop can win a card when it fits.
  let local = supabaseAdmin
    .from("inspo_products")
    .select(COLS)
    .not("partner_id", "is", null)
    .eq("in_stock", true)
    .eq("giftable", true)
    .eq("audience", plan.audience)
    .gte("price", min)
    .order("gift_score", { ascending: false, nullsFirst: false })
    .limit(10);
  if (max) local = local.lte("price", max);
  const { data: locals } = await local;

  // Round-robin across queries so one broad search can't fill the pool.
  const seen = new Set<string>();
  const out: Candidate[] = [];
  const lists = [...results, ((locals ?? []) as Candidate[]).filter(fits)];
  for (let i = 0; out.length < MAX_CANDIDATES && lists.some((l) => l[i]); i++) {
    for (const l of lists) {
      const c = l[i];
      if (c && !seen.has(c.id)) {
        seen.add(c.id);
        out.push(c);
      }
    }
  }
  return out.slice(0, MAX_CANDIDATES);
}
