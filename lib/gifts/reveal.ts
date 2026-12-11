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
 * "Atverk dovanas": gift ideas from someone's wishes, as a reveal game.
 *
 *   self:  your own lists, no questions, 9 cards (inspiration for yourself);
 *   other: a person's lists you can open + 3 answers, 6 cards (buying for them).
 *
 * Two model calls:
 *   1. plan:  wishes (+ answers) → audience/gender and 8-12 short Lithuanian
 *             catalog searches for things AROUND the wishes.
 *   2. pick:  ~60 retrieved candidates, numbered 0..n → the picks, best LAST
 *             (the game's dark card), each with one Lithuanian reason.
 *
 * Candidates are numbered rather than sent with their ids: product ids are
 * long ("awin:…", "partner:<uuid>") and the first live runs (2026-12-11) lost
 * picks to ids the model copied imperfectly. Retrieval in between is plain SQL
 * (search_products: giftable + in stock + excluded shops) plus a few local
 * partner products.
 *
 * Privacy: the caller passes only what the viewer's own RLS client returned.
 */

export type RevealMode = "self" | "other";
export const REVEAL_PICKS: Record<RevealMode, number> = { self: 9, other: 6 };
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
  constructor(public stage: string) {
    super(`Not enough matching products (${stage})`);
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
  picks: z.array(z.object({ n: z.number().int(), reason: z.string() })),
});

const PLAN_SYSTEM = `You help a Lithuanian gift app find gift ideas for one person from the titles on their wish list (often Lithuanian), an optional "about" note (what they told their Secret Santa) and, when someone else is buying, the giver's answers.

Return:
- audience: kid, teen or adult, judged from the wishes (toys, school things → kid/teen).
- gender: female, male, or unknown when the wishes don't make it clear. Never guess from nothing.
- interests: 3-8 short English phrases for the themes you see (e.g. "coffee", "running", "board games").
- queries: 8-12 SHORT Lithuanian catalog searches (1-3 words each, nominative, no brand unless a wish names one) for things that fit those themes but are NOT the wished items themselves. Mix close matches with two or three adjacent ideas. Examples: "kavos malūnėlis", "termopuodelis", "stalo žaidimas", "sojų žvakė".`;

function pickSystem(mode: RevealMode, count: number) {
  const who =
    mode === "self"
      ? `The person is looking for ideas for THEMSELVES: things they'd enjoy that fit what they already wish for. Write reasons to them ("tau", informal).`
      : `Someone is choosing a gift for this person. Write reasons to the giver, about the person, without using the person's name.`;
  return `You choose gift ideas for one person in a Lithuanian gift app. You get their wish list titles, maybe an "about" note and the giver's answers, the plan (audience, gender, interests) and numbered candidate products.

${who}

Choose exactly ${count} different candidates by their number "n", ordered so the BEST pick is LAST: the app reveals it last, as the top pick. If fewer candidates truly fit, return fewer.

Rules:
- Only use numbers from the candidate list.
- Never pick an item that is already on the wish list or nearly identical to one.
- Variety: no two picks of the same kind (not two mugs, not two candles).
- Respect the audience and gender. When unsure about a gendered item, skip it.
- Prefer candidates marked local=true when they fit as well as the others.
- "reason": one short Lithuanian sentence (max ~110 characters) linking THAT product to something concrete on the wish list, the "about" note, or the chosen style. Never say an item is handmade or made in Lithuania unless its name says so. No generic filler like "puiki dovana".`;
}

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

function cacheKeyOf(mode: RevealMode, wishes: RevealWish[], about: string | null, answers: RevealAnswers | null) {
  const titles = wishes.map((w) => fold(w.title)).sort();
  return createHash("sha256")
    .update(JSON.stringify({ mode, titles, about, answers, v: 3 }))
    .digest("hex")
    .slice(0, 32);
}

/** For yourself there is no budget question: follow the prices you wish for. */
function selfBudget(wishes: RevealWish[]): [number, number | null] {
  const prices = wishes
    .map((w) => w.price)
    .filter((p): p is number => typeof p === "number" && p > 0)
    .sort((a, b) => a - b);
  if (prices.length < 3) return [5, 150];
  const p80 = prices[Math.floor(prices.length * 0.8)];
  return [5, Math.min(500, Math.max(40, Math.round(p80 * 1.3)))];
}

export type RevealResult = { ideas: RevealIdea[]; fromCache: boolean; cost: number };

export async function getRevealIdeas(params: {
  viewerId: string;
  mode: RevealMode;
  /** user:<uuid> */
  subject: string;
  wishes: RevealWish[];
  /** What they told their Secret Santa, if the viewer is their giver. */
  about?: string | null;
  /** null for self mode. */
  answers: RevealAnswers | null;
}): Promise<RevealResult> {
  const { viewerId, mode, subject, wishes, answers } = params;
  const about = params.about?.trim().slice(0, 400) || null;
  const count = REVEAL_PICKS[mode];
  const cacheKey = cacheKeyOf(mode, wishes, about, answers);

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

  const { count: recent } = await supabaseAdmin
    .from("gift_reveal_runs")
    .select("id", { count: "exact", head: true })
    .eq("viewer_id", viewerId)
    .gt("created_at", new Date(Date.now() - 3600e3).toISOString());
  if ((recent ?? 0) >= REVEAL_RUNS_PER_HOUR) throw new RevealRateLimitError();

  const [min, max] = answers ? (BUDGETS[answers.budget ?? ""] ?? [5, null]) : selfBudget(wishes);
  const wishList = wishes.slice(0, 40).map((w) => w.title);
  const answersText = answers
    ? {
        occasion: OCCASION_LT[answers.occasion ?? ""] ?? "be ypatingos progos",
        budget_eur: max ? `${min}-${max}` : `${min}+`,
        style: STYLE_EN[answers.style ?? ""] ?? "any",
      }
    : null;

  const client = claude();
  const t0 = Date.now();

  // 1. plan
  const planRes = await client.messages.parse({
    model: GIFT_MODEL,
    max_tokens: 600,
    thinking: { type: "disabled" },
    system: [{ type: "text", text: PLAN_SYSTEM, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: JSON.stringify({ for: mode, wishes: wishList, about, answers: answersText }) }],
    output_config: { format: zodOutputFormat(PlanSchema) },
  });
  const plan = planRes.parsed_output;
  if (!plan) throw new Error(`Reveal plan did not parse (stop: ${planRes.stop_reason})`);

  // 2. retrieve
  const pool = await retrieve(plan, min, max);
  console.info(
    `[gift-reveal] plan ${Date.now() - t0} ms · ${plan.audience}/${plan.gender} · queries: ${plan.queries.join(" | ")} · pool ${pool.length}`
  );
  if (pool.length < 4) throw new RevealEmptyError("pool");

  // 3. pick
  const pickRes = await client.messages.parse({
    model: GIFT_MODEL,
    max_tokens: 1600,
    thinking: { type: "disabled" },
    system: [{ type: "text", text: pickSystem(mode, count), cache_control: { type: "ephemeral" } }],
    messages: [
      {
        role: "user",
        content: JSON.stringify({
          wishes: wishList,
          about,
          answers: answersText,
          plan: { audience: plan.audience, gender: plan.gender, interests: plan.interests },
          candidates: pool.map((c, n) => ({
            n,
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

  const raw = pickRes.parsed_output?.picks ?? [];
  const seen = new Set<number>();
  const picks = raw.filter((p) => {
    if (!pool[p.n] || seen.has(p.n) || !p.reason?.trim()) return false;
    seen.add(p.n);
    return true;
  });
  console.info(
    `[gift-reveal] pick ${Date.now() - t0} ms · model returned ${raw.length}, kept ${picks.length} · stop ${pickRes.stop_reason}`
  );
  if (picks.length < 4) throw new RevealEmptyError("picks");

  // The model's order, but the LAST card must be its last choice even when the
  // list was cut to `count`.
  const ideas: RevealIdea[] = picks.slice(-count).map((p) => {
    const c = pool[p.n];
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

/**
 * Which catalogue audiences suit the person. The catalogue has almost no
 * "teen" rows (3 of 65k on 2026-12-11: the classifier files teen things under
 * adult or kid), so a teen must also get adult products. The first v2 run
 * judged a teen and filtered all 120 search hits away.
 */
const AUDIENCES: Record<"kid" | "teen" | "adult", string[]> = {
  kid: ["kid", "teen"],
  teen: ["teen", "adult"],
  adult: ["adult", "teen"],
};
const MIN_POOL = 12;

async function retrieve(plan: z.infer<typeof PlanSchema>, min: number, max: number | null): Promise<Candidate[]> {
  const gender = plan.gender === "unknown" ? null : plan.gender;
  const audiences = AUDIENCES[plan.audience];
  const usable = (c: Candidate) =>
    !!c.image_url && !!c.deep_link && !(gender && c.gender && c.gender !== gender && c.gender !== "unisex");
  const fits = (c: Candidate) => usable(c) && (c.audience == null || audiences.includes(c.audience));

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
      return (data ?? []) as Candidate[];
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
    .in("audience", audiences)
    .gte("price", min)
    .order("gift_score", { ascending: false, nullsFirst: false })
    .limit(10);
  if (max) local = local.lte("price", max);
  const { data: locals } = await local;

  const pool = interleave([...results, (locals ?? []) as Candidate[]], fits);
  if (pool.length >= MIN_POOL) return pool;
  // Too strict for this catalogue: keep the gender screen, drop the audience
  // one. The pick step still sees the plan's audience and judges by name.
  console.warn(`[gift-reveal] pool ${pool.length} with audience ${audiences.join("/")}: relaxing`);
  return interleave([...results, (locals ?? []) as Candidate[]], usable);
}

/** Round-robin across queries so one broad search can't fill the pool. */
function interleave(lists: Candidate[][], keep: (c: Candidate) => boolean): Candidate[] {
  const filtered = lists.map((l) => l.filter(keep).slice(0, PER_QUERY));
  const seen = new Set<string>();
  const out: Candidate[] = [];
  for (let i = 0; out.length < MAX_CANDIDATES && filtered.some((l) => l[i]); i++) {
    for (const l of filtered) {
      const c = l[i];
      if (c && !seen.has(c.id)) {
        seen.add(c.id);
        out.push(c);
      }
    }
  }
  return out.slice(0, MAX_CANDIDATES);
}
