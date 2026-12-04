alter table public.attendance_records
  add column forgot_clock_out boolean not null default false,
  add column clock_out_reminded_at timestamptz,
  add column clock_out_correction_id uuid;

update public.attendance_records
set forgot_clock_out = true
where clock_out_at is null and work_date < private.today_wib();

create table public.attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  record_id uuid not null references public.attendance_records (id) on delete cascade,
  work_date date not null,
  clock_out_at timestamptz not null,
  reason text not null,
  status public.request_status not null default 'menunggu',
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attendance_corrections_reason check (char_length(reason) between 10 and 500),
  constraint attendance_corrections_note check (decision_note is null or char_length(decision_note) <= 500)
);
create unique index attendance_corrections_one_open on public.attendance_corrections (record_id)
  where status = 'menunggu';
create index attendance_corrections_user_idx on public.attendance_corrections (user_id, created_at desc);
create index attendance_corrections_record_idx on public.attendance_corrections (record_id);
create index attendance_records_open_idx on public.attendance_records (work_date)
  where clock_out_at is null;

alter table public.attendance_records
  add constraint attendance_records_correction_fk
  foreign key (clock_out_correction_id) references public.attendance_corrections (id);

create trigger set_updated_at before update on public.attendance_corrections
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.attendance_corrections
  for each row execute function private.audit_row();

alter table public.attendance_corrections enable row level security;
revoke all on public.attendance_corrections from anon, authenticated;
grant select on public.attendance_corrections to authenticated;
grant all on public.attendance_corrections to service_role;

create policy "koreksi absen: dibaca pemilik, penyetuju, owner, manajer tim"
  on public.attendance_corrections for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_role('owner', 'admin')
    or (private.has_role('marketing_manager', 'site_manager') and private.in_same_team(user_id))
    or exists (
      select 1 from public.approval_tasks t
      where t.doc_type = 'koreksi_absen'
        and t.doc_id = attendance_corrections.id
        and (select auth.uid()) = any (t.assignee_ids)
    )
  );

insert into public.approval_settings (doc_type) values ('koreksi_absen') on conflict do nothing;
insert into public.approval_flow_steps (doc_type, step_order, kind, label)
values ('koreksi_absen', 1, 'atasan', 'Atasan langsung')
on conflict do nothing;

create or replace function private.start_correction_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'menunggu' then
    perform private.approval_advance('koreksi_absen', new.id, new.user_id, null);
  end if;
  return null;
end;
$$;

create trigger start_approval after insert on public.attendance_corrections
  for each row execute function private.start_correction_approval();

create or replace function public.request_clock_out_correction(
  p_record uuid,
  p_clock_out_at timestamptz,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_record public.attendance_records;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Masuk dulu untuk mengajukan koreksi.' using errcode = '42501';
  end if;
  select * into v_record from public.attendance_records
  where id = p_record and user_id = v_user
  for update;
  if v_record.id is null then
    raise exception 'Catatan absensi tidak ditemukan.' using errcode = '22023';
  end if;
  if v_record.clock_out_at is not null then
    raise exception 'Hari itu sudah ada jam pulang.' using errcode = '22023';
  end if;
  if v_record.work_date >= private.today_wib() then
    raise exception 'Hari ini masih bisa clock out seperti biasa.' using errcode = '22023';
  end if;
  if v_record.work_date < private.today_wib() - 30 then
    raise exception 'Koreksi hanya bisa untuk 30 hari terakhir.' using errcode = '22023';
  end if;
  if p_clock_out_at is null or p_clock_out_at <= v_record.clock_in_at then
    raise exception 'Jam pulang harus setelah jam masuk.' using errcode = '22023';
  end if;
  if (p_clock_out_at at time zone 'Asia/Jakarta')::date <> v_record.work_date then
    raise exception 'Jam pulang harus di tanggal yang sama dengan jam masuk.' using errcode = '22023';
  end if;
  if char_length(v_reason) < 10 then
    raise exception 'Tulis alasan minimal 10 karakter.' using errcode = '22023';
  end if;
  if char_length(v_reason) > 500 then
    raise exception 'Alasan maksimal 500 karakter.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.attendance_corrections
    where record_id = p_record and status = 'menunggu'
  ) then
    raise exception 'Koreksi untuk hari itu masih menunggu persetujuan.' using errcode = '22023';
  end if;

  insert into public.attendance_corrections (user_id, record_id, work_date, clock_out_at, reason)
  values (v_user, v_record.id, v_record.work_date, p_clock_out_at, v_reason)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.request_clock_out_correction(uuid, timestamptz, text) from public, anon;
grant execute on function public.request_clock_out_correction(uuid, timestamptz, text) to authenticated, service_role;

create or replace function private.document_content(p_doc_type public.approval_doc_type, p_doc_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case p_doc_type
    when 'absen_luar_lokasi' then (
      select jsonb_build_object(
        'id', e.id, 'user_id', e.user_id, 'work_date', e.work_date, 'kind', e.kind,
        'requested_at', to_char(e.requested_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'lat', e.lat, 'lng', e.lng, 'nearest_location_id', e.nearest_location_id,
        'nearest_distance_m', e.nearest_distance_m, 'reason', e.reason, 'photo_path', e.photo_path
      )::text
      from public.attendance_exceptions e where e.id = p_doc_id
    )
    when 'koreksi_absen' then (
      select jsonb_build_object(
        'id', c.id, 'user_id', c.user_id, 'record_id', c.record_id, 'work_date', c.work_date,
        'clock_out_at', to_char(c.clock_out_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'reason', c.reason
      )::text
      from public.attendance_corrections c where c.id = p_doc_id
    )
  end
$$;

create or replace function public.verify_approval(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_stamp public.approval_stamps;
  v_subject text;
  v_label text;
begin
  if p_code is null or p_code !~ '^[0-9a-f]{64}$' then
    return null;
  end if;
  select * into v_stamp from public.approval_stamps where verify_code = p_code;
  if v_stamp.id is null then
    return null;
  end if;
  select full_name into v_subject from public.profiles where id = v_stamp.subject_user_id;
  if v_stamp.doc_type = 'absen_luar_lokasi' then
    select case e.kind when 'masuk' then 'Clock in' else 'Clock out' end
      || ' di luar lokasi, ' || to_char(e.work_date, 'DD-MM-YYYY')
    into v_label
    from public.attendance_exceptions e where e.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'koreksi_absen' then
    select 'Koreksi jam pulang, ' || to_char(c.work_date, 'DD-MM-YYYY')
    into v_label
    from public.attendance_corrections c where c.id = v_stamp.doc_id;
  end if;
  return jsonb_build_object(
    'doc_type', v_stamp.doc_type,
    'document', coalesce(v_label, 'Dokumen tidak ditemukan'),
    'subject', v_subject,
    'decision', v_stamp.decision,
    'signer_name', v_stamp.signer_name,
    'signer_role', v_stamp.signer_role,
    'signed_at', v_stamp.signed_at,
    'method', v_stamp.method,
    'matches', coalesce(
      private.sha256_hex(private.document_content(v_stamp.doc_type, v_stamp.doc_id)) = v_stamp.content_hash,
      false
    )
  );
end;
$$;

create or replace function public.decide_attendance_correction(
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
  v_correction public.attendance_corrections;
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
begin
  perform set_config('request.jwt.claim.sub', p_actor::text, true);

  if p_method = 'biometrik' and not exists (
    select 1 from public.webauthn_credentials
    where user_id = p_actor and credential_id = p_credential_id and revoked_at is null
  ) then
    raise exception 'Sidik jari tidak terdaftar untuk akun ini.' using errcode = '42501';
  end if;

  select * into v_correction from public.attendance_corrections where id = p_id for update;
  if v_correction.id is null then
    raise exception 'Pengajuan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_correction.status <> 'menunggu' then
    raise exception 'Pengajuan ini sudah diputuskan.' using errcode = '22023';
  end if;
  if v_correction.user_id = p_actor then
    raise exception 'Pengajuan sendiri tidak bisa diputuskan sendiri.' using errcode = '42501';
  end if;

  select exists (
    select 1 from public.user_roles r
    where r.user_id = p_actor and r.role = 'owner'
  ) and private.person_active(p_actor) into v_is_owner;

  v_task := private.approval_current_task('koreksi_absen', p_id);
  if v_task.id is null then
    perform private.approval_advance('koreksi_absen', p_id, v_correction.user_id, null);
    v_task := private.approval_current_task('koreksi_absen', p_id);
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

  v_hash := private.sha256_hex(private.document_content('koreksi_absen', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'koreksi_absen', p_id, v_correction.user_id, p_decision, p_actor,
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
    v_next := private.approval_advance('koreksi_absen', p_id, v_correction.user_id, null);
    if v_next is not null then
      return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', false);
    end if;
  end if;

  if p_decision = 'disetujui' then
    select * into v_record from public.attendance_records
    where id = v_correction.record_id for update;
    if v_record.id is null then
      raise exception 'Catatan absensi sudah tidak ada. Tolak koreksi ini.' using errcode = '22023';
    end if;
    if v_record.clock_out_at is not null then
      raise exception 'Karyawan sudah punya jam pulang di tanggal itu. Tolak koreksi ini.' using errcode = '22023';
    end if;
    v_schedule := private.effective_schedule(v_correction.user_id, v_record.clock_in_location_id);
    update public.attendance_records
    set clock_out_at = v_correction.clock_out_at,
        early_minutes = greatest(0, floor(extract(epoch from (
          v_schedule.end_time - (v_correction.clock_out_at at time zone 'Asia/Jakarta')::time
        )) / 60)::integer),
        clock_out_correction_id = v_correction.id
    where id = v_record.id;
  end if;

  update public.attendance_corrections
  set status = p_decision::text::public.request_status, decided_by = p_actor, decided_at = v_now,
      decision_note = v_note
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'koreksi_absen' and doc_id = p_id and status = 'menunggu';

  return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', true);
end;
$$;

revoke all on function public.decide_attendance_correction(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) from public, anon, authenticated;
grant execute on function public.decide_attendance_correction(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) to service_role;

create or replace function public.attendance_clock_out_sweep()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_record public.attendance_records;
  v_schedule public.work_schedules;
  v_count integer := 0;
begin
  for v_record in
    select * from public.attendance_records
    where work_date = private.today_wib()
      and clock_out_at is null
      and clock_out_reminded_at is null
    for update skip locked
  loop
    v_schedule := private.effective_schedule(v_record.user_id, v_record.clock_in_location_id);
    if v_schedule.id is null
      or now() < ((v_record.work_date + v_schedule.end_time) at time zone 'Asia/Jakarta') + interval '30 minutes'
    then
      continue;
    end if;
    update public.attendance_records set clock_out_reminded_at = now() where id = v_record.id;
    insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
    values (
      v_record.user_id, 'absen_belum_pulang', 'Belum clock out',
      'Jam pulang sudah lewat. Clock out sebelum meninggalkan lokasi.',
      '/portal/absensi/pulang', 'belum-pulang:' || v_record.id::text
    )
    on conflict (user_id, dedupe_key) do nothing;
    v_count := v_count + 1;
  end loop;

  for v_record in
    select * from public.attendance_records
    where work_date < private.today_wib()
      and clock_out_at is null
      and not forgot_clock_out
    for update skip locked
  loop
    update public.attendance_records set forgot_clock_out = true where id = v_record.id;
    v_count := v_count + 1;
    continue when v_record.work_date < private.today_wib() - 1;
    insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
    values (
      v_record.user_id, 'absen_belum_pulang',
      'Lupa clock out ' || to_char(v_record.work_date, 'DD-MM-YYYY'),
      'Ajukan koreksi jam pulang di Absensi.',
      '/portal/absensi', 'lupa-pulang:' || v_record.id::text
    )
    on conflict (user_id, dedupe_key) do nothing;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.attendance_clock_out_sweep() from public, anon, authenticated;
grant execute on function public.attendance_clock_out_sweep() to service_role;

select cron.schedule('attendance-clock-out-sweep', '*/15 * * * *', 'select public.attendance_clock_out_sweep()');

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'attendance_corrections'
  ) then
    alter publication supabase_realtime add table public.attendance_corrections;
  end if;
end
$$;
