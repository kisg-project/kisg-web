alter table public.notifications drop constraint notifications_href_portal;
alter table public.notifications add constraint notifications_href_app check (
  href in ('/portal', '/agen') or href like '/portal/%' or href like '/agen/%'
);

alter table public.leads add column agent_id uuid references public.agents (id);
create index leads_agent_idx on public.leads (agent_id) where agent_id is not null;

create table public.agent_claims (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents (id),
  lead_id uuid not null references public.leads (id) on delete cascade,
  status public.agent_claim_status not null default 'aktif',
  expires_at timestamptz not null,
  reminded_at timestamptz,
  closed_at timestamptz,
  cancel_reason text check (cancel_reason is null or char_length(cancel_reason) <= 300),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id)
);
create unique index agent_claims_lead_open on public.agent_claims (lead_id)
  where status in ('aktif', 'closing');
create index agent_claims_agent_idx on public.agent_claims (agent_id, created_at desc);
create index agent_claims_expiry_idx on public.agent_claims (expires_at) where status = 'aktif';

create trigger set_updated_at before update on public.agent_claims
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.agent_claims
  for each row execute function private.audit_row();

alter table public.agent_claims enable row level security;
revoke all on public.agent_claims from anon, authenticated;
grant select on public.agent_claims to authenticated;
grant all on public.agent_claims to service_role;

create policy "klaim agen: owner, manajer marketing, keuangan, atau agen pemilik"
  on public.agent_claims for select to authenticated
  using (
    private.has_role('owner', 'marketing_manager', 'finance')
    or agent_id = private.my_agent_id()
  );

create or replace function public.agent_register_claim(
  p_full_name text,
  p_phone text,
  p_consent boolean,
  p_project uuid default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agent uuid := private.my_agent_id();
  v_settings public.agent_settings%rowtype;
  v_phone text := public.normalize_phone_id(coalesce(p_phone, ''));
  v_name text := btrim(coalesce(p_full_name, ''));
  v_code text;
  v_lead uuid;
  v_claim uuid;
begin
  select * into v_settings from public.agent_settings where id;
  if v_agent is null or not coalesce(v_settings.enabled, false) then
    raise exception 'Hanya agen aktif yang bisa mendaftarkan konsumen.' using errcode = '42501';
  end if;
  if not coalesce(p_consent, false) then
    raise exception 'Centang persetujuan konsumen dulu.' using errcode = '22023';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'Isi nama konsumen, 2 sampai 80 huruf.' using errcode = '22023';
  end if;
  if v_phone is null or v_phone !~ '^\+62[0-9]{8,12}$' then
    raise exception 'Nomor HP tidak valid. Contoh: 0812 3456 7890.' using errcode = '22023';
  end if;
  if p_project is not null and not exists (
    select 1 from public.projects
    where id = p_project and deleted_at is null and status = 'tersedia' and content_status = 'terbit'
  ) then
    raise exception 'Proyek tidak tersedia.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('agent-claim:' || v_phone));
  if exists (
    select 1 from public.leads
    where phone = v_phone and deleted_at is null and merged_into_id is null
  ) then
    raise exception 'Nomor ini sudah terdaftar di KIS Group, jadi tidak bisa diklaim.' using errcode = '22023';
  end if;
  if (
    select count(*) from public.agent_claims
    where agent_id = v_agent and created_at > now() - interval '24 hours'
  ) >= 30 then
    raise exception 'Batas 30 konsumen per hari sudah tercapai. Coba lagi besok.' using errcode = '22023';
  end if;

  select code into v_code from public.agents where id = v_agent;
  insert into public.leads (
    full_name, phone, project_id, source_kind, source_detail, note,
    consent_pdp_at, consent_text_version, agent_id, created_by
  )
  values (
    v_name, v_phone, p_project, 'agen', v_code, nullif(btrim(coalesce(p_note, '')), ''),
    now(), 'agen-v1', v_agent, auth.uid()
  )
  returning id into v_lead;

  insert into public.agent_claims (agent_id, lead_id, expires_at, note, created_by)
  values (
    v_agent, v_lead, now() + make_interval(days => v_settings.claim_days),
    nullif(btrim(coalesce(p_note, '')), ''), auth.uid()
  )
  returning id into v_claim;
  return v_claim;
end;
$$;

create or replace function public.my_agent_claims()
returns table (
  id uuid,
  lead_id uuid,
  full_name text,
  phone text,
  project_name text,
  stage public.lead_stage,
  status public.agent_claim_status,
  expires_at timestamptz,
  closed_at timestamptz,
  cancel_reason text,
  marketing_name text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, l.id, l.full_name, l.phone, p.name, l.stage, c.status, c.expires_at,
    c.closed_at, c.cancel_reason, m.full_name, c.created_at
  from public.agent_claims c
  join public.leads l on l.id = c.lead_id
  left join public.projects p on p.id = l.project_id
  left join public.profiles m on m.id = l.owner_id
  where c.agent_id = private.my_agent_id()
  order by c.created_at desc
$$;

create or replace function public.agent_available_units(p_project uuid default null)
returns table (
  id uuid,
  project_id uuid,
  project_name text,
  project_slug text,
  code text,
  cluster text,
  type_name text,
  land_area numeric,
  building_area numeric,
  "position" public.unit_position,
  facing text,
  price bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, p.id, p.name, p.slug, u.code, u.cluster, t.name, u.land_area, u.building_area,
    u.position, u.facing, u.price
  from public.units u
  join public.projects p on p.id = u.project_id
    and p.deleted_at is null and p.status = 'tersedia' and p.content_status = 'terbit'
  left join public.unit_types t on t.id = u.unit_type_id
  where private.my_agent_id() is not null
    and u.deleted_at is null and u.status = 'tersedia'
    and (p_project is null or u.project_id = p_project)
  order by p.sort_order, p.name, u.block, u.number
$$;

create or replace function public.extend_agent_claim(p_claim uuid, p_days integer)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claim public.agent_claims%rowtype;
  v_until timestamptz;
begin
  if not private.has_role('owner', 'marketing_manager') then
    raise exception 'Hanya owner atau manajer marketing yang bisa memperpanjang klaim.' using errcode = '42501';
  end if;
  if p_days is null or p_days < 1 or p_days > 90 then
    raise exception 'Perpanjangan 1 sampai 90 hari.' using errcode = '22023';
  end if;
  select * into v_claim from public.agent_claims where id = p_claim for update;
  if not found then
    raise exception 'Klaim tidak ditemukan.' using errcode = '22023';
  end if;
  if v_claim.status not in ('aktif', 'kedaluwarsa') then
    raise exception 'Klaim ini sudah closing atau dibatalkan.' using errcode = '22023';
  end if;
  if v_claim.status = 'kedaluwarsa' and exists (
    select 1 from public.agent_claims
    where lead_id = v_claim.lead_id and id <> v_claim.id and status in ('aktif', 'closing')
  ) then
    raise exception 'Konsumen ini sudah diklaim agen lain.' using errcode = '22023';
  end if;
  v_until := greatest(v_claim.expires_at, now()) + make_interval(days => p_days);
  update public.agent_claims
  set status = 'aktif', expires_at = v_until, reminded_at = null
  where id = p_claim;
  return v_until;
end;
$$;

create or replace function public.cancel_agent_claim(p_claim uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not private.has_role('owner', 'marketing_manager') then
    raise exception 'Hanya owner atau manajer marketing yang bisa membatalkan klaim.' using errcode = '42501';
  end if;
  if char_length(v_reason) < 5 or char_length(v_reason) > 300 then
    raise exception 'Tulis alasan pembatalan, 5 sampai 300 huruf.' using errcode = '22023';
  end if;
  update public.agent_claims
  set status = 'dibatalkan', cancel_reason = v_reason, closed_at = now()
  where id = p_claim and status in ('aktif', 'kedaluwarsa');
  if not found then
    raise exception 'Klaim ini sudah closing atau dibatalkan.' using errcode = '22023';
  end if;
end;
$$;

create or replace function private.sync_agent_claim()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if new.stage is not distinct from old.stage then
    return new;
  end if;
  if new.stage in ('booking_fee', 'proses_berkas', 'akad') then
    with closed as (
      update public.agent_claims
      set status = 'closing', closed_at = now()
      where lead_id = new.id and status = 'aktif'
      returning agent_id, id
    )
    insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
    select a.user_id, 'konsumen_agen_closing', new.full_name || ' sudah booking',
      'Klaim terkunci untuk komisi Anda.', '/agen/konsumen', 'klaim-closing:' || closed.id
    from closed
    join public.agents a on a.id = closed.agent_id
    where a.user_id is not null
    on conflict (user_id, dedupe_key) do nothing;
  elsif new.stage = 'batal' then
    update public.agent_claims
    set status = 'dibatalkan', cancel_reason = coalesce(cancel_reason, 'Konsumen batal.'), closed_at = now()
    where lead_id = new.id and status in ('aktif', 'closing');
  end if;
  return new;
end;
$$;

create trigger sync_agent_claim after update of stage on public.leads
  for each row execute function private.sync_agent_claim();

create or replace function public.expire_agent_claims()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
begin
  with soon as (

    update public.agent_claims c
    set reminded_at = now()
    where c.status = 'aktif' and c.reminded_at is null
      and c.expires_at <= now() + interval '3 days' and c.expires_at > now()
    returning c.id, c.agent_id, c.lead_id, c.expires_at
  )
  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  select a.user_id, 'klaim_agen_berakhir', 'Klaim ' || l.full_name || ' segera berakhir',
    'Berakhir ' || to_char(soon.expires_at at time zone 'Asia/Jakarta', 'DD-MM-YYYY HH24.MI') || ' WIB.',
    '/agen/konsumen', 'klaim-segera:' || soon.id
  from soon
  join public.agents a on a.id = soon.agent_id
  join public.leads l on l.id = soon.lead_id
  where a.user_id is not null
  on conflict (user_id, dedupe_key) do nothing;

  update public.agent_claims
  set status = 'kedaluwarsa'
  where status = 'aktif' and expires_at <= now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.agent_register_claim(text, text, boolean, uuid, text) from public, anon;
grant execute on function public.agent_register_claim(text, text, boolean, uuid, text) to authenticated;
revoke execute on function public.my_agent_claims() from public, anon;
grant execute on function public.my_agent_claims() to authenticated;
revoke execute on function public.agent_available_units(uuid) from public, anon;
grant execute on function public.agent_available_units(uuid) to authenticated;
revoke execute on function public.extend_agent_claim(uuid, integer) from public, anon;
grant execute on function public.extend_agent_claim(uuid, integer) to authenticated;
revoke execute on function public.cancel_agent_claim(uuid, text) from public, anon;
grant execute on function public.cancel_agent_claim(uuid, text) to authenticated;
revoke all on function public.expire_agent_claims() from public, anon, authenticated;
grant execute on function public.expire_agent_claims() to service_role;

create or replace function public.agent_lead_names(p_leads uuid[])
returns table (id uuid, full_name text, stage public.lead_stage, marketing_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.full_name, l.stage, m.full_name
  from public.leads l
  left join public.profiles m on m.id = l.owner_id
  where l.id = any (p_leads)
    and l.agent_id is not null
    and (private.has_role('owner', 'marketing_manager', 'finance') or l.agent_id = private.my_agent_id())
$$;

revoke execute on function public.agent_lead_names(uuid[]) from public, anon;
grant execute on function public.agent_lead_names(uuid[]) to authenticated;
select cron.schedule('expire-agent-claims', '7 * * * *', $$select public.expire_agent_claims()$$);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'agent_claims'
  ) then
    alter publication supabase_realtime add table public.agent_claims;
  end if;
end;
$$;
