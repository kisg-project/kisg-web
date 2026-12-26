create table public.overtime_settings (
  id boolean primary key default true check (id),
  workday_max_minutes smallint not null default 240 check (workday_max_minutes between 30 and 720),
  weekly_max_minutes smallint not null default 1080 check (weekly_max_minutes between 30 and 3600),
  rest_day_max_minutes smallint not null default 660 check (rest_day_max_minutes between 30 and 720),
  round_minutes smallint not null default 30 check (round_minutes in (1, 15, 30, 60)),
  request_before boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);
insert into public.overtime_settings (id) values (true) on conflict do nothing;

create table public.overtime_requests (
  id uuid primary key default gen_random_uuid(),
  number text not null unique check (number ~ '^LBR-[0-9]{4}-[0-9]{4,}$'),
  user_id uuid not null references public.profiles (id) on delete cascade,
  work_date date not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  minutes smallint not null check (minutes between 1 and 720),
  day_kind public.overtime_day_kind not null,
  six_day_week boolean not null,
  reason text not null check (char_length(reason) between 5 and 500),
  status public.overtime_status not null default 'menunggu',
  requested_by uuid not null references public.profiles (id),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  cancelled_by uuid references public.profiles (id),
  cancelled_at timestamptz,
  cancel_note text check (cancel_note is null or char_length(cancel_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint overtime_requests_times check (ends_at > starts_at and ends_at - starts_at <= interval '12 hours')
);
create index overtime_requests_user_idx on public.overtime_requests (user_id, work_date desc);
create index overtime_requests_status_idx on public.overtime_requests (status, created_at desc);
create index overtime_requests_date_idx on public.overtime_requests (work_date)
  where status in ('menunggu', 'disetujui');

create trigger set_updated_at before update on public.overtime_settings
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.overtime_requests
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.overtime_settings
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.overtime_requests
  for each row execute function private.audit_row();

alter table public.overtime_settings enable row level security;
alter table public.overtime_requests enable row level security;
revoke all on public.overtime_settings, public.overtime_requests from anon, authenticated;
grant select on public.overtime_settings, public.overtime_requests to authenticated;
grant all on public.overtime_settings, public.overtime_requests to service_role;

create policy "aturan lembur: karyawan portal" on public.overtime_settings
  for select to authenticated using (true);
create policy "pengajuan lembur: pemilik, hr, atasan, dan penyetuju" on public.overtime_requests
  for select to authenticated
  using (
    private.reads_leave_of(user_id)
    or requested_by = (select auth.uid())
    or exists (
      select 1 from public.approval_tasks t
      where t.doc_type = 'lembur' and t.doc_id = overtime_requests.id
        and (select auth.uid()) = any (t.assignee_ids)
    )
  );

insert into public.approval_settings (doc_type) values ('lembur') on conflict do nothing;
insert into public.approval_flow_steps (doc_type, step_order, kind, label)
values ('lembur', 1, 'atasan', 'Atasan langsung')
on conflict do nothing;
insert into public.approval_flow_steps (doc_type, step_order, kind, position_id, label)
select 'lembur', 2, 'jabatan', p.id, 'Manajer HR'
from public.positions p
where p.code = 'manajer_hr' and p.deleted_at is null
on conflict do nothing;

create or replace function private.minutes_label(p_minutes integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_minutes >= 60 and p_minutes % 60 = 0 then (p_minutes / 60)::text || ' jam'
    when p_minutes >= 60 then (p_minutes / 60)::text || ' jam ' || (p_minutes % 60)::text || ' menit'
    else greatest(p_minutes, 0)::text || ' menit'
  end
$$;

create or replace function private.overtime_number()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year text := to_char(now() at time zone 'Asia/Jakarta', 'YYYY');
  v_next integer;
begin
  perform pg_advisory_xact_lock(hashtext('LBR:' || v_year));
  select coalesce(max(split_part(number, '-', 3)::integer), 0) + 1 into v_next
  from public.overtime_requests where number like 'LBR-' || v_year || '-%';
  return 'LBR-' || v_year || '-' || lpad(v_next::text, 4, '0');
end;
$$;

create or replace function private.overtime_weighted_hours(
  p_kind public.overtime_day_kind,
  p_six_day_week boolean,
  p_minutes integer
)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_hours numeric := greatest(coalesce(p_minutes, 0), 0) / 60.0;
  v_base numeric := case when p_six_day_week then 7 else 8 end;
begin
  if p_kind = 'hari_kerja' then
    return round(1.5 * least(v_hours, 1) + 2 * greatest(v_hours - 1, 0), 2);
  end if;
  return round(
    2 * least(v_hours, v_base)
      + 3 * least(greatest(v_hours - v_base, 0), 1)
      + 4 * greatest(v_hours - v_base - 1, 0),
    2
  );
end;
$$;

create or replace function private.overtime_hourly_wage(p_user uuid, p_on date)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select floor((c.base_salary + c.fixed_allowance) / 173.0)::bigint
  from public.employment_contracts c
  where c.user_id = p_user and c.status in ('berlaku', 'diganti')
    and c.starts_on <= p_on and (c.ends_on is null or c.ends_on >= p_on)
  order by c.starts_on desc
  limit 1
$$;

create or replace function private.overtime_actual_minutes(p_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select greatest(
      floor(extract(epoch from least(a.clock_out_at, r.ends_at) - greatest(a.clock_in_at, r.starts_at)) / 60),
      0
    )::integer
    from public.attendance_records a
    where a.user_id = r.user_id and a.work_date = r.work_date
      and a.clock_out_at is not null and not a.forgot_clock_out
  ), 0)
  from public.overtime_requests r where r.id = p_id
$$;

create or replace function private.check_overtime(
  p_id uuid,
  p_user uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_by_other boolean
)
returns table (work_date date, minutes integer, day_kind public.overtime_day_kind, six_day_week boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_settings public.overtime_settings;
  v_date date;
  v_minutes integer;
  v_schedule record;
  v_kind public.overtime_day_kind;
  v_six boolean;
  v_week integer;
  v_conflict text;
begin
  if p_starts_at is null or p_ends_at is null then
    raise exception 'Isi jam mulai dan jam selesai lembur.' using errcode = '22023';
  end if;
  if p_ends_at <= p_starts_at then
    raise exception 'Jam selesai harus setelah jam mulai.' using errcode = '22023';
  end if;
  if p_ends_at - p_starts_at > interval '12 hours' then
    raise exception 'Satu pengajuan lembur paling lama 12 jam.' using errcode = '22023';
  end if;
  v_minutes := (extract(epoch from p_ends_at - p_starts_at) / 60)::integer;
  if v_minutes < 30 then
    raise exception 'Lembur minimal 30 menit.' using errcode = '22023';
  end if;
  select * into v_settings from public.overtime_settings where id;
  v_date := (p_starts_at at time zone 'Asia/Jakarta')::date;
  if v_date < private.today_wib() - 30 then
    raise exception 'Pengajuan paling lambat 30 hari setelah tanggal lembur.' using errcode = '22023';
  end if;
  if not p_by_other and v_settings.request_before and p_starts_at <= now() then
    raise exception 'Lembur diajukan sebelum jam mulai. Minta atasan atau HR mengajukan untuk Anda.'
      using errcode = '22023';
  end if;
  select s.start_time, s.end_time, s.workdays into v_schedule from private.effective_schedule(p_user, null) s;
  v_six := cardinality(coalesce(v_schedule.workdays, array[1, 2, 3, 4, 5, 6]::smallint[])) >= 6;
  v_kind := case
    when extract(isodow from v_date)::smallint = any (coalesce(v_schedule.workdays, array[1, 2, 3, 4, 5, 6]::smallint[]))
      and not exists (select 1 from public.public_holidays h where h.holiday_on = v_date)
    then 'hari_kerja'::public.overtime_day_kind
    else 'hari_libur'::public.overtime_day_kind
  end;
  if v_kind = 'hari_kerja' then
    if v_schedule.start_time is not null and tstzrange(p_starts_at, p_ends_at) && tstzrange(
      (v_date + v_schedule.start_time) at time zone 'Asia/Jakarta',
      (v_date + v_schedule.end_time) at time zone 'Asia/Jakarta'
    ) then
      raise exception 'Jam lembur tidak boleh di dalam jam kerja (% sampai %).',
        to_char(v_schedule.start_time, 'HH24.MI'), to_char(v_schedule.end_time, 'HH24.MI')
        using errcode = '22023';
    end if;
    if v_minutes > v_settings.workday_max_minutes then
      raise exception 'Lembur hari kerja paling lama % sehari.', private.minutes_label(v_settings.workday_max_minutes)
        using errcode = '22023';
    end if;
    select coalesce(sum(r.minutes), 0) into v_week
    from public.overtime_requests r
    where r.user_id = p_user and r.day_kind = 'hari_kerja' and r.status in ('menunggu', 'disetujui')
      and r.id is distinct from p_id
      and date_trunc('week', r.work_date) = date_trunc('week', v_date);
    if v_week + v_minutes > v_settings.weekly_max_minutes then
      raise exception 'Lembur hari kerja paling lama % seminggu. Sisa minggu ini %.',
        private.minutes_label(v_settings.weekly_max_minutes),
        private.minutes_label(greatest(v_settings.weekly_max_minutes - v_week, 0))
        using errcode = '22023';
    end if;
  elsif v_minutes > v_settings.rest_day_max_minutes then
    raise exception 'Lembur hari libur paling lama % sehari.', private.minutes_label(v_settings.rest_day_max_minutes)
      using errcode = '22023';
  end if;
  select r.number into v_conflict
  from public.overtime_requests r
  where r.user_id = p_user and r.status in ('menunggu', 'disetujui') and r.id is distinct from p_id
    and tstzrange(r.starts_at, r.ends_at) && tstzrange(p_starts_at, p_ends_at)
  limit 1;
  if v_conflict is not null then
    raise exception 'Jam itu sudah ada di pengajuan %.', v_conflict using errcode = '22023';
  end if;
  select l.number into v_conflict
  from public.leave_requests l
  where l.user_id = p_user and l.status in ('menunggu', 'disetujui') and l.half is null
    and v_date between l.starts_on and l.ends_on
  limit 1;
  if v_conflict is not null then
    raise exception 'Tanggal itu ada di pengajuan cuti %.', v_conflict using errcode = '22023';
  end if;
  return query select v_date, v_minutes, v_kind, v_six;
end;
$$;

create or replace function public.request_overtime(
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_reason text,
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
  v_by_other boolean := coalesce(p_user, auth.uid()) <> auth.uid();
  v_reason text := btrim(coalesce(p_reason, ''));
  v_check record;
  v_id uuid;
begin
  if v_actor is null or not private.person_active(v_actor) then
    raise exception 'Sesi berakhir. Silakan masuk lagi.' using errcode = '42501';
  end if;
  if v_by_other and not (private.is_hr() or private.manages_employee(v_user)) then
    raise exception 'Lembur untuk karyawan lain diajukan atasan atau HR.' using errcode = '42501';
  end if;
  if not private.is_leave_employee(v_user) then
    raise exception 'Akun ini tidak memakai lembur.' using errcode = '22023';
  end if;
  if char_length(v_reason) not between 5 and 500 then
    raise exception 'Tulis pekerjaan lembur 5 sampai 500 karakter.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('lembur:' || v_user::text));
  select * into v_check from private.check_overtime(null, v_user, p_starts_at, p_ends_at, v_by_other);
  insert into public.overtime_requests (
    number, user_id, work_date, starts_at, ends_at, minutes, day_kind, six_day_week, reason, requested_by
  ) values (
    private.overtime_number(), v_user, v_check.work_date, p_starts_at, p_ends_at, v_check.minutes,
    v_check.day_kind, v_check.six_day_week, v_reason, v_actor
  ) returning id into v_id;
  perform private.approval_advance('lembur', v_id, v_user, null);
  return v_id;
end;
$$;

create or replace function public.update_overtime_request(
  p_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.overtime_requests;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_check record;
begin
  if auth.uid() is null then
    raise exception 'Sesi berakhir. Silakan masuk lagi.' using errcode = '42501';
  end if;
  select * into v_row from public.overtime_requests where id = p_id for update;
  if v_row.id is null or (
    v_row.user_id <> auth.uid() and v_row.requested_by <> auth.uid()
    and not private.is_hr() and not private.manages_employee(v_row.user_id)
  ) then
    raise exception 'Pengajuan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status <> 'menunggu' then
    raise exception 'Pengajuan yang sudah diputuskan tidak bisa diubah.' using errcode = '22023';
  end if;
  if exists (select 1 from public.approval_stamps s where s.doc_type = 'lembur' and s.doc_id = p_id) then
    raise exception 'Pengajuan sudah ditandatangani penyetuju. Batalkan lalu ajukan ulang.' using errcode = '22023';
  end if;
  if char_length(v_reason) not between 5 and 500 then
    raise exception 'Tulis pekerjaan lembur 5 sampai 500 karakter.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('lembur:' || v_row.user_id::text));
  select * into v_check
  from private.check_overtime(p_id, v_row.user_id, p_starts_at, p_ends_at, auth.uid() <> v_row.user_id);
  update public.overtime_requests
  set work_date = v_check.work_date, starts_at = p_starts_at, ends_at = p_ends_at, minutes = v_check.minutes,
      day_kind = v_check.day_kind, six_day_week = v_check.six_day_week, reason = v_reason
  where id = p_id;
end;
$$;

create or replace function public.cancel_overtime_request(p_id uuid, p_note text default null)
returns public.overtime_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.overtime_requests;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_own boolean;
  v_lead boolean;
begin
  if auth.uid() is null then
    raise exception 'Sesi berakhir. Silakan masuk lagi.' using errcode = '42501';
  end if;
  select * into v_row from public.overtime_requests where id = p_id for update;
  v_own := v_row.user_id = auth.uid() or v_row.requested_by = auth.uid();
  v_lead := private.is_hr() or private.manages_employee(v_row.user_id);
  if v_row.id is null or not (v_own or v_lead) then
    raise exception 'Pengajuan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status not in ('menunggu', 'disetujui') then
    raise exception 'Pengajuan ini sudah selesai.' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Catatan maksimal 500 karakter.' using errcode = '22023';
  end if;
  if v_row.status = 'disetujui' then
    if v_lead and v_row.user_id <> auth.uid() then
      if v_note is null or char_length(v_note) < 5 then
        raise exception 'Tulis alasan pembatalan minimal 5 karakter.' using errcode = '22023';
      end if;
    elsif v_row.starts_at <= now() then
      raise exception 'Lembur yang sudah dimulai dibatalkan oleh atasan atau HR.' using errcode = '22023';
    end if;
  end if;
  update public.overtime_requests
  set status = 'dibatalkan', cancelled_by = auth.uid(), cancelled_at = now(), cancel_note = v_note
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Pengajuan dibatalkan'
  where doc_type = 'lembur' and doc_id = p_id and status = 'menunggu';
  return v_row.status;
end;
$$;

create or replace function private.overtime_content(p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id, 'number', r.number, 'user_id', r.user_id, 'work_date', r.work_date,
    'starts_at', to_char(r.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'ends_at', to_char(r.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'minutes', r.minutes, 'day_kind', r.day_kind, 'reason', r.reason
  )::text
  from public.overtime_requests r where r.id = p_id
$$;

create or replace function public.decide_overtime_request(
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
  v_row public.overtime_requests;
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

  select * into v_row from public.overtime_requests where id = p_id for update;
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

  v_task := private.approval_current_task('lembur', p_id);
  if v_task.id is null then
    perform private.approval_advance('lembur', p_id, v_row.user_id, null);
    v_task := private.approval_current_task('lembur', p_id);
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

  v_hash := private.sha256_hex(private.document_content('lembur', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'lembur', p_id, v_row.user_id, p_decision, p_actor,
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
    v_next := private.approval_advance('lembur', p_id, v_row.user_id, null);
    if v_next is not null then
      return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', false);
    end if;
  end if;

  update public.overtime_requests
  set status = p_decision::text::public.overtime_status, decided_by = p_actor, decided_at = v_now,
      decision_note = v_note
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'lembur' and doc_id = p_id and status = 'menunggu';

  return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', true);
end;
$$;

create or replace function public.overtime_details(p_ids uuid[])
returns table (
  id uuid,
  actual_minutes integer,
  paid_minutes integer,
  weighted_hours numeric,
  hourly_wage bigint,
  amount bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_round integer;
  v_wages boolean := private.reads_contracts();
begin
  if auth.uid() is null then
    raise exception 'Sesi berakhir. Silakan masuk lagi.' using errcode = '42501';
  end if;
  select round_minutes into v_round from public.overtime_settings where overtime_settings.id;
  v_round := coalesce(v_round, 30);
  return query
  with base as (
    select r.*, private.overtime_actual_minutes(r.id) as actual
    from public.overtime_requests r
    where r.id = any (p_ids)
      and (
        private.reads_leave_of(r.user_id)
        or r.requested_by = auth.uid()
        or exists (
          select 1 from public.approval_tasks t
          where t.doc_type = 'lembur' and t.doc_id = r.id and auth.uid() = any (t.assignee_ids)
        )
      )
  ),
  paid as (
    select b.*,
      case when b.status = 'disetujui' then least((b.actual / v_round) * v_round, b.minutes::integer) else 0 end
        as paid_min
    from base b
  )
  select p.id, p.actual, p.paid_min,
    private.overtime_weighted_hours(p.day_kind, p.six_day_week, p.paid_min),
    case when v_wages or p.user_id = auth.uid() then private.overtime_hourly_wage(p.user_id, p.work_date) end,
    case when v_wages or p.user_id = auth.uid() then
      round(private.overtime_hourly_wage(p.user_id, p.work_date)
        * private.overtime_weighted_hours(p.day_kind, p.six_day_week, p.paid_min))::bigint
    end
  from paid p;
end;
$$;

create or replace function public.save_overtime_settings(
  p_workday_max_minutes integer,
  p_weekly_max_minutes integer,
  p_rest_day_max_minutes integer,
  p_round_minutes integer,
  p_request_before boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.manages_leave_rules() then
    raise exception 'Hanya owner dan manajer HR yang bisa mengubah aturan lembur.' using errcode = '42501';
  end if;
  if p_workday_max_minutes is null or p_workday_max_minutes not between 30 and 720 then
    raise exception 'Batas lembur hari kerja 30 menit sampai 12 jam.' using errcode = '22023';
  end if;
  if p_weekly_max_minutes is null or p_weekly_max_minutes not between 30 and 3600 then
    raise exception 'Batas lembur seminggu 30 menit sampai 60 jam.' using errcode = '22023';
  end if;
  if p_rest_day_max_minutes is null or p_rest_day_max_minutes not between 30 and 720 then
    raise exception 'Batas lembur hari libur 30 menit sampai 12 jam.' using errcode = '22023';
  end if;
  if p_round_minutes is null or p_round_minutes not in (1, 15, 30, 60) then
    raise exception 'Pilih pembulatan jam lembur.' using errcode = '22023';
  end if;
  update public.overtime_settings
  set workday_max_minutes = p_workday_max_minutes, weekly_max_minutes = p_weekly_max_minutes,
      rest_day_max_minutes = p_rest_day_max_minutes, round_minutes = p_round_minutes,
      request_before = coalesce(p_request_before, true), updated_by = auth.uid()
  where id;
end;
$$;

revoke all on function private.minutes_label(integer) from public, anon, authenticated;
revoke all on function private.overtime_number() from public, anon, authenticated;
revoke all on function private.overtime_weighted_hours(public.overtime_day_kind, boolean, integer) from public, anon, authenticated;
revoke all on function private.overtime_hourly_wage(uuid, date) from public, anon, authenticated;
revoke all on function private.overtime_actual_minutes(uuid) from public, anon, authenticated;
revoke all on function private.check_overtime(uuid, uuid, timestamptz, timestamptz, boolean) from public, anon, authenticated;
revoke all on function private.overtime_content(uuid) from public, anon, authenticated;
revoke all on function public.request_overtime(timestamptz, timestamptz, text, uuid) from public, anon;
grant execute on function public.request_overtime(timestamptz, timestamptz, text, uuid) to authenticated;
revoke all on function public.update_overtime_request(uuid, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.update_overtime_request(uuid, timestamptz, timestamptz, text) to authenticated;
revoke all on function public.cancel_overtime_request(uuid, text) from public, anon;
grant execute on function public.cancel_overtime_request(uuid, text) to authenticated;
revoke all on function public.decide_overtime_request(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) from public, anon, authenticated;
grant execute on function public.decide_overtime_request(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) to service_role;
revoke all on function public.overtime_details(uuid[]) from public, anon;
grant execute on function public.overtime_details(uuid[]) to authenticated;
revoke all on function public.save_overtime_settings(integer, integer, integer, integer, boolean) from public, anon;
grant execute on function public.save_overtime_settings(integer, integer, integer, integer, boolean) to authenticated;

alter publication supabase_realtime add table public.overtime_settings, public.overtime_requests;
