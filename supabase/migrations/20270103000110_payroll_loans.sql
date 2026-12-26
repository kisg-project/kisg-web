create table public.employee_loans (
  id uuid primary key default gen_random_uuid(),
  number text not null unique check (number ~ '^KSB-[0-9]{4}-[0-9]{4,}$'),
  user_id uuid not null references public.profiles (id),
  amount bigint not null check (amount between 10000 and 1000000000),
  installment bigint not null check (installment >= 10000),
  start_month date not null check (extract(day from start_month) = 1),
  purpose text not null check (char_length(purpose) between 5 and 300),
  status public.employee_loan_status not null default 'menunggu',
  requested_by uuid not null references public.profiles (id),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  closed_by uuid references public.profiles (id),
  closed_at timestamptz,
  close_note text check (close_note is null or char_length(close_note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint employee_loans_installment check (installment <= amount)
);
create index employee_loans_user_idx on public.employee_loans (user_id, created_at desc);
create index employee_loans_status_idx on public.employee_loans (status, start_month);

create trigger set_updated_at before update on public.employee_loans
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.employee_loans
  for each row execute function private.audit_row();

alter table public.employee_loans enable row level security;
revoke all on public.employee_loans from anon, authenticated;
grant select on public.employee_loans to authenticated;
grant all on public.employee_loans to service_role;

create policy "kasbon: keuangan, pemilik, dan penyetuju" on public.employee_loans
  for select to authenticated
  using (
    private.is_payroll()
    or user_id = (select auth.uid())
    or exists (
      select 1 from public.approval_tasks t
      where t.doc_type = 'kasbon' and t.doc_id = employee_loans.id
        and (select auth.uid()) = any (t.assignee_ids)
    )
  );

insert into public.approval_settings (doc_type) values ('kasbon') on conflict do nothing;
insert into public.approval_flow_steps (doc_type, step_order, kind, label, position_id)
select 'kasbon', 1, 'jabatan', 'Direktur Utama', id
from public.positions where code = 'direktur_utama'
on conflict do nothing;

create or replace function private.loan_number()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year text := to_char(now() at time zone 'Asia/Jakarta', 'YYYY');
  v_next integer;
begin
  perform pg_advisory_xact_lock(hashtext('KSB:' || v_year));
  select coalesce(max(split_part(number, '-', 3)::integer), 0) + 1 into v_next
  from public.employee_loans where number like 'KSB-' || v_year || '-%';
  return 'KSB-' || v_year || '-' || lpad(v_next::text, 4, '0');
end;
$$;

create or replace function private.loan_deducted(p_loan uuid, p_before date default null)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(l.amount), 0)::bigint
  from public.payroll_lines l
  join public.payroll_slips s on s.id = l.slip_id
  join public.payroll_periods p on p.id = s.period_id
  where l.code = 'kasbon:' || p_loan::text and (p_before is null or p.starts_on < p_before)
$$;

create or replace function public.request_employee_loan(
  p_id uuid,
  p_user uuid,
  p_amount bigint,
  p_installment bigint,
  p_start_month date,
  p_purpose text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purpose text := btrim(coalesce(p_purpose, ''));
  v_start date := date_trunc('month', p_start_month)::date;
  v_month date := date_trunc('month', private.today_wib())::date;
begin
  perform private.require_payroll();
  if p_id is null then
    raise exception 'Data kasbon tidak lengkap.' using errcode = '22023';
  end if;
  if exists (select 1 from public.employee_loans where id = p_id) then
    return p_id;
  end if;
  if p_user is null
    or not exists (select 1 from public.employee_profiles e where e.user_id = p_user)
    or exists (select 1 from public.user_roles r where r.user_id = p_user and r.role in ('cms', 'agen'))
    or not private.person_active(p_user) then
    raise exception 'Pilih karyawan.' using errcode = '22023';
  end if;
  if coalesce(p_amount, 0) not between 10000 and 1000000000 then
    raise exception 'Nominal kasbon Rp10.000 sampai Rp1.000.000.000.' using errcode = '22023';
  end if;
  if coalesce(p_installment, 0) < 10000 or p_installment > p_amount then
    raise exception 'Cicilan per bulan minimal Rp10.000 dan tidak melebihi kasbon.' using errcode = '22023';
  end if;
  if v_start is null or v_start < (v_month - interval '1 month')::date or v_start > (v_month + interval '12 months')::date then
    raise exception 'Mulai potong paling cepat bulan lalu dan paling lambat 12 bulan lagi.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.payroll_periods p
    where p.year = extract(year from v_start) and p.month = extract(month from v_start) and p.status <> 'draf'
  ) then
    raise exception 'Gaji bulan itu sudah diajukan. Pilih bulan berikutnya.' using errcode = '22023';
  end if;
  if char_length(v_purpose) not between 5 and 300 then
    raise exception 'Tulis keperluan kasbon 5 sampai 300 karakter.' using errcode = '22023';
  end if;
  insert into public.employee_loans (
    id, number, user_id, amount, installment, start_month, purpose, requested_by
  ) values (
    p_id, private.loan_number(), p_user, p_amount, p_installment, v_start, v_purpose, auth.uid()
  );
  perform private.approval_advance('kasbon', p_id, p_user, p_amount);
  return p_id;
end;
$$;

create or replace function public.close_employee_loan(p_id uuid, p_status public.employee_loan_status, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.employee_loans;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_deducted bigint;
begin
  perform private.require_payroll();
  select * into v_row from public.employee_loans where id = p_id for update;
  if v_row.id is null then
    raise exception 'Kasbon tidak ditemukan.' using errcode = '22023';
  end if;
  if p_status not in ('dibatalkan', 'lunas') then
    raise exception 'Pilih batalkan atau lunas.' using errcode = '22023';
  end if;
  if v_note is null or char_length(v_note) not between 5 and 300 then
    raise exception 'Tulis alasan 5 sampai 300 karakter.' using errcode = '22023';
  end if;
  v_deducted := private.loan_deducted(p_id);
  if p_status = 'dibatalkan' then
    if v_row.status not in ('menunggu', 'disetujui') then
      raise exception 'Kasbon ini sudah selesai.' using errcode = '22023';
    end if;
    if v_deducted > 0 then
      raise exception 'Kasbon sudah dipotong dari gaji. Tandai lunas kalau sisanya dibayar tunai.' using errcode = '22023';
    end if;
  else
    if v_row.status <> 'disetujui' then
      raise exception 'Hanya kasbon yang disetujui yang bisa ditandai lunas.' using errcode = '22023';
    end if;
    if v_deducted >= v_row.amount then
      raise exception 'Kasbon ini sudah lunas dari potongan gaji.' using errcode = '22023';
    end if;
  end if;
  update public.employee_loans
  set status = p_status, closed_by = auth.uid(), closed_at = now(), close_note = v_note
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Kasbon dibatalkan'
  where doc_type = 'kasbon' and doc_id = p_id and status = 'menunggu';
end;
$$;

create or replace function private.employee_loan_content(p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', l.id, 'number', l.number, 'user_id', l.user_id, 'amount', l.amount,
    'installment', l.installment, 'start_month', l.start_month, 'purpose', l.purpose
  )::text
  from public.employee_loans l where l.id = p_id
$$;

create or replace function public.decide_employee_loan(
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
  v_row public.employee_loans;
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

  select * into v_row from public.employee_loans where id = p_id for update;
  if v_row.id is null then
    raise exception 'Kasbon tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status <> 'menunggu' then
    raise exception 'Kasbon ini sudah diputuskan atau dibatalkan.' using errcode = '22023';
  end if;
  if v_row.user_id = p_actor then
    raise exception 'Kasbon sendiri tidak bisa diputuskan sendiri.' using errcode = '42501';
  end if;
  select exists (
    select 1 from public.user_roles r where r.user_id = p_actor and r.role = 'owner'
  ) and private.person_active(p_actor) into v_is_owner;

  v_task := private.approval_current_task('kasbon', p_id);
  if v_task.id is null then
    perform private.approval_advance('kasbon', p_id, v_row.user_id, v_row.amount);
    v_task := private.approval_current_task('kasbon', p_id);
  end if;
  if not v_is_owner and (v_task.id is null or not (p_actor = any (v_task.assignee_ids))) then
    raise exception 'Kasbon ini sedang menunggu penyetuju lain.' using errcode = '42501';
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

  v_hash := private.sha256_hex(private.document_content('kasbon', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'kasbon', p_id, v_row.user_id, p_decision, p_actor,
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
    v_next := private.approval_advance('kasbon', p_id, v_row.user_id, v_row.amount);
    if v_next is not null then
      return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', false);
    end if;
  end if;

  update public.employee_loans
  set status = p_decision::text::public.employee_loan_status, decided_by = p_actor, decided_at = v_now,
      decision_note = v_note
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'kasbon' and doc_id = p_id and status = 'menunggu';

  return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', true);
end;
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
    when 'daftar_harga' then private.price_list_content(p_doc_id)
    when 'kontrak_kerja' then private.employment_contract_content(p_doc_id)
    when 'mutasi_karyawan' then private.employment_change_content(p_doc_id)
    when 'surat_peringatan' then private.warning_letter_content(p_doc_id)
    when 'pelatihan' then private.training_request_content(p_doc_id)
    when 'surat_hr' then private.hr_letter_content(p_doc_id)
    when 'cuti' then private.leave_content(p_doc_id)
    when 'lembur' then private.overtime_content(p_doc_id)
    when 'kasbon' then private.employee_loan_content(p_doc_id)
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
  elsif v_stamp.doc_type = 'daftar_harga' then
    select 'Daftar harga ' || p.name || ' versi ' || l.version || ', ' || l.name
    into v_label
    from public.price_lists l
    join public.projects p on p.id = l.project_id
    where l.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'kontrak_kerja' then
    select c.title || ' ' || c.number
    into v_label
    from public.employment_contracts c
    where c.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'mutasi_karyawan' then
    select 'Surat keputusan ' || case m.kind
        when 'promosi' then 'promosi'
        when 'demosi' then 'demosi'
        when 'penyesuaian_gaji' then 'penyesuaian gaji'
        else 'mutasi'
      end || ' ' || m.number
    into v_label
    from public.employment_changes m
    where m.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'surat_peringatan' then
    select case when v_stamp.signer_id = w.user_id then 'Tanda terima ' else '' end
      || 'Surat peringatan ' || upper(w.level::text) || ' ' || w.number
      || case when w.status = 'dicabut' then ', sudah dicabut' else '' end
    into v_label
    from public.warning_letters w
    where w.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'pelatihan' then
    select 'Pengajuan pelatihan ' || r.number || ', ' || r.title
    into v_label
    from public.training_requests r
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'surat_hr' then
    select l.type_name || ' ' || l.number
    into v_label
    from public.hr_letters l
    where l.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'cuti' then
    select r.type_name || ' ' || r.number || ', ' || to_char(r.starts_on, 'DD-MM-YYYY')
      || case when r.ends_on > r.starts_on then ' sampai ' || to_char(r.ends_on, 'DD-MM-YYYY') else '' end
      || case when r.status = 'dibatalkan' then ', sudah dibatalkan' else '' end
    into v_label
    from public.leave_requests r
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'lembur' then
    select 'Lembur ' || r.number || ', ' || to_char(r.work_date, 'DD-MM-YYYY') || ' '
      || to_char(r.starts_at at time zone 'Asia/Jakarta', 'HH24.MI') || ' sampai '
      || to_char(r.ends_at at time zone 'Asia/Jakarta', 'HH24.MI')
      || case when r.status = 'dibatalkan' then ', sudah dibatalkan' else '' end
    into v_label
    from public.overtime_requests r
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'kasbon' then
    select 'Kasbon ' || l.number || ', cicilan mulai ' || to_char(l.start_month, 'MM-YYYY')
      || case when l.status = 'dibatalkan' then ', sudah dibatalkan' else '' end
    into v_label
    from public.employee_loans l
    where l.id = v_stamp.doc_id;
  end if;
  return jsonb_build_object(    'doc_type', v_stamp.doc_type,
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

create or replace function private.payroll_employee_inputs(p_user uuid, p_from date, p_to date, p_year integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_employee record;
  v_schedule public.work_schedules;
  v_workdays smallint[];
  v_round integer;
  v_today date := private.today_wib();
  v_days jsonb;
  v_components jsonb;
  v_overtime jsonb;
  v_commissions jsonb;
  v_loans jsonb;
  v_ytd record;
begin
  select e.user_id, e.nip, e.employment_status, e.work_location_id,
    coalesce(nullif(btrim(p.full_name), ''), p.email) as full_name,
    exists (select 1 from public.user_roles r where r.user_id = e.user_id and r.role = 'owner') as is_owner,
    (
      select h.last_day from public.hr_checklists h
      where h.user_id = e.user_id and h.kind = 'offboarding' and h.status <> 'dibatalkan'
      order by h.created_at desc limit 1
    ) as exit_on,
    coalesce(es.ptkp_status, 'TK/0') as ptkp_status, k.category, k.annual_amount,
    coalesce(es.pph21, true) as pph21, coalesce(es.bpjs_kesehatan, true) as bpjs_kesehatan,
    coalesce(es.bpjs_jht, true) as bpjs_jht, coalesce(es.bpjs_jp, true) as bpjs_jp,
    coalesce(es.bpjs_jkk_jkm, true) as bpjs_jkk_jkm,
    sx.bank_name, sx.bank_account_number, sx.bank_account_name,
    (
      select c.position_name from public.employment_contracts c
      where c.user_id = e.user_id and c.status in ('berlaku', 'diganti')
        and c.starts_on <= p_to and (c.ends_on is null or c.ends_on >= p_from)
      order by c.starts_on desc limit 1
    ) as position_name
  into v_employee
  from public.employee_profiles e
  join public.profiles p on p.id = e.user_id
  left join public.payroll_employee_settings es on es.user_id = e.user_id
  left join public.pph21_ptkp k on k.status = coalesce(es.ptkp_status, 'TK/0')
  left join public.employee_sensitive sx on sx.user_id = e.user_id
  where e.user_id = p_user;
  if v_employee.user_id is null then
    return null;
  end if;

  v_schedule := private.effective_schedule(p_user, v_employee.work_location_id);
  v_workdays := coalesce(v_schedule.workdays, array[1, 2, 3, 4, 5, 6]::smallint[]);
  select round_minutes into v_round from public.overtime_settings where id;
  v_round := greatest(coalesce(v_round, 30), 1);

  select coalesce(jsonb_agg(jsonb_build_object(
    'date', g.d,
    'workday', extract(isodow from g.d)::smallint = any (v_workdays) and h.holiday_on is null,
    'holiday', h.holiday_on is not null,
    'employed', c.id is not null and (v_employee.exit_on is null or g.d <= v_employee.exit_on),
    'contract', c.number,
    'baseSalary', coalesce(c.base_salary, 0),
    'fixedAllowance', coalesce(c.fixed_allowance, 0),
    'attendance', case when a.id is null then null else jsonb_build_object(
      'lateMinutes', case when a.late_minutes > 0 then greatest(
        a.late_minutes,
        floor(extract(epoch from ((a.clock_in_at at time zone 'Asia/Jakarta')::time - v_schedule.start_time)) / 60)::integer
      ) else 0 end,
      'earlyMinutes', case when a.clock_out_at is null then 0 else a.early_minutes end,
      'forgot', a.clock_out_at is null and g.d < v_today
    ) end,
    'leave', lv.leave
  ) order by g.d), '[]'::jsonb)
  into v_days
  from (select s.day::date as d from generate_series(p_from, p_to, interval '1 day') as s(day)) g
  left join public.public_holidays h on h.holiday_on = g.d
  left join lateral (
    select ct.id, ct.number, ct.base_salary, ct.fixed_allowance
    from public.employment_contracts ct
    where ct.user_id = p_user and ct.status in ('berlaku', 'diganti')
      and ct.starts_on <= g.d and (ct.ends_on is null or ct.ends_on >= g.d)
    order by ct.starts_on desc
    limit 1
  ) c on true
  left join public.attendance_records a on a.user_id = p_user and a.work_date = g.d
  left join lateral (
    select jsonb_build_object('name', l.type_name, 'paid', l.paid, 'half', l.half) as leave
    from public.leave_requests l
    where l.user_id = p_user and l.status = 'disetujui' and g.d between l.starts_on and l.ends_on
    order by l.created_at desc
    limit 1
  ) lv on true;

  select coalesce(jsonb_agg(jsonb_build_object(
    'componentId', pc.id, 'name', pc.name, 'kind', pc.kind, 'calc', pc.calc, 'amount', ec.amount,
    'percent', ec.percent, 'taxable', pc.taxable, 'bpjsBase', pc.bpjs_base,
    'from', ec.effective_from, 'to', ec.effective_to
  ) order by pc.sort_order, pc.name, ec.effective_from), '[]'::jsonb)
  into v_components
  from public.payroll_employee_components ec
  join public.payroll_components pc on pc.id = ec.component_id
  where ec.user_id = p_user and pc.system_key is null
    and ec.effective_from <= p_to and (ec.effective_to is null or ec.effective_to >= p_from);

  select coalesce(jsonb_agg(jsonb_build_object(
    'number', r.number, 'workDate', r.work_date, 'paidMinutes', x.paid,
    'weightedHours', private.overtime_weighted_hours(r.day_kind, r.six_day_week, x.paid),
    'hourlyWage', coalesce(private.overtime_hourly_wage(r.user_id, r.work_date), 0)
  ) order by r.work_date, r.number), '[]'::jsonb)
  into v_overtime
  from public.overtime_requests r
  cross join lateral (
    select least((private.overtime_actual_minutes(r.id) / v_round) * v_round, r.minutes::integer) as paid
  ) x
  where r.user_id = p_user and r.status = 'disetujui' and r.work_date between p_from and p_to;

  select coalesce(jsonb_agg(jsonb_build_object(
    'payoutId', po.id,
    'label', d.code || case po.stage when 'akad' then ' termin akad' else ' termin uang muka' end,
    'amount', po.amount,
    'paidOn', po.paid_on
  ) order by po.paid_on, d.code, po.stage), '[]'::jsonb)
  into v_commissions
  from public.sales_commission_payouts po
  join public.sales_commissions sc on sc.id = po.commission_id
  join public.deals d on d.id = sc.deal_id
  where sc.user_id = p_user and po.status = 'dibayar' and po.amount > 0
    and po.paid_on between p_from and p_to;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', x.id, 'number', x.number, 'installment', x.installment, 'remaining', x.remaining
  ) order by x.start_month, x.number), '[]'::jsonb)
  into v_loans
  from (
    select l.id, l.number, l.installment, l.start_month, l.amount - private.loan_deducted(l.id, p_from) as remaining
    from public.employee_loans l
    where l.user_id = p_user and l.status = 'disetujui' and l.start_month <= date_trunc('month', p_to)::date
  ) x
  where x.remaining > 0;

  select count(*)::integer as months, coalesce(sum(s.tax_gross), 0)::bigint as tax_gross,
    coalesce(sum(s.tax_pension), 0)::bigint as tax_pension, coalesce(sum(s.pph21), 0)::bigint as pph21
  into v_ytd
  from public.payroll_slips s
  join public.payroll_periods pp on pp.id = s.period_id
  where s.user_id = p_user and pp.year = p_year and pp.starts_on < p_from;

  return jsonb_build_object(
    'userId', p_user,
    'fullName', v_employee.full_name,
    'nip', v_employee.nip,
    'positionName', v_employee.position_name,
    'employmentStatus', v_employee.employment_status,
    'attendanceRequired', not v_employee.is_owner,
    'exitOn', v_employee.exit_on,
    'ptkpStatus', v_employee.ptkp_status,
    'terCategory', coalesce(v_employee.category, 'A'::public.ter_category),
    'ptkpAnnual', coalesce(v_employee.annual_amount, 54000000),
    'pph21', v_employee.pph21,
    'bpjsKesehatan', v_employee.bpjs_kesehatan,
    'bpjsJht', v_employee.bpjs_jht,
    'bpjsJp', v_employee.bpjs_jp,
    'bpjsJkkJkm', v_employee.bpjs_jkk_jkm,
    'bank', case
      when v_employee.bank_name is not null and v_employee.bank_account_number is not null then jsonb_build_object(
        'name', v_employee.bank_name, 'accountNumber', v_employee.bank_account_number,
        'accountName', coalesce(v_employee.bank_account_name, '')
      )
    end,
    'minutesPerDay', coalesce(
      greatest(floor(extract(epoch from v_schedule.end_time - v_schedule.start_time) / 60), 1)::integer, 480
    ),
    'today', v_today,
    'days', v_days,
    'components', v_components,
    'overtime', v_overtime,
    'commissions', v_commissions,
    'loans', v_loans,
    'ytd', jsonb_build_object(
      'months', v_ytd.months, 'taxGross', v_ytd.tax_gross, 'taxPension', v_ytd.tax_pension, 'pph21', v_ytd.pph21
    ),
    'adjustments', '[]'::jsonb
  );
end;
$$;

create or replace function private.notify_repeated_late()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_threshold integer;
  v_start_day integer;
  v_anchor date;
  v_from date;
  v_count integer;
  v_name text;
  v_manager uuid;
begin
  if new.late_minutes <= 0 or (tg_op = 'UPDATE' and old.late_minutes > 0) then
    return new;
  end if;
  select late_reminder_count, period_start_day into v_threshold, v_start_day
  from public.payroll_settings where id;
  if coalesce(v_threshold, 0) = 0 then
    return new;
  end if;
  v_start_day := coalesce(v_start_day, 1);
  v_anchor := make_date(extract(year from new.work_date)::integer, extract(month from new.work_date)::integer, v_start_day);
  v_from := case when new.work_date >= v_anchor then v_anchor else (v_anchor - interval '1 month')::date end;
  select count(*)::integer into v_count
  from public.attendance_records a
  where a.user_id = new.user_id and a.late_minutes > 0
    and a.work_date >= v_from and a.work_date < (v_from + interval '1 month')::date;
  if v_count <> v_threshold then
    return new;
  end if;
  select coalesce(nullif(btrim(p.full_name), ''), p.email), e.manager_id into v_name, v_manager
  from public.profiles p
  left join public.employee_profiles e on e.user_id = p.id
  where p.id = new.user_id;
  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  values (
    new.user_id, 'terlambat_berulang', 'Anda sudah terlambat ' || v_threshold::text || ' kali periode ini',
    'Dihitung sejak ' || to_char(v_from, 'DD-MM-YYYY') || '. Datang sebelum jam masuk supaya gaji tidak terpotong.',
    '/portal/absensi', 'terlambat:' || to_char(v_from, 'YYYY-MM-DD')
  )
  on conflict (user_id, dedupe_key) do nothing;
  if v_manager is not null and v_manager <> new.user_id then
    insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
    values (
      v_manager, 'terlambat_berulang',
      left(v_name || ' terlambat ' || v_threshold::text || ' kali periode ini', 120),
      'Dihitung sejak ' || to_char(v_from, 'DD-MM-YYYY') || '.',
      '/portal/notifikasi', 'terlambat:' || new.user_id::text || ':' || to_char(v_from, 'YYYY-MM-DD')
    )
    on conflict (user_id, dedupe_key) do nothing;
  end if;
  return new;
end;
$$;

create trigger notify_repeated_late after insert or update of late_minutes on public.attendance_records
  for each row execute function private.notify_repeated_late();

revoke all on function private.loan_number() from public, anon, authenticated;
revoke all on function private.loan_deducted(uuid, date) from public, anon, authenticated;
revoke all on function private.employee_loan_content(uuid) from public, anon, authenticated;
revoke all on function private.notify_repeated_late() from public, anon, authenticated;
revoke all on function public.request_employee_loan(uuid, uuid, bigint, bigint, date, text) from public, anon;
grant execute on function public.request_employee_loan(uuid, uuid, bigint, bigint, date, text) to authenticated;
revoke all on function public.close_employee_loan(uuid, public.employee_loan_status, text) from public, anon;
grant execute on function public.close_employee_loan(uuid, public.employee_loan_status, text) to authenticated;
revoke all on function public.decide_employee_loan(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) from public, anon, authenticated;
grant execute on function public.decide_employee_loan(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) to service_role;

alter publication supabase_realtime add table public.employee_loans;
