"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/utils/supabase/client";
import { normalizeShopUrl } from "@/utils/affiliate/outHref";
import { advertiserOf } from "@/utils/affiliate/networkLink";
import { shopDisplayName } from "@/lib/discover/format";

const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

/**
 * Where a wish's link leads, as people should see it.
 *
 * A wish saved from Discover keeps the network's tracked link (that is what
 * earns the commission when /out opens it), so its host is
 * pdt.tradedoubler.com or awin1.com — not a shop anyone recognises.
 * TradeDoubler and CJ links carry the shop URL inside; Awin product links
 * (pclick.php) only name the programme, so its shop name comes from
 * affiliate_merchants (publicly readable for active merchants).
 */
function resolve(url: string | null): { label: string | null; awin: string | null } {
  const shopUrl = normalizeShopUrl(url);
  if (!shopUrl) return { label: null, awin: null };
  const net = advertiserOf(shopUrl);
  if (!net) return { label: hostOf(shopUrl), awin: null };
  if (net.targetUrl) {
    try {
      return { label: hostOf(net.targetUrl), awin: null };
    } catch {
      /* fall through */
    }
  }
  return { label: null, awin: net.network === "awin" ? net.advertiserId : null };
}

export function ShopLabel({ url }: { url: string | null }) {
  const { label, awin } = resolve(url);
  const { data: merchant } = useQuery({
    queryKey: ["affiliateMerchantName", "awin", awin],
    enabled: !!awin,
    staleTime: Infinity,
    queryFn: async () => {
      const { data } = await createClient()
        .from("affiliate_merchants")
        .select("name")
        .eq("network", "awin")
        .eq("network_advertiser_id", awin!)
        .maybeSingle();
      return data?.name ? shopDisplayName(data.name) : null;
    },
  });
  return <>{label ?? merchant ?? "-"}</>;
}
