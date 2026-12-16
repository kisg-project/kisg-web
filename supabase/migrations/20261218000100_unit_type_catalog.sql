alter table public.unit_types
  add column floor_plan_width integer,
  add column floor_plan_height integer,
  add constraint unit_types_floor_plan_size check (
    (floor_plan_path is null and floor_plan_width is null and floor_plan_height is null)
    or (
      floor_plan_path is not null
      and floor_plan_width is not null
      and floor_plan_height is not null
      and floor_plan_width between 200 and 8000
      and floor_plan_height between 200 and 8000
    )
  );

create policy "aset publik: denah diunggah owner dan manajer marketing"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'public-assets'
    and name like 'denah/%'
    and private.has_role('owner', 'admin', 'marketing_manager')
  );
create policy "aset publik: denah dihapus owner dan manajer marketing"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'public-assets'
    and name like 'denah/%'
    and private.has_role('owner', 'admin', 'marketing_manager')
  );

create or replace function public.set_unit_type_floor_plan(
  p_type uuid,
  p_path text,
  p_width integer,
  p_height integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
begin
  if not private.has_role('owner', 'admin', 'marketing_manager') then
    raise exception 'Hanya owner dan manajer marketing yang bisa mengatur denah.' using errcode = '42501';
  end if;
  if p_path is null or p_path not like 'denah/' || p_type::text || '/%' then
    raise exception 'Lokasi gambar denah tidak valid.' using errcode = '22023';
  end if;
  if p_width is null or p_height is null
    or p_width not between 200 and 8000 or p_height not between 200 and 8000 then
    raise exception 'Ukuran gambar denah minimal 200 piksel.' using errcode = '22023';
  end if;
  select floor_plan_path into v_old from public.unit_types where id = p_type and deleted_at is null for update;
  if not found then
    raise exception 'Tipe unit tidak ditemukan.' using errcode = '22023';
  end if;
  update public.unit_types
  set floor_plan_path = p_path, floor_plan_width = p_width, floor_plan_height = p_height
  where id = p_type;
  return v_old;
end;
$$;
revoke all on function public.set_unit_type_floor_plan(uuid, text, integer, integer) from public, anon;
grant execute on function public.set_unit_type_floor_plan(uuid, text, integer, integer) to authenticated;

create or replace function public.clear_unit_type_floor_plan(p_type uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
begin
  if not private.has_role('owner', 'admin', 'marketing_manager') then
    raise exception 'Hanya owner dan manajer marketing yang bisa mengatur denah.' using errcode = '42501';
  end if;
  select floor_plan_path into v_old from public.unit_types where id = p_type and deleted_at is null for update;
  if not found then
    raise exception 'Tipe unit tidak ditemukan.' using errcode = '22023';
  end if;
  update public.unit_types
  set floor_plan_path = null, floor_plan_width = null, floor_plan_height = null
  where id = p_type;
  return v_old;
end;
$$;
revoke all on function public.clear_unit_type_floor_plan(uuid) from public, anon;
grant execute on function public.clear_unit_type_floor_plan(uuid) to authenticated;

alter publication supabase_realtime add table public.unit_types;
