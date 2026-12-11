-- Local-first catalogue (2026-12-11).
--
-- 1. Drop the big fashion feeds that fill the catalogue but never earn.
--    Modivo, About You and Eavalyne were ~184k of ~258k shown products (72%)
--    and had made zero affiliate sales; they are also why "mamai"/"draugei"
--    grids looked like "moteriai". The list lives in a table, so a merchant can
--    be added or removed later without a migration.
-- 2. Local (direct partner) products alternate with network products in each
--    category until the locals run out; search gets a mild boost too. Partners
--    get an audience + main-category setting so their products land where
--    they belong.
-- 3. A "Iš Lietuvos kūrėjų" collection that only draws from direct partners.

-- ---------------------------------------------------------------------------
-- 1. Excluded merchants
-- ---------------------------------------------------------------------------
create table if not exists public.catalog_excluded_merchants (
  merchant_name text primary key,
  reason text,
  created_at timestamptz not null default now()
);
-- Read by the importer (service key) and by SECURITY DEFINER functions only.
alter table public.catalog_excluded_merchants enable row level security;

insert into public.catalog_excluded_merchants (merchant_name, reason) values
  ('Modivo LT',    'fashion feed, 0 sales by 2026-12-11; crowded out gift categories'),
  ('About You LT', 'fashion feed, 0 sales by 2026-12-11; crowded out gift categories'),
  ('Eavalyne LT',  'fashion feed, 0 sales by 2026-12-11; crowded out gift categories')
on conflict (merchant_name) do nothing;

create or replace function public.is_excluded_merchant(p_merchant text)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (select 1 from catalog_excluded_merchants where merchant_name = p_merchant);
$$;

-- The derive trigger (redefined in 2a below) refuses new rows from an
-- excluded network merchant, the same way it refuses age-restricted goods:
-- whichever importer runs, nothing lands. Direct partners are never blocked.

-- Deletes existing rows of excluded merchants in bounded batches (call until it
-- returns 0). Batched because inspo_products carries a trigram GIN index and
-- persona_products / inspo_corrections cascade from it: one 184k-row DELETE
-- would blow the statement timeout.
create or replace function public.purge_excluded_merchants(p_batch integer default 5000)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  n integer;
begin
  delete from inspo_products
   where id in (
     select p.id from inspo_products p
      where p.partner_id is null
        and p.merchant_name in (select merchant_name from catalog_excluded_merchants)
      limit greatest(coalesce(p_batch, 5000), 1)
   );
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.purge_excluded_merchants(integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Local-first ordering of the browse table
-- ---------------------------------------------------------------------------
-- Same as before except:
--   * excluded merchants are filtered out (belt and braces next to the purge);
--   * inside each product_type, locals and network products are numbered
--     separately (per audience too, so adult pages are not queued behind
--     the kids' shops) and take alternate rounds (local 1, 3, 5…; network
--     2, 4, 6…): every category gives local shops every other slot until its
--     locals run out. Positions pair the rounds up ((rnd + 1) / 2) and, inside
--     a round, put each category's local next to its network product, with
--     the category order shuffled per round (md5) so it isn't alphabetical.
--     Previewed on prod data 2026-12-11 (page one = 24): a strict 2:1 put
--     24/24 locals there, mostly kids' items; this gives 12/24 overall, 10/24
--     on adult pages, 12/24 on kids' pages, alternating.
create or replace function public.discover_products_load()
returns integer
language plpgsql
security definer
set search_path to 'public'
set work_mem to '96MB'
set lock_timeout to '30s'
as $function$
declare
  n integer;
  cur char(1);
  t text;
begin
  perform pg_advisory_xact_lock(hashtext('rebuild_discover_products'));
  select active into cur from discover_products_state where only_row for update;
  t := 'discover_products_' || case when cur = 'a' then 'b' else 'a' end;

  execute format('truncate public.%I', t);
  execute format('drop index if exists public.%I, public.%I, public.%I, public.%I, public.%I, public.%I, public.%I',
    t || '_pos', t || '_type_pos', t || '_brand_pos', t || '_merchant_pos', t || '_price', t || '_discount', t || '_age_type_pos');

  execute format($q$
    insert into public.%I
      (id, product_name, brand_name, merchant_name, partner_id, price, rrp,
       discount_pct, image_url, deep_link, product_type, gender, audience, season,
       gift_score, pos, round)
    with base as (
      select p.*,
             coalesce(nullif(p.dedupe_key, ''), public.product_dedupe_key(p.brand_name, p.product_name), p.id) as dkey
        from public.inspo_products p
       where p.in_stock
         and p.giftable
         and p.image_url is not null
         and p.deep_link is not null
         and p.price >= 10
         and (p.partner_id is not null
              or p.merchant_name not in (select merchant_name from public.catalog_excluded_merchants))
    ),
    dedup as (
      select b.*, row_number() over (partition by dkey order by price, gift_score desc nulls last, id) as dup_rank
        from base b
    ),
    by_brand as (
      select d.*,
             row_number() over (
               partition by product_type, lower(coalesce(brand_name, ''))
               order by gift_score desc nulls last, sort_key, id) as brand_rank,
             row_number() over (
               partition by product_type, coalesce(category_name, '')
               order by gift_score desc nulls last, sort_key, id) as cat_rank
        from dedup d
       where dup_rank = 1
    ),
    by_type as (
      select b.*,
             ((2 * row_number() over (
                    partition by product_type, audience, (partner_id is not null)
                    order by greatest(brand_rank, cat_rank), gift_score desc nulls last, sort_key, id)
               - case when partner_id is not null then 1 else 0 end)
              * case when product_type = 'other' then 4 else 1 end)::int as rnd
        from by_brand b
    )
    select id, product_name, brand_name, merchant_name, partner_id, price, rrp,
           discount_pct, image_url, deep_link, product_type, gender, audience, season,
           gift_score,
           row_number() over (
             order by (rnd + 1) / 2,
                      md5(product_type || coalesce(audience, '') || ((rnd + 1) / 2)::text),
                      (partner_id is null),
                      gift_score desc nulls last, sort_key, id)::int,
           rnd
      from by_type
  $q$, t);
  get diagnostics n = row_count;

  update discover_products_state
     set building = case when cur = 'a' then 'b' else 'a' end, building_rows = n
   where only_row;
  return n;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 2a. Partner catalogue defaults (audience + main category)
-- ---------------------------------------------------------------------------
-- A small shop's own categories are often useless for classification: My Name
-- Is Leo's are "2026aw", "MAILEG", "Boy", "furniture", so 822 of its ~1.5k
-- products landed in "other" and most were tagged adult although it sells to
-- children. Le kuku and Bibado likewise. With local-first ordering those would
-- lead the adult pages.
--
-- Two per-partner settings, edited in /admin/partners:
--   catalog_audience      kid | teen | adult, or null = classify per product.
--                         When set it wins for every product of the shop.
--   catalog_product_type  used only where a product would otherwise be
--                         "other": a kids' boutique still has real clothing
--                         and shoes, which keep their own type.
alter table public.partners
  add column if not exists catalog_audience text
    check (catalog_audience in ('kid', 'teen', 'adult')),
  add column if not exists catalog_product_type text
    check (catalog_product_type in ('beauty', 'clothing', 'shoes', 'bag', 'accessory',
      'home', 'tech', 'toys', 'tools', 'sport', 'kitchen', 'garden', 'pets'));

-- SECURITY DEFINER: the derive trigger runs as whoever writes the product
-- (partner sync, the projection trigger, the importer), and partners has RLS.
create or replace function public.partner_catalog_defaults(p_partner uuid)
returns table (audience text, product_type text)
language sql
stable
security definer
set search_path to 'public'
as $$
  select catalog_audience, catalog_product_type from partners where id = p_partner;
$$;

create or replace function public.inspo_products_derive()
returns trigger
language plpgsql
as $function$
declare
  v_aud text;
  v_type text;
begin
  if coalesce(current_setting('app.skip_derive', true), '') = 'on' then
    return new;
  end if;

  if tg_op = 'INSERT'
     and public.is_age_restricted(new.category_name, new.product_name, new.brand_name) then
    return null;
  end if;

  if tg_op = 'INSERT' and new.partner_id is null
     and public.is_excluded_merchant(new.merchant_name) then
    return null;
  end if;

  if new.partner_id is not null then
    select d.audience, d.product_type into v_aud, v_type
      from public.partner_catalog_defaults(new.partner_id) d;
  end if;

  new.product_type := public.classify_product_type(
    new.category_name, new.product_name, new.merchant_name);
  if new.product_type = 'other' and v_type is not null then
    new.product_type := v_type;
  end if;
  new.giftable     := public.is_giftable(new.category_name, new.product_name);

  new.audience := coalesce(v_aud, public.classify_audience(
    new.category_name, new.product_name, new.merchant_name, new.suitable_for));

  if new.audience in ('kid', 'teen') and new.gender is null then
    new.gender := public.classify_kid_gender(new.category_name, new.product_name);
  end if;

  new.search_norm := lower(public.nr_unaccent(
    concat_ws(' ', new.product_name, new.brand_name, new.category_name)));

  new.dedupe_key := public.product_dedupe_key(new.brand_name, new.product_name);

  new.gift_score := public.compute_gift_score(
    new.brand_name, new.product_type, new.price, new.discount_pct,
    new.product_name, new.gender, new.rrp);

  return new;
end;
$function$;

-- Re-run derivation for one partner's products after its defaults change.
create or replace function public.rederive_partner_products(p_partner uuid)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  n integer;
begin
  update inspo_products set audience = audience where partner_id = p_partner;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.rederive_partner_products(uuid) from public, anon, authenticated;

-- Initial settings for the children's shops. IQ Žaislai and mideer were
-- already kid by name inside classify_audience; that rule stays.
update public.partners set catalog_audience = 'kid', catalog_product_type = 'toys'
 where name in ('IQ Žaislai', 'mideer', 'Le kuku', 'My Name Is Leo');
update public.partners set catalog_audience = 'kid'
 where name = 'Bibado';

-- Re-derive every partner product once (~6.5k rows) so the settings apply.
update public.inspo_products set audience = audience where partner_id is not null;

-- ---------------------------------------------------------------------------
-- 2b. Search: a mild boost for local products (relevance path only)
-- ---------------------------------------------------------------------------
-- +0.3 sits under the gap between a title-only and a title+category match
-- (0.8 → 1.2), so a local product never outranks a clearly better match; it
-- wins ties and near-ties.
create or replace function public.search_products(p_q text, p_product_type text DEFAULT NULL::text, p_brand text DEFAULT NULL::text, p_merchant text DEFAULT NULL::text, p_price_min numeric DEFAULT NULL::numeric, p_price_max numeric DEFAULT NULL::numeric, p_gender text DEFAULT NULL::text, p_hide_season text DEFAULT NULL::text, p_on_sale boolean DEFAULT false, p_sort text DEFAULT 'relevance'::text, p_limit integer DEFAULT 24, p_offset integer DEFAULT 0, p_source text DEFAULT NULL::text)
 RETURNS SETOF inspo_products
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_tokens  text[];
  v_where   text;
  v_matches integer;
  v_rows    integer;
  v_limit   integer := least(greatest(coalesce(p_limit, 24), 1), 100);
  v_offset  integer := greatest(coalesce(p_offset, 0), 0);
  v_order   text;
begin
  select array_agg(distinct stem) into v_tokens from search_words(p_q);

  if v_tokens is null then
    return;
  end if;

  v_where := search_match_sql(v_tokens) || search_filter_sql();

  v_order := case p_sort
    when 'price_asc'  then 'p.price asc, p.id'
    when 'price_desc' then 'p.price desc, p.id'
    when 'discount'   then 'p.discount_pct desc, p.id'
    else 'p.gift_score desc, p.sort_key, p.id'
  end;

  if coalesce(p_sort, 'relevance') not in ('price_asc', 'price_desc', 'discount') then
    execute format('select count(*) from (select 1 from inspo_products p where %s limit 601) s', v_where)
      into v_matches
      using p_product_type, p_brand, p_merchant, p_price_min, p_price_max, p_gender, p_hide_season, coalesce(p_on_sale, false);

    if v_matches <= 600 then
      return query execute format($q$
        with m as (
          select p.id, p.product_type, p.gift_score, p.sort_key,
                 (p.partner_id is not null) as is_local,
                 lower(nr_unaccent(p.product_name)) as fn,
                 lower(nr_unaccent(coalesce(p.brand_name, ''))) as fb,
                 lower(nr_unaccent(coalesce(p.category_name, ''))) as fc
            from inspo_products p
           where %s
        ),
        intent as (
          select product_type, count(*)::float / sum(count(*)) over () as share
            from m group by product_type
        ),
        scored as (
          select m.*,
                 (select avg(case
                                when m.fn ~ ('\m' || t) and (m.fc ~ ('\m' || t) or m.fb ~ ('\m' || t)) then 1.2
                                when m.fc ~ ('\m' || t) or m.fb ~ ('\m' || t) then 1.0
                                else 0.8
                              end)
                    from unnest($9) t)
               + 1.5 * coalesce(i.share, 0)
               + 0.5 * coalesce(m.gift_score, 0) / 100.0
               + case when m.is_local then 0.3 else 0 end as rank
            from m left join intent i using (product_type)
        )
        select p.*
          from (select id, rank, sort_key from scored
                 order by rank desc, sort_key, id
                 limit %s offset %s) r
          join inspo_products p on p.id = r.id
         order by r.rank desc, r.sort_key, r.id
      $q$, v_where, v_limit, v_offset)
      using p_product_type, p_brand, p_merchant, p_price_min, p_price_max, p_gender, p_hide_season, coalesce(p_on_sale, false), v_tokens;
    end if;
  end if;

  if v_matches is null or v_matches > 600 then
    return query execute format(
      'select p.* from inspo_products p where %s order by %s limit %s offset %s',
      v_where, v_order, v_limit, v_offset)
      using p_product_type, p_brand, p_merchant, p_price_min, p_price_max, p_gender, p_hide_season, coalesce(p_on_sale, false);
  end if;
  get diagnostics v_rows = row_count;

  if v_offset = 0 and p_source is distinct from 'fallback' then
    perform log_search(p_q, coalesce(v_matches, v_rows), p_source);
  end if;
end
$function$;

-- ---------------------------------------------------------------------------
-- 3. "Iš Lietuvos kūrėjų" collection
-- ---------------------------------------------------------------------------
-- partner_only: the weekly curator (lib/personas/refresh.ts) draws candidates
-- from direct partners only. The shelf hides itself until it has >= 4 picks,
-- so it stays invisible until the first refresh run fills it.
alter table public.gift_personas
  add column if not exists partner_only boolean not null default false;

insert into public.gift_personas
  (slug, label_lt, label_en, description, kind, audience, sort_order,
   product_types, price_min, price_max, examples, partner_only)
values
  ('lietuviu-kurejai',
   'Iš Lietuvos kūrėjų',
   'From Lithuanian makers',
   'Anyone who would appreciate a gift made or chosen by a small Lithuanian business: handmade ceramics, natural cosmetics, wooden and educational toys, cosy home things. Favour items that feel crafted and personal over generic mass-market goods.',
   'theme', 'adult', 5,
   array['home','kitchen','beauty','accessory','bag','toys','clothing','other'],
   10, 200,
   array['Rankų darbo keraminis puodelis', 'Natūrali kvapni žvakė', 'Medinis lavinamasis žaislas', 'Lininis rankšluostis', 'Natūralios kosmetikos rinkinys'],
   true)
on conflict (slug) do nothing;
