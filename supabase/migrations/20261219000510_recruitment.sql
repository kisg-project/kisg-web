alter table public.job_applications
  add column hired_user_id uuid references public.profiles (id) on delete set null,
  add column stage_changed_at timestamptz not null default now();

create table public.job_application_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.job_applications (id) on delete cascade,
  from_status public.application_status,
  to_status public.application_status not null,
  note text check (note is null or char_length(note) <= 500),
  emailed boolean not null default false,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index job_application_events_application_idx
  on public.job_application_events (application_id, created_at);

create table public.job_interviews (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.job_applications (id) on delete cascade,
  round smallint not null check (round >= 1),
  scheduled_at timestamptz not null,
  duration_minutes smallint not null default 60 check (duration_minutes between 15 and 480),
  mode public.interview_mode not null,
  location text not null check (char_length(location) between 2 and 300),
  interviewer_id uuid not null references public.profiles (id),
  score smallint check (score between 1 and 5),
  result public.interview_result,
  notes text check (notes is null or char_length(notes) <= 2000),
  scored_at timestamptz,
  cancelled_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint job_interviews_round unique (application_id, round),
  constraint job_interviews_scored check ((score is null) = (result is null))
);
create index job_interviews_interviewer_idx on public.job_interviews (interviewer_id, scheduled_at)
  where cancelled_at is null;

create table public.job_offers (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null unique references public.job_applications (id) on delete cascade,
  number text not null unique,
  position_title text not null check (char_length(position_title) between 2 and 120),
  department text check (department is null or char_length(department) <= 80),
  employment_status public.employment_status not null,
  start_on date not null,
  ends_on date,
  monthly_salary bigint not null check (monthly_salary > 0),
  valid_until date not null,
  notes text check (notes is null or char_length(notes) <= 1000),
  sent_at timestamptz,
  created_by uuid references public.profiles (id),
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint job_offers_dates check (ends_on is null or ends_on > start_on),
  constraint job_offers_end_required check (
    employment_status not in ('kontrak', 'percobaan', 'magang') or ends_on is not null
  ),
  constraint job_offers_permanent_open check (employment_status <> 'tetap' or ends_on is null)
);

create trigger set_updated_at before update on public.job_interviews
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.job_offers
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.job_interviews
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.job_offers
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.job_application_events
  for each row execute function private.audit_row();

create or replace function private.application_rank(p_status public.application_status)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_status
    when 'baru' then 1
    when 'diproses' then 2
    when 'wawancara' then 3
    when 'penawaran' then 4
    when 'diterima' then 5
    else 9
  end
$$;

create or replace function private.log_application_stage(
  p_application uuid,
  p_from public.application_status,
  p_to public.application_status,
  p_note text,
  p_emailed boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.job_applications
  set status = p_to, stage_changed_at = now()
  where id = p_application;
  insert into public.job_application_events (application_id, from_status, to_status, note, emailed, created_by)
  values (p_application, p_from, p_to, nullif(btrim(coalesce(p_note, '')), ''), coalesce(p_emailed, false), auth.uid());
end;
$$;

create or replace function private.lock_application(p_id uuid)
returns public.job_applications
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.job_applications;
begin
  if auth.uid() is null or not private.is_hr() then
    raise exception 'Hanya HR yang bisa memproses lamaran.' using errcode = '42501';
  end if;
  select * into v_row from public.job_applications
  where id = p_id and deleted_at is null
  for update;
  if not found then
    raise exception 'Lamaran tidak ditemukan.' using errcode = '22023';
  end if;
  return v_row;
end;
$$;

create or replace function public.move_application(
  p_id uuid,
  p_status public.application_status,
  p_note text default null,
  p_emailed boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.job_applications := private.lock_application(p_id);
begin
  if v_row.status = p_status then
    raise exception 'Lamaran sudah di tahap ini.' using errcode = '22023';
  end if;
  if v_row.status = 'diterima' then
    raise exception 'Pelamar yang sudah diterima tidak bisa dipindah tahap.' using errcode = '22023';
  end if;
  if p_status = 'diterima' then
    raise exception 'Pelamar diterima lewat tombol Jadikan karyawan.' using errcode = '22023';
  end if;
  if p_status = 'penawaran' and not exists (select 1 from public.job_offers where application_id = p_id) then
    raise exception 'Buat offering letter dulu.' using errcode = '22023';
  end if;
  if p_status = 'ditolak' and char_length(btrim(coalesce(p_note, ''))) < 3 then
    raise exception 'Tulis alasan penolakan.' using errcode = '22023';
  end if;
  perform private.log_application_stage(p_id, v_row.status, p_status, p_note, p_emailed);
end;
$$;

create or replace function public.schedule_interview(
  p_application uuid,
  p_scheduled_at timestamptz,
  p_mode public.interview_mode,
  p_location text,
  p_interviewer uuid,
  p_duration integer default 60
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.job_applications := private.lock_application(p_application);
  v_id uuid;
begin
  if v_row.status in ('diterima', 'ditolak') then
    raise exception 'Lamaran ini sudah selesai diproses.' using errcode = '22023';
  end if;
  if p_scheduled_at < now() - interval '1 hour' then
    raise exception 'Jadwal wawancara tidak boleh di masa lalu.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = p_interviewer and p.is_active and p.deleted_at is null
      and exists (select 1 from public.user_roles ur where ur.user_id = p.id and ur.role not in ('cms', 'agen'))
  ) then
    raise exception 'Pewawancara harus karyawan aktif.' using errcode = '22023';
  end if;
  insert into public.job_interviews (
    application_id, round, scheduled_at, duration_minutes, mode, location, interviewer_id, created_by
  )
  values (
    p_application,
    coalesce((select max(round) from public.job_interviews where application_id = p_application), 0) + 1,
    p_scheduled_at,
    coalesce(p_duration, 60),
    p_mode,
    btrim(coalesce(p_location, '')),
    p_interviewer,
    auth.uid()
  )
  returning id into v_id;
  if private.application_rank(v_row.status) < private.application_rank('wawancara') then
    perform private.log_application_stage(p_application, v_row.status, 'wawancara', null, false);
  end if;
  return v_id;
end;
$$;

create or replace function public.cancel_interview(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application uuid;
begin
  select application_id into v_application from public.job_interviews
  where id = p_id and cancelled_at is null and score is null;
  if v_application is null then
    raise exception 'Wawancara tidak ditemukan atau sudah dinilai.' using errcode = '22023';
  end if;
  perform private.lock_application(v_application);
  update public.job_interviews set cancelled_at = now() where id = p_id;
end;
$$;

create or replace function public.score_interview(
  p_id uuid,
  p_score integer,
  p_result public.interview_result,
  p_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.job_interviews;
begin
  select * into v_row from public.job_interviews where id = p_id and cancelled_at is null for update;
  if not found then
    raise exception 'Wawancara tidak ditemukan.' using errcode = '22023';
  end if;
  if auth.uid() is null or not (v_row.interviewer_id = auth.uid() or private.is_hr()) then
    raise exception 'Hanya pewawancara atau HR yang bisa menilai.' using errcode = '42501';
  end if;
  if p_score is null or p_score not between 1 and 5 or p_result is null then
    raise exception 'Isi nilai 1 sampai 5 dan hasil wawancara.' using errcode = '22023';
  end if;
  update public.job_interviews
  set score = p_score, result = p_result, notes = nullif(btrim(coalesce(p_notes, '')), ''), scored_at = now()
  where id = p_id;
end;
$$;

create or replace function public.save_job_offer(
  p_application uuid,
  p_position_title text,
  p_employment_status public.employment_status,
  p_start_on date,
  p_salary bigint,
  p_valid_until date,
  p_department text default null,
  p_ends_on date default null,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.job_applications := private.lock_application(p_application);
  v_offer public.job_offers;
  v_year text := to_char(now() at time zone 'Asia/Jakarta', 'YYYY');
  v_next integer;
begin
  if v_row.status in ('diterima', 'ditolak') then
    raise exception 'Lamaran ini sudah selesai diproses.' using errcode = '22023';
  end if;
  if p_valid_until < (now() at time zone 'Asia/Jakarta')::date then
    raise exception 'Batas jawaban tidak boleh di masa lalu.' using errcode = '22023';
  end if;
  select * into v_offer from public.job_offers where application_id = p_application;
  if found then
    update public.job_offers
    set position_title = btrim(p_position_title),
      department = nullif(btrim(coalesce(p_department, '')), ''),
      employment_status = p_employment_status,
      start_on = p_start_on,
      ends_on = p_ends_on,
      monthly_salary = p_salary,
      valid_until = p_valid_until,
      notes = nullif(btrim(coalesce(p_notes, '')), ''),
      sent_at = null,
      updated_by = auth.uid()
    where id = v_offer.id
    returning * into v_offer;
  else
    perform pg_advisory_xact_lock(hashtext('job_offer_number:' || v_year));
    select coalesce(max(split_part(number, '-', 3)::integer), 0) + 1 into v_next
    from public.job_offers where number like 'OL-' || v_year || '-%';
    insert into public.job_offers (
      application_id, number, position_title, department, employment_status, start_on, ends_on,
      monthly_salary, valid_until, notes, created_by, updated_by
    )
    values (
      p_application, 'OL-' || v_year || '-' || lpad(v_next::text, 4, '0'), btrim(p_position_title),
      nullif(btrim(coalesce(p_department, '')), ''), p_employment_status, p_start_on, p_ends_on,
      p_salary, p_valid_until, nullif(btrim(coalesce(p_notes, '')), ''), auth.uid(), auth.uid()
    )
    returning * into v_offer;
  end if;
  if v_row.status <> 'penawaran' then
    perform private.log_application_stage(p_application, v_row.status, 'penawaran', null, false);
  end if;
  return jsonb_build_object('id', v_offer.id, 'number', v_offer.number);
end;
$$;

create or replace function public.mark_offer_sent(p_offer uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application uuid;
begin
  select application_id into v_application from public.job_offers where id = p_offer;
  if v_application is null then
    raise exception 'Offering letter tidak ditemukan.' using errcode = '22023';
  end if;
  perform private.lock_application(v_application);
  update public.job_offers set sent_at = now() where id = p_offer;
  update public.job_application_events set emailed = true
  where id = (
    select id from public.job_application_events
    where application_id = v_application and to_status = 'penawaran'
    order by created_at desc limit 1
  );
end;
$$;

create or replace function public.hire_applicant(p_application uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.job_applications := private.lock_application(p_application);
  v_offer public.job_offers;
begin
  if not private.has_role('owner', 'admin') then
    raise exception 'Hanya owner yang bisa menjadikan pelamar karyawan.' using errcode = '42501';
  end if;
  if v_row.status <> 'penawaran' or v_row.hired_user_id is not null then
    raise exception 'Pelamar harus di tahap Penawaran dan belum punya akun.' using errcode = '22023';
  end if;
  select * into v_offer from public.job_offers where application_id = p_application;
  if not found then
    raise exception 'Buat offering letter dulu.' using errcode = '22023';
  end if;
  update public.job_applications set hired_user_id = p_user where id = p_application;
  update public.employee_profiles
  set employment_status = v_offer.employment_status,
    joined_on = v_offer.start_on,
    ends_on = v_offer.ends_on
  where user_id = p_user;
  if not found then
    raise exception 'Akun karyawan belum siap. Coba lagi.' using errcode = '22023';
  end if;
  perform private.log_application_stage(p_application, v_row.status, 'diterima', v_offer.position_title, false);
end;
$$;

alter table public.job_application_events enable row level security;
alter table public.job_interviews enable row level security;
alter table public.job_offers enable row level security;

revoke all on public.job_application_events, public.job_interviews, public.job_offers from anon, authenticated;
grant select on public.job_application_events, public.job_interviews, public.job_offers to authenticated;
grant all on public.job_application_events, public.job_interviews, public.job_offers to service_role;

create policy "lamaran: dibaca hr"
  on public.job_applications for select to authenticated using (private.is_hr());
create policy "lamaran: dibaca pewawancara"
  on public.job_applications for select to authenticated
  using (exists (
    select 1 from public.job_interviews i
    where i.application_id = job_applications.id
      and i.interviewer_id = (select auth.uid())
      and i.cancelled_at is null
  ));
create policy "riwayat lamaran: dibaca hr"
  on public.job_application_events for select to authenticated using (private.is_hr());
create policy "wawancara: hr dan pewawancara"
  on public.job_interviews for select to authenticated
  using (private.is_hr() or interviewer_id = (select auth.uid()));
create policy "offering letter: dibaca hr"
  on public.job_offers for select to authenticated using (private.is_hr());

create policy "cv lamaran: dibaca hr dan pewawancara"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'job-applications'
    and (
      private.is_hr()
      or exists (
        select 1
        from public.job_applications a
        join public.job_interviews i on i.application_id = a.id
        where a.cv_path = storage.objects.name
          and i.interviewer_id = (select auth.uid())
          and i.cancelled_at is null
      )
    )
  );

revoke all on function private.application_rank(public.application_status) from public, anon, authenticated;
revoke all on function private.log_application_stage(uuid, public.application_status, public.application_status, text, boolean) from public, anon, authenticated;
revoke all on function private.lock_application(uuid) from public, anon, authenticated;
revoke all on function public.move_application(uuid, public.application_status, text, boolean) from public, anon;
revoke all on function public.schedule_interview(uuid, timestamptz, public.interview_mode, text, uuid, integer) from public, anon;
revoke all on function public.cancel_interview(uuid) from public, anon;
revoke all on function public.score_interview(uuid, integer, public.interview_result, text) from public, anon;
revoke all on function public.save_job_offer(uuid, text, public.employment_status, date, bigint, date, text, date, text) from public, anon;
revoke all on function public.mark_offer_sent(uuid) from public, anon;
revoke all on function public.hire_applicant(uuid, uuid) from public, anon;
grant execute on function public.move_application(uuid, public.application_status, text, boolean) to authenticated;
grant execute on function public.schedule_interview(uuid, timestamptz, public.interview_mode, text, uuid, integer) to authenticated;
grant execute on function public.cancel_interview(uuid) to authenticated;
grant execute on function public.score_interview(uuid, integer, public.interview_result, text) to authenticated;
grant execute on function public.save_job_offer(uuid, text, public.employment_status, date, bigint, date, text, date, text) to authenticated;
grant execute on function public.mark_offer_sent(uuid) to authenticated;
grant execute on function public.hire_applicant(uuid, uuid) to authenticated;

alter publication supabase_realtime add table public.job_applications, public.job_application_events,
  public.job_interviews, public.job_offers;
