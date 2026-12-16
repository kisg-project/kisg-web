create table public.meta_lead_forms (
  form_id text primary key,
  name text,
  page_id text,
  project_id uuid references public.projects (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meta_lead_forms_form_id check (form_id ~ '^[0-9]{1,30}$'),
  constraint meta_lead_forms_name check (name is null or char_length(name) <= 200)
);

create trigger set_updated_at before update on public.meta_lead_forms
  for each row execute function private.set_updated_at();

alter table public.meta_lead_forms enable row level security;

grant select on public.meta_lead_forms to authenticated;
grant all on public.meta_lead_forms to service_role;

create policy "form iklan meta: dibaca owner dan manajer marketing"
  on public.meta_lead_forms for select to authenticated
  using (private.has_role('owner', 'admin', 'marketing_manager'));

create table public.meta_leadgen_events (
  id uuid primary key default gen_random_uuid(),
  leadgen_id text not null,
  form_id text,
  page_id text,
  ad_id text,
  meta_created_at timestamptz,
  status text not null default 'menunggu',
  attempts smallint not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  lead_id uuid references public.leads (id) on delete set null,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint meta_leadgen_events_leadgen_id unique (leadgen_id),
  constraint meta_leadgen_events_leadgen_id_format check (leadgen_id ~ '^[0-9]{1,30}$'),
  constraint meta_leadgen_events_status check (status in ('menunggu', 'selesai', 'gagal')),
  constraint meta_leadgen_events_error check (last_error is null or char_length(last_error) <= 500)
);

create index meta_leadgen_events_due_idx on public.meta_leadgen_events (next_attempt_at)
  where status = 'menunggu';
create index meta_leadgen_events_created_idx on public.meta_leadgen_events (created_at desc);
create index meta_leadgen_events_lead_idx on public.meta_leadgen_events (lead_id) where lead_id is not null;

alter table public.meta_leadgen_events enable row level security;

grant select on public.meta_leadgen_events to authenticated;
grant all on public.meta_leadgen_events to service_role;

create policy "lead iklan meta: dibaca owner dan manajer marketing"
  on public.meta_leadgen_events for select to authenticated
  using (private.has_role('owner', 'admin', 'marketing_manager'));

create or replace function private.remember_meta_worker_url(p_worker_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_worker_url is not null and p_worker_url ~ '^https?://[^ ]+$' then
    insert into private.app_config (key, value) values ('meta_worker_url', p_worker_url)
    on conflict (key) do update set value = excluded.value, updated_at = now()
    where private.app_config.value is distinct from excluded.value;
  end if;
end;
$$;
revoke all on function private.remember_meta_worker_url(text) from public, anon, authenticated;

create or replace function public.meta_leadgen_receive(p_items jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Daftar lead tidak valid.' using errcode = '22023';
  end if;
  with items as (
    select
      i ->> 'leadgen_id' as leadgen_id,
      nullif(i ->> 'form_id', '') as form_id,
      nullif(i ->> 'page_id', '') as page_id,
      nullif(i ->> 'ad_id', '') as ad_id,
      case when (i ->> 'created_time') ~ '^[0-9]{1,12}$'
        then to_timestamp((i ->> 'created_time')::bigint) end as meta_created_at
    from jsonb_array_elements(p_items) as i
  ), inserted as (
    insert into public.meta_leadgen_events (leadgen_id, form_id, page_id, ad_id, meta_created_at)
    select distinct on (leadgen_id) leadgen_id, form_id, page_id, ad_id, meta_created_at
    from items
    where leadgen_id ~ '^[0-9]{1,30}$'
    on conflict (leadgen_id) do nothing
    returning 1
  )
  select count(*)::int into v_count from inserted;
  return v_count;
end;
$$;
revoke all on function public.meta_leadgen_receive(jsonb) from public, anon, authenticated;
grant execute on function public.meta_leadgen_receive(jsonb) to service_role;

create or replace function public.meta_leadgen_claim(p_limit integer, p_worker_url text default null)
returns setof public.meta_leadgen_events
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.remember_meta_worker_url(p_worker_url);

  update public.meta_leadgen_events
  set status = 'gagal', last_error = 'Lead lebih dari 90 hari, tidak bisa diambil dari Meta.'
  where status = 'menunggu' and coalesce(meta_created_at, created_at) < now() - interval '90 days';

  return query
  with due as (
    select e.id from public.meta_leadgen_events e
    where e.status = 'menunggu' and e.next_attempt_at <= now()
    order by e.next_attempt_at
    limit greatest(1, least(coalesce(p_limit, 20), 100))
    for update skip locked
  )
  update public.meta_leadgen_events e
  set attempts = e.attempts + 1, next_attempt_at = now() + interval '5 minutes'
  from due
  where e.id = due.id
  returning e.*;
end;
$$;
revoke all on function public.meta_leadgen_claim(integer, text) from public, anon, authenticated;
grant execute on function public.meta_leadgen_claim(integer, text) to service_role;

create or replace function public.meta_leadgen_fail(p_event uuid, p_error text, p_permanent boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.meta_leadgen_events
  set
    status = case when p_permanent or attempts >= 8 then 'gagal' else 'menunggu' end,
    next_attempt_at = now() + least(interval '6 hours', interval '1 minute' * power(2, attempts)),
    last_error = left(coalesce(nullif(btrim(p_error), ''), 'Lead gagal diambil dari Meta.'), 500)
  where id = p_event and status = 'menunggu';
end;
$$;
revoke all on function public.meta_leadgen_fail(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.meta_leadgen_fail(uuid, text, boolean) to service_role;

create or replace function public.ingest_meta_lead(
  p_event uuid,
  p_full_name text,
  p_phone text,
  p_email text,
  p_form_id text,
  p_form_name text,
  p_note text
)
returns table (lead_id uuid, is_new boolean, already boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.meta_leadgen_events;
  v_lead uuid;
  v_new boolean;
  v_project uuid;
  v_form_name text;
begin
  select * into v_event from public.meta_leadgen_events where id = p_event for update;
  if v_event.id is null then
    raise exception 'Lead iklan tidak ditemukan.' using errcode = 'P0002';
  end if;

  select l.id into v_lead from public.leads l where l.meta_lead_id = v_event.leadgen_id;
  if v_lead is not null then
    update public.meta_leadgen_events
    set status = 'selesai', lead_id = v_lead, processed_at = coalesce(processed_at, now()), last_error = null
    where id = p_event;
    return query select v_lead, false, true;
    return;
  end if;

  if p_form_id is not null and p_form_id ~ '^[0-9]{1,30}$' then
    insert into public.meta_lead_forms (form_id, name, page_id)
    values (p_form_id, nullif(left(btrim(coalesce(p_form_name, '')), 200), ''), v_event.page_id)
    on conflict (form_id) do update
      set name = coalesce(excluded.name, public.meta_lead_forms.name),
          page_id = coalesce(public.meta_lead_forms.page_id, excluded.page_id);
    select f.project_id, f.name into v_project, v_form_name
    from public.meta_lead_forms f where f.form_id = p_form_id;
  end if;

  select u.lead_id, u.is_new into v_lead, v_new
  from public.upsert_lead(
    coalesce(nullif(left(btrim(coalesce(p_full_name, '')), 120), ''), 'Lead iklan Meta'),
    p_phone,
    p_email,
    v_project,
    null,
    'meta_lead_ads',
    left('Meta Lead Ads: ' || coalesce(v_form_name, nullif(btrim(coalesce(p_form_name, '')), ''), 'form tanpa nama'), 200),
    left(p_note, 1000),
    'meta-lead-ads'
  ) as u;

  update public.leads l set meta_lead_id = v_event.leadgen_id
  where l.id = v_lead and l.meta_lead_id is null;

  update public.meta_leadgen_events
  set status = 'selesai', lead_id = v_lead, processed_at = now(), last_error = null
  where id = p_event;

  return query select v_lead, v_new, false;
end;
$$;
revoke all on function public.ingest_meta_lead(uuid, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.ingest_meta_lead(uuid, text, text, text, text, text, text) to service_role;

create or replace function public.set_meta_form_project(p_form_id text, p_project uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role('owner', 'admin', 'marketing_manager') then
    raise exception 'Hanya owner dan manajer marketing yang bisa mengatur form iklan.' using errcode = '42501';
  end if;
  if p_project is not null and not exists (
    select 1 from public.projects where id = p_project and deleted_at is null
  ) then
    raise exception 'Proyek tidak ditemukan.' using errcode = '22023';
  end if;
  update public.meta_lead_forms set project_id = p_project where form_id = p_form_id;
  if not found then
    raise exception 'Form iklan tidak ditemukan.' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.set_meta_form_project(text, uuid) from public, anon;
grant execute on function public.set_meta_form_project(text, uuid) to authenticated;

create or replace function public.retry_meta_leadgen(p_event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role('owner', 'admin', 'marketing_manager') then
    raise exception 'Hanya owner dan manajer marketing yang bisa mengambil ulang lead.' using errcode = '42501';
  end if;
  update public.meta_leadgen_events
  set status = 'menunggu', attempts = 0, next_attempt_at = now(), last_error = null
  where id = p_event and status = 'gagal'
    and coalesce(meta_created_at, created_at) >= now() - interval '90 days';
  if not found then
    raise exception 'Lead tidak bisa diambil ulang. Lead lebih dari 90 hari atau sudah masuk CRM.' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public.retry_meta_leadgen(uuid) from public, anon;
grant execute on function public.retry_meta_leadgen(uuid) to authenticated;

create or replace function public.meta_outbox_claim(p_limit integer, p_worker_url text default null)
returns setof public.meta_event_outbox
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.remember_meta_worker_url(p_worker_url);

  update public.meta_event_outbox
  set status = 'gagal', last_error = 'Event lebih dari 7 hari, tidak diterima Meta.'
  where status = 'menunggu' and event_time < now() - interval '7 days';

  return query
  with due as (
    select o.id from public.meta_event_outbox o
    where o.status = 'menunggu' and o.next_attempt_at <= now()
    order by o.next_attempt_at
    limit greatest(1, least(coalesce(p_limit, 100), 500))
    for update skip locked
  )
  update public.meta_event_outbox o
  set attempts = o.attempts + 1, next_attempt_at = now() + interval '5 minutes'
  from due
  where o.id = due.id
  returning o.*;
end;
$$;

create or replace function private.meta_outbox_kick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
begin
  delete from public.meta_event_outbox
  where (status = 'terkirim' and sent_at < now() - interval '30 days')
     or (status = 'gagal' and created_at < now() - interval '90 days');
  delete from public.meta_leadgen_events
  where (status = 'selesai' and processed_at < now() - interval '90 days')
     or (status = 'gagal' and created_at < now() - interval '180 days');

  select value into v_url from private.app_config where key = 'meta_worker_url';
  if v_url is null then
    return;
  end if;
  if not exists (
    select 1 from public.meta_event_outbox where status = 'menunggu' and next_attempt_at <= now()
  ) and not exists (
    select 1 from public.meta_leadgen_events where status = 'menunggu' and next_attempt_at <= now()
  ) then
    return;
  end if;
  perform net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-worker-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'meta_worker_secret')
    ),
    timeout_milliseconds := 10000
  );
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'meta_leadgen_events'
  ) then
    alter publication supabase_realtime add table public.meta_leadgen_events;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'meta_lead_forms'
  ) then
    alter publication supabase_realtime add table public.meta_lead_forms;
  end if;
end;
$$;
