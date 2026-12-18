create table public.training_requests (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  user_id uuid not null references public.profiles (id),
  title text not null check (char_length(title) between 3 and 120),
  kind public.training_kind not null,
  organizer text not null check (char_length(organizer) between 2 and 120),
  location text check (location is null or char_length(location) between 2 and 160),
  starts_on date not null,
  ends_on date not null,
  cost bigint not null default 0 check (cost between 0 and 1000000000),
  reason text not null check (char_length(reason) between 10 and 500),
  status public.training_request_status not null default 'menunggu',
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  program_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint training_requests_dates check (ends_on >= starts_on)
);
create index training_requests_user_idx on public.training_requests (user_id, created_at desc);

create table public.training_programs (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 120),
  kind public.training_kind not null,
  organizer text not null check (char_length(organizer) between 2 and 120),
  location text check (location is null or char_length(location) between 2 and 160),
  starts_on date not null,
  ends_on date not null,
  cost_per_person bigint not null default 0 check (cost_per_person between 0 and 1000000000),
  description text check (description is null or char_length(description) between 1 and 1000),
  certificate_type_id uuid references public.certificate_types (id),
  status public.training_status not null default 'terjadwal',
  status_note text check (status_note is null or char_length(status_note) <= 500),
  request_id uuid unique references public.training_requests (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  deleted_at timestamptz,
  constraint training_programs_dates check (ends_on >= starts_on)
);
create index training_programs_start_idx on public.training_programs (starts_on desc)
  where deleted_at is null;

alter table public.training_requests
  add constraint training_requests_program_fkey
  foreign key (program_id) references public.training_programs (id);

create table public.training_participants (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.training_programs (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  attendance public.training_attendance not null default 'terdaftar',
  result public.training_result,
  score numeric(5, 2) check (score is null or score between 0 and 100),
  note text check (note is null or char_length(note) <= 500),
  certificate_document_id uuid references public.employee_documents (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint training_participants_unique unique (program_id, user_id),
  constraint training_participants_result check (
    attendance = 'hadir' or (result is null and score is null)
  )
);
create index training_participants_user_idx on public.training_participants (user_id);

create trigger set_updated_at before update on public.training_requests
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.training_programs
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.training_participants
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.training_requests
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.training_programs
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.training_participants
  for each row execute function private.audit_row();

alter table public.training_requests enable row level security;
alter table public.training_programs enable row level security;
alter table public.training_participants enable row level security;
revoke all on public.training_requests, public.training_programs, public.training_participants
  from anon, authenticated;
grant select on public.training_requests, public.training_programs, public.training_participants
  to authenticated;
grant all on public.training_requests, public.training_programs, public.training_participants
  to service_role;

create or replace function private.reads_training_program(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_hr() or exists (
    select 1 from public.training_participants tp
    where tp.program_id = p_id
      and (tp.user_id = (select auth.uid()) or private.manages_employee(tp.user_id))
  )
$$;

create policy "pelatihan: hr, peserta, dan atasan peserta" on public.training_programs
  for select to authenticated
  using (deleted_at is null and private.reads_training_program(id));
create policy "peserta pelatihan: hr, peserta, dan atasan" on public.training_participants
  for select to authenticated
  using (
    private.is_hr() or user_id = (select auth.uid()) or private.manages_employee(user_id)
  );
create policy "pengajuan pelatihan: hr, pengaju, atasan, dan penyetuju" on public.training_requests
  for select to authenticated
  using (
    private.is_hr()
    or user_id = (select auth.uid())
    or private.manages_employee(user_id)
    or exists (
      select 1 from public.approval_tasks t
      where t.doc_type = 'pelatihan' and t.doc_id = training_requests.id
        and (select auth.uid()) = any (t.assignee_ids)
    )
  );

insert into public.approval_settings (doc_type) values ('pelatihan') on conflict do nothing;
insert into public.approval_flow_steps (doc_type, step_order, kind, label)
values ('pelatihan', 1, 'atasan', 'Atasan langsung')
on conflict do nothing;
insert into public.approval_flow_steps (doc_type, step_order, kind, label, position_id, min_amount)
select 'pelatihan', 2, 'jabatan', 'Direktur Utama', id, 1
from public.positions where code = 'direktur_utama'
on conflict do nothing;

create or replace function private.require_training_manager()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.is_hr() then
    raise exception 'Hanya owner dan HR yang bisa mengatur pelatihan.' using errcode = '42501';
  end if;
end;
$$;

create or replace function private.training_number()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year text := to_char(now() at time zone 'Asia/Jakarta', 'YYYY');
  v_next integer;
begin
  perform pg_advisory_xact_lock(hashtext('PLT:' || v_year));
  select coalesce(max(split_part(number, '-', 3)::integer), 0) + 1 into v_next
  from public.training_requests where number like 'PLT-' || v_year || '-%';
  return 'PLT-' || v_year || '-' || lpad(v_next::text, 4, '0');
end;
$$;

create or replace function private.check_training_fields(
  p_title text,
  p_organizer text,
  p_location text,
  p_starts_on date,
  p_ends_on date,
  p_cost bigint
)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if char_length(btrim(coalesce(p_title, ''))) not between 3 and 120 then
    raise exception 'Isi nama pelatihan 3 sampai 120 karakter.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_organizer, ''))) not between 2 and 120 then
    raise exception 'Isi penyelenggara 2 sampai 120 karakter.' using errcode = '22023';
  end if;
  if p_location is not null and btrim(p_location) <> ''
    and char_length(btrim(p_location)) not between 2 and 160 then
    raise exception 'Isi tempat 2 sampai 160 karakter, atau kosongkan.' using errcode = '22023';
  end if;
  if p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on then
    raise exception 'Tanggal selesai tidak boleh sebelum tanggal mulai.' using errcode = '22023';
  end if;
  if coalesce(p_cost, 0) not between 0 and 1000000000 then
    raise exception 'Biaya antara Rp 0 dan Rp 1 miliar.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.save_training_program(
  p_title text,
  p_kind public.training_kind,
  p_organizer text,
  p_starts_on date,
  p_ends_on date,
  p_cost bigint default 0,
  p_location text default null,
  p_description text default null,
  p_certificate_type uuid default null,
  p_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform private.require_training_manager();
  perform private.check_training_fields(p_title, p_organizer, p_location, p_starts_on, p_ends_on, p_cost);
  if char_length(coalesce(p_description, '')) > 1000 then
    raise exception 'Keterangan paling panjang 1.000 karakter.' using errcode = '22023';
  end if;
  if p_certificate_type is not null and not exists (
    select 1 from public.certificate_types where id = p_certificate_type and deleted_at is null
  ) then
    raise exception 'Jenis sertifikat tidak ditemukan.' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.training_programs (
      title, kind, organizer, location, starts_on, ends_on, cost_per_person, description,
      certificate_type_id, created_by
    ) values (
      btrim(p_title), p_kind, btrim(p_organizer), nullif(btrim(p_location), ''), p_starts_on,
      p_ends_on, coalesce(p_cost, 0), nullif(btrim(p_description), ''), p_certificate_type, auth.uid()
    ) returning id into v_id;
    return v_id;
  end if;
  update public.training_programs
  set title = btrim(p_title), kind = p_kind, organizer = btrim(p_organizer),
      location = nullif(btrim(p_location), ''), starts_on = p_starts_on, ends_on = p_ends_on,
      cost_per_person = coalesce(p_cost, 0), description = nullif(btrim(p_description), ''),
      certificate_type_id = p_certificate_type
  where id = p_id and deleted_at is null and status = 'terjadwal'
  returning id into v_id;
  if v_id is null then
    raise exception 'Pelatihan tidak ditemukan atau sudah ditutup.' using errcode = '22023';
  end if;
  return v_id;
end;
$$;

create or replace function public.set_training_participants(p_program uuid, p_users uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_program public.training_programs;
  v_users uuid[] := coalesce(p_users, array[]::uuid[]);
  v_added integer;
begin
  perform private.require_training_manager();
  select * into v_program from public.training_programs
  where id = p_program and deleted_at is null for update;
  if v_program.id is null or v_program.status <> 'terjadwal' then
    raise exception 'Pelatihan tidak ditemukan atau sudah ditutup.' using errcode = '22023';
  end if;
  if cardinality(v_users) > 200 then
    raise exception 'Peserta paling banyak 200 orang per pelatihan.' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(v_users) u(id)
    where not exists (
      select 1 from public.profiles p where p.id = u.id and p.is_active and p.deleted_at is null
    )
  ) then
    raise exception 'Peserta harus karyawan aktif.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.training_participants tp
    where tp.program_id = p_program and not (tp.user_id = any (v_users))
      and (tp.attendance <> 'terdaftar' or tp.certificate_document_id is not null)
  ) then
    raise exception 'Peserta yang sudah tercatat hadirnya tidak bisa dihapus.' using errcode = '22023';
  end if;
  delete from public.training_participants
  where program_id = p_program and not (user_id = any (v_users));
  with added as (
    insert into public.training_participants (program_id, user_id, created_by)
    select p_program, u.id, auth.uid() from (select distinct unnest(v_users) as id) u
    on conflict (program_id, user_id) do nothing
    returning user_id
  ), sent as (
    insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
    select a.user_id, 'pelatihan_peserta', 'Anda terdaftar di ' || v_program.title,
      to_char(v_program.starts_on, 'DD-MM-YYYY')
        || case when v_program.ends_on > v_program.starts_on
          then ' sampai ' || to_char(v_program.ends_on, 'DD-MM-YYYY') else '' end
        || ', ' || v_program.organizer,
      '/portal/pelatihan?pelatihan=' || p_program,
      'pelatihan:' || p_program || ':peserta'
    from added a
    join public.profiles p on p.id = a.user_id and p.activated_at is not null
    on conflict (user_id, dedupe_key) do nothing
    returning 1
  )
  select count(*) into v_added from added;
  return v_added;
end;
$$;

create or replace function public.record_training_result(
  p_participant uuid,
  p_attendance public.training_attendance,
  p_result public.training_result default null,
  p_score numeric default null,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.training_participants;
begin
  perform private.require_training_manager();
  select tp.* into v_row from public.training_participants tp
  join public.training_programs pr on pr.id = tp.program_id and pr.deleted_at is null
  where tp.id = p_participant and pr.status <> 'dibatalkan';
  if v_row.id is null then
    raise exception 'Peserta tidak ditemukan.' using errcode = '22023';
  end if;
  if p_attendance <> 'hadir' and (p_result is not null or p_score is not null) then
    raise exception 'Hasil hanya untuk peserta yang hadir.' using errcode = '22023';
  end if;
  if p_attendance <> 'hadir' and v_row.certificate_document_id is not null then
    raise exception 'Peserta ini sudah punya sertifikat pelatihan.' using errcode = '22023';
  end if;
  if p_score is not null and p_score not between 0 and 100 then
    raise exception 'Nilai antara 0 dan 100.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_note, '')) > 500 then
    raise exception 'Catatan paling panjang 500 karakter.' using errcode = '22023';
  end if;
  update public.training_participants
  set attendance = p_attendance, result = p_result, score = round(p_score, 2),
      note = nullif(btrim(p_note), '')
  where id = p_participant;
end;
$$;

create or replace function public.add_training_certificate(
  p_participant uuid,
  p_path text,
  p_mime text,
  p_size integer,
  p_number text default null,
  p_issued_on date default null,
  p_expires_on date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.training_participants;
  v_program public.training_programs;
  v_doc uuid;
begin
  select * into v_row from public.training_participants where id = p_participant for update;
  if v_row.id is null or auth.uid() is null
    or not (private.is_hr() or v_row.user_id = auth.uid()) then
    raise exception 'Peserta tidak ditemukan.' using errcode = '42501';
  end if;
  select * into v_program from public.training_programs where id = v_row.program_id;
  if v_row.attendance <> 'hadir' then
    raise exception 'Sertifikat hanya untuk peserta yang hadir.' using errcode = '22023';
  end if;
  if v_row.certificate_document_id is not null and exists (
    select 1 from public.employee_documents
    where id = v_row.certificate_document_id and deleted_at is null
  ) then
    raise exception 'Sertifikat pelatihan ini sudah diunggah.' using errcode = '22023';
  end if;
  if v_program.certificate_type_id is not null and exists (
    select 1 from public.certificate_types
    where id = v_program.certificate_type_id and deleted_at is null
  ) then
    v_doc := public.add_employee_certificate(
      v_row.user_id, v_program.certificate_type_id, p_path, p_mime, p_size, p_number,
      p_issued_on, p_expires_on, left(v_program.title, 300)
    );
  else
    v_doc := public.add_employee_document(
      v_row.user_id, 'sertifikat', p_path, p_mime, p_size, left(v_program.title, 300), p_number,
      p_issued_on, p_expires_on
    );
  end if;
  update public.training_participants set certificate_document_id = v_doc where id = p_participant;
  return v_doc;
end;
$$;

create or replace function public.close_training_program(
  p_id uuid,
  p_status public.training_status,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  perform private.require_training_manager();
  if p_status = 'terjadwal' then
    raise exception 'Pilih selesai atau dibatalkan.' using errcode = '22023';
  end if;
  if p_status = 'dibatalkan' and (v_note is null or char_length(v_note) < 5) then
    raise exception 'Tulis alasan pembatalan minimal 5 karakter.' using errcode = '22023';
  end if;
  if char_length(coalesce(v_note, '')) > 500 then
    raise exception 'Catatan paling panjang 500 karakter.' using errcode = '22023';
  end if;
  if p_status = 'selesai' and exists (
    select 1 from public.training_participants where program_id = p_id and attendance = 'terdaftar'
  ) then
    raise exception 'Catat kehadiran semua peserta sebelum menutup pelatihan.' using errcode = '22023';
  end if;
  update public.training_programs
  set status = p_status, status_note = v_note
  where id = p_id and deleted_at is null and status = 'terjadwal';
  if not found then
    raise exception 'Pelatihan tidak ditemukan atau sudah ditutup.' using errcode = '22023';
  end if;
end;
$$;

create or replace function private.approve_training_request(p_id uuid, p_actor uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.training_requests;
  v_program uuid;
begin
  select * into v_row from public.training_requests where id = p_id;
  insert into public.training_programs (
    title, kind, organizer, location, starts_on, ends_on, cost_per_person, description,
    request_id, created_by
  ) values (
    v_row.title, v_row.kind, v_row.organizer, v_row.location, v_row.starts_on, v_row.ends_on,
    v_row.cost, left(v_row.reason, 1000), v_row.id, v_row.user_id
  ) returning id into v_program;
  insert into public.training_participants (program_id, user_id, created_by)
  values (v_program, v_row.user_id, p_actor);
  update public.training_requests
  set status = 'disetujui', decided_by = p_actor, decided_at = now(), decision_note = p_note,
      program_id = v_program
  where id = p_id;
end;
$$;

create or replace function public.submit_training_request(
  p_title text,
  p_kind public.training_kind,
  p_organizer text,
  p_starts_on date,
  p_ends_on date,
  p_reason text,
  p_cost bigint default 0,
  p_location text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_task uuid;
begin
  if v_user is null or not private.person_active(v_user) then
    raise exception 'Sesi berakhir. Silakan masuk lagi.' using errcode = '42501';
  end if;
  perform private.check_training_fields(p_title, p_organizer, p_location, p_starts_on, p_ends_on, p_cost);
  if char_length(btrim(coalesce(p_reason, ''))) not between 10 and 500 then
    raise exception 'Tulis alasan dan manfaat pelatihan 10 sampai 500 karakter.' using errcode = '22023';
  end if;
  if p_starts_on < private.today_wib() then
    raise exception 'Tanggal mulai tidak boleh sebelum hari ini.' using errcode = '22023';
  end if;
  if (
    select count(*) from public.training_requests
    where user_id = v_user and status = 'menunggu'
  ) >= 5 then
    raise exception 'Masih ada 5 pengajuan pelatihan yang menunggu. Tunggu keputusannya dulu.'
      using errcode = '22023';
  end if;
  insert into public.training_requests (
    number, user_id, title, kind, organizer, location, starts_on, ends_on, cost, reason
  ) values (
    private.training_number(), v_user, btrim(p_title), p_kind, btrim(p_organizer),
    nullif(btrim(p_location), ''), p_starts_on, p_ends_on, coalesce(p_cost, 0), btrim(p_reason)
  ) returning id into v_id;
  v_task := private.approval_advance('pelatihan', v_id, v_user, coalesce(p_cost, 0));
  if v_task is null then
    perform private.approve_training_request(v_id, v_user, 'Disetujui otomatis, tanpa penyetuju');
  end if;
  return v_id;
end;
$$;

create or replace function public.cancel_training_request(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.training_requests
  set status = 'dibatalkan', decided_at = now(), decided_by = auth.uid()
  where id = p_id and user_id = auth.uid() and status = 'menunggu';
  if not found then
    raise exception 'Pengajuan tidak ditemukan atau sudah diputuskan.' using errcode = '22023';
  end if;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dibatalkan pengaju'
  where doc_type = 'pelatihan' and doc_id = p_id and status = 'menunggu';
end;
$$;

create or replace function private.training_request_content(p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id, 'number', r.number, 'user_id', r.user_id, 'title', r.title, 'kind', r.kind,
    'organizer', r.organizer, 'location', r.location, 'starts_on', r.starts_on,
    'ends_on', r.ends_on, 'cost', r.cost, 'reason', r.reason
  )::text
  from public.training_requests r where r.id = p_id
$$;

create or replace function public.decide_training_request(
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
  v_row public.training_requests;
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

  select * into v_row from public.training_requests where id = p_id for update;
  if v_row.id is null then
    raise exception 'Pengajuan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status <> 'menunggu' then
    raise exception 'Pengajuan ini sudah diputuskan.' using errcode = '22023';
  end if;
  select exists (
    select 1 from public.user_roles r where r.user_id = p_actor and r.role = 'owner'
  ) and private.person_active(p_actor) into v_is_owner;
  if v_row.user_id = p_actor and not v_is_owner then
    raise exception 'Pengajuan sendiri tidak bisa diputuskan sendiri.' using errcode = '42501';
  end if;

  v_task := private.approval_current_task('pelatihan', p_id);
  if v_task.id is null then
    perform private.approval_advance('pelatihan', p_id, v_row.user_id, v_row.cost);
    v_task := private.approval_current_task('pelatihan', p_id);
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

  v_hash := private.sha256_hex(private.document_content('pelatihan', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'pelatihan', p_id, v_row.user_id, p_decision, p_actor,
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
    v_next := private.approval_advance('pelatihan', p_id, v_row.user_id, v_row.cost);
    if v_next is not null then
      return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', false, 'status', 'menunggu');
    end if;
  end if;

  if p_decision = 'disetujui' then
    perform private.approve_training_request(p_id, p_actor, v_note);
  else
    update public.training_requests
    set status = 'ditolak', decided_by = p_actor, decided_at = v_now, decision_note = v_note
    where id = p_id;
  end if;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'pelatihan' and doc_id = p_id and status = 'menunggu';

  return jsonb_build_object(
    'verify_code', v_code, 'signed_at', v_now, 'final', true,
    'status', case when p_decision = 'disetujui' then 'disetujui' else 'ditolak' end
  );
end;
$$;

create or replace function public.training_candidates()
returns table (user_id uuid, full_name text, nip text, position_title text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.user_id, coalesce(nullif(p.full_name, ''), p.email), e.nip, pos.title
  from public.employee_profiles e
  join public.profiles p on p.id = e.user_id and p.is_active and p.deleted_at is null
  left join public.positions pos on pos.id = private.primary_position(e.user_id)
  where private.is_hr()
    and not exists (
      select 1 from public.user_roles r where r.user_id = e.user_id and r.role in ('cms', 'agen')
    )
  order by 2
$$;

revoke all on function public.training_candidates() from public, anon;
grant execute on function public.training_candidates() to authenticated;
revoke all on function private.reads_training_program(uuid) from public, anon;
grant execute on function private.reads_training_program(uuid) to authenticated;
revoke all on function private.require_training_manager() from public, anon, authenticated;
revoke all on function private.training_number() from public, anon, authenticated;
revoke all on function private.check_training_fields(text, text, text, date, date, bigint) from public, anon, authenticated;
revoke all on function private.approve_training_request(uuid, uuid, text) from public, anon, authenticated;
revoke all on function private.training_request_content(uuid) from public, anon, authenticated;
revoke all on function public.save_training_program(text, public.training_kind, text, date, date, bigint, text, text, uuid, uuid)
  from public, anon;
grant execute on function public.save_training_program(text, public.training_kind, text, date, date, bigint, text, text, uuid, uuid)
  to authenticated;
revoke all on function public.set_training_participants(uuid, uuid[]) from public, anon;
grant execute on function public.set_training_participants(uuid, uuid[]) to authenticated;
revoke all on function public.record_training_result(uuid, public.training_attendance, public.training_result, numeric, text)
  from public, anon;
grant execute on function public.record_training_result(uuid, public.training_attendance, public.training_result, numeric, text)
  to authenticated;
revoke all on function public.add_training_certificate(uuid, text, text, integer, text, date, date) from public, anon;
grant execute on function public.add_training_certificate(uuid, text, text, integer, text, date, date) to authenticated;
revoke all on function public.close_training_program(uuid, public.training_status, text) from public, anon;
grant execute on function public.close_training_program(uuid, public.training_status, text) to authenticated;
revoke all on function public.submit_training_request(text, public.training_kind, text, date, date, text, bigint, text)
  from public, anon;
grant execute on function public.submit_training_request(text, public.training_kind, text, date, date, text, bigint, text)
  to authenticated;
revoke all on function public.cancel_training_request(uuid) from public, anon;
grant execute on function public.cancel_training_request(uuid) to authenticated;
revoke all on function public.decide_training_request(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text)
  from public, anon, authenticated;
grant execute on function public.decide_training_request(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text)
  to service_role;

alter publication supabase_realtime add table public.training_requests, public.training_programs,
  public.training_participants;
