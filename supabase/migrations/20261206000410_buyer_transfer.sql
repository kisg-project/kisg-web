alter table public.sales_settings
  add column name_transfer_fee bigint check (name_transfer_fee is null or name_transfer_fee >= 0);
grant update (name_transfer_fee) on public.sales_settings to authenticated;

alter table public.spr_requests
  add column superseded_at timestamptz,
  add column superseded_number text,
  add column superseded_content text;
alter table public.ppjb_requests
  add column superseded_at timestamptz,
  add column superseded_number text,
  add column superseded_content text;

create table public.buyer_transfer_requests (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals (id) on delete cascade,
  requested_by uuid not null references public.profiles (id),
  old_buyer jsonb not null,
  full_name text not null check (char_length(full_name) between 2 and 120),
  nik text not null check (nik ~ '^\d{16}$'),
  birth_place text check (birth_place is null or char_length(birth_place) <= 80),
  birth_date date,
  address text not null check (char_length(address) between 5 and 300),
  occupation text check (occupation is null or char_length(occupation) <= 80),
  phone text not null check (phone ~ '^\+62[0-9]{8,12}$'),
  email text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  reason text not null check (char_length(reason) between 10 and 500),
  fee_amount bigint not null default 0 check (fee_amount >= 0),
  fee_proof_path text,
  old_documents jsonb,
  status public.request_status not null default 'menunggu',
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index buyer_transfer_requests_open on public.buyer_transfer_requests (deal_id) where status = 'menunggu';

create trigger set_updated_at before update on public.buyer_transfer_requests
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.buyer_transfer_requests
  for each row execute function private.audit_row();

alter table public.buyer_transfer_requests enable row level security;
revoke all on public.buyer_transfer_requests from anon, authenticated;
grant select on public.buyer_transfer_requests to authenticated;
grant all on public.buyer_transfer_requests to service_role;

create policy "alih nama: mengikuti akses booking atau penyetuju"
  on public.buyer_transfer_requests for select to authenticated
  using (
    exists (select 1 from public.deals d where d.id = buyer_transfer_requests.deal_id)
    or exists (
      select 1 from public.approval_tasks t
      where t.doc_type = 'alih_nama' and t.doc_id = buyer_transfer_requests.id
        and (select auth.uid()) = any (t.assignee_ids)
    )
  );

insert into public.approval_settings (doc_type) values ('alih_nama') on conflict do nothing;
insert into public.approval_flow_steps (doc_type, step_order, kind, label)
values ('alih_nama', 1, 'atasan', 'Atasan marketing')
on conflict do nothing;

create or replace function private.buyer_transfer_content(p_request uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'request_id', r.id, 'deal_code', d.code, 'unit', u.code,
    'old_buyer_name', r.old_buyer ->> 'full_name', 'old_buyer_nik', r.old_buyer ->> 'nik',
    'buyer_name', r.full_name, 'buyer_nik', r.nik, 'buyer_address', r.address, 'buyer_phone', r.phone,
    'reason', r.reason, 'fee_amount', r.fee_amount
  )::text
  from public.buyer_transfer_requests r
  join public.deals d on d.id = r.deal_id
  join public.units u on u.id = d.unit_id
  where r.id = p_request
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

create or replace function public.request_buyer_transfer(
  p_deal uuid,
  p_full_name text,
  p_nik text,
  p_address text,
  p_phone text,
  p_reason text,
  p_birth_place text default null,
  p_birth_date date default null,
  p_occupation text default null,
  p_email text default null,
  p_fee_path text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_deal public.deals%rowtype;
  v_buyer public.deal_buyers%rowtype;
  v_fee bigint;
  v_nik text := btrim(coalesce(p_nik, ''));
  v_reason text := btrim(coalesce(p_reason, ''));
  v_request uuid;
begin
  select * into v_deal from public.deals where id = p_deal for update;
  if v_deal.id is null or not (
    v_deal.marketing_id = v_user or private.has_role('owner', 'admin', 'marketing_manager')
  ) then
    raise exception 'Booking tidak ditemukan atau bukan milik Anda.' using errcode = '42501';
  end if;
  if v_deal.status not in ('spr', 'ppjb') or v_deal.spr_status not in ('disetujui', 'ditandatangani') then
    raise exception 'Alih nama hanya untuk booking yang SPR-nya sudah disetujui dan belum akad.' using errcode = '22023';
  end if;
  if exists (select 1 from public.ppjb_requests r where r.deal_id = p_deal and r.status = 'menunggu')
     or exists (select 1 from public.cancellation_requests r where r.deal_id = p_deal and r.status = 'menunggu')
     or exists (select 1 from public.transfer_requests r where r.deal_id = p_deal and r.status = 'menunggu') then
    raise exception 'Masih ada pengajuan lain yang menunggu di booking ini.' using errcode = '22023';
  end if;
  select name_transfer_fee into v_fee from public.sales_settings where id;
  if v_fee is null then
    raise exception 'Owner belum mengatur biaya alih nama. Hubungi owner.' using errcode = '22023';
  end if;
  if v_nik !~ '^\d{16}$' then
    raise exception 'NIK harus 16 angka.' using errcode = '22023';
  end if;
  select * into v_buyer from public.deal_buyers where deal_id = p_deal;
  if v_buyer.deal_id is null then
    raise exception 'Data pembeli SPR belum ada.' using errcode = '22023';
  end if;
  if v_buyer.nik = v_nik then
    raise exception 'Pembeli baru sama dengan pembeli sekarang.' using errcode = '22023';
  end if;
  if char_length(v_reason) < 10 or char_length(v_reason) > 500 then
    raise exception 'Tulis alasan alih nama, minimal 10 huruf.' using errcode = '22023';
  end if;
  if v_fee > 0 and (
    p_fee_path is null or split_part(p_fee_path, '/', 1) <> p_deal::text or p_fee_path not like '%/alih_nama-%'
    or not exists (select 1 from storage.objects o where o.bucket_id = 'sales-documents' and o.name = p_fee_path)
  ) then
    raise exception 'Unggah bukti transfer biaya alih nama dulu.' using errcode = '22023';
  end if;
  insert into public.buyer_transfer_requests (
    deal_id, requested_by, old_buyer, full_name, nik, birth_place, birth_date, address, occupation,
    phone, email, reason, fee_amount, fee_proof_path
  ) values (
    p_deal, coalesce(v_deal.marketing_id, v_user),
    jsonb_build_object(
      'full_name', v_buyer.full_name, 'nik', v_buyer.nik, 'birth_place', v_buyer.birth_place,
      'birth_date', v_buyer.birth_date, 'address', v_buyer.address, 'occupation', v_buyer.occupation,
      'phone', v_buyer.phone, 'email', v_buyer.email
    ),
    btrim(p_full_name), v_nik, nullif(btrim(coalesce(p_birth_place, '')), ''), p_birth_date, btrim(p_address),
    nullif(btrim(coalesce(p_occupation, '')), ''), btrim(p_phone), nullif(lower(btrim(coalesce(p_email, ''))), ''),
    v_reason, v_fee, case when v_fee > 0 then p_fee_path end
  )
  returning id into v_request;
  perform private.approval_advance('alih_nama', v_request, coalesce(v_deal.marketing_id, v_user), v_fee);
  return v_request;
exception
  when unique_violation then
    raise exception 'Alih nama booking ini masih menunggu persetujuan.' using errcode = '22023';
end;
$$;

create or replace function private.apply_buyer_transfer(p_request uuid, p_actor uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.buyer_transfer_requests%rowtype;
  v_deal public.deals%rowtype;
  v_now timestamptz := now();
begin
  select * into v_request from public.buyer_transfer_requests where id = p_request for update;
  select * into v_deal from public.deals where id = v_request.deal_id for update;
  if v_deal.status not in ('spr', 'ppjb') then
    raise exception 'Booking ini sudah berubah. Tolak pengajuan alih nama ini.' using errcode = '22023';
  end if;
  if exists (select 1 from public.ppjb_requests r where r.deal_id = v_deal.id and r.status = 'menunggu') then
    raise exception 'Masih ada pengajuan PPJB yang menunggu. Putuskan dulu.' using errcode = '22023';
  end if;
  update public.spr_requests r
  set superseded_content = private.document_content('spr', r.id),
      superseded_number = v_deal.spr_number,
      superseded_at = v_now
  where r.deal_id = v_deal.id and r.status <> 'menunggu' and r.superseded_at is null;
  update public.ppjb_requests r
  set superseded_content = private.document_content('ppjb', r.id),
      superseded_number = v_deal.ppjb_number,
      superseded_at = v_now
  where r.deal_id = v_deal.id and r.status <> 'menunggu' and r.superseded_at is null;
  update public.buyer_transfer_requests
  set old_documents = jsonb_build_object(
    'spr_number', v_deal.spr_number, 'spr_signed_path', v_deal.spr_signed_path,
    'ppjb_number', v_deal.ppjb_number, 'ppjb_signed_path', v_deal.ppjb_signed_path
  )
  where id = p_request;
  update public.deal_buyers
  set full_name = v_request.full_name, nik = v_request.nik, birth_place = v_request.birth_place,
      birth_date = v_request.birth_date, address = v_request.address, occupation = v_request.occupation,
      phone = v_request.phone, email = v_request.email, updated_by = p_actor
  where deal_id = v_deal.id;
  update public.deals
  set status = 'booking', spr_status = 'draf', spr_number = null, spr_approved_at = null,
      spr_signed_path = null, spr_meterai_serial = null, spr_signed_at = null, spr_signed_by = null,
      ppjb_status = 'draf', ppjb_number = null, ppjb_approved_at = null, ppjb_signed_path = null,
      ppjb_meterai_serial = null, ppjb_signed_at = null, ppjb_signed_by = null
  where id = v_deal.id;
  update public.customer_documents
  set status = 'ditolak', review_note = 'Pembeli dialihkan. Unggah berkas pembeli baru.',
      reviewed_by = p_actor, reviewed_at = v_now
  where lead_id = v_deal.lead_id and deleted_at is null and status <> 'ditolak';
  insert into public.lead_activities (lead_id, actor_id, type, body, meta)
  values (
    v_deal.lead_id, p_actor, 'dokumen',
    'Alih nama ' || v_deal.code || ' dari ' || coalesce(v_request.old_buyer ->> 'full_name', '-') || ' ke '
      || v_request.full_name || '. SPR dan PPJB dibuat ulang.',
    jsonb_build_object('deal_id', v_deal.id, 'buyer_transfer_request_id', p_request)
  );
end;
$$;

create or replace function public.decide_buyer_transfer(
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
  v_request public.buyer_transfer_requests;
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

  select * into v_request from public.buyer_transfer_requests where id = p_id for update;
  if v_request.id is null then
    raise exception 'Pengajuan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_request.status <> 'menunggu' then
    raise exception 'Pengajuan ini sudah diputuskan.' using errcode = '22023';
  end if;
  if v_request.requested_by = p_actor then
    raise exception 'Pengajuan sendiri tidak bisa diputuskan sendiri.' using errcode = '42501';
  end if;

  select exists (
    select 1 from public.user_roles r where r.user_id = p_actor and r.role = 'owner'
  ) and private.person_active(p_actor) into v_is_owner;

  v_task := private.approval_current_task('alih_nama', p_id);
  if v_task.id is null then
    perform private.approval_advance('alih_nama', p_id, v_request.requested_by, v_request.fee_amount);
    v_task := private.approval_current_task('alih_nama', p_id);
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

  v_hash := private.sha256_hex(private.document_content('alih_nama', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'alih_nama', p_id, v_request.requested_by, p_decision, p_actor,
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
    v_next := private.approval_advance('alih_nama', p_id, v_request.requested_by, v_request.fee_amount);
    if v_next is not null then
      return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', false);
    end if;
  end if;

  if p_decision = 'disetujui' then
    perform private.apply_buyer_transfer(p_id, p_actor);
  end if;
  update public.buyer_transfer_requests
  set status = p_decision::text::public.request_status, decided_by = p_actor, decided_at = v_now,
      decision_note = v_note
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'alih_nama' and doc_id = p_id and status = 'menunggu';

  return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', true);
end;
$$;

create or replace function public.buyer_transfer_request_details(p_ids uuid[])
returns table (
  id uuid,
  deal_id uuid,
  deal_code text,
  unit_code text,
  project_name text,
  old_buyer_name text,
  buyer_name text,
  buyer_nik text,
  buyer_phone text,
  reason text,
  fee_amount bigint,
  has_fee_proof boolean,
  requested_by_name text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, d.id, d.code, u.code, p.name, r.old_buyer ->> 'full_name', r.full_name, r.nik, r.phone,
    r.reason, r.fee_amount, r.fee_proof_path is not null, m.full_name, r.created_at
  from public.buyer_transfer_requests r
  join public.deals d on d.id = r.deal_id
  join public.units u on u.id = d.unit_id
  join public.projects p on p.id = d.project_id
  left join public.profiles m on m.id = r.requested_by
  where r.id = any (p_ids)
    and (
      private.has_role('owner')
      or r.requested_by = (select auth.uid())
      or exists (
        select 1 from public.approval_tasks t
        where t.doc_type = 'alih_nama' and t.doc_id = r.id and (select auth.uid()) = any (t.assignee_ids)
      )
    )
$$;

revoke execute on function private.buyer_transfer_content(uuid) from public, anon, authenticated;
revoke all on function private.apply_buyer_transfer(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.buyer_transfer_request_details(uuid[]) from public, anon;
grant execute on function public.buyer_transfer_request_details(uuid[]) to authenticated;
revoke execute on function public.request_buyer_transfer(uuid, text, text, text, text, text, text, date, text, text, text) from public, anon;
grant execute on function public.request_buyer_transfer(uuid, text, text, text, text, text, text, date, text, text, text) to authenticated;
revoke all on function public.decide_buyer_transfer(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) from public, anon, authenticated;
grant execute on function public.decide_buyer_transfer(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) to service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'buyer_transfer_requests'
  ) then
    alter publication supabase_realtime add table public.buyer_transfer_requests;
  end if;
end;
$$;
