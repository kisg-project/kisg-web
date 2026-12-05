alter table public.sales_settings
  add column cancel_fee_forfeit boolean,
  add column cancel_penalty_booking numeric(5, 2) check (cancel_penalty_booking is null or cancel_penalty_booking between 0 and 100),
  add column cancel_penalty_spr numeric(5, 2) check (cancel_penalty_spr is null or cancel_penalty_spr between 0 and 100),
  add column cancel_penalty_ppjb numeric(5, 2) check (cancel_penalty_ppjb is null or cancel_penalty_ppjb between 0 and 100);
grant update (cancel_fee_forfeit, cancel_penalty_booking, cancel_penalty_spr, cancel_penalty_ppjb) on public.sales_settings to authenticated;

create table public.cancellation_requests (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals (id) on delete cascade,
  requested_by uuid not null references public.profiles (id),
  reason text not null check (char_length(reason) between 10 and 500),
  stage public.deal_status not null,
  paid_total bigint not null check (paid_total >= 0),
  forfeit bigint not null check (forfeit >= 0),
  penalty bigint not null check (penalty >= 0),
  refund_amount bigint not null check (refund_amount >= 0),
  status public.request_status not null default 'menunggu',
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  refund_paid_on date,
  refund_proof_path text,
  refund_paid_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cancellation_amounts check (forfeit + penalty + refund_amount <= paid_total)
);
create unique index cancellation_requests_open on public.cancellation_requests (deal_id) where status = 'menunggu';

create trigger set_updated_at before update on public.cancellation_requests
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.cancellation_requests
  for each row execute function private.audit_row();

alter table public.cancellation_requests enable row level security;
revoke all on public.cancellation_requests from anon, authenticated;
grant select on public.cancellation_requests to authenticated;
grant all on public.cancellation_requests to service_role;

create policy "pembatalan: mengikuti akses booking atau penyetuju"
  on public.cancellation_requests for select to authenticated
  using (
    exists (select 1 from public.deals d where d.id = cancellation_requests.deal_id)
    or exists (
      select 1 from public.approval_tasks t
      where t.doc_type = 'pembatalan' and t.doc_id = cancellation_requests.id
        and (select auth.uid()) = any (t.assignee_ids)
    )
  );

insert into public.approval_settings (doc_type) values ('pembatalan') on conflict do nothing;
insert into public.approval_flow_steps (doc_type, step_order, kind, label)
values ('pembatalan', 1, 'atasan', 'Atasan marketing')
on conflict do nothing;

create or replace function private.cancellation_content(p_request uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'request_id', r.id, 'deal_code', d.code, 'unit', u.code, 'reason', r.reason, 'stage', r.stage,
    'paid_total', r.paid_total, 'forfeit', r.forfeit, 'penalty', r.penalty, 'refund', r.refund_amount
  )::text
  from public.cancellation_requests r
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
    when 'spr' then private.spr_content(p_doc_id)
    when 'ppjb' then private.ppjb_content(p_doc_id)
    when 'pembatalan' then private.cancellation_content(p_doc_id)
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

create or replace function public.request_cancellation(p_deal uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_deal public.deals%rowtype;
  v_settings public.sales_settings%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_paid bigint;
  v_forfeit bigint;
  v_rate numeric;
  v_penalty bigint;
  v_request uuid;
begin
  select * into v_deal from public.deals where id = p_deal for update;
  if v_deal.id is null or not (
    v_deal.marketing_id = v_user or private.has_role('owner', 'admin', 'marketing_manager')
  ) then
    raise exception 'Booking tidak ditemukan atau bukan milik Anda.' using errcode = '42501';
  end if;
  if v_deal.status not in ('booking', 'spr', 'ppjb') then
    raise exception 'Booking ini tidak bisa dibatalkan lagi.' using errcode = '22023';
  end if;
  if v_deal.booking_fee_status <> 'terverifikasi' then
    raise exception 'Booking fee belum diterima. Batalkan langsung dari daftar booking.' using errcode = '22023';
  end if;
  if char_length(v_reason) < 10 or char_length(v_reason) > 500 then
    raise exception 'Tulis alasan pembatalan, 10 sampai 500 huruf.' using errcode = '22023';
  end if;
  select * into v_settings from public.sales_settings where id;
  if v_settings.cancel_fee_forfeit is null or v_settings.cancel_penalty_booking is null
     or v_settings.cancel_penalty_spr is null or v_settings.cancel_penalty_ppjb is null then
    raise exception 'Owner belum mengisi aturan pembatalan. Hubungi owner.' using errcode = '22023';
  end if;
  select v_deal.booking_fee + coalesce(sum(p.amount), 0) into v_paid
  from public.customer_payments p where p.deal_id = p_deal and p.status = 'diterima';
  v_forfeit := case when v_settings.cancel_fee_forfeit then least(v_deal.booking_fee, v_paid) else 0 end;
  v_rate := case v_deal.status
    when 'booking' then v_settings.cancel_penalty_booking
    when 'spr' then v_settings.cancel_penalty_spr
    else v_settings.cancel_penalty_ppjb
  end;
  v_penalty := round((v_paid - v_forfeit) * v_rate / 100.0);
  insert into public.cancellation_requests (
    deal_id, requested_by, reason, stage, paid_total, forfeit, penalty, refund_amount
  ) values (
    p_deal, coalesce(v_deal.marketing_id, v_user), v_reason, v_deal.status,
    v_paid, v_forfeit, v_penalty, greatest(v_paid - v_forfeit - v_penalty, 0)
  )
  returning id into v_request;
  perform private.approval_advance('pembatalan', v_request, coalesce(v_deal.marketing_id, v_user), v_paid);
  return v_request;
exception
  when unique_violation then
    raise exception 'Pembatalan booking ini sudah diajukan.' using errcode = '22023';
end;
$$;

create or replace function public.decide_cancellation(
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
  v_request public.cancellation_requests;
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

  select * into v_request from public.cancellation_requests where id = p_id for update;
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

  v_task := private.approval_current_task('pembatalan', p_id);
  if v_task.id is null then
    perform private.approval_advance('pembatalan', p_id, v_request.requested_by, v_request.paid_total);
    v_task := private.approval_current_task('pembatalan', p_id);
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

  v_hash := private.sha256_hex(private.document_content('pembatalan', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'pembatalan', p_id, v_request.requested_by, p_decision, p_actor,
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
    v_next := private.approval_advance('pembatalan', p_id, v_request.requested_by, v_request.paid_total);
    if v_next is not null then
      return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', false);
    end if;
  end if;

  if p_decision = 'disetujui' then
    if v_deal.status not in ('booking', 'spr', 'ppjb') then
      raise exception 'Booking ini sudah tidak bisa dibatalkan.' using errcode = '22023';
    end if;
    perform private.release_booking(v_deal.id, v_request.reason);
    update public.units set status = 'tersedia' where id = v_deal.unit_id and status <> 'tersedia';
    update public.kpr_applications
    set stage = 'batal', reject_reason = 'Booking dibatalkan.'
    where deal_id = v_deal.id and stage not in ('ditolak', 'batal', 'selesai');
  end if;
  update public.cancellation_requests
  set status = p_decision::text::public.request_status, decided_by = p_actor, decided_at = v_now,
      decision_note = v_note
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'pembatalan' and doc_id = p_id and status = 'menunggu';

  return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', true);
end;
$$;

create or replace function public.record_refund(p_request uuid, p_paid_on date, p_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.cancellation_requests%rowtype;
  v_deal public.deals%rowtype;
begin
  if auth.uid() is null or not private.has_role('owner', 'finance', 'finance_manager') then
    raise exception 'Hanya keuangan yang bisa mencatat refund.' using errcode = '42501';
  end if;
  select * into v_request from public.cancellation_requests where id = p_request for update;
  if v_request.id is null or v_request.status <> 'disetujui' then
    raise exception 'Refund dicatat setelah pembatalan disetujui.' using errcode = '22023';
  end if;
  if v_request.refund_paid_on is not null then
    raise exception 'Refund pembatalan ini sudah dicatat.' using errcode = '22023';
  end if;
  if v_request.refund_amount <= 0 then
    raise exception 'Pembatalan ini tidak memiliki refund.' using errcode = '22023';
  end if;
  if p_paid_on is null or p_paid_on > (now() at time zone 'Asia/Jakarta')::date then
    raise exception 'Tanggal transfer tidak boleh di masa depan.' using errcode = '22023';
  end if;
  if p_path is null or split_part(p_path, '/', 1) <> v_request.deal_id::text or p_path not like '%/refund-%'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'sales-documents' and o.name = p_path) then
    raise exception 'Unggah bukti transfer refund dulu.' using errcode = '22023';
  end if;
  update public.cancellation_requests
  set refund_paid_on = p_paid_on, refund_proof_path = p_path, refund_paid_by = auth.uid()
  where id = p_request;
  select * into v_deal from public.deals where id = v_request.deal_id;
  if v_deal.marketing_id is not null then
    insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
    values (
      v_deal.marketing_id, 'refund_dibayar', 'Refund ' || v_deal.code || ' ditransfer',
      'Rp' || replace(to_char(v_request.refund_amount, 'FM999,999,999,999'), ',', '.') || ' sudah ditransfer ke konsumen.',
      '/portal/crm/booking/' || v_deal.id, 'refund:' || p_request
    )
    on conflict (user_id, dedupe_key) do nothing;
  end if;
end;
$$;

create or replace function public.cancellation_request_details(p_ids uuid[])
returns table (
  id uuid,
  deal_id uuid,
  deal_code text,
  unit_code text,
  project_name text,
  buyer_name text,
  reason text,
  stage public.deal_status,
  paid_total bigint,
  forfeit bigint,
  penalty bigint,
  refund_amount bigint,
  requested_by_name text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, d.id, d.code, u.code, p.name, l.full_name, r.reason, r.stage, r.paid_total, r.forfeit,
    r.penalty, r.refund_amount, m.full_name, r.created_at
  from public.cancellation_requests r
  join public.deals d on d.id = r.deal_id
  join public.units u on u.id = d.unit_id
  join public.projects p on p.id = d.project_id
  join public.leads l on l.id = d.lead_id
  left join public.profiles m on m.id = r.requested_by
  where r.id = any (p_ids)
    and (
      private.has_role('owner')
      or r.requested_by = (select auth.uid())
      or exists (
        select 1 from public.approval_tasks t
        where t.doc_type = 'pembatalan' and t.doc_id = r.id and (select auth.uid()) = any (t.assignee_ids)
      )
    )
$$;

revoke execute on function private.cancellation_content(uuid) from public, anon, authenticated;
revoke execute on function public.cancellation_request_details(uuid[]) from public, anon;
grant execute on function public.cancellation_request_details(uuid[]) to authenticated;
revoke execute on function public.request_cancellation(uuid, text) from public, anon;
grant execute on function public.request_cancellation(uuid, text) to authenticated;
revoke all on function public.decide_cancellation(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) from public, anon, authenticated;
grant execute on function public.decide_cancellation(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) to service_role;
revoke execute on function public.record_refund(uuid, date, text) from public, anon;
grant execute on function public.record_refund(uuid, date, text) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'cancellation_requests'
  ) then
    alter publication supabase_realtime add table public.cancellation_requests;
  end if;
end;
$$;