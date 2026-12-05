create table public.sales_settings (
  id boolean primary key default true check (id),
  spr_terms text check (spr_terms is null or char_length(spr_terms) <= 6000),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);
insert into public.sales_settings default values;

create table public.deal_buyers (
  deal_id uuid primary key references public.deals (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  nik text not null check (nik ~ '^\d{16}$'),
  birth_place text check (birth_place is null or char_length(birth_place) <= 80),
  birth_date date,
  address text not null check (char_length(address) between 5 and 300),
  occupation text check (occupation is null or char_length(occupation) <= 80),
  phone text not null,
  email text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);

create sequence public.spr_number_seq;

alter table public.deals
  add column spr_status public.spr_status not null default 'draf',
  add column spr_number text unique,
  add column spr_approved_at timestamptz,
  add column spr_signed_path text,
  add column spr_meterai_serial text check (spr_meterai_serial is null or char_length(spr_meterai_serial) between 5 and 60),
  add column spr_signed_at timestamptz,
  add column spr_signed_by uuid references public.profiles (id);

create table public.spr_requests (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals (id) on delete cascade,
  requested_by uuid not null references public.profiles (id),
  status public.request_status not null default 'menunggu',
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index spr_requests_open on public.spr_requests (deal_id) where status = 'menunggu';

create trigger set_updated_at before update on public.sales_settings
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.deal_buyers
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.spr_requests
  for each row execute function private.set_updated_at();
create trigger normalize_phone before insert or update of phone on public.deal_buyers
  for each row execute function private.normalize_profile_phone();
create trigger audit after insert or update or delete on public.sales_settings
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.deal_buyers
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.spr_requests
  for each row execute function private.audit_row();

alter table public.sales_settings enable row level security;
alter table public.deal_buyers enable row level security;
alter table public.spr_requests enable row level security;
revoke all on public.sales_settings, public.deal_buyers, public.spr_requests from anon, authenticated;
grant select on public.sales_settings, public.deal_buyers, public.spr_requests to authenticated;
grant update (spr_terms, updated_by) on public.sales_settings to authenticated;
grant all on public.sales_settings, public.deal_buyers, public.spr_requests to service_role;

create policy "pengaturan penjualan: dibaca staf"
  on public.sales_settings for select to authenticated
  using (private.is_staff());
create policy "pengaturan penjualan: diubah owner"
  on public.sales_settings for update to authenticated
  using (private.has_role('owner')) with check (private.has_role('owner'));
create policy "data pembeli: mengikuti akses booking"
  on public.deal_buyers for select to authenticated
  using (exists (select 1 from public.deals d where d.id = deal_buyers.deal_id));
create policy "pengajuan SPR: mengikuti akses booking atau penyetuju"
  on public.spr_requests for select to authenticated
  using (
    exists (select 1 from public.deals d where d.id = spr_requests.deal_id)
    or exists (
      select 1 from public.approval_tasks t
      where t.doc_type = 'spr' and t.doc_id = spr_requests.id
        and (select auth.uid()) = any (t.assignee_ids)
    )
  );

insert into public.approval_settings (doc_type) values ('spr') on conflict do nothing;
insert into public.approval_flow_steps (doc_type, step_order, kind, label)
values ('spr', 1, 'atasan', 'Atasan marketing')
on conflict do nothing;

create or replace function private.spr_content(p_request uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'request_id', r.id, 'deal_code', d.code, 'unit', u.code, 'project', p.name,
    'buyer_name', b.full_name, 'buyer_nik', b.nik, 'buyer_address', b.address,
    'final_price', d.final_price, 'booking_fee', d.booking_fee, 'payment_method', d.payment_method,
    'terms_hash', private.sha256_hex(coalesce(s.spr_terms, ''))
  )::text
  from public.spr_requests r
  join public.deals d on d.id = r.deal_id
  join public.units u on u.id = d.unit_id
  join public.projects p on p.id = d.project_id
  left join public.deal_buyers b on b.deal_id = d.id
  cross join public.sales_settings s
  where r.id = p_request and s.id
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
    when 'spr' then private.spr_content(p_doc_id)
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
  elsif v_stamp.doc_type = 'spr' then
    select 'Surat Pemesanan Rumah ' || coalesce(d.spr_number, d.code) || ', unit ' || u.code
    into v_label
    from public.spr_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = d.unit_id
    where r.id = v_stamp.doc_id;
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

create or replace function public.request_spr(
  p_deal uuid,
  p_full_name text,
  p_nik text,
  p_address text,
  p_birth_place text default null,
  p_birth_date date default null,
  p_occupation text default null,
  p_email text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_deal public.deals%rowtype;
  v_phone text;
  v_request uuid;
begin
  select * into v_deal from public.deals where id = p_deal for update;
  if v_deal.id is null or not (
    v_deal.marketing_id = v_user or private.has_role('owner', 'admin', 'marketing_manager')
  ) then
    raise exception 'Booking tidak ditemukan atau bukan milik Anda.' using errcode = '42501';
  end if;
  if v_deal.status <> 'booking' or v_deal.booking_fee_status <> 'terverifikasi' then
    raise exception 'SPR dibuat setelah booking fee diterima keuangan.' using errcode = '22023';
  end if;
  if v_deal.spr_status not in ('draf', 'ditolak') then
    raise exception 'SPR sudah diajukan atau disetujui.' using errcode = '22023';
  end if;
  if coalesce(btrim((select spr_terms from public.sales_settings where id)), '') = '' then
    raise exception 'Owner belum mengisi syarat SPR. Hubungi owner.' using errcode = '22023';
  end if;
  if coalesce(btrim(p_nik), '') !~ '^\d{16}$' then
    raise exception 'NIK harus 16 angka.' using errcode = '22023';
  end if;
  select phone into v_phone from public.leads where id = v_deal.lead_id;
  insert into public.deal_buyers (
    deal_id, full_name, nik, birth_place, birth_date, address, occupation, phone, email, updated_by
  ) values (
    p_deal, btrim(p_full_name), btrim(p_nik), nullif(btrim(coalesce(p_birth_place, '')), ''), p_birth_date,
    btrim(p_address), nullif(btrim(coalesce(p_occupation, '')), ''), v_phone,
    nullif(lower(btrim(coalesce(p_email, ''))), ''), v_user
  )
  on conflict (deal_id) do update
  set full_name = excluded.full_name, nik = excluded.nik, birth_place = excluded.birth_place,
      birth_date = excluded.birth_date, address = excluded.address, occupation = excluded.occupation,
      email = excluded.email, updated_by = v_user;
  insert into public.spr_requests (deal_id, requested_by)
  values (p_deal, coalesce(v_deal.marketing_id, v_user))
  returning id into v_request;
  update public.deals set spr_status = 'menunggu_persetujuan' where id = p_deal;
  perform private.approval_advance('spr', v_request, coalesce(v_deal.marketing_id, v_user), v_deal.final_price);
  return v_request;
end;
$$;

create or replace function public.decide_spr(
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
  v_request public.spr_requests;
  v_deal public.deals;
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

  select * into v_request from public.spr_requests where id = p_id for update;
  if v_request.id is null then
    raise exception 'Pengajuan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_request.status <> 'menunggu' then
    raise exception 'Pengajuan ini sudah diputuskan.' using errcode = '22023';
  end if;
  if v_request.requested_by = p_actor then
    raise exception 'Pengajuan sendiri tidak bisa diputuskan sendiri.' using errcode = '42501';
  end if;
  select * into v_deal from public.deals where id = v_request.deal_id for update;

  select exists (
    select 1 from public.user_roles r where r.user_id = p_actor and r.role = 'owner'
  ) and private.person_active(p_actor) into v_is_owner;

  v_task := private.approval_current_task('spr', p_id);
  if v_task.id is null then
    perform private.approval_advance('spr', p_id, v_request.requested_by, v_deal.final_price);
    v_task := private.approval_current_task('spr', p_id);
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

  v_hash := private.sha256_hex(private.document_content('spr', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'spr', p_id, v_request.requested_by, p_decision, p_actor,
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
    v_next := private.approval_advance('spr', p_id, v_request.requested_by, v_deal.final_price);
    if v_next is not null then
      return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', false);
    end if;
  end if;

  if p_decision = 'disetujui' then
    update public.deals
    set spr_status = 'disetujui', spr_approved_at = v_now, status = 'spr',
        spr_number = coalesce(spr_number, 'SPR/KIS/' || to_char(v_now at time zone 'Asia/Jakarta', 'YYYY/MM') || '/'
          || lpad(nextval('public.spr_number_seq')::text, 4, '0'))
    where id = v_deal.id;
  else
    update public.deals set spr_status = 'ditolak' where id = v_deal.id;
  end if;
  update public.spr_requests
  set status = p_decision::text::public.request_status, decided_by = p_actor, decided_at = v_now,
      decision_note = v_note
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'spr' and doc_id = p_id and status = 'menunggu';

  return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', true);
end;
$$;

create or replace function public.record_spr_signed(p_deal uuid, p_path text, p_meterai_serial text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deal public.deals%rowtype;
  v_serial text := upper(btrim(coalesce(p_meterai_serial, '')));
begin
  select * into v_deal from public.deals where id = p_deal for update;
  if v_deal.id is null or not (
    v_deal.marketing_id = auth.uid() or private.has_role('owner', 'admin', 'marketing_manager', 'finance')
  ) then
    raise exception 'Booking tidak ditemukan atau bukan milik Anda.' using errcode = '42501';
  end if;
  if v_deal.spr_status <> 'disetujui' then
    raise exception 'SPR harus disetujui dulu sebelum diunggah versi bertanda tangan.' using errcode = '22023';
  end if;
  if char_length(v_serial) < 5 or char_length(v_serial) > 60 then
    raise exception 'Isi nomor seri e-Meterai.' using errcode = '22023';
  end if;
  if p_path is null or split_part(p_path, '/', 1) <> p_deal::text or p_path not like '%/spr-%'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'sales-documents' and o.name = p_path) then
    raise exception 'Unggah PDF SPR bertanda tangan dulu.' using errcode = '22023';
  end if;
  update public.deals
  set spr_status = 'ditandatangani', spr_signed_path = p_path, spr_meterai_serial = v_serial,
      spr_signed_at = now(), spr_signed_by = auth.uid()
  where id = p_deal;
  insert into public.lead_activities (lead_id, actor_id, type, body, meta)
  values (
    v_deal.lead_id, auth.uid(), 'dokumen', 'SPR ' || coalesce(v_deal.spr_number, v_deal.code) || ' ditandatangani dan bermeterai.',
    jsonb_build_object('deal_id', p_deal, 'meterai', v_serial)
  );
end;
$$;

create or replace function public.spr_request_details(p_ids uuid[])
returns table (
  id uuid,
  deal_id uuid,
  deal_code text,
  unit_code text,
  project_name text,
  buyer_name text,
  buyer_nik text,
  final_price bigint,
  booking_fee bigint,
  payment_method public.payment_method,
  requested_by_name text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, d.id, d.code, u.code, p.name, b.full_name, b.nik, d.final_price, d.booking_fee,
    d.payment_method, m.full_name, r.created_at
  from public.spr_requests r
  join public.deals d on d.id = r.deal_id
  join public.units u on u.id = d.unit_id
  join public.projects p on p.id = d.project_id
  left join public.deal_buyers b on b.deal_id = d.id
  left join public.profiles m on m.id = r.requested_by
  where r.id = any (p_ids)
    and (
      private.has_role('owner')
      or r.requested_by = (select auth.uid())
      or exists (
        select 1 from public.approval_tasks t
        where t.doc_type = 'spr' and t.doc_id = r.id and (select auth.uid()) = any (t.assignee_ids)
      )
    )
$$;

revoke execute on function public.spr_request_details(uuid[]) from public, anon;
grant execute on function public.spr_request_details(uuid[]) to authenticated;

revoke execute on function private.spr_content(uuid) from public, anon, authenticated;
revoke execute on function public.request_spr(uuid, text, text, text, text, date, text, text) from public, anon;
grant execute on function public.request_spr(uuid, text, text, text, text, date, text, text) to authenticated;
revoke all on function public.decide_spr(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) from public, anon, authenticated;
grant execute on function public.decide_spr(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) to service_role;
revoke execute on function public.record_spr_signed(uuid, text, text) from public, anon;
grant execute on function public.record_spr_signed(uuid, text, text) to authenticated;

do $$
declare
  v_table text;
begin
  foreach v_table in array array['deal_buyers', 'spr_requests', 'sales_settings'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;
