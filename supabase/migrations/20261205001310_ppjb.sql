alter table public.sales_settings
  add column ppjb_terms text check (ppjb_terms is null or char_length(ppjb_terms) <= 12000),
  add column ppjb_signer_name text check (ppjb_signer_name is null or char_length(ppjb_signer_name) between 2 and 120),
  add column ppjb_signer_title text check (ppjb_signer_title is null or char_length(ppjb_signer_title) between 2 and 80);
grant update (ppjb_terms, ppjb_signer_name, ppjb_signer_title) on public.sales_settings to authenticated;

create sequence public.ppjb_number_seq;

alter table public.deals
  add column ppjb_status public.spr_status not null default 'draf',
  add column ppjb_number text unique,
  add column ppjb_approved_at timestamptz,
  add column ppjb_signed_path text,
  add column ppjb_meterai_serial text check (ppjb_meterai_serial is null or char_length(ppjb_meterai_serial) between 5 and 60),
  add column ppjb_signed_at timestamptz,
  add column ppjb_signed_by uuid references public.profiles (id);

create table public.ppjb_requests (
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
create unique index ppjb_requests_open on public.ppjb_requests (deal_id) where status = 'menunggu';

create trigger set_updated_at before update on public.ppjb_requests
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.ppjb_requests
  for each row execute function private.audit_row();

alter table public.ppjb_requests enable row level security;
revoke all on public.ppjb_requests from anon, authenticated;
grant select on public.ppjb_requests to authenticated;
grant all on public.ppjb_requests to service_role;

create policy "pengajuan PPJB: mengikuti akses booking atau penyetuju"
  on public.ppjb_requests for select to authenticated
  using (
    exists (select 1 from public.deals d where d.id = ppjb_requests.deal_id)
    or exists (
      select 1 from public.approval_tasks t
      where t.doc_type = 'ppjb' and t.doc_id = ppjb_requests.id
        and (select auth.uid()) = any (t.assignee_ids)
    )
  );

insert into public.approval_settings (doc_type) values ('ppjb') on conflict do nothing;
insert into public.approval_flow_steps (doc_type, step_order, kind, label)
values ('ppjb', 1, 'atasan', 'Atasan marketing')
on conflict do nothing;

create or replace function private.ppjb_content(p_request uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'request_id', r.id, 'deal_code', d.code, 'spr_number', d.spr_number, 'unit', u.code, 'project', p.name,
    'buyer_name', b.full_name, 'buyer_nik', b.nik, 'buyer_address', b.address,
    'final_price', d.final_price, 'payment_method', d.payment_method,
    'schedule', (
      select coalesce(jsonb_agg(jsonb_build_array(ps.seq, ps.kind, ps.amount, ps.due_date) order by ps.seq), '[]'::jsonb)
      from public.payment_schedules ps where ps.deal_id = d.id
    ),
    'signer', s.ppjb_signer_name,
    'terms_hash', private.sha256_hex(coalesce(s.ppjb_terms, ''))
  )::text
  from public.ppjb_requests r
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
    when 'ppjb' then private.ppjb_content(p_doc_id)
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

create or replace function public.request_ppjb(p_deal uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_deal public.deals%rowtype;
  v_settings public.sales_settings%rowtype;
  v_request uuid;
begin
  select * into v_deal from public.deals where id = p_deal for update;
  if v_deal.id is null or not (
    v_deal.marketing_id = v_user or private.has_role('owner', 'admin', 'marketing_manager')
  ) then
    raise exception 'Booking tidak ditemukan atau bukan milik Anda.' using errcode = '42501';
  end if;
  if v_deal.status = 'batal' or v_deal.spr_status <> 'ditandatangani' then
    raise exception 'PPJB dibuat setelah SPR bertanda tangan dan bermeterai.' using errcode = '22023';
  end if;
  if v_deal.ppjb_status not in ('draf', 'ditolak') then
    raise exception 'PPJB sudah diajukan atau disetujui.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.payment_schedules ps where ps.deal_id = p_deal) then
    raise exception 'Buat jadwal bayar dulu sebelum PPJB.' using errcode = '22023';
  end if;
  select * into v_settings from public.sales_settings where id;
  if coalesce(btrim(v_settings.ppjb_terms), '') = '' or coalesce(btrim(v_settings.ppjb_signer_name), '') = '' then
    raise exception 'Owner belum mengisi isi PPJB dan penandatangan perusahaan. Hubungi owner.' using errcode = '22023';
  end if;
  insert into public.ppjb_requests (deal_id, requested_by)
  values (p_deal, coalesce(v_deal.marketing_id, v_user))
  returning id into v_request;
  update public.deals set ppjb_status = 'menunggu_persetujuan' where id = p_deal;
  perform private.approval_advance('ppjb', v_request, coalesce(v_deal.marketing_id, v_user), v_deal.final_price);
  return v_request;
end;
$$;

create or replace function public.decide_ppjb(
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
  v_request public.ppjb_requests;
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

  select * into v_request from public.ppjb_requests where id = p_id for update;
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

  v_task := private.approval_current_task('ppjb', p_id);
  if v_task.id is null then
    perform private.approval_advance('ppjb', p_id, v_request.requested_by, v_deal.final_price);
    v_task := private.approval_current_task('ppjb', p_id);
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

  v_hash := private.sha256_hex(private.document_content('ppjb', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'ppjb', p_id, v_request.requested_by, p_decision, p_actor,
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
    v_next := private.approval_advance('ppjb', p_id, v_request.requested_by, v_deal.final_price);
    if v_next is not null then
      return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', false);
    end if;
  end if;

  if p_decision = 'disetujui' then
    update public.deals
    set ppjb_status = 'disetujui', ppjb_approved_at = v_now,
        status = case when status in ('booking', 'spr') then 'ppjb'::public.deal_status else status end,
        ppjb_number = coalesce(ppjb_number, 'PPJB/KIS/' || to_char(v_now at time zone 'Asia/Jakarta', 'YYYY/MM') || '/'
          || lpad(nextval('public.ppjb_number_seq')::text, 4, '0'))
    where id = v_deal.id;
  else
    update public.deals set ppjb_status = 'ditolak' where id = v_deal.id;
  end if;
  update public.ppjb_requests
  set status = p_decision::text::public.request_status, decided_by = p_actor, decided_at = v_now,
      decision_note = v_note
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'ppjb' and doc_id = p_id and status = 'menunggu';

  return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', true);
end;
$$;

create or replace function public.record_ppjb_signed(p_deal uuid, p_path text, p_meterai_serial text)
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
  if v_deal.ppjb_status <> 'disetujui' then
    raise exception 'PPJB harus disetujui dulu sebelum diunggah versi bertanda tangan.' using errcode = '22023';
  end if;
  if char_length(v_serial) < 5 or char_length(v_serial) > 60 then
    raise exception 'Isi nomor seri e-Meterai.' using errcode = '22023';
  end if;
  if p_path is null or split_part(p_path, '/', 1) <> p_deal::text or p_path not like '%/ppjb-%'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'sales-documents' and o.name = p_path) then
    raise exception 'Unggah PDF PPJB bertanda tangan dulu.' using errcode = '22023';
  end if;
  update public.deals
  set ppjb_status = 'ditandatangani', ppjb_signed_path = p_path, ppjb_meterai_serial = v_serial,
      ppjb_signed_at = now(), ppjb_signed_by = auth.uid()
  where id = p_deal;
  insert into public.lead_activities (lead_id, actor_id, type, body, meta)
  values (
    v_deal.lead_id, auth.uid(), 'dokumen', 'PPJB ' || coalesce(v_deal.ppjb_number, v_deal.code) || ' ditandatangani dan bermeterai.',
    jsonb_build_object('deal_id', p_deal, 'meterai', v_serial)
  );
end;
$$;

create or replace function public.ppjb_request_details(p_ids uuid[])
returns table (
  id uuid,
  deal_id uuid,
  deal_code text,
  spr_number text,
  unit_code text,
  project_name text,
  buyer_name text,
  final_price bigint,
  payment_method public.payment_method,
  requested_by_name text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, d.id, d.code, d.spr_number, u.code, p.name, b.full_name, d.final_price,
    d.payment_method, m.full_name, r.created_at
  from public.ppjb_requests r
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
        where t.doc_type = 'ppjb' and t.doc_id = r.id and (select auth.uid()) = any (t.assignee_ids)
      )
    )
$$;

revoke execute on function private.ppjb_content(uuid) from public, anon, authenticated;
revoke execute on function public.ppjb_request_details(uuid[]) from public, anon;
grant execute on function public.ppjb_request_details(uuid[]) to authenticated;
revoke execute on function public.request_ppjb(uuid) from public, anon;
grant execute on function public.request_ppjb(uuid) to authenticated;
revoke all on function public.decide_ppjb(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) from public, anon, authenticated;
grant execute on function public.decide_ppjb(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) to service_role;
revoke execute on function public.record_ppjb_signed(uuid, text, text) from public, anon;
grant execute on function public.record_ppjb_signed(uuid, text, text) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ppjb_requests'
  ) then
    alter publication supabase_realtime add table public.ppjb_requests;
  end if;
end;
$$;