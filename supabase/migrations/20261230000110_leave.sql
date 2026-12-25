insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('leave-attachments', 'leave-attachments', false, 2097152, array['application/pdf', 'image/webp', 'image/jpeg'])
on conflict (id) do nothing;

create table public.leave_settings (
  id boolean primary key default true check (id),
  annual_days numeric(4, 1) not null default 12 check (annual_days between 0 and 60 and annual_days * 2 = round(annual_days * 2)),
  eligible_after_months smallint not null default 12 check (eligible_after_months between 0 and 36),
  prorate_first_year boolean not null default true,
  carry_over_max numeric(4, 1) not null default 0 check (carry_over_max between 0 and 60 and carry_over_max * 2 = round(carry_over_max * 2)),
  carry_over_expires_month smallint not null default 3 check (carry_over_expires_month between 1 and 12),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);
insert into public.leave_settings (id) values (true) on conflict do nothing;

create table public.leave_types (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 60),
  description text check (description is null or char_length(description) between 3 and 300),
  uses_balance boolean not null default false,
  paid boolean not null default true,
  attachment_rule public.leave_attachment_rule not null default 'tidak',
  day_basis public.leave_day_basis not null default 'hari_kerja',
  max_days smallint check (max_days is null or max_days between 1 and 365),
  min_notice_days smallint not null default 0 check (min_notice_days between 0 and 90),
  allow_half_day boolean not null default false,
  gender public.gender_kind,
  sort_order smallint not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  updated_by uuid references public.profiles (id),
  constraint leave_types_half check (not (allow_half_day and day_basis = 'kalender')),
  constraint leave_types_balance check (not (uses_balance and day_basis = 'kalender'))
);
create unique index leave_types_name_active on public.leave_types (lower(name)) where is_active;

create table public.public_holidays (
  holiday_on date primary key,
  name text not null check (char_length(name) between 3 and 100),
  kind public.holiday_kind not null default 'libur_nasional',
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);

create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  number text not null unique check (number ~ '^CUTI-[0-9]{4}-[0-9]{4,}$'),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type_id uuid not null references public.leave_types (id),
  type_name text not null check (char_length(type_name) between 3 and 60),
  uses_balance boolean not null,
  paid boolean not null,
  starts_on date not null,
  ends_on date not null,
  half public.leave_half,
  days numeric(5, 1) not null check (days > 0),
  reason text not null check (char_length(reason) between 5 and 500),
  handover text check (handover is null or char_length(handover) between 3 and 300),
  attachment_path text check (attachment_path is null or char_length(attachment_path) <= 200),
  attachment_type text check (attachment_type is null or attachment_type in ('application/pdf', 'image/webp', 'image/jpeg')),
  status public.leave_status not null default 'menunggu',
  requested_by uuid not null references public.profiles (id),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  cancelled_by uuid references public.profiles (id),
  cancelled_at timestamptz,
  cancel_note text check (cancel_note is null or char_length(cancel_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint leave_requests_dates check (ends_on >= starts_on and ends_on - starts_on <= 366),
  constraint leave_requests_half check (half is null or starts_on = ends_on),
  constraint leave_requests_attachment check ((attachment_path is null) = (attachment_type is null))
);
create index leave_requests_user_idx on public.leave_requests (user_id, starts_on desc);
create index leave_requests_status_idx on public.leave_requests (status, created_at desc);
create index leave_requests_range_idx on public.leave_requests (starts_on, ends_on)
  where status in ('menunggu', 'disetujui');

create table public.leave_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.leave_grant_kind not null,
  year smallint not null check (year between 2000 and 2200),
  days numeric(5, 1) not null check (days > 0 and days <= 60),
  starts_on date not null,
  expires_on date not null,
  source_id uuid references public.leave_grants (id) on delete cascade,
  note text check (note is null or char_length(note) between 5 and 300),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint leave_grants_dates check (expires_on >= starts_on),
  constraint leave_grants_source check ((kind = 'sisa_tahun_lalu') = (source_id is not null)),
  constraint leave_grants_note check (kind <> 'penyesuaian' or note is not null)
);
create unique index leave_grants_annual on public.leave_grants (user_id, year) where kind = 'tahunan';
create unique index leave_grants_carry on public.leave_grants (source_id) where kind = 'sisa_tahun_lalu';
create index leave_grants_user_idx on public.leave_grants (user_id, expires_on);

create table public.leave_usages (
  id uuid primary key default gen_random_uuid(),
  grant_id uuid not null references public.leave_grants (id) on delete cascade,
  request_id uuid references public.leave_requests (id) on delete cascade,
  days numeric(5, 1) not null check (days > 0),
  note text check (note is null or char_length(note) between 5 and 300),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint leave_usages_reason check (request_id is not null or note is not null)
);
create index leave_usages_grant_idx on public.leave_usages (grant_id);
create index leave_usages_request_idx on public.leave_usages (request_id);

create trigger set_updated_at before update on public.leave_settings
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.leave_types
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.leave_requests
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.leave_settings
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.leave_types
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.public_holidays
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.leave_requests
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.leave_grants
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.leave_usages
  for each row execute function private.audit_row();

alter table public.leave_settings enable row level security;
alter table public.leave_types enable row level security;
alter table public.public_holidays enable row level security;
alter table public.leave_requests enable row level security;
alter table public.leave_grants enable row level security;
alter table public.leave_usages enable row level security;
revoke all on public.leave_settings, public.leave_types, public.public_holidays, public.leave_requests,
  public.leave_grants, public.leave_usages from anon, authenticated;
grant select on public.leave_settings, public.leave_types, public.public_holidays, public.leave_requests,
  public.leave_grants, public.leave_usages to authenticated;
grant all on public.leave_settings, public.leave_types, public.public_holidays, public.leave_requests,
  public.leave_grants, public.leave_usages to service_role;

create or replace function private.reads_leave_of(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user = (select auth.uid()) or private.is_hr() or private.manages_employee(p_user)
$$;

create policy "aturan cuti: karyawan portal" on public.leave_settings
  for select to authenticated using (true);
create policy "jenis cuti: karyawan portal" on public.leave_types
  for select to authenticated using (is_active or private.is_hr());
create policy "hari libur: karyawan portal" on public.public_holidays
  for select to authenticated using (true);
create policy "pengajuan cuti: pemilik, hr, atasan, dan penyetuju" on public.leave_requests
  for select to authenticated
  using (
    private.reads_leave_of(user_id)
    or requested_by = (select auth.uid())
    or exists (
      select 1 from public.approval_tasks t
      where t.doc_type = 'cuti' and t.doc_id = leave_requests.id
        and (select auth.uid()) = any (t.assignee_ids)
    )
  );
create policy "saldo cuti: pemilik, hr, dan atasan" on public.leave_grants
  for select to authenticated using (private.reads_leave_of(user_id));
create policy "pemakaian cuti: pemilik, hr, dan atasan" on public.leave_usages
  for select to authenticated
  using (exists (
    select 1 from public.leave_grants g
    where g.id = leave_usages.grant_id and private.reads_leave_of(g.user_id)
  ));

insert into public.leave_types (
  name, description, uses_balance, paid, attachment_rule, day_basis, max_days, allow_half_day, gender, sort_order
) values
  ('Cuti tahunan', 'Memotong saldo cuti tahunan.', true, true, 'tidak', 'hari_kerja', null, true, null, 10),
  ('Sakit', 'Lebih dari 1 hari wajib melampirkan surat dokter.', false, true, 'lebih_dari_sehari', 'hari_kerja', null, true, null, 20),
  ('Izin', 'Keperluan pribadi di luar cuti tahunan.', false, false, 'tidak', 'hari_kerja', null, true, null, 30),
  ('Dinas luar', 'Bekerja di luar kantor atas tugas perusahaan.', false, true, 'tidak', 'hari_kerja', null, false, null, 40),
  ('Cuti melahirkan', 'Wajib melampirkan surat dokter atau bidan.', false, true, 'wajib', 'kalender', 90, false, 'perempuan', 50),
  ('Cuti keguguran', 'Wajib melampirkan surat dokter atau bidan.', false, true, 'wajib', 'kalender', 45, false, 'perempuan', 60),
  ('Cuti menikah', null, false, true, 'tidak', 'hari_kerja', 3, false, null, 70),
  ('Cuti menikahkan anak', null, false, true, 'tidak', 'hari_kerja', 2, false, null, 80),
  ('Cuti khitanan atau baptis anak', null, false, true, 'tidak', 'hari_kerja', 2, false, null, 90),
  ('Cuti istri melahirkan atau keguguran', null, false, true, 'tidak', 'hari_kerja', 2, false, 'laki_laki', 100),
  ('Cuti duka keluarga inti', 'Suami atau istri, orang tua atau mertua, anak atau menantu.', false, true, 'tidak', 'hari_kerja', 2, false, null, 110),
  ('Cuti duka anggota keluarga serumah', null, false, true, 'tidak', 'hari_kerja', 1, false, null, 120),
  ('Cuti tanpa upah', 'Tidak dibayar dan tidak memotong saldo cuti.', false, false, 'tidak', 'hari_kerja', null, false, null, 130);

insert into public.approval_settings (doc_type) values ('cuti') on conflict do nothing;
insert into public.approval_flow_steps (doc_type, step_order, kind, label)
values ('cuti', 1, 'atasan', 'Atasan langsung')
on conflict do nothing;
insert into public.approval_flow_steps (doc_type, step_order, kind, position_id, label)
select 'cuti', 2, 'jabatan', p.id, 'Manajer HR'
from public.positions p
where p.code = 'manajer_hr' and p.deleted_at is null
on conflict do nothing;

create or replace function private.manages_leave_rules()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role('owner', 'admin', 'hr_manager')
$$;

create or replace function private.is_leave_employee(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.employee_profiles e
    join public.profiles p on p.id = e.user_id
    where e.user_id = p_user and p.is_active and p.deleted_at is null
  )
  and not exists (
    select 1 from public.user_roles r
    where r.user_id = p_user and r.role in ('owner', 'cms', 'agen')
  )
$$;

create or replace function private.leave_number()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year text := to_char(now() at time zone 'Asia/Jakarta', 'YYYY');
  v_next integer;
begin
  perform pg_advisory_xact_lock(hashtext('CUTI:' || v_year));
  select coalesce(max(split_part(number, '-', 3)::integer), 0) + 1 into v_next
  from public.leave_requests where number like 'CUTI-' || v_year || '-%';
  return 'CUTI-' || v_year || '-' || lpad(v_next::text, 4, '0');
end;
$$;

create or replace function private.leave_day_count(
  p_user uuid,
  p_from date,
  p_to date,
  p_basis public.leave_day_basis,
  p_half public.leave_half
)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_workdays smallint[];
  v_count integer;
begin
  if p_from is null or p_to is null or p_to < p_from then
    return 0;
  end if;
  if p_basis = 'kalender' then
    return (p_to - p_from + 1)::numeric;
  end if;
  select s.workdays into v_workdays from private.effective_schedule(p_user, null) s;
  v_workdays := coalesce(v_workdays, array[1, 2, 3, 4, 5, 6]::smallint[]);
  select count(*) into v_count
  from generate_series(p_from, p_to, interval '1 day') as g(day)
  where extract(isodow from g.day)::smallint = any (v_workdays)
    and not exists (select 1 from public.public_holidays h where h.holiday_on = g.day::date);
  if p_half is not null then
    return case when v_count > 0 then 0.5 else 0 end;
  end if;
  return v_count::numeric;
end;
$$;

create or replace function private.leave_grant_left(p_grant uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select g.days - coalesce((select sum(u.days) from public.leave_usages u where u.grant_id = g.id), 0)
  from public.leave_grants g where g.id = p_grant
$$;

create or replace function private.leave_available(p_user uuid, p_on date)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(private.leave_grant_left(g.id)), 0)
  from public.leave_grants g
  where g.user_id = p_user and g.starts_on <= p_on and g.expires_on >= p_on
$$;

create or replace function private.leave_pending_days(p_user uuid, p_except uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(r.days), 0)
  from public.leave_requests r
  where r.user_id = p_user and r.status = 'menunggu' and r.uses_balance
    and r.id is distinct from p_except
$$;

create or replace function private.annual_leave_grant(p_user uuid, p_year integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings public.leave_settings;
  v_joined date;
  v_eligible date;
  v_start date := make_date(p_year, 1, 1);
  v_end date := make_date(p_year, 12, 31);
  v_days numeric;
  v_id uuid;
begin
  select id into v_id from public.leave_grants
  where user_id = p_user and year = p_year and kind = 'tahunan';
  if v_id is not null then
    return v_id;
  end if;
  if not private.is_leave_employee(p_user) then
    return null;
  end if;
  select * into v_settings from public.leave_settings where id;
  if v_settings.annual_days <= 0 then
    return null;
  end if;
  select joined_on into v_joined from public.employee_profiles where user_id = p_user;
  if v_joined is null then
    return null;
  end if;
  v_eligible := (v_joined + make_interval(months => v_settings.eligible_after_months))::date;
  if v_eligible > v_end then
    return null;
  end if;
  if v_eligible <= v_start then
    v_days := v_settings.annual_days;
  else
    v_start := v_eligible;
    v_days := case
      when v_settings.prorate_first_year then
        floor(v_settings.annual_days * (13 - extract(month from v_eligible)) / 12 * 2) / 2
      else v_settings.annual_days
    end;
  end if;
  if v_days <= 0 then
    return null;
  end if;
  insert into public.leave_grants (user_id, kind, year, days, starts_on, expires_on)
  values (p_user, 'tahunan', p_year, v_days, v_start, v_end)
  on conflict (user_id, year) where kind = 'tahunan' do nothing
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function private.carry_leave_grant(p_grant uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_grant public.leave_grants;
  v_settings public.leave_settings;
  v_left numeric;
  v_days numeric;
  v_expires date;
  v_id uuid;
begin
  select * into v_grant from public.leave_grants where id = p_grant and kind = 'tahunan';
  if v_grant.id is null then
    return null;
  end if;
  select * into v_settings from public.leave_settings where id;
  if v_settings.carry_over_max <= 0 or not private.is_leave_employee(v_grant.user_id) then
    return null;
  end if;
  v_left := private.leave_grant_left(p_grant);
  v_days := least(v_left, v_settings.carry_over_max);
  if v_days <= 0 then
    return null;
  end if;
  v_expires := (make_date(v_grant.year + 1, v_settings.carry_over_expires_month, 1) + interval '1 month - 1 day')::date;
  insert into public.leave_grants (user_id, kind, year, days, starts_on, expires_on, source_id)
  values (v_grant.user_id, 'sisa_tahun_lalu', v_grant.year + 1, v_days, v_grant.expires_on + 1, v_expires, v_grant.id)
  on conflict (source_id) where kind = 'sisa_tahun_lalu' do nothing
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.leave_daily()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.today_wib();
  v_year integer := extract(year from private.today_wib())::integer;
  v_user uuid;
  v_grant uuid;
  v_count integer := 0;
begin
  for v_user in
    select e.user_id from public.employee_profiles e where private.is_leave_employee(e.user_id)
  loop
    if private.annual_leave_grant(v_user, v_year) is not null then
      v_count := v_count + 1;
    end if;
    if extract(month from v_today) = 12 then
      perform private.annual_leave_grant(v_user, v_year + 1);
    end if;
  end loop;
  for v_grant in
    select g.id from public.leave_grants g
    where g.kind = 'tahunan' and g.expires_on < v_today and g.expires_on >= v_today - 7
      and not exists (
        select 1 from public.leave_grants c where c.source_id = g.id and c.kind = 'sisa_tahun_lalu'
      )
  loop
    perform private.carry_leave_grant(v_grant);
  end loop;
  return v_count;
end;
$$;

select cron.schedule('leave-daily', '10 17 * * *', 'select public.leave_daily()');

create or replace function private.allocate_leave(
  p_user uuid,
  p_on date,
  p_days numeric,
  p_request uuid,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_need numeric := p_days;
  v_grant record;
  v_take numeric;
begin
  perform 1 from public.leave_grants where user_id = p_user for update;
  for v_grant in
    select g.id, private.leave_grant_left(g.id) as left_days
    from public.leave_grants g
    where g.user_id = p_user and g.starts_on <= p_on and g.expires_on >= p_on
    order by g.expires_on, g.starts_on, g.created_at
  loop
    exit when v_need <= 0;
    continue when v_grant.left_days <= 0;
    v_take := least(v_grant.left_days, v_need);
    insert into public.leave_usages (grant_id, request_id, days, note, created_by)
    values (v_grant.id, p_request, v_take, p_note, auth.uid());
    v_need := v_need - v_take;
  end loop;
  if v_need > 0 then
    raise exception 'Saldo cuti tidak cukup. Sisa saldo % hari.',
      to_char(private.leave_available(p_user, p_on), 'FM990.0')
      using errcode = '22023';
  end if;
end;
$$;

create or replace function private.check_leave(
  p_id uuid,
  p_user uuid,
  p_type public.leave_types,
  p_starts_on date,
  p_ends_on date,
  p_half public.leave_half,
  p_attachment_path text,
  p_by_hr boolean
)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := private.today_wib();
  v_gender public.gender_kind;
  v_days numeric;
  v_conflict text;
begin
  if p_starts_on is null or p_ends_on is null then
    raise exception 'Pilih tanggal mulai dan tanggal selesai.' using errcode = '22023';
  end if;
  if p_ends_on < p_starts_on then
    raise exception 'Tanggal selesai tidak boleh sebelum tanggal mulai.' using errcode = '22023';
  end if;
  if p_ends_on - p_starts_on > 366 then
    raise exception 'Satu pengajuan paling lama 1 tahun.' using errcode = '22023';
  end if;
  if p_starts_on < v_today - 30 then
    raise exception 'Pengajuan paling lambat 30 hari setelah tanggal mulai.' using errcode = '22023';
  end if;
  if not p_by_hr and p_type.min_notice_days > 0 and p_starts_on < v_today + p_type.min_notice_days then
    raise exception '% diajukan paling lambat % hari sebelumnya.', p_type.name, p_type.min_notice_days
      using errcode = '22023';
  end if;
  if p_half is not null and (not p_type.allow_half_day or p_starts_on <> p_ends_on) then
    raise exception 'Setengah hari hanya untuk satu tanggal dan jenis yang mengizinkannya.' using errcode = '22023';
  end if;
  if p_type.gender is not null then
    select gender into v_gender from public.employee_personal where user_id = p_user;
    if v_gender is not null and v_gender <> p_type.gender then
      raise exception '% tidak berlaku untuk karyawan ini.', p_type.name using errcode = '22023';
    end if;
  end if;
  v_days := private.leave_day_count(p_user, p_starts_on, p_ends_on, p_type.day_basis, p_half);
  if v_days <= 0 then
    raise exception 'Tanggal yang dipilih bukan hari kerja.' using errcode = '22023';
  end if;
  if p_type.max_days is not null and v_days > p_type.max_days then
    raise exception '% paling lama % hari.', p_type.name, p_type.max_days using errcode = '22023';
  end if;
  if p_attachment_path is null and (
    p_type.attachment_rule = 'wajib' or (p_type.attachment_rule = 'lebih_dari_sehari' and v_days > 1)
  ) then
    raise exception 'Lampirkan surat pendukung untuk %.', lower(p_type.name) using errcode = '22023';
  end if;
  if p_attachment_path is not null and split_part(p_attachment_path, '/', 1) <> p_user::text then
    raise exception 'Lampiran tidak dikenal. Unggah ulang.' using errcode = '22023';
  end if;
  select r.number into v_conflict
  from public.leave_requests r
  where r.user_id = p_user and r.status in ('menunggu', 'disetujui')
    and r.id is distinct from p_id
    and daterange(r.starts_on, r.ends_on, '[]') && daterange(p_starts_on, p_ends_on, '[]')
    and not (r.half is not null and p_half is not null and r.half <> p_half)
  limit 1;
  if v_conflict is not null then
    raise exception 'Tanggal itu sudah ada di pengajuan %.', v_conflict using errcode = '22023';
  end if;
  if p_half is null and exists (
    select 1 from public.attendance_records a
    where a.user_id = p_user and a.work_date between p_starts_on and p_ends_on
  ) then
    raise exception 'Ada absen masuk di tanggal yang dipilih. Pilih tanggal lain atau ajukan setengah hari.'
      using errcode = '22023';
  end if;
  if p_type.uses_balance
    and private.leave_available(p_user, p_starts_on) - private.leave_pending_days(p_user, p_id) < v_days then
    raise exception 'Saldo cuti tidak cukup. Sisa saldo % hari, termasuk yang sedang diajukan.',
      to_char(greatest(private.leave_available(p_user, p_starts_on) - private.leave_pending_days(p_user, p_id), 0), 'FM990.0')
      using errcode = '22023';
  end if;
  return v_days;
end;
$$;

create or replace function public.leave_day_preview(
  p_type uuid,
  p_starts_on date,
  p_ends_on date,
  p_half public.leave_half default null,
  p_user uuid default null
)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := coalesce(p_user, auth.uid());
  v_type public.leave_types;
begin
  if auth.uid() is null or (v_user <> auth.uid() and not private.is_hr()) then
    raise exception 'Tidak berhak melihat hitungan ini.' using errcode = '42501';
  end if;
  select * into v_type from public.leave_types where id = p_type and is_active;
  if v_type.id is null then
    return 0;
  end if;
  return private.leave_day_count(
    v_user, p_starts_on, p_ends_on, v_type.day_basis,
    case when v_type.allow_half_day and p_starts_on = p_ends_on then p_half end
  );
end;
$$;

create or replace function public.leave_balance(p_user uuid default null)
returns table (
  available numeric,
  pending numeric,
  annual numeric,
  carried numeric,
  adjusted numeric,
  used numeric,
  carry_expires_on date,
  next_grant_on date,
  eligible_on date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := coalesce(p_user, auth.uid());
  v_today date := private.today_wib();
  v_settings public.leave_settings;
  v_joined date;
begin
  if auth.uid() is null or not private.reads_leave_of(v_user) then
    raise exception 'Tidak berhak melihat saldo cuti ini.' using errcode = '42501';
  end if;
  select * into v_settings from public.leave_settings where id;
  select joined_on into v_joined from public.employee_profiles where user_id = v_user;
  return query
  with valid as (
    select g.*, private.leave_grant_left(g.id) as left_days
    from public.leave_grants g
    where g.user_id = v_user and g.starts_on <= v_today and g.expires_on >= v_today
  )
  select
    coalesce((select sum(left_days) from valid), 0)::numeric,
    private.leave_pending_days(v_user, null),
    coalesce((select sum(days) from valid where kind = 'tahunan'), 0)::numeric,
    coalesce((select sum(days) from valid where kind = 'sisa_tahun_lalu'), 0)::numeric,
    coalesce((select sum(days) from valid where kind = 'penyesuaian'), 0)::numeric,
    coalesce((select sum(days - left_days) from valid), 0)::numeric,
    (select min(expires_on) from valid where kind = 'sisa_tahun_lalu' and left_days > 0),
    (select min(g.starts_on) from public.leave_grants g where g.user_id = v_user and g.starts_on > v_today),
    case when v_joined is null then null
      else (v_joined + make_interval(months => v_settings.eligible_after_months))::date end;
end;
$$;

create or replace function private.start_leave_approval(p_id uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.approval_advance('cuti', p_id, p_user, null);
end;
$$;

create or replace function public.request_leave(
  p_type uuid,
  p_starts_on date,
  p_ends_on date,
  p_reason text,
  p_half public.leave_half default null,
  p_handover text default null,
  p_attachment_path text default null,
  p_attachment_type text default null,
  p_user uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_user uuid := coalesce(p_user, auth.uid());
  v_by_hr boolean := coalesce(p_user, auth.uid()) <> auth.uid();
  v_type public.leave_types;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_handover text := nullif(btrim(coalesce(p_handover, '')), '');
  v_days numeric;
  v_id uuid;
begin
  if v_actor is null or not private.person_active(v_actor) then
    raise exception 'Sesi berakhir. Silakan masuk lagi.' using errcode = '42501';
  end if;
  if v_by_hr and not private.is_hr() then
    raise exception 'Pengajuan untuk karyawan lain dibuat oleh HR.' using errcode = '42501';
  end if;
  if not private.is_leave_employee(v_user) then
    raise exception 'Akun ini tidak memakai cuti dan izin.' using errcode = '22023';
  end if;
  select * into v_type from public.leave_types where id = p_type and is_active;
  if v_type.id is null then
    raise exception 'Pilih jenis cuti atau izin.' using errcode = '22023';
  end if;
  if char_length(v_reason) not between 5 and 500 then
    raise exception 'Tulis alasan 5 sampai 500 karakter.' using errcode = '22023';
  end if;
  if v_handover is not null and char_length(v_handover) not between 3 and 300 then
    raise exception 'Serah terima tugas 3 sampai 300 karakter.' using errcode = '22023';
  end if;
  if (p_attachment_path is null) <> (p_attachment_type is null) then
    raise exception 'Lampiran tidak lengkap. Unggah ulang.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('cuti:' || v_user::text));
  v_days := private.check_leave(null, v_user, v_type, p_starts_on, p_ends_on, p_half, p_attachment_path, v_by_hr);
  insert into public.leave_requests (
    number, user_id, type_id, type_name, uses_balance, paid, starts_on, ends_on, half, days,
    reason, handover, attachment_path, attachment_type, requested_by
  ) values (
    private.leave_number(), v_user, v_type.id, v_type.name, v_type.uses_balance, v_type.paid,
    p_starts_on, p_ends_on, p_half, v_days, v_reason, v_handover, p_attachment_path, p_attachment_type, v_actor
  ) returning id into v_id;
  perform private.start_leave_approval(v_id, v_user);
  return v_id;
end;
$$;

create or replace function public.update_leave_request(
  p_id uuid,
  p_type uuid,
  p_starts_on date,
  p_ends_on date,
  p_reason text,
  p_half public.leave_half default null,
  p_handover text default null,
  p_attachment_path text default null,
  p_attachment_type text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.leave_requests;
  v_type public.leave_types;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_handover text := nullif(btrim(coalesce(p_handover, '')), '');
  v_days numeric;
begin
  if auth.uid() is null then
    raise exception 'Sesi berakhir. Silakan masuk lagi.' using errcode = '42501';
  end if;
  select * into v_row from public.leave_requests where id = p_id for update;
  if v_row.id is null or (v_row.user_id <> auth.uid() and v_row.requested_by <> auth.uid() and not private.is_hr()) then
    raise exception 'Pengajuan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status <> 'menunggu' then
    raise exception 'Pengajuan yang sudah diputuskan tidak bisa diubah.' using errcode = '22023';
  end if;
  if exists (select 1 from public.approval_stamps s where s.doc_type = 'cuti' and s.doc_id = p_id) then
    raise exception 'Pengajuan sudah ditandatangani penyetuju. Batalkan lalu ajukan ulang.' using errcode = '22023';
  end if;
  select * into v_type from public.leave_types where id = p_type and is_active;
  if v_type.id is null then
    raise exception 'Pilih jenis cuti atau izin.' using errcode = '22023';
  end if;
  if char_length(v_reason) not between 5 and 500 then
    raise exception 'Tulis alasan 5 sampai 500 karakter.' using errcode = '22023';
  end if;
  if v_handover is not null and char_length(v_handover) not between 3 and 300 then
    raise exception 'Serah terima tugas 3 sampai 300 karakter.' using errcode = '22023';
  end if;
  if (p_attachment_path is null) <> (p_attachment_type is null) then
    raise exception 'Lampiran tidak lengkap. Unggah ulang.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('cuti:' || v_row.user_id::text));
  v_days := private.check_leave(
    p_id, v_row.user_id, v_type, p_starts_on, p_ends_on, p_half, p_attachment_path, auth.uid() <> v_row.user_id
  );
  update public.leave_requests
  set type_id = v_type.id, type_name = v_type.name, uses_balance = v_type.uses_balance, paid = v_type.paid,
      starts_on = p_starts_on, ends_on = p_ends_on, half = p_half, days = v_days, reason = v_reason,
      handover = v_handover, attachment_path = p_attachment_path, attachment_type = p_attachment_type
  where id = p_id;
end;
$$;

create or replace function public.cancel_leave_request(p_id uuid, p_note text default null)
returns public.leave_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.leave_requests;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_own boolean;
  v_hr boolean := private.is_hr();
begin
  if auth.uid() is null then
    raise exception 'Sesi berakhir. Silakan masuk lagi.' using errcode = '42501';
  end if;
  select * into v_row from public.leave_requests where id = p_id for update;
  v_own := v_row.user_id = auth.uid() or v_row.requested_by = auth.uid();
  if v_row.id is null or not (v_own or v_hr) then
    raise exception 'Pengajuan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status not in ('menunggu', 'disetujui') then
    raise exception 'Pengajuan ini sudah selesai.' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Catatan maksimal 500 karakter.' using errcode = '22023';
  end if;
  if v_row.status = 'disetujui' then
    if v_hr and v_row.user_id <> auth.uid() then
      if v_note is null or char_length(v_note) < 5 then
        raise exception 'Tulis alasan pembatalan minimal 5 karakter.' using errcode = '22023';
      end if;
    elsif v_row.starts_on <= private.today_wib() then
      raise exception 'Cuti yang sudah berjalan dibatalkan oleh HR.' using errcode = '22023';
    end if;
    delete from public.leave_usages where request_id = p_id;
  end if;
  update public.leave_requests
  set status = 'dibatalkan', cancelled_by = auth.uid(), cancelled_at = now(), cancel_note = v_note
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Pengajuan dibatalkan'
  where doc_type = 'cuti' and doc_id = p_id and status = 'menunggu';
  return v_row.status;
end;
$$;

create or replace function private.leave_content(p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id, 'number', r.number, 'user_id', r.user_id, 'type_name', r.type_name,
    'starts_on', r.starts_on, 'ends_on', r.ends_on, 'half', r.half, 'days', r.days,
    'reason', r.reason, 'handover', r.handover, 'attachment_path', r.attachment_path
  )::text
  from public.leave_requests r where r.id = p_id
$$;

create or replace function public.decide_leave_request(
  p_actor uuid,
  p_id uuid,
  p_decision public.approval_decision,
  p_note text default null,
  p_user_agent text default null,
  p_lat numeric default null,
  p_lng numeric default null,
  p_method public.signature_method default 'password',
  p_credential_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.leave_requests;
  v_task public.approval_tasks;
  v_is_owner boolean;
  v_role public.app_role;
  v_name text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_now timestamptz := now();
  v_hash text;
  v_code text;
  v_stamp uuid;
  v_next uuid;
begin
  perform set_config('request.jwt.claim.sub', p_actor::text, true);
  if p_method = 'biometrik' and not exists (
    select 1 from public.webauthn_credentials
    where user_id = p_actor and credential_id = p_credential_id and revoked_at is null
  ) then
    raise exception 'Sidik jari tidak terdaftar untuk akun ini.' using errcode = '42501';
  end if;

  select * into v_row from public.leave_requests where id = p_id for update;
  if v_row.id is null then
    raise exception 'Pengajuan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status <> 'menunggu' then
    raise exception 'Pengajuan ini sudah diputuskan atau dibatalkan.' using errcode = '22023';
  end if;
  if v_row.user_id = p_actor then
    raise exception 'Pengajuan sendiri tidak bisa diputuskan sendiri.' using errcode = '42501';
  end if;
  select exists (
    select 1 from public.user_roles r where r.user_id = p_actor and r.role = 'owner'
  ) and private.person_active(p_actor) into v_is_owner;

  v_task := private.approval_current_task('cuti', p_id);
  if v_task.id is null then
    perform private.approval_advance('cuti', p_id, v_row.user_id, null);
    v_task := private.approval_current_task('cuti', p_id);
  end if;
  if not v_is_owner and (v_task.id is null or not (p_actor = any (v_task.assignee_ids))) then
    raise exception 'Pengajuan ini sedang menunggu penyetuju lain.' using errcode = '42501';
  end if;
  if p_decision = 'ditolak' and (v_note is null or length(v_note) < 5) then
    raise exception 'Tulis alasan penolakan minimal 5 karakter.' using errcode = '22023';
  end if;
  if length(coalesce(v_note, '')) > 500 then
    raise exception 'Catatan maksimal 500 karakter.' using errcode = '22023';
  end if;

  select max(p.full_name) into v_name from public.profiles p where p.id = p_actor;
  v_role := case
    when v_is_owner then 'owner'::public.app_role
    else coalesce(
      (select pos.default_role from public.positions pos where pos.id = v_task.position_id),
      (select r.role from public.user_roles r where r.user_id = p_actor order by r.is_primary desc limit 1)
    )
  end;

  v_hash := private.sha256_hex(private.document_content('cuti', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'cuti', p_id, v_row.user_id, p_decision, p_actor,
    coalesce(nullif(btrim(v_name), ''), 'Tanpa nama'), v_role, v_now, left(p_user_agent, 500),
    round(p_lat, 6), round(p_lng, 6), v_note, v_hash, v_code, p_method,
    case when p_method = 'biometrik' then p_credential_id end
  ) returning id into v_stamp;
  if p_method = 'biometrik' then
    update public.webauthn_credentials set last_used_at = v_now where credential_id = p_credential_id;
  end if;

  if v_task.id is not null then
    update public.approval_tasks
    set status = p_decision::text::public.approval_task_status,
        acted_by = p_actor,
        acted_at = v_now,
        note = case
          when not (p_actor = any (v_task.assignee_ids)) then coalesce(v_note, 'Diputuskan Direktur Utama')
          else v_note
        end,
        stamp_id = v_stamp
    where id = v_task.id;
  end if;

  if p_decision = 'disetujui' and not v_is_owner then
    v_next := private.approval_advance('cuti', p_id, v_row.user_id, null);
    if v_next is not null then
      return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', false);
    end if;
  end if;

  if p_decision = 'disetujui' and v_row.half is null and exists (
    select 1 from public.attendance_records a
    where a.user_id = v_row.user_id and a.work_date between v_row.starts_on and v_row.ends_on
  ) then
    raise exception 'Karyawan sudah absen masuk di tanggal cuti. Tolak pengajuan ini.' using errcode = '22023';
  end if;
  if p_decision = 'disetujui' and v_row.uses_balance then
    perform private.allocate_leave(v_row.user_id, v_row.starts_on, v_row.days, p_id, null);
  end if;

  update public.leave_requests
  set status = p_decision::text::public.leave_status, decided_by = p_actor, decided_at = v_now,
      decision_note = v_note
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'cuti' and doc_id = p_id and status = 'menunggu';

  return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', true);
end;
$$;

create or replace function public.adjust_leave_balance(p_user uuid, p_days numeric, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := btrim(coalesce(p_note, ''));
  v_today date := private.today_wib();
begin
  if auth.uid() is null or not private.is_hr() then
    raise exception 'Hanya HR yang bisa mengubah saldo cuti.' using errcode = '42501';
  end if;
  if p_user = auth.uid() and not private.has_role('owner') then
    raise exception 'Saldo cuti sendiri diubah oleh HR lain.' using errcode = '42501';
  end if;
  if not private.is_leave_employee(p_user) then
    raise exception 'Karyawan tidak ditemukan.' using errcode = '22023';
  end if;
  if p_days is null or p_days = 0 or abs(p_days) > 60 or p_days * 2 <> round(p_days * 2) then
    raise exception 'Isi jumlah hari kelipatan 0,5, paling banyak 60.' using errcode = '22023';
  end if;
  if char_length(v_note) not between 5 and 300 then
    raise exception 'Tulis alasan 5 sampai 300 karakter.' using errcode = '22023';
  end if;
  if p_days > 0 then
    insert into public.leave_grants (user_id, kind, year, days, starts_on, expires_on, note, created_by)
    values (
      p_user, 'penyesuaian', extract(year from v_today)::smallint, p_days, v_today,
      make_date(extract(year from v_today)::integer, 12, 31), v_note, auth.uid()
    );
  else
    perform private.allocate_leave(p_user, v_today, abs(p_days), null, v_note);
  end if;
end;
$$;

create or replace function public.save_leave_settings(
  p_annual_days numeric,
  p_eligible_after_months integer,
  p_prorate_first_year boolean,
  p_carry_over_max numeric,
  p_carry_over_expires_month integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.manages_leave_rules() then
    raise exception 'Hanya owner dan manajer HR yang bisa mengubah aturan cuti.' using errcode = '42501';
  end if;
  if p_annual_days is null or p_annual_days not between 0 and 60 or p_annual_days * 2 <> round(p_annual_days * 2) then
    raise exception 'Hak cuti tahunan 0 sampai 60 hari, kelipatan 0,5.' using errcode = '22023';
  end if;
  if p_eligible_after_months is null or p_eligible_after_months not between 0 and 36 then
    raise exception 'Masa kerja sebelum berhak cuti 0 sampai 36 bulan.' using errcode = '22023';
  end if;
  if p_carry_over_max is null or p_carry_over_max not between 0 and 60 or p_carry_over_max * 2 <> round(p_carry_over_max * 2) then
    raise exception 'Sisa cuti yang dibawa 0 sampai 60 hari, kelipatan 0,5.' using errcode = '22023';
  end if;
  if p_carry_over_expires_month is null or p_carry_over_expires_month not between 1 and 12 then
    raise exception 'Pilih bulan berakhirnya sisa cuti.' using errcode = '22023';
  end if;
  update public.leave_settings
  set annual_days = p_annual_days, eligible_after_months = p_eligible_after_months,
      prorate_first_year = coalesce(p_prorate_first_year, true), carry_over_max = p_carry_over_max,
      carry_over_expires_month = p_carry_over_expires_month, updated_by = auth.uid()
  where id;
end;
$$;

create or replace function public.save_leave_type(
  p_name text,
  p_uses_balance boolean,
  p_paid boolean,
  p_attachment_rule public.leave_attachment_rule,
  p_day_basis public.leave_day_basis,
  p_allow_half_day boolean,
  p_min_notice_days integer,
  p_max_days integer default null,
  p_gender public.gender_kind default null,
  p_description text default null,
  p_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_description text := nullif(btrim(coalesce(p_description, '')), '');
  v_id uuid := p_id;
begin
  if auth.uid() is null or not private.manages_leave_rules() then
    raise exception 'Hanya owner dan manajer HR yang bisa mengubah jenis cuti.' using errcode = '42501';
  end if;
  if char_length(v_name) not between 3 and 60 then
    raise exception 'Isi nama jenis 3 sampai 60 karakter.' using errcode = '22023';
  end if;
  if v_description is not null and char_length(v_description) not between 3 and 300 then
    raise exception 'Keterangan 3 sampai 300 karakter.' using errcode = '22023';
  end if;
  if p_attachment_rule is null or p_day_basis is null then
    raise exception 'Lengkapi aturan jenis cuti.' using errcode = '22023';
  end if;
  if coalesce(p_allow_half_day, false) and p_day_basis = 'kalender' then
    raise exception 'Setengah hari hanya untuk jenis yang dihitung hari kerja.' using errcode = '22023';
  end if;
  if coalesce(p_uses_balance, false) and p_day_basis = 'kalender' then
    raise exception 'Jenis yang memotong saldo dihitung hari kerja.' using errcode = '22023';
  end if;
  if p_max_days is not null and p_max_days not between 1 and 365 then
    raise exception 'Batas hari 1 sampai 365.' using errcode = '22023';
  end if;
  if coalesce(p_min_notice_days, -1) not between 0 and 90 then
    raise exception 'Pemberitahuan sebelumnya 0 sampai 90 hari.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.leave_types
    where lower(name) = lower(v_name) and is_active and id is distinct from v_id
  ) then
    raise exception 'Nama jenis sudah dipakai.' using errcode = '23505';
  end if;
  if v_id is null then
    insert into public.leave_types (
      name, description, uses_balance, paid, attachment_rule, day_basis, max_days, min_notice_days,
      allow_half_day, gender, sort_order, created_by, updated_by
    ) values (
      v_name, v_description, coalesce(p_uses_balance, false), coalesce(p_paid, true), p_attachment_rule,
      p_day_basis, p_max_days, p_min_notice_days, coalesce(p_allow_half_day, false), p_gender,
      coalesce((select max(sort_order) from public.leave_types), 0) + 10, auth.uid(), auth.uid()
    ) returning id into v_id;
  else
    update public.leave_types
    set name = v_name, description = v_description, uses_balance = coalesce(p_uses_balance, false),
        paid = coalesce(p_paid, true), attachment_rule = p_attachment_rule, day_basis = p_day_basis,
        max_days = p_max_days, min_notice_days = p_min_notice_days,
        allow_half_day = coalesce(p_allow_half_day, false), gender = p_gender, updated_by = auth.uid()
    where id = v_id and is_active;
    if not found then
      raise exception 'Jenis cuti tidak ditemukan.' using errcode = '22023';
    end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.remove_leave_type(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.manages_leave_rules() then
    raise exception 'Hanya owner dan manajer HR yang bisa mengubah jenis cuti.' using errcode = '42501';
  end if;
  update public.leave_types set is_active = false, updated_by = auth.uid()
  where id = p_id and is_active;
  if not found then
    raise exception 'Jenis cuti tidak ditemukan.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.save_public_holiday(
  p_on date,
  p_name text,
  p_kind public.holiday_kind
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
begin
  if auth.uid() is null or not private.is_hr() then
    raise exception 'Hanya HR yang bisa mengubah hari libur.' using errcode = '42501';
  end if;
  if p_on is null then
    raise exception 'Pilih tanggal libur.' using errcode = '22023';
  end if;
  if char_length(v_name) not between 3 and 100 then
    raise exception 'Isi nama hari libur 3 sampai 100 karakter.' using errcode = '22023';
  end if;
  if p_kind is null then
    raise exception 'Pilih jenis hari libur.' using errcode = '22023';
  end if;
  insert into public.public_holidays (holiday_on, name, kind, created_by)
  values (p_on, v_name, p_kind, auth.uid())
  on conflict (holiday_on) do update set name = excluded.name, kind = excluded.kind;
end;
$$;

create or replace function public.remove_public_holiday(p_on date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.is_hr() then
    raise exception 'Hanya HR yang bisa mengubah hari libur.' using errcode = '42501';
  end if;
  delete from public.public_holidays where holiday_on = p_on;
  if not found then
    raise exception 'Hari libur tidak ditemukan.' using errcode = '22023';
  end if;
end;
$$;

revoke all on function private.reads_leave_of(uuid) from public, anon;
grant execute on function private.reads_leave_of(uuid) to authenticated;
revoke all on function private.manages_leave_rules() from public, anon;
grant execute on function private.manages_leave_rules() to authenticated;
revoke all on function private.is_leave_employee(uuid) from public, anon, authenticated;
revoke all on function private.leave_number() from public, anon, authenticated;
revoke all on function private.leave_day_count(uuid, date, date, public.leave_day_basis, public.leave_half) from public, anon, authenticated;
revoke all on function private.leave_grant_left(uuid) from public, anon, authenticated;
revoke all on function private.leave_available(uuid, date) from public, anon, authenticated;
revoke all on function private.leave_pending_days(uuid, uuid) from public, anon, authenticated;
revoke all on function private.annual_leave_grant(uuid, integer) from public, anon, authenticated;
revoke all on function private.carry_leave_grant(uuid) from public, anon, authenticated;
revoke all on function private.allocate_leave(uuid, date, numeric, uuid, text) from public, anon, authenticated;
revoke all on function private.check_leave(uuid, uuid, public.leave_types, date, date, public.leave_half, text, boolean) from public, anon, authenticated;
revoke all on function private.start_leave_approval(uuid, uuid) from public, anon, authenticated;
revoke all on function private.leave_content(uuid) from public, anon, authenticated;
revoke all on function public.leave_daily() from public, anon, authenticated;
grant execute on function public.leave_daily() to service_role;
revoke all on function public.leave_day_preview(uuid, date, date, public.leave_half, uuid) from public, anon;
grant execute on function public.leave_day_preview(uuid, date, date, public.leave_half, uuid) to authenticated;
revoke all on function public.leave_balance(uuid) from public, anon;
grant execute on function public.leave_balance(uuid) to authenticated;
revoke all on function public.request_leave(uuid, date, date, text, public.leave_half, text, text, text, uuid) from public, anon;
grant execute on function public.request_leave(uuid, date, date, text, public.leave_half, text, text, text, uuid) to authenticated;
revoke all on function public.update_leave_request(uuid, uuid, date, date, text, public.leave_half, text, text, text) from public, anon;
grant execute on function public.update_leave_request(uuid, uuid, date, date, text, public.leave_half, text, text, text) to authenticated;
revoke all on function public.cancel_leave_request(uuid, text) from public, anon;
grant execute on function public.cancel_leave_request(uuid, text) to authenticated;
revoke all on function public.decide_leave_request(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) from public, anon, authenticated;
grant execute on function public.decide_leave_request(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) to service_role;
revoke all on function public.adjust_leave_balance(uuid, numeric, text) from public, anon;
grant execute on function public.adjust_leave_balance(uuid, numeric, text) to authenticated;
revoke all on function public.save_leave_settings(numeric, integer, boolean, numeric, integer) from public, anon;
grant execute on function public.save_leave_settings(numeric, integer, boolean, numeric, integer) to authenticated;
revoke all on function public.save_leave_type(text, boolean, boolean, public.leave_attachment_rule, public.leave_day_basis, boolean, integer, integer, public.gender_kind, text, uuid) from public, anon;
grant execute on function public.save_leave_type(text, boolean, boolean, public.leave_attachment_rule, public.leave_day_basis, boolean, integer, integer, public.gender_kind, text, uuid) to authenticated;
revoke all on function public.remove_leave_type(uuid) from public, anon;
grant execute on function public.remove_leave_type(uuid) to authenticated;
revoke all on function public.save_public_holiday(date, text, public.holiday_kind) from public, anon;
grant execute on function public.save_public_holiday(date, text, public.holiday_kind) to authenticated;
revoke all on function public.remove_public_holiday(date) from public, anon;
grant execute on function public.remove_public_holiday(date) to authenticated;

select public.leave_daily();

alter publication supabase_realtime add table public.leave_settings, public.leave_types, public.public_holidays,
  public.leave_requests, public.leave_grants, public.leave_usages;
