alter table public.sales_settings
  add column analysis_max_ratio numeric(5, 2) not null default 35 check (analysis_max_ratio between 1 and 100);
grant update (analysis_max_ratio) on public.sales_settings to authenticated;

create sequence public.consumer_analysis_number_seq;

create table public.consumer_analyses (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  lead_id uuid not null references public.leads (id) on delete cascade,
  unit_id uuid references public.units (id),
  price bigint not null check (price > 0),
  full_name text not null check (char_length(full_name) between 2 and 120),
  nik text check (nik is null or nik ~ '^\d{16}$'),
  birth_date date,
  marital_status text not null check (marital_status in ('lajang', 'menikah', 'cerai')),
  dependents smallint not null default 0 check (dependents between 0 and 20),
  address text check (address is null or char_length(address) <= 300),
  employment_type text not null check (employment_type in ('karyawan_tetap', 'karyawan_kontrak', 'wiraswasta', 'profesional', 'lainnya')),
  employer text check (employer is null or char_length(employer) <= 120),
  job_title text check (job_title is null or char_length(job_title) <= 80),
  work_years numeric(4, 1) check (work_years is null or work_years between 0 and 60),
  monthly_income bigint not null check (monthly_income > 0),
  spouse_income bigint not null default 0 check (spouse_income >= 0),
  other_income bigint not null default 0 check (other_income >= 0),
  existing_installments bigint not null default 0 check (existing_installments >= 0),
  living_cost bigint not null default 0 check (living_cost >= 0),
  dp_capacity bigint not null default 0 check (dp_capacity >= 0),
  kpr_tenor_years smallint not null check (kpr_tenor_years between 1 and 30),
  kpr_rate_percent numeric(5, 2) not null check (kpr_rate_percent between 0 and 30),
  total_income bigint not null,
  current_ratio numeric(7, 2) not null,
  max_ratio numeric(5, 2) not null,
  max_installment bigint not null,
  kpr_installment bigint not null check (kpr_installment >= 0),
  kpr_ratio numeric(7, 2) not null,
  recommendation text not null check (recommendation in ('cash_keras', 'cash_bertahap', 'kpr', 'inhouse', 'belum_layak')),
  reasons text[] not null default '{}' check (cardinality(reasons) <= 6),
  conclusion text not null check (char_length(conclusion) between 10 and 1000),
  requested_by uuid not null references public.profiles (id),
  status public.request_status not null default 'menunggu',
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter sequence public.consumer_analysis_number_seq owned by public.consumer_analyses.number;
create unique index consumer_analyses_open on public.consumer_analyses (lead_id) where status = 'menunggu';
create index consumer_analyses_lead_idx on public.consumer_analyses (lead_id, created_at desc);

create trigger set_updated_at before update on public.consumer_analyses
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.consumer_analyses
  for each row execute function private.audit_row();

alter table public.consumer_analyses enable row level security;
revoke all on public.consumer_analyses from anon, authenticated;
grant select on public.consumer_analyses to authenticated;
grant all on public.consumer_analyses to service_role;

create policy "analisa konsumen: mengikuti akses lead atau penyetuju"
  on public.consumer_analyses for select to authenticated
  using (
    exists (select 1 from public.leads l where l.id = consumer_analyses.lead_id)
    or exists (
      select 1 from public.approval_tasks t
      where t.doc_type = 'analisa_konsumen' and t.doc_id = consumer_analyses.id
        and (select auth.uid()) = any (t.assignee_ids)
    )
  );

insert into public.approval_settings (doc_type) values ('analisa_konsumen') on conflict do nothing;
insert into public.approval_flow_steps (doc_type, step_order, kind, label)
values ('analisa_konsumen', 1, 'atasan', 'Manajer marketing')
on conflict do nothing;
insert into public.approval_flow_steps (doc_type, step_order, kind, label, position_id)
select 'analisa_konsumen', 2, 'jabatan', 'Direktur Utama', id
from public.positions where code = 'direktur_utama'
on conflict do nothing;

create or replace function private.consumer_analysis_content(p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', a.id, 'number', a.number, 'lead_id', a.lead_id, 'unit_id', a.unit_id, 'price', a.price,
    'full_name', a.full_name, 'nik', a.nik, 'employment_type', a.employment_type,
    'monthly_income', a.monthly_income, 'spouse_income', a.spouse_income, 'other_income', a.other_income,
    'existing_installments', a.existing_installments, 'living_cost', a.living_cost,
    'dp_capacity', a.dp_capacity, 'kpr_tenor_years', a.kpr_tenor_years,
    'kpr_rate_percent', a.kpr_rate_percent, 'kpr_installment', a.kpr_installment,
    'kpr_ratio', a.kpr_ratio, 'recommendation', a.recommendation, 'conclusion', a.conclusion
  )::text
  from public.consumer_analyses a
  where a.id = p_id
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
    when 'analisa_konsumen' then private.consumer_analysis_content(p_doc_id)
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
  elsif v_stamp.doc_type = 'analisa_konsumen' then
    select 'Analisa konsumen ' || a.number || ', ' || a.full_name
    into v_label
    from public.consumer_analyses a
    where a.id = v_stamp.doc_id;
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

create or replace function public.request_consumer_analysis(
  p_lead uuid,
  p_price bigint,
  p_full_name text,
  p_marital_status text,
  p_employment_type text,
  p_monthly_income bigint,
  p_kpr_tenor_years smallint,
  p_kpr_rate_percent numeric,
  p_kpr_installment bigint,
  p_recommendation text,
  p_conclusion text,
  p_unit uuid default null,
  p_nik text default null,
  p_birth_date date default null,
  p_dependents smallint default 0,
  p_address text default null,
  p_employer text default null,
  p_job_title text default null,
  p_work_years numeric default null,
  p_spouse_income bigint default 0,
  p_other_income bigint default 0,
  p_existing_installments bigint default 0,
  p_living_cost bigint default 0,
  p_dp_capacity bigint default 0,
  p_reasons text[] default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_manager boolean := private.has_role('owner', 'admin', 'marketing_manager');
  v_lead public.leads%rowtype;
  v_unit public.units%rowtype;
  v_settings public.sales_settings%rowtype;
  v_price bigint := p_price;
  v_total bigint;
  v_id uuid;
  v_number text;
  v_conclusion text := btrim(coalesce(p_conclusion, ''));
begin
  if v_user is null or not private.has_role('owner', 'admin', 'marketing_manager', 'marketing') then
    raise exception 'Akun ini tidak bisa membuat analisa konsumen.' using errcode = '42501';
  end if;
  select * into v_lead from public.leads
  where id = p_lead and deleted_at is null and merged_into_id is null;
  if v_lead.id is null or (not v_manager and v_lead.owner_id is distinct from v_user) then
    raise exception 'Lead tidak ditemukan atau bukan milik Anda.' using errcode = '42501';
  end if;
  if v_lead.stage = 'batal' then
    raise exception 'Lead ini sudah batal.' using errcode = '22023';
  end if;
  if p_unit is not null then
    select * into v_unit from public.units where id = p_unit and deleted_at is null;
    if v_unit.id is null or v_unit.price is null or v_unit.price <= 0 then
      raise exception 'Unit tidak ditemukan atau harganya belum diisi.' using errcode = '22023';
    end if;
    v_price := v_unit.price;
  end if;
  if v_price is null or v_price <= 0 then
    raise exception 'Isi harga rumah yang dianalisa.' using errcode = '22023';
  end if;
  if char_length(v_conclusion) < 10 then
    raise exception 'Tulis kesimpulan marketing, minimal 10 huruf.' using errcode = '22023';
  end if;
  if coalesce(p_monthly_income, 0) <= 0 then
    raise exception 'Isi penghasilan per bulan.' using errcode = '22023';
  end if;
  select * into v_settings from public.sales_settings where id;
  v_total := p_monthly_income + coalesce(p_spouse_income, 0) + coalesce(p_other_income, 0);

  v_number := 'AK/KIS/' || to_char(now() at time zone 'Asia/Jakarta', 'YYYY/MM') || '/'
    || lpad(nextval('public.consumer_analysis_number_seq')::text, 4, '0');
  insert into public.consumer_analyses (
    number, lead_id, unit_id, price, full_name, nik, birth_date, marital_status, dependents, address,
    employment_type, employer, job_title, work_years, monthly_income, spouse_income, other_income,
    existing_installments, living_cost, dp_capacity, kpr_tenor_years, kpr_rate_percent, total_income,
    current_ratio, max_ratio, max_installment, kpr_installment, kpr_ratio, recommendation, reasons,
    conclusion, requested_by
  ) values (
    v_number, p_lead, p_unit, v_price, btrim(p_full_name), nullif(btrim(coalesce(p_nik, '')), ''), p_birth_date,
    p_marital_status, coalesce(p_dependents, 0), nullif(btrim(coalesce(p_address, '')), ''), p_employment_type,
    nullif(btrim(coalesce(p_employer, '')), ''), nullif(btrim(coalesce(p_job_title, '')), ''), p_work_years,
    p_monthly_income, coalesce(p_spouse_income, 0), coalesce(p_other_income, 0),
    coalesce(p_existing_installments, 0), coalesce(p_living_cost, 0), coalesce(p_dp_capacity, 0),
    p_kpr_tenor_years, p_kpr_rate_percent, v_total,
    least(99999.99, round(coalesce(p_existing_installments, 0) * 100.0 / v_total, 2)),
    v_settings.analysis_max_ratio,
    greatest(0, floor(v_total * v_settings.analysis_max_ratio / 100.0)::bigint - coalesce(p_existing_installments, 0)),
    p_kpr_installment,
    least(99999.99, round((coalesce(p_existing_installments, 0) + p_kpr_installment) * 100.0 / v_total, 2)),
    p_recommendation, coalesce(p_reasons, '{}'), v_conclusion, v_user
  )
  returning id into v_id;
  perform private.approval_advance('analisa_konsumen', v_id, v_user, v_price);
  insert into public.lead_activities (lead_id, actor_id, type, body, meta)
  values (
    p_lead, v_user, 'dokumen', 'Analisa konsumen ' || v_number || ' diajukan.',
    jsonb_build_object('consumer_analysis_id', v_id)
  );
  return v_id;
exception
  when unique_violation then
    raise exception 'Analisa konsumen lead ini masih menunggu persetujuan.' using errcode = '22023';
end;
$$;

create or replace function public.decide_consumer_analysis(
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
  v_request public.consumer_analyses;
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

  select * into v_request from public.consumer_analyses where id = p_id for update;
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

  v_task := private.approval_current_task('analisa_konsumen', p_id);
  if v_task.id is null then
    perform private.approval_advance('analisa_konsumen', p_id, v_request.requested_by, v_request.price);
    v_task := private.approval_current_task('analisa_konsumen', p_id);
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

  v_hash := private.sha256_hex(private.document_content('analisa_konsumen', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'analisa_konsumen', p_id, v_request.requested_by, p_decision, p_actor,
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
    v_next := private.approval_advance('analisa_konsumen', p_id, v_request.requested_by, v_request.price);
    if v_next is not null then
      return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', false);
    end if;
  end if;

  update public.consumer_analyses
  set status = p_decision::text::public.request_status, decided_by = p_actor, decided_at = v_now,
      decision_note = v_note
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'analisa_konsumen' and doc_id = p_id and status = 'menunggu';
  insert into public.lead_activities (lead_id, actor_id, type, body, meta)
  values (
    v_request.lead_id, p_actor, 'sistem',
    'Analisa konsumen ' || v_request.number || case when p_decision = 'disetujui' then ' disetujui.' else ' ditolak.' end,
    jsonb_build_object('consumer_analysis_id', p_id)
  );

  return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', true);
end;
$$;

create or replace function public.consumer_analysis_details(p_ids uuid[])
returns table (
  id uuid,
  number text,
  lead_id uuid,
  full_name text,
  unit_code text,
  project_name text,
  price bigint,
  total_income bigint,
  dp_capacity bigint,
  kpr_installment bigint,
  kpr_ratio numeric,
  max_ratio numeric,
  recommendation text,
  conclusion text,
  requested_by_name text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.number, a.lead_id, a.full_name, u.code, p.name, a.price, a.total_income, a.dp_capacity,
    a.kpr_installment, a.kpr_ratio, a.max_ratio, a.recommendation, a.conclusion, m.full_name, a.created_at
  from public.consumer_analyses a
  left join public.units u on u.id = a.unit_id
  left join public.projects p on p.id = u.project_id
  left join public.profiles m on m.id = a.requested_by
  where a.id = any (p_ids)
    and (
      private.has_role('owner')
      or a.requested_by = (select auth.uid())
      or exists (
        select 1 from public.approval_tasks t
        where t.doc_type = 'analisa_konsumen' and t.doc_id = a.id and (select auth.uid()) = any (t.assignee_ids)
      )
    )
$$;

revoke execute on function private.consumer_analysis_content(uuid) from public, anon, authenticated;
revoke execute on function public.consumer_analysis_details(uuid[]) from public, anon;
grant execute on function public.consumer_analysis_details(uuid[]) to authenticated;
revoke execute on function public.request_consumer_analysis(uuid, bigint, text, text, text, bigint, smallint, numeric, bigint, text, text, uuid, text, date, smallint, text, text, text, numeric, bigint, bigint, bigint, bigint, bigint, text[]) from public, anon;
grant execute on function public.request_consumer_analysis(uuid, bigint, text, text, text, bigint, smallint, numeric, bigint, text, text, uuid, text, date, smallint, text, text, text, numeric, bigint, bigint, bigint, bigint, bigint, text[]) to authenticated;
revoke all on function public.decide_consumer_analysis(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) from public, anon, authenticated;
grant execute on function public.decide_consumer_analysis(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) to service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'consumer_analyses'
  ) then
    alter publication supabase_realtime add table public.consumer_analyses;
  end if;
end;
$$;
