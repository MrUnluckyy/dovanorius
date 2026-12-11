-- "Atverk dovanas": one row per paid model run of the gift reveal game.
-- Doubles as the answer cache (same board + same wishes + same answers within
-- CACHE_DAYS returns the stored picks, free) and as the per-viewer rate limit
-- (rows in the last hour = paid runs in the last hour).
--
-- Server-only: written and read with the service role after the API route has
-- checked, with the viewer's own RLS client, that they can see the board.
-- No policies on purpose: nobody reads this through PostgREST.
create table if not exists public.gift_reveal_runs (
  id          uuid primary key default gen_random_uuid(),
  viewer_id   uuid not null references auth.users(id) on delete cascade,
  board_id    uuid not null references public.boards(id) on delete cascade,
  cache_key   text not null,
  ideas       jsonb not null,
  model       text not null,
  cost_usd    numeric(10,6),
  created_at  timestamptz not null default now()
);

alter table public.gift_reveal_runs enable row level security;

create index if not exists gift_reveal_runs_cache_idx
  on public.gift_reveal_runs (board_id, cache_key, created_at desc);
create index if not exists gift_reveal_runs_viewer_idx
  on public.gift_reveal_runs (viewer_id, created_at desc);
