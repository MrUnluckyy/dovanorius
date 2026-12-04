-- "Name that tune" (song): like the quiz, but the TV plays a clip (YouTube link
-- or an uploaded audio file) and players pick the song from 2-4 options.
-- Answers are checked exactly like quiz answers (payload {choice}).

begin;

alter table public.party_rounds drop constraint party_rounds_game_check;
alter table public.party_rounds add constraint party_rounds_game_check
  check (game in ('quiz', 'most_likely', 'bluff', 'draw', 'race', 'estimate', 'photo', 'emoji', 'song'));

-- Submit an answer / vote / guess for the current item.
create or replace function public.party_submit(p_item_id uuid, p_phase text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_s public.party_sessions;
  v_round public.party_rounds;
  v_item public.party_items;
  v_secret jsonb;
  v_prev int;
  v_correct boolean;
  v_target uuid;
  v_option jsonb;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into v_item from public.party_items where id = p_item_id;
  if not found then raise exception 'item_not_found'; end if;
  select * into v_round from public.party_rounds where id = v_item.round_id;
  -- share lock: the host's phase change waits for in-flight submits
  select * into v_s from public.party_sessions where id = v_round.session_id for share;

  if not exists (select 1 from public.party_players where session_id = v_s.id and user_id = v_uid and not kicked) then
    raise exception 'not_player';
  end if;
  if v_s.status <> 'live' then raise exception 'not_live'; end if;
  if v_round.idx <> v_s.round_idx or v_item.idx <> v_s.item_idx then raise exception 'not_current'; end if;
  if p_phase is distinct from v_s.phase or p_phase not in ('answer', 'vote') then raise exception 'phase_closed'; end if;
  if v_s.phase_deadline is not null and now() > v_s.phase_deadline + interval '1.5 seconds' then
    raise exception 'too_late';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' or length(p_payload::text) > 4000 then
    raise exception 'bad_payload';
  end if;

  select count(*) into v_prev from public.party_submissions
  where item_id = p_item_id and user_id = v_uid and phase = p_phase;
  select secret into v_secret from public.party_item_secrets where item_id = p_item_id;

  if v_round.game in ('emoji', 'draw') and p_phase = 'answer' then
    -- guess until right
    if exists (select 1 from public.party_submissions where item_id = p_item_id and user_id = v_uid and is_correct) then
      raise exception 'already_correct';
    end if;
    if v_round.game = 'draw' and (v_s.state ->> 'drawer_id')::uuid = v_uid then raise exception 'is_drawer'; end if;
    if v_prev >= 40 then raise exception 'too_many_attempts'; end if;
    if jsonb_typeof(p_payload -> 'text') is distinct from 'string' or char_length(p_payload ->> 'text') > 80 then
      raise exception 'bad_payload';
    end if;
    v_correct := public.party_matches_any(p_payload ->> 'text', v_secret -> 'answers');
  else
    if v_prev > 0 then raise exception 'already_submitted'; end if;
    case
      when v_round.game in ('quiz', 'song') then
        if jsonb_typeof(p_payload -> 'choice') is distinct from 'number' then raise exception 'bad_payload'; end if;
        v_correct := (p_payload ->> 'choice')::int = (v_secret ->> 'correct')::int;

      when v_round.game = 'race' then
        if jsonb_typeof(p_payload -> 'taps') is distinct from 'number' then raise exception 'bad_payload'; end if;

      when v_round.game = 'estimate' then
        if jsonb_typeof(p_payload -> 'value') is distinct from 'number' then raise exception 'bad_payload'; end if;

      when v_round.game = 'bluff' and p_phase = 'answer' then
        if jsonb_typeof(p_payload -> 'text') is distinct from 'string'
           or char_length(trim(p_payload ->> 'text')) not between 1 and 80 then
          raise exception 'bad_payload';
        end if;
        if public.party_matches_any(p_payload ->> 'text',
             coalesce(v_secret -> 'answers', '[]'::jsonb) || jsonb_build_array(v_secret ->> 'answer')) then
          return jsonb_build_object('ok', false, 'reason', 'matches_truth');
        end if;

      when v_round.game = 'bluff' and p_phase = 'vote' then
        -- authorship lives in the secret, so the public options don't reveal the truth
        select o into v_option from jsonb_array_elements(coalesce(v_secret -> 'options', '[]'::jsonb)) o
        where o ->> 'id' = p_payload ->> 'option_id';
        if v_option is null then raise exception 'bad_payload'; end if;
        if coalesce(v_option -> 'authors', '[]'::jsonb) ? v_uid::text then raise exception 'own_option'; end if;

      when (v_round.game = 'most_likely' and p_phase = 'answer') or (v_round.game = 'photo' and p_phase = 'vote') then
        begin
          v_target := (p_payload ->> 'user_id')::uuid;
        exception when others then
          raise exception 'bad_payload';
        end;
        if v_target is null then raise exception 'bad_payload'; end if;
        if v_target = v_uid then raise exception 'self_vote'; end if;
        if not exists (select 1 from public.party_players where session_id = v_s.id and user_id = v_target and not kicked) then
          raise exception 'bad_payload';
        end if;

      when v_round.game = 'photo' and p_phase = 'answer' then
        if jsonb_typeof(p_payload -> 'path') is distinct from 'string'
           or (p_payload ->> 'path') not like 'uploads/' || v_uid::text || '/%' then
          raise exception 'bad_payload';
        end if;

      else
        raise exception 'phase_closed';
    end case;
  end if;

  insert into public.party_submissions (session_id, item_id, user_id, phase, attempt, payload, is_correct)
  values (v_s.id, p_item_id, v_uid, p_phase, v_prev + 1, p_payload, v_correct);

  -- quiz correctness is revealed by the host; guess games answer immediately
  return jsonb_build_object('ok', true,
    'is_correct', case when v_round.game in ('emoji', 'draw') then v_correct end);
end $$;

commit;
