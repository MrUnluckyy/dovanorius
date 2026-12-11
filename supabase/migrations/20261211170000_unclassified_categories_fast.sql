-- unclassified_categories() timed out on its second run (2026-12-11): the
-- per-category sample subquery had no index on category_name, so each of the
-- 60 categories rescanned inspo_products. One indexed pass instead.

create index if not exists inspo_products_category_giftscore_idx
  on public.inspo_products (category_name, gift_score desc nulls last)
  where in_stock;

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
     group by p.category_name
  ),
  todo as (
    select c.* from c
     where not exists (select 1 from gift_category_verdicts v where v.category_name = c.category_name)
     order by c.n desc
     limit greatest(coalesce(p_limit, 60), 1)
  )
  select t.category_name, t.merchant_name, t.n,
         array(select left(p.product_name, 90) from inspo_products p
                where p.in_stock and p.category_name = t.category_name
                order by p.gift_score desc nulls last
                limit 4)
    from todo t
   order by t.n desc;
$$;
revoke all on function public.unclassified_categories(integer) from public, anon, authenticated;
