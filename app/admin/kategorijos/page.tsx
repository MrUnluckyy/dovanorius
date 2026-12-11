import Link from "next/link";
import { supabaseAdmin } from "@/utils/supabase/admin";
import { requireAdmin } from "@/app/admin/_lib/requireAdmin";
import { setCategoryVerdict } from "./actions";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "not_gift", label: "Ne dovanos" },
  { key: "maybe", label: "Abejotinos" },
  { key: "gift", label: "Dovanos" },
] as const;

const LABEL: Record<string, string> = { gift: "Dovana", maybe: "Abejotina", not_gift: "Ne dovana" };

type Verdict = {
  category_name: string;
  verdict: string;
  reason: string | null;
  decided_by: string;
  merchant_name: string | null;
  product_count: number | null;
  sample: string[] | null;
};

/**
 * Shop categories judged gift / maybe / not a gift (weekly, by Claude; see
 * scripts/classify-categories.ts). A not_gift category's products never reach
 * Discover. Any verdict can be overruled here, and an overruled one is never
 * re-judged by the classifier.
 */
export default async function AdminCategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ v?: string }>;
}) {
  await requireAdmin();
  const { v } = await searchParams;
  const tab = TABS.find((t) => t.key === v)?.key ?? "not_gift";

  const [{ data, error }, { data: all }] = await Promise.all([
    supabaseAdmin
      .from("gift_category_verdicts")
      .select("category_name, verdict, reason, decided_by, merchant_name, product_count, sample")
      .eq("verdict", tab)
      .order("product_count", { ascending: false, nullsFirst: false })
      .limit(500),
    supabaseAdmin.from("gift_category_verdicts").select("verdict"),
  ]);
  if (error) return <p className="text-error">Nepavyko įkelti: {error.message}</p>;

  const count = (k: string) => (all ?? []).filter((r) => r.verdict === k).length;
  const rows = (data ?? []) as Verdict[];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Kategorijos</h1>
        <p className="text-sm text-base-content/70">
          Ar parduotuvės kategorijos prekės tinka dovanoms. „Ne dovana“ kategorijų prekės Idėjose
          nerodomos. Pakeitimai matomi po nakties atnaujinimo.
        </p>
      </div>

      <div role="tablist" className="tabs tabs-boxed w-fit">
        {TABS.map((t) => (
          <Link
            key={t.key}
            role="tab"
            href={`/admin/kategorijos?v=${t.key}`}
            className={`tab ${t.key === tab ? "tab-active" : ""}`}
          >
            {t.label} ({count(t.key)})
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-base-content/70">Kol kas tuščia.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="table table-sm">
            <thead>
              <tr>
                <th>Kategorija</th>
                <th className="text-right">Prekių</th>
                <th>Kodėl</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.category_name}>
                  <td className="max-w-md align-top">
                    <div className="font-medium">{r.category_name}</div>
                    <div className="text-xs text-base-content/60">
                      {r.merchant_name}
                      {r.decided_by === "admin" && <span className="badge badge-ghost badge-xs ml-2">rankinis</span>}
                    </div>
                    {r.sample?.length ? (
                      <div className="mt-1 text-xs text-base-content/60">{r.sample.join(" · ")}</div>
                    ) : null}
                  </td>
                  <td className="text-right align-top tabular-nums">{r.product_count ?? "–"}</td>
                  <td className="max-w-xs align-top text-xs text-base-content/70">{r.reason}</td>
                  <td className="align-top">
                    <div className="flex gap-1">
                      {TABS.filter((t) => t.key !== tab).map((t) => (
                        <form key={t.key} action={setCategoryVerdict}>
                          <input type="hidden" name="category" value={r.category_name} />
                          <input type="hidden" name="verdict" value={t.key} />
                          <button className="btn btn-ghost btn-xs whitespace-nowrap">→ {LABEL[t.key]}</button>
                        </form>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
