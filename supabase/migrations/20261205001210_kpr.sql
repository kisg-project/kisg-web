alter table public.customer_payments alter column proof_path drop not null;

create table public.kpr_banks (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 80),
  branch text check (branch is null or char_length(branch) <= 80),
  contact_name text check (contact_name is null or char_length(contact_name) <= 80),
  contact_phone text check (contact_phone is null or contact_phone ~ '^\+62[0-9]{8,13}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);

create table public.kpr_applications (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals (id),
  bank_id uuid not null references public.kpr_banks (id),
  officer_id uuid references public.profiles (id),
  requested_amount bigint not null check (requested_amount > 0),
  tenor_months smallint not null check (tenor_months between 12 and 360),
  stage public.kpr_stage not null default 'berkas',
  approved_amount bigint check (approved_amount is null or approved_amount > 0),
  sp3k_number text check (sp3k_number is null or char_length(sp3k_number) <= 60),
  sp3k_date date,
  sp3k_valid_until date,
  akad_date date,
  reject_reason text check (reject_reason is null or char_length(reject_reason) <= 300),
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint kpr_sp3k_valid check (sp3k_valid_until is null or sp3k_date is null or sp3k_valid_until >= sp3k_date)
);
create unique index kpr_applications_open on public.kpr_applications (deal_id, bank_id)
  where stage not in ('ditolak', 'batal');
create index kpr_applications_deal_idx on public.kpr_applications (deal_id);

create table public.kpr_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.kpr_applications (id) on delete cascade,
  stage public.kpr_stage not null,
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create index kpr_events_application_idx on public.kpr_events (application_id, created_at);

create table public.kpr_disbursements (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.kpr_applications (id),
  deal_id uuid not null references public.deals (id),
  kind public.kpr_disbursement_kind not null,
  label text not null check (char_length(label) between 2 and 80),
  amount bigint not null check (amount > 0),
  disbursed_on date not null,
  payment_id uuid references public.customer_payments (id),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create index kpr_disbursements_application_idx on public.kpr_disbursements (application_id);

create trigger set_updated_at before update on public.kpr_banks
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.kpr_applications
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.kpr_banks
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.kpr_applications
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.kpr_disbursements
  for each row execute function private.audit_row();

alter table public.kpr_banks enable row level security;
alter table public.kpr_applications enable row level security;
alter table public.kpr_events enable row level security;
alter table public.kpr_disbursements enable row level security;
revoke all on public.kpr_banks, public.kpr_applications, public.kpr_events, public.kpr_disbursements from anon, authenticated;
grant select on public.kpr_banks, public.kpr_applications, public.kpr_events, public.kpr_disbursements to authenticated;
grant insert, update on public.kpr_banks to authenticated;
grant all on public.kpr_banks, public.kpr_applications, public.kpr_events, public.kpr_disbursements to service_role;

create policy "bank KPR: dibaca tim penjualan dan keuangan"
  on public.kpr_banks for select to authenticated
  using (
    private.has_role('owner', 'admin', 'direktur', 'general_manager', 'marketing_manager', 'marketing_supervisor',
      'marketing_admin', 'marketing', 'kpr_officer', 'finance', 'finance_manager')
  );
create policy "bank KPR: ditambah owner"
  on public.kpr_banks for insert to authenticated
  with check (private.has_role('owner', 'admin'));
create policy "bank KPR: diubah owner"
  on public.kpr_banks for update to authenticated
  using (private.has_role('owner', 'admin'))
  with check (private.has_role('owner', 'admin'));

create policy "pengajuan KPR: sesuai akses booking"
  on public.kpr_applications for select to authenticated
  using (exists (select 1 from public.deals d where d.id = kpr_applications.deal_id));
create policy "riwayat KPR: sesuai akses pengajuan"
  on public.kpr_events for select to authenticated
  using (exists (select 1 from public.kpr_applications a where a.id = kpr_events.application_id));
create policy "pencairan KPR: sesuai akses booking"
  on public.kpr_disbursements for select to authenticated
  using (exists (select 1 from public.deals d where d.id = kpr_disbursements.deal_id));

create or replace function private.kpr_stage_label(p_stage public.kpr_stage)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_stage
    when 'berkas' then 'Pengumpulan berkas'
    when 'slik' then 'BI checking atau SLIK'
    when 'appraisal' then 'Appraisal'
    when 'sp3k' then 'SP3K terbit'
    when 'akad_kredit' then 'Akad kredit'
    when 'pencairan' then 'Pencairan'
    when 'selesai' then 'Selesai'
    when 'ditolak' then 'Ditolak bank'
    else 'Dibatalkan'
  end
$$;

create or replace function private.kpr_notify(p_app public.kpr_applications, p_stage public.kpr_stage)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deal public.deals%rowtype;
  v_bank text;
begin
  select * into v_deal from public.deals where id = p_app.deal_id;
  select name into v_bank from public.kpr_banks where id = p_app.bank_id;
  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  select distinct u, 'kpr_tahap'::public.notification_kind,
    'KPR ' || v_deal.code || ': ' || private.kpr_stage_label(p_stage),
    'Pengajuan ke ' || coalesce(v_bank, 'bank') || '.',
    '/portal/crm/booking/' || v_deal.id,
    'kpr:' || p_app.id || ':' || p_stage::text
  from unnest(array[v_deal.marketing_id, p_app.officer_id]) u
  where u is not null and u is distinct from auth.uid()
  on conflict (user_id, dedupe_key) do nothing;
end;
$$;

create or replace function public.kpr_create(
  p_deal uuid,
  p_bank uuid,
  p_amount bigint,
  p_tenor smallint,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_deal public.deals%rowtype;
  v_app public.kpr_applications%rowtype;
begin
  if v_user is null or not private.has_role('owner', 'admin', 'marketing_manager', 'marketing', 'kpr_officer') then
    raise exception 'Akun ini tidak bisa mengajukan KPR.' using errcode = '42501';
  end if;
  select * into v_deal from public.deals where id = p_deal;
  if v_deal.id is null or not (
    v_deal.marketing_id = v_user or private.has_role('owner', 'admin', 'marketing_manager', 'kpr_officer')
  ) then
    raise exception 'Booking tidak ditemukan atau bukan milik Anda.' using errcode = '42501';
  end if;
  if v_deal.payment_method <> 'kpr' or v_deal.status = 'batal' then
    raise exception 'Pengajuan KPR hanya untuk booking dengan cara bayar KPR.' using errcode = '22023';
  end if;
  if v_deal.booking_fee_status <> 'terverifikasi' then
    raise exception 'Ajukan KPR setelah booking fee diterima keuangan.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.kpr_banks b where b.id = p_bank and b.is_active) then
    raise exception 'Pilih bank mitra yang aktif.' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > v_deal.final_price then
    raise exception 'Plafon pengajuan harus di atas nol dan tidak melebihi harga jual.' using errcode = '22023';
  end if;
  if p_tenor is null or p_tenor < 12 or p_tenor > 360 then
    raise exception 'Tenor antara 12 dan 360 bulan.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.kpr_applications a
    where a.deal_id = p_deal and a.stage in ('akad_kredit', 'pencairan', 'selesai')
  ) then
    raise exception 'Booking ini sudah akad kredit.' using errcode = '22023';
  end if;
  insert into public.kpr_applications (deal_id, bank_id, officer_id, requested_amount, tenor_months, note, created_by)
  values (
    p_deal, p_bank,
    case when private.has_role('kpr_officer') then v_user else null end,
    p_amount, p_tenor, nullif(btrim(p_note), ''), v_user
  )
  returning * into v_app;
  insert into public.kpr_events (application_id, stage, note, created_by)
  values (v_app.id, 'berkas', nullif(btrim(p_note), ''), v_user);
  return v_app.id;
exception
  when unique_violation then
    raise exception 'Booking ini sudah diajukan ke bank tersebut.' using errcode = '22023';
end;
$$;

create or replace function public.kpr_advance(
  p_application uuid,
  p_stage public.kpr_stage,
  p_note text default null,
  p_approved_amount bigint default null,
  p_sp3k_number text default null,
  p_sp3k_date date default null,
  p_sp3k_valid_until date default null,
  p_akad_date date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_app public.kpr_applications%rowtype;
  v_order public.kpr_stage[] := array['berkas', 'slik', 'appraisal', 'sp3k', 'akad_kredit']::public.kpr_stage[];
  v_from integer;
  v_to integer;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_deal public.deals%rowtype;
begin
  if v_user is null or not private.has_role('owner', 'admin', 'marketing_manager', 'kpr_officer') then
    raise exception 'Hanya KPR officer atau manajer yang bisa mengubah tahap KPR.' using errcode = '42501';
  end if;
  select * into v_app from public.kpr_applications where id = p_application for update;
  if v_app.id is null then
    raise exception 'Pengajuan KPR tidak ditemukan.' using errcode = '22023';
  end if;
  if v_app.stage in ('pencairan', 'selesai', 'ditolak', 'batal') then
    raise exception 'Tahap pengajuan ini tidak bisa diubah lagi.' using errcode = '22023';
  end if;
  if p_stage in ('ditolak', 'batal') then
    if v_note is null or char_length(v_note) < 5 then
      raise exception 'Tulis alasannya, minimal 5 huruf.' using errcode = '22023';
    end if;
    update public.kpr_applications
    set stage = p_stage, reject_reason = v_note,
        officer_id = coalesce(officer_id, case when private.has_role('kpr_officer') then v_user end)
    where id = p_application
    returning * into v_app;
  else
    v_from := array_position(v_order, v_app.stage);
    v_to := array_position(v_order, p_stage);
    if v_to is null or v_to <> v_from + 1 then
      raise exception 'Tahap berikutnya adalah %.', private.kpr_stage_label(v_order[v_from + 1]) using errcode = '22023';
    end if;
    if p_stage = 'sp3k' then
      if p_approved_amount is null or p_approved_amount <= 0 then
        raise exception 'Isi plafon yang disetujui bank.' using errcode = '22023';
      end if;
      if coalesce(btrim(p_sp3k_number), '') = '' or p_sp3k_date is null then
        raise exception 'Isi nomor dan tanggal SP3K.' using errcode = '22023';
      end if;
      if p_sp3k_valid_until is not null and p_sp3k_valid_until < p_sp3k_date then
        raise exception 'Masa berlaku SP3K tidak boleh sebelum tanggal terbit.' using errcode = '22023';
      end if;
      select * into v_deal from public.deals where id = v_app.deal_id;
      if p_approved_amount > v_deal.final_price then
        raise exception 'Plafon tidak boleh melebihi harga jual.' using errcode = '22023';
      end if;
    end if;
    if p_stage = 'akad_kredit' then
      if p_akad_date is null then
        raise exception 'Isi tanggal akad kredit.' using errcode = '22023';
      end if;
      if v_app.sp3k_valid_until is not null and p_akad_date > v_app.sp3k_valid_until then
        raise exception 'SP3K sudah lewat masa berlaku pada tanggal akad.' using errcode = '22023';
      end if;
    end if;
    update public.kpr_applications
    set stage = p_stage,
        approved_amount = case when p_stage = 'sp3k' then p_approved_amount else approved_amount end,
        sp3k_number = case when p_stage = 'sp3k' then btrim(p_sp3k_number) else sp3k_number end,
        sp3k_date = case when p_stage = 'sp3k' then p_sp3k_date else sp3k_date end,
        sp3k_valid_until = case when p_stage = 'sp3k' then p_sp3k_valid_until else sp3k_valid_until end,
        akad_date = case when p_stage = 'akad_kredit' then p_akad_date else akad_date end,
        officer_id = coalesce(officer_id, case when private.has_role('kpr_officer') then v_user end)
    where id = p_application
    returning * into v_app;
    if p_stage = 'akad_kredit' then
      update public.kpr_applications
      set stage = 'batal', reject_reason = 'Akad kredit di bank lain.'
      where deal_id = v_app.deal_id and id <> v_app.id and stage not in ('ditolak', 'batal');
    end if;
  end if;
  insert into public.kpr_events (application_id, stage, note, created_by)
  values (p_application, p_stage, v_note, v_user);
  perform private.kpr_notify(v_app, p_stage);
end;
$$;

create or replace function public.kpr_disburse(
  p_application uuid,
  p_kind public.kpr_disbursement_kind,
  p_label text,
  p_amount bigint,
  p_date date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_app public.kpr_applications%rowtype;
  v_schedule public.payment_schedules%rowtype;
  v_disbursed bigint;
  v_payment uuid;
  v_id uuid;
  v_paid bigint;
begin
  if v_user is null or not private.has_role('owner', 'finance', 'finance_manager') then
    raise exception 'Hanya keuangan yang bisa mencatat pencairan KPR.' using errcode = '42501';
  end if;
  select * into v_app from public.kpr_applications where id = p_application for update;
  if v_app.id is null or v_app.stage not in ('akad_kredit', 'pencairan') then
    raise exception 'Pencairan dicatat setelah akad kredit.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_label, ''))) < 2 then
    raise exception 'Isi keterangan pencairan.' using errcode = '22023';
  end if;
  if p_date is null or p_date > (now() at time zone 'Asia/Jakarta')::date then
    raise exception 'Tanggal pencairan tidak boleh di masa depan.' using errcode = '22023';
  end if;
  select coalesce(sum(amount), 0) into v_disbursed from public.kpr_disbursements where application_id = p_application;
  if p_amount is null or p_amount <= 0 or v_disbursed + p_amount > v_app.approved_amount then
    raise exception 'Nominal melebihi sisa plafon yang disetujui.' using errcode = '22023';
  end if;
  select * into v_schedule from public.payment_schedules
  where deal_id = v_app.deal_id and kind = 'pencairan_kpr'
  order by seq limit 1 for update;
  if v_schedule.id is null then
    raise exception 'Buat jadwal bayar booking ini dulu.' using errcode = '22023';
  end if;
  if v_schedule.paid_amount + p_amount > v_schedule.amount then
    raise exception 'Nominal melebihi sisa tagihan pencairan KPR.' using errcode = '22023';
  end if;
  insert into public.customer_payments (schedule_id, deal_id, amount, paid_on, proof_path, status, verified_by, verified_at, created_by)
  values (v_schedule.id, v_app.deal_id, p_amount, p_date, null, 'diterima', v_user, now(), v_user)
  returning id into v_payment;
  v_paid := v_schedule.paid_amount + p_amount;
  update public.payment_schedules
  set paid_amount = v_paid,
      status = case when v_paid >= amount then 'lunas'::public.installment_status else 'sebagian'::public.installment_status end
  where id = v_schedule.id;
  insert into public.kpr_disbursements (application_id, deal_id, kind, label, amount, disbursed_on, payment_id, created_by)
  values (p_application, v_app.deal_id, p_kind, btrim(p_label), p_amount, p_date, v_payment, v_user)
  returning id into v_id;
  if v_paid >= v_schedule.amount or v_disbursed + p_amount >= v_app.approved_amount then
    update public.kpr_applications set stage = 'selesai' where id = p_application returning * into v_app;
    insert into public.kpr_events (application_id, stage, note, created_by)
    values (p_application, 'selesai', 'Pencairan lunas.', v_user);
    perform private.kpr_notify(v_app, 'selesai');
  elsif v_app.stage = 'akad_kredit' then
    update public.kpr_applications set stage = 'pencairan' where id = p_application returning * into v_app;
    insert into public.kpr_events (application_id, stage, note, created_by)
    values (p_application, 'pencairan', btrim(p_label), v_user);
    perform private.kpr_notify(v_app, 'pencairan');
  end if;
  return v_id;
end;
$$;

revoke all on function private.kpr_notify(public.kpr_applications, public.kpr_stage) from public, anon, authenticated;
revoke execute on function public.kpr_create(uuid, uuid, bigint, smallint, text) from public, anon;
grant execute on function public.kpr_create(uuid, uuid, bigint, smallint, text) to authenticated;
revoke execute on function public.kpr_advance(uuid, public.kpr_stage, text, bigint, text, date, date, date) from public, anon;
grant execute on function public.kpr_advance(uuid, public.kpr_stage, text, bigint, text, date, date, date) to authenticated;
revoke execute on function public.kpr_disburse(uuid, public.kpr_disbursement_kind, text, bigint, date) from public, anon;
grant execute on function public.kpr_disburse(uuid, public.kpr_disbursement_kind, text, bigint, date) to authenticated;

do $$
declare
  v_table text;
begin
  foreach v_table in array array['kpr_banks', 'kpr_applications', 'kpr_events', 'kpr_disbursements'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;