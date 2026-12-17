insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('employee-documents', 'employee-documents', false, 5242880, array['application/pdf', 'image/webp', 'image/jpeg'])
on conflict (id) do nothing;

create table public.employee_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  kind public.employee_document_kind not null,
  note text check (note is null or char_length(note) between 1 and 120),
  document_number text check (document_number is null or char_length(document_number) between 1 and 60),
  issued_on date,
  expires_on date,
  path text not null unique check (char_length(path) <= 300),
  mime_type text not null check (mime_type in ('application/pdf', 'image/webp', 'image/jpeg')),
  size_bytes integer not null check (size_bytes between 1 and 5242880),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  deleted_at timestamptz,
  constraint employee_documents_other_named check (kind <> 'lainnya' or note is not null),
  constraint employee_documents_dates check (
    issued_on is null or expires_on is null or expires_on >= issued_on
  )
);
create index employee_documents_user_idx on public.employee_documents (user_id, created_at desc)
  where deleted_at is null;
create index employee_documents_expiry_idx on public.employee_documents (expires_on)
  where deleted_at is null and expires_on is not null;

create trigger set_updated_at before update on public.employee_documents
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.employee_documents
  for each row execute function private.audit_row();

alter table public.employee_documents enable row level security;
revoke all on public.employee_documents from anon, authenticated;
grant select on public.employee_documents to authenticated;
grant all on public.employee_documents to service_role;

create policy "dokumen karyawan: diri sendiri dan hr" on public.employee_documents
  for select to authenticated
  using (deleted_at is null and (user_id = (select auth.uid()) or private.is_hr()));

create policy "dokumen karyawan: diunggah diri sendiri dan hr" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'employee-documents'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or private.is_hr()
    )
  );
create policy "dokumen karyawan: dibaca sesuai akses dokumen" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'employee-documents'
    and exists (select 1 from public.employee_documents d where d.path = name)
  );

create or replace function private.employee_document_label(p_kind public.employee_document_kind)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_kind
    when 'ktp' then 'KTP'
    when 'kk' then 'Kartu keluarga'
    when 'npwp' then 'NPWP'
    when 'ijazah' then 'Ijazah'
    when 'transkrip' then 'Transkrip nilai'
    when 'cv' then 'CV'
    when 'kontrak_kerja' then 'Kontrak kerja'
    when 'kartu_bpjs_kesehatan' then 'Kartu BPJS Kesehatan'
    when 'kartu_bpjs_ketenagakerjaan' then 'Kartu BPJS Ketenagakerjaan'
    when 'buku_rekening' then 'Buku rekening'
    when 'sim' then 'SIM'
    when 'sertifikat' then 'Sertifikat'
    when 'surat_sehat' then 'Surat keterangan sehat'
    else 'Dokumen lain'
  end
$$;

create or replace function private.may_manage_employee_documents(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and (p_user = auth.uid() or private.is_hr())
$$;

create or replace function public.add_employee_document(
  p_user uuid,
  p_kind public.employee_document_kind,
  p_path text,
  p_mime text,
  p_size integer,
  p_note text default null,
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
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if not private.may_manage_employee_documents(p_user) then
    raise exception 'Anda tidak bisa mengunggah dokumen karyawan ini.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.employee_profiles e
    join public.profiles p on p.id = e.user_id and p.deleted_at is null
    where e.user_id = p_user
  ) then
    raise exception 'Karyawan tidak ditemukan.' using errcode = '22023';
  end if;
  if p_path is null or p_path not like p_user::text || '/%' then
    raise exception 'Berkas tidak dikenal. Unggah ulang.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from storage.objects o where o.bucket_id = 'employee-documents' and o.name = p_path
  ) then
    raise exception 'Berkas tidak ditemukan. Unggah ulang.' using errcode = '22023';
  end if;
  if p_kind = 'lainnya' and coalesce(btrim(p_note), '') = '' then
    raise exception 'Tulis nama dokumen untuk jenis lainnya.' using errcode = '22023';
  end if;
  insert into public.employee_documents (
    user_id, kind, note, document_number, issued_on, expires_on, path, mime_type, size_bytes, created_by
  )
  values (
    p_user, p_kind, nullif(btrim(p_note), ''), nullif(btrim(p_number), ''), p_issued_on, p_expires_on,
    p_path, p_mime, p_size, v_user
  )
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.update_employee_document(
  p_document uuid,
  p_note text default null,
  p_number text default null,
  p_issued_on date default null,
  p_expires_on date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc public.employee_documents%rowtype;
begin
  select * into v_doc from public.employee_documents where id = p_document and deleted_at is null;
  if v_doc.id is null or not private.may_manage_employee_documents(v_doc.user_id) then
    raise exception 'Dokumen tidak ditemukan.' using errcode = '42501';
  end if;
  if v_doc.kind = 'lainnya' and coalesce(btrim(p_note), '') = '' then
    raise exception 'Tulis nama dokumen untuk jenis lainnya.' using errcode = '22023';
  end if;
  update public.employee_documents
  set note = nullif(btrim(p_note), ''),
      document_number = nullif(btrim(p_number), ''),
      issued_on = p_issued_on,
      expires_on = p_expires_on
  where id = p_document;
end;
$$;

create or replace function public.remove_employee_document(p_document uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc public.employee_documents%rowtype;
begin
  select * into v_doc from public.employee_documents where id = p_document and deleted_at is null;
  if v_doc.id is null or not private.may_manage_employee_documents(v_doc.user_id) then
    raise exception 'Dokumen tidak ditemukan.' using errcode = '42501';
  end if;
  update public.employee_documents set deleted_at = now() where id = p_document;
end;
$$;

create or replace function public.employee_document_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_days integer;
  v_count integer;
begin
  select contract_reminder_days into v_days from public.hr_settings where id;
  v_days := coalesce(v_days, 30);
  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  select target.user_id, 'dokumen_karyawan_berakhir',
    case when target.self
      then private.employee_document_label(d.kind) || ' Anda berlaku sampai ' || to_char(d.expires_on, 'DD-MM-YYYY')
      else private.employee_document_label(d.kind) || ' ' || p.full_name || ' berlaku sampai ' || to_char(d.expires_on, 'DD-MM-YYYY')
    end,
    'Unggah dokumen terbaru sebelum masa berlakunya habis.',
    case when target.self then '/portal/akun/data-karyawan' else '/portal/owner/karyawan/' || d.user_id end,
    'dokumen:' || d.id || ':' || to_char(d.expires_on, 'YYYY-MM-DD')
  from public.employee_documents d
  join public.profiles p on p.id = d.user_id and p.is_active and p.deleted_at is null
  cross join lateral (
    select d.user_id, true as self
    union
    select distinct ur.user_id, false
    from public.user_roles ur
    join public.profiles rp on rp.id = ur.user_id and rp.is_active and rp.deleted_at is null
    where ur.role in ('owner', 'hr_manager') and ur.user_id <> d.user_id
  ) target
  where d.deleted_at is null
    and d.expires_on is not null
    and d.expires_on between v_today and v_today + v_days
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function private.employee_document_label(public.employee_document_kind) from public, anon;
grant execute on function private.employee_document_label(public.employee_document_kind) to authenticated;
revoke all on function private.may_manage_employee_documents(uuid) from public, anon;
grant execute on function private.may_manage_employee_documents(uuid) to authenticated;
revoke all on function public.add_employee_document(uuid, public.employee_document_kind, text, text, integer, text, text, date, date) from public, anon;
grant execute on function public.add_employee_document(uuid, public.employee_document_kind, text, text, integer, text, text, date, date) to authenticated;
revoke all on function public.update_employee_document(uuid, text, text, date, date) from public, anon;
grant execute on function public.update_employee_document(uuid, text, text, date, date) to authenticated;
revoke all on function public.remove_employee_document(uuid) from public, anon;
grant execute on function public.remove_employee_document(uuid) to authenticated;
revoke all on function public.employee_document_reminders() from public, anon, authenticated;
grant execute on function public.employee_document_reminders() to service_role;

select cron.schedule('employee-document-reminders', '5 1 * * *', $$select public.employee_document_reminders()$$);

alter publication supabase_realtime add table public.employee_documents;
