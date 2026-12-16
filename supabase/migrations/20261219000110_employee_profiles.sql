create type public.employment_status as enum ('tetap', 'kontrak', 'percobaan', 'harian', 'magang');
create type public.gender_kind as enum ('laki_laki', 'perempuan');
create type public.marital_status as enum ('belum_kawin', 'kawin', 'cerai_hidup', 'cerai_mati');
create type public.education_level as enum ('sd', 'smp', 'sma', 'd1', 'd2', 'd3', 'd4', 's1', 's2', 's3');
create type public.family_relation as enum ('pasangan', 'anak', 'ayah', 'ibu', 'saudara', 'lainnya');

create table public.hr_settings (
  id boolean primary key default true check (id),
  nip_prefix text not null default 'KIS' check (nip_prefix ~ '^[A-Z0-9]{2,10}$'),
  contract_reminder_days integer not null default 30 check (contract_reminder_days between 1 and 120),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);
insert into public.hr_settings (id) values (true);

create table public.employee_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  nip text not null default '' unique,
  employment_status public.employment_status not null default 'tetap',
  joined_on date not null default ((now() at time zone 'Asia/Jakarta')::date),
  ends_on date,
  work_location_id uuid references public.work_locations (id) on delete set null,
  manager_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id),
  constraint employee_profiles_nip check (nip ~ '^[A-Z0-9]{2,10}-[0-9]{4}-[0-9]{4,}$'),
  constraint employee_profiles_dates check (ends_on is null or ends_on >= joined_on),
  constraint employee_profiles_end_needed check (
    (employment_status in ('kontrak', 'percobaan', 'magang') and ends_on is not null)
    or (employment_status in ('tetap', 'harian'))
  ),
  constraint employee_profiles_permanent_open check (employment_status <> 'tetap' or ends_on is null),
  constraint employee_profiles_manager_not_self check (manager_id is distinct from user_id)
);
create index employee_profiles_ends_idx on public.employee_profiles (ends_on) where ends_on is not null;

create table public.employee_personal (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  birth_place text check (birth_place is null or char_length(birth_place) <= 60),
  birth_date date check (birth_date is null or birth_date >= date '1940-01-01'),
  gender public.gender_kind,
  marital_status public.marital_status,
  address text check (address is null or char_length(address) <= 300),
  domicile_address text check (domicile_address is null or char_length(domicile_address) <= 300),
  emergency_name text check (emergency_name is null or char_length(emergency_name) <= 80),
  emergency_relation text check (emergency_relation is null or char_length(emergency_relation) <= 30),
  emergency_phone text check (emergency_phone is null or emergency_phone ~ '^\+62[0-9]{8,12}$'),
  education_level public.education_level,
  education_institution text check (education_institution is null or char_length(education_institution) <= 120),
  education_major text check (education_major is null or char_length(education_major) <= 80),
  graduation_year smallint check (graduation_year is null or graduation_year between 1950 and 2100),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);

create table public.employee_family (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 80),
  relation public.family_relation not null,
  birth_date date check (birth_date is null or birth_date >= date '1900-01-01'),
  is_dependent boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create index employee_family_user_idx on public.employee_family (user_id);

create table public.employee_sensitive (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  nik text check (nik is null or nik ~ '^[0-9]{16}$'),
  npwp text check (npwp is null or npwp ~ '^[0-9]{15,16}$'),
  bank_name text check (bank_name is null or char_length(bank_name) <= 40),
  bank_account_number text check (bank_account_number is null or bank_account_number ~ '^[0-9]{6,20}$'),
  bank_account_name text check (bank_account_name is null or char_length(bank_account_name) <= 80),
  bpjs_kesehatan text check (bpjs_kesehatan is null or bpjs_kesehatan ~ '^[0-9]{13}$'),
  bpjs_ketenagakerjaan text check (bpjs_ketenagakerjaan is null or bpjs_ketenagakerjaan ~ '^[0-9]{8,16}$'),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);

create or replace function private.is_hr()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role('owner', 'admin', 'hr_manager', 'hr_staff')
$$;

create or replace function private.sees_sensitive(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) = p_user or private.has_role('owner', 'finance', 'finance_manager')
$$;

create or replace function private.assign_nip()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prefix text;
  v_year text := to_char(new.joined_on, 'YYYY');
  v_next integer;
begin
  if coalesce(new.nip, '') <> '' then
    return new;
  end if;
  select nip_prefix into v_prefix from public.hr_settings where id;
  v_prefix := coalesce(v_prefix, 'KIS');
  perform pg_advisory_xact_lock(hashtext('nip:' || v_prefix || ':' || v_year));
  select coalesce(max(split_part(nip, '-', 3)::integer), 0) + 1 into v_next
  from public.employee_profiles
  where nip like v_prefix || '-' || v_year || '-%';
  new.nip := v_prefix || '-' || v_year || '-' || lpad(v_next::text, 4, '0');
  return new;
end;
$$;
create trigger assign_nip before insert on public.employee_profiles
  for each row execute function private.assign_nip();

create or replace function private.keep_nip()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.nip := old.nip;
  new.updated_by := coalesce((select auth.uid()), new.updated_by);
  return new;
end;
$$;
create trigger keep_nip before update on public.employee_profiles
  for each row execute function private.keep_nip();

create or replace function private.stamp_hr_editor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_by := coalesce((select auth.uid()), new.updated_by);
  return new;
end;
$$;
create trigger stamp_editor before insert or update on public.employee_personal
  for each row execute function private.stamp_hr_editor();
create trigger stamp_editor before insert or update on public.employee_sensitive
  for each row execute function private.stamp_hr_editor();

create or replace function private.ensure_employee_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_external_role(new.role) then
    insert into public.employee_profiles (user_id, joined_on)
    select p.id, coalesce((p.activated_at at time zone 'Asia/Jakarta')::date,
      (p.created_at at time zone 'Asia/Jakarta')::date)
    from public.profiles p
    where p.id = new.user_id
    on conflict (user_id) do nothing;
  end if;
  return null;
end;
$$;
create trigger ensure_employee_profile after insert on public.user_roles
  for each row execute function private.ensure_employee_profile();

do $$
declare
  v_user record;
begin
  for v_user in
    select p.id,
      coalesce((p.activated_at at time zone 'Asia/Jakarta')::date,
        (p.created_at at time zone 'Asia/Jakarta')::date) as joined
    from public.profiles p
    where p.deleted_at is null
      and exists (
        select 1 from public.user_roles r
        where r.user_id = p.id and not private.is_external_role(r.role)
      )
    order by p.created_at, p.id
  loop
    insert into public.employee_profiles (user_id, joined_on)
    values (v_user.id, v_user.joined)
    on conflict (user_id) do nothing;
  end loop;
end;
$$;

create trigger set_updated_at before update on public.employee_profiles
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.employee_personal
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.employee_family
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.employee_sensitive
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.hr_settings
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.employee_profiles
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.employee_personal
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.employee_family
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.employee_sensitive
  for each row execute function private.audit_row();

alter table public.hr_settings enable row level security;
alter table public.employee_profiles enable row level security;
alter table public.employee_personal enable row level security;
alter table public.employee_family enable row level security;
alter table public.employee_sensitive enable row level security;

grant select, update on public.hr_settings to authenticated;
grant select, insert, update on public.employee_profiles, public.employee_personal,
  public.employee_sensitive to authenticated;
grant select, insert, update, delete on public.employee_family to authenticated;
grant all on public.hr_settings, public.employee_profiles, public.employee_personal,
  public.employee_family, public.employee_sensitive to service_role;

create policy "pengaturan hr: dibaca staf" on public.hr_settings
  for select to authenticated using (private.is_staff());
create policy "pengaturan hr: diubah owner" on public.hr_settings
  for update to authenticated using (private.has_role('owner', 'admin')) with check (true);

create policy "profil kerja: dibaca diri sendiri, hr, dan keuangan" on public.employee_profiles
  for select to authenticated
  using (
    user_id = (select auth.uid()) or private.is_hr()
    or private.has_role('finance', 'finance_manager')
  );
create policy "profil kerja: ditambah hr" on public.employee_profiles
  for insert to authenticated with check (private.is_hr());
create policy "profil kerja: diubah hr" on public.employee_profiles
  for update to authenticated using (private.is_hr()) with check (private.is_hr());

create policy "data pribadi: diri sendiri dan hr" on public.employee_personal
  for select to authenticated using (user_id = (select auth.uid()) or private.is_hr());
create policy "data pribadi: diisi diri sendiri dan hr" on public.employee_personal
  for insert to authenticated with check (user_id = (select auth.uid()) or private.is_hr());
create policy "data pribadi: diubah diri sendiri dan hr" on public.employee_personal
  for update to authenticated
  using (user_id = (select auth.uid()) or private.is_hr())
  with check (user_id = (select auth.uid()) or private.is_hr());

create policy "keluarga: diri sendiri dan hr" on public.employee_family
  for select to authenticated using (user_id = (select auth.uid()) or private.is_hr());
create policy "keluarga: ditambah diri sendiri dan hr" on public.employee_family
  for insert to authenticated with check (user_id = (select auth.uid()) or private.is_hr());
create policy "keluarga: diubah diri sendiri dan hr" on public.employee_family
  for update to authenticated
  using (user_id = (select auth.uid()) or private.is_hr())
  with check (user_id = (select auth.uid()) or private.is_hr());
create policy "keluarga: dihapus diri sendiri dan hr" on public.employee_family
  for delete to authenticated using (user_id = (select auth.uid()) or private.is_hr());

create policy "data sensitif: diri sendiri, owner, dan keuangan" on public.employee_sensitive
  for select to authenticated using (private.sees_sensitive(user_id));
create policy "data sensitif: diisi diri sendiri, owner, dan keuangan" on public.employee_sensitive
  for insert to authenticated with check (private.sees_sensitive(user_id));
create policy "data sensitif: diubah diri sendiri, owner, dan keuangan" on public.employee_sensitive
  for update to authenticated
  using (private.sees_sensitive(user_id)) with check (private.sees_sensitive(user_id));

create or replace function public.employment_end_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_days integer;
  v_count integer;
begin
  select contract_reminder_days into v_days from public.hr_settings where id;
  v_days := coalesce(v_days, 30);
  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  select r.user_id, 'kontrak_karyawan_berakhir',
    case e.employment_status
      when 'percobaan' then 'Masa percobaan ' || p.full_name || ' berakhir ' || to_char(e.ends_on, 'DD-MM-YYYY')
      when 'magang' then 'Magang ' || p.full_name || ' berakhir ' || to_char(e.ends_on, 'DD-MM-YYYY')
      else 'Kontrak ' || p.full_name || ' berakhir ' || to_char(e.ends_on, 'DD-MM-YYYY')
    end,
    'Putuskan perpanjangan, pengangkatan, atau akhir kerja.',
    '/portal/owner/karyawan/' || e.user_id,
    'kontrak:' || e.user_id || ':' || to_char(e.ends_on, 'YYYY-MM-DD')
  from public.employee_profiles e
  join public.profiles p on p.id = e.user_id and p.is_active and p.deleted_at is null
  cross join lateral (
    select distinct ur.user_id
    from public.user_roles ur
    join public.profiles rp on rp.id = ur.user_id and rp.is_active and rp.deleted_at is null
    where ur.role in ('owner', 'hr_manager') and ur.user_id <> e.user_id
  ) r
  where e.ends_on is not null and e.ends_on between v_today and v_today + v_days
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function private.is_hr() from public, anon;
revoke all on function private.sees_sensitive(uuid) from public, anon;
grant execute on function private.is_hr() to authenticated;
grant execute on function private.sees_sensitive(uuid) to authenticated;
revoke all on function private.assign_nip() from public, anon, authenticated;
revoke all on function private.keep_nip() from public, anon, authenticated;
revoke all on function private.stamp_hr_editor() from public, anon, authenticated;
revoke all on function private.ensure_employee_profile() from public, anon, authenticated;
revoke all on function public.employment_end_reminders() from public, anon, authenticated;
grant execute on function public.employment_end_reminders() to service_role;

select cron.schedule('employment-end-reminders', '0 1 * * *', $$select public.employment_end_reminders()$$);

do $$
declare
  v_table text;
begin
  foreach v_table in array array['employee_profiles', 'employee_personal', 'employee_family', 'employee_sensitive', 'hr_settings'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;
