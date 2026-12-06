create table public.sales_commission_schemes (
  id uuid primary key default gen_random_uuid(),
  role public.sales_commission_role not null,
  project_id uuid references public.projects (id),
  unit_type_id uuid references public.unit_types (id),
  basis public.commission_basis not null,
  rate numeric(5, 2) check (rate is null or rate between 0.01 and 20),
  amount bigint check (amount is null or amount between 100000 and 1000000000),
  first_share smallint not null default 50 check (first_share between 0 and 100),
  first_trigger_percent smallint not null default 10 check (first_trigger_percent between 1 and 100),
  is_active boolean not null default true,
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint sales_commission_schemes_value check (
    (basis = 'persen' and rate is not null and amount is null)
    or (basis = 'nominal' and amount is not null and rate is null)
  ),
  constraint sales_commission_schemes_type_needs_project check (unit_type_id is null or project_id is not null)
);
create unique index sales_commission_schemes_scope on public.sales_commission_schemes (
  role,
  coalesce(project_id, '00000000-0000-0000-0000-000000000000'::uuid),
  coalesce(unit_type_id, '00000000-0000-0000-0000-000000000000'::uuid)
) where is_active;

create table public.sales_commissions (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals (id),
  role public.sales_commission_role not null,
  user_id uuid not null references public.profiles (id),
  scheme_id uuid references public.sales_commission_schemes (id),
  status public.commission_status not null default 'perlu_harga',
  base_price bigint check (base_price is null or base_price > 0),
  gross bigint check (gross is null or gross >= 0),
  first_trigger_percent smallint check (first_trigger_percent is null or first_trigger_percent between 1 and 100),
  scheme_label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (deal_id, role)
);
create index sales_commissions_user_idx on public.sales_commissions (user_id, created_at desc);

create table public.sales_commission_payouts (
  id uuid primary key default gen_random_uuid(),
  commission_id uuid not null references public.sales_commissions (id) on delete cascade,
  stage public.sales_commission_stage not null,
  share smallint not null check (share between 1 and 100),
  amount bigint not null check (amount >= 0),
  status public.payout_status not null default 'menunggu',
  ready_at timestamptz,
  approved_at timestamptz,
  approved_by uuid references public.profiles (id),
  paid_on date,
  paid_at timestamptz,
  paid_by uuid references public.profiles (id),
  transfer_ref text check (transfer_ref is null or char_length(transfer_ref) <= 80),
  proof_path text,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (commission_id, stage)
);
create index sales_commission_payouts_status_idx on public.sales_commission_payouts (status);

create trigger set_updated_at before update on public.sales_commission_schemes
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.sales_commissions
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.sales_commission_payouts
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.sales_commission_schemes
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.sales_commissions
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.sales_commission_payouts
  for each row execute function private.audit_row();

alter table public.sales_commission_schemes enable row level security;
alter table public.sales_commissions enable row level security;
alter table public.sales_commission_payouts enable row level security;
revoke all on public.sales_commission_schemes, public.sales_commissions, public.sales_commission_payouts
  from anon, authenticated;
grant select on public.sales_commission_schemes, public.sales_commissions, public.sales_commission_payouts
  to authenticated;
grant insert (role, project_id, unit_type_id, basis, rate, amount, first_share, first_trigger_percent, note, created_by),
  update (basis, rate, amount, first_share, first_trigger_percent, is_active, note)
  on public.sales_commission_schemes to authenticated;
grant all on public.sales_commission_schemes, public.sales_commissions, public.sales_commission_payouts
  to service_role;

create policy "skema komisi tim: dibaca owner, direksi, keuangan, dan tim marketing"
  on public.sales_commission_schemes for select to authenticated
  using (private.has_role(
    'owner', 'direktur', 'general_manager', 'finance', 'finance_manager', 'marketing_manager', 'marketing'
  ));
create policy "skema komisi tim: ditambah owner"
  on public.sales_commission_schemes for insert to authenticated
  with check (private.has_role('owner'));
create policy "skema komisi tim: diubah owner"
  on public.sales_commission_schemes for update to authenticated
  using (private.has_role('owner')) with check (private.has_role('owner'));

create policy "komisi tim: owner, direksi, keuangan, pemilik, atau manajer timnya"
  on public.sales_commissions for select to authenticated
  using (
    private.has_role('owner', 'direktur', 'general_manager', 'finance', 'finance_manager')
    or user_id = (select auth.uid())
    or (private.has_role('marketing_manager') and private.in_same_team(user_id))
  );
create policy "termin komisi tim: mengikuti akses komisi"
  on public.sales_commission_payouts for select to authenticated
  using (exists (select 1 from public.sales_commissions c where c.id = sales_commission_payouts.commission_id));

create or replace function private.match_sales_commission_scheme(
  p_role public.sales_commission_role,
  p_project uuid,
  p_unit_type uuid
)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id
  from public.sales_commission_schemes s
  where s.is_active
    and s.role = p_role
    and (s.project_id is null or s.project_id = p_project)
    and (s.unit_type_id is null or s.unit_type_id = p_unit_type)
  order by (s.unit_type_id is not null) desc, (s.project_id is not null) desc
  limit 1
$$;

create or replace function private.rupiah(p_amount bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'Rp ' || replace(to_char(p_amount, 'FM999,999,999,999,999'), ',', '.')
$$;

create or replace function private.refresh_sales_commission_ready(p_deal uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deal public.deals%rowtype;
  v_paid bigint;
  v_row record;
begin
  select * into v_deal from public.deals where id = p_deal;
  if not found or v_deal.status = 'batal' then
    return;
  end if;
  select coalesce(sum(paid_amount), 0) into v_paid from public.payment_schedules where deal_id = p_deal;
  for v_row in
    update public.sales_commission_payouts p
    set status = 'siap', ready_at = now()
    from public.sales_commissions c
    where c.id = p.commission_id
      and c.deal_id = p_deal
      and c.status = 'berjalan'
      and p.status = 'menunggu'
      and (
        (p.stage = 'uang_muka' and v_paid * 100 >= c.first_trigger_percent::bigint * c.base_price)
        or (p.stage = 'akad' and v_deal.status in ('akad', 'serah_terima'))
      )
    returning p.id, p.stage
  loop
    perform private.notify_roles(
      array['owner']::public.app_role[], 'komisi_tim_siap',
      'Komisi ' || v_deal.code || ' perlu persetujuan',
      case when v_row.stage = 'akad' then 'Termin akad siap disetujui.' else 'Termin uang muka siap disetujui.' end,
      '/portal/crm/komisi', 'komisi-tim-siap:' || v_row.id
    );
  end loop;
end;
$$;

create or replace function private.compute_sales_commission(p_commission uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_commission public.sales_commissions%rowtype;
  v_scheme public.sales_commission_schemes%rowtype;
  v_deal public.deals%rowtype;
  v_unit_type uuid;
  v_gross bigint;
  v_first bigint;
begin
  select * into v_commission from public.sales_commissions where id = p_commission for update;
  if not found or v_commission.status not in ('perlu_harga', 'berjalan') then
    return;
  end if;
  if exists (
    select 1 from public.sales_commission_payouts
    where commission_id = p_commission and status in ('disetujui', 'dibayar')
  ) then
    return;
  end if;
  select * into v_deal from public.deals where id = v_commission.deal_id;
  if v_deal.status = 'batal' then
    return;
  end if;
  select unit_type_id into v_unit_type from public.units where id = v_deal.unit_id;
  select * into v_scheme from public.sales_commission_schemes
  where id = private.match_sales_commission_scheme(v_commission.role, v_deal.project_id, v_unit_type);
  delete from public.sales_commission_payouts where commission_id = p_commission;
  if v_scheme.id is null then
    update public.sales_commissions
    set scheme_id = null, status = 'perlu_harga', base_price = v_deal.final_price, gross = null,
        first_trigger_percent = null, scheme_label = null
    where id = p_commission;
    return;
  end if;
  v_gross := case
    when v_scheme.basis = 'persen' then round(v_deal.final_price * v_scheme.rate / 100)::bigint
    else v_scheme.amount
  end;
  v_first := round(v_gross * v_scheme.first_share / 100.0)::bigint;
  if v_first > 0 then
    insert into public.sales_commission_payouts (commission_id, stage, share, amount)
    values (p_commission, 'uang_muka', v_scheme.first_share, v_first);
  end if;
  if v_gross - v_first > 0 then
    insert into public.sales_commission_payouts (commission_id, stage, share, amount)
    values (p_commission, 'akad', 100 - v_scheme.first_share, v_gross - v_first);
  end if;
  update public.sales_commissions
  set scheme_id = v_scheme.id, status = 'berjalan', base_price = v_deal.final_price, gross = v_gross,
      first_trigger_percent = v_scheme.first_trigger_percent,
      scheme_label = case
        when v_scheme.basis = 'persen' then replace(v_scheme.rate::text, '.', ',') || '% dari harga'
        else private.rupiah(v_scheme.amount) || ' per unit'
      end
  where id = p_commission;
  perform private.refresh_sales_commission_ready(v_deal.id);
end;
$$;

create or replace function private.create_sales_commissions(p_deal uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deal public.deals%rowtype;
  v_leader uuid;
  v_id uuid;
begin
  select * into v_deal from public.deals where id = p_deal;
  if not found or v_deal.marketing_id is null or v_deal.status = 'batal' then
    return;
  end if;
  insert into public.sales_commissions (deal_id, role, user_id, base_price)
  values (p_deal, 'marketing', v_deal.marketing_id, v_deal.final_price)
  on conflict (deal_id, role) do nothing;
  select t.leader_id into v_leader
  from public.team_members m
  join public.teams t on t.id = m.team_id and t.deleted_at is null
  join public.profiles p on p.id = t.leader_id and p.is_active and p.deleted_at is null
  where m.user_id = v_deal.marketing_id and t.leader_id <> v_deal.marketing_id
  limit 1;
  if v_leader is not null then
    insert into public.sales_commissions (deal_id, role, user_id, base_price)
    values (p_deal, 'manajer', v_leader, v_deal.final_price)
    on conflict (deal_id, role) do nothing;
  end if;
  for v_id in select id from public.sales_commissions where deal_id = p_deal and status = 'perlu_harga' loop
    perform private.compute_sales_commission(v_id);
  end loop;
end;
$$;

create or replace function private.sales_commission_from_deal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  if new.status = 'batal' then
    update public.sales_commission_payouts p
    set status = 'batal', cancel_reason = coalesce(new.cancel_reason, 'Booking dibatalkan.')
    from public.sales_commissions c
    where c.id = p.commission_id and c.deal_id = new.id and p.status <> 'dibayar';
    update public.sales_commissions c
    set status = case
      when exists (
        select 1 from public.sales_commission_payouts p where p.commission_id = c.id and p.status = 'dibayar'
      ) then 'selesai'::public.commission_status
      else 'batal'::public.commission_status
    end
    where c.deal_id = new.id and c.status in ('perlu_harga', 'berjalan');
  elsif old.status = 'booking' then
    perform private.create_sales_commissions(new.id);
  else
    perform private.refresh_sales_commission_ready(new.id);
  end if;
  return new;
end;
$$;

create trigger sales_commission_from_deal after update of status on public.deals
  for each row execute function private.sales_commission_from_deal();

create or replace function private.sales_commission_from_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.paid_amount is not distinct from old.paid_amount then
    return new;
  end if;
  perform private.refresh_sales_commission_ready(new.deal_id);
  return new;
end;
$$;

create trigger sales_commission_from_payment after insert or update of paid_amount on public.payment_schedules
  for each row execute function private.sales_commission_from_payment();

create or replace function private.sales_commission_from_scheme()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not new.is_active then
    return new;
  end if;
  for v_id in
    select c.id from public.sales_commissions c
    join public.deals d on d.id = c.deal_id
    where c.status = 'perlu_harga' and c.role = new.role and d.status <> 'batal'
      and (new.project_id is null or d.project_id = new.project_id)
  loop
    perform private.compute_sales_commission(v_id);
  end loop;
  return new;
end;
$$;

create trigger sales_commission_from_scheme after insert or update on public.sales_commission_schemes
  for each row execute function private.sales_commission_from_scheme();

create or replace function public.recompute_sales_commission(p_commission uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role('owner', 'finance', 'finance_manager') then
    raise exception 'Hanya owner atau keuangan yang bisa menghitung ulang komisi.' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.sales_commission_payouts
    where commission_id = p_commission and status in ('disetujui', 'dibayar')
  ) then
    raise exception 'Termin sudah disetujui atau dibayar, komisi tidak bisa dihitung ulang.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.sales_commissions where id = p_commission and status in ('perlu_harga', 'berjalan')
  ) then
    raise exception 'Komisi ini sudah selesai atau batal.' using errcode = '22023';
  end if;
  perform private.compute_sales_commission(p_commission);
end;
$$;

create or replace function public.approve_sales_commission_payout(p_payout uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_code text;
  v_stage public.sales_commission_stage;
  v_amount bigint;
begin
  if not private.has_role('owner') then
    raise exception 'Hanya owner yang bisa menyetujui komisi.' using errcode = '42501';
  end if;
  update public.sales_commission_payouts
  set status = 'disetujui', approved_at = now(), approved_by = auth.uid()
  where id = p_payout and status = 'siap'
  returning stage, amount into v_stage, v_amount;
  if not found then
    raise exception 'Termin ini belum siap atau sudah diproses.' using errcode = '22023';
  end if;
  select c.user_id, d.code into v_user, v_code
  from public.sales_commission_payouts p
  join public.sales_commissions c on c.id = p.commission_id
  join public.deals d on d.id = c.deal_id
  where p.id = p_payout;
  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  values (
    v_user, 'komisi_tim_disetujui', 'Komisi ' || v_code || ' disetujui',
    case when v_stage = 'akad' then 'Termin akad ' else 'Termin uang muka ' end || private.rupiah(v_amount) || '.',
    '/portal/crm/komisi', 'komisi-tim-setuju:' || p_payout
  )
  on conflict (user_id, dedupe_key) do nothing;
end;
$$;

create or replace function public.pay_sales_commission_payout(
  p_payout uuid,
  p_paid_on date,
  p_transfer_ref text,
  p_proof_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout public.sales_commission_payouts%rowtype;
  v_commission public.sales_commissions%rowtype;
  v_code text;
begin
  if not private.has_role('owner', 'finance', 'finance_manager') then
    raise exception 'Hanya owner atau keuangan yang bisa mencatat pembayaran komisi.' using errcode = '42501';
  end if;
  select * into v_payout from public.sales_commission_payouts where id = p_payout for update;
  if not found or v_payout.status <> 'disetujui' then
    raise exception 'Termin ini belum disetujui owner atau sudah dibayar.' using errcode = '22023';
  end if;
  if p_paid_on is null or p_paid_on > (now() at time zone 'Asia/Jakarta')::date
     or p_paid_on < (now() at time zone 'Asia/Jakarta')::date - 90 then
    raise exception 'Tanggal transfer tidak valid.' using errcode = '22023';
  end if;
  select * into v_commission from public.sales_commissions where id = v_payout.commission_id;
  if p_proof_path is null or split_part(p_proof_path, '/', 1) <> v_commission.deal_id::text
     or p_proof_path not like '%/komisi-%'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'sales-documents' and o.name = p_proof_path) then
    raise exception 'Unggah bukti transfer dulu.' using errcode = '22023';
  end if;
  update public.sales_commission_payouts
  set status = 'dibayar', paid_on = p_paid_on, paid_at = now(), paid_by = auth.uid(),
      transfer_ref = nullif(btrim(coalesce(p_transfer_ref, '')), ''), proof_path = p_proof_path
  where id = p_payout;
  if not exists (
    select 1 from public.sales_commission_payouts
    where commission_id = v_commission.id and status in ('menunggu', 'siap', 'disetujui')
  ) then
    update public.sales_commissions set status = 'selesai' where id = v_commission.id;
  end if;
  select code into v_code from public.deals where id = v_commission.deal_id;
  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  values (
    v_commission.user_id, 'komisi_tim_dibayar', 'Komisi ' || v_code || ' sudah ditransfer',
    case when v_payout.stage = 'akad' then 'Termin akad ' else 'Termin uang muka ' end
      || private.rupiah(v_payout.amount) || '.',
    '/portal/crm/komisi', 'komisi-tim-bayar:' || p_payout
  )
  on conflict (user_id, dedupe_key) do nothing;
end;
$$;

create or replace function public.sales_commission_people(p_users uuid[])
returns table (id uuid, full_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.full_name
  from public.profiles p
  where p.id = any (p_users)
    and exists (select 1 from public.sales_commissions c where c.user_id = p.id)
    and (
      private.has_role('owner', 'direktur', 'general_manager', 'finance', 'finance_manager')
      or p.id = (select auth.uid())
      or (private.has_role('marketing_manager') and private.in_same_team(p.id))
    )
$$;

select private.create_sales_commissions(id)
from public.deals
where status in ('spr', 'ppjb', 'akad', 'serah_terima');

revoke execute on function private.match_sales_commission_scheme(public.sales_commission_role, uuid, uuid)
  from public, anon, authenticated;
revoke execute on function private.rupiah(bigint) from public, anon, authenticated;
revoke execute on function private.refresh_sales_commission_ready(uuid) from public, anon, authenticated;
revoke execute on function private.compute_sales_commission(uuid) from public, anon, authenticated;
revoke execute on function private.create_sales_commissions(uuid) from public, anon, authenticated;
revoke execute on function public.sales_commission_people(uuid[]) from public, anon;
grant execute on function public.sales_commission_people(uuid[]) to authenticated;
revoke execute on function public.recompute_sales_commission(uuid) from public, anon;
grant execute on function public.recompute_sales_commission(uuid) to authenticated;
revoke execute on function public.approve_sales_commission_payout(uuid) from public, anon;
grant execute on function public.approve_sales_commission_payout(uuid) to authenticated;
revoke execute on function public.pay_sales_commission_payout(uuid, date, text, text) from public, anon;
grant execute on function public.pay_sales_commission_payout(uuid, date, text, text) to authenticated;

do $$
declare
  v_table text;
begin
  foreach v_table in array array['sales_commission_schemes', 'sales_commissions', 'sales_commission_payouts'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;
