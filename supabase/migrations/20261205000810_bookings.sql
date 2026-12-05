alter table public.unit_settings
  add column booking_fee bigint not null default 0 check (booking_fee between 0 and 1000000000),
  add column booking_proof_hours integer not null default 24 check (booking_proof_hours between 1 and 168);
grant update (booking_fee, booking_proof_hours) on public.unit_settings to authenticated;

create sequence public.deal_code_seq;

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default (
    'BK-' || to_char(now() at time zone 'Asia/Jakarta', 'YYYYMM') || '-' || lpad(nextval('public.deal_code_seq')::text, 4, '0')
  ),
  lead_id uuid not null references public.leads (id),
  unit_id uuid not null references public.units (id),
  project_id uuid not null references public.projects (id),
  marketing_id uuid references public.profiles (id),
  list_price bigint not null check (list_price > 0),
  discount bigint not null default 0 check (discount >= 0),
  final_price bigint not null check (final_price > 0),
  payment_method public.payment_method not null,
  booking_fee bigint not null check (booking_fee >= 0),
  booking_fee_status public.booking_fee_status not null default 'menunggu_bukti',
  booking_due_at timestamptz not null,
  booking_proof_path text,
  booking_paid_on date,
  booking_verified_at timestamptz,
  booking_verified_by uuid references public.profiles (id),
  booking_reject_reason text check (booking_reject_reason is null or char_length(booking_reject_reason) <= 300),
  status public.deal_status not null default 'booking',
  cancel_reason text check (cancel_reason is null or char_length(cancel_reason) <= 300),
  cancelled_at timestamptz,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint deals_price check (final_price = list_price - discount)
);
alter sequence public.deal_code_seq owned by public.deals.code;
create unique index deals_unit_open on public.deals (unit_id) where status <> 'batal';
create index deals_lead_idx on public.deals (lead_id);
create index deals_marketing_idx on public.deals (marketing_id, created_at desc);
create index deals_due_idx on public.deals (booking_due_at)
  where status = 'booking' and booking_fee_status in ('menunggu_bukti', 'ditolak');

create trigger set_updated_at before update on public.deals
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.deals
  for each row execute function private.audit_row();

alter table public.deals enable row level security;
revoke all on public.deals from anon, authenticated;
grant select on public.deals to authenticated;
grant all on public.deals to service_role;

create policy "booking: owner, keuangan, tim penjualan sesuai lead"
  on public.deals for select to authenticated
  using (
    private.has_role('owner', 'admin', 'direktur', 'general_manager', 'finance', 'finance_manager')
    or marketing_id = (select auth.uid())
    or exists (select 1 from public.leads l where l.id = deals.lead_id)
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sales-documents', 'sales-documents', false, 5242880, array['application/pdf', 'image/webp', 'image/jpeg'])
on conflict (id) do nothing;

create policy "dokumen penjualan: diunggah tim penjualan dan keuangan"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'sales-documents'
    and private.has_role('owner', 'admin', 'marketing_manager', 'marketing', 'finance')
  );
create policy "dokumen penjualan: dibaca sesuai akses booking"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'sales-documents'
    and exists (
      select 1 from public.deals d where d.id::text = (storage.foldername(name))[1]
    )
  );

create or replace function private.notify_roles(
  p_roles public.app_role[],
  p_kind public.notification_kind,
  p_title text,
  p_body text,
  p_href text,
  p_key text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  select distinct r.user_id, p_kind, p_title, p_body, p_href, p_key
  from public.user_roles r
  join public.profiles p on p.id = r.user_id and p.is_active and p.deleted_at is null
  where r.role = any (p_roles)
  on conflict (user_id, dedupe_key) do nothing
$$;

create or replace function public.book_unit(
  p_unit uuid,
  p_lead uuid,
  p_method public.payment_method,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_unit public.units%rowtype;
  v_lead public.leads%rowtype;
  v_settings public.unit_settings%rowtype;
  v_manager boolean := private.has_role('owner', 'admin', 'marketing_manager');
  v_deal uuid;
begin
  if v_user is null or not private.has_role('owner', 'admin', 'marketing_manager', 'marketing') then
    raise exception 'Akun ini tidak bisa membuat booking.' using errcode = '42501';
  end if;
  select * into v_settings from public.unit_settings where id;
  select * into v_unit from public.units where id = p_unit and deleted_at is null for update;
  if v_unit.id is null then
    raise exception 'Unit tidak ditemukan.' using errcode = '22023';
  end if;
  if not (
    v_unit.status = 'tersedia'
    or (v_unit.status = 'hold' and (v_unit.held_by = v_user or v_unit.hold_lead_id = p_lead or v_manager))
  ) then
    raise exception 'Unit sudah tidak tersedia.' using errcode = '22023';
  end if;
  if v_unit.price is null or v_unit.price <= 0 then
    raise exception 'Harga unit belum diisi. Minta manajer mengisi harga dulu.' using errcode = '22023';
  end if;
  select * into v_lead from public.leads
  where id = p_lead and deleted_at is null and merged_into_id is null for update;
  if v_lead.id is null or (not v_manager and v_lead.owner_id is distinct from v_user) then
    raise exception 'Lead tidak ditemukan atau bukan milik Anda.' using errcode = '22023';
  end if;
  if v_lead.stage = 'batal' then
    raise exception 'Lead ini sudah batal.' using errcode = '22023';
  end if;
  if exists (select 1 from public.deals where lead_id = p_lead and status <> 'batal') then
    raise exception 'Lead ini sudah punya booking aktif.' using errcode = '22023';
  end if;

  insert into public.deals (
    lead_id, unit_id, project_id, marketing_id, list_price, final_price, payment_method,
    booking_fee, booking_due_at, note, created_by
  )
  values (
    p_lead, p_unit, v_unit.project_id, coalesce(v_lead.owner_id, v_user), v_unit.price, v_unit.price,
    p_method, v_settings.booking_fee, now() + make_interval(hours => v_settings.booking_proof_hours),
    nullif(btrim(coalesce(p_note, '')), ''), v_user
  )
  returning id into v_deal;

  update public.units
  set status = 'booking', held_by = null, hold_expires_at = null, hold_lead_id = null, hold_note = null
  where id = p_unit;
  update public.leads
  set stage = 'booking_fee', unit_type_id = coalesce(unit_type_id, v_unit.unit_type_id),
      project_id = coalesce(project_id, v_unit.project_id), last_activity_at = now()
  where id = p_lead and stage <> 'akad';
  insert into public.lead_activities (lead_id, actor_id, type, body, meta)
  values (
    p_lead, v_user, 'sistem', 'Booking unit ' || v_unit.code || '.',
    jsonb_build_object('deal_id', v_deal, 'unit', v_unit.code)
  );
  return v_deal;
end;
$$;

create or replace function public.submit_booking_proof(p_deal uuid, p_path text, p_paid_on date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deal public.deals%rowtype;
  v_lead text;
begin
  select * into v_deal from public.deals where id = p_deal for update;
  if v_deal.id is null or not (
    v_deal.marketing_id = auth.uid() or private.has_role('owner', 'admin', 'marketing_manager')
  ) then
    raise exception 'Booking tidak ditemukan atau bukan milik Anda.' using errcode = '42501';
  end if;
  if v_deal.status <> 'booking' or v_deal.booking_fee_status not in ('menunggu_bukti', 'ditolak') then
    raise exception 'Bukti booking sudah dikirim atau booking sudah diproses.' using errcode = '22023';
  end if;
  if p_paid_on is null or p_paid_on > (now() at time zone 'Asia/Jakarta')::date
     or p_paid_on < (now() at time zone 'Asia/Jakarta')::date - 30 then
    raise exception 'Tanggal transfer tidak valid.' using errcode = '22023';
  end if;
  if p_path is null or split_part(p_path, '/', 1) <> p_deal::text
     or not exists (select 1 from storage.objects o where o.bucket_id = 'sales-documents' and o.name = p_path) then
    raise exception 'Unggah bukti transfer dulu.' using errcode = '22023';
  end if;
  update public.deals
  set booking_fee_status = 'menunggu_verifikasi', booking_proof_path = p_path,
      booking_paid_on = p_paid_on, booking_reject_reason = null
  where id = p_deal;
  select full_name into v_lead from public.leads where id = v_deal.lead_id;
  perform private.notify_roles(
    array['finance', 'finance_manager']::public.app_role[], 'booking_perlu_verifikasi',
    'Bukti booking ' || v_deal.code || ' perlu dicek', v_lead || ' mengirim bukti booking fee.',
    '/portal/crm/booking', 'booking-bukti:' || p_deal || ':' || extract(epoch from now())::bigint
  );
end;
$$;

create or replace function public.verify_booking_fee(p_deal uuid, p_accept boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deal public.deals%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not private.has_role('owner', 'finance', 'finance_manager') then
    raise exception 'Hanya keuangan yang bisa memverifikasi booking fee.' using errcode = '42501';
  end if;
  select * into v_deal from public.deals where id = p_deal for update;
  if v_deal.id is null or v_deal.status <> 'booking' or v_deal.booking_fee_status <> 'menunggu_verifikasi' then
    raise exception 'Booking ini tidak sedang menunggu verifikasi.' using errcode = '22023';
  end if;
  if not p_accept and (char_length(v_reason) < 5 or char_length(v_reason) > 300) then
    raise exception 'Tulis alasan penolakan, 5 sampai 300 huruf.' using errcode = '22023';
  end if;
  if p_accept then
    update public.deals
    set booking_fee_status = 'terverifikasi', booking_verified_at = now(), booking_verified_by = auth.uid()
    where id = p_deal;
  else
    update public.deals
    set booking_fee_status = 'ditolak', booking_reject_reason = v_reason,
        booking_due_at = greatest(booking_due_at, now() + interval '24 hours')
    where id = p_deal;
  end if;
  if v_deal.marketing_id is not null then
    insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
    values (
      v_deal.marketing_id, 'booking_diverifikasi',
      case when p_accept then 'Booking ' || v_deal.code || ' terverifikasi' else 'Bukti booking ' || v_deal.code || ' ditolak' end,
      case when p_accept then 'Booking fee sudah diterima keuangan.' else v_reason end,
      '/portal/crm/booking', 'booking-verifikasi:' || p_deal || ':' || extract(epoch from now())::bigint
    )
    on conflict (user_id, dedupe_key) do nothing;
  end if;
end;
$$;

create or replace function private.release_booking(p_deal uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deal public.deals%rowtype;
begin
  select * into v_deal from public.deals where id = p_deal for update;
  update public.deals
  set status = 'batal', cancel_reason = p_reason, cancelled_at = now()
  where id = p_deal;
  update public.units set status = 'tersedia' where id = v_deal.unit_id and status = 'booking';
  update public.leads set stage = 'negosiasi', last_activity_at = now()
  where id = v_deal.lead_id and stage = 'booking_fee';
  insert into public.lead_activities (lead_id, actor_id, type, body, meta)
  values (
    v_deal.lead_id, auth.uid(), 'sistem', 'Booking ' || v_deal.code || ' dibatalkan: ' || p_reason,
    jsonb_build_object('deal_id', p_deal)
  );
  if v_deal.marketing_id is not null then
    insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
    values (
      v_deal.marketing_id, 'booking_dibatalkan', 'Booking ' || v_deal.code || ' dibatalkan', p_reason,
      '/portal/crm/booking', 'booking-batal:' || p_deal
    )
    on conflict (user_id, dedupe_key) do nothing;
  end if;
end;
$$;

create or replace function public.cancel_booking(p_deal uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deal public.deals%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not private.has_role('owner', 'admin', 'marketing_manager') then
    raise exception 'Hanya owner atau manajer marketing yang bisa membatalkan booking.' using errcode = '42501';
  end if;
  if char_length(v_reason) < 5 or char_length(v_reason) > 300 then
    raise exception 'Tulis alasan pembatalan, 5 sampai 300 huruf.' using errcode = '22023';
  end if;
  select * into v_deal from public.deals where id = p_deal;
  if v_deal.id is null or v_deal.status <> 'booking' or v_deal.booking_fee_status = 'terverifikasi' then
    raise exception 'Booking yang sudah terverifikasi dibatalkan lewat proses pembatalan dengan refund.' using errcode = '22023';
  end if;
  perform private.release_booking(p_deal, v_reason);
end;
$$;

create or replace function public.expire_unpaid_bookings()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  for v_id in
    select id from public.deals
    where status = 'booking' and booking_fee_status in ('menunggu_bukti', 'ditolak') and booking_due_at <= now()
    for update skip locked
  loop
    perform private.release_booking(v_id, 'Bukti booking fee tidak dikirim sampai batas waktu.');
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke execute on function private.notify_roles(public.app_role[], public.notification_kind, text, text, text, text) from public, anon, authenticated;
revoke execute on function private.release_booking(uuid, text) from public, anon, authenticated;
revoke execute on function public.book_unit(uuid, uuid, public.payment_method, text) from public, anon;
grant execute on function public.book_unit(uuid, uuid, public.payment_method, text) to authenticated;
revoke execute on function public.submit_booking_proof(uuid, text, date) from public, anon;
grant execute on function public.submit_booking_proof(uuid, text, date) to authenticated;
revoke execute on function public.verify_booking_fee(uuid, boolean, text) from public, anon;
grant execute on function public.verify_booking_fee(uuid, boolean, text) to authenticated;
revoke execute on function public.cancel_booking(uuid, text) from public, anon;
grant execute on function public.cancel_booking(uuid, text) to authenticated;
revoke all on function public.expire_unpaid_bookings() from public, anon, authenticated;
grant execute on function public.expire_unpaid_bookings() to service_role;

create or replace function public.deal_list(p_lead uuid default null)
returns table (
  id uuid,
  code text,
  status public.deal_status,
  booking_fee_status public.booking_fee_status,
  booking_fee bigint,
  booking_due_at timestamptz,
  booking_paid_on date,
  booking_reject_reason text,
  has_proof boolean,
  final_price bigint,
  payment_method public.payment_method,
  cancel_reason text,
  created_at timestamptz,
  lead_id uuid,
  lead_name text,
  lead_phone text,
  unit_code text,
  project_name text,
  marketing_id uuid,
  marketing_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.code, d.status, d.booking_fee_status, d.booking_fee, d.booking_due_at,
    d.booking_paid_on, d.booking_reject_reason, d.booking_proof_path is not null, d.final_price,
    d.payment_method, d.cancel_reason, d.created_at, l.id, l.full_name, l.phone, u.code, p.name,
    d.marketing_id, m.full_name
  from public.deals d
  join public.leads l on l.id = d.lead_id
  join public.units u on u.id = d.unit_id
  join public.projects p on p.id = d.project_id
  left join public.profiles m on m.id = d.marketing_id
  where (p_lead is null or d.lead_id = p_lead)
    and (
      private.has_role('owner', 'admin', 'direktur', 'general_manager', 'finance', 'finance_manager')
      or d.marketing_id = (select auth.uid())
      or (private.has_role('marketing_manager') and private.in_same_team(d.marketing_id))
    )
  order by d.created_at desc
  limit 300
$$;

revoke execute on function public.deal_list(uuid) from public, anon;
grant execute on function public.deal_list(uuid) to authenticated;

select cron.schedule('expire-unpaid-bookings', '*/15 * * * *', $$select public.expire_unpaid_bookings()$$);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'deals'
  ) then
    alter publication supabase_realtime add table public.deals;
  end if;
end;
$$;
