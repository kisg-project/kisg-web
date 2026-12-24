create table public.landing_page_visits (
  landing_page_id uuid not null references public.landing_pages (id) on delete cascade,
  visitor_key text not null check (visitor_key ~ '^[a-f0-9]{16,64}$'),
  visited_on date not null default (now() at time zone 'Asia/Jakarta')::date,
  created_at timestamptz not null default now(),
  primary key (landing_page_id, visitor_key, visited_on)
);
create index landing_page_visits_day_idx on public.landing_page_visits (visited_on, landing_page_id);

alter table public.landing_page_visits enable row level security;
revoke all on public.landing_page_visits from anon, authenticated;
grant select on public.landing_page_visits to authenticated;
grant all on public.landing_page_visits to service_role;

create policy "kunjungan landing page: dibaca pengelola dan marketing"
  on public.landing_page_visits for select to authenticated
  using (private.has_role('owner', 'admin', 'cms', 'direktur', 'general_manager', 'marketing_manager', 'marketing_supervisor'));

create or replace function private.landing_variant_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent public.landing_pages;
begin
  if new.variant_of is null then
    return new;
  end if;
  select * into v_parent from public.landing_pages where id = new.variant_of;
  if not found or v_parent.variant_of is not null
    or exists (select 1 from public.landing_pages where variant_of = new.id) then
    raise exception 'Varian harus menginduk ke landing page utama.' using errcode = '22023';
  end if;
  new.slug := v_parent.slug;
  new.project_id := v_parent.project_id;
  return new;
end;
$$;

create trigger landing_variant_guard before insert or update on public.landing_pages
  for each row execute function private.landing_variant_guard();

create or replace function private.sync_landing_variants()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.slug is distinct from old.slug
    or new.project_id is distinct from old.project_id
    or (new.deleted_at is not null and old.deleted_at is null) then
    update public.landing_pages
    set slug = new.slug,
      project_id = new.project_id,
      deleted_at = coalesce(deleted_at, new.deleted_at)
    where variant_of = new.id;
  end if;
  return null;
end;
$$;

create trigger sync_landing_variants after update on public.landing_pages
  for each row when (old.variant_of is null) execute function private.sync_landing_variants();

create or replace function public.create_landing_variant(p_parent uuid, p_source uuid default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_parent public.landing_pages;
  v_source uuid := coalesce(p_source, p_parent);
  v_key text;
  v_id uuid;
begin
  if not private.has_role('owner', 'admin', 'cms') then
    raise exception 'Tidak berhak membuat varian.' using errcode = '42501';
  end if;
  select * into v_parent
  from public.landing_pages
  where id = p_parent and variant_of is null and deleted_at is null
  for update;
  if not found then
    raise exception 'Landing page tidak ditemukan. Muat ulang halaman.' using errcode = '22023';
  end if;
  if v_source <> p_parent and not exists (
    select 1 from public.landing_pages
    where id = v_source and variant_of = p_parent and deleted_at is null
  ) then
    raise exception 'Varian sumber tidak ditemukan. Muat ulang halaman.' using errcode = '22023';
  end if;
  select k into v_key
  from unnest(array['b', 'c', 'd']) as k
  where not exists (
    select 1 from public.landing_pages
    where variant_of = p_parent and variant_key = k and deleted_at is null
  )
  order by k
  limit 1;
  if v_key is null then
    raise exception 'Maksimal 3 varian selain versi utama. Hapus varian lama dulu.' using errcode = '22023';
  end if;
  insert into public.landing_pages (
    slug, title, project_id, variant_of, variant_key, traffic_weight, content_status, chat_enabled, created_by
  )
  values (
    v_parent.slug, left(v_parent.title || ', varian ' || upper(v_key), 120), v_parent.project_id,
    p_parent, v_key, 50, 'draft', v_parent.chat_enabled, (select auth.uid())
  )
  returning id into v_id;
  insert into public.landing_page_blocks (landing_page_id, type, sort_order, is_visible, content)
  select v_id, b.type, b.sort_order, b.is_visible, b.content
  from public.landing_page_blocks b
  where b.landing_page_id = v_source;
  return v_id;
end;
$$;
revoke all on function public.create_landing_variant(uuid, uuid) from public, anon;
grant execute on function public.create_landing_variant(uuid, uuid) to authenticated;

create or replace function public.promote_landing_variant(p_variant uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_parent uuid;
begin
  if not private.has_role('owner', 'admin', 'cms') then
    raise exception 'Tidak berhak mengubah varian.' using errcode = '42501';
  end if;
  select variant_of into v_parent
  from public.landing_pages
  where id = p_variant and variant_of is not null and deleted_at is null;
  if v_parent is null then
    raise exception 'Varian tidak ditemukan. Muat ulang halaman.' using errcode = '22023';
  end if;
  perform 1 from public.landing_pages where id = v_parent for update;
  delete from public.landing_page_blocks where landing_page_id = v_parent;
  insert into public.landing_page_blocks (landing_page_id, type, sort_order, is_visible, content)
  select v_parent, b.type, b.sort_order, b.is_visible, b.content
  from public.landing_page_blocks b
  where b.landing_page_id = p_variant;
  update public.landing_pages set deleted_at = now() where id = p_variant;
end;
$$;
revoke all on function public.promote_landing_variant(uuid) from public, anon;
grant execute on function public.promote_landing_variant(uuid) to authenticated;

create or replace function public.record_landing_visit(p_page uuid, p_visitor text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_visitor is null or p_visitor !~ '^[a-f0-9]{16,64}$' then
    raise exception 'Pengunjung tidak valid.' using errcode = '22023';
  end if;
  if not private.landing_page_live(p_page) then
    return false;
  end if;
  insert into public.landing_page_visits (landing_page_id, visitor_key)
  values (p_page, p_visitor)
  on conflict do nothing;
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$$;
revoke all on function public.record_landing_visit(uuid, text) from public, anon, authenticated;
grant execute on function public.record_landing_visit(uuid, text) to service_role;

create or replace function public.landing_page_report(p_from date, p_to date, p_project uuid default null)
returns table (
  landing_page_id uuid,
  variant_id uuid,
  variant_key text,
  title text,
  slug text,
  project_name text,
  content_status public.content_status,
  traffic_weight integer,
  is_deleted boolean,
  visits bigint,
  visitors bigint,
  leads bigint,
  closings bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_from timestamptz;
  v_to timestamptz;
  v_all boolean;
begin
  if not private.has_role('owner', 'admin', 'cms', 'direktur', 'general_manager', 'marketing_manager', 'marketing_supervisor') then
    raise exception 'Laporan landing page hanya untuk owner, direksi, CMS, dan manajer marketing.' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 731 then
    raise exception 'Periode laporan tidak valid.' using errcode = '22023';
  end if;
  v_from := p_from::timestamp at time zone 'Asia/Jakarta';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Jakarta';
  v_all := private.has_role('owner', 'admin', 'cms', 'direktur', 'general_manager');

  return query
  with roots as (
    select lp.id, lp.title, lp.slug, lp.deleted_at, p.name as project_name
    from public.landing_pages lp
    join public.projects p on p.id = lp.project_id
    where lp.variant_of is null and (p_project is null or lp.project_id = p_project)
  ),
  pages as (
    select coalesce(lp.variant_of, lp.id) as root_id, lp.id, coalesce(lp.variant_key, 'a') as variant_key,
      lp.content_status, lp.traffic_weight, lp.deleted_at
    from public.landing_pages lp
    where coalesce(lp.variant_of, lp.id) in (select r.id from roots r)
  ),
  visit_counts as (
    select v.landing_page_id, count(*) as visits, count(distinct v.visitor_key) as visitors
    from public.landing_page_visits v
    where v.visited_on between p_from and p_to
    group by v.landing_page_id
  ),
  lead_rows as (
    select distinct fs.landing_page_id, coalesce(l.merged_into_id, l.id) as lead_id
    from public.form_submissions fs
    join public.leads l on l.id = fs.lead_id
    where fs.status = 'diterima'
      and fs.landing_page_id is not null
      and fs.created_at >= v_from and fs.created_at < v_to
      and l.deleted_at is null
      and (v_all or private.report_sees_lead(l.owner_id))
  ),
  lead_counts as (
    select lr.landing_page_id, count(*) as leads,
      count(*) filter (where exists (
        select 1 from public.deals d
        where d.lead_id = lr.lead_id and d.status in ('spr', 'ppjb', 'akad', 'serah_terima')
      )) as closings
    from lead_rows lr
    group by lr.landing_page_id
  )
  select r.id, pg.id, pg.variant_key, r.title, r.slug, r.project_name, pg.content_status, pg.traffic_weight,
    pg.deleted_at is not null,
    coalesce(vc.visits, 0)::bigint, coalesce(vc.visitors, 0)::bigint,
    coalesce(lc.leads, 0)::bigint, coalesce(lc.closings, 0)::bigint
  from pages pg
  join roots r on r.id = pg.root_id
  left join visit_counts vc on vc.landing_page_id = pg.id
  left join lead_counts lc on lc.landing_page_id = pg.id
  where (pg.deleted_at is null and r.deleted_at is null) or vc.visits is not null or lc.leads is not null
  order by r.title, r.id, pg.variant_key;
end;
$$;
revoke all on function public.landing_page_report(date, date, uuid) from public, anon;
grant execute on function public.landing_page_report(date, date, uuid) to authenticated;

select cron.schedule(
  'landing-visits-retention',
  '20 18 * * *',
  $$delete from public.landing_page_visits where visited_on < (now() at time zone 'Asia/Jakarta')::date - 731$$
);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'landing_pages'
  ) then
    alter publication supabase_realtime add table public.landing_pages;
  end if;
end;
$$;
