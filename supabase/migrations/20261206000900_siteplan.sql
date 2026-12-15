alter table public.projects
  add column siteplan_path text,
  add column siteplan_width integer,
  add column siteplan_height integer,
  add constraint projects_siteplan_size check (
    (siteplan_path is null and siteplan_width is null and siteplan_height is null)
    or (
      siteplan_path is not null
      and siteplan_width between 200 and 8000
      and siteplan_height between 200 and 8000
    )
  );

alter table public.units
  add column siteplan_points jsonb,
  add constraint units_siteplan_points check (
    siteplan_points is null
    or (jsonb_typeof(siteplan_points) = 'array' and jsonb_array_length(siteplan_points) between 3 and 16)
  );

create policy "aset publik: siteplan diunggah owner dan manajer marketing"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'public-assets'
    and name like 'siteplan/%'
    and private.has_role('owner', 'admin', 'marketing_manager')
  );
create policy "aset publik: siteplan dihapus owner dan manajer marketing"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'public-assets'
    and name like 'siteplan/%'
    and private.has_role('owner', 'admin', 'marketing_manager')
  );

create or replace function public.set_project_siteplan(
  p_project uuid,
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
    raise exception 'Hanya owner dan manajer marketing yang bisa mengatur siteplan.' using errcode = '42501';
  end if;
  if p_path is null or p_path not like 'siteplan/' || p_project::text || '/%' then
    raise exception 'Lokasi gambar siteplan tidak valid.' using errcode = '22023';
  end if;
  if p_width is null or p_height is null
    or p_width not between 200 and 8000 or p_height not between 200 and 8000 then
    raise exception 'Ukuran gambar siteplan minimal 200 piksel.' using errcode = '22023';
  end if;
  select siteplan_path into v_old from public.projects where id = p_project and deleted_at is null for update;
  if not found then
    raise exception 'Proyek tidak ditemukan.' using errcode = '22023';
  end if;
  update public.projects
  set siteplan_path = p_path, siteplan_width = p_width, siteplan_height = p_height
  where id = p_project;
  return v_old;
end;
$$;

create or replace function public.set_unit_siteplan(p_unit uuid, p_points jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role('owner', 'admin', 'marketing_manager') then
    raise exception 'Hanya owner dan manajer marketing yang bisa mengatur siteplan.' using errcode = '42501';
  end if;
  if p_points is not null and (
    jsonb_typeof(p_points) <> 'array'
    or jsonb_array_length(p_points) not between 3 and 16
    or exists (
      select 1 from jsonb_array_elements(p_points) as p(point)
      where case
        when jsonb_typeof(p.point) = 'array'
          and jsonb_array_length(p.point) = 2
          and jsonb_typeof(p.point -> 0) = 'number'
          and jsonb_typeof(p.point -> 1) = 'number'
        then (p.point ->> 0)::numeric not between 0 and 1 or (p.point ->> 1)::numeric not between 0 and 1
        else true
      end
    )
  ) then
    raise exception 'Tandai kavling dengan 3 sampai 16 titik di dalam gambar.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.units u
    join public.projects pr on pr.id = u.project_id
    where u.id = p_unit and u.deleted_at is null and pr.siteplan_path is not null
  ) then
    raise exception 'Unggah siteplan proyek dulu.' using errcode = '22023';
  end if;
  update public.units set siteplan_points = p_points where id = p_unit;
end;
$$;

revoke execute on function public.set_project_siteplan(uuid, text, integer, integer) from public, anon;
grant execute on function public.set_project_siteplan(uuid, text, integer, integer) to authenticated;
revoke execute on function public.set_unit_siteplan(uuid, jsonb) from public, anon;
grant execute on function public.set_unit_siteplan(uuid, jsonb) to authenticated;

alter publication supabase_realtime add table public.projects;

revoke select on public.units from anon;
grant select (
  id, project_id, unit_type_id, code, cluster, block, number, land_area, building_area,
  excess_land_area, position, is_corner, facing, price, status, siteplan_points, deleted_at
) on public.units to anon;
