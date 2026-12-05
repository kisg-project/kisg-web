alter table public.agent_settings
  add column pph_individual_rate numeric(5, 2) not null default 2.5 check (pph_individual_rate between 0 and 50),
  add column pph_individual_no_npwp_rate numeric(5, 2) not null default 3 check (pph_individual_no_npwp_rate between 0 and 50),
  add column pph_company_rate numeric(5, 2) not null default 2 check (pph_company_rate between 0 and 50),
  add column pph_company_no_npwp_rate numeric(5, 2) not null default 4 check (pph_company_no_npwp_rate between 0 and 50);
grant update (pph_individual_rate, pph_individual_no_npwp_rate, pph_company_rate, pph_company_no_npwp_rate)
  on public.agent_settings to authenticated;

create table public.agent_commission_schemes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id),
  unit_type_id uuid references public.unit_types (id),
  basis public.commission_basis not null,
  rate numeric(5, 2) check (rate is null or rate between 0.01 and 20),
  amount bigint check (amount is null or amount between 100000 and 1000000000),
  booking_share smallint not null default 50 check (booking_share between 0 and 100),
  is_active boolean not null default true,
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint agent_commission_schemes_value check (
    (basis = 'persen' and rate is not null and amount is null)
    or (basis = 'nominal' and amount is not null and rate is null)
  ),
  constraint agent_commission_schemes_type_needs_project check (unit_type_id is null or project_id is not null)
);
create unique index agent_commission_schemes_scope on public.agent_commission_schemes (
  coalesce(project_id, '00000000-0000-0000-0000-000000000000'::uuid),
  coalesce(unit_type_id, '00000000-0000-0000-0000-000000000000'::uuid)
) where is_active;

create table public.agent_commissions (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null unique references public.agent_claims (id),
  agent_id uuid not null references public.agents (id),
  lead_id uuid not null references public.leads (id),
  scheme_id uuid references public.agent_commission_schemes (id),
  status public.commission_status not null default 'perlu_harga',
  unit_code text check (unit_code is null or char_length(unit_code) <= 40),
  sale_price bigint check (sale_price is null or sale_price > 0),
  gross bigint check (gross is null or gross >= 0),
  priced_at timestamptz,
  priced_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index agent_commissions_agent_idx on public.agent_commissions (agent_id, created_at desc);

create table public.agent_commission_payouts (
  id uuid primary key default gen_random_uuid(),
  commission_id uuid not null references public.agent_commissions (id) on delete cascade,
  stage public.commission_stage not null,
  share smallint not null check (share between 1 and 100),
  gross bigint not null check (gross >= 0),
  pph_rate numeric(5, 2) not null,
  pph bigint not null check (pph >= 0),
  net bigint not null check (net >= 0),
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
create index agent_commission_payouts_status_idx on public.agent_commission_payouts (status);

create trigger set_updated_at before update on public.agent_commission_schemes
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.agent_commissions
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.agent_commission_payouts
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.agent_commission_schemes
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.agent_commissions
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.agent_commission_payouts
  for each row execute function private.audit_row();

alter table public.agent_commission_schemes enable row level security;
alter table public.agent_commissions enable row level security;
alter table public.agent_commission_payouts enable row level security;
revoke all on public.agent_commission_schemes, public.agent_commissions, public.agent_commission_payouts
  from anon, authenticated;
grant select on public.agent_commission_schemes, public.agent_commissions, public.agent_commission_payouts
  to authenticated;
grant insert (project_id, unit_type_id, basis, rate, amount, booking_share, note, created_by),
  update (basis, rate, amount, booking_share, is_active, note)
  on public.agent_commission_schemes to authenticated;
grant all on public.agent_commission_schemes, public.agent_commissions, public.agent_commission_payouts
  to service_role;

create policy "skema komisi agen: dibaca owner, keuangan, manajer marketing, dan agen"
  on public.agent_commission_schemes for select to authenticated
  using (private.has_role('owner', 'finance', 'marketing_manager') or private.my_agent_id() is not null);
create policy "skema komisi agen: ditambah owner"
  on public.agent_commission_schemes for insert to authenticated
  with check (private.has_role('owner'));
create policy "skema komisi agen: diubah owner"
  on public.agent_commission_schemes for update to authenticated
  using (private.has_role('owner')) with check (private.has_role('owner'));

create policy "komisi agen: owner, keuangan, manajer marketing, atau agen pemilik"
  on public.agent_commissions for select to authenticated
  using (
    private.has_role('owner', 'finance', 'marketing_manager')
    or agent_id = private.my_agent_id()
  );
create policy "termin komisi agen: owner, keuangan, manajer marketing, atau agen pemilik"
  on public.agent_commission_payouts for select to authenticated
  using (
    private.has_role('owner', 'finance', 'marketing_manager')
    or exists (
      select 1 from public.agent_commissions c
      where c.id = agent_commission_payouts.commission_id and c.agent_id = private.my_agent_id()
    )
  );

create or replace function private.match_commission_scheme(p_project uuid, p_unit_type uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id
  from public.agent_commission_schemes s
  where s.is_active
    and (s.project_id is null or s.project_id = p_project)
    and (s.unit_type_id is null or s.unit_type_id = p_unit_type)
  order by (s.unit_type_id is not null) desc, (s.project_id is not null) desc
  limit 1
$$;

create or replace function private.notify_owners(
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
  where r.role = 'owner'
  on conflict (user_id, dedupe_key) do nothing
$$;

create or replace function private.commission_from_claim()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads%rowtype;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  if new.status = 'closing' then
    select * into v_lead from public.leads where id = new.lead_id;
    insert into public.agent_commissions (claim_id, agent_id, lead_id, scheme_id)
    values (
      new.id, new.agent_id, new.lead_id,
      private.match_commission_scheme(v_lead.project_id, v_lead.unit_type_id)
    )
    on conflict (claim_id) do nothing;
  elsif new.status = 'dibatalkan' then
    update public.agent_commission_payouts p
    set status = 'batal', cancel_reason = coalesce(new.cancel_reason, 'Konsumen batal.')
    from public.agent_commissions c
    where c.id = p.commission_id and c.claim_id = new.id and p.status <> 'dibayar';
    update public.agent_commissions
    set status = 'batal'
    where claim_id = new.id and status in ('perlu_harga', 'berjalan')
      and not exists (
        select 1 from public.agent_commission_payouts p
        where p.commission_id = agent_commissions.id and p.status = 'dibayar'
      );
  end if;
  return new;
end;
$$;

create trigger commission_from_claim after update of status on public.agent_claims
  for each row execute function private.commission_from_claim();

create or replace function private.agent_pph_rate(p_agent uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when a.kind = 'kantor' and f.npwp is not null then s.pph_company_rate
    when a.kind = 'kantor' then s.pph_company_no_npwp_rate
    when f.npwp is not null then s.pph_individual_rate
    else s.pph_individual_no_npwp_rate
  end
  from public.agents a
  cross join public.agent_settings s
  left join public.agent_finance f on f.agent_id = a.id
  where a.id = p_agent and s.id
$$;

create or replace function public.price_agent_commission(
  p_commission uuid,
  p_sale_price bigint,
  p_unit_code text default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_commission public.agent_commissions%rowtype;
  v_scheme public.agent_commission_schemes%rowtype;
  v_lead public.leads%rowtype;
  v_agent_name text;
  v_gross bigint;
  v_booking bigint;
  v_rate numeric;
begin
  if not private.has_role('owner', 'finance') then
    raise exception 'Hanya owner atau keuangan yang bisa menetapkan komisi.' using errcode = '42501';
  end if;
  if p_sale_price is null or p_sale_price < 1000000 or p_sale_price > 100000000000 then
    raise exception 'Harga jual tidak valid.' using errcode = '22023';
  end if;
  select * into v_commission from public.agent_commissions where id = p_commission for update;
  if not found then
    raise exception 'Komisi tidak ditemukan.' using errcode = '22023';
  end if;
  if v_commission.status not in ('perlu_harga', 'berjalan') then
    raise exception 'Komisi ini sudah selesai atau batal.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.agent_commission_payouts
    where commission_id = p_commission and status in ('disetujui', 'dibayar')
  ) then
    raise exception 'Termin sudah disetujui atau dibayar, harga tidak bisa diubah.' using errcode = '22023';
  end if;
  select * into v_lead from public.leads where id = v_commission.lead_id;
  if v_commission.scheme_id is null then
    v_commission.scheme_id := private.match_commission_scheme(v_lead.project_id, v_lead.unit_type_id);
  end if;
  select * into v_scheme from public.agent_commission_schemes where id = v_commission.scheme_id;
  if not found then
    raise exception 'Belum ada skema komisi untuk proyek ini. Atur skema dulu.' using errcode = '22023';
  end if;

  v_gross := case
    when v_scheme.basis = 'persen' then round(p_sale_price * v_scheme.rate / 100)::bigint
    else v_scheme.amount
  end;
  v_booking := round(v_gross * v_scheme.booking_share / 100.0)::bigint;
  v_rate := coalesce(private.agent_pph_rate(v_commission.agent_id), 0);

  delete from public.agent_commission_payouts where commission_id = p_commission;
  if v_booking > 0 then
    insert into public.agent_commission_payouts (commission_id, stage, share, gross, pph_rate, pph, net, status, ready_at)
    values (
      p_commission, 'booking', v_scheme.booking_share, v_booking, v_rate,
      round(v_booking * v_rate / 100)::bigint, v_booking - round(v_booking * v_rate / 100)::bigint,
      'siap', now()
    );
  end if;
  if v_gross - v_booking > 0 then
    insert into public.agent_commission_payouts (commission_id, stage, share, gross, pph_rate, pph, net, status, ready_at)
    values (
      p_commission, 'akad', 100 - v_scheme.booking_share, v_gross - v_booking, v_rate,
      round((v_gross - v_booking) * v_rate / 100)::bigint,
      (v_gross - v_booking) - round((v_gross - v_booking) * v_rate / 100)::bigint,
      case when v_lead.stage = 'akad' then 'siap'::public.payout_status else 'menunggu'::public.payout_status end,
      case when v_lead.stage = 'akad' then now() end
    );
  end if;

  update public.agent_commissions
  set scheme_id = v_scheme.id, status = 'berjalan', sale_price = p_sale_price,
      unit_code = nullif(btrim(coalesce(p_unit_code, '')), ''), gross = v_gross,
      priced_at = now(), priced_by = auth.uid()
  where id = p_commission;

  select name into v_agent_name from public.agents where id = v_commission.agent_id;
  perform private.notify_owners(
    'komisi_agen_siap', 'Komisi ' || v_agent_name || ' perlu persetujuan',
    'Konsumen ' || v_lead.full_name || '.', '/portal/crm/komisi-agen',
    'komisi-siap:' || p_commission || ':' || extract(epoch from now())::bigint
  );
  return v_gross;
end;
$$;

create or replace function private.commission_akad_ready()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if new.stage = 'akad' and old.stage is distinct from 'akad' then
    for v_id in
      update public.agent_commission_payouts p
      set status = 'siap', ready_at = now()
      from public.agent_commissions c
      where c.id = p.commission_id and c.lead_id = new.id and p.stage = 'akad' and p.status = 'menunggu'
      returning p.id
    loop
      perform private.notify_owners(
        'komisi_agen_siap', 'Komisi akad ' || new.full_name || ' perlu persetujuan',
        'Termin akad siap disetujui.', '/portal/crm/komisi-agen', 'komisi-akad:' || v_id
      );
    end loop;
  end if;
  return new;
end;
$$;

create trigger commission_akad_ready after update of stage on public.leads
  for each row execute function private.commission_akad_ready();

create or replace function public.approve_commission_payout(p_payout uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role('owner') then
    raise exception 'Hanya owner yang bisa menyetujui komisi.' using errcode = '42501';
  end if;
  update public.agent_commission_payouts
  set status = 'disetujui', approved_at = now(), approved_by = auth.uid()
  where id = p_payout and status = 'siap';
  if not found then
    raise exception 'Termin ini belum siap atau sudah diproses.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.pay_commission_payout(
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
  v_payout public.agent_commission_payouts%rowtype;
  v_commission public.agent_commissions%rowtype;
  v_user uuid;
  v_lead text;
begin
  if not private.has_role('owner', 'finance') then
    raise exception 'Hanya owner atau keuangan yang bisa mencatat pembayaran komisi.' using errcode = '42501';
  end if;
  select * into v_payout from public.agent_commission_payouts where id = p_payout for update;
  if not found or v_payout.status <> 'disetujui' then
    raise exception 'Termin ini belum disetujui owner atau sudah dibayar.' using errcode = '22023';
  end if;
  if p_paid_on is null or p_paid_on > (now() at time zone 'Asia/Jakarta')::date
     or p_paid_on < (now() at time zone 'Asia/Jakarta')::date - 90 then
    raise exception 'Tanggal transfer tidak valid.' using errcode = '22023';
  end if;
  select * into v_commission from public.agent_commissions where id = v_payout.commission_id;
  if p_proof_path is null or split_part(p_proof_path, '/', 1) <> v_commission.agent_id::text
     or p_proof_path not like '%/komisi-%'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'agent-documents' and o.name = p_proof_path) then
    raise exception 'Unggah bukti transfer dulu.' using errcode = '22023';
  end if;
  update public.agent_commission_payouts
  set status = 'dibayar', paid_on = p_paid_on, paid_at = now(), paid_by = auth.uid(),
      transfer_ref = nullif(btrim(coalesce(p_transfer_ref, '')), ''), proof_path = p_proof_path
  where id = p_payout;
  if not exists (
    select 1 from public.agent_commission_payouts
    where commission_id = v_commission.id and status <> 'dibayar'
  ) then
    update public.agent_commissions set status = 'selesai' where id = v_commission.id;
  end if;
  select a.user_id, l.full_name into v_user, v_lead
  from public.agents a join public.leads l on l.id = v_commission.lead_id
  where a.id = v_commission.agent_id;
  if v_user is not null then
    insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
    values (
      v_user, 'komisi_agen_dibayar', 'Komisi ' || v_lead || ' sudah ditransfer',
      'Termin ' || v_payout.stage::text || ' Rp' || replace(to_char(v_payout.net, 'FM999,999,999,999'), ',', '.') || '.',
      '/agen/komisi', 'komisi-bayar:' || p_payout
    )
    on conflict (user_id, dedupe_key) do nothing;
  end if;
end;
$$;

update storage.buckets
set allowed_mime_types = array['application/pdf', 'image/webp', 'image/jpeg']
where id = 'agent-documents';

create policy "bukti komisi agen: diunggah keuangan"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'agent-documents' and private.has_role('finance') and name like '%/komisi-%'
  );

revoke execute on function private.match_commission_scheme(uuid, uuid) from public, anon, authenticated;
revoke execute on function private.notify_owners(public.notification_kind, text, text, text, text) from public, anon, authenticated;
revoke execute on function private.agent_pph_rate(uuid) from public, anon, authenticated;
revoke execute on function public.price_agent_commission(uuid, bigint, text) from public, anon;
grant execute on function public.price_agent_commission(uuid, bigint, text) to authenticated;
revoke execute on function public.approve_commission_payout(uuid) from public, anon;
grant execute on function public.approve_commission_payout(uuid) to authenticated;
revoke execute on function public.pay_commission_payout(uuid, date, text, text) from public, anon;
grant execute on function public.pay_commission_payout(uuid, date, text, text) to authenticated;

do $$
declare
  v_table text;
begin
  foreach v_table in array array['agent_commission_schemes', 'agent_commissions', 'agent_commission_payouts'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;
