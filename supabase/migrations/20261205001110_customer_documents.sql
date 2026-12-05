insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('customer-documents', 'customer-documents', false, 5242880, array['application/pdf', 'image/webp', 'image/jpeg'])
on conflict (id) do nothing;

create table public.customer_documents (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id),
  kind public.customer_document_kind not null,
  note text check (note is null or char_length(note) <= 200),
  path text not null unique check (char_length(path) <= 300),
  mime_type text not null check (mime_type in ('application/pdf', 'image/webp', 'image/jpeg')),
  size_bytes integer not null check (size_bytes between 1 and 5242880),
  status public.customer_document_status not null default 'menunggu_cek',
  review_note text check (review_note is null or char_length(review_note) <= 300),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  deleted_at timestamptz
);
create index customer_documents_lead_idx on public.customer_documents (lead_id, created_at desc)
  where deleted_at is null;

create trigger set_updated_at before update on public.customer_documents
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.customer_documents
  for each row execute function private.audit_row();

alter table public.customer_documents enable row level security;
revoke all on public.customer_documents from anon, authenticated;
grant select on public.customer_documents to authenticated;
grant all on public.customer_documents to service_role;

create policy "berkas konsumen: keuangan, owner, dan tim yang melihat lead"
  on public.customer_documents for select to authenticated
  using (
    deleted_at is null
    and (
      private.has_role('owner', 'admin', 'finance', 'finance_manager')
      or exists (select 1 from public.leads l where l.id = customer_documents.lead_id)
    )
  );

create policy "berkas konsumen: diunggah tim penjualan untuk lead yang terlihat"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'customer-documents'
    and private.has_role('owner', 'admin', 'marketing_manager', 'marketing')
    and exists (select 1 from public.leads l where l.id::text = (storage.foldername(name))[1])
  );
create policy "berkas konsumen: dibaca sesuai akses berkas"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'customer-documents'
    and exists (select 1 from public.customer_documents d where d.path = name)
  );

create or replace function private.customer_document_label(p_kind public.customer_document_kind)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_kind
    when 'ktp' then 'KTP'
    when 'ktp_pasangan' then 'KTP pasangan'
    when 'kk' then 'Kartu keluarga'
    when 'surat_nikah' then 'Surat nikah'
    when 'npwp' then 'NPWP'
    when 'slip_gaji' then 'Slip gaji'
    when 'sk_kerja' then 'Surat keterangan kerja'
    when 'rekening_koran' then 'Rekening koran'
    when 'izin_usaha' then 'Izin usaha'
    else 'Berkas lain'
  end
$$;

create or replace function public.add_customer_document(  p_lead uuid,
  p_kind public.customer_document_kind,
  p_path text,
  p_mime text,
  p_size integer,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_lead public.leads%rowtype;
  v_id uuid;
begin
  if v_user is null or not private.has_role('owner', 'admin', 'marketing_manager', 'marketing') then
    raise exception 'Akun ini tidak bisa mengunggah berkas konsumen.' using errcode = '42501';
  end if;
  select * into v_lead from public.leads
  where id = p_lead and deleted_at is null and merged_into_id is null;
  if v_lead.id is null or not (
    v_lead.owner_id = v_user or private.has_role('owner', 'admin', 'marketing_manager')
  ) then
    raise exception 'Lead tidak ditemukan atau bukan milik Anda.' using errcode = '42501';
  end if;
  if p_path is null or p_path not like p_lead::text || '/%' then
    raise exception 'Berkas tidak dikenal. Unggah ulang.' using errcode = '22023';
  end if;
  if p_kind = 'lainnya' and coalesce(btrim(p_note), '') = '' then
    raise exception 'Tulis nama berkas untuk jenis lainnya.' using errcode = '22023';
  end if;
  insert into public.customer_documents (lead_id, kind, note, path, mime_type, size_bytes, created_by)
  values (p_lead, p_kind, nullif(btrim(p_note), ''), p_path, p_mime, p_size, v_user)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.review_customer_document(
  p_document uuid,
  p_valid boolean,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_doc public.customer_documents%rowtype;
  v_lead public.leads%rowtype;
begin
  if v_user is null or not private.has_role('owner', 'admin', 'marketing_manager', 'finance', 'finance_manager') then
    raise exception 'Hanya manajer marketing atau keuangan yang bisa memeriksa berkas.' using errcode = '42501';
  end if;
  select * into v_doc from public.customer_documents
  where id = p_document and deleted_at is null for update;
  if v_doc.id is null then
    raise exception 'Berkas tidak ditemukan.' using errcode = '22023';
  end if;
  if not p_valid and coalesce(btrim(p_note), '') = '' then
    raise exception 'Tulis alasan penolakan.' using errcode = '22023';
  end if;
  update public.customer_documents
  set status = case when p_valid then 'valid'::public.customer_document_status else 'ditolak' end,
      review_note = case when p_valid then null else btrim(p_note) end,
      reviewed_by = v_user,
      reviewed_at = now()
  where id = p_document;
  if not p_valid then
    select * into v_lead from public.leads where id = v_doc.lead_id;
    insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
    select distinct u, 'berkas_konsumen_ditolak'::public.notification_kind, 'Berkas konsumen ditolak',
      private.customer_document_label(v_doc.kind) || ' ' || v_lead.full_name || ': ' || btrim(p_note),
      '/portal/crm/' || v_doc.lead_id,
      'berkas-ditolak-' || v_doc.id || '-' || extract(epoch from now())::bigint
    from unnest(array[v_doc.created_by, v_lead.owner_id]) u
    where u is not null and u <> v_user
    on conflict (user_id, dedupe_key) do nothing;
  end if;
end;
$$;

create or replace function public.remove_customer_document(p_document uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_doc public.customer_documents%rowtype;
begin
  select * into v_doc from public.customer_documents
  where id = p_document and deleted_at is null for update;
  if v_doc.id is null then
    raise exception 'Berkas tidak ditemukan.' using errcode = '22023';
  end if;
  if not (
    private.has_role('owner', 'admin', 'marketing_manager')
    or (v_doc.created_by = v_user and v_doc.status <> 'valid')
  ) then
    raise exception 'Berkas yang sudah valid hanya bisa dihapus manajer.' using errcode = '42501';
  end if;
  update public.customer_documents set deleted_at = now() where id = p_document;
end;
$$;

create or replace function private.move_merged_lead_documents()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.customer_documents set lead_id = new.merged_into_id where lead_id = new.id;
  return null;
end;
$$;

create trigger move_documents_on_merge
  after update of merged_into_id on public.leads
  for each row when (old.merged_into_id is null and new.merged_into_id is not null)
  execute function private.move_merged_lead_documents();

revoke execute on function public.add_customer_document(uuid, public.customer_document_kind, text, text, integer, text) from public, anon;
grant execute on function public.add_customer_document(uuid, public.customer_document_kind, text, text, integer, text) to authenticated;
revoke execute on function public.review_customer_document(uuid, boolean, text) from public, anon;
grant execute on function public.review_customer_document(uuid, boolean, text) to authenticated;
revoke execute on function public.remove_customer_document(uuid) from public, anon;
grant execute on function public.remove_customer_document(uuid) to authenticated;
revoke all on function private.move_merged_lead_documents() from public, anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'customer_documents'
  ) then
    alter publication supabase_realtime add table public.customer_documents;
  end if;
end;
$$;