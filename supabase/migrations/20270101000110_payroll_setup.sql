create or replace function private.is_payroll()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role('owner', 'finance', 'finance_manager')
$$;

create table public.payroll_settings (
  id boolean primary key default true check (id),
  period_start_day smallint not null default 1 check (period_start_day between 1 and 28),
  pay_day smallint not null default 1 check (pay_day between 1 and 28),
  pay_next_month boolean not null default true,
  deduct_late boolean not null default true,
  late_mode public.payroll_late_mode not null default 'per_menit',
  late_amount bigint not null default 0 check (late_amount between 0 and 10000000),
  deduct_early_leave boolean not null default true,
  half_day_minutes smallint not null default 240 check (half_day_minutes between 30 and 480),
  deduct_absent boolean not null default true,
  forgot_clock_out_present boolean not null default true,
  max_deduction_percent smallint not null default 50 check (max_deduction_percent between 0 and 100),
  late_reminder_count smallint not null default 3 check (late_reminder_count between 0 and 31),
  bpjs_enabled boolean not null default true,
  pph21_enabled boolean not null default true,
  job_cost_percent numeric(4, 2) not null default 5 check (job_cost_percent between 0 and 100),
  job_cost_annual_max bigint not null default 6000000 check (job_cost_annual_max between 0 and 1000000000),
  daily_free_max bigint not null default 450000 check (daily_free_max between 0 and 100000000),
  daily_rate numeric(5, 2) not null default 0.5 check (daily_rate between 0 and 100),
  daily_max bigint not null default 2500000 check (daily_max between 0 and 100000000),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id),
  constraint payroll_settings_daily check (daily_max >= daily_free_max)
);
insert into public.payroll_settings (id) values (true) on conflict do nothing;

create table public.payroll_components (
  id uuid primary key default gen_random_uuid(),
  system_key text unique check (system_key in ('gaji_pokok', 'tunjangan_tetap')),
  name text not null check (char_length(name) between 3 and 60),
  kind public.payroll_component_kind not null,
  calc public.payroll_calc not null,
  default_amount bigint not null default 0 check (default_amount between 0 and 10000000000),
  default_percent numeric(5, 2) check (default_percent is null or default_percent between 0.01 and 100),
  taxable boolean not null default true,
  bpjs_base boolean not null default false,
  overtime_base boolean not null default false,
  sort_order smallint not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  updated_by uuid references public.profiles (id),
  constraint payroll_components_percent check ((calc = 'persen_upah') = (default_percent is not null)),
  constraint payroll_components_system check (system_key is null or (kind = 'tambahan' and calc = 'tetap')),
  constraint payroll_components_base check (
    not (bpjs_base or overtime_base) or (kind = 'tambahan' and calc = 'tetap')
  )
);
create unique index payroll_components_name_active on public.payroll_components (lower(name)) where is_active;

create table public.payroll_employee_components (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  component_id uuid not null references public.payroll_components (id),
  amount bigint check (amount is null or amount between 0 and 10000000000),
  percent numeric(5, 2) check (percent is null or percent between 0.01 and 100),
  effective_from date not null,
  effective_to date,
  note text check (note is null or char_length(note) between 3 and 300),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint payroll_employee_components_dates check (effective_to is null or effective_to >= effective_from),
  constraint payroll_employee_components_value check ((amount is null) <> (percent is null))
);
create unique index payroll_employee_components_open on public.payroll_employee_components (user_id, component_id)
  where effective_to is null;
create index payroll_employee_components_user_idx on public.payroll_employee_components (user_id, effective_from desc);

create table public.pph21_ptkp (
  status text primary key check (status ~ '^(TK|K)/[0-3]$'),
  annual_amount bigint not null check (annual_amount between 0 and 1000000000),
  category public.ter_category not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);

create table public.payroll_employee_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  ptkp_status text not null default 'TK/0' references public.pph21_ptkp (status),
  pph21 boolean not null default true,
  bpjs_kesehatan boolean not null default true,
  bpjs_jht boolean not null default true,
  bpjs_jp boolean not null default true,
  bpjs_jkk_jkm boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);

create table public.bpjs_rates (
  id uuid primary key default gen_random_uuid(),
  program public.bpjs_program not null,
  employer_percent numeric(5, 2) not null check (employer_percent between 0 and 20),
  employee_percent numeric(5, 2) not null check (employee_percent between 0 and 20),
  wage_cap bigint check (wage_cap is null or wage_cap between 1 and 1000000000),
  effective_from date not null,
  note text check (note is null or char_length(note) between 3 and 200),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  unique (program, effective_from)
);

create table public.pph21_brackets (
  id uuid primary key default gen_random_uuid(),
  scheme public.pph21_scheme not null,
  lower_bound bigint not null check (lower_bound between 0 and 100000000000),
  upper_bound bigint check (upper_bound is null or upper_bound between 0 and 100000000000),
  rate numeric(5, 2) not null check (rate between 0 and 100),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id),
  constraint pph21_brackets_bounds check (upper_bound is null or upper_bound >= lower_bound),
  unique (scheme, lower_bound)
);

create trigger set_updated_at before update on public.payroll_settings
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.payroll_components
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.pph21_ptkp
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.payroll_employee_settings
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.pph21_brackets
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.payroll_settings
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.payroll_components
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.payroll_employee_components
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.pph21_ptkp
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.payroll_employee_settings
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.bpjs_rates
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.pph21_brackets
  for each row execute function private.audit_row();

alter table public.payroll_settings enable row level security;
alter table public.payroll_components enable row level security;
alter table public.payroll_employee_components enable row level security;
alter table public.pph21_ptkp enable row level security;
alter table public.payroll_employee_settings enable row level security;
alter table public.bpjs_rates enable row level security;
alter table public.pph21_brackets enable row level security;
revoke all on public.payroll_settings, public.payroll_components, public.payroll_employee_components,
  public.pph21_ptkp, public.payroll_employee_settings, public.bpjs_rates, public.pph21_brackets
  from anon, authenticated;
grant select on public.payroll_settings, public.payroll_components, public.payroll_employee_components,
  public.pph21_ptkp, public.payroll_employee_settings, public.bpjs_rates, public.pph21_brackets
  to authenticated;
grant all on public.payroll_settings, public.payroll_components, public.payroll_employee_components,
  public.pph21_ptkp, public.payroll_employee_settings, public.bpjs_rates, public.pph21_brackets
  to service_role;

create policy "aturan gaji: owner dan keuangan" on public.payroll_settings
  for select to authenticated using (private.is_payroll());
create policy "komponen gaji: owner dan keuangan" on public.payroll_components
  for select to authenticated using (private.is_payroll());
create policy "komponen gaji karyawan: pemilik, owner, dan keuangan" on public.payroll_employee_components
  for select to authenticated using (private.sees_sensitive(user_id));
create policy "ptkp: owner dan keuangan" on public.pph21_ptkp
  for select to authenticated using (private.is_payroll());
create policy "pajak dan bpjs karyawan: pemilik, owner, dan keuangan" on public.payroll_employee_settings
  for select to authenticated using (private.sees_sensitive(user_id));
create policy "tarif bpjs: owner dan keuangan" on public.bpjs_rates
  for select to authenticated using (private.is_payroll());
create policy "tarif pph 21: owner dan keuangan" on public.pph21_brackets
  for select to authenticated using (private.is_payroll());

create or replace function private.require_payroll()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sesi berakhir. Silakan masuk lagi.' using errcode = '42501';
  end if;
  if not private.is_payroll() then
    raise exception 'Hanya Direktur Utama dan keuangan yang bisa mengatur gaji.' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.save_payroll_settings(
  p_period_start_day integer,
  p_pay_day integer,
  p_pay_next_month boolean,
  p_deduct_late boolean,
  p_late_mode public.payroll_late_mode,
  p_late_amount bigint,
  p_deduct_early_leave boolean,
  p_half_day_minutes integer,
  p_deduct_absent boolean,
  p_forgot_clock_out_present boolean,
  p_max_deduction_percent integer,
  p_late_reminder_count integer,
  p_bpjs_enabled boolean,
  p_pph21_enabled boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_payroll();
  if coalesce(p_period_start_day, 0) not between 1 and 28 then
    raise exception 'Periode mulai tanggal 1 sampai 28.' using errcode = '22023';
  end if;
  if coalesce(p_pay_day, 0) not between 1 and 28 then
    raise exception 'Tanggal gajian 1 sampai 28.' using errcode = '22023';
  end if;
  if p_late_mode is null then
    raise exception 'Pilih cara potong terlambat.' using errcode = '22023';
  end if;
  if coalesce(p_late_amount, -1) not between 0 and 10000000 then
    raise exception 'Potongan per kejadian 0 sampai Rp10.000.000.' using errcode = '22023';
  end if;
  if p_late_mode = 'per_kejadian' and coalesce(p_deduct_late, false) and p_late_amount = 0 then
    raise exception 'Isi potongan per kejadian terlambat.' using errcode = '22023';
  end if;
  if coalesce(p_half_day_minutes, 0) not between 30 and 480 then
    raise exception 'Batas setengah hari 30 sampai 480 menit.' using errcode = '22023';
  end if;
  if coalesce(p_max_deduction_percent, -1) not between 0 and 100 then
    raise exception 'Batas potongan 0 sampai 100 persen.' using errcode = '22023';
  end if;
  if coalesce(p_late_reminder_count, -1) not between 0 and 31 then
    raise exception 'Pengingat terlambat 0 sampai 31 kali.' using errcode = '22023';
  end if;
  update public.payroll_settings
  set period_start_day = p_period_start_day, pay_day = p_pay_day,
      pay_next_month = coalesce(p_pay_next_month, true), deduct_late = coalesce(p_deduct_late, true),
      late_mode = p_late_mode, late_amount = p_late_amount,
      deduct_early_leave = coalesce(p_deduct_early_leave, true), half_day_minutes = p_half_day_minutes,
      deduct_absent = coalesce(p_deduct_absent, true),
      forgot_clock_out_present = coalesce(p_forgot_clock_out_present, true),
      max_deduction_percent = p_max_deduction_percent, late_reminder_count = p_late_reminder_count,
      bpjs_enabled = coalesce(p_bpjs_enabled, true), pph21_enabled = coalesce(p_pph21_enabled, true),
      updated_by = auth.uid()
  where id;
end;
$$;

create or replace function public.save_pph21_settings(
  p_job_cost_percent numeric,
  p_job_cost_annual_max bigint,
  p_daily_free_max bigint,
  p_daily_rate numeric,
  p_daily_max bigint
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_payroll();
  if coalesce(p_job_cost_percent, -1) not between 0 and 100 then
    raise exception 'Biaya jabatan 0 sampai 100 persen.' using errcode = '22023';
  end if;
  if coalesce(p_job_cost_annual_max, -1) not between 0 and 1000000000 then
    raise exception 'Isi batas biaya jabatan per tahun.' using errcode = '22023';
  end if;
  if coalesce(p_daily_free_max, -1) not between 0 and 100000000
    or coalesce(p_daily_max, -1) not between 0 and 100000000 then
    raise exception 'Isi batas penghasilan harian.' using errcode = '22023';
  end if;
  if p_daily_max < p_daily_free_max then
    raise exception 'Batas atas harian harus lebih besar dari batas bebas pajak.' using errcode = '22023';
  end if;
  if coalesce(p_daily_rate, -1) not between 0 and 100 then
    raise exception 'Tarif harian 0 sampai 100 persen.' using errcode = '22023';
  end if;
  update public.payroll_settings
  set job_cost_percent = p_job_cost_percent, job_cost_annual_max = p_job_cost_annual_max,
      daily_free_max = p_daily_free_max, daily_rate = p_daily_rate, daily_max = p_daily_max,
      updated_by = auth.uid()
  where id;
end;
$$;

create or replace function public.save_payroll_component(
  p_name text,
  p_kind public.payroll_component_kind,
  p_calc public.payroll_calc,
  p_taxable boolean,
  p_bpjs_base boolean,
  p_overtime_base boolean,
  p_default_amount bigint default null,
  p_default_percent numeric default null,
  p_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_id uuid := p_id;
  v_base boolean := coalesce(p_bpjs_base, false) or coalesce(p_overtime_base, false);
begin
  perform private.require_payroll();
  if char_length(v_name) not between 3 and 60 then
    raise exception 'Isi nama komponen 3 sampai 60 karakter.' using errcode = '22023';
  end if;
  if p_kind is null or p_calc is null then
    raise exception 'Pilih jenis dan cara hitung komponen.' using errcode = '22023';
  end if;
  if p_calc = 'persen_upah' then
    if coalesce(p_default_percent, 0) not between 0.01 and 100 then
      raise exception 'Isi persen 0,01 sampai 100.' using errcode = '22023';
    end if;
  elsif coalesce(p_default_amount, -1) not between 0 and 10000000000 then
    raise exception 'Isi nominal bawaan.' using errcode = '22023';
  end if;
  if v_base and not (p_kind = 'tambahan' and p_calc = 'tetap') then
    raise exception 'Dasar BPJS dan lembur hanya untuk tambahan tetap bulanan.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.payroll_components
    where lower(name) = lower(v_name) and is_active and id is distinct from v_id
  ) then
    raise exception 'Nama komponen sudah dipakai.' using errcode = '23505';
  end if;
  if v_id is null then
    insert into public.payroll_components (
      name, kind, calc, default_amount, default_percent, taxable, bpjs_base, overtime_base, sort_order,
      created_by, updated_by
    ) values (
      v_name, p_kind, p_calc, case when p_calc = 'persen_upah' then 0 else p_default_amount end,
      case when p_calc = 'persen_upah' then p_default_percent end, coalesce(p_taxable, true),
      coalesce(p_bpjs_base, false), coalesce(p_overtime_base, false),
      coalesce((select max(sort_order) from public.payroll_components), 0) + 10, auth.uid(), auth.uid()
    ) returning id into v_id;
  else
    if exists (select 1 from public.payroll_components where id = v_id and system_key is not null) then
      raise exception 'Gaji pokok dan tunjangan tetap diambil dari kontrak kerja.' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.payroll_components c
      where c.id = v_id and c.calc <> p_calc
        and exists (
          select 1 from public.payroll_employee_components e
          where e.component_id = c.id and e.effective_to is null
        )
    ) then
      raise exception 'Cara hitung tidak bisa diubah selama komponen masih dipakai karyawan.' using errcode = '22023';
    end if;
    update public.payroll_components
    set name = v_name, kind = p_kind, calc = p_calc,
        default_amount = case when p_calc = 'persen_upah' then 0 else p_default_amount end,
        default_percent = case when p_calc = 'persen_upah' then p_default_percent end,
        taxable = coalesce(p_taxable, true), bpjs_base = coalesce(p_bpjs_base, false),
        overtime_base = coalesce(p_overtime_base, false), updated_by = auth.uid()
    where id = v_id and is_active;
    if not found then
      raise exception 'Komponen gaji tidak ditemukan.' using errcode = '22023';
    end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.remove_payroll_component(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.today_wib();
begin
  perform private.require_payroll();
  if exists (select 1 from public.payroll_components where id = p_id and system_key is not null) then
    raise exception 'Gaji pokok dan tunjangan tetap tidak bisa dihapus.' using errcode = '22023';
  end if;
  update public.payroll_components set is_active = false, updated_by = auth.uid()
  where id = p_id and is_active;
  if not found then
    raise exception 'Komponen gaji tidak ditemukan.' using errcode = '22023';
  end if;
  update public.payroll_employee_components
  set effective_to = greatest(effective_from, v_today)
  where component_id = p_id and effective_to is null;
end;
$$;

create or replace function public.set_employee_component(
  p_user uuid,
  p_component uuid,
  p_from date,
  p_amount bigint default null,
  p_percent numeric default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_component public.payroll_components;
  v_open public.payroll_employee_components;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_today date := private.today_wib();
  v_amount bigint;
  v_percent numeric;
  v_id uuid;
begin
  perform private.require_payroll();
  if not exists (select 1 from public.employee_profiles where user_id = p_user) then
    raise exception 'Karyawan tidak ditemukan.' using errcode = '22023';
  end if;
  select * into v_component from public.payroll_components where id = p_component and is_active;
  if not found then
    raise exception 'Komponen gaji tidak ditemukan.' using errcode = '22023';
  end if;
  if v_component.system_key is not null then
    raise exception 'Gaji pokok dan tunjangan tetap diubah lewat kontrak kerja.' using errcode = '22023';
  end if;
  if v_component.calc = 'persen_upah' then
    if coalesce(p_percent, 0) not between 0.01 and 100 then
      raise exception 'Isi persen 0,01 sampai 100.' using errcode = '22023';
    end if;
    v_amount := null;
    v_percent := p_percent;
  else
    if coalesce(p_amount, -1) not between 0 and 10000000000 then
      raise exception 'Isi nominal komponen.' using errcode = '22023';
    end if;
    v_amount := p_amount;
    v_percent := null;
  end if;
  if p_from is null or p_from not between v_today - 366 and v_today + 366 then
    raise exception 'Tanggal berlaku paling jauh satu tahun dari hari ini.' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) not between 3 and 300 then
    raise exception 'Catatan 3 sampai 300 karakter.' using errcode = '22023';
  end if;
  select * into v_open from public.payroll_employee_components
  where user_id = p_user and component_id = p_component and effective_to is null
  for update;
  if found then
    if p_from < v_open.effective_from then
      raise exception 'Tanggal berlaku harus sama atau setelah %.', to_char(v_open.effective_from, 'DD-MM-YYYY')
        using errcode = '22023';
    end if;
    if p_from = v_open.effective_from then
      update public.payroll_employee_components
      set amount = v_amount, percent = v_percent, note = coalesce(v_note, note)
      where id = v_open.id;
      return v_open.id;
    end if;
    update public.payroll_employee_components set effective_to = p_from - 1 where id = v_open.id;
  elsif exists (
    select 1 from public.payroll_employee_components
    where user_id = p_user and component_id = p_component and effective_to >= p_from
  ) then
    raise exception 'Sudah ada nilai yang berlaku di tanggal itu.' using errcode = '22023';
  end if;
  insert into public.payroll_employee_components (
    user_id, component_id, amount, percent, effective_from, note, created_by
  ) values (p_user, p_component, v_amount, v_percent, p_from, v_note, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.end_employee_component(p_id uuid, p_to date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.payroll_employee_components;
begin
  perform private.require_payroll();
  select * into v_row from public.payroll_employee_components where id = p_id and effective_to is null for update;
  if not found then
    raise exception 'Komponen karyawan tidak ditemukan atau sudah berakhir.' using errcode = '22023';
  end if;
  if p_to is null or p_to < v_row.effective_from then
    raise exception 'Tanggal berakhir harus sama atau setelah %.', to_char(v_row.effective_from, 'DD-MM-YYYY')
      using errcode = '22023';
  end if;
  update public.payroll_employee_components set effective_to = p_to where id = p_id;
end;
$$;

create or replace function public.save_employee_payroll_settings(
  p_user uuid,
  p_ptkp_status text,
  p_pph21 boolean,
  p_bpjs_kesehatan boolean,
  p_bpjs_jht boolean,
  p_bpjs_jp boolean,
  p_bpjs_jkk_jkm boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_payroll();
  if not exists (select 1 from public.employee_profiles where user_id = p_user) then
    raise exception 'Karyawan tidak ditemukan.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.pph21_ptkp where status = p_ptkp_status) then
    raise exception 'Pilih status PTKP.' using errcode = '22023';
  end if;
  insert into public.payroll_employee_settings (
    user_id, ptkp_status, pph21, bpjs_kesehatan, bpjs_jht, bpjs_jp, bpjs_jkk_jkm, updated_by
  ) values (
    p_user, p_ptkp_status, coalesce(p_pph21, true), coalesce(p_bpjs_kesehatan, true),
    coalesce(p_bpjs_jht, true), coalesce(p_bpjs_jp, true), coalesce(p_bpjs_jkk_jkm, true), auth.uid()
  )
  on conflict (user_id) do update
  set ptkp_status = excluded.ptkp_status, pph21 = excluded.pph21, bpjs_kesehatan = excluded.bpjs_kesehatan,
      bpjs_jht = excluded.bpjs_jht, bpjs_jp = excluded.bpjs_jp, bpjs_jkk_jkm = excluded.bpjs_jkk_jkm,
      updated_by = excluded.updated_by;
end;
$$;

create or replace function public.save_bpjs_rate(
  p_program public.bpjs_program,
  p_employer_percent numeric,
  p_employee_percent numeric,
  p_effective_from date,
  p_wage_cap bigint default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_id uuid;
begin
  perform private.require_payroll();
  if p_program is null then
    raise exception 'Pilih program BPJS.' using errcode = '22023';
  end if;
  if coalesce(p_employer_percent, -1) not between 0 and 20 or coalesce(p_employee_percent, -1) not between 0 and 20 then
    raise exception 'Tarif iuran 0 sampai 20 persen.' using errcode = '22023';
  end if;
  if p_wage_cap is not null and p_wage_cap not between 1 and 1000000000 then
    raise exception 'Batas upah harus lebih dari 0.' using errcode = '22023';
  end if;
  if p_effective_from is null or p_effective_from < date '2020-01-01' then
    raise exception 'Isi tanggal mulai berlaku.' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) not between 3 and 200 then
    raise exception 'Dasar aturan 3 sampai 200 karakter.' using errcode = '22023';
  end if;
  insert into public.bpjs_rates (program, employer_percent, employee_percent, wage_cap, effective_from, note, created_by)
  values (p_program, p_employer_percent, p_employee_percent, p_wage_cap, p_effective_from, v_note, auth.uid())
  on conflict (program, effective_from) do update
  set employer_percent = excluded.employer_percent, employee_percent = excluded.employee_percent,
      wage_cap = excluded.wage_cap, note = excluded.note
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.remove_bpjs_rate(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_program public.bpjs_program;
begin
  perform private.require_payroll();
  select program into v_program from public.bpjs_rates where id = p_id;
  if not found then
    raise exception 'Tarif BPJS tidak ditemukan.' using errcode = '22023';
  end if;
  if (select count(*) from public.bpjs_rates where program = v_program) <= 1 then
    raise exception 'Setiap program BPJS perlu minimal satu tarif.' using errcode = '22023';
  end if;
  delete from public.bpjs_rates where id = p_id;
end;
$$;

create or replace function public.save_ptkp(p_status text, p_annual_amount bigint, p_category public.ter_category)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_payroll();
  if coalesce(p_annual_amount, -1) not between 0 and 1000000000 then
    raise exception 'Isi PTKP per tahun.' using errcode = '22023';
  end if;
  if p_category is null then
    raise exception 'Pilih kategori TER.' using errcode = '22023';
  end if;
  update public.pph21_ptkp
  set annual_amount = p_annual_amount, category = p_category, updated_by = auth.uid()
  where status = p_status;
  if not found then
    raise exception 'Status PTKP tidak ditemukan.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.save_pph21_bracket(
  p_scheme public.pph21_scheme,
  p_lower_bound bigint,
  p_rate numeric,
  p_upper_bound bigint default null,
  p_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
begin
  perform private.require_payroll();
  if p_scheme is null then
    raise exception 'Pilih tabel tarif.' using errcode = '22023';
  end if;
  if coalesce(p_lower_bound, -1) not between 0 and 100000000000 then
    raise exception 'Isi batas bawah.' using errcode = '22023';
  end if;
  if p_upper_bound is not null and p_upper_bound < p_lower_bound then
    raise exception 'Batas atas harus sama atau lebih besar dari batas bawah.' using errcode = '22023';
  end if;
  if coalesce(p_rate, -1) not between 0 and 100 then
    raise exception 'Tarif 0 sampai 100 persen.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.pph21_brackets b
    where b.scheme = p_scheme and b.id is distinct from v_id
      and b.lower_bound <= coalesce(p_upper_bound, 100000000000)
      and coalesce(b.upper_bound, 100000000000) >= p_lower_bound
  ) then
    raise exception 'Lapisan bertumpuk dengan lapisan lain di tabel yang sama.' using errcode = '22023';
  end if;
  if v_id is null then
    insert into public.pph21_brackets (scheme, lower_bound, upper_bound, rate, updated_by)
    values (p_scheme, p_lower_bound, p_upper_bound, p_rate, auth.uid())
    returning id into v_id;
  else
    update public.pph21_brackets
    set scheme = p_scheme, lower_bound = p_lower_bound, upper_bound = p_upper_bound, rate = p_rate,
        updated_by = auth.uid()
    where id = v_id;
    if not found then
      raise exception 'Lapisan tarif tidak ditemukan.' using errcode = '22023';
    end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.remove_pph21_bracket(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_payroll();
  delete from public.pph21_brackets where id = p_id;
  if not found then
    raise exception 'Lapisan tarif tidak ditemukan.' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.save_payroll_settings(integer, integer, boolean, boolean, public.payroll_late_mode, bigint, boolean, integer, boolean, boolean, integer, integer, boolean, boolean) from public, anon;
revoke execute on function public.save_pph21_settings(numeric, bigint, bigint, numeric, bigint) from public, anon;
revoke execute on function public.save_payroll_component(text, public.payroll_component_kind, public.payroll_calc, boolean, boolean, boolean, bigint, numeric, uuid) from public, anon;
revoke execute on function public.remove_payroll_component(uuid) from public, anon;
revoke execute on function public.set_employee_component(uuid, uuid, date, bigint, numeric, text) from public, anon;
revoke execute on function public.end_employee_component(uuid, date) from public, anon;
revoke execute on function public.save_employee_payroll_settings(uuid, text, boolean, boolean, boolean, boolean, boolean) from public, anon;
revoke execute on function public.save_bpjs_rate(public.bpjs_program, numeric, numeric, date, bigint, text) from public, anon;
revoke execute on function public.remove_bpjs_rate(uuid) from public, anon;
revoke execute on function public.save_ptkp(text, bigint, public.ter_category) from public, anon;
revoke execute on function public.save_pph21_bracket(public.pph21_scheme, bigint, numeric, bigint, uuid) from public, anon;
revoke execute on function public.remove_pph21_bracket(uuid) from public, anon;
grant execute on function public.save_payroll_settings(integer, integer, boolean, boolean, public.payroll_late_mode, bigint, boolean, integer, boolean, boolean, integer, integer, boolean, boolean) to authenticated;
grant execute on function public.save_pph21_settings(numeric, bigint, bigint, numeric, bigint) to authenticated;
grant execute on function public.save_payroll_component(text, public.payroll_component_kind, public.payroll_calc, boolean, boolean, boolean, bigint, numeric, uuid) to authenticated;
grant execute on function public.remove_payroll_component(uuid) to authenticated;
grant execute on function public.set_employee_component(uuid, uuid, date, bigint, numeric, text) to authenticated;
grant execute on function public.end_employee_component(uuid, date) to authenticated;
grant execute on function public.save_employee_payroll_settings(uuid, text, boolean, boolean, boolean, boolean, boolean) to authenticated;
grant execute on function public.save_bpjs_rate(public.bpjs_program, numeric, numeric, date, bigint, text) to authenticated;
grant execute on function public.remove_bpjs_rate(uuid) to authenticated;
grant execute on function public.save_ptkp(text, bigint, public.ter_category) to authenticated;
grant execute on function public.save_pph21_bracket(public.pph21_scheme, bigint, numeric, bigint, uuid) to authenticated;
grant execute on function public.remove_pph21_bracket(uuid) to authenticated;

alter publication supabase_realtime add table public.payroll_settings, public.payroll_components,
  public.payroll_employee_components, public.pph21_ptkp, public.payroll_employee_settings, public.bpjs_rates,
  public.pph21_brackets;

insert into public.payroll_components (system_key, name, kind, calc, taxable, bpjs_base, overtime_base, sort_order) values
  ('gaji_pokok', 'Gaji pokok', 'tambahan', 'tetap', true, true, true, 10),
  ('tunjangan_tetap', 'Tunjangan tetap', 'tambahan', 'tetap', true, true, true, 20);
insert into public.payroll_components (name, kind, calc, taxable, sort_order) values
  ('Uang makan', 'tambahan', 'per_hadir', true, 30),
  ('Transport', 'tambahan', 'per_hadir', true, 40);

insert into public.pph21_ptkp (status, annual_amount, category) values
  ('TK/0', 54000000, 'A'),
  ('TK/1', 58500000, 'A'),
  ('TK/2', 63000000, 'B'),
  ('TK/3', 67500000, 'B'),
  ('K/0', 58500000, 'A'),
  ('K/1', 63000000, 'B'),
  ('K/2', 67500000, 'B'),
  ('K/3', 72000000, 'C');

insert into public.bpjs_rates (program, employer_percent, employee_percent, wage_cap, effective_from, note) values
  ('kesehatan', 4, 1, 12000000, date '2026-01-01', 'Perpres 64/2020'),
  ('jht', 3.7, 2, null, date '2026-01-01', 'PP 46/2015'),
  ('jp', 2, 1, 10547400, date '2026-01-01', 'Batas upah JP 2025, PP 45/2015'),
  ('jp', 2, 1, 11086300, date '2026-03-01', 'Surat BPJS Ketenagakerjaan B/1226/022026'),
  ('jkk', 0.24, 0, null, date '2026-01-01', 'Kelompok risiko sangat rendah, PP 44/2015'),
  ('jkm', 0.3, 0, null, date '2026-01-01', 'PP 44/2015');

insert into public.pph21_brackets (scheme, lower_bound, upper_bound, rate) values
  ('A', 0, 5400000, 0.00),
  ('A', 5400001, 5650000, 0.25),
  ('A', 5650001, 5950000, 0.50),
  ('A', 5950001, 6300000, 0.75),
  ('A', 6300001, 6750000, 1.00),
  ('A', 6750001, 7500000, 1.25),
  ('A', 7500001, 8550000, 1.50),
  ('A', 8550001, 9650000, 1.75),
  ('A', 9650001, 10050000, 2.00),
  ('A', 10050001, 10350000, 2.25),
  ('A', 10350001, 10700000, 2.50),
  ('A', 10700001, 11050000, 3.00),
  ('A', 11050001, 11600000, 3.50),
  ('A', 11600001, 12500000, 4.00),
  ('A', 12500001, 13750000, 5.00),
  ('A', 13750001, 15100000, 6.00),
  ('A', 15100001, 16950000, 7.00),
  ('A', 16950001, 19750000, 8.00),
  ('A', 19750001, 24150000, 9.00),
  ('A', 24150001, 26450000, 10.00),
  ('A', 26450001, 28000000, 11.00),
  ('A', 28000001, 30050000, 12.00),
  ('A', 30050001, 32400000, 13.00),
  ('A', 32400001, 35400000, 14.00),
  ('A', 35400001, 39100000, 15.00),
  ('A', 39100001, 43850000, 16.00),
  ('A', 43850001, 47800000, 17.00),
  ('A', 47800001, 51400000, 18.00),
  ('A', 51400001, 56300000, 19.00),
  ('A', 56300001, 62200000, 20.00),
  ('A', 62200001, 68600000, 21.00),
  ('A', 68600001, 77500000, 22.00),
  ('A', 77500001, 89000000, 23.00),
  ('A', 89000001, 103000000, 24.00),
  ('A', 103000001, 125000000, 25.00),
  ('A', 125000001, 157000000, 26.00),
  ('A', 157000001, 206000000, 27.00),
  ('A', 206000001, 337000000, 28.00),
  ('A', 337000001, 454000000, 29.00),
  ('A', 454000001, 550000000, 30.00),
  ('A', 550000001, 695000000, 31.00),
  ('A', 695000001, 910000000, 32.00),
  ('A', 910000001, 1400000000, 33.00),
  ('A', 1400000001, null, 34.00),
  ('B', 0, 6200000, 0.00),
  ('B', 6200001, 6500000, 0.25),
  ('B', 6500001, 6850000, 0.50),
  ('B', 6850001, 7300000, 0.75),
  ('B', 7300001, 9200000, 1.00),
  ('B', 9200001, 10750000, 1.50),
  ('B', 10750001, 11250000, 2.00),
  ('B', 11250001, 11600000, 2.50),
  ('B', 11600001, 12600000, 3.00),
  ('B', 12600001, 13600000, 4.00),
  ('B', 13600001, 14950000, 5.00),
  ('B', 14950001, 16400000, 6.00),
  ('B', 16400001, 18450000, 7.00),
  ('B', 18450001, 21850000, 8.00),
  ('B', 21850001, 26000000, 9.00),
  ('B', 26000001, 27700000, 10.00),
  ('B', 27700001, 29350000, 11.00),
  ('B', 29350001, 31450000, 12.00),
  ('B', 31450001, 33950000, 13.00),
  ('B', 33950001, 37100000, 14.00),
  ('B', 37100001, 41100000, 15.00),
  ('B', 41100001, 45800000, 16.00),
  ('B', 45800001, 49500000, 17.00),
  ('B', 49500001, 53800000, 18.00),
  ('B', 53800001, 58500000, 19.00),
  ('B', 58500001, 64000000, 20.00),
  ('B', 64000001, 71000000, 21.00),
  ('B', 71000001, 80000000, 22.00),
  ('B', 80000001, 93000000, 23.00),
  ('B', 93000001, 109000000, 24.00),
  ('B', 109000001, 129000000, 25.00),
  ('B', 129000001, 163000000, 26.00),
  ('B', 163000001, 211000000, 27.00),
  ('B', 211000001, 374000000, 28.00),
  ('B', 374000001, 459000000, 29.00),
  ('B', 459000001, 555000000, 30.00),
  ('B', 555000001, 704000000, 31.00),
  ('B', 704000001, 957000000, 32.00),
  ('B', 957000001, 1405000000, 33.00),
  ('B', 1405000001, null, 34.00),
  ('C', 0, 6600000, 0.00),
  ('C', 6600001, 6950000, 0.25),
  ('C', 6950001, 7350000, 0.50),
  ('C', 7350001, 7800000, 0.75),
  ('C', 7800001, 8850000, 1.00),
  ('C', 8850001, 9800000, 1.25),
  ('C', 9800001, 10950000, 1.50),
  ('C', 10950001, 11200000, 1.75),
  ('C', 11200001, 12050000, 2.00),
  ('C', 12050001, 12950000, 3.00),
  ('C', 12950001, 14150000, 4.00),
  ('C', 14150001, 15550000, 5.00),
  ('C', 15550001, 17050000, 6.00),
  ('C', 17050001, 19500000, 7.00),
  ('C', 19500001, 22700000, 8.00),
  ('C', 22700001, 26600000, 9.00),
  ('C', 26600001, 28100000, 10.00),
  ('C', 28100001, 30100000, 11.00),
  ('C', 30100001, 32600000, 12.00),
  ('C', 32600001, 35400000, 13.00),
  ('C', 35400001, 38900000, 14.00),
  ('C', 38900001, 43000000, 15.00),
  ('C', 43000001, 47400000, 16.00),
  ('C', 47400001, 51200000, 17.00),
  ('C', 51200001, 55800000, 18.00),
  ('C', 55800001, 60400000, 19.00),
  ('C', 60400001, 66700000, 20.00),
  ('C', 66700001, 74500000, 21.00),
  ('C', 74500001, 83200000, 22.00),
  ('C', 83200001, 95600000, 23.00),
  ('C', 95600001, 110000000, 24.00),
  ('C', 110000001, 134000000, 25.00),
  ('C', 134000001, 169000000, 26.00),
  ('C', 169000001, 221000000, 27.00),
  ('C', 221000001, 390000000, 28.00),
  ('C', 390000001, 463000000, 29.00),
  ('C', 463000001, 561000000, 30.00),
  ('C', 561000001, 709000000, 31.00),
  ('C', 709000001, 965000000, 32.00),
  ('C', 965000001, 1419000000, 33.00),
  ('C', 1419000001, null, 34.00),
  ('pasal17', 0, 60000000, 5),
  ('pasal17', 60000001, 250000000, 15),
  ('pasal17', 250000001, 500000000, 25),
  ('pasal17', 500000001, 5000000000, 30),
  ('pasal17', 5000000001, null, 35);
