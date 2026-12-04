create or replace function private.is_external_role(p_role public.app_role)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_role in ('cms', 'agen')
$$;

create or replace function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles r
    join public.profiles p on p.id = r.user_id and p.is_active and p.deleted_at is null
    where r.user_id = (select auth.uid()) and not private.is_external_role(r.role)
  )
$$;

create or replace function private.check_cms_exclusive()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.user_roles
    where user_id = new.user_id
      and role <> new.role
      and (private.is_external_role(new.role) or private.is_external_role(role))
  ) then
    raise exception 'Role Pengelola CMS dan Agen tidak bisa digabung dengan role lain.' using errcode = '22023';
  end if;
  return new;
end;
$$;

alter table public.positions drop constraint positions_role_portal;
alter table public.positions add constraint positions_role_portal
  check (default_role not in ('cms', 'agen'));

create table public.agent_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  claim_days smallint not null default 30 check (claim_days between 1 and 180),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);
insert into public.agent_settings default values;

create sequence public.agent_code_seq;

create table public.agents (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('AGN-' || lpad(nextval('public.agent_code_seq')::text, 4, '0')),
  kind public.agent_kind not null,
  name text not null check (char_length(name) between 2 and 120),
  office_name text check (office_name is null or char_length(office_name) between 2 and 160),
  phone text not null,
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  address text check (address is null or char_length(address) <= 300),
  user_id uuid unique references public.profiles (id),
  is_active boolean not null default true,
  agreement_number text check (agreement_number is null or char_length(agreement_number) <= 80),
  agreement_start date,
  agreement_end date,
  agreement_path text,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  deleted_at timestamptz,
  constraint agents_office_required check (kind = 'perorangan' or office_name is not null),
  constraint agents_agreement_period check (
    agreement_end is null or agreement_start is null or agreement_end >= agreement_start
  )
);
alter sequence public.agent_code_seq owned by public.agents.code;
create unique index agents_phone_unique on public.agents (phone) where deleted_at is null;
create unique index agents_email_unique on public.agents (lower(email)) where deleted_at is null;

create table public.agent_finance (
  agent_id uuid primary key references public.agents (id) on delete cascade,
  nik text check (nik is null or nik ~ '^\d{16}$'),
  npwp text check (npwp is null or npwp ~ '^\d{15,16}$'),
  bank_name text check (bank_name is null or char_length(bank_name) <= 80),
  account_number text check (account_number is null or account_number ~ '^\d{5,20}$'),
  account_name text check (account_name is null or char_length(account_name) <= 120),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);

create trigger set_updated_at before update on public.agent_settings
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.agents
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.agent_finance
  for each row execute function private.set_updated_at();
create trigger normalize_phone before insert or update of phone on public.agents
  for each row execute function private.normalize_profile_phone();
create trigger audit after insert or update or delete on public.agent_settings
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.agents
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.agent_finance
  for each row execute function private.audit_row();

create or replace function private.my_agent_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select a.id
  from public.agents a
  join public.profiles p on p.id = a.user_id and p.is_active and p.deleted_at is null
  where a.user_id = (select auth.uid()) and a.is_active and a.deleted_at is null
$$;

create or replace function public.agent_portal_enabled()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select enabled from public.agent_settings where id), false)
$$;

alter table public.agent_settings enable row level security;
alter table public.agents enable row level security;
alter table public.agent_finance enable row level security;

revoke all on public.agent_settings, public.agents, public.agent_finance from anon, authenticated;
grant select, update (enabled, claim_days, updated_by) on public.agent_settings to authenticated;
grant select on public.agents, public.agent_finance to authenticated;
grant insert (kind, name, office_name, phone, email, address, agreement_number, agreement_start,
  agreement_end, agreement_path, note, created_by)
  on public.agents to authenticated;
grant update (kind, name, office_name, phone, email, address, agreement_number, agreement_start,
  agreement_end, agreement_path, note, is_active, user_id, deleted_at)
  on public.agents to authenticated;
grant insert, update on public.agent_finance to authenticated;
grant all on public.agent_settings, public.agents, public.agent_finance to service_role;
grant usage on sequence public.agent_code_seq to authenticated, service_role;

create policy "pengaturan agen: dibaca owner, manajer marketing, keuangan"
  on public.agent_settings for select to authenticated
  using (private.has_role('owner', 'marketing_manager', 'finance'));
create policy "pengaturan agen: diubah owner"
  on public.agent_settings for update to authenticated
  using (private.has_role('owner')) with check (private.has_role('owner'));

create policy "agen: dibaca owner, manajer marketing, keuangan, atau agen sendiri"
  on public.agents for select to authenticated
  using (
    private.has_role('owner', 'marketing_manager', 'finance')
    or (user_id = (select auth.uid()) and deleted_at is null)
  );
create policy "agen: ditambah owner"
  on public.agents for insert to authenticated
  with check (private.has_role('owner'));
create policy "agen: diubah owner"
  on public.agents for update to authenticated
  using (private.has_role('owner')) with check (private.has_role('owner'));

create policy "data keuangan agen: owner, keuangan, atau agen sendiri"
  on public.agent_finance for select to authenticated
  using (private.has_role('owner', 'finance') or agent_id = private.my_agent_id());
create policy "data keuangan agen: ditambah owner"
  on public.agent_finance for insert to authenticated
  with check (private.has_role('owner'));
create policy "data keuangan agen: diubah owner"
  on public.agent_finance for update to authenticated
  using (private.has_role('owner')) with check (private.has_role('owner'));

revoke execute on function private.my_agent_id() from public, anon;
grant execute on function private.my_agent_id() to authenticated;
revoke execute on function public.agent_portal_enabled() from public;
grant execute on function public.agent_portal_enabled() to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('agent-documents', 'agent-documents', false, 5242880, array['application/pdf'])
on conflict (id) do nothing;

create policy "dokumen agen: diunggah owner"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'agent-documents' and private.has_role('owner'));
create policy "dokumen agen: dibaca owner, keuangan, atau agen pemilik"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'agent-documents'
    and (
      private.has_role('owner', 'finance')
      or (storage.foldername(name))[1] = private.my_agent_id()::text
    )
  );
create policy "dokumen agen: dihapus owner"
  on storage.objects for delete to authenticated
  using (bucket_id = 'agent-documents' and private.has_role('owner'));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'agents'
  ) then
    alter publication supabase_realtime add table public.agents;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'agent_settings'
  ) then
    alter publication supabase_realtime add table public.agent_settings;
  end if;
end;
$$;
