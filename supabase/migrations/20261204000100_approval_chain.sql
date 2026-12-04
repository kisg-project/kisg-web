create type public.approval_step_kind as enum ('atasan', 'jabatan');
create type public.approval_task_status as enum (
  'menunggu', 'disetujui', 'ditolak', 'dilewati', 'dieskalasi', 'dibatalkan'
);

create table public.approval_settings (
  doc_type public.approval_doc_type primary key,
  escalate_hours integer not null default 24,
  reminder_hours integer not null default 12,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id),
  constraint approval_settings_hours check (
    escalate_hours between 1 and 168 and reminder_hours between 1 and escalate_hours
  )
);

create table public.approval_flow_steps (
  id uuid primary key default gen_random_uuid(),
  doc_type public.approval_doc_type not null,
  step_order smallint not null,
  kind public.approval_step_kind not null,
  position_id uuid references public.positions (id),
  label text not null,
  min_amount bigint,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint approval_flow_steps_order unique (doc_type, step_order),
  constraint approval_flow_steps_position check ((kind = 'jabatan') = (position_id is not null)),
  constraint approval_flow_steps_amount check (min_amount is null or min_amount >= 0),
  constraint approval_flow_steps_label check (char_length(label) between 1 and 80)
);

create table public.approval_tasks (
  id uuid primary key default gen_random_uuid(),
  doc_type public.approval_doc_type not null,
  doc_id uuid not null,
  requester_id uuid not null references public.profiles (id),
  step_order smallint,
  label text not null,
  position_id uuid references public.positions (id),
  assignee_ids uuid[] not null default '{}',
  status public.approval_task_status not null default 'menunggu',
  note text,
  due_at timestamptz,
  reminded_at timestamptz,
  acted_by uuid references public.profiles (id),
  acted_at timestamptz,
  stamp_id uuid references public.approval_stamps (id),
  created_at timestamptz not null default now(),
  constraint approval_tasks_open_has_assignee check (
    status <> 'menunggu' or cardinality(assignee_ids) > 0
  )
);
create index approval_tasks_doc_idx on public.approval_tasks (doc_type, doc_id, created_at);
create index approval_tasks_open_idx on public.approval_tasks (due_at) where status = 'menunggu';
create index approval_tasks_assignee_idx on public.approval_tasks using gin (assignee_ids);
create unique index approval_tasks_one_open on public.approval_tasks (doc_type, doc_id)
  where status = 'menunggu';

create table public.approval_delegations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  delegate_id uuid references public.profiles (id),
  starts_on date not null,
  ends_on date not null,
  created_at timestamptz not null default now(),
  constraint approval_delegations_dates check (ends_on >= starts_on),
  constraint approval_delegations_not_self check (delegate_id is distinct from user_id)
);
create index approval_delegations_user_idx on public.approval_delegations (user_id, ends_on);

alter table public.approval_settings enable row level security;
alter table public.approval_flow_steps enable row level security;
alter table public.approval_tasks enable row level security;
alter table public.approval_delegations enable row level security;
revoke all on public.approval_settings, public.approval_flow_steps, public.approval_tasks,
  public.approval_delegations from anon, authenticated;
grant select on public.approval_settings, public.approval_flow_steps, public.approval_tasks to authenticated;
grant select, insert, delete on public.approval_delegations to authenticated;
grant all on public.approval_settings, public.approval_flow_steps, public.approval_tasks,
  public.approval_delegations to service_role;

create policy "pengaturan persetujuan: dibaca staf" on public.approval_settings
  for select to authenticated using (private.is_staff());
create policy "alur persetujuan: dibaca staf" on public.approval_flow_steps
  for select to authenticated using (private.is_staff());
create policy "tugas persetujuan: penyetuju, pengaju, dan owner" on public.approval_tasks
  for select to authenticated
  using (
    (select auth.uid()) = any (assignee_ids)
    or requester_id = (select auth.uid())
    or acted_by = (select auth.uid())
    or private.has_role('owner')
  );
create policy "tidak di kantor: dibaca pemilik dan wakilnya" on public.approval_delegations
  for select to authenticated
  using (user_id = (select auth.uid()) or delegate_id = (select auth.uid()));
create policy "tidak di kantor: dibuat pemilik" on public.approval_delegations
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_staff());
create policy "tidak di kantor: dihapus pemilik" on public.approval_delegations
  for delete to authenticated
  using (user_id = (select auth.uid()));

create or replace function private.person_active(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p where p.id = p_user and p.is_active and p.deleted_at is null
  )
$$;

create or replace function private.requester_position(p_user uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select h.position_id
  from public.position_holders h
  join public.positions pos on pos.id = h.position_id and pos.deleted_at is null
  where h.user_id = p_user and h.ended_at is null and h.started_at <= private.today_wib()
  order by pos.level, pos.sort_order
  limit 1
$$;

create or replace function private.stand_in(p_user uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when d.id is null then p_user
    when d.delegate_id is not null and private.person_active(d.delegate_id) then d.delegate_id
    else null
  end
  from (select p_user as u) x
  left join lateral (
    select ad.id, ad.delegate_id
    from public.approval_delegations ad
    where ad.user_id = p_user and private.today_wib() between ad.starts_on and ad.ends_on
    order by ad.created_at desc
    limit 1
  ) d on true
$$;

create or replace function private.position_approvers(
  p_position uuid,
  p_exclude uuid[],
  p_climb boolean
)
returns table (position_id uuid, approvers uuid[], reason text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_current uuid := p_position;
  v_seen uuid[] := array[]::uuid[];
  v_holders uuid[];
  v_people uuid[];
begin
  while v_current is not null and not (v_current = any (v_seen)) loop
    v_seen := v_seen || v_current;
    select coalesce(array_agg(h.user_id), array[]::uuid[]) into v_holders
    from public.position_holders h
    where h.position_id = v_current
      and h.ended_at is null
      and h.started_at <= private.today_wib()
      and private.person_active(h.user_id);
    if cardinality(v_holders) = 0 then
      if not p_climb then
        return query select v_current, array[]::uuid[], 'jabatan belum terisi'::text;
        return;
      end if;
    else
      select coalesce(array_agg(distinct s.u), array[]::uuid[]) into v_people
      from (select private.stand_in(x) as u from unnest(v_holders) x) s
      where s.u is not null and not (s.u = any (p_exclude));
      if cardinality(v_people) > 0 then
        return query select v_current, v_people, null::text;
        return;
      end if;
      if not p_climb and not exists (
        select 1 from unnest(v_holders) x where private.stand_in(x) is null
      ) then
        return query select v_current, array[]::uuid[],
          case when exists (select 1 from unnest(v_holders) x where x = any (p_exclude))
            then 'pengaju atau penyetuju sebelumnya' else 'jabatan belum terisi' end;
        return;
      end if;
    end if;
    select pos.parent_id into v_current from public.positions pos where pos.id = v_current;
  end loop;
  select coalesce(array_agg(distinct r.user_id), array[]::uuid[]) into v_people
  from public.user_roles r
  where r.role = 'owner' and private.person_active(r.user_id) and not (r.user_id = any (p_exclude));
  return query select null::uuid, v_people,
    case when cardinality(v_people) = 0 then 'tidak ada penyetuju' else null end;
end;
$$;

create or replace function private.approval_advance(
  p_doc_type public.approval_doc_type,
  p_doc_id uuid,
  p_requester uuid,
  p_amount bigint default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_step public.approval_flow_steps;
  v_last smallint;
  v_exclude uuid[];
  v_target record;
  v_hours integer;
  v_task uuid;
  v_start uuid;
begin
  select coalesce(max(step_order), 0) into v_last
  from public.approval_tasks
  where doc_type = p_doc_type and doc_id = p_doc_id and step_order is not null;

  select coalesce(escalate_hours, 24) into v_hours
  from public.approval_settings where doc_type = p_doc_type;
  v_hours := coalesce(v_hours, 24);

  select array[p_requester] || coalesce(array_agg(acted_by), array[]::uuid[]) into v_exclude
  from public.approval_tasks
  where doc_type = p_doc_type and doc_id = p_doc_id and status = 'disetujui';

  for v_step in
    select * from public.approval_flow_steps
    where doc_type = p_doc_type and step_order > v_last
    order by step_order
  loop
    if v_step.min_amount is not null and coalesce(p_amount, 0) < v_step.min_amount then
      insert into public.approval_tasks (doc_type, doc_id, requester_id, step_order, label, position_id, status, note)
      values (p_doc_type, p_doc_id, p_requester, v_step.step_order, v_step.label, v_step.position_id,
              'dilewati', 'di bawah batas nominal');
      continue;
    end if;
    if v_step.kind = 'atasan' then
      v_start := (select pos.parent_id from public.positions pos
                  where pos.id = private.requester_position(p_requester));
      if v_start is null and private.requester_position(p_requester) is null then
        v_start := (select id from public.positions where code = 'direktur_utama');
      end if;
      select * into v_target from private.position_approvers(v_start, v_exclude, true);
    else
      select * into v_target from private.position_approvers(v_step.position_id, v_exclude, false);
    end if;
    if cardinality(v_target.approvers) = 0 then
      insert into public.approval_tasks (doc_type, doc_id, requester_id, step_order, label, position_id, status, note)
      values (p_doc_type, p_doc_id, p_requester, v_step.step_order, v_step.label,
              coalesce(v_target.position_id, v_step.position_id), 'dilewati',
              coalesce(v_target.reason, 'jabatan belum terisi'));
      continue;
    end if;
    insert into public.approval_tasks (
      doc_type, doc_id, requester_id, step_order, label, position_id, assignee_ids, due_at
    ) values (
      p_doc_type, p_doc_id, p_requester, v_step.step_order, v_step.label, v_target.position_id,
      v_target.approvers, now() + make_interval(hours => v_hours)
    ) returning id into v_task;
    return v_task;
  end loop;

  if not exists (
    select 1 from public.approval_tasks
    where doc_type = p_doc_type and doc_id = p_doc_id and status = 'disetujui'
  ) then
    select * into v_target from private.position_approvers(null, v_exclude, true);
    if cardinality(v_target.approvers) > 0 then
      insert into public.approval_tasks (
        doc_type, doc_id, requester_id, label, assignee_ids, due_at
      ) values (
        p_doc_type, p_doc_id, p_requester, 'Direktur Utama', v_target.approvers,
        now() + make_interval(hours => v_hours)
      ) returning id into v_task;
      return v_task;
    end if;
  end if;
  return null;
end;
$$;

create or replace function private.approval_current_task(
  p_doc_type public.approval_doc_type,
  p_doc_id uuid
)
returns public.approval_tasks
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.approval_tasks
  where doc_type = p_doc_type and doc_id = p_doc_id and status = 'menunggu'
  limit 1
$$;

create or replace function public.approval_escalate()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.approval_tasks;
  v_hours integer;
  v_exclude uuid[];
  v_target record;
  v_new uuid;
  v_count integer := 0;
  v_parent uuid;
begin
  for v_task in
    select * from public.approval_tasks t
    where t.status = 'menunggu'
      and t.reminded_at is null
      and t.due_at is not null
      and now() >= t.due_at - make_interval(hours => (
        select coalesce(s.escalate_hours - s.reminder_hours, 12)
        from public.approval_settings s where s.doc_type = t.doc_type
      ))
    for update skip locked
  loop
    update public.approval_tasks set reminded_at = now() where id = v_task.id;
    insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
    select a, 'persetujuan_pengingat', 'Masih menunggu persetujuan Anda', v_task.label,
      '/portal/persetujuan', 'approval-remind:' || v_task.id::text
    from unnest(v_task.assignee_ids) a
    on conflict (user_id, dedupe_key) do nothing;
  end loop;

  for v_task in
    select * from public.approval_tasks
    where status = 'menunggu' and due_at is not null and due_at < now()
    for update skip locked
  loop
    select coalesce(s.escalate_hours, 24) into v_hours
    from public.approval_settings s where s.doc_type = v_task.doc_type;
    v_hours := coalesce(v_hours, 24);
    select array[v_task.requester_id] || coalesce(array_agg(acted_by), array[]::uuid[]) into v_exclude
    from public.approval_tasks
    where doc_type = v_task.doc_type and doc_id = v_task.doc_id and status = 'disetujui';
    v_exclude := v_exclude || v_task.assignee_ids;
    v_parent := (select pos.parent_id from public.positions pos where pos.id = v_task.position_id);
    if v_task.position_id is null then
      continue;
    end if;
    select * into v_target from private.position_approvers(v_parent, v_exclude, true);
    if cardinality(v_target.approvers) = 0 then
      continue;
    end if;
    update public.approval_tasks
    set status = 'dieskalasi', note = 'Lewat batas waktu, naik ke atasan', acted_at = now()
    where id = v_task.id;
    insert into public.approval_tasks (
      doc_type, doc_id, requester_id, step_order, label, position_id, assignee_ids, due_at
    ) values (
      v_task.doc_type, v_task.doc_id, v_task.requester_id, v_task.step_order,
      v_task.label || ' (eskalasi)', v_target.position_id, v_target.approvers,
      now() + make_interval(hours => v_hours)
    ) returning id into v_new;
    insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
    select a, 'persetujuan_baru', 'Persetujuan naik ke Anda', v_task.label,
      '/portal/persetujuan', 'approval-task:' || v_new::text
    from unnest(v_target.approvers) a
    on conflict (user_id, dedupe_key) do nothing;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.approval_escalate() from public, anon, authenticated;
grant execute on function public.approval_escalate() to service_role;

create or replace function public.open_approval_assignees(
  p_doc_type public.approval_doc_type,
  p_doc_id uuid
)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select assignee_ids from public.approval_tasks
    where doc_type = p_doc_type and doc_id = p_doc_id and status = 'menunggu'
    limit 1
  ), array[]::uuid[])
$$;

revoke all on function public.open_approval_assignees(public.approval_doc_type, uuid) from public, anon, authenticated;
grant execute on function public.open_approval_assignees(public.approval_doc_type, uuid) to service_role;

insert into public.approval_settings (doc_type) values ('absen_luar_lokasi');
insert into public.approval_flow_steps (doc_type, step_order, kind, label)
values ('absen_luar_lokasi', 1, 'atasan', 'Atasan langsung');

create or replace function private.start_exception_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'menunggu' then
    perform private.approval_advance('absen_luar_lokasi', new.id, new.user_id, null);
  end if;
  return null;
end;
$$;

create trigger start_approval after insert on public.attendance_exceptions
  for each row execute function private.start_exception_approval();

create or replace function public.decide_attendance_exception(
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
  v_exception public.attendance_exceptions;
  v_record public.attendance_records;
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
  v_schedule public.work_schedules;
  v_minutes integer;
begin
  perform set_config('request.jwt.claim.sub', p_actor::text, true);

  if p_method = 'biometrik' and not exists (
    select 1 from public.webauthn_credentials
    where user_id = p_actor and credential_id = p_credential_id and revoked_at is null
  ) then
    raise exception 'Sidik jari tidak terdaftar untuk akun ini.' using errcode = '42501';
  end if;

  select * into v_exception from public.attendance_exceptions where id = p_id for update;
  if v_exception.id is null then
    raise exception 'Pengajuan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_exception.status <> 'menunggu' then
    raise exception 'Pengajuan ini sudah diputuskan.' using errcode = '22023';
  end if;
  if v_exception.user_id = p_actor then
    raise exception 'Pengajuan sendiri tidak bisa diputuskan sendiri.' using errcode = '42501';
  end if;

  select exists (
    select 1 from public.user_roles r
    where r.user_id = p_actor and r.role = 'owner'
  ) and private.person_active(p_actor) into v_is_owner;

  v_task := private.approval_current_task('absen_luar_lokasi', p_id);
  if v_task.id is null then
    perform private.approval_advance('absen_luar_lokasi', p_id, v_exception.user_id, null);
    v_task := private.approval_current_task('absen_luar_lokasi', p_id);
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

  v_hash := private.sha256_hex(private.document_content('absen_luar_lokasi', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'absen_luar_lokasi', p_id, v_exception.user_id, p_decision, p_actor,
    coalesce(nullif(btrim(v_name), ''), 'Tanpa nama'), v_role, v_now, left(p_user_agent, 500),
    round(p_lat, 6), round(p_lng, 6), v_note, v_hash, v_code, p_method,
    case when p_method = 'biometrik' then p_credential_id end
  ) returning id into v_stamp;
  if p_method = 'biometrik' then
    update public.webauthn_credentials set last_used_at = v_now
    where credential_id = p_credential_id;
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
    v_next := private.approval_advance('absen_luar_lokasi', p_id, v_exception.user_id, null);
    if v_next is not null then
      return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', false);
    end if;
  end if;

  if p_decision = 'disetujui' then
    select * into v_record from public.attendance_records
    where user_id = v_exception.user_id and work_date = v_exception.work_date for update;
    v_schedule := private.effective_schedule(v_exception.user_id, v_exception.nearest_location_id);
    if v_exception.kind = 'masuk' then
      if v_record.id is not null then
        raise exception 'Karyawan sudah clock in di tanggal itu. Tolak pengajuan ini.' using errcode = '22023';
      end if;
      v_minutes := greatest(0, floor(extract(epoch from (
        (v_exception.requested_at at time zone 'Asia/Jakarta')::time - v_schedule.start_time
      )) / 60)::integer - v_schedule.late_tolerance_min);
      insert into public.attendance_records (
        user_id, work_date, clock_in_at, clock_in_lat, clock_in_lng, clock_in_accuracy_m,
        clock_in_distance_m, clock_in_photo_path, late_minutes, clock_in_exception_id
      ) values (
        v_exception.user_id, v_exception.work_date, v_exception.requested_at, v_exception.lat,
        v_exception.lng, v_exception.accuracy_m, v_exception.nearest_distance_m,
        v_exception.photo_path, v_minutes, v_exception.id
      );
    else
      if v_record.id is null then
        raise exception 'Karyawan belum clock in di tanggal itu.' using errcode = '22023';
      end if;
      if v_record.clock_out_at is not null then
        raise exception 'Karyawan sudah clock out di tanggal itu. Tolak pengajuan ini.' using errcode = '22023';
      end if;
      v_minutes := greatest(0, floor(extract(epoch from (
        v_schedule.end_time - (v_exception.requested_at at time zone 'Asia/Jakarta')::time
      )) / 60)::integer);
      update public.attendance_records
      set clock_out_at = greatest(v_exception.requested_at, v_record.clock_in_at),
          clock_out_lat = v_exception.lat, clock_out_lng = v_exception.lng,
          clock_out_accuracy_m = v_exception.accuracy_m,
          clock_out_distance_m = v_exception.nearest_distance_m,
          clock_out_photo_path = v_exception.photo_path, early_minutes = v_minutes,
          clock_out_exception_id = v_exception.id
      where id = v_record.id;
    end if;
  end if;

  update public.attendance_exceptions
  set status = p_decision::text::public.request_status, decided_by = p_actor, decided_at = v_now,
      decision_note = v_note
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'absen_luar_lokasi' and doc_id = p_id and status = 'menunggu';

  return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', true);
end;
$$;

select private.approval_advance('absen_luar_lokasi', e.id, e.user_id, null)
from public.attendance_exceptions e
where e.status = 'menunggu';

create trigger audit after insert or update or delete on public.approval_flow_steps
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.approval_settings
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.approval_delegations
  for each row execute function private.audit_row();

do $$
declare
  target text;
begin
  foreach target in array array['approval_tasks', 'approval_delegations', 'approval_flow_steps']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = target
    ) then
      execute format('alter publication supabase_realtime add table public.%I', target);
    end if;
  end loop;
end
$$;

create or replace function public.save_approval_flow(
  p_doc_type public.approval_doc_type,
  p_escalate_hours integer,
  p_reminder_hours integer,
  p_steps jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_step jsonb;
  v_order smallint := 0;
  v_kind public.approval_step_kind;
  v_position uuid;
  v_label text;
begin
  if not private.has_role('owner') then
    raise exception 'Hanya Direktur Utama yang bisa mengatur alur persetujuan.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_steps) is distinct from 'array' or jsonb_array_length(p_steps) not between 1 and 8 then
    raise exception 'Alur persetujuan berisi 1 sampai 8 langkah.' using errcode = '22023';
  end if;
  if p_escalate_hours not between 1 and 168 or p_reminder_hours not between 1 and p_escalate_hours then
    raise exception 'Pengingat harus sebelum batas waktu, batas waktu 1 sampai 168 jam.' using errcode = '22023';
  end if;

  insert into public.approval_settings (doc_type, escalate_hours, reminder_hours, updated_at, updated_by)
  values (p_doc_type, p_escalate_hours, p_reminder_hours, now(), auth.uid())
  on conflict (doc_type) do update
  set escalate_hours = excluded.escalate_hours,
      reminder_hours = excluded.reminder_hours,
      updated_at = excluded.updated_at,
      updated_by = excluded.updated_by;

  delete from public.approval_flow_steps where doc_type = p_doc_type;
  for v_step in select value from jsonb_array_elements(p_steps)
  loop
    v_order := v_order + 1;
    v_kind := (v_step ->> 'kind')::public.approval_step_kind;
    v_position := case when v_kind = 'jabatan' then nullif(v_step ->> 'position_id', '')::uuid end;
    if v_kind = 'jabatan' and not exists (
      select 1 from public.positions where id = v_position and deleted_at is null
    ) then
      raise exception 'Pilih jabatan untuk langkah %.', v_order using errcode = '22023';
    end if;
    v_label := coalesce(
      nullif(btrim(v_step ->> 'label'), ''),
      case when v_kind = 'atasan' then 'Atasan langsung'
        else (select title from public.positions where id = v_position) end
    );
    insert into public.approval_flow_steps (
      doc_type, step_order, kind, position_id, label, min_amount, created_by
    ) values (
      p_doc_type, v_order, v_kind, v_position, left(v_label, 80),
      nullif(v_step ->> 'min_amount', '')::bigint, auth.uid()
    );
  end loop;
end;
$$;

revoke all on function public.save_approval_flow(public.approval_doc_type, integer, integer, jsonb) from public, anon;
grant execute on function public.save_approval_flow(public.approval_doc_type, integer, integer, jsonb) to authenticated, service_role;

select cron.schedule('approval-escalate', '*/15 * * * *', 'select public.approval_escalate()');
