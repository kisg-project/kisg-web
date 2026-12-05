create table public.transfer_requests (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals (id) on delete cascade,
  old_unit_id uuid not null references public.units (id),
  new_unit_id uuid not null references public.units (id),
  requested_by uuid not null references public.profiles (id),
  reason text not null check (char_length(reason) between 10 and 500),
  credit_amount bigint not null check (credit_amount >= 0),
  new_list_price bigint not null check (new_list_price > 0),
  discount bigint not null check (discount >= 0),
  status public.request_status not null default 'menunggu',
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  new_deal_id uuid references public.deals (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transfer_units_differ check (old_unit_id <> new_unit_id),
  constraint transfer_credit_fits check (credit_amount <= new_list_price - discount)
);
create unique index transfer_requests_open on public.transfer_requests (deal_id) where status = 'menunggu';

create trigger set_updated_at before update on public.transfer_requests
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.transfer_requests
  for each row execute function private.audit_row();

alter table public.transfer_requests enable row level security;
revoke all on public.transfer_requests from anon, authenticated;
grant select on public.transfer_requests to authenticated;
grant all on public.transfer_requests to service_role;

create policy "pindah unit: mengikuti akses booking atau penyetuju"
  on public.transfer_requests for select to authenticated
  using (
    exists (select 1 from public.deals d where d.id = transfer_requests.deal_id)
    or exists (
      select 1 from public.approval_tasks t
      where t.doc_type = 'pindah_unit' and t.doc_id = transfer_requests.id
        and (select auth.uid()) = any (t.assignee_ids)
    )
  );

insert into public.approval_settings (doc_type) values ('pindah_unit') on conflict do nothing;
insert into public.approval_flow_steps (doc_type, step_order, kind, label)
values ('pindah_unit', 1, 'atasan', 'Atasan marketing')
on conflict do nothing;

create or replace function private.transfer_content(p_request uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'request_id', r.id, 'deal_code', d.code, 'old_unit', u.code, 'new_unit', nu.code, 'reason', r.reason,
    'credit', r.credit_amount, 'new_list_price', r.new_list_price, 'discount', r.discount
  )::text
  from public.transfer_requests r
  join public.deals d on d.id = r.deal_id
  join public.units u on u.id = r.old_unit_id
  join public.units nu on nu.id = r.new_unit_id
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
    when 'spr' then private.spr_content(p_doc_id)
    when 'ppjb' then private.ppjb_content(p_doc_id)
    when 'pembatalan' then private.cancellation_content(p_doc_id)
    when 'pindah_unit' then private.transfer_content(p_doc_id)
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
  elsif v_stamp.doc_type = 'ppjb' then
    select 'Perjanjian Pengikatan Jual Beli ' || coalesce(d.ppjb_number, d.code) || ', unit ' || u.code
    into v_label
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


create or replace function public.request_unit_transfer(p_deal uuid, p_unit uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_deal public.deals%rowtype;
  v_unit public.units%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_credit bigint;
  v_request uuid;
begin
  select * into v_deal from public.deals where id = p_deal for update;
  if v_deal.id is null or not (
    v_deal.marketing_id = v_user or private.has_role('owner', 'admin', 'marketing_manager')
  ) then
    raise exception 'Booking tidak ditemukan atau bukan milik Anda.' using errcode = '42501';
  end if;
  if v_deal.status not in ('booking', 'spr', 'ppjb') or v_deal.booking_fee_status <> 'terverifikasi' then
    raise exception 'Pindah unit hanya untuk booking yang booking fee-nya diterima dan belum akad.' using errcode = '22023';
  end if;
  if exists (select 1 from public.cancellation_requests c where c.deal_id = p_deal and c.status = 'menunggu') then
    raise exception 'Booking ini sedang diajukan batal.' using errcode = '22023';
  end if;
  if char_length(v_reason) < 10 or char_length(v_reason) > 500 then
    raise exception 'Tulis alasan pindah unit, 10 sampai 500 huruf.' using errcode = '22023';
  end if;
  select * into v_unit from public.units where id = p_unit and deleted_at is null;
  if v_unit.id is null or v_unit.id = v_deal.unit_id or v_unit.status <> 'tersedia' then
    raise exception 'Pilih unit lain yang masih tersedia.' using errcode = '22023';
  end if;
  if v_unit.price is null or v_unit.price <= 0 then
    raise exception 'Harga unit tujuan belum diisi.' using errcode = '22023';
  end if;
  select v_deal.booking_fee + coalesce(sum(p.amount), 0) into v_credit
  from public.customer_payments p where p.deal_id = p_deal and p.status = 'diterima';
  if v_credit > v_unit.price - least(v_deal.discount, v_unit.price - 1) then
    raise exception 'Uang masuk melebihi harga unit tujuan. Ajukan pembatalan dengan refund.' using errcode = '22023';
  end if;
  insert into public.transfer_requests (
    deal_id, old_unit_id, new_unit_id, requested_by, reason, credit_amount, new_list_price, discount
  ) values (
    p_deal, v_deal.unit_id, p_unit, coalesce(v_deal.marketing_id, v_user), v_reason, v_credit,
    v_unit.price, least(v_deal.discount, v_unit.price - 1)
  )
  returning id into v_request;
  perform private.approval_advance('pindah_unit', v_request, coalesce(v_deal.marketing_id, v_user), v_unit.price);
  return v_request;
exception
  when unique_violation then
    raise exception 'Pindah unit booking ini sudah diajukan.' using errcode = '22023';
end;
$$;

create or replace function public.decide_unit_transfer(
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
  v_request public.transfer_requests;
  v_deal public.deals;
  v_unit public.units;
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
  v_new uuid;
  v_new_code text;
begin
  perform set_config('request.jwt.claim.sub', p_actor::text, true);
  if p_method = 'biometrik' and not exists (
    select 1 from public.webauthn_credentials
    where user_id = p_actor and credential_id = p_credential_id and revoked_at is null
  ) then
    raise exception 'Sidik jari tidak terdaftar untuk akun ini.' using errcode = '42501';
  end if;

  select * into v_request from public.transfer_requests where id = p_id for update;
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

  v_task := private.approval_current_task('pindah_unit', p_id);
  if v_task.id is null then
    perform private.approval_advance('pindah_unit', p_id, v_request.requested_by, v_request.new_list_price);
    v_task := private.approval_current_task('pindah_unit', p_id);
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

  v_hash := private.sha256_hex(private.document_content('pindah_unit', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'pindah_unit', p_id, v_request.requested_by, p_decision, p_actor,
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
    v_next := private.approval_advance('pindah_unit', p_id, v_request.requested_by, v_request.new_list_price);
    if v_next is not null then
      return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', false);
    end if;
  end if;

  if p_decision = 'disetujui' then
    if v_deal.status not in ('booking', 'spr', 'ppjb') then
      raise exception 'Booking ini sudah tidak bisa dipindah unit.' using errcode = '22023';
    end if;
    select * into v_unit from public.units where id = v_request.new_unit_id for update;
    if v_unit.status <> 'tersedia' then
      raise exception 'Unit tujuan sudah tidak tersedia. Tolak pengajuan ini dan ajukan unit lain.' using errcode = '22023';
    end if;
    update public.deals
    set status = 'batal', cancel_reason = 'Pindah ke unit ' || v_unit.code || '.', cancelled_at = v_now
    where id = v_deal.id;
    update public.units set status = 'tersedia' where id = v_deal.unit_id and status <> 'terjual';
    update public.kpr_applications
    set stage = 'batal', reject_reason = 'Konsumen pindah unit.'
    where deal_id = v_deal.id and stage not in ('ditolak', 'batal', 'selesai');
    insert into public.deals (
      lead_id, unit_id, project_id, marketing_id, list_price, discount, final_price, payment_method,
      booking_fee, booking_fee_status, booking_due_at, booking_paid_on, booking_verified_at, booking_verified_by,
      status, note, created_by
    ) values (
      v_deal.lead_id, v_unit.id, v_unit.project_id, v_deal.marketing_id, v_request.new_list_price, v_request.discount,
      v_request.new_list_price - v_request.discount, v_deal.payment_method,
      v_request.credit_amount, 'terverifikasi', v_now, (v_now at time zone 'Asia/Jakarta')::date, v_now, p_actor,
      'booking', 'Pindah dari booking ' || v_deal.code || '.', p_actor
    )
    returning id, code into v_new, v_new_code;
    update public.units set status = 'booking' where id = v_unit.id;
    insert into public.deal_buyers (deal_id, full_name, nik, birth_place, birth_date, address, occupation, phone, email, updated_by)
    select v_new, b.full_name, b.nik, b.birth_place, b.birth_date, b.address, b.occupation, b.phone, b.email, p_actor
    from public.deal_buyers b where b.deal_id = v_deal.id;
    insert into public.lead_activities (lead_id, actor_id, type, body, meta)
    values (
      v_deal.lead_id, p_actor, 'sistem',
      'Pindah unit dari ' || v_deal.code || ' ke ' || v_new_code || ', unit ' || v_unit.code || '.',
      jsonb_build_object('old_deal_id', v_deal.id, 'new_deal_id', v_new)
    );
  end if;
  update public.transfer_requests
  set status = p_decision::text::public.request_status, decided_by = p_actor, decided_at = v_now,
      decision_note = v_note, new_deal_id = v_new
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'pindah_unit' and doc_id = p_id and status = 'menunggu';

  return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', true, 'new_deal_id', v_new);
end;
$$;

create or replace function public.transfer_request_details(p_ids uuid[])
returns table (
  id uuid,
  deal_id uuid,
  deal_code text,
  old_unit_code text,
  new_unit_code text,
  project_name text,
  buyer_name text,
  reason text,
  credit_amount bigint,
  new_list_price bigint,
  discount bigint,
  requested_by_name text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, d.id, d.code, u.code, nu.code, p.name, l.full_name, r.reason, r.credit_amount,
    r.new_list_price, r.discount, m.full_name, r.created_at
  from public.transfer_requests r
  join public.deals d on d.id = r.deal_id
  join public.units u on u.id = r.old_unit_id
  join public.units nu on nu.id = r.new_unit_id
  join public.projects p on p.id = nu.project_id
  join public.leads l on l.id = d.lead_id
  left join public.profiles m on m.id = r.requested_by
  where r.id = any (p_ids)
    and (
      private.has_role('owner')
      or r.requested_by = (select auth.uid())
      or exists (
        select 1 from public.approval_tasks t
        where t.doc_type = 'pindah_unit' and t.doc_id = r.id and (select auth.uid()) = any (t.assignee_ids)
      )
    )
$$;

revoke execute on function private.transfer_content(uuid) from public, anon, authenticated;
revoke execute on function public.transfer_request_details(uuid[]) from public, anon;
grant execute on function public.transfer_request_details(uuid[]) to authenticated;
revoke execute on function public.request_unit_transfer(uuid, uuid, text) from public, anon;
grant execute on function public.request_unit_transfer(uuid, uuid, text) to authenticated;
revoke all on function public.decide_unit_transfer(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) from public, anon, authenticated;
grant execute on function public.decide_unit_transfer(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) to service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'transfer_requests'
  ) then
    alter publication supabase_realtime add table public.transfer_requests;
  end if;
end;
$$;