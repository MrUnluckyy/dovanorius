-- "Kas labiausiai tikėtina…": players may now vote for themselves (owning up is half
-- the fun, and it gives no edge: you score for voting with the majority, whoever you
-- pick). Photo votes still can't go to your own photo.
--
-- Only that one line of party_submit changes, so swap it in the live definition
-- instead of restating the whole function (and risking drift from it).
do $$
declare
  v_def text;
  v_old text := $q$if v_target = v_uid then raise exception 'self_vote'; end if;$q$;
  v_new text := $q$if v_target = v_uid and v_round.game = 'photo' then raise exception 'self_vote'; end if;$q$;
begin
  select pg_get_functiondef('public.party_submit(uuid,text,jsonb)'::regprocedure) into v_def;
  if position(v_old in v_def) = 0 then
    raise exception 'party_submit: self_vote line not found, function changed?';
  end if;
  execute replace(v_def, v_old, v_new);
end $$;
