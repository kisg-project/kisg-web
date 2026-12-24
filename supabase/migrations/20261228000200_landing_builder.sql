create unique index landing_page_blocks_one_hero on public.landing_page_blocks (landing_page_id)
  where type = 'hero';

create or replace function private.touch_landing_page()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_page uuid := case when tg_op = 'DELETE' then old.landing_page_id else new.landing_page_id end;
begin
  update public.landing_pages
  set updated_at = now()
  where id = v_page and updated_at < now();
  if tg_op = 'UPDATE' and old.landing_page_id <> new.landing_page_id then
    update public.landing_pages
    set updated_at = now()
    where id = old.landing_page_id and updated_at < now();
  end if;
  return null;
end;
$$;

create trigger touch_landing_page after insert or update or delete on public.landing_page_blocks
  for each row execute function private.touch_landing_page();

create or replace function public.reorder_landing_blocks(p_page uuid, p_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_total integer;
  v_updated integer;
begin
  if not private.has_role('owner', 'admin', 'cms') then
    raise exception 'Tidak berhak mengubah urutan blok.' using errcode = '42501';
  end if;
  select count(*) into v_total from public.landing_page_blocks where landing_page_id = p_page;
  if v_total <> coalesce(cardinality(p_ids), 0)
    or (select count(distinct x) from unnest(p_ids) as x) <> v_total then
    raise exception 'Urutan blok tidak lengkap. Muat ulang halaman.' using errcode = '22023';
  end if;
  update public.landing_page_blocks b
  set sort_order = o.position - 1
  from unnest(p_ids) with ordinality as o (id, position)
  where b.id = o.id and b.landing_page_id = p_page;
  get diagnostics v_updated = row_count;
  if v_updated <> v_total then
    raise exception 'Urutan blok tidak lengkap. Muat ulang halaman.' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public.reorder_landing_blocks(uuid, uuid[]) from public, anon;
grant execute on function public.reorder_landing_blocks(uuid, uuid[]) to authenticated;
