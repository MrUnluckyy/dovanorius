-- Secret Santa: the person who drew you never sees an empty page.
-- Shared by the web and the mobile app (same database).
--
-- 1. users_boards_with_previews also lists boards the VIEWER is a member of:
--    a private board shared with you by hand (Roberta, "Kalėdinis") now shows
--    on that person's profile for you, and still for nobody else.
-- 2. ss_my_recipient_wishes(event): how many wishes the giver can actually
--    see for the person they drew. "Has a public board" was not enough: an
--    empty "Mano norai" lit up the "view wish list" button.
-- 3. ss_request_wishes(event): the giver asks, anonymously, for wishes. Once a
--    day per giver and event; a notification (and a push via
--    notifications_send_push) goes to the receiver.

-- 1 ────────────────────────────────────────────────────────────────────────
create or replace function public.users_boards_with_previews(p_user_id uuid)
returns table(id uuid, name text, description text, slug text, is_owner boolean, item_count bigint, preview_images text[])
language sql
stable
security definer
set search_path = public
as $function$
select
  b.id,
  b.name,
  b.description,
  b.slug,
  (
    b.owner_id = auth.uid()
    or exists (
      select 1 from public.board_members bm2
       where bm2.board_id = b.id and bm2.user_id = auth.uid() and bm2.role = 'editor'
    )
  ) as is_owner,
  count(i.*)::bigint as item_count,
  coalesce(
    array(
      select i2.image_url
        from public.items i2
       where i2.board_id = b.id
         and i2.archived_at is null
         and i2.image_url is not null
         and i2.status in ('wanted', 'reserved')
       order by i2.created_at desc
       limit 3
    ),
    '{}'
  ) as preview_images
from public.boards b
left join public.items i
  on i.board_id = b.id
 and i.archived_at is null
 and i.status in ('wanted', 'reserved')
where
  (
    b.owner_id = p_user_id
    or (
      exists (
        select 1 from public.board_members bm
         where bm.board_id = b.id and bm.user_id = p_user_id and bm.role = 'editor'
      )
      and not exists (select 1 from public.managed_users mu where mu.user_id = b.owner_id)
    )
  )
  and (
    b.is_public = true
    -- Shared with the viewer by hand: visible to them, still to nobody else.
    or (auth.uid() is not null and public.is_board_member(b.id, auth.uid()))
  )
group by b.id;
$function$;

-- 2/3 ──────────────────────────────────────────────────────────────────────
create table if not exists public.ss_wish_requests (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.ss_events(id) on delete cascade,
  giver      uuid not null,
  receiver   uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists ss_wish_requests_lookup
  on public.ss_wish_requests (event_id, giver, created_at desc);
-- Who asked is the secret: only these functions read it.
alter table public.ss_wish_requests enable row level security;
revoke all on public.ss_wish_requests from anon, authenticated;

-- The wishes the CALLER (a giver) can see for the person they drew.
create or replace function public.ss_my_recipient_wishes(p_event_id uuid)
returns table(receiver uuid, wish_count integer, requested_at timestamptz)
language sql
stable
security definer
set search_path = public
as $function$
  select a.receiver,
         (select count(*)::int
            from items i
            join boards b on b.id = i.board_id
           where b.owner_id = a.receiver
             and i.archived_at is null
             and i.status in ('wanted', 'reserved')
             and (b.is_public or public.is_board_member(b.id, auth.uid()))),
         (select max(r.created_at) from ss_wish_requests r
           where r.event_id = p_event_id and r.giver = auth.uid())
    from ss_assignments a
   where a.event_id = p_event_id and a.giver = auth.uid()
$function$;

revoke all on function public.ss_my_recipient_wishes(uuid) from public, anon;
grant execute on function public.ss_my_recipient_wishes(uuid) to authenticated;

-- The giver asks the person they drew to add wishes. Anonymous: the
-- notification names the event, never the giver. {ok, already, receiver}.
create or replace function public.ss_request_wishes(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_uid      uuid := auth.uid();
  v_receiver uuid;
  v_event    record;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in');
  end if;

  select e.id, e.name, e.slug, e.type into v_event from ss_events e where e.id = p_event_id;
  if v_event.id is null or v_event.type <> 'secret_santa' then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  select a.receiver into v_receiver
    from ss_assignments a where a.event_id = p_event_id and a.giver = v_uid;
  if v_receiver is null then
    return jsonb_build_object('ok', false, 'error', 'no_assignment');
  end if;

  if exists (select 1 from ss_wish_requests r
              where r.event_id = p_event_id and r.giver = v_uid
                and r.created_at > now() - interval '24 hours') then
    return jsonb_build_object('ok', true, 'already', true, 'receiver', v_receiver);
  end if;

  insert into ss_wish_requests (event_id, giver, receiver) values (p_event_id, v_uid, v_receiver);
  insert into notifications (user_id, type, payload)
  values (v_receiver, 'ss_wish_request',
          jsonb_build_object('event_id', v_event.id, 'event_name', v_event.name, 'slug', v_event.slug));

  return jsonb_build_object('ok', true, 'already', false, 'receiver', v_receiver);
end;
$function$;

revoke all on function public.ss_request_wishes(uuid) from public, anon;
grant execute on function public.ss_request_wishes(uuid) to authenticated;

-- Push to the app for the new notification type (the rest unchanged).
create or replace function public.notifications_send_push()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_event text := nullif(new.payload->>'event_name', '');
  v_title text;
  v_body  text;
  v_data  jsonb;
  v_msgs  jsonb;
begin
  if new.user_id is null then
    return new;
  end if;

  case new.type
    when 'ss_invite' then
      v_title := 'Pakvietimas';
      v_body  := coalesce('Tave pakvietė į „' || v_event || '“', 'Gavai naują pakvietimą');
      v_data  := jsonb_build_object('kind', 'ss_invite', 'eventId', new.payload->>'event_id');
    when 'ss_drawn' then
      v_title := 'Vardai ištraukti!';
      v_body  := coalesce('Patikrink savo žaidėją renginyje „' || v_event || '“', 'Vardai ištraukti!');
      v_data  := jsonb_build_object('kind', 'ss_drawn', 'eventId', new.payload->>'event_id');
    when 'ss_wish_request' then
      v_title := 'Kalėdų senelis laukia tavo norų 🎁';
      v_body  := coalesce('Tas, kuris tave ištraukė renginyje „' || v_event || '“, dar nežino, ko norėtum. Pridėk norų!',
                          'Tavo Kalėdų senelis dar nežino, ko norėtum. Pridėk norų!');
      v_data  := jsonb_build_object('kind', 'ss_wish_request', 'eventId', new.payload->>'event_id');
    else
      return new;
  end case;

  select jsonb_agg(jsonb_build_object(
           'to',    t.expo_push_token,
           'title', v_title,
           'body',  v_body,
           'data',  v_data,
           'sound', 'default'
         ))
    into v_msgs
    from device_tokens t
   where t.user_id = new.user_id;

  if v_msgs is null then
    return new;
  end if;

  perform net.http_post(
    url     := 'https://exp.host/--/api/v2/push/send',
    body    := v_msgs,
    headers := jsonb_build_object('Content-Type', 'application/json')
  );
  return new;
exception when others then
  raise warning 'notifications_send_push failed for %: %', new.id, sqlerrm;
  return new;
end
$function$;
