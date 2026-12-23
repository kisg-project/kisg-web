create table public.hr_letter_types (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 80),
  body text not null check (char_length(body) between 20 and 5000),
  subject public.hr_letter_subject not null default 'aktif',
  needs_assignment boolean not null default false,
  self_service boolean not null default true,
  sort_order smallint not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  updated_by uuid references public.profiles (id),
  constraint hr_letter_types_self_service check (not (self_service and subject = 'keluar'))
);
create unique index hr_letter_types_name_active on public.hr_letter_types (lower(name)) where is_active;

create table public.hr_letters (
  id uuid primary key default gen_random_uuid(),
  number text not null unique check (number ~ '^SRT-[0-9]{4}-[0-9]{4,}$'),
  type_id uuid not null references public.hr_letter_types (id),
  type_name text not null check (char_length(type_name) between 3 and 80),
  user_id uuid not null references public.profiles (id),
  purpose text not null check (char_length(purpose) between 5 and 300),
  destination text check (destination is null or char_length(destination) between 2 and 160),
  task_starts_on date,
  task_ends_on date,
  body text check (body is null or char_length(body) between 20 and 8000),
  status public.hr_letter_status not null default 'diajukan',
  requested_by uuid not null references public.profiles (id),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  review_note text check (review_note is null or char_length(review_note) between 5 and 500),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  issued_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hr_letters_task check (
    (task_starts_on is null) = (task_ends_on is null) and (task_ends_on is null or task_ends_on >= task_starts_on)
  ),
  constraint hr_letters_issued check ((status = 'terbit') = (issued_on is not null)),
  constraint hr_letters_body check (status not in ('menunggu', 'terbit') or body is not null)
);
create index hr_letters_user_idx on public.hr_letters (user_id, created_at desc);
create index hr_letters_status_idx on public.hr_letters (status, created_at desc);

create trigger set_updated_at before update on public.hr_letter_types
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.hr_letters
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.hr_letter_types
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.hr_letters
  for each row execute function private.audit_row();

alter table public.hr_letter_types enable row level security;
alter table public.hr_letters enable row level security;
revoke all on public.hr_letter_types, public.hr_letters from anon, authenticated;
grant select on public.hr_letter_types, public.hr_letters to authenticated;
grant all on public.hr_letter_types, public.hr_letters to service_role;

create policy "jenis surat: karyawan portal" on public.hr_letter_types
  for select to authenticated
  using (is_active or private.is_hr());
create policy "surat hr: hr, karyawan, pengaju, dan penyetuju" on public.hr_letters
  for select to authenticated
  using (
    private.is_hr()
    or user_id = (select auth.uid())
    or requested_by = (select auth.uid())
    or exists (
      select 1 from public.approval_tasks t
      where t.doc_type = 'surat_hr' and t.doc_id = hr_letters.id
        and (select auth.uid()) = any (t.assignee_ids)
    )
  );

insert into public.approval_settings (doc_type) values ('surat_hr') on conflict do nothing;

insert into public.hr_letter_types (name, subject, needs_assignment, self_service, sort_order, body) values
(
  'Surat keterangan kerja', 'aktif', false, true, 10,
  E'Yang bertanda tangan di bawah ini menerangkan bahwa:\n\nNama: {nama}\nNIP: {nip}\nJabatan: {jabatan}\nDepartemen: {departemen}\nStatus kerja: {status}\nTanggal masuk: {mulai}\n\nadalah karyawan {perusahaan} yang masih aktif bekerja sampai tanggal surat ini.\n\nSurat keterangan ini dibuat untuk keperluan {keperluan} dan berlaku 3 bulan sejak tanggal terbit.'
),
(
  'Surat keterangan penghasilan', 'aktif', false, true, 20,
  E'Yang bertanda tangan di bawah ini menerangkan bahwa:\n\nNama: {nama}\nNIP: {nip}\nJabatan: {jabatan}\nStatus kerja: {status}\nTanggal masuk: {mulai}\n\nadalah karyawan {perusahaan} dengan penghasilan tetap {gaji} per bulan, terdiri dari gaji pokok dan tunjangan tetap sebelum potongan.\n\nSurat keterangan ini dibuat untuk keperluan {keperluan} dan berlaku 3 bulan sejak tanggal terbit.'
),
(
  'Surat pengalaman kerja', 'keluar', false, false, 30,
  E'Yang bertanda tangan di bawah ini menerangkan bahwa:\n\nNama: {nama}\nNIP: {nip}\nJabatan terakhir: {jabatan}\nDepartemen: {departemen}\n\npernah bekerja di {perusahaan} sejak {mulai} sampai {berakhir}.\n\nKami berterima kasih atas kerja sama yang bersangkutan selama bekerja. Surat ini dibuat untuk keperluan {keperluan}.'
),
(
  'Surat tugas', 'aktif', true, false, 40,
  E'Yang bertanda tangan di bawah ini menugaskan:\n\nNama: {nama}\nNIP: {nip}\nJabatan: {jabatan}\n\nuntuk {keperluan} di {tujuan} pada {tugas_mulai} sampai {tugas_selesai}.\n\nBiaya perjalanan dinas mengikuti ketentuan perusahaan. Setelah tugas selesai, yang bersangkutan melaporkan hasilnya kepada atasan langsung.'
);

create or replace function private.hr_letter_number()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year text := to_char(now() at time zone 'Asia/Jakarta', 'YYYY');
  v_next integer;
begin
  perform pg_advisory_xact_lock(hashtext('SRT:' || v_year));
  select coalesce(max(split_part(number, '-', 3)::integer), 0) + 1 into v_next
  from public.hr_letters where number like 'SRT-' || v_year || '-%';
  return 'SRT-' || v_year || '-' || lpad(v_next::text, 4, '0');
end;
$$;

create or replace function private.edits_letter_templates()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role('owner', 'admin', 'hr_manager')
$$;

create or replace function public.save_hr_letter_type(
  p_name text,
  p_body text,
  p_subject public.hr_letter_subject,
  p_needs_assignment boolean,
  p_self_service boolean,
  p_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid := p_id;
begin
  if auth.uid() is null or not private.edits_letter_templates() then
    raise exception 'Hanya owner dan manajer HR yang bisa mengubah template surat.' using errcode = '42501';
  end if;
  if char_length(v_name) not between 3 and 80 then
    raise exception 'Isi nama surat 3 sampai 80 karakter.' using errcode = '22023';
  end if;
  if char_length(v_body) not between 20 and 5000 then
    raise exception 'Isi template surat 20 sampai 5.000 karakter.' using errcode = '22023';
  end if;
  if exists (
    select 1 from regexp_matches(v_body, '\{([a-z_]+)\}', 'g') m
    where m[1] <> all (array[
      'nama', 'nip', 'jabatan', 'departemen', 'status', 'mulai', 'berakhir', 'gaji',
      'keperluan', 'tujuan', 'tugas_mulai', 'tugas_selesai', 'perusahaan'
    ])
  ) then
    raise exception 'Ada isian yang tidak dikenal. Pakai isian dari daftar.' using errcode = '22023';
  end if;
  if p_subject is null then
    raise exception 'Pilih untuk siapa surat ini.' using errcode = '22023';
  end if;
  if coalesce(p_self_service, false) and p_subject = 'keluar' then
    raise exception 'Surat untuk karyawan yang sudah keluar dibuat oleh HR.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.hr_letter_types
    where lower(name) = lower(v_name) and is_active and id is distinct from v_id
  ) then
    raise exception 'Nama surat sudah dipakai.' using errcode = '23505';
  end if;
  if v_id is null then
    insert into public.hr_letter_types (
      name, body, subject, needs_assignment, self_service, sort_order, created_by, updated_by
    ) values (
      v_name, v_body, p_subject, coalesce(p_needs_assignment, false), coalesce(p_self_service, false),
      coalesce((select max(sort_order) from public.hr_letter_types), 0) + 10, auth.uid(), auth.uid()
    ) returning id into v_id;
  else
    update public.hr_letter_types
    set name = v_name, body = v_body, subject = p_subject,
        needs_assignment = coalesce(p_needs_assignment, false),
        self_service = coalesce(p_self_service, false), updated_by = auth.uid()
    where id = v_id and is_active;
    if not found then
      raise exception 'Jenis surat tidak ditemukan.' using errcode = '22023';
    end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.remove_hr_letter_type(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.edits_letter_templates() then
    raise exception 'Hanya owner dan manajer HR yang bisa mengubah template surat.' using errcode = '42501';
  end if;
  update public.hr_letter_types set is_active = false, updated_by = auth.uid()
  where id = p_id and is_active;
  if not found then
    raise exception 'Jenis surat tidak ditemukan.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.request_hr_letter(
  p_type uuid,
  p_purpose text,
  p_user uuid default null,
  p_destination text default null,
  p_task_starts_on date default null,
  p_task_ends_on date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_user uuid := coalesce(p_user, auth.uid());
  v_self boolean := coalesce(p_user, auth.uid()) = auth.uid();
  v_type public.hr_letter_types;
  v_purpose text := btrim(coalesce(p_purpose, ''));
  v_destination text := nullif(btrim(coalesce(p_destination, '')), '');
  v_active boolean;
  v_id uuid;
  v_number text;
begin
  if v_actor is null or not private.person_active(v_actor) then
    raise exception 'Sesi berakhir. Silakan masuk lagi.' using errcode = '42501';
  end if;
  if not v_self and not private.is_hr() then
    raise exception 'Surat untuk karyawan lain dibuat oleh HR.' using errcode = '42501';
  end if;
  select * into v_type from public.hr_letter_types where id = p_type and is_active;
  if v_type.id is null then
    raise exception 'Pilih jenis surat.' using errcode = '22023';
  end if;
  if v_self and not v_type.self_service and not private.is_hr() then
    raise exception 'Surat ini dibuat oleh HR. Hubungi HR untuk memintanya.' using errcode = '42501';
  end if;
  select p.is_active and p.deleted_at is null into v_active
  from public.employee_profiles e
  join public.profiles p on p.id = e.user_id
  where e.user_id = v_user
    and not exists (
      select 1 from public.user_roles r where r.user_id = e.user_id and r.role in ('cms', 'agen')
    );
  if v_active is null then
    raise exception 'Karyawan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_type.subject = 'aktif' and not v_active then
    raise exception 'Surat ini hanya untuk karyawan yang masih aktif.' using errcode = '22023';
  end if;
  if v_type.subject = 'keluar' and v_active then
    raise exception 'Surat ini untuk karyawan yang sudah keluar.' using errcode = '22023';
  end if;
  if char_length(v_purpose) not between 5 and 300 then
    raise exception 'Tulis keperluan surat 5 sampai 300 karakter.' using errcode = '22023';
  end if;
  if v_type.needs_assignment then
    if v_destination is null or char_length(v_destination) not between 2 and 160 then
      raise exception 'Isi tempat tugas 2 sampai 160 karakter.' using errcode = '22023';
    end if;
    if p_task_starts_on is null or p_task_ends_on is null or p_task_ends_on < p_task_starts_on then
      raise exception 'Isi tanggal tugas, dan tanggal selesai tidak boleh sebelum tanggal mulai.' using errcode = '22023';
    end if;
  else
    v_destination := null;
  end if;
  if (
    select count(*) from public.hr_letters
    where requested_by = v_actor and status = 'diajukan'
  ) >= 5 then
    raise exception 'Masih ada 5 permintaan surat yang belum diproses. Tunggu dulu.' using errcode = '22023';
  end if;
  v_number := private.hr_letter_number();
  insert into public.hr_letters (
    number, type_id, type_name, user_id, purpose, destination, task_starts_on, task_ends_on, requested_by
  ) values (
    v_number, v_type.id, v_type.name, v_user, v_purpose, v_destination,
    case when v_type.needs_assignment then p_task_starts_on end,
    case when v_type.needs_assignment then p_task_ends_on end,
    v_actor
  ) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.cancel_hr_letter(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.hr_letters set status = 'dibatalkan'
  where id = p_id and requested_by = auth.uid() and status = 'diajukan';
  if not found then
    raise exception 'Permintaan tidak ditemukan atau sudah diproses.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.reject_hr_letter(p_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := btrim(coalesce(p_note, ''));
  v_row public.hr_letters;
begin
  if auth.uid() is null or not private.is_hr() then
    raise exception 'Hanya HR yang bisa menolak permintaan surat.' using errcode = '42501';
  end if;
  if char_length(v_note) not between 5 and 500 then
    raise exception 'Tulis alasan penolakan minimal 5 karakter.' using errcode = '22023';
  end if;
  if exists (select 1 from public.hr_letters where id = p_id and user_id = auth.uid()) then
    raise exception 'Surat untuk diri sendiri diperiksa HR lain.' using errcode = '42501';
  end if;
  update public.hr_letters
  set status = 'ditolak', reviewed_by = auth.uid(), reviewed_at = now(), review_note = v_note
  where id = p_id and status in ('diajukan', 'dikembalikan')
  returning * into v_row;
  if v_row.id is null then
    raise exception 'Surat tidak ditemukan atau sudah diproses.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.submit_hr_letter(p_id uuid, p_body text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_row public.hr_letters;
  v_hours integer;
begin
  if v_user is null or not private.is_hr() then
    raise exception 'Hanya HR yang bisa mengajukan surat untuk disetujui.' using errcode = '42501';
  end if;
  if char_length(v_body) not between 20 and 8000 then
    raise exception 'Isi surat 20 sampai 8.000 karakter.' using errcode = '22023';
  end if;
  if v_body ~ '\{[a-z_]+\}' then
    raise exception 'Masih ada isian template yang belum terisi.' using errcode = '22023';
  end if;
  select * into v_row from public.hr_letters where id = p_id for update;
  if v_row.id is null or v_row.status not in ('diajukan', 'dikembalikan') then
    raise exception 'Surat tidak ditemukan atau sudah diajukan.' using errcode = '22023';
  end if;
  if v_row.user_id = v_user then
    raise exception 'Surat untuk diri sendiri diperiksa HR lain.' using errcode = '42501';
  end if;
  update public.hr_letters
  set body = v_body, status = 'menunggu', reviewed_by = v_user, reviewed_at = now(),
      review_note = null, decided_by = null, decided_at = null, decision_note = null
  where id = p_id;
  if private.has_role('owner') then
    select coalesce(escalate_hours, 24) into v_hours from public.approval_settings where doc_type = 'surat_hr';
    insert into public.approval_tasks (doc_type, doc_id, requester_id, label, assignee_ids, due_at)
    values ('surat_hr', p_id, v_user, 'Direktur Utama', array[v_user],
            now() + make_interval(hours => coalesce(v_hours, 24)));
  else
    perform private.approval_advance('surat_hr', p_id, v_user, null);
  end if;
  return 'menunggu';
end;
$$;

create or replace function private.hr_letter_content(p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', l.id, 'number', l.number, 'user_id', l.user_id, 'type_name', l.type_name,
    'purpose', l.purpose, 'destination', l.destination, 'task_starts_on', l.task_starts_on,
    'task_ends_on', l.task_ends_on, 'body', l.body
  )::text
  from public.hr_letters l where l.id = p_id
$$;

create or replace function public.decide_hr_letter(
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
  v_row public.hr_letters;
  v_task public.approval_tasks;
  v_is_owner boolean;
  v_role public.app_role;
  v_name text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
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

  select * into v_row from public.hr_letters where id = p_id for update;
  if v_row.id is null then
    raise exception 'Surat tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status <> 'menunggu' then
    raise exception 'Surat ini sudah diputuskan.' using errcode = '22023';
  end if;
  select exists (
    select 1 from public.user_roles r where r.user_id = p_actor and r.role = 'owner'
  ) and private.person_active(p_actor) into v_is_owner;
  if v_row.user_id = p_actor and not v_is_owner then
    raise exception 'Surat untuk diri sendiri tidak bisa disetujui sendiri.' using errcode = '42501';
  end if;

  v_task := private.approval_current_task('surat_hr', p_id);
  if not v_is_owner and (v_task.id is null or not (p_actor = any (v_task.assignee_ids))) then
    raise exception 'Surat ini sedang menunggu penyetuju lain.' using errcode = '42501';
  end if;
  if p_decision = 'ditolak' and (v_note is null or length(v_note) < 5) then
    raise exception 'Tulis alasan pengembalian minimal 5 karakter.' using errcode = '22023';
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

  v_hash := private.sha256_hex(private.document_content('surat_hr', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'surat_hr', p_id, v_row.user_id, p_decision, p_actor,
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

  if p_decision = 'disetujui' then
    update public.hr_letters
    set status = 'terbit', issued_on = private.today_wib(), decided_by = p_actor, decided_at = v_now,
        decision_note = v_note
    where id = p_id;
  else
    update public.hr_letters
    set status = 'dikembalikan', decided_by = p_actor, decided_at = v_now, decision_note = v_note
    where id = p_id;
  end if;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'surat_hr' and doc_id = p_id and status = 'menunggu';

  return jsonb_build_object(
    'verify_code', v_code, 'signed_at', v_now, 'final', true,
    'status', case when p_decision = 'disetujui' then 'terbit' else 'dikembalikan' end
  );
end;
$$;

create or replace function public.hr_letter_candidates()
returns table (user_id uuid, full_name text, nip text, is_active boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select e.user_id, coalesce(nullif(p.full_name, ''), p.email), e.nip, p.is_active
  from public.employee_profiles e
  join public.profiles p on p.id = e.user_id and p.deleted_at is null
  where private.is_hr()
    and not exists (
      select 1 from public.user_roles r where r.user_id = e.user_id and r.role in ('cms', 'agen')
    )
  order by p.is_active desc, 2
$$;

revoke all on function private.hr_letter_number() from public, anon, authenticated;
revoke all on function private.edits_letter_templates() from public, anon;
grant execute on function private.edits_letter_templates() to authenticated;
revoke all on function private.hr_letter_content(uuid) from public, anon, authenticated;
revoke all on function public.save_hr_letter_type(text, text, public.hr_letter_subject, boolean, boolean, uuid) from public, anon;
grant execute on function public.save_hr_letter_type(text, text, public.hr_letter_subject, boolean, boolean, uuid) to authenticated;
revoke all on function public.remove_hr_letter_type(uuid) from public, anon;
grant execute on function public.remove_hr_letter_type(uuid) to authenticated;
revoke all on function public.request_hr_letter(uuid, text, uuid, text, date, date) from public, anon;
grant execute on function public.request_hr_letter(uuid, text, uuid, text, date, date) to authenticated;
revoke all on function public.cancel_hr_letter(uuid) from public, anon;
grant execute on function public.cancel_hr_letter(uuid) to authenticated;
revoke all on function public.reject_hr_letter(uuid, text) from public, anon;
grant execute on function public.reject_hr_letter(uuid, text) to authenticated;
revoke all on function public.submit_hr_letter(uuid, text) from public, anon;
grant execute on function public.submit_hr_letter(uuid, text) to authenticated;
revoke all on function public.decide_hr_letter(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) from public, anon, authenticated;
grant execute on function public.decide_hr_letter(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) to service_role;
revoke all on function public.hr_letter_candidates() from public, anon;
grant execute on function public.hr_letter_candidates() to authenticated;

alter publication supabase_realtime add table public.hr_letter_types, public.hr_letters;
