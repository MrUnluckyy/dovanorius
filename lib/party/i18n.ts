"use client";

import { useMessages } from "next-intl";
import type en from "@/messages/en.json";

/** The `Party` namespace of messages/*.json, used as a plain object (d.key, d.games[kind].name). */
export type T = (typeof en)["Party"];

export function usePartyT(): T {
  return (useMessages() as unknown as { Party: T }).Party;
}

export function errorText(d: T, err: unknown): string {
  const msg = err instanceof Error ? err.message
    : typeof err === "object" && err && "message" in err ? String((err as { message: unknown }).message)
    : String(err);
  const errors = d.errors as Record<string, string>;
  const code = Object.keys(errors).find((k) => msg.includes(k));
  return errors[code ?? "generic"];
}
