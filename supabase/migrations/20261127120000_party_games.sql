-- Party games: a live TV + phones game night, on its own (not tied to an event).
--
-- One TV runs the show, everyone plays on their phone. A game night has a short
-- code (QR on the TV) and an owner, who must be a real account (anything that
-- creates or owns data must). Players are anyone with the code: an account or a
-- guest on an anonymous session, exactly like joining an event or a board.
--
-- State lives here, realtime is only a notification:
--   * party_sessions holds the show position (round/item/phase/deadline/state),
--     bumped `version` on every update; the owner's browser advances it with a
--     compare-and-swap on version (RLS: owner only).
--   * Players never write tables. They call party_join / party_submit, which
--     check membership, phase and deadline.
--   * Answers live in party_item_secrets (host only). Nothing secret is put in
--     party_sessions.state before the reveal or in any broadcast.
--   * Broadcast from Database on the private topic `party:{session_id}`:
--     `session` (every update), `players`, `submission` (no answer text).
--     Players and the owner may also send ephemeral client broadcasts on that
--     topic (race taps, drawing strokes, emoji reactions).

begin;

create extension if not exists fuzzystrmatch with schema extensions;

-- 5 letters without I/O (24^5 ≈ 8M codes); the app retries on the rare clash.
create or replace function public.party_gen_code()
returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '')
  from generate_series(1, 5);
$$;

create or replace function public.party_is_anonymous()
returns boolean language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);
$$;

-- ── Tables ───────────────────────────────────────────────────────────────────

create table public.party_sessions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default public.party_gen_code() check (code ~ '^[A-Z]{5}$'),
  owner_id uuid not null default auth.uid(),
  title text not null default '',
  year int not null default extract(year from now())::int,
  theme jsonb not null default '{"preset":"noriuto"}'::jsonb,
  settings jsonb not null default '{"avatar_mode":"either"}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'lobby', 'live', 'paused', 'finished')),
  round_idx int not null default -1,
  item_idx int not null default -1,
  phase text not null default 'lobby'
    check (phase in ('lobby', 'intro', 'answer', 'vote', 'reveal', 'scores', 'podium')),
  phase_started_at timestamptz,
  phase_deadline timestamptz,
  paused_remaining_ms int,
  state jsonb not null default '{}'::jsonb,
  version int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);
create index party_sessions_owner_idx on public.party_sessions (owner_id, created_at desc);

create table public.party_players (
  session_id uuid not null references public.party_sessions(id) on delete cascade,
  user_id uuid not null,
  display_name text not null check (char_length(display_name) between 1 and 24),
  avatar_kind text not null check (avatar_kind in ('emoji', 'photo')),
  avatar text not null,
  kicked boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (session_id, user_id)
);
create index party_players_user_idx on public.party_players (user_id);

create table public.party_rounds (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.party_sessions(id) on delete cascade,
  idx int not null,
  game text not null check (game in ('quiz', 'most_likely', 'bluff', 'draw', 'race', 'estimate', 'photo', 'emoji')),
  title text not null default '',
  config jsonb not null default '{}'::jsonb,
  unique (session_id, idx)
);

create table public.party_items (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.party_rounds(id) on delete cascade,
  idx int not null,
  content jsonb not null default '{}'::jsonb,
  unique (round_id, idx)
);

create table public.party_item_secrets (
  item_id uuid primary key references public.party_items(id) on delete cascade,
  secret jsonb not null default '{}'::jsonb
);

create table public.party_submissions (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.party_sessions(id) on delete cascade,
  item_id uuid not null references public.party_items(id) on delete cascade,
  user_id uuid not null,
  phase text not null check (phase in ('answer', 'vote')),
  attempt int not null default 1,
  payload jsonb not null,
  is_correct boolean,
  created_at timestamptz not null default clock_timestamp(),
  unique (item_id, user_id, phase, attempt)
);
create index party_submissions_session_idx on public.party_submissions (session_id);

create table public.party_scores (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.party_sessions(id) on delete cascade,
  round_id uuid references public.party_rounds(id) on delete cascade,
  item_id uuid references public.party_items(id) on delete cascade,
  user_id uuid not null,
  points int not null,
  reason text not null default 'answer',
  created_at timestamptz not null default now(),
  unique nulls not distinct (session_id, item_id, user_id, reason)
);
create index party_scores_session_user_idx on public.party_scores (session_id, user_id);

create or replace function public.party_bump_version()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end $$;
create trigger party_sessions_bump_version before update on public.party_sessions
  for each row execute function public.party_bump_version();

-- ── Helpers (SECURITY DEFINER so RLS policies don't recurse) ────────────────

create or replace function public.party_is_host(p_session uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.party_sessions where id = p_session and owner_id = auth.uid());
$$;

create or replace function public.party_is_player(p_session uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.party_players
    where session_id = p_session and user_id = auth.uid() and not kicked
  );
$$;

-- Who may watch a session (players list, scores, realtime): its owner and its players.
create or replace function public.party_can_see(p_session uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.party_is_host(p_session) or public.party_is_player(p_session);
$$;

-- lower + strip Lithuanian diacritics + keep only [a-z0-9]; mirrored in lib/party/scoring.ts
create or replace function public.party_norm(p text)
returns text language sql immutable set search_path = '' as $$
  select regexp_replace(
    translate(lower(coalesce(p, '')), 'ąčęėįšųūžäöüéèàáíóúñ', 'aceeisuuzaoueeaaioun'),
    '[^a-z0-9]+', '', 'g'
  );
$$;

-- typo-tolerant match against accepted answers
create or replace function public.party_matches_any(p_guess text, p_answers jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  g text := public.party_norm(p_guess);
  a text;
  tol int;
begin
  if g = '' then return false; end if;
  for a in select public.party_norm(x) from jsonb_array_elements_text(coalesce(p_answers, '[]'::jsonb)) x loop
    if a = '' then continue; end if;
    tol := case when length(a) >= 10 then 2 when length(a) >= 5 then 1 else 0 end;
    if g = a or extensions.levenshtein(left(g, 255), left(a, 255)) <= tol then
      return true;
    end if;
  end loop;
  return false;
end $$;

-- ── RLS ──────────────────────────────────────────────────────────────────────

alter table public.party_sessions enable row level security;
alter table public.party_players enable row level security;
alter table public.party_rounds enable row level security;
alter table public.party_items enable row level security;
alter table public.party_item_secrets enable row level security;
alter table public.party_submissions enable row level security;
alter table public.party_scores enable row level security;

-- owners run everything for their sessions; guests can't create one
create policy party_sessions_host on public.party_sessions for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and not public.party_is_anonymous());
create policy party_players_host on public.party_players for all to authenticated
  using (public.party_is_host(session_id)) with check (public.party_is_host(session_id));
create policy party_rounds_host on public.party_rounds for all to authenticated
  using (public.party_is_host(session_id)) with check (public.party_is_host(session_id));
create policy party_items_host on public.party_items for all to authenticated
  using (public.party_is_host((select r.session_id from public.party_rounds r where r.id = round_id)))
  with check (public.party_is_host((select r.session_id from public.party_rounds r where r.id = round_id)));
create policy party_item_secrets_host on public.party_item_secrets for all to authenticated
  using (public.party_is_host((select r.session_id from public.party_items i join public.party_rounds r on r.id = i.round_id where i.id = item_id)))
  with check (public.party_is_host((select r.session_id from public.party_items i join public.party_rounds r on r.id = i.round_id where i.id = item_id)));
create policy party_submissions_host on public.party_submissions for all to authenticated
  using (public.party_is_host(session_id)) with check (public.party_is_host(session_id));
create policy party_scores_host on public.party_scores for all to authenticated
  using (public.party_is_host(session_id)) with check (public.party_is_host(session_id));

-- players: read-only, and only what the show has reached
create policy party_sessions_player_read on public.party_sessions for select to authenticated
  using (public.party_is_player(id));
create policy party_players_player_read on public.party_players for select to authenticated
  using (public.party_can_see(session_id));
create policy party_rounds_player_read on public.party_rounds for select to authenticated
  using (public.party_can_see(session_id));
create policy party_items_player_read on public.party_items for select to authenticated
  using (exists (
    select 1 from public.party_rounds r
    join public.party_sessions s on s.id = r.session_id
    where r.id = round_id
      and public.party_is_player(s.id)
      and s.status in ('live', 'paused', 'finished')
      and (r.idx < s.round_idx or (r.idx = s.round_idx and idx <= s.item_idx) or s.status = 'finished')
  ));
create policy party_submissions_self_read on public.party_submissions for select to authenticated
  using (user_id = (select auth.uid()));
create policy party_scores_player_read on public.party_scores for select to authenticated
  using (public.party_can_see(session_id));

revoke all on public.party_sessions, public.party_players, public.party_rounds, public.party_items,
  public.party_item_secrets, public.party_submissions, public.party_scores from anon;
grant select, insert, update, delete on public.party_sessions, public.party_players, public.party_rounds,
  public.party_items, public.party_item_secrets, public.party_submissions, public.party_scores to authenticated;

-- ── Player RPCs ──────────────────────────────────────────────────────────────

create or replace function public.party_server_now()
returns timestamptz language sql stable set search_path = '' as $$ select now(); $$;

-- What the join screen shows before you're in (anyone with the code, even signed out).
create or replace function public.party_peek(p_code text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'code', s.code, 'title', s.title, 'year', s.year, 'theme', s.theme,
                            'avatar_mode', coalesce(s.settings ->> 'avatar_mode', 'either'), 'status', s.status)
  from public.party_sessions s
  where s.code = upper(trim(p_code)) and s.status <> 'draft';
$$;

-- Join (or re-join) a game night by its code. Guests call this on an anonymous session.
create or replace function public.party_join(p_code text, p_name text, p_avatar_kind text, p_avatar text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_s public.party_sessions;
  v_name text := left(trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), 24);
  v_mode text;
  v_kicked boolean;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into v_s from public.party_sessions where code = upper(trim(p_code));
  if not found or v_s.status = 'draft' then raise exception 'session_not_found'; end if;
  if v_s.status = 'finished' then raise exception 'session_finished'; end if;
  if v_name = '' then raise exception 'bad_name'; end if;
  v_mode := coalesce(v_s.settings ->> 'avatar_mode', 'either');
  if p_avatar_kind is null or p_avatar_kind not in ('emoji', 'photo')
     or (v_mode = 'emoji' and p_avatar_kind <> 'emoji')
     or (v_mode = 'photo' and p_avatar_kind <> 'photo')
     or p_avatar is null or char_length(p_avatar) > (case when p_avatar_kind = 'emoji' then 16 else 500 end) then
    raise exception 'bad_avatar';
  end if;

  select kicked into v_kicked from public.party_players where session_id = v_s.id and user_id = v_uid;
  if v_kicked then raise exception 'kicked'; end if;

  insert into public.party_players (session_id, user_id, display_name, avatar_kind, avatar)
  values (v_s.id, v_uid, v_name, p_avatar_kind, p_avatar)
  on conflict (session_id, user_id) do update
    set display_name = excluded.display_name, avatar_kind = excluded.avatar_kind, avatar = excluded.avatar;
  return jsonb_build_object('ok', true, 'session_id', v_s.id);
end $$;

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
      when v_round.game = 'quiz' then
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

-- The drawer of the current Sketch item gets their word.
create or replace function public.party_my_draw_word(p_item_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select sec.secret -> 'answers' ->> 0
  from public.party_items i
  join public.party_rounds r on r.id = i.round_id and r.game = 'draw'
  join public.party_sessions s on s.id = r.session_id
  join public.party_item_secrets sec on sec.item_id = i.id
  where i.id = p_item_id
    and s.status in ('live', 'paused')
    and r.idx = s.round_idx and i.idx = s.item_idx
    and (s.state ->> 'drawer_id')::uuid = auth.uid();
$$;

-- Leaderboard (RLS applies: owner and players).
create or replace function public.party_leaderboard(p_session uuid)
returns table (user_id uuid, display_name text, avatar_kind text, avatar text, points bigint, rank bigint)
language sql stable set search_path = '' as $$
  select p.user_id, p.display_name, p.avatar_kind, p.avatar,
         coalesce(sum(sc.points), 0) as points,
         rank() over (order by coalesce(sum(sc.points), 0) desc) as rank
  from public.party_players p
  left join public.party_scores sc on sc.session_id = p.session_id and sc.user_id = p.user_id
  where p.session_id = p_session and not p.kicked
  group by p.user_id, p.display_name, p.avatar_kind, p.avatar
  order by points desc, p.display_name;
$$;

-- Final results with a per-round breakdown (RLS applies).
create or replace function public.party_round_points(p_session uuid)
returns table (round_idx int, title text, game text, user_id uuid, points bigint)
language sql stable set search_path = '' as $$
  select r.idx, r.title, r.game, sc.user_id, sum(sc.points)
  from public.party_rounds r
  join public.party_scores sc on sc.round_id = r.id
  where r.session_id = p_session
  group by r.idx, r.title, r.game, sc.user_id;
$$;

-- ── Realtime ─────────────────────────────────────────────────────────────────

create or replace function public.party_broadcast()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'party_sessions' then
    perform realtime.send(to_jsonb(new) - 'owner_id' || jsonb_build_object('server_now', now()),
      'session', 'party:' || new.id::text, true);
  elsif tg_table_name = 'party_players' then
    perform realtime.send(to_jsonb(new), 'players', 'party:' || new.session_id::text, true);
  elsif tg_table_name = 'party_submissions' then
    perform realtime.send(
      jsonb_build_object('item_id', new.item_id, 'user_id', new.user_id, 'phase', new.phase,
                         'attempt', new.attempt, 'is_correct', new.is_correct, 'at', new.created_at),
      'submission', 'party:' || new.session_id::text, true);
  end if;
  return null;
end $$;

create trigger party_sessions_broadcast after update on public.party_sessions
  for each row execute function public.party_broadcast();
create trigger party_players_broadcast after insert or update on public.party_players
  for each row execute function public.party_broadcast();
create trigger party_submissions_broadcast after insert on public.party_submissions
  for each row execute function public.party_broadcast();

create or replace function public.party_can_use_topic(p_topic text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if p_topic is null or p_topic !~ '^party:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return public.party_can_see(substr(p_topic, 7)::uuid);
end $$;

-- Only matches `party:` topics; existing realtime policies are untouched.
create policy party_receive on realtime.messages for select to authenticated
  using (realtime.topic() like 'party:%' and public.party_can_use_topic(realtime.topic()));
create policy party_send on realtime.messages for insert to authenticated
  with check (realtime.topic() like 'party:%' and public.party_can_use_topic(realtime.topic()));

-- ── Storage: bucket `party` (public read, unguessable paths) ─────────────────
--   avatars/{uid}.*            own selfie avatar
--   uploads/{uid}/...          own Photo Hunt pictures
--   sessions/{session_id}/...  host assets (quiz images)
insert into storage.buckets (id, name, public) values ('party', 'party', true)
on conflict (id) do nothing;

create or replace function public.party_can_write_object(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_session uuid;
begin
  if p_name like 'avatars/' || auth.uid()::text || '.%' or p_name like 'uploads/' || auth.uid()::text || '/%' then
    return true;
  end if;
  if p_name ~ '^sessions/[0-9a-f-]{36}/' then
    v_session := substr(p_name, 10, 36)::uuid;
    return public.party_is_host(v_session);
  end if;
  return false;
end $$;

create policy party_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'party' and public.party_can_write_object(name));
create policy party_select on storage.objects for select to authenticated
  using (bucket_id = 'party' and public.party_can_write_object(name));
create policy party_update on storage.objects for update to authenticated
  using (bucket_id = 'party' and public.party_can_write_object(name))
  with check (bucket_id = 'party' and public.party_can_write_object(name));

-- ── Function privileges ──────────────────────────────────────────────────────
-- Postgres grants EXECUTE to PUBLIC by default; close everything, then open
-- exactly what the app calls (and what RLS policies evaluate).
revoke execute on function
  public.party_gen_code(), public.party_is_anonymous(),
  public.party_bump_version(), public.party_is_host(uuid),
  public.party_can_see(uuid), public.party_is_player(uuid), public.party_norm(text),
  public.party_matches_any(text, jsonb), public.party_server_now(), public.party_peek(text),
  public.party_join(text, text, text, text), public.party_submit(uuid, text, jsonb),
  public.party_my_draw_word(uuid), public.party_leaderboard(uuid), public.party_round_points(uuid),
  public.party_broadcast(), public.party_can_use_topic(text), public.party_can_write_object(text)
from public, anon;

grant execute on function
  public.party_gen_code(), public.party_is_anonymous(),
  public.party_is_host(uuid), public.party_can_see(uuid),
  public.party_is_player(uuid), public.party_norm(text), public.party_matches_any(text, jsonb),
  public.party_server_now(), public.party_peek(text), public.party_join(text, text, text, text),
  public.party_submit(uuid, text, jsonb), public.party_my_draw_word(uuid),
  public.party_leaderboard(uuid), public.party_round_points(uuid),
  public.party_can_use_topic(text), public.party_can_write_object(text)
to authenticated;
grant execute on function public.party_peek(text) to anon;

commit;
