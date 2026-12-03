create table public.crm_marketing_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  accepts_leads boolean not null default true,
  weight smallint not null default 1,
  daily_quota smallint,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id),
  constraint crm_marketing_settings_weight check (weight between 1 and 5),
  constraint crm_marketing_settings_quota check (daily_quota is null or daily_quota between 1 and 200)
);

alter table public.crm_marketing_settings enable row level security;
revoke all on public.crm_marketing_settings from anon, authenticated;
grant select on public.crm_marketing_settings to authenticated;
grant all on public.crm_marketing_settings to service_role;

create policy "distribusi lead: dibaca marketing itu dan manajer"
  on public.crm_marketing_settings for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_role('owner', 'admin', 'marketing_manager')
  );

create trigger audit after insert or update or delete on public.crm_marketing_settings
  for each row execute function private.audit_row();

create or replace function public.set_marketing_distribution(
  p_user uuid,
  p_accepts boolean,
  p_weight smallint default null,
  p_quota smallint default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_manager boolean := private.has_role('owner', 'admin', 'marketing_manager');
  v_current public.crm_marketing_settings;
begin
  if not v_manager and p_user is distinct from (select auth.uid()) then
    raise exception 'Hanya manajer marketing yang bisa mengatur pembagian lead orang lain.'
      using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.user_roles r
    join public.profiles p on p.id = r.user_id and p.is_active and p.deleted_at is null
    where r.user_id = p_user and r.role = 'marketing'
  ) then
    raise exception 'Akun ini bukan marketing aktif.' using errcode = '22023';
  end if;

  select * into v_current from public.crm_marketing_settings where user_id = p_user;
  insert into public.crm_marketing_settings (
    user_id, accepts_leads, weight, daily_quota, updated_at, updated_by
  ) values (
    p_user,
    p_accepts,
    case when v_manager then coalesce(p_weight, v_current.weight, 1) else coalesce(v_current.weight, 1) end,
    case when v_manager then p_quota else v_current.daily_quota end,
    now(),
    (select auth.uid())
  )
  on conflict (user_id) do update
  set accepts_leads = excluded.accepts_leads,
      weight = excluded.weight,
      daily_quota = excluded.daily_quota,
      updated_at = excluded.updated_at,
      updated_by = excluded.updated_by;
end;
$$;

revoke all on function public.set_marketing_distribution(uuid, boolean, smallint, smallint) from public, anon;
grant execute on function public.set_marketing_distribution(uuid, boolean, smallint, smallint)
  to authenticated, service_role;

create or replace function private.pick_marketing(p_project uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  with restricted as (
    select exists (
      select 1 from public.project_assignments pa
      where pa.project_id = p_project and pa.role_on_project = 'marketing'
    ) as active
  ),
  pool as (
    select distinct r.user_id
    from public.user_roles r
    join public.profiles p on p.id = r.user_id and p.is_active and p.deleted_at is null
    cross join restricted
    where r.role = 'marketing'
      and not exists (
        select 1 from public.team_members t where t.user_id = r.user_id and not t.receives_leads
      )
      and not exists (
        select 1 from public.crm_marketing_settings s
        where s.user_id = r.user_id and not s.accepts_leads
      )
      and not exists (
        select 1 from public.approval_delegations d
        where d.user_id = r.user_id and private.today_wib() between d.starts_on and d.ends_on
      )
      and (
        not restricted.active
        or exists (
          select 1 from public.project_assignments pa
          where pa.project_id = p_project and pa.user_id = r.user_id and pa.role_on_project = 'marketing'
        )
      )
  ),
  on_duty as (
    select pool.user_id
    from pool
    join public.attendance_records a
      on a.user_id = pool.user_id
      and a.work_date = private.today_wib()
      and a.clock_out_at is null
    cross join lateral private.effective_schedule(pool.user_id, a.clock_in_location_id) s
    where extract(isodow from now() at time zone 'Asia/Jakarta')::integer = any (s.workdays)
      and (now() at time zone 'Asia/Jakarta')::time between s.start_time and s.end_time
  ),
  load as (
    select
      d.user_id,
      coalesce(s.weight, 1) as weight,
      s.daily_quota,
      (
        select count(*)
        from public.lead_assignments la
        where la.to_user_id = d.user_id
          and la.reason = 'giliran'
          and la.created_at >= (private.today_wib()::timestamp at time zone 'Asia/Jakarta')
      ) as today_count
    from on_duty d
    left join public.crm_marketing_settings s on s.user_id = d.user_id
  )
  select l.user_id
  from load l
  left join public.lead_rotation lr on lr.user_id = l.user_id
  where l.daily_quota is null or l.today_count < l.daily_quota
  order by l.today_count::numeric / l.weight, lr.last_assigned_at asc nulls first, l.user_id
  limit 1;
$$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'crm_marketing_settings'
  ) then
    alter publication supabase_realtime add table public.crm_marketing_settings;
  end if;
end
$$;
