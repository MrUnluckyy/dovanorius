-- Category-level "is this a gift?" verdicts (2026-12-11).
--
-- is_giftable() was a hand-written keyword list, and plenty slipped through:
-- 124 power banks under "atsarginiai maitinimo saltiniai", toothbrush heads,
-- water-filter cartridges, laptop chargers, garden-machine parts, car
-- chemicals, vacuum bags. Product titles are noisy; shop category names are
-- not, so the judgement is made once per category (by Claude, in
-- scripts/classify-categories.ts) and stored here. An admin can overrule any
-- verdict in /admin/kategorijos, and the script never touches those.
--
-- verdict:
--   gift      fine
--   maybe     mixed or borderline; kept, listed for review
--   not_gift  every product in the category is treated as not giftable

create table if not exists public.gift_category_verdicts (
  category_name text primary key,
  verdict text not null check (verdict in ('gift', 'maybe', 'not_gift')),
  reason text,
  decided_by text not null default 'llm' check (decided_by in ('llm', 'admin')),
  model text,
  merchant_name text,
  product_count integer,
  sample text[],
  decided_at timestamptz not null default now()
);
alter table public.gift_category_verdicts enable row level security;
-- Readable by anyone: is_giftable() runs inside the derive trigger as whoever
-- writes the product, and a hidden verdict would silently not apply. Writes
-- stay service-role only (no write policy).
create policy "anyone can read gift category verdicts"
  on public.gift_category_verdicts for select using (true);
create index if not exists gift_category_verdicts_not_gift
  on public.gift_category_verdicts (category_name) where verdict = 'not_gift';

-- STABLE now (was IMMUTABLE): it reads the verdicts table. It is only called
-- from the inspo_products derive trigger, never from an index or generated
-- column, so the volatility change is safe.
create or replace function public.is_giftable(p_category text, p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select not (coalesce(p_category,'') || ' ' || coalesce(p_name,'') ~* (
       '(padang|automobilin[ei] kilim|auto prek|autoprek|autoreikmen|tepal|variklio alyv|akumuliator|'
    || 'baldai|baldas|spinta|komod|sofa|fotelis|lova|čiužin|ciuzin|lentyn|'
    || 'kilimai|kilimėl|kilimel|patalyn|antklod|pagalv[ėe]|užuolaid|uzuolaid|rolet|karniz|'
    || 'santechnik|apdail|statyb|radiator|vamzd|maišytuv|maisytuv|grindu dangos|'
    || 'dažai klijai|dazai klijai|tvoros vartu|glaist|cement|izoliacij|'
    || 'buitine chemij|valymo priemon|skalbimo milt|'
    || 'liemenėl|liemenel|kelnaitė|kelnaite|apatin|trumpik|bikini|maudym|tanga|glaustinuk|string|'
    || 'sauskeln|servetėl|servetel|tampon|įklot|iklot|intymios higienos|'
    || 'atsargin[ėe] dal|filtras|'
    || 'eksploatacin|rašalo kaset|rasalo kaset|kasetė rašal|kasete rasal|kasetė lazerin|kasete lazerin|toneris|tonerio|'
    || 'šildytuv|sildytuv|ventiliator|konvektor|'
    || 'maršrutizator|marsrutizator|tinklo įrang|tinklo irang|\mrouter\M|\mmodem|'
    || 'card reader|kortelių skaitytuv|korteliu skaitytuv|navigacijos kortel|endoskop|'
    || 'garų valytuv|garu valytuv|siurblio maiš|siurblio mais|namu technika > priedai|namų technika > priedai)'))
    and not public.is_age_restricted(p_category, p_name, null)
    and not exists (
      select 1 from public.gift_category_verdicts v
       where v.category_name = p_category and v.verdict = 'not_gift');
$function$;

-- Categories that have in-stock network products and no verdict yet, biggest
-- first, with a few product names so the classifier sees what is inside.
-- Direct partners are left out: their categories are shop-specific labels
-- ("2026aw", "MAILEG") that say nothing, and partners are vetted by hand.
create or replace function public.unclassified_categories(p_limit integer default 60)
returns table (category_name text, merchant_name text, product_count integer, sample text[])
language sql
stable
security definer
set search_path to 'public'
as $$
  with c as (
    select p.category_name, min(p.merchant_name) as merchant_name, count(*)::int as n
      from inspo_products p
     where p.in_stock and p.partner_id is null and p.category_name is not null
       and not exists (select 1 from gift_category_verdicts v where v.category_name = p.category_name)
     group by p.category_name
     order by count(*) desc
     limit greatest(coalesce(p_limit, 60), 1)
  )
  select c.category_name, c.merchant_name, c.n,
         array(select left(p.product_name, 90) from inspo_products p
                where p.category_name = c.category_name and p.in_stock
                order by p.gift_score desc nulls last, p.id limit 4)
    from c
   order by c.n desc;
$$;
revoke all on function public.unclassified_categories(integer) from public, anon, authenticated;

-- Re-derive the products of the given categories so a new or changed verdict
-- takes effect (the derive trigger recomputes giftable). Only rows whose
-- giftable would actually change are touched; batched, call until 0.
create or replace function public.apply_category_verdicts(p_categories text[], p_batch integer default 5000)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  n integer;
begin
  update inspo_products set giftable = giftable
   where id in (
     select p.id from inspo_products p
      where p.category_name = any(p_categories)
        and p.giftable is distinct from public.is_giftable(p.category_name, p.product_name)
      limit greatest(coalesce(p_batch, 5000), 1));
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.apply_category_verdicts(text[], integer) from public, anon, authenticated;
