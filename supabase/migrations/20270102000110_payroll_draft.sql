create table public.payroll_periods (
  id uuid primary key default gen_random_uuid(),
  year smallint not null check (year between 2020 and 2100),
  month smallint not null check (month between 1 and 12),
  starts_on date not null unique,
  ends_on date not null,
  pay_on date not null,
  status public.payroll_period_status not null default 'draf',
  rules jsonb not null default '{}'::jsonb check (jsonb_typeof(rules) = 'object'),
  calculated_at timestamptz not null default now(),
  calculated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  unique (year, month),
  constraint payroll_periods_dates check (ends_on >= starts_on and ends_on - starts_on <= 31 and pay_on >= starts_on)
);

create table public.payroll_slips (
  id uuid primary key default gen_random_uuid(),
  period_id uuid not null references public.payroll_periods (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  full_name text not null check (char_length(full_name) between 1 and 120),
  nip text not null check (char_length(nip) <= 40),
  position_name text check (position_name is null or char_length(position_name) <= 80),
  ptkp_status text not null check (ptkp_status ~ '^(TK|K)/[0-3]$'),
  ter_category public.ter_category not null,
  bank_name text check (bank_name is null or char_length(bank_name) <= 40),
  bank_account_number text check (bank_account_number is null or bank_account_number ~ '^[0-9]{6,20}$'),
  bank_account_name text check (bank_account_name is null or char_length(bank_account_name) <= 80),
  inputs jsonb not null check (jsonb_typeof(inputs) = 'object'),
  facts jsonb not null default '{}'::jsonb check (jsonb_typeof(facts) = 'object'),
  gross bigint not null check (gross between 0 and 100000000000),
  deductions bigint not null check (deductions between 0 and 100000000000),
  net bigint not null check (net between -100000000000 and 100000000000),
  employer_contributions bigint not null check (employer_contributions between 0 and 100000000000),
  tax_gross bigint not null check (tax_gross between 0 and 100000000000),
  tax_pension bigint not null check (tax_pension between 0 and 100000000000),
  pph21 bigint not null check (pph21 between -100000000000 and 100000000000),
  warnings text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (period_id, user_id),
  constraint payroll_slips_net check (net = gross - deductions)
);
create index payroll_slips_user_idx on public.payroll_slips (user_id);

create table public.payroll_lines (
  id uuid primary key default gen_random_uuid(),
  slip_id uuid not null references public.payroll_slips (id) on delete cascade,
  code text not null check (char_length(code) between 1 and 80),
  kind public.payroll_line_kind not null,
  label text not null check (char_length(label) between 2 and 80),
  source text check (source is null or char_length(source) <= 300),
  amount bigint not null check (amount between 0 and 100000000000),
  auto_amount bigint check (auto_amount is null or auto_amount between 0 and 100000000000),
  note text check (note is null or char_length(note) between 3 and 300),
  taxable boolean not null,
  attendance boolean not null default false,
  sort_order smallint not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id),
  unique (slip_id, code),
  constraint payroll_lines_note check (note is not null or (auto_amount is not null and amount = auto_amount))
);

create trigger set_updated_at before update on public.payroll_periods
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.payroll_slips
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.payroll_lines
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.payroll_periods
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.payroll_slips
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.payroll_lines
  for each row execute function private.audit_row();

alter table public.payroll_periods enable row level security;
alter table public.payroll_slips enable row level security;
alter table public.payroll_lines enable row level security;
revoke all on public.payroll_periods, public.payroll_slips, public.payroll_lines from anon, authenticated;
grant select on public.payroll_periods, public.payroll_slips, public.payroll_lines to authenticated;
grant all on public.payroll_periods, public.payroll_slips, public.payroll_lines to service_role;

create or replace function private.payroll_period_paid(p_period uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.payroll_periods p where p.id = p_period and p.status = 'dibayar')
$$;
revoke all on function private.payroll_period_paid(uuid) from public, anon;
grant execute on function private.payroll_period_paid(uuid) to authenticated;

create policy "periode gaji: owner dan keuangan" on public.payroll_periods
  for select to authenticated using (private.is_payroll());
create policy "slip gaji: owner, keuangan, dan pemilik setelah dibayar" on public.payroll_slips
  for select to authenticated
  using (
    private.is_payroll()
    or (user_id = (select auth.uid()) and private.payroll_period_paid(period_id))
  );
create policy "baris slip gaji: mengikuti akses slip" on public.payroll_lines
  for select to authenticated
  using (exists (select 1 from public.payroll_slips s where s.id = payroll_lines.slip_id));

create or replace function private.overtime_hourly_wage(p_user uuid, p_on date)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select floor((
    c.base_salary + c.fixed_allowance + coalesce((
      select sum(ec.amount)
      from public.payroll_employee_components ec
      join public.payroll_components pc on pc.id = ec.component_id
      where ec.user_id = p_user and pc.overtime_base and pc.system_key is null and ec.amount is not null
        and ec.effective_from <= p_on and (ec.effective_to is null or ec.effective_to >= p_on)
    ), 0)
  ) / 173.0)::bigint
  from public.employment_contracts c
  where c.user_id = p_user and c.status in ('berlaku', 'diganti')
    and c.starts_on <= p_on and (c.ends_on is null or c.ends_on >= p_on)
  order by c.starts_on desc
  limit 1
$$;

create or replace function private.payroll_employee_inputs(p_user uuid, p_from date, p_to date, p_year integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_employee record;
  v_schedule public.work_schedules;
  v_workdays smallint[];
  v_round integer;
  v_today date := private.today_wib();
  v_days jsonb;
  v_components jsonb;
  v_overtime jsonb;
  v_ytd record;
begin
  select e.user_id, e.nip, e.employment_status, e.work_location_id,
    coalesce(nullif(btrim(p.full_name), ''), p.email) as full_name,
    exists (select 1 from public.user_roles r where r.user_id = e.user_id and r.role = 'owner') as is_owner,
    (
      select h.last_day from public.hr_checklists h
      where h.user_id = e.user_id and h.kind = 'offboarding' and h.status <> 'dibatalkan'
      order by h.created_at desc limit 1
    ) as exit_on,
    coalesce(es.ptkp_status, 'TK/0') as ptkp_status, k.category, k.annual_amount,
    coalesce(es.pph21, true) as pph21, coalesce(es.bpjs_kesehatan, true) as bpjs_kesehatan,
    coalesce(es.bpjs_jht, true) as bpjs_jht, coalesce(es.bpjs_jp, true) as bpjs_jp,
    coalesce(es.bpjs_jkk_jkm, true) as bpjs_jkk_jkm,
    sx.bank_name, sx.bank_account_number, sx.bank_account_name,
    (
      select c.position_name from public.employment_contracts c
      where c.user_id = e.user_id and c.status in ('berlaku', 'diganti')
        and c.starts_on <= p_to and (c.ends_on is null or c.ends_on >= p_from)
      order by c.starts_on desc limit 1
    ) as position_name
  into v_employee
  from public.employee_profiles e
  join public.profiles p on p.id = e.user_id
  left join public.payroll_employee_settings es on es.user_id = e.user_id
  left join public.pph21_ptkp k on k.status = coalesce(es.ptkp_status, 'TK/0')
  left join public.employee_sensitive sx on sx.user_id = e.user_id
  where e.user_id = p_user;
  if v_employee.user_id is null then
    return null;
  end if;

  v_schedule := private.effective_schedule(p_user, v_employee.work_location_id);
  v_workdays := coalesce(v_schedule.workdays, array[1, 2, 3, 4, 5, 6]::smallint[]);
  select round_minutes into v_round from public.overtime_settings where id;
  v_round := greatest(coalesce(v_round, 30), 1);

  select coalesce(jsonb_agg(jsonb_build_object(
    'date', g.d,
    'workday', extract(isodow from g.d)::smallint = any (v_workdays) and h.holiday_on is null,
    'holiday', h.holiday_on is not null,
    'employed', c.id is not null and (v_employee.exit_on is null or g.d <= v_employee.exit_on),
    'contract', c.number,
    'baseSalary', coalesce(c.base_salary, 0),
    'fixedAllowance', coalesce(c.fixed_allowance, 0),
    'attendance', case when a.id is null then null else jsonb_build_object(
      'lateMinutes', case when a.late_minutes > 0 then greatest(
        a.late_minutes,
        floor(extract(epoch from ((a.clock_in_at at time zone 'Asia/Jakarta')::time - v_schedule.start_time)) / 60)::integer
      ) else 0 end,
      'earlyMinutes', case when a.clock_out_at is null then 0 else a.early_minutes end,
      'forgot', a.clock_out_at is null and g.d < v_today
    ) end,
    'leave', lv.leave
  ) order by g.d), '[]'::jsonb)
  into v_days
  from (select s.day::date as d from generate_series(p_from, p_to, interval '1 day') as s(day)) g
  left join public.public_holidays h on h.holiday_on = g.d
  left join lateral (
    select ct.id, ct.number, ct.base_salary, ct.fixed_allowance
    from public.employment_contracts ct
    where ct.user_id = p_user and ct.status in ('berlaku', 'diganti')
      and ct.starts_on <= g.d and (ct.ends_on is null or ct.ends_on >= g.d)
    order by ct.starts_on desc
    limit 1
  ) c on true
  left join public.attendance_records a on a.user_id = p_user and a.work_date = g.d
  left join lateral (
    select jsonb_build_object('name', l.type_name, 'paid', l.paid, 'half', l.half) as leave
    from public.leave_requests l
    where l.user_id = p_user and l.status = 'disetujui' and g.d between l.starts_on and l.ends_on
    order by l.created_at desc
    limit 1
  ) lv on true;

  select coalesce(jsonb_agg(jsonb_build_object(
    'componentId', pc.id, 'name', pc.name, 'kind', pc.kind, 'calc', pc.calc, 'amount', ec.amount,
    'percent', ec.percent, 'taxable', pc.taxable, 'bpjsBase', pc.bpjs_base,
    'from', ec.effective_from, 'to', ec.effective_to
  ) order by pc.sort_order, pc.name, ec.effective_from), '[]'::jsonb)
  into v_components
  from public.payroll_employee_components ec
  join public.payroll_components pc on pc.id = ec.component_id
  where ec.user_id = p_user and pc.system_key is null
    and ec.effective_from <= p_to and (ec.effective_to is null or ec.effective_to >= p_from);

  select coalesce(jsonb_agg(jsonb_build_object(
    'number', r.number, 'workDate', r.work_date, 'paidMinutes', x.paid,
    'weightedHours', private.overtime_weighted_hours(r.day_kind, r.six_day_week, x.paid),
    'hourlyWage', coalesce(private.overtime_hourly_wage(r.user_id, r.work_date), 0)
  ) order by r.work_date, r.number), '[]'::jsonb)
  into v_overtime
  from public.overtime_requests r
  cross join lateral (
    select least((private.overtime_actual_minutes(r.id) / v_round) * v_round, r.minutes::integer) as paid
  ) x
  where r.user_id = p_user and r.status = 'disetujui' and r.work_date between p_from and p_to;

  select count(*)::integer as months, coalesce(sum(s.tax_gross), 0)::bigint as tax_gross,
    coalesce(sum(s.tax_pension), 0)::bigint as tax_pension, coalesce(sum(s.pph21), 0)::bigint as pph21
  into v_ytd
  from public.payroll_slips s
  join public.payroll_periods pp on pp.id = s.period_id
  where s.user_id = p_user and pp.year = p_year and pp.starts_on < p_from;

  return jsonb_build_object(
    'userId', p_user,
    'fullName', v_employee.full_name,
    'nip', v_employee.nip,
    'positionName', v_employee.position_name,
    'employmentStatus', v_employee.employment_status,
    'attendanceRequired', not v_employee.is_owner,
    'exitOn', v_employee.exit_on,
    'ptkpStatus', v_employee.ptkp_status,
    'terCategory', coalesce(v_employee.category, 'A'::public.ter_category),
    'ptkpAnnual', coalesce(v_employee.annual_amount, 54000000),
    'pph21', v_employee.pph21,
    'bpjsKesehatan', v_employee.bpjs_kesehatan,
    'bpjsJht', v_employee.bpjs_jht,
    'bpjsJp', v_employee.bpjs_jp,
    'bpjsJkkJkm', v_employee.bpjs_jkk_jkm,
    'bank', case
      when v_employee.bank_name is not null and v_employee.bank_account_number is not null then jsonb_build_object(
        'name', v_employee.bank_name, 'accountNumber', v_employee.bank_account_number,
        'accountName', coalesce(v_employee.bank_account_name, '')
      )
    end,
    'minutesPerDay', coalesce(
      greatest(floor(extract(epoch from v_schedule.end_time - v_schedule.start_time) / 60), 1)::integer, 480
    ),
    'today', v_today,
    'days', v_days,
    'components', v_components,
    'overtime', v_overtime,
    'ytd', jsonb_build_object(
      'months', v_ytd.months, 'taxGross', v_ytd.tax_gross, 'taxPension', v_ytd.tax_pension, 'pph21', v_ytd.pph21
    ),
    'adjustments', '[]'::jsonb
  );
end;
$$;

create or replace function public.payroll_period_inputs(p_from date, p_to date, p_year integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_payroll();
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 31 then
    raise exception 'Periode gaji tidak valid.' using errcode = '22023';
  end if;
  if p_year is null or p_year not between 2020 and 2100 then
    raise exception 'Pilih bulan gaji.' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(
      private.payroll_employee_inputs(e.user_id, p_from, p_to, p_year)
      order by coalesce(nullif(btrim(pr.full_name), ''), pr.email), e.user_id
    )
    from public.employee_profiles e
    join public.profiles pr on pr.id = e.user_id
    where not exists (
      select 1 from public.user_roles r where r.user_id = e.user_id and r.role in ('cms', 'agen')
    )
      and exists (
        select 1 from public.employment_contracts c
        where c.user_id = e.user_id and c.status in ('berlaku', 'diganti')
          and c.starts_on <= p_to and (c.ends_on is null or c.ends_on >= p_from)
      )
  ), '[]'::jsonb);
end;
$$;

create or replace function private.payroll_write_slip(p_period uuid, p_slip jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (p_slip ->> 'user_id')::uuid;
  v_id uuid;
begin
  if v_user is null or jsonb_typeof(p_slip -> 'lines') is distinct from 'array' then
    raise exception 'Data slip gaji tidak lengkap.' using errcode = '22023';
  end if;
  insert into public.payroll_slips (
    period_id, user_id, full_name, nip, position_name, ptkp_status, ter_category, bank_name,
    bank_account_number, bank_account_name, inputs, facts, gross, deductions, net, employer_contributions,
    tax_gross, tax_pension, pph21, warnings
  ) values (
    p_period, v_user, p_slip ->> 'full_name', coalesce(p_slip ->> 'nip', ''), p_slip ->> 'position_name',
    p_slip ->> 'ptkp_status', (p_slip ->> 'ter_category')::public.ter_category, p_slip ->> 'bank_name',
    p_slip ->> 'bank_account_number', p_slip ->> 'bank_account_name', p_slip -> 'inputs',
    coalesce(p_slip -> 'facts', '{}'::jsonb), (p_slip ->> 'gross')::bigint, (p_slip ->> 'deductions')::bigint,
    (p_slip ->> 'net')::bigint, (p_slip ->> 'employer_contributions')::bigint, (p_slip ->> 'tax_gross')::bigint,
    (p_slip ->> 'tax_pension')::bigint, (p_slip ->> 'pph21')::bigint,
    coalesce(array(select jsonb_array_elements_text(coalesce(p_slip -> 'warnings', '[]'::jsonb))), '{}')
  )
  on conflict (period_id, user_id) do update
  set full_name = excluded.full_name, nip = excluded.nip, position_name = excluded.position_name,
      ptkp_status = excluded.ptkp_status, ter_category = excluded.ter_category, bank_name = excluded.bank_name,
      bank_account_number = excluded.bank_account_number, bank_account_name = excluded.bank_account_name,
      inputs = excluded.inputs, facts = excluded.facts, gross = excluded.gross, deductions = excluded.deductions,
      net = excluded.net, employer_contributions = excluded.employer_contributions,
      tax_gross = excluded.tax_gross, tax_pension = excluded.tax_pension, pph21 = excluded.pph21,
      warnings = excluded.warnings
  returning id into v_id;

  delete from public.payroll_lines l
  where l.slip_id = v_id
    and l.code not in (select x ->> 'code' from jsonb_array_elements(p_slip -> 'lines') as x);
  insert into public.payroll_lines (
    slip_id, code, kind, label, source, amount, auto_amount, note, taxable, attendance, sort_order, updated_by
  )
  select v_id, x.code, x.kind, x.label, x.source, x.amount, x.auto_amount, x.note, x.taxable,
    coalesce(x.attendance, false), coalesce(x.sort_order, 100), auth.uid()
  from jsonb_to_recordset(p_slip -> 'lines') as x(
    code text, kind public.payroll_line_kind, label text, source text, amount bigint, auto_amount bigint,
    note text, taxable boolean, attendance boolean, sort_order smallint
  )
  on conflict (slip_id, code) do update
  set kind = excluded.kind, label = excluded.label, source = excluded.source, amount = excluded.amount,
      auto_amount = excluded.auto_amount, note = excluded.note, taxable = excluded.taxable,
      attendance = excluded.attendance, sort_order = excluded.sort_order, updated_by = excluded.updated_by
  where (
    payroll_lines.kind, payroll_lines.label, payroll_lines.source, payroll_lines.amount, payroll_lines.auto_amount,
    payroll_lines.note, payroll_lines.taxable, payroll_lines.attendance, payroll_lines.sort_order
  ) is distinct from (
    excluded.kind, excluded.label, excluded.source, excluded.amount, excluded.auto_amount,
    excluded.note, excluded.taxable, excluded.attendance, excluded.sort_order
  );
  return v_id;
end;
$$;

create or replace function public.save_payroll_period(
  p_actor uuid,
  p_year integer,
  p_month integer,
  p_starts_on date,
  p_ends_on date,
  p_pay_on date,
  p_rules jsonb,
  p_slips jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.payroll_periods;
  v_slip jsonb;
  v_users uuid[] := array[]::uuid[];
begin
  perform set_config('request.jwt.claim.sub', p_actor::text, true);
  perform private.require_payroll();
  if p_year is null or p_year not between 2020 and 2100 or p_month is null or p_month not between 1 and 12 then
    raise exception 'Pilih bulan gaji.' using errcode = '22023';
  end if;
  if p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on or p_ends_on - p_starts_on > 31 then
    raise exception 'Periode gaji tidak valid.' using errcode = '22023';
  end if;
  if p_starts_on > private.today_wib() then
    raise exception 'Draf gaji baru bisa dibuat setelah periode dimulai.' using errcode = '22023';
  end if;
  if p_pay_on is null or p_pay_on < p_starts_on then
    raise exception 'Tanggal gajian tidak valid.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_slips) is distinct from 'array' or jsonb_typeof(p_rules) is distinct from 'object' then
    raise exception 'Data slip gaji tidak lengkap.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('payroll-period'));
  select * into v_period from public.payroll_periods where year = p_year and month = p_month for update;
  if exists (
    select 1 from public.payroll_periods p
    where p.id is distinct from v_period.id and p.starts_on <= p_ends_on and p.ends_on >= p_starts_on
  ) then
    raise exception 'Periode bertumpuk dengan periode gaji lain.' using errcode = '22023';
  end if;
  if v_period.id is not null then
    if v_period.status <> 'draf' then
      raise exception 'Periode ini sudah diajukan. Draf tidak bisa dihitung ulang.' using errcode = '22023';
    end if;
    if exists (select 1 from public.payroll_periods p where p.starts_on > v_period.starts_on) then
      raise exception 'Periode sesudahnya sudah dibuat. Koreksi masuk ke periode terbaru sebagai penyesuaian.'
        using errcode = '22023';
    end if;
    update public.payroll_periods
    set starts_on = p_starts_on, ends_on = p_ends_on, pay_on = p_pay_on, rules = p_rules,
        calculated_at = now(), calculated_by = p_actor
    where id = v_period.id
    returning * into v_period;
  else
    if exists (select 1 from public.payroll_periods p where p.starts_on > p_starts_on) then
      raise exception 'Draf baru harus setelah periode gaji terakhir.' using errcode = '22023';
    end if;
    insert into public.payroll_periods (
      year, month, starts_on, ends_on, pay_on, rules, calculated_by, created_by
    ) values (
      p_year, p_month, p_starts_on, p_ends_on, p_pay_on, p_rules, p_actor, p_actor
    ) returning * into v_period;
  end if;
  for v_slip in select value from jsonb_array_elements(p_slips) loop
    perform private.payroll_write_slip(v_period.id, v_slip);
    v_users := v_users || (v_slip ->> 'user_id')::uuid;
  end loop;
  delete from public.payroll_slips where period_id = v_period.id and not (user_id = any (v_users));
  return v_period.id;
end;
$$;

create or replace function public.save_payroll_slip(p_actor uuid, p_slip uuid, p_data jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slip public.payroll_slips;
  v_status public.payroll_period_status;
begin
  perform set_config('request.jwt.claim.sub', p_actor::text, true);
  perform private.require_payroll();
  select * into v_slip from public.payroll_slips where id = p_slip for update;
  if v_slip.id is null then
    raise exception 'Slip gaji tidak ditemukan.' using errcode = '22023';
  end if;
  select status into v_status from public.payroll_periods where id = v_slip.period_id for update;
  if v_status <> 'draf' then
    raise exception 'Slip gaji sudah dikunci.' using errcode = '22023';
  end if;
  if (p_data ->> 'user_id')::uuid is distinct from v_slip.user_id then
    raise exception 'Data slip gaji tidak cocok.' using errcode = '22023';
  end if;
  return private.payroll_write_slip(v_slip.period_id, p_data);
end;
$$;

create or replace function public.delete_payroll_period(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.payroll_periods;
begin
  perform private.require_payroll();
  perform pg_advisory_xact_lock(hashtext('payroll-period'));
  select * into v_period from public.payroll_periods where id = p_id for update;
  if v_period.id is null then
    raise exception 'Periode gaji tidak ditemukan.' using errcode = '22023';
  end if;
  if v_period.status <> 'draf' then
    raise exception 'Hanya draf gaji yang bisa dihapus.' using errcode = '22023';
  end if;
  if exists (select 1 from public.payroll_periods p where p.starts_on > v_period.starts_on) then
    raise exception 'Hapus dulu draf periode sesudahnya.' using errcode = '22023';
  end if;
  delete from public.payroll_periods where id = p_id;
end;
$$;

revoke all on function private.overtime_hourly_wage(uuid, date) from public, anon, authenticated;
revoke all on function private.payroll_employee_inputs(uuid, date, date, integer) from public, anon, authenticated;
revoke all on function private.payroll_write_slip(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.payroll_period_inputs(date, date, integer) from public, anon;
grant execute on function public.payroll_period_inputs(date, date, integer) to authenticated;
revoke all on function public.save_payroll_period(uuid, integer, integer, date, date, date, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.save_payroll_period(uuid, integer, integer, date, date, date, jsonb, jsonb) to service_role;
revoke all on function public.save_payroll_slip(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_payroll_slip(uuid, uuid, jsonb) to service_role;
revoke all on function public.delete_payroll_period(uuid) from public, anon;
grant execute on function public.delete_payroll_period(uuid) to authenticated;

alter publication supabase_realtime add table public.payroll_periods, public.payroll_slips, public.payroll_lines;
