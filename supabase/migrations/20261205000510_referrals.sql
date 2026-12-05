create table public.referral_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  reward_amount bigint not null default 0 check (reward_amount between 0 and 100000000),
  terms text check (terms is null or char_length(terms) <= 500),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);
insert into public.referral_settings default values;

create table public.referral_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^KIS[A-Z0-9]{5}$'),
  holder_name text not null check (char_length(holder_name) between 2 and 80),
  holder_phone text not null,
  lead_id uuid references public.leads (id),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create unique index referral_codes_phone_active on public.referral_codes (holder_phone) where is_active;

alter table public.leads add column referral_code_id uuid references public.referral_codes (id);
create index leads_referral_idx on public.leads (referral_code_id) where referral_code_id is not null;

create table public.referral_rewards (
  id uuid primary key default gen_random_uuid(),
  code_id uuid not null references public.referral_codes (id),
  lead_id uuid not null unique references public.leads (id) on delete cascade,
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
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index referral_rewards_code_idx on public.referral_rewards (code_id);

create trigger set_updated_at before update on public.referral_settings
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.referral_codes
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.referral_rewards
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.referral_settings
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.referral_codes
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.referral_rewards
  for each row execute function private.audit_row();

alter table public.referral_settings enable row level security;
alter table public.referral_codes enable row level security;
alter table public.referral_rewards enable row level security;
revoke all on public.referral_settings, public.referral_codes, public.referral_rewards from anon, authenticated;
grant select on public.referral_settings, public.referral_codes, public.referral_rewards to authenticated;
grant update (enabled, reward_amount, terms, updated_by) on public.referral_settings to authenticated;
grant update (is_active) on public.referral_codes to authenticated;
grant all on public.referral_settings, public.referral_codes, public.referral_rewards to service_role;

create policy "pengaturan referral: dibaca staf"
  on public.referral_settings for select to authenticated
  using (private.is_staff());
create policy "pengaturan referral: diubah owner"
  on public.referral_settings for update to authenticated
  using (private.has_role('owner')) with check (private.has_role('owner'));
create policy "kode referral: dibaca tim penjualan dan keuangan"
  on public.referral_codes for select to authenticated
  using (private.has_role('owner', 'marketing_manager', 'marketing', 'finance'));
create policy "kode referral: dinonaktifkan owner atau manajer marketing"
  on public.referral_codes for update to authenticated
  using (private.has_role('owner', 'marketing_manager'))
  with check (private.has_role('owner', 'marketing_manager'));
create policy "hadiah referral: dibaca owner, manajer marketing, keuangan"
  on public.referral_rewards for select to authenticated
  using (private.has_role('owner', 'marketing_manager', 'finance'));

create or replace function public.create_referral_code(
  p_holder_name text,
  p_holder_phone text,
  p_lead uuid default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text := public.normalize_phone_id(coalesce(p_holder_phone, ''));
  v_name text := btrim(coalesce(p_holder_name, ''));
  v_code text;
  v_chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if not private.has_role('owner', 'marketing_manager', 'marketing') then
    raise exception 'Hanya tim marketing yang bisa membuat kode referral.' using errcode = '42501';
  end if;
  if not coalesce((select enabled from public.referral_settings where id), false) then
    raise exception 'Program referral sedang tidak aktif.' using errcode = '22023';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'Isi nama pemilik kode, 2 sampai 80 huruf.' using errcode = '22023';
  end if;
  if v_phone is null or v_phone !~ '^\+62[0-9]{8,12}$' then
    raise exception 'Nomor HP tidak valid. Contoh: 0812 3456 7890.' using errcode = '22023';
  end if;
  select code into v_code from public.referral_codes where holder_phone = v_phone and is_active;
  if v_code is not null then
    return v_code;
  end if;
  loop
    v_code := 'KIS' || (
      select string_agg(substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1), '')
      from generate_series(1, 5)
    );
    exit when not exists (select 1 from public.referral_codes where code = v_code);
  end loop;
  insert into public.referral_codes (code, holder_name, holder_phone, lead_id, created_by)
  values (v_code, v_name, v_phone, p_lead, auth.uid());
  return v_code;
end;
$$;

create or replace function private.attach_referral(p_lead uuid, p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings public.referral_settings%rowtype;
  v_code public.referral_codes%rowtype;
  v_lead public.leads%rowtype;
begin
  select * into v_settings from public.referral_settings where id;
  if not coalesce(v_settings.enabled, false) then
    return false;
  end if;
  select * into v_code from public.referral_codes where code = upper(btrim(coalesce(p_code, ''))) and is_active;
  if not found then
    return false;
  end if;
  select * into v_lead from public.leads where id = p_lead for update;
  if not found or v_lead.referral_code_id is not null or v_lead.agent_id is not null
     or v_lead.phone = v_code.holder_phone or v_lead.id = v_code.lead_id
     or v_lead.stage in ('akad', 'batal') then
    return false;
  end if;
  update public.leads set referral_code_id = v_code.id where id = p_lead;
  insert into public.referral_rewards (code_id, lead_id, amount)
  values (v_code.id, p_lead, v_settings.reward_amount)
  on conflict (lead_id) do nothing;
  return true;
end;
$$;

create or replace function public.attach_referral_code(p_lead uuid, p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role('owner', 'marketing_manager') then
    raise exception 'Hanya owner atau manajer marketing yang bisa menautkan kode referral.' using errcode = '42501';
  end if;
  if not private.attach_referral(p_lead, p_code) then
    raise exception 'Kode tidak berlaku untuk lead ini.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.attach_referral_from_form(p_lead uuid, p_code text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select private.attach_referral(p_lead, p_code)
$$;

create or replace function private.referral_reward_stage()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if new.stage is not distinct from old.stage or new.referral_code_id is null then
    return new;
  end if;
  if new.stage = 'akad' then
    for v_id in
      update public.referral_rewards
      set status = 'siap', ready_at = now()
      where lead_id = new.id and status = 'menunggu'
      returning id
    loop
      perform private.notify_owners(
        'referral_hadiah_siap', 'Hadiah referral ' || new.full_name || ' perlu persetujuan',
        'Konsumen sudah akad.', '/portal/crm/referral', 'referral-siap:' || v_id
      );
    end loop;
  elsif new.stage = 'batal' then
    update public.referral_rewards set status = 'batal'
    where lead_id = new.id and status in ('menunggu', 'siap', 'disetujui');
  end if;
  return new;
end;
$$;

create trigger referral_reward_stage after update of stage on public.leads
  for each row execute function private.referral_reward_stage();

create or replace function public.approve_referral_reward(p_reward uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role('owner') then
    raise exception 'Hanya owner yang bisa menyetujui hadiah referral.' using errcode = '42501';
  end if;
  update public.referral_rewards
  set status = 'disetujui', approved_at = now(), approved_by = auth.uid()
  where id = p_reward and status = 'siap';
  if not found then
    raise exception 'Hadiah ini belum siap atau sudah diproses.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.pay_referral_reward(
  p_reward uuid,
  p_paid_on date,
  p_transfer_ref text,
  p_proof_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role('owner', 'finance') then
    raise exception 'Hanya owner atau keuangan yang bisa mencatat pembayaran hadiah.' using errcode = '42501';
  end if;
  if p_paid_on is null or p_paid_on > (now() at time zone 'Asia/Jakarta')::date
     or p_paid_on < (now() at time zone 'Asia/Jakarta')::date - 90 then
    raise exception 'Tanggal transfer tidak valid.' using errcode = '22023';
  end if;
  if p_proof_path is null or split_part(p_proof_path, '/', 1) <> p_reward::text
     or not exists (select 1 from storage.objects o where o.bucket_id = 'referral-proofs' and o.name = p_proof_path) then
    raise exception 'Unggah bukti transfer dulu.' using errcode = '22023';
  end if;
  update public.referral_rewards
  set status = 'dibayar', paid_on = p_paid_on, paid_at = now(), paid_by = auth.uid(),
      transfer_ref = nullif(btrim(coalesce(p_transfer_ref, '')), ''), proof_path = p_proof_path
  where id = p_reward and status = 'disetujui';
  if not found then
    raise exception 'Hadiah ini belum disetujui owner atau sudah dibayar.' using errcode = '22023';
  end if;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('referral-proofs', 'referral-proofs', false, 5242880, array['application/pdf', 'image/webp', 'image/jpeg'])
on conflict (id) do nothing;

create policy "bukti referral: diunggah owner atau keuangan"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'referral-proofs' and private.has_role('owner', 'finance'));
create policy "bukti referral: dibaca owner, manajer marketing, keuangan"
  on storage.objects for select to authenticated
  using (bucket_id = 'referral-proofs' and private.has_role('owner', 'marketing_manager', 'finance'));

revoke execute on function private.attach_referral(uuid, text) from public, anon, authenticated;
revoke execute on function public.create_referral_code(text, text, uuid) from public, anon;
grant execute on function public.create_referral_code(text, text, uuid) to authenticated;
revoke execute on function public.attach_referral_code(uuid, text) from public, anon;
grant execute on function public.attach_referral_code(uuid, text) to authenticated;
revoke all on function public.attach_referral_from_form(uuid, text) from public, anon, authenticated;
grant execute on function public.attach_referral_from_form(uuid, text) to service_role;
revoke execute on function public.approve_referral_reward(uuid) from public, anon;
grant execute on function public.approve_referral_reward(uuid) to authenticated;
revoke execute on function public.pay_referral_reward(uuid, date, text, text) from public, anon;
grant execute on function public.pay_referral_reward(uuid, date, text, text) to authenticated;

create or replace function public.referral_lead_names(p_leads uuid[])
returns table (id uuid, full_name text, stage public.lead_stage)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.full_name, l.stage
  from public.leads l
  where l.id = any (p_leads)
    and l.referral_code_id is not null
    and private.has_role('owner', 'marketing_manager', 'finance')
$$;

revoke execute on function public.referral_lead_names(uuid[]) from public, anon;
grant execute on function public.referral_lead_names(uuid[]) to authenticated;

do $$
declare
  v_table text;
begin
  foreach v_table in array array['referral_settings', 'referral_codes', 'referral_rewards'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;