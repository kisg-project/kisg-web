alter table public.sales_settings
  add column dp_min_percent numeric(5, 2) not null default 10 check (dp_min_percent between 0 and 100),
  add column cash_keras_days smallint not null default 30 check (cash_keras_days between 1 and 365),
  add column max_cash_bertahap_months smallint not null default 12 check (max_cash_bertahap_months between 1 and 60),
  add column max_inhouse_months smallint not null default 36 check (max_inhouse_months between 1 and 120);
grant update (dp_min_percent, cash_keras_days, max_cash_bertahap_months, max_inhouse_months)
  on public.sales_settings to authenticated;

create table public.payment_schedules (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals (id) on delete cascade,
  seq smallint not null check (seq between 1 and 200),
  kind public.schedule_kind not null,
  label text not null check (char_length(label) between 2 and 80),
  amount bigint not null check (amount > 0),
  due_date date,
  paid_amount bigint not null default 0 check (paid_amount >= 0),
  status public.installment_status not null default 'belum_bayar',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  unique (deal_id, seq)
);
create index payment_schedules_due_idx on public.payment_schedules (due_date) where status <> 'lunas';

create table public.customer_payments (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.payment_schedules (id) on delete cascade,
  deal_id uuid not null references public.deals (id) on delete cascade,
  amount bigint not null check (amount > 0),
  paid_on date not null,
  proof_path text not null,
  status public.customer_payment_status not null default 'menunggu_verifikasi',
  reject_reason text check (reject_reason is null or char_length(reject_reason) <= 300),
  verified_by uuid references public.profiles (id),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create index customer_payments_deal_idx on public.customer_payments (deal_id, created_at desc);
create index customer_payments_pending_idx on public.customer_payments (status) where status = 'menunggu_verifikasi';

create trigger set_updated_at before update on public.payment_schedules
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.customer_payments
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.payment_schedules
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.customer_payments
  for each row execute function private.audit_row();

alter table public.payment_schedules enable row level security;
alter table public.customer_payments enable row level security;
revoke all on public.payment_schedules, public.customer_payments from anon, authenticated;
grant select on public.payment_schedules, public.customer_payments to authenticated;
grant all on public.payment_schedules, public.customer_payments to service_role;

create policy "jadwal bayar: mengikuti akses booking"
  on public.payment_schedules for select to authenticated
  using (exists (select 1 from public.deals d where d.id = payment_schedules.deal_id));
create policy "pembayaran konsumen: mengikuti akses booking"
  on public.customer_payments for select to authenticated
  using (exists (select 1 from public.deals d where d.id = customer_payments.deal_id));

create or replace function public.create_payment_schedule(
  p_deal uuid,
  p_down_payment bigint default 0,
  p_months smallint default 1,
  p_start date default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_deal public.deals%rowtype;
  v_settings public.sales_settings%rowtype;
  v_start date := coalesce(p_start, (now() at time zone 'Asia/Jakarta')::date + 30);
  v_rest bigint;
  v_seq smallint := 0;
  v_each bigint;
  v_count integer := 0;
  v_months smallint := greatest(coalesce(p_months, 1), 1);
  i integer;
begin
  select * into v_deal from public.deals where id = p_deal for update;
  if v_deal.id is null or not (
    v_deal.marketing_id = v_user or private.has_role('owner', 'admin', 'marketing_manager')
  ) then
    raise exception 'Booking tidak ditemukan atau bukan milik Anda.' using errcode = '42501';
  end if;
  if v_deal.spr_status not in ('disetujui', 'ditandatangani') or v_deal.status = 'batal' then
    raise exception 'Jadwal bayar dibuat setelah SPR disetujui.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.customer_payments
    where deal_id = p_deal and status in ('menunggu_verifikasi', 'diterima')
  ) then
    raise exception 'Jadwal tidak bisa diubah karena sudah ada pembayaran.' using errcode = '22023';
  end if;
  if v_start < (now() at time zone 'Asia/Jakarta')::date then
    raise exception 'Tanggal jatuh tempo pertama tidak boleh lewat.' using errcode = '22023';
  end if;
  select * into v_settings from public.sales_settings where id;

  delete from public.payment_schedules where deal_id = p_deal;
  v_seq := 0;
  if v_deal.booking_fee > 0 then
    v_seq := 1;
    insert into public.payment_schedules (deal_id, seq, kind, label, amount, due_date, paid_amount, status, created_by)
    values (p_deal, v_seq, 'booking_fee', 'Booking fee', v_deal.booking_fee,
      coalesce(v_deal.booking_paid_on, (now() at time zone 'Asia/Jakarta')::date), v_deal.booking_fee, 'lunas', v_user);
    v_count := 1;
  end if;
  v_rest := v_deal.final_price - v_deal.booking_fee;

  if v_deal.payment_method in ('kpr', 'inhouse') then
    if coalesce(p_down_payment, 0) < ceil(v_deal.final_price * v_settings.dp_min_percent / 100.0)
       or p_down_payment > v_deal.final_price then
      raise exception 'Uang muka minimal % persen dari harga (Rp%).', v_settings.dp_min_percent,
        to_char(ceil(v_deal.final_price * v_settings.dp_min_percent / 100.0), 'FM999G999G999G999')
        using errcode = '22023';
    end if;
    if p_down_payment - v_deal.booking_fee > 0 then
      v_seq := v_seq + 1;
      insert into public.payment_schedules (deal_id, seq, kind, label, amount, due_date, created_by)
      values (p_deal, v_seq, 'uang_muka', 'Uang muka', p_down_payment - v_deal.booking_fee, v_start, v_user);
      v_count := v_count + 1;
    end if;
    v_rest := v_deal.final_price - greatest(p_down_payment, v_deal.booking_fee);
  end if;

  if v_rest <= 0 then
    return v_count;
  end if;

  if v_deal.payment_method = 'cash_keras' then
    v_seq := v_seq + 1;
    insert into public.payment_schedules (deal_id, seq, kind, label, amount, due_date, created_by)
    values (p_deal, v_seq, 'pelunasan', 'Pelunasan', v_rest,
      coalesce(p_start, (now() at time zone 'Asia/Jakarta')::date + v_settings.cash_keras_days), v_user);
    v_count := v_count + 1;
  elsif v_deal.payment_method = 'kpr' then
    v_seq := v_seq + 1;
    insert into public.payment_schedules (deal_id, seq, kind, label, amount, due_date, created_by)
    values (p_deal, v_seq, 'pencairan_kpr', 'Pencairan KPR bank', v_rest, null, v_user);
    v_count := v_count + 1;
  else
    if v_deal.payment_method = 'cash_bertahap' and v_months > v_settings.max_cash_bertahap_months then
      raise exception 'Cash bertahap maksimal % bulan.', v_settings.max_cash_bertahap_months using errcode = '22023';
    end if;
    if v_deal.payment_method = 'inhouse' and v_months > v_settings.max_inhouse_months then
      raise exception 'Cicilan inhouse maksimal % bulan.', v_settings.max_inhouse_months using errcode = '22023';
    end if;
    v_each := floor(v_rest::numeric / v_months)::bigint;
    for i in 1..v_months loop
      v_seq := v_seq + 1;
      insert into public.payment_schedules (deal_id, seq, kind, label, amount, due_date, created_by)
      values (
        p_deal, v_seq, 'angsuran', 'Angsuran ' || i::text,
        case when i = v_months then v_rest - v_each * (v_months - 1) else v_each end,
        (v_start + make_interval(months => i - case when v_deal.payment_method = 'inhouse' then 0 else 1 end))::date,
        v_user
      );
      v_count := v_count + 1;
    end loop;
  end if;
  return v_count;
end;
$$;

create or replace function public.submit_customer_payment(
  p_schedule uuid,
  p_amount bigint,
  p_paid_on date,
  p_path text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_schedule public.payment_schedules%rowtype;
  v_deal public.deals%rowtype;
  v_pending bigint;
  v_payment uuid;
begin
  select * into v_schedule from public.payment_schedules where id = p_schedule for update;
  if v_schedule.id is null then
    raise exception 'Tagihan tidak ditemukan.' using errcode = '22023';
  end if;
  select * into v_deal from public.deals where id = v_schedule.deal_id;
  if not (
    v_deal.marketing_id = auth.uid()
    or private.has_role('owner', 'admin', 'marketing_manager', 'finance', 'finance_manager')
  ) then
    raise exception 'Booking tidak ditemukan atau bukan milik Anda.' using errcode = '42501';
  end if;
  if v_schedule.status = 'lunas' then
    raise exception 'Tagihan ini sudah lunas.' using errcode = '22023';
  end if;
  select coalesce(sum(amount), 0) into v_pending from public.customer_payments
  where schedule_id = p_schedule and status = 'menunggu_verifikasi';
  if p_amount is null or p_amount <= 0 or p_amount > v_schedule.amount - v_schedule.paid_amount - v_pending then
    raise exception 'Nominal melebihi sisa tagihan.' using errcode = '22023';
  end if;
  if p_paid_on is null or p_paid_on > (now() at time zone 'Asia/Jakarta')::date
     or p_paid_on < (now() at time zone 'Asia/Jakarta')::date - 60 then
    raise exception 'Tanggal transfer tidak valid.' using errcode = '22023';
  end if;
  if p_path is null or split_part(p_path, '/', 1) <> v_deal.id::text or p_path not like '%/bayar-%'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'sales-documents' and o.name = p_path) then
    raise exception 'Unggah bukti transfer dulu.' using errcode = '22023';
  end if;
  insert into public.customer_payments (schedule_id, deal_id, amount, paid_on, proof_path, created_by)
  values (p_schedule, v_deal.id, p_amount, p_paid_on, p_path, auth.uid())
  returning id into v_payment;
  perform private.notify_roles(
    array['finance', 'finance_manager']::public.app_role[], 'pembayaran_perlu_verifikasi',
    'Pembayaran ' || v_deal.code || ' perlu dicek', v_schedule.label || ' Rp' || replace(to_char(p_amount, 'FM999,999,999,999'), ',', '.') || '.',
    '/portal/crm/booking/' || v_deal.id, 'bayar:' || v_payment
  );
  return v_payment;
end;
$$;

create or replace function public.verify_customer_payment(p_payment uuid, p_accept boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.customer_payments%rowtype;
  v_schedule public.payment_schedules%rowtype;
  v_deal public.deals%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_paid bigint;
begin
  if not private.has_role('owner', 'finance', 'finance_manager') then
    raise exception 'Hanya keuangan yang bisa memverifikasi pembayaran.' using errcode = '42501';
  end if;
  select * into v_payment from public.customer_payments where id = p_payment for update;
  if v_payment.id is null or v_payment.status <> 'menunggu_verifikasi' then
    raise exception 'Pembayaran ini tidak sedang menunggu verifikasi.' using errcode = '22023';
  end if;
  if not p_accept and (char_length(v_reason) < 5 or char_length(v_reason) > 300) then
    raise exception 'Tulis alasan penolakan, 5 sampai 300 huruf.' using errcode = '22023';
  end if;
  select * into v_schedule from public.payment_schedules where id = v_payment.schedule_id for update;
  select * into v_deal from public.deals where id = v_payment.deal_id;
  if p_accept then
    update public.customer_payments
    set status = 'diterima', verified_by = auth.uid(), verified_at = now()
    where id = p_payment;
    v_paid := v_schedule.paid_amount + v_payment.amount;
    update public.payment_schedules
    set paid_amount = v_paid,
        status = case when v_paid >= amount then 'lunas'::public.installment_status else 'sebagian'::public.installment_status end
    where id = v_schedule.id;
  else
    update public.customer_payments
    set status = 'ditolak', reject_reason = v_reason, verified_by = auth.uid(), verified_at = now()
    where id = p_payment;
  end if;
  if v_deal.marketing_id is not null then
    insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
    values (
      v_deal.marketing_id, 'pembayaran_diverifikasi',
      case when p_accept then 'Pembayaran ' || v_deal.code || ' diterima' else 'Bukti bayar ' || v_deal.code || ' ditolak' end,
      case when p_accept then v_schedule.label || ' tercatat.' else v_reason end,
      '/portal/crm/booking/' || v_deal.id, 'bayar-verifikasi:' || p_payment
    )
    on conflict (user_id, dedupe_key) do nothing;
  end if;
end;
$$;

create or replace function public.payment_due_reminders()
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
  select d.marketing_id, 'tagihan_jatuh_tempo',
    case when s.due_date < v_today then 'Tagihan ' || d.code || ' lewat jatuh tempo' else 'Tagihan ' || d.code || ' jatuh tempo ' || to_char(s.due_date, 'DD-MM-YYYY') end,
    l.full_name || ', ' || s.label || ' sisa Rp' || replace(to_char(s.amount - s.paid_amount, 'FM999,999,999,999'), ',', '.') || '.',
    '/portal/crm/booking/' || d.id,
    'tagihan:' || s.id || ':' || case when s.due_date < v_today then 'lewat:' || to_char(v_today, 'IYYY-IW') else 'segera' end
  from public.payment_schedules s
  join public.deals d on d.id = s.deal_id and d.status <> 'batal'
  join public.leads l on l.id = d.lead_id
  where s.status <> 'lunas' and s.due_date is not null and s.due_date <= v_today + 3 and d.marketing_id is not null
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.create_payment_schedule(uuid, bigint, smallint, date) from public, anon;
grant execute on function public.create_payment_schedule(uuid, bigint, smallint, date) to authenticated;
revoke execute on function public.submit_customer_payment(uuid, bigint, date, text) from public, anon;
grant execute on function public.submit_customer_payment(uuid, bigint, date, text) to authenticated;
revoke execute on function public.verify_customer_payment(uuid, boolean, text) from public, anon;
grant execute on function public.verify_customer_payment(uuid, boolean, text) to authenticated;
revoke all on function public.payment_due_reminders() from public, anon, authenticated;
grant execute on function public.payment_due_reminders() to service_role;

select cron.schedule('payment-due-reminders', '0 1 * * *', $$select public.payment_due_reminders()$$);

do $$
declare
  v_table text;
begin
  foreach v_table in array array['payment_schedules', 'customer_payments'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;
