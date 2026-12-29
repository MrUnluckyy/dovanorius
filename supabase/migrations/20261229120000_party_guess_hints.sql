-- Emoji / drawing guesses: a wrong guess now says how wrong it was.
--   'close'   – a few letters off (just past the typo tolerance)
--   'partial' – part of it is right: one of the words, or a piece of a longer answer
--   null      – not close
-- The answer itself never leaves the server; only the hint does.

create or replace function public.party_guess_hint(p_guess text, p_answers jsonb)
returns text language plpgsql immutable set search_path = '' as $$
declare
  g text := public.party_norm(p_guess);
  a_raw text;
  a text;
  tol int;
  d int;
  gw text;
  aw text;
  wtol int;
  partial boolean := false;
begin
  if char_length(g) < 3 then return null; end if;
  for a_raw in select x from jsonb_array_elements_text(coalesce(p_answers, '[]'::jsonb)) x loop
    a := public.party_norm(a_raw);
    if char_length(a) < 3 then continue; end if;
    tol := case when length(a) >= 10 then 2 when length(a) >= 5 then 1 else 0 end;
    d := extensions.levenshtein(left(g, 255), left(a, 255));
    -- a couple of letters past what counts as right (about a quarter of the word)
    if d <= greatest(tol + 2, length(a) / 4) then return 'close'; end if;
    -- a piece of the answer ("sniego" for "sniego senis"), or the answer plus extra words
    if (char_length(g) >= 4 and position(g in a) > 0) or position(a in g) > 0 then
      partial := true;
    end if;
    -- one whole word right (with a typo's slack)
    if not partial then
      for gw in select public.party_norm(w) from regexp_split_to_table(coalesce(p_guess, ''), '\s+') w loop
        continue when char_length(gw) < 3;
        for aw in select public.party_norm(w) from regexp_split_to_table(a_raw, '\s+') w loop
          continue when char_length(aw) < 3;
          wtol := 0;
          if length(aw) >= 6 then wtol := 1; end if;
          if extensions.levenshtein(gw, aw) <= wtol then
            partial := true;
          end if;
        end loop;
      end loop;
    end if;
  end loop;
  return case when partial then 'partial' end;
end $$;

-- Only the closing return of party_submit changes, so swap it in the live definition
-- instead of restating the whole function (see 20261219120000).
do $$
declare
  v_def text;
  v_old text := $q$'is_correct', case when v_round.game in ('emoji', 'draw') then v_correct end);$q$;
  v_new text := $q$'is_correct', case when v_round.game in ('emoji', 'draw') then v_correct end,
    'hint', case when v_round.game in ('emoji', 'draw') and not v_correct
                 then public.party_guess_hint(p_payload ->> 'text', v_secret -> 'answers') end);$q$;
begin
  select pg_get_functiondef('public.party_submit(uuid,text,jsonb)'::regprocedure) into v_def;
  if position(v_old in v_def) = 0 then
    raise exception 'party_submit: return line not found, function changed?';
  end if;
  execute replace(v_def, v_old, v_new);
end $$;
