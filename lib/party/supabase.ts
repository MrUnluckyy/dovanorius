"use client";

import { createClient } from "@/utils/supabase/client";

type Client = ReturnType<typeof createClient>;
let client: Client | undefined;

/** One browser client for the whole game (realtime channel + queries share it). RLS governs everything. */
export function sb(): Client {
  client ??= createClient();
  return client;
}

/** Public URL for a file in the `party` bucket; full URLs (e.g. profile avatars, the preview's inline images) pass through. */
export function publicUrl(path: string): string {
  if (/^(https?:\/\/|data:image\/)/.test(path)) return path;
  return sb().storage.from("party").getPublicUrl(path).data.publicUrl;
}
