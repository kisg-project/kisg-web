create sequence public.sales_offer_number_seq;

create table public.sales_offers (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  lead_id uuid not null references public.leads (id) on delete cascade,
  unit_id uuid not null references public.units (id),
  project_id uuid not null references public.projects (id),
  payment_method public.payment_method not null,
  list_price bigint not null check (list_price > 0),
  promo_id uuid references public.sales_promos (id) on delete set null,
  promo_name text check (promo_name is null or char_length(promo_name) <= 120),
  discount bigint not null default 0 check (discount >= 0),
  final_price bigint not null check (final_price > 0),
  booking_fee bigint not null check (booking_fee >= 0),
  down_payment bigint not null default 0 check (down_payment >= 0),
  months smallint check (months is null or months between 1 and 120),
  kpr_tenor_years smallint check (kpr_tenor_years is null or kpr_tenor_years between 1 and 30),
  kpr_rate_percent numeric(5, 2) check (kpr_rate_percent is null or kpr_rate_percent between 0 and 30),
  monthly_estimate bigint check (monthly_estimate is null or monthly_estimate >= 0),
  schedule jsonb not null check (jsonb_typeof(schedule) = 'array' and jsonb_array_length(schedule) between 1 and 130),
  note text check (note is null or char_length(note) <= 500),
  valid_until date not null,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint sales_offers_price check (final_price = list_price - discount)
);
alter sequence public.sales_offer_number_seq owned by public.sales_offers.number;
create index sales_offers_lead_idx on public.sales_offers (lead_id, created_at desc);

create trigger audit after insert or update or delete on public.sales_offers
  for each row execute function private.audit_row();

alter table public.sales_offers enable row level security;
revoke all on public.sales_offers from anon, authenticated;
grant select on public.sales_offers to authenticated;
grant all on public.sales_offers to service_role;

create policy "penawaran: mengikuti akses lead"
  on public.sales_offers for select to authenticated
  using (exists (select 1 from public.leads l where l.id = sales_offers.lead_id));

create or replace function public.create_sales_offer(
  p_lead uuid,
  p_unit uuid,
  p_method public.payment_method,
  p_schedule jsonb,
  p_valid_until date,
  p_down_payment bigint default 0,
  p_promo uuid default null,
  p_months smallint default null,
  p_tenor smallint default null,
  p_rate numeric default null,
  p_monthly bigint default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_manager boolean := private.has_role('owner', 'admin', 'marketing_manager');
  v_unit public.units%rowtype;
  v_lead public.leads%rowtype;
  v_promo public.sales_promos%rowtype;
  v_unit_settings public.unit_settings%rowtype;
  v_settings public.sales_settings%rowtype;
  v_discount bigint := 0;
  v_final bigint;
  v_down bigint := coalesce(p_down_payment, 0);
  v_total numeric;
  v_bad integer;
  v_id uuid;
  v_number text;
begin
  if v_user is null or not private.has_role('owner', 'admin', 'marketing_manager', 'marketing') then
    raise exception 'Akun ini tidak bisa membuat penawaran.' using errcode = '42501';
  end if;
  select * into v_lead from public.leads
  where id = p_lead and deleted_at is null and merged_into_id is null;
  if v_lead.id is null or (not v_manager and v_lead.owner_id is distinct from v_user) then
    raise exception 'Lead tidak ditemukan atau bukan milik Anda.' using errcode = '42501';
  end if;
  if v_lead.stage = 'batal' then
    raise exception 'Lead ini sudah batal.' using errcode = '22023';
  end if;
  select * into v_unit from public.units where id = p_unit and deleted_at is null;
  if v_unit.id is null or not (
    v_unit.status = 'tersedia'
    or (v_unit.status = 'hold' and (v_unit.held_by = v_user or v_unit.hold_lead_id = p_lead or v_manager))
  ) then
    raise exception 'Unit sudah tidak tersedia.' using errcode = '22023';
  end if;
  if v_unit.price is null or v_unit.price <= 0 then
    raise exception 'Harga unit belum diisi. Minta manajer mengisi harga dulu.' using errcode = '22023';
  end if;
  if p_promo is not null then
    select * into v_promo from public.sales_promos where id = p_promo;
    if v_promo.id is null or not v_promo.is_active or v_today not between v_promo.starts_on and v_promo.ends_on
       or (v_promo.project_id is not null and v_promo.project_id <> v_unit.project_id) then
      raise exception 'Promo tidak berlaku untuk unit ini.' using errcode = '22023';
    end if;
    v_discount := least(v_unit.price, case when v_promo.kind = 'nominal' then v_promo.amount
      else round(v_unit.price * v_promo.percent / 100.0) end);
  end if;
  v_final := v_unit.price - v_discount;
  select * into v_unit_settings from public.unit_settings where id;
  select * into v_settings from public.sales_settings where id;
  if v_final <= coalesce(v_unit_settings.booking_fee, 0) then
    raise exception 'Harga setelah promo harus di atas booking fee.' using errcode = '22023';
  end if;

  if p_method in ('kpr', 'inhouse') then
    if v_down < ceil(v_final * v_settings.dp_min_percent / 100.0) or v_down > v_final then
      raise exception 'Uang muka minimal % persen dari harga.', v_settings.dp_min_percent using errcode = '22023';
    end if;
  elsif v_down <> 0 then
    raise exception 'Uang muka hanya untuk KPR dan cicilan inhouse.' using errcode = '22023';
  end if;
  if p_method = 'kpr' and (p_tenor is null or p_tenor not between 1 and 30 or p_rate is null or p_rate not between 0 and 30) then
    raise exception 'Isi tenor dan bunga KPR.' using errcode = '22023';
  end if;
  if p_method <> 'kpr' and (p_tenor is not null or p_rate is not null) then
    raise exception 'Tenor dan bunga hanya untuk KPR.' using errcode = '22023';
  end if;
  if p_method = 'cash_bertahap' and (p_months is null or p_months not between 1 and v_settings.max_cash_bertahap_months) then
    raise exception 'Cash bertahap maksimal % bulan.', v_settings.max_cash_bertahap_months using errcode = '22023';
  end if;
  if p_method = 'inhouse' and (p_months is null or p_months not between 1 and v_settings.max_inhouse_months) then
    raise exception 'Cicilan inhouse maksimal % bulan.', v_settings.max_inhouse_months using errcode = '22023';
  end if;
  if p_method in ('cash_keras', 'kpr') and p_months is not null then
    raise exception 'Jumlah bulan hanya untuk cash bertahap dan inhouse.' using errcode = '22023';
  end if;

  if p_schedule is null or jsonb_typeof(p_schedule) <> 'array' or jsonb_array_length(p_schedule) not between 1 and 130 then
    raise exception 'Rincian pembayaran tidak valid.' using errcode = '22023';
  end if;
  select count(*) filter (
      where jsonb_typeof(item -> 'amount') <> 'number' or (item ->> 'amount')::numeric <= 0
        or (item ->> 'amount')::numeric <> trunc((item ->> 'amount')::numeric)
        or coalesce(item ->> 'label', '') = ''
        or (item ->> 'kind') not in ('booking_fee', 'uang_muka', 'angsuran', 'pelunasan', 'pencairan_kpr')
    ),
    sum(case when jsonb_typeof(item -> 'amount') = 'number' then (item ->> 'amount')::numeric else 0 end)
  into v_bad, v_total
  from jsonb_array_elements(p_schedule) as item;
  if v_bad > 0 then
    raise exception 'Rincian pembayaran tidak valid.' using errcode = '22023';
  end if;
  if v_total <> v_final then
    raise exception 'Harga unit berubah. Hitung ulang penawaran.' using errcode = '22023';
  end if;
  if coalesce(v_unit_settings.booking_fee, 0) > 0 and not exists (
    select 1 from jsonb_array_elements(p_schedule) as item
    where item ->> 'kind' = 'booking_fee' and (item ->> 'amount')::bigint = v_unit_settings.booking_fee
  ) then
    raise exception 'Booking fee berubah. Hitung ulang penawaran.' using errcode = '22023';
  end if;
  if p_valid_until is null or p_valid_until < v_today or p_valid_until > v_today + 14
     or (v_promo.id is not null and p_valid_until > v_promo.ends_on) then
    raise exception 'Masa berlaku penawaran tidak valid.' using errcode = '22023';
  end if;
  if p_monthly is not null and p_monthly < 0 then
    raise exception 'Perkiraan angsuran tidak valid.' using errcode = '22023';
  end if;

  v_number := 'PNW/KIS/' || to_char(now() at time zone 'Asia/Jakarta', 'YYYY/MM') || '/'
    || lpad(nextval('public.sales_offer_number_seq')::text, 4, '0');
  insert into public.sales_offers (
    number, lead_id, unit_id, project_id, payment_method, list_price, promo_id, promo_name, discount,
    final_price, booking_fee, down_payment, months, kpr_tenor_years, kpr_rate_percent, monthly_estimate,
    schedule, note, valid_until, created_by
  )
  values (
    v_number, p_lead, p_unit, v_unit.project_id, p_method, v_unit.price, v_promo.id, v_promo.name, v_discount,
    v_final, coalesce(v_unit_settings.booking_fee, 0), v_down, p_months, p_tenor, p_rate,
    case when p_method = 'cash_keras' then null else p_monthly end,
    p_schedule, nullif(btrim(coalesce(p_note, '')), ''), p_valid_until, v_user
  )
  returning id into v_id;
  update public.leads
  set stage = case
        when stage in ('baru', 'dihubungi', 'prospek', 'jadwal_survei', 'sudah_survei') then 'negosiasi'::public.lead_stage
        else stage end,
      project_id = coalesce(project_id, v_unit.project_id),
      unit_type_id = coalesce(unit_type_id, v_unit.unit_type_id),
      last_activity_at = now()
  where id = p_lead;
  insert into public.lead_activities (lead_id, actor_id, type, body, meta)
  values (
    p_lead, v_user, 'dokumen', 'Penawaran ' || v_number || ' untuk unit ' || v_unit.code || '.',
    jsonb_build_object('offer_id', v_id, 'unit', v_unit.code)
  );
  return v_id;
end;
$$;

revoke execute on function public.create_sales_offer(uuid, uuid, public.payment_method, jsonb, date, bigint, uuid, smallint, smallint, numeric, bigint, text) from public, anon;
grant execute on function public.create_sales_offer(uuid, uuid, public.payment_method, jsonb, date, bigint, uuid, smallint, smallint, numeric, bigint, text) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'sales_offers'
  ) then
    alter publication supabase_realtime add table public.sales_offers;
  end if;
end;
$$;
