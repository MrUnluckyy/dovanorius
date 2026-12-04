-- Fix: players could not see most items.
--
-- In party_items_player_read the bare `idx` inside the EXISTS subquery bound to
-- party_rounds.idx (the round's position), not party_items.idx (the item's), so
-- the check read "round number <= current item number". Players saw nothing for
-- the first items of later rounds, never saw single-item rounds, and could read
-- items not yet asked in round 0. Qualify every outer column explicitly.

begin;

drop policy party_items_player_read on public.party_items;
create policy party_items_player_read on public.party_items for select to authenticated
  using (exists (
    select 1 from public.party_rounds r
    join public.party_sessions s on s.id = r.session_id
    where r.id = party_items.round_id
      and public.party_is_player(s.id)
      and s.status in ('live', 'paused', 'finished')
      and (
        r.idx < s.round_idx
        or (r.idx = s.round_idx and party_items.idx <= s.item_idx)
        or s.status = 'finished'
      )
  ));

commit;
