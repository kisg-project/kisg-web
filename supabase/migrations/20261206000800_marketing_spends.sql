create table public.marketing_spends (
  id uuid primary key default gen_random_uuid(),
  month date not null,
  project_id uuid references public.projects (id),
  source public.lead_source_kind,
  amount bigint not null,
  note text,
  is_auto boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  deleted_at timestamptz,
  constraint marketing_spends_month check (month = date_trunc('month', month)::date),
  constraint marketing_spends_amount check (amount between 1000 and 100000000000),
  constraint marketing_spends_note check (note is null or char_length(note) <= 300)
);

create unique index marketing_spends_unique
  on public.marketing_spends (
    month,
    coalesce(project_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(source::text, ''),
    is_auto
  )
  where deleted_at is null;
create index marketing_spends_month_idx on public.marketing_spends (month) where deleted_at is null;

create trigger set_updated_at before update on public.marketing_spends
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.marketing_spends
  for each row execute function private.audit_row();

alter table public.marketing_spends enable row level security;

grant select on public.marketing_spends to authenticated;
grant insert (month, project_id, source, amount, note, created_by),
  update (amount, note)
  on public.marketing_spends to authenticated;
grant all on public.marketing_spends to service_role;

create policy "biaya pemasaran: dibaca owner, direksi, dan manajer marketing"
  on public.marketing_spends for select to authenticated
  using (
    deleted_at is null
    and private.has_role('owner', 'admin', 'direktur', 'general_manager', 'marketing_manager', 'marketing_supervisor')
  );

create policy "biaya pemasaran: dicatat owner dan manajer marketing"
  on public.marketing_spends for insert to authenticated
  with check (
    private.has_role('owner', 'marketing_manager')
    and not is_auto
    and deleted_at is null
    and created_by = (select auth.uid())
  );

create policy "biaya pemasaran: diubah owner dan manajer marketing"
  on public.marketing_spends for update to authenticated
  using (deleted_at is null and not is_auto and private.has_role('owner', 'marketing_manager'))
  with check (not is_auto and private.has_role('owner', 'marketing_manager'));

create or replace function public.delete_marketing_spend(p_spend uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role('owner', 'marketing_manager') then
    raise exception 'Hanya owner dan manajer marketing yang bisa menghapus biaya pemasaran.' using errcode = '42501';
  end if;
  update public.marketing_spends set deleted_at = now()
  where id = p_spend and deleted_at is null and not is_auto;
  if not found then
    raise exception 'Biaya pemasaran tidak ditemukan atau tercatat otomatis.' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.delete_marketing_spend(uuid) from public, anon;
grant execute on function public.delete_marketing_spend(uuid) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'marketing_spends'
  ) then
    alter publication supabase_realtime add table public.marketing_spends;
  end if;
end;
$$;
