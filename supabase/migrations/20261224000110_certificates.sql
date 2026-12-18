create table public.certificate_types (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 80),
  issuer text check (issuer is null or char_length(issuer) between 2 and 80),
  valid_months smallint check (valid_months is null or valid_months between 1 and 120),
  description text check (description is null or char_length(description) between 1 and 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  deleted_at timestamptz
);
create unique index certificate_types_name_idx on public.certificate_types (lower(name))
  where deleted_at is null;

create table public.position_certificates (
  position_id uuid not null references public.positions (id) on delete cascade,
  certificate_type_id uuid not null references public.certificate_types (id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  primary key (position_id, certificate_type_id)
);
create index position_certificates_type_idx on public.position_certificates (certificate_type_id);

alter table public.employee_documents
  add column certificate_type_id uuid references public.certificate_types (id);
alter table public.employee_documents
  add constraint employee_documents_certificate
  check (certificate_type_id is null or kind = 'sertifikat');
create index employee_documents_certificate_idx
  on public.employee_documents (user_id, certificate_type_id)
  where deleted_at is null and certificate_type_id is not null;

create trigger set_updated_at before update on public.certificate_types
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.certificate_types
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.position_certificates
  for each row execute function private.audit_row();

alter table public.certificate_types enable row level security;
alter table public.position_certificates enable row level security;
revoke all on public.certificate_types, public.position_certificates from anon, authenticated;
grant select on public.certificate_types, public.position_certificates to authenticated;
grant all on public.certificate_types, public.position_certificates to service_role;

create policy "jenis sertifikat: dibaca karyawan" on public.certificate_types
  for select to authenticated
  using (deleted_at is null);
create policy "sertifikat wajib: dibaca karyawan" on public.position_certificates
  for select to authenticated
  using (true);

create or replace function private.require_certificate_manager()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.is_hr() then
    raise exception 'Hanya owner dan HR yang bisa mengatur sertifikat.' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.save_certificate_type(
  p_name text,
  p_issuer text default null,
  p_valid_months integer default null,
  p_description text default null,
  p_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_id uuid;
begin
  perform private.require_certificate_manager();
  if char_length(v_name) not between 3 and 80 then
    raise exception 'Isi nama sertifikat 3 sampai 80 karakter.' using errcode = '22023';
  end if;
  if p_valid_months is not null and p_valid_months not between 1 and 120 then
    raise exception 'Masa berlaku antara 1 dan 120 bulan.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.certificate_types
    where lower(name) = lower(v_name) and deleted_at is null and id is distinct from p_id
  ) then
    raise exception 'Nama sertifikat sudah dipakai.' using errcode = '23505';
  end if;
  if p_id is null then
    insert into public.certificate_types (name, issuer, valid_months, description, created_by)
    values (v_name, nullif(btrim(p_issuer), ''), p_valid_months, nullif(btrim(p_description), ''), auth.uid())
    returning id into v_id;
    return v_id;
  end if;
  update public.certificate_types
  set name = v_name,
      issuer = nullif(btrim(p_issuer), ''),
      valid_months = p_valid_months,
      description = nullif(btrim(p_description), '')
  where id = p_id and deleted_at is null
  returning id into v_id;
  if v_id is null then
    raise exception 'Jenis sertifikat tidak ditemukan.' using errcode = '22023';
  end if;
  return v_id;
end;
$$;

create or replace function public.remove_certificate_type(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_certificate_manager();
  update public.certificate_types set deleted_at = now() where id = p_id and deleted_at is null;
  if not found then
    raise exception 'Jenis sertifikat tidak ditemukan.' using errcode = '22023';
  end if;
  delete from public.position_certificates where certificate_type_id = p_id;
end;
$$;

create or replace function public.set_position_certificates(p_position uuid, p_types uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_types uuid[] := coalesce(p_types, array[]::uuid[]);
begin
  perform private.require_certificate_manager();
  if not exists (select 1 from public.positions where id = p_position) then
    raise exception 'Jabatan tidak ditemukan.' using errcode = '22023';
  end if;
  if cardinality(v_types) > 20 then
    raise exception 'Paling banyak 20 sertifikat wajib per jabatan.' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(v_types) t(id)
    where not exists (
      select 1 from public.certificate_types c where c.id = t.id and c.deleted_at is null
    )
  ) then
    raise exception 'Jenis sertifikat tidak ditemukan.' using errcode = '22023';
  end if;
  delete from public.position_certificates
  where position_id = p_position and not (certificate_type_id = any (v_types));
  insert into public.position_certificates (position_id, certificate_type_id, created_by)
  select p_position, t.id, auth.uid() from (select distinct unnest(v_types) as id) t
  on conflict do nothing;
end;
$$;

create or replace function private.certificate_expiry(
  p_type uuid,
  p_issued_on date,
  p_expires_on date
)
returns date
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_months smallint;
begin
  if p_expires_on is not null then
    return p_expires_on;
  end if;
  select valid_months into v_months from public.certificate_types where id = p_type;
  if v_months is null then
    return null;
  end if;
  if p_issued_on is null then
    raise exception 'Isi tanggal terbit atau tanggal berlaku sertifikat.' using errcode = '22023';
  end if;
  return (p_issued_on + make_interval(months => v_months))::date - 1;
end;
$$;

create or replace function private.require_certificate_type(p_type uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_type is null or not exists (
    select 1 from public.certificate_types where id = p_type and deleted_at is null
  ) then
    raise exception 'Pilih jenis sertifikat.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.add_employee_certificate(
  p_user uuid,
  p_type uuid,
  p_path text,
  p_mime text,
  p_size integer,
  p_number text default null,
  p_issued_on date default null,
  p_expires_on date default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform private.require_certificate_type(p_type);
  v_id := public.add_employee_document(
    p_user, 'sertifikat', p_path, p_mime, p_size, p_note, p_number, p_issued_on,
    private.certificate_expiry(p_type, p_issued_on, p_expires_on)
  );
  update public.employee_documents set certificate_type_id = p_type where id = v_id;
  return v_id;
end;
$$;

create or replace function public.update_employee_certificate(
  p_document uuid,
  p_type uuid,
  p_number text default null,
  p_issued_on date default null,
  p_expires_on date default null,
  p_note text default null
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
  if v_doc.kind <> 'sertifikat' then
    raise exception 'Dokumen ini bukan sertifikat.' using errcode = '22023';
  end if;
  perform private.require_certificate_type(p_type);
  perform public.update_employee_document(
    p_document, p_note, p_number, p_issued_on,
    private.certificate_expiry(p_type, p_issued_on, p_expires_on)
  );
  update public.employee_documents set certificate_type_id = p_type where id = p_document;
end;
$$;

create or replace function public.certificate_compliance(p_user uuid default null)
returns table (
  user_id uuid,
  full_name text,
  nip text,
  certificate_type_id uuid,
  type_name text,
  document_id uuid,
  expires_on date,
  status text
)
language sql
stable
security definer
set search_path = ''
as $$
  with required as (
    select distinct h.user_id, pc.certificate_type_id
    from public.position_holders h
    join public.position_certificates pc on pc.position_id = h.position_id
    join public.certificate_types ct on ct.id = pc.certificate_type_id and ct.deleted_at is null
    join public.profiles p on p.id = h.user_id and p.is_active and p.deleted_at is null
    where h.ended_at is null
      and (p_user is null or h.user_id = p_user)
      and (
        auth.uid() is null
        or private.is_hr()
        or h.user_id = auth.uid()
        or private.manages_employee(h.user_id)
      )
  ),
  best as (
    select distinct on (d.user_id, d.certificate_type_id)
      d.user_id, d.certificate_type_id, d.id, d.expires_on
    from public.employee_documents d
    where d.deleted_at is null and d.certificate_type_id is not null
      and d.user_id in (select r.user_id from required r)
    order by d.user_id, d.certificate_type_id, d.expires_on desc nulls first, d.created_at desc
  )
  select r.user_id, p.full_name, coalesce(e.nip, ''), r.certificate_type_id, ct.name, b.id, b.expires_on,
    case
      when b.id is null then 'belum_ada'
      when b.expires_on is null then 'berlaku'
      when b.expires_on < (now() at time zone 'Asia/Jakarta')::date then 'habis'
      when b.expires_on <= (now() at time zone 'Asia/Jakarta')::date + 60 then 'segera_habis'
      else 'berlaku'
    end
  from required r
  join public.profiles p on p.id = r.user_id
  join public.certificate_types ct on ct.id = r.certificate_type_id
  left join public.employee_profiles e on e.user_id = r.user_id
  left join best b on b.user_id = r.user_id and b.certificate_type_id = r.certificate_type_id
  order by p.full_name, ct.name
$$;

create or replace function public.certificate_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_count integer;
begin
  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  select target.user_id, 'sertifikat_berakhir',
    case when target.self
      then ct.name || ' Anda berlaku sampai ' || to_char(d.expires_on, 'DD-MM-YYYY')
      else ct.name || ' ' || p.full_name || ' berlaku sampai ' || to_char(d.expires_on, 'DD-MM-YYYY')
    end,
    'Perpanjang sertifikat lalu unggah yang terbaru.',
    case when target.self
      then '/portal/akun/data-karyawan'
      else '/portal/sertifikat?karyawan=' || d.user_id
    end,
    'sertifikat:' || d.id || ':' || stage.days
  from public.employee_documents d
  join public.certificate_types ct on ct.id = d.certificate_type_id
  join public.profiles p on p.id = d.user_id and p.is_active and p.deleted_at is null
  cross join lateral (
    select case when d.expires_on <= v_today + 14 then 14 else 60 end as days
  ) stage
  cross join lateral (
    select d.user_id, true as self
    union
    select e.manager_id, false
    from public.employee_profiles e
    join public.profiles mp on mp.id = e.manager_id
      and mp.is_active and mp.deleted_at is null and mp.activated_at is not null
    where e.user_id = d.user_id and e.manager_id is not null and e.manager_id <> d.user_id
    union
    select ur.user_id, false
    from public.user_roles ur
    join public.profiles rp on rp.id = ur.user_id
      and rp.is_active and rp.deleted_at is null and rp.activated_at is not null
    where ur.role in ('hr_manager', 'hr_staff') and ur.user_id <> d.user_id
  ) target
  where d.deleted_at is null
    and d.certificate_type_id is not null
    and d.expires_on between v_today and v_today + 60
    and not exists (
      select 1 from public.employee_documents n
      where n.user_id = d.user_id and n.certificate_type_id = d.certificate_type_id
        and n.deleted_at is null and n.id <> d.id
        and (n.expires_on is null or n.expires_on > d.expires_on)
    )
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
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
    and d.certificate_type_id is null
    and d.expires_on is not null
    and d.expires_on between v_today and v_today + v_days
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function private.require_certificate_manager() from public, anon, authenticated;
revoke all on function private.certificate_expiry(uuid, date, date) from public, anon, authenticated;
revoke all on function private.require_certificate_type(uuid) from public, anon, authenticated;
revoke all on function public.save_certificate_type(text, text, integer, text, uuid) from public, anon;
grant execute on function public.save_certificate_type(text, text, integer, text, uuid) to authenticated;
revoke all on function public.remove_certificate_type(uuid) from public, anon;
grant execute on function public.remove_certificate_type(uuid) to authenticated;
revoke all on function public.set_position_certificates(uuid, uuid[]) from public, anon;
grant execute on function public.set_position_certificates(uuid, uuid[]) to authenticated;
revoke all on function public.add_employee_certificate(uuid, uuid, text, text, integer, text, date, date, text)
  from public, anon;
grant execute on function public.add_employee_certificate(uuid, uuid, text, text, integer, text, date, date, text)
  to authenticated;
revoke all on function public.update_employee_certificate(uuid, uuid, text, date, date, text) from public, anon;
grant execute on function public.update_employee_certificate(uuid, uuid, text, date, date, text) to authenticated;
revoke all on function public.certificate_compliance(uuid) from public, anon;
grant execute on function public.certificate_compliance(uuid) to authenticated;
revoke all on function public.certificate_reminders() from public, anon, authenticated;
grant execute on function public.certificate_reminders() to service_role;

select cron.schedule('certificate-reminders', '15 1 * * *', $$select public.certificate_reminders()$$);

alter publication supabase_realtime add table public.certificate_types, public.position_certificates;
