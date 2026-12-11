"use client";

import { useQuery } from "@tanstack/react-query";

/** Whether this visitor may play "Atverk dovanas" (admin-only trial gate). */
export function useRevealEnabled(): boolean {
  const { data } = useQuery({
    queryKey: ["gift-reveal-enabled"],
    queryFn: async () => {
      const res = await fetch("/api/gift-reveal");
      return res.ok ? ((await res.json()) as { enabled: boolean }) : { enabled: false };
    },
    staleTime: 10 * 60e3,
  });
  return !!data?.enabled;
}
