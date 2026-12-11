-- The reveal game moved off single boards (2026-12-11): it now starts from
-- /idejos or the dashboard and is about a PERSON (all their lists the viewer
-- can see) or a recipient type ("Mamai"). `subject` names it:
--   user:<uuid> | for:<recipient key>
-- board_id stays for old rows only.
alter table public.gift_reveal_runs add column if not exists subject text;
alter table public.gift_reveal_runs alter column board_id drop not null;
update public.gift_reveal_runs set subject = 'board:' || board_id where subject is null;
alter table public.gift_reveal_runs alter column subject set not null;
drop index if exists public.gift_reveal_runs_cache_idx;
create index if not exists gift_reveal_runs_subject_idx
  on public.gift_reveal_runs (viewer_id, subject, cache_key, created_at desc);
