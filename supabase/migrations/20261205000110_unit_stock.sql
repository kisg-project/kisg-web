alter table public.units
  add column cluster text,
  add column position public.unit_position not null default 'standar',
  add column excess_land_area numeric(8, 2) not null default 0,
  add column hold_lead_id uuid references public.leads (id) on delete set null,
  add column hold_note text,
  add constraint units_excess_land check (excess_land_area >= 0),
  add constraint units_hold_note_length check (hold_note is null or char_length(hold_note) <= 300);

create table public.unit_settings (
  id boolean primary key default true check (id),
  hold_hours integer not null default 24 check (hold_hours between 1 and 168),
  max_holds_per_person integer not null default 3 check (max_holds_per_person between 1 and 20),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);
insert into public.unit_settings (id) values (true);
alter table public.unit_settings enable row level security;
create policy "pengaturan unit: dibaca staf" on public.unit_settings
  for select to authenticated using (private.is_staff());
create policy "pengaturan unit: diubah owner" on public.unit_settings
  for update to authenticated using (private.has_role('owner', 'admin')) with check (true);
create trigger set_updated_at before update on public.unit_settings
  for each row execute function private.set_updated_at();

create or replace function public.hold_unit(p_unit uuid, p_lead uuid default null, p_note text default null)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_unit public.units;
  v_settings public.unit_settings;
  v_active integer;
  v_until timestamptz;
begin
  if v_user is null or not private.has_role('owner', 'admin', 'marketing_manager', 'marketing') then
    raise exception 'Akun ini tidak bisa menahan unit.' using errcode = '42501';
  end if;
  select * into v_settings from public.unit_settings where id;
  select * into v_unit from public.units where id = p_unit and deleted_at is null for update;
  if v_unit.id is null then
    raise exception 'Unit tidak ditemukan.' using errcode = '22023';
  end if;
  if v_unit.status <> 'tersedia' then
    raise exception 'Unit sudah tidak tersedia.' using errcode = '22023';
  end if;
  select count(*) into v_active from public.units
  where held_by = v_user and status = 'hold' and deleted_at is null;
  if v_active >= v_settings.max_holds_per_person then
    raise exception 'Batas hold Anda sudah penuh (% unit). Lepas hold lain dulu.', v_settings.max_holds_per_person
      using errcode = '22023';
  end if;
  if p_lead is not null and not exists (select 1 from public.leads where id = p_lead) then
    raise exception 'Lead tidak ditemukan.' using errcode = '22023';
  end if;
  v_until := now() + make_interval(hours => v_settings.hold_hours);
  update public.units
  set status = 'hold', held_by = v_user, hold_expires_at = v_until, hold_lead_id = p_lead,
      hold_note = nullif(btrim(coalesce(p_note, '')), '')
  where id = p_unit;
  return v_until;
end;
$$;
revoke all on function public.hold_unit(uuid, uuid, text) from public, anon;
grant execute on function public.hold_unit(uuid, uuid, text) to authenticated;

create or replace function public.release_unit_hold(p_unit uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_unit public.units;
begin
  select * into v_unit from public.units where id = p_unit and deleted_at is null for update;
  if v_unit.id is null or v_unit.status <> 'hold' then
    raise exception 'Unit ini tidak sedang di-hold.' using errcode = '22023';
  end if;
  if v_unit.held_by is distinct from v_user and not private.has_role('owner', 'admin', 'marketing_manager') then
    raise exception 'Hanya penahan unit atau manajer yang bisa melepas hold.' using errcode = '42501';
  end if;
  update public.units
  set status = 'tersedia', held_by = null, hold_expires_at = null, hold_lead_id = null, hold_note = null
  where id = p_unit;
end;
$$;
revoke all on function public.release_unit_hold(uuid) from public, anon;
grant execute on function public.release_unit_hold(uuid) to authenticated;

create or replace function public.release_expired_holds()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with expired as (
    update public.units u
    set status = 'tersedia', held_by = null, hold_expires_at = null, hold_lead_id = null, hold_note = null
    from (
      select id, held_by, code from public.units
      where status = 'hold' and hold_expires_at <= now() and deleted_at is null
      for update skip locked
    ) old
    where u.id = old.id
    returning old.id, old.held_by, old.code
  )
  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  select held_by, 'hold_unit_berakhir', 'Hold unit ' || code || ' berakhir',
    'Unit kembali tersedia untuk semua marketing.', '/portal/crm/unit', 'hold-berakhir:' || id || ':' || to_char(now(), 'YYYYMMDDHH24MI')
  from expired where held_by is not null
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.release_expired_holds() from public, anon, authenticated;

select cron.schedule('release-expired-holds', '*/5 * * * *', $$select public.release_expired_holds()$$);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'units'
  ) then
    alter publication supabase_realtime add table public.units;
  end if;
end;
$$;
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'unit_settings'
  ) then
    alter publication supabase_realtime add table public.unit_settings;
  end if;
end;
$$;
