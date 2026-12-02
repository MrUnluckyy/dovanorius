-- Move one guest's event seats to an account, by uid.
--
-- ss_merge_guest_seats finds guests by the email they typed when joining,
-- which never matches an account behind Sign in with Apple's private relay
-- address (2026-12-02: a guest in "Kalėdinis" signed in with Apple and the
-- seat stayed behind). The web now remembers which guest started a Google or
-- Apple sign-in (signed cookie, app/api/auth/guest-carry) and the callback
-- calls this with that uid. The seat-moving body is unchanged; it moved here
-- from ss_merge_guest_seats, which now calls it once per guest it finds.

create or replace function public.ss_merge_guest_uid(p_guest uuid, p_account uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_seat       record;
  v_guest_has  boolean;
  v_target_has boolean;
  v_target_in  boolean;
  v_moved      integer := 0;
begin
  if p_guest is null or p_account is null or p_guest = p_account then
    return 0;
  end if;

  for v_seat in
    select m.id, m.event_id from ss_members m where m.user_id = p_guest
  loop
    select exists (select 1 from ss_assignments a
                    where a.event_id = v_seat.event_id
                      and (a.giver = p_guest or a.receiver = p_guest))
      into v_guest_has;
    select exists (select 1 from ss_assignments a
                    where a.event_id = v_seat.event_id
                      and (a.giver = p_account or a.receiver = p_account))
      into v_target_has;
    select exists (select 1 from ss_members m
                    where m.event_id = v_seat.event_id and m.user_id = p_account)
      into v_target_in;

    if v_guest_has and v_target_has then
      raise warning 'ss_merge_guest_uid: both % and % are in the draw of event %',
        p_guest, p_account, v_seat.event_id;
      continue;
    end if;

    delete from ss_exclusions x
     where x.event_id = v_seat.event_id
       and (   (x.a = p_guest and x.b = p_account)
            or (x.b = p_guest and x.a = p_account)
            or (x.a = p_guest and exists (select 1 from ss_exclusions y
                                           where y.event_id = x.event_id
                                             and y.a = p_account and y.b = x.b))
            or (x.b = p_guest and exists (select 1 from ss_exclusions y
                                           where y.event_id = x.event_id
                                             and y.a = x.a and y.b = p_account)));
    update ss_exclusions set a = p_account
     where event_id = v_seat.event_id and a = p_guest;
    update ss_exclusions set b = p_account
     where event_id = v_seat.event_id and b = p_guest;

    update ss_assignments set giver = p_account
     where event_id = v_seat.event_id and giver = p_guest;
    update ss_assignments set receiver = p_account
     where event_id = v_seat.event_id and receiver = p_guest;

    update ss_group_items set claimed_by = p_account
     where event_id = v_seat.event_id and claimed_by = p_guest;
    update ss_group_items set created_by = p_account
     where event_id = v_seat.event_id and created_by = p_guest;

    update ss_event_invites set accepted_by = p_account
     where event_id = v_seat.event_id and accepted_by = p_guest;

    if v_target_in then
      delete from ss_members where id = v_seat.id;
    else
      update ss_members set user_id = p_account where id = v_seat.id;
    end if;

    update ss_invites set status = 'accepted'
     where event_id = v_seat.event_id and to_user = p_account and status = 'pending';

    v_moved := v_moved + 1;
  end loop;

  if not exists (select 1 from ss_members m where m.user_id = p_guest) then
    update notifications set user_id = p_account
     where user_id = p_guest and type like 'ss\_%';
  end if;

  return v_moved;
end;
$function$;

revoke all on function public.ss_merge_guest_uid(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ss_merge_guest_uid(uuid, uuid) to service_role;

create or replace function public.ss_merge_guest_seats(p_account uuid, p_email text)
returns integer
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_guest uuid;
  v_moved integer := 0;
begin
  if p_account is null or nullif(trim(coalesce(p_email, '')), '') is null then
    return 0;
  end if;
  for v_guest in
    select g from public.ss_guest_uids_for_email(p_email) g where g <> p_account
  loop
    v_moved := v_moved + public.ss_merge_guest_uid(v_guest, p_account);
  end loop;
  return v_moved;
end;
$function$;
