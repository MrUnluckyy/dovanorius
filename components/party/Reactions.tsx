"use client";

import { useEffect, useState } from "react";
import type { Live } from "@/lib/party/live";
import { SKIN_LIST, skinOf } from "@/lib/party/theme";

/** every theme's set: a phone that hasn't seen a theme change yet still gets its reaction shown */
const KNOWN = new Set(SKIN_LIST.flatMap((s) => s.reactions));

export function ReactionBar({ live, me }: { live: Live; me?: string | null }) {
  const [cool, setCool] = useState(false);
  return (
    <div className="flex justify-center gap-2">
      {skinOf(live.event?.theme).reactions.map((e) => (
        <button key={e} disabled={cool} className="rounded-full bg-white/10 px-3 py-2 text-2xl active:scale-90 disabled:opacity-50"
          onClick={() => {
            live.send("react", { e, p: me });
            setCool(true);
            setTimeout(() => setCool(false), 700);
          }}>{e}</button>
      ))}
    </div>
  );
}

/** Emoji floating up the TV when phones react. */
export function ReactionLayer({ live }: { live: Live }) {
  const [items, setItems] = useState<{ id: number; e: string; left: number }[]>([]);
  useEffect(() => live.on("react", (m) => {
    const e = String(m.e);
    if (!KNOWN.has(e)) return;
    const id = Math.random();
    setItems((cur) => [...cur.slice(-30), { id, e, left: 5 + Math.random() * 90 }]);
    setTimeout(() => setItems((cur) => cur.filter((x) => x.id !== id)), 3300);
  }), [live]);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {items.map((x) => <span key={x.id} className="pg-float-up absolute bottom-0 text-6xl" style={{ left: `${x.left}%` }}>{x.e}</span>)}
    </div>
  );
}
