-- Party games: drawn characters instead of emoji avatars, one per player.
--
-- * avatar_kind 'character': avatar is a character id from components/party/characters.tsx
--   ('fox', 'snowman', …). Old 'emoji' rows keep working; new joins send 'character'.
--   settings.avatar_mode 'emoji' keeps its name and now means "characters only".
-- * A character is taken once per game night: a partial unique index, so two phones
--   picking the same one at the same moment can't both win. Kicked players free theirs.
-- * party_peek lists the characters other players hold, so the join screen can grey them out.
-- Additive: the code before this migration (emoji joins) keeps working against it.

alter table public.party_players drop constraint if exists party_players_avatar_kind_check;
alter table public.party_players
  add constraint party_players_avatar_kind_check check (avatar_kind in ('emoji', 'photo', 'character'));

create unique index if not exists party_players_character_uniq
  on public.party_players (session_id, avatar)
  where avatar_kind = 'character' and not kicked;

create or replace function public.party_peek(p_code text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'code', s.code, 'title', s.title, 'year', s.year, 'theme', s.theme,
                            'avatar_mode', coalesce(s.settings ->> 'avatar_mode', 'either'), 'status', s.status,
                            'taken', coalesce((
                              select jsonb_agg(p.avatar order by p.joined_at)
                              from public.party_players p
                              where p.session_id = s.id and p.avatar_kind = 'character' and not p.kicked
                                and p.user_id is distinct from auth.uid()
                            ), '[]'::jsonb))
  from public.party_sessions s
  where s.code = upper(trim(p_code)) and s.status <> 'draft';
$$;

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
  if p_avatar_kind is null or p_avatar_kind not in ('emoji', 'photo', 'character')
     or (v_mode = 'emoji' and p_avatar_kind = 'photo')
     or (v_mode = 'photo' and p_avatar_kind <> 'photo')
     or p_avatar is null
     or char_length(p_avatar) > (case when p_avatar_kind = 'photo' then 500 else 16 end)
     or (p_avatar_kind = 'character' and p_avatar !~ '^[a-z][a-z0-9_]{0,15}$') then
    raise exception 'bad_avatar';
  end if;

  select kicked into v_kicked from public.party_players where session_id = v_s.id and user_id = v_uid;
  if v_kicked then raise exception 'kicked'; end if;

  begin
    insert into public.party_players (session_id, user_id, display_name, avatar_kind, avatar)
    values (v_s.id, v_uid, v_name, p_avatar_kind, p_avatar)
    on conflict (session_id, user_id) do update
      set display_name = excluded.display_name, avatar_kind = excluded.avatar_kind, avatar = excluded.avatar;
  exception when unique_violation then
    raise exception 'avatar_taken';
  end;
  return jsonb_build_object('ok', true, 'session_id', v_s.id);
end $$;
