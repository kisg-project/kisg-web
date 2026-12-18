alter table public.hr_settings
  add column warning_valid_months smallint not null default 6 check (warning_valid_months between 1 and 12);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('warning-evidence', 'warning-evidence', false, 5242880, array['application/pdf', 'image/webp', 'image/jpeg'])
on conflict (id) do nothing;

create table public.warning_letters (
  id uuid primary key default gen_random_uuid(),
  number text not null unique check (number ~ '^SP-[0-9]{4}-[0-9]{4,}$'),
  user_id uuid not null references public.profiles (id),
  level public.warning_level not null,
  suggested_level public.warning_level not null,
  violation text not null check (char_length(violation) between 5 and 300),
  chronology text not null check (char_length(chronology) between 10 and 3000),
  incident_on date not null,
  valid_months smallint not null check (valid_months between 1 and 12),
  issued_on date,
  valid_until date,
  status public.warning_letter_status not null default 'draf',
  submitted_by uuid references public.profiles (id),
  submitted_at timestamptz,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  cancel_note text,
  revoked_by uuid references public.profiles (id),
  revoked_at timestamptz,
  revoke_note text,
  employee_stamp_id uuid references public.approval_stamps (id),
  acknowledged_at timestamptz,
  employee_response text check (employee_response is null or char_length(employee_response) between 1 and 1000),
  refused_by uuid references public.profiles (id),
  refused_at timestamptz,
  refused_note text check (refused_note is null or char_length(refused_note) between 5 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint warning_letters_level check (level >= suggested_level),
  constraint warning_letters_issued check (
    (status in ('terbit', 'dicabut')) = (issued_on is not null and valid_until is not null)
  ),
  constraint warning_letters_until check (valid_until is null or valid_until >= issued_on),
  constraint warning_letters_ack check ((acknowledged_at is null) = (employee_stamp_id is null)),
  constraint warning_letters_revoked check ((status = 'dicabut') = (revoked_at is not null))
);
create index warning_letters_user_idx on public.warning_letters (user_id, issued_on desc);
create unique index warning_letters_one_open on public.warning_letters (user_id)
  where status in ('draf', 'menunggu', 'ditolak');
create index warning_letters_expiry_idx on public.warning_letters (valid_until) where status = 'terbit';

create table public.warning_letter_evidence (
  id uuid primary key default gen_random_uuid(),
  letter_id uuid not null references public.warning_letters (id) on delete cascade,
  path text not null unique,
  mime_type text not null check (mime_type in ('application/pdf', 'image/webp', 'image/jpeg')),
  size_bytes integer not null check (size_bytes between 1 and 5242880),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create index warning_letter_evidence_letter_idx on public.warning_letter_evidence (letter_id, created_at);

create trigger set_updated_at before update on public.warning_letters
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.warning_letters
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.warning_letter_evidence
  for each row execute function private.audit_row();

alter table public.warning_letters enable row level security;
alter table public.warning_letter_evidence enable row level security;
revoke all on public.warning_letters, public.warning_letter_evidence from anon, authenticated;
grant select on public.warning_letters, public.warning_letter_evidence to authenticated;
grant all on public.warning_letters, public.warning_letter_evidence to service_role;

create or replace function private.manages_employee(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.employee_profiles e
    where e.user_id = p_user and e.manager_id = (select auth.uid())
  )
$$;

create or replace function private.reads_warning(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.warning_letters w
    where w.id = p_id
      and (
        private.is_hr()
        or w.created_by = (select auth.uid())
        or (w.status in ('terbit', 'dicabut') and (
          w.user_id = (select auth.uid()) or private.manages_employee(w.user_id)
        ))
        or exists (
          select 1 from public.approval_tasks t
          where t.doc_type = 'surat_peringatan' and t.doc_id = w.id
            and (select auth.uid()) = any (t.assignee_ids)
        )
      )
  )
$$;

create policy "surat peringatan: hr, pembuat, karyawan, atasan, dan penyetuju" on public.warning_letters
  for select to authenticated
  using (private.reads_warning(id));
create policy "bukti surat peringatan: yang boleh membaca suratnya" on public.warning_letter_evidence
  for select to authenticated
  using (private.reads_warning(letter_id));

insert into public.approval_settings (doc_type) values ('surat_peringatan') on conflict do nothing;

create or replace function private.warning_number()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year text := to_char(now() at time zone 'Asia/Jakarta', 'YYYY');
  v_next integer;
begin
  perform pg_advisory_xact_lock(hashtext('SP:' || v_year));
  select coalesce(max(split_part(number, '-', 3)::integer), 0) + 1 into v_next
  from public.warning_letters where number like 'SP-' || v_year || '-%';
  return 'SP-' || v_year || '-' || lpad(v_next::text, 4, '0');
end;
$$;

create or replace function private.active_warning_level(p_user uuid, p_exclude uuid default null)
returns public.warning_level
language sql
stable
security definer
set search_path = ''
as $$
  select max(w.level)
  from public.warning_letters w
  where w.user_id = p_user and w.status = 'terbit' and w.valid_until >= private.today_wib()
    and w.id is distinct from p_exclude
$$;

create or replace function private.next_warning_level(p_user uuid, p_exclude uuid default null)
returns public.warning_level
language sql
stable
security definer
set search_path = ''
as $$
  select case private.active_warning_level(p_user, p_exclude)
    when 'sp1' then 'sp2'::public.warning_level
    when 'sp2' then 'sp3'::public.warning_level
    when 'sp3' then 'sp3'::public.warning_level
    else 'sp1'::public.warning_level
  end
$$;

create or replace function private.warning_letter_content(p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', w.id, 'number', w.number, 'user_id', w.user_id, 'level', w.level,
    'violation', w.violation, 'chronology', w.chronology, 'incident_on', w.incident_on,
    'valid_months', w.valid_months,
    'evidence', coalesce(
      (select jsonb_agg(e.path order by e.path) from public.warning_letter_evidence e where e.letter_id = w.id),
      '[]'::jsonb
    )
  )::text
  from public.warning_letters w
  where w.id = p_id
$$;

create or replace function public.save_warning_letter(
  p_user uuid,
  p_level public.warning_level,
  p_violation text,
  p_chronology text,
  p_incident_on date,
  p_evidence jsonb default '[]'::jsonb,
  p_keep uuid[] default '{}'::uuid[],
  p_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid := p_id;
  v_row public.warning_letters;
  v_violation text := btrim(coalesce(p_violation, ''));
  v_chronology text := btrim(coalesce(p_chronology, ''));
  v_suggested public.warning_level;
  v_months smallint;
  v_item jsonb;
  v_paths text[] := array[]::text[];
begin
  if v_user is null or not (private.is_hr() or private.manages_employee(p_user)) then
    raise exception 'Akun ini tidak bisa membuat surat peringatan untuk karyawan ini.' using errcode = '42501';
  end if;
  if p_user = v_user then
    raise exception 'Surat peringatan untuk Anda sendiri dibuat oleh HR atau atasan Anda.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.employee_profiles e
    join public.profiles p on p.id = e.user_id and p.is_active and p.deleted_at is null
    where e.user_id = p_user
  ) or exists (
    select 1 from public.user_roles r where r.user_id = p_user and r.role in ('owner', 'cms', 'agen')
  ) then
    raise exception 'Karyawan tidak ditemukan.' using errcode = '22023';
  end if;
  if char_length(v_violation) not between 5 and 300 then
    raise exception 'Tulis pelanggaran minimal 5 karakter.' using errcode = '22023';
  end if;
  if char_length(v_chronology) not between 10 and 3000 then
    raise exception 'Tulis kronologi minimal 10 karakter.' using errcode = '22023';
  end if;
  if p_incident_on is null or p_incident_on > private.today_wib() or p_incident_on < private.today_wib() - 365 then
    raise exception 'Tanggal kejadian paling lama setahun lalu dan tidak boleh di masa depan.' using errcode = '22023';
  end if;
  if p_level is null then
    raise exception 'Pilih tingkat surat peringatan.' using errcode = '22023';
  end if;
  v_suggested := private.next_warning_level(p_user);
  if p_level < v_suggested then
    raise exception 'Karyawan masih punya surat peringatan aktif. Tingkat paling rendah sekarang %.',
      upper(v_suggested::text) using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_evidence, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_evidence, '[]'::jsonb)) > 5 then
    raise exception 'Bukti paling banyak 5 berkas.' using errcode = '22023';
  end if;
  for v_item in select * from jsonb_array_elements(coalesce(p_evidence, '[]'::jsonb)) loop
    if coalesce(v_item ->> 'path', '') not like p_user::text || '/%'
       or not exists (
         select 1 from storage.objects o where o.bucket_id = 'warning-evidence' and o.name = v_item ->> 'path'
       )
       or coalesce(v_item ->> 'mime', '') not in ('application/pdf', 'image/webp', 'image/jpeg')
       or coalesce((v_item ->> 'size')::integer, 0) not between 1 and 5242880
       or exists (
         select 1 from public.warning_letter_evidence e
         where e.path = v_item ->> 'path' and e.letter_id is distinct from v_id
       ) then
      raise exception 'Unggah bukti lagi, lalu simpan.' using errcode = '22023';
    end if;
    v_paths := v_paths || (v_item ->> 'path');
  end loop;
  if cardinality(v_paths) <> cardinality(array(select distinct unnest(v_paths))) then
    raise exception 'Bukti yang sama terunggah dua kali.' using errcode = '22023';
  end if;
  select coalesce(warning_valid_months, 6) into v_months from public.hr_settings where id;

  if v_id is null then
    if exists (
      select 1 from public.warning_letters
      where user_id = p_user and status in ('draf', 'menunggu', 'ditolak')
    ) then
      raise exception 'Karyawan ini masih punya surat peringatan yang sedang diproses.' using errcode = '22023';
    end if;
    insert into public.warning_letters (
      number, user_id, level, suggested_level, violation, chronology, incident_on, valid_months, created_by
    ) values (
      private.warning_number(), p_user, p_level, v_suggested, v_violation, v_chronology, p_incident_on,
      coalesce(v_months, 6), v_user
    ) returning id into v_id;
  else
    select * into v_row from public.warning_letters where id = v_id for update;
    if v_row.id is null or v_row.user_id <> p_user then
      raise exception 'Surat peringatan tidak ditemukan.' using errcode = '22023';
    end if;
    if not (private.is_hr() or v_row.created_by = v_user) then
      raise exception 'Hanya HR atau pembuatnya yang bisa mengubah surat ini.' using errcode = '42501';
    end if;
    if v_row.status not in ('draf', 'ditolak') then
      raise exception 'Surat peringatan yang sudah diajukan tidak bisa diubah.' using errcode = '22023';
    end if;
    update public.warning_letters
    set level = p_level, suggested_level = v_suggested, violation = v_violation, chronology = v_chronology,
        incident_on = p_incident_on, valid_months = coalesce(v_months, 6), status = 'draf',
        decided_by = null, decided_at = null, decision_note = null
    where id = v_id;
  end if;

  delete from public.warning_letter_evidence
  where letter_id = v_id and not (id = any (coalesce(p_keep, '{}'::uuid[])) or path = any (v_paths));
  insert into public.warning_letter_evidence (letter_id, path, mime_type, size_bytes, created_by)
  select v_id, x.item ->> 'path', x.item ->> 'mime', (x.item ->> 'size')::integer, v_user
  from jsonb_array_elements(coalesce(p_evidence, '[]'::jsonb)) as x(item)
  where not exists (select 1 from public.warning_letter_evidence e where e.path = x.item ->> 'path');
  if (select count(*) from public.warning_letter_evidence e where e.letter_id = v_id) > 5 then
    raise exception 'Bukti paling banyak 5 berkas.' using errcode = '22023';
  end if;
  return v_id;
end;
$$;

create or replace function public.submit_warning_letter(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_row public.warning_letters;
  v_suggested public.warning_level;
  v_hours integer;
begin
  select * into v_row from public.warning_letters where id = p_id for update;
  if v_row.id is null or v_user is null or not (private.is_hr() or v_row.created_by = v_user) then
    raise exception 'Surat peringatan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status not in ('draf', 'ditolak') then
    raise exception 'Surat peringatan ini sudah diajukan.' using errcode = '22023';
  end if;
  v_suggested := private.next_warning_level(v_row.user_id, p_id);
  if v_row.level < v_suggested then
    raise exception 'Karyawan baru mendapat surat peringatan lain. Ubah tingkatnya menjadi paling rendah %.',
      upper(v_suggested::text) using errcode = '22023';
  end if;
  update public.warning_letters
  set status = 'menunggu', suggested_level = v_suggested, submitted_by = v_user, submitted_at = now(),
      decided_by = null, decided_at = null, decision_note = null
  where id = p_id;
  if private.has_role('owner') then
    select coalesce(escalate_hours, 24) into v_hours from public.approval_settings where doc_type = 'surat_peringatan';
    insert into public.approval_tasks (doc_type, doc_id, requester_id, label, assignee_ids, due_at)
    values ('surat_peringatan', p_id, v_user, 'Direktur Utama', array[v_user],
            now() + make_interval(hours => coalesce(v_hours, 24)));
  else
    perform private.approval_advance('surat_peringatan', p_id, v_user, null);
  end if;
  return 'menunggu';
end;
$$;

create or replace function public.cancel_warning_letter(p_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_row public.warning_letters;
  v_note text := btrim(coalesce(p_note, ''));
begin
  select * into v_row from public.warning_letters where id = p_id for update;
  if v_row.id is null or v_user is null or not (private.is_hr() or v_row.created_by = v_user) then
    raise exception 'Surat peringatan tidak ditemukan.' using errcode = '22023';
  end if;
  if char_length(v_note) not between 5 and 500 then
    raise exception 'Tulis alasan pembatalan minimal 5 karakter.' using errcode = '22023';
  end if;
  if v_row.status not in ('draf', 'menunggu', 'ditolak') then
    raise exception 'Surat peringatan yang sudah terbit dicabut, bukan dibatalkan.' using errcode = '22023';
  end if;
  update public.warning_letters set status = 'dibatalkan', cancel_note = v_note where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Pengajuan dibatalkan'
  where doc_type = 'surat_peringatan' and doc_id = p_id and status = 'menunggu';
end;
$$;

create or replace function public.revoke_warning_letter(p_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_row public.warning_letters;
  v_note text := btrim(coalesce(p_note, ''));
begin
  if v_user is null or not private.is_hr() then
    raise exception 'Akun ini tidak bisa mencabut surat peringatan.' using errcode = '42501';
  end if;
  if char_length(v_note) not between 5 and 500 then
    raise exception 'Tulis alasan pencabutan minimal 5 karakter.' using errcode = '22023';
  end if;
  select * into v_row from public.warning_letters where id = p_id for update;
  if v_row.id is null then
    raise exception 'Surat peringatan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.user_id = v_user then
    raise exception 'Surat peringatan Anda sendiri dicabut oleh HR lain.' using errcode = '42501';
  end if;
  if v_row.status <> 'terbit' then
    raise exception 'Hanya surat peringatan yang terbit yang bisa dicabut.' using errcode = '22023';
  end if;
  update public.warning_letters
  set status = 'dicabut', revoked_by = v_user, revoked_at = now(), revoke_note = v_note
  where id = p_id;
end;
$$;

create or replace function public.refuse_warning_letter(p_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_row public.warning_letters;
  v_note text := btrim(coalesce(p_note, ''));
begin
  if v_user is null or not private.is_hr() then
    raise exception 'Akun ini tidak bisa mencatat penolakan tanda tangan.' using errcode = '42501';
  end if;
  if char_length(v_note) not between 5 and 500 then
    raise exception 'Tulis kejadian dan saksinya minimal 5 karakter.' using errcode = '22023';
  end if;
  select * into v_row from public.warning_letters where id = p_id for update;
  if v_row.id is null then
    raise exception 'Surat peringatan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status <> 'terbit' or v_row.acknowledged_at is not null or v_row.refused_at is not null then
    raise exception 'Surat ini tidak sedang menunggu tanda tangan karyawan.' using errcode = '22023';
  end if;
  update public.warning_letters
  set refused_by = v_user, refused_at = now(), refused_note = v_note
  where id = p_id;
end;
$$;

create or replace function public.decide_warning_letter(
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
  v_row public.warning_letters;
  v_task public.approval_tasks;
  v_is_owner boolean;
  v_role public.app_role;
  v_name text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_now timestamptz := now();
  v_today date := private.today_wib();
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

  select * into v_row from public.warning_letters where id = p_id for update;
  if v_row.id is null then
    raise exception 'Pengajuan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status <> 'menunggu' then
    raise exception 'Pengajuan ini sudah diputuskan.' using errcode = '22023';
  end if;
  if v_row.user_id = p_actor then
    raise exception 'Surat peringatan untuk Anda sendiri tidak bisa Anda putuskan.' using errcode = '42501';
  end if;

  select exists (
    select 1 from public.user_roles r where r.user_id = p_actor and r.role = 'owner'
  ) and private.person_active(p_actor) into v_is_owner;
  if v_row.submitted_by = p_actor and not v_is_owner then
    raise exception 'Pengajuan sendiri tidak bisa diputuskan sendiri.' using errcode = '42501';
  end if;

  v_task := private.approval_current_task('surat_peringatan', p_id);
  if v_task.id is null then
    perform private.approval_advance('surat_peringatan', p_id, v_row.submitted_by, null);
    v_task := private.approval_current_task('surat_peringatan', p_id);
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
  if p_decision = 'disetujui' and v_row.level < private.next_warning_level(v_row.user_id, p_id) then
    raise exception 'Karyawan baru mendapat surat peringatan lain. Tolak pengajuan ini agar tingkatnya diperbaiki.'
      using errcode = '22023';
  end if;

  select max(p.full_name) into v_name from public.profiles p where p.id = p_actor;
  v_role := case
    when v_is_owner then 'owner'::public.app_role
    else coalesce(
      (select pos.default_role from public.positions pos where pos.id = v_task.position_id),
      (select r.role from public.user_roles r where r.user_id = p_actor order by r.is_primary desc limit 1)
    )
  end;

  v_hash := private.sha256_hex(private.document_content('surat_peringatan', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'surat_peringatan', p_id, v_row.user_id, p_decision, p_actor,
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
    v_next := private.approval_advance('surat_peringatan', p_id, v_row.submitted_by, null);
    if v_next is not null then
      return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', false, 'status', 'menunggu');
    end if;
  end if;

  if p_decision = 'disetujui' then
    update public.warning_letters
    set status = 'terbit', issued_on = v_today,
        valid_until = (v_today + make_interval(months => v_row.valid_months))::date - 1,
        decided_by = p_actor, decided_at = v_now, decision_note = v_note
    where id = p_id;
  else
    update public.warning_letters
    set status = 'ditolak', decided_by = p_actor, decided_at = v_now, decision_note = v_note
    where id = p_id;
  end if;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'surat_peringatan' and doc_id = p_id and status = 'menunggu';

  return jsonb_build_object(
    'verify_code', v_code, 'signed_at', v_now, 'final', true,
    'status', case when p_decision = 'disetujui' then 'terbit' else 'ditolak' end
  );
end;
$$;

create or replace function public.sign_warning_letter(
  p_actor uuid,
  p_id uuid,
  p_response text default null,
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
  v_row public.warning_letters;
  v_name text;
  v_role public.app_role;
  v_response text := nullif(btrim(coalesce(p_response, '')), '');
  v_now timestamptz := now();
  v_hash text;
  v_code text;
  v_stamp uuid;
begin
  perform set_config('request.jwt.claim.sub', p_actor::text, true);
  if p_method = 'biometrik' and not exists (
    select 1 from public.webauthn_credentials
    where user_id = p_actor and credential_id = p_credential_id and revoked_at is null
  ) then
    raise exception 'Sidik jari tidak terdaftar untuk akun ini.' using errcode = '42501';
  end if;
  select * into v_row from public.warning_letters where id = p_id for update;
  if v_row.id is null or v_row.user_id <> p_actor then
    raise exception 'Surat peringatan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status <> 'terbit' or v_row.acknowledged_at is not null then
    raise exception 'Surat ini tidak sedang menunggu tanda tangan Anda.' using errcode = '22023';
  end if;
  if char_length(coalesce(v_response, '')) > 1000 then
    raise exception 'Tanggapan maksimal 1000 karakter.' using errcode = '22023';
  end if;
  select max(p.full_name) into v_name from public.profiles p where p.id = p_actor;
  select r.role into v_role from public.user_roles r where r.user_id = p_actor order by r.is_primary desc limit 1;
  if v_role is null then
    raise exception 'Akun ini belum punya role.' using errcode = '42501';
  end if;
  v_hash := private.sha256_hex(private.document_content('surat_peringatan', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'surat_peringatan', p_id, v_row.user_id, 'disetujui', p_actor,
    coalesce(nullif(btrim(v_name), ''), 'Tanpa nama'), v_role, v_now, left(p_user_agent, 500),
    round(p_lat, 6), round(p_lng, 6), 'Tanda terima surat peringatan', v_hash, v_code, p_method,
    case when p_method = 'biometrik' then p_credential_id end
  ) returning id into v_stamp;
  if p_method = 'biometrik' then
    update public.webauthn_credentials set last_used_at = v_now where credential_id = p_credential_id;
  end if;
  update public.warning_letters
  set employee_stamp_id = v_stamp, acknowledged_at = v_now, employee_response = v_response
  where id = p_id;
  return jsonb_build_object('verify_code', v_code, 'signed_at', v_now);
end;
$$;

create or replace function public.warning_letter_details(p_ids uuid[])
returns table (
  id uuid,
  number text,
  user_id uuid,
  full_name text,
  nip text,
  position_title text,
  level public.warning_level,
  suggested_level public.warning_level,
  violation text,
  chronology text,
  incident_on date,
  valid_months smallint,
  issued_on date,
  valid_until date,
  status public.warning_letter_status,
  created_by uuid,
  created_by_name text,
  submitted_by_name text,
  decision_note text,
  cancel_note text,
  revoke_note text,
  revoked_at timestamptz,
  acknowledged_at timestamptz,
  employee_response text,
  refused_at timestamptz,
  refused_note text,
  company_stamp jsonb,
  employee_stamp jsonb,
  evidence jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select w.id, w.number, w.user_id, coalesce(nullif(p.full_name, ''), p.email), e.nip, pos.title,
    w.level, w.suggested_level, w.violation, w.chronology, w.incident_on, w.valid_months, w.issued_on,
    w.valid_until, w.status, w.created_by, coalesce(nullif(cp.full_name, ''), cp.email), sp.full_name,
    w.decision_note, w.cancel_note, w.revoke_note, w.revoked_at, w.acknowledged_at, w.employee_response,
    w.refused_at, case when private.is_hr() then w.refused_note end,
    (
      select jsonb_build_object('signer_name', s.signer_name, 'signer_role', s.signer_role,
        'signed_at', s.signed_at, 'verify_code', s.verify_code)
      from public.approval_stamps s
      where s.doc_type = 'surat_peringatan' and s.doc_id = w.id and s.decision = 'disetujui'
        and s.id is distinct from w.employee_stamp_id
      order by s.signed_at desc
      limit 1
    ),
    (
      select jsonb_build_object('signer_name', s.signer_name, 'signer_role', s.signer_role,
        'signed_at', s.signed_at, 'verify_code', s.verify_code)
      from public.approval_stamps s
      where s.id = w.employee_stamp_id
    ),
    coalesce(
      (
        select jsonb_agg(jsonb_build_object('id', ev.id, 'mime', ev.mime_type, 'size', ev.size_bytes)
          order by ev.created_at, ev.id)
        from public.warning_letter_evidence ev
        where ev.letter_id = w.id
      ),
      '[]'::jsonb
    )
  from public.warning_letters w
  join public.profiles p on p.id = w.user_id
  left join public.employee_profiles e on e.user_id = w.user_id
  left join public.positions pos on pos.id = private.primary_position(w.user_id)
  left join public.profiles cp on cp.id = w.created_by
  left join public.profiles sp on sp.id = w.submitted_by
  where w.id = any (p_ids) and private.reads_warning(w.id)
$$;

create or replace function public.warning_evidence_path(p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select ev.path
  from public.warning_letter_evidence ev
  where ev.id = p_id and private.reads_warning(ev.letter_id)
$$;

create or replace function public.warning_candidates()
returns table (
  user_id uuid,
  full_name text,
  nip text,
  position_title text,
  active_level public.warning_level,
  active_until date,
  next_level public.warning_level,
  has_open boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.user_id, coalesce(nullif(p.full_name, ''), p.email), e.nip, pos.title,
    private.active_warning_level(e.user_id),
    (
      select max(w.valid_until) from public.warning_letters w
      where w.user_id = e.user_id and w.status = 'terbit' and w.valid_until >= private.today_wib()
    ),
    private.next_warning_level(e.user_id),
    exists (
      select 1 from public.warning_letters w
      where w.user_id = e.user_id and w.status in ('draf', 'menunggu', 'ditolak')
    )
  from public.employee_profiles e
  join public.profiles p on p.id = e.user_id and p.is_active and p.deleted_at is null
  left join public.positions pos on pos.id = private.primary_position(e.user_id)
  where e.user_id <> (select auth.uid())
    and (private.is_hr() or e.manager_id = (select auth.uid()))
    and not exists (
      select 1 from public.user_roles r where r.user_id = e.user_id and r.role in ('owner', 'cms', 'agen')
    )
  order by 2
$$;

create or replace function public.warning_letters_expired()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with expired as (
    select w.id, w.number, w.user_id, coalesce(w.submitted_by, w.created_by) as owner_id
    from public.warning_letters w
    where w.status = 'terbit'
      and w.valid_until < private.today_wib()
      and w.valid_until >= private.today_wib() - 7
  ), targets as (
    select x.id, x.number, x.user_id as target, true as subject from expired x
    union
    select x.id, x.number, x.owner_id, false from expired x
    where x.owner_id is not null and x.owner_id <> x.user_id
  ), sent as (
    insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
    select t.target, 'sp_berakhir',
      'Surat peringatan ' || t.number || ' sudah berakhir',
      case when t.subject then 'Masa berlakunya habis dan surat menjadi riwayat.'
        else 'Masa berlaku habis. Surat menjadi riwayat karyawan.' end,
      case when t.subject then '/portal/akun#sp' else '/portal/surat-peringatan?sp=' || t.id end,
      'sp:' || t.id || ':berakhir'
    from targets t
    on conflict (user_id, dedupe_key) do nothing
    returning 1
  )
  select count(*)::integer into v_count from sent;
  return v_count;
end;
$$;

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
    when 'spr' then coalesce(
      (select r.superseded_content from public.spr_requests r where r.id = p_doc_id),
      private.spr_content(p_doc_id)
    )
    when 'ppjb' then coalesce(
      (select r.superseded_content from public.ppjb_requests r where r.id = p_doc_id),
      private.ppjb_content(p_doc_id)
    )
    when 'pembatalan' then private.cancellation_content(p_doc_id)
    when 'pindah_unit' then private.transfer_content(p_doc_id)
    when 'diskon' then private.discount_content(p_doc_id)
    when 'alih_nama' then private.buyer_transfer_content(p_doc_id)
    when 'analisa_konsumen' then private.consumer_analysis_content(p_doc_id)
    when 'daftar_harga' then private.price_list_content(p_doc_id)
    when 'kontrak_kerja' then private.employment_contract_content(p_doc_id)
    when 'mutasi_karyawan' then private.employment_change_content(p_doc_id)
    when 'surat_peringatan' then private.warning_letter_content(p_doc_id)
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
  v_superseded boolean := false;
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
  elsif v_stamp.doc_type = 'spr' then
    select 'Surat Pemesanan Rumah ' || coalesce(r.superseded_number, d.spr_number, d.code) || ', unit ' || u.code,
      r.superseded_at is not null
    into v_label, v_superseded
    from public.spr_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = d.unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'ppjb' then
    select 'Perjanjian Pengikatan Jual Beli ' || coalesce(r.superseded_number, d.ppjb_number, d.code) || ', unit ' || u.code,
      r.superseded_at is not null
    into v_label, v_superseded
    from public.ppjb_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = d.unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'pembatalan' then
    select 'Pembatalan booking ' || d.code || ', unit ' || u.code
    into v_label
    from public.cancellation_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = d.unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'pindah_unit' then
    select 'Pindah unit ' || d.code || ' dari ' || u.code || ' ke ' || nu.code
    into v_label
    from public.transfer_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = r.old_unit_id
    join public.units nu on nu.id = r.new_unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'diskon' then
    select 'Diskon booking ' || d.code || ', unit ' || u.code
    into v_label
    from public.discount_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = d.unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'alih_nama' then
    select 'Alih nama booking ' || d.code || ', unit ' || u.code || ', dari '
      || coalesce(r.old_buyer ->> 'full_name', '-') || ' ke ' || r.full_name
    into v_label
    from public.buyer_transfer_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = d.unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'analisa_konsumen' then
    select 'Analisa konsumen ' || a.number || ', ' || a.full_name
    into v_label
    from public.consumer_analyses a
    where a.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'daftar_harga' then
    select 'Daftar harga ' || p.name || ' versi ' || l.version || ', ' || l.name
    into v_label
    from public.price_lists l
    join public.projects p on p.id = l.project_id
    where l.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'kontrak_kerja' then
    select c.title || ' ' || c.number
    into v_label
    from public.employment_contracts c
    where c.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'mutasi_karyawan' then
    select 'Surat keputusan ' || case m.kind
        when 'promosi' then 'promosi'
        when 'demosi' then 'demosi'
        when 'penyesuaian_gaji' then 'penyesuaian gaji'
        else 'mutasi'
      end || ' ' || m.number
    into v_label
    from public.employment_changes m
    where m.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'surat_peringatan' then
    select case when v_stamp.signer_id = w.user_id then 'Tanda terima ' else '' end
      || 'Surat peringatan ' || upper(w.level::text) || ' ' || w.number
      || case when w.status = 'dicabut' then ', sudah dicabut' else '' end
    into v_label
    from public.warning_letters w
    where w.id = v_stamp.doc_id;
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
    'superseded', coalesce(v_superseded, false),
    'matches', coalesce(
      private.sha256_hex(private.document_content(v_stamp.doc_type, v_stamp.doc_id)) = v_stamp.content_hash,
      false
    )
  );
end;
$$;

revoke all on function private.manages_employee(uuid) from public, anon;
grant execute on function private.manages_employee(uuid) to authenticated;
revoke all on function private.reads_warning(uuid) from public, anon;
grant execute on function private.reads_warning(uuid) to authenticated;
revoke all on function private.warning_number() from public, anon, authenticated;
revoke all on function private.active_warning_level(uuid, uuid) from public, anon, authenticated;
revoke all on function private.next_warning_level(uuid, uuid) from public, anon, authenticated;
revoke all on function private.warning_letter_content(uuid) from public, anon, authenticated;
revoke all on function public.save_warning_letter(uuid, public.warning_level, text, text, date, jsonb, uuid[], uuid)
  from public, anon;
grant execute on function public.save_warning_letter(uuid, public.warning_level, text, text, date, jsonb, uuid[], uuid)
  to authenticated;
revoke all on function public.submit_warning_letter(uuid) from public, anon;
grant execute on function public.submit_warning_letter(uuid) to authenticated;
revoke all on function public.cancel_warning_letter(uuid, text) from public, anon;
grant execute on function public.cancel_warning_letter(uuid, text) to authenticated;
revoke all on function public.revoke_warning_letter(uuid, text) from public, anon;
grant execute on function public.revoke_warning_letter(uuid, text) to authenticated;
revoke all on function public.refuse_warning_letter(uuid, text) from public, anon;
grant execute on function public.refuse_warning_letter(uuid, text) to authenticated;
revoke all on function public.decide_warning_letter(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text)
  from public, anon, authenticated;
grant execute on function public.decide_warning_letter(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text)
  to service_role;
revoke all on function public.sign_warning_letter(uuid, uuid, text, text, numeric, numeric, public.signature_method, text)
  from public, anon, authenticated;
grant execute on function public.sign_warning_letter(uuid, uuid, text, text, numeric, numeric, public.signature_method, text)
  to service_role;
revoke all on function public.warning_letter_details(uuid[]) from public, anon;
grant execute on function public.warning_letter_details(uuid[]) to authenticated;
revoke all on function public.warning_evidence_path(uuid) from public, anon;
grant execute on function public.warning_evidence_path(uuid) to authenticated;
revoke all on function public.warning_candidates() from public, anon;
grant execute on function public.warning_candidates() to authenticated;
revoke all on function public.warning_letters_expired() from public, anon, authenticated;
grant execute on function public.warning_letters_expired() to service_role;

select cron.schedule('warning-letters-expired', '20 17 * * *', $$select public.warning_letters_expired()$$);

alter publication supabase_realtime add table public.warning_letters;
