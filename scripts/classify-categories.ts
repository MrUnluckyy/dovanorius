/**
 * Decide, once per shop category, whether its products are gifts.
 *
 *   pnpm tsx scripts/classify-categories.ts            # all unclassified
 *   pnpm tsx scripts/classify-categories.ts --limit 120
 *   pnpm tsx scripts/classify-categories.ts --dry-run  # print, write nothing
 *
 * Reads unclassified_categories() (biggest first, with sample product names),
 * asks Claude for gift / maybe / not_gift per category, stores the verdicts in
 * gift_category_verdicts and re-derives the affected products so a not_gift
 * category drops out of Discover at the next discover_products rebuild.
 * Admin overrides (decided_by = 'admin') are never overwritten.
 *
 * Runs weekly in the refresh-personas workflow (Workload Identity Federation,
 * no API key), so new categories from new feeds get judged without anyone
 * remembering to.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { GIFT_MODEL } from "../lib/gifts/config";

const BATCH = 60;

const VerdictsSchema = z.object({
  verdicts: z.array(
    z.object({
      i: z.number().int(),
      verdict: z.enum(["gift", "maybe", "not_gift"]),
      reason: z.string(),
    })
  ),
});

const SYSTEM = `You review shop categories for a Lithuanian gift-ideas site. People browse it to find a present for someone. For each category you get its name (often Lithuanian, sometimes a breadcrumb path), the shop, how many products it holds and a few product names from it.

Decide whether products in this category belong on a gift-ideas page:
- "gift": things people commonly give as presents (toys, cosmetics, perfume, kitchen gadgets, headphones, books, jewellery, games, sports gear, home decor, tools people enjoy as a hobby...).
- "not_gift": nobody gives these as a present. Spare and replacement parts, refills and consumables (filters, filter salt, cartridges, replacement brush heads, vacuum bags, nozzles, blades), chargers, cables, adapters and power supplies, car parts and car chemicals, building/renovation/plumbing/electrical supplies, cleaning products, light bulbs, batteries, hoses and fittings, medical and hygiene basics, groceries and bulk pet food, office consumables.
- "maybe": genuinely mixed or borderline (e.g. a category that holds both nice gadgets and plain accessories). Prefer gift or not_gift when the samples make it clear.

Judge what the products ARE, using the sample names, not only the category label. Write "reason" in English, under 12 words.`;

function makeClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are required");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

type Row = { category_name: string; merchant_name: string | null; product_count: number; sample: string[] };

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const limitArg = args.indexOf("--limit");
  const limit = limitArg >= 0 ? Number(args[limitArg + 1]) : Infinity;

  const supabase = makeClient();
  const anthropic = new Anthropic();
  let done = 0;
  const counts = { gift: 0, maybe: 0, not_gift: 0 };
  const seen = new Set<string>();

  while (done < limit) {
    const { data, error } = await supabase.rpc("unclassified_categories", {
      p_limit: Math.min(BATCH, limit - done),
    });
    if (error) throw new Error(`unclassified_categories: ${error.message}`);
    // In a dry run nothing is written, so the same page would come back forever.
    const rows = ((data ?? []) as Row[]).filter((r) => !seen.has(r.category_name));
    if (!rows.length) break;
    rows.forEach((r) => seen.add(r.category_name));

    const res = await anthropic.messages.parse({
      model: GIFT_MODEL,
      max_tokens: 8000,
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: JSON.stringify(
            rows.map((r, i) => ({
              i,
              category: r.category_name,
              shop: r.merchant_name,
              products: r.product_count,
              samples: r.sample,
            }))
          ),
        },
      ],
      output_config: { format: zodOutputFormat(VerdictsSchema) },
    });

    const verdicts = (res.parsed_output?.verdicts ?? []).filter((v) => rows[v.i]);
    const upserts = verdicts.map((v) => ({
      category_name: rows[v.i].category_name,
      verdict: v.verdict,
      reason: v.reason,
      decided_by: "llm",
      model: GIFT_MODEL,
      merchant_name: rows[v.i].merchant_name,
      product_count: rows[v.i].product_count,
      sample: rows[v.i].sample,
      decided_at: new Date().toISOString(),
    }));
    for (const u of upserts) {
      counts[u.verdict]++;
      if (dryRun || u.verdict !== "gift") {
        console.log(`${u.verdict.padEnd(8)} ${String(u.product_count).padStart(5)}  ${u.category_name}  — ${u.reason}`);
      }
    }

    if (!dryRun && upserts.length) {
      // unclassified_categories() only returns categories without a verdict,
      // so an admin decision can't be in this batch; ignoreDuplicates is the
      // second guard.
      const { error: upErr } = await supabase
        .from("gift_category_verdicts")
        .upsert(upserts, { onConflict: "category_name", ignoreDuplicates: true });
      if (upErr) throw new Error(`upsert: ${upErr.message}`);

      const notGift = upserts.filter((u) => u.verdict === "not_gift").map((u) => u.category_name);
      if (notGift.length) {
        let changed = 0;
        for (;;) {
          const { data: n, error: apErr } = await supabase.rpc("apply_category_verdicts", {
            p_categories: notGift,
            p_batch: 5000,
          });
          if (apErr) throw new Error(`apply_category_verdicts: ${apErr.message}`);
          changed += Number(n ?? 0);
          if (!n) break;
        }
        console.log(`  → ${changed} products marked not giftable`);
      }
    }

    // A batch the model answered only in part would otherwise loop forever.
    if (verdicts.length < rows.length) {
      console.warn(`model answered ${verdicts.length}/${rows.length}; the rest stay unclassified`);
      if (!verdicts.length) break;
    }
    done += rows.length;
  }

  console.log(`\n${done} categories: ${counts.gift} gift, ${counts.maybe} maybe, ${counts.not_gift} not_gift${dryRun ? " (dry run, nothing written)" : ""}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
