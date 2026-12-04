-- Fix: bluff votes rejected as bad_payload.
--
-- Opening the bluff vote wrote the options' authorship to party_item_secrets and
-- then moved the session to `vote` with a compare-and-swap on version — two
-- separate writes. When the TV's auto-advance and the host's "next" ran at the
-- same moment, both built options with different random ids, both wrote the
-- secret (last one wins) and only one won the swap, so the options on screen
-- could belong to the loser's secret and every vote failed. Now one function
-- does both, and only the caller that wins the version check writes anything.

begin;

create or replace function public.party_host_open_vote(
  p_session uuid, p_version int, p_item uuid, p_state jsonb, p_secret jsonb,
  p_started_at timestamptz, p_deadline timestamptz
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_updated int;
begin
  if not public.party_is_host(p_session) then raise exception 'not_host'; end if;
  if not exists (
    select 1 from public.party_items i join public.party_rounds r on r.id = i.round_id
    where i.id = p_item and r.session_id = p_session
  ) then
    raise exception 'bad_item';
  end if;

  update public.party_sessions
     set phase = 'vote', state = p_state, phase_started_at = p_started_at, phase_deadline = p_deadline
   where id = p_session and version = p_version and phase = 'answer';
  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    return false; -- someone else moved the show first: change nothing
  end if;

  update public.party_item_secrets set secret = p_secret where item_id = p_item;
  return true;
end $$;

revoke execute on function public.party_host_open_vote(uuid, int, uuid, jsonb, jsonb, timestamptz, timestamptz) from public, anon;
grant execute on function public.party_host_open_vote(uuid, int, uuid, jsonb, jsonb, timestamptz, timestamptz) to authenticated;

commit;
