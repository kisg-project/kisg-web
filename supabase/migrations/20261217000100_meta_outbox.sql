create extension if not exists pg_net with schema extensions;

create table if not exists private.app_config (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
revoke all on private.app_config from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'meta_worker_secret') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'meta_worker_secret',
      'Kunci pemanggil worker antrean Meta'
    );
  end if;
end;
$$;

create table public.meta_event_outbox (
  id uuid primary key default gen_random_uuid(),
  event_name text not null,
  event_id text not null,
  event_time timestamptz not null,
  action_source text not null,
  lead_id uuid references public.leads (id) on delete set null,
  payload jsonb not null,
  status text not null default 'menunggu',
  attempts smallint not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  response jsonb,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint meta_event_outbox_event_id unique (event_id),
  constraint meta_event_outbox_name check (char_length(event_name) between 1 and 60),
  constraint meta_event_outbox_event_id_len check (char_length(event_id) between 1 and 100),
  constraint meta_event_outbox_source check (action_source in ('website', 'chat', 'system_generated')),
  constraint meta_event_outbox_status check (status in ('menunggu', 'terkirim', 'gagal')),
  constraint meta_event_outbox_error check (last_error is null or char_length(last_error) <= 500)
);

create index meta_event_outbox_due_idx on public.meta_event_outbox (next_attempt_at)
  where status = 'menunggu';
create index meta_event_outbox_created_idx on public.meta_event_outbox (created_at desc);
create index meta_event_outbox_lead_idx on public.meta_event_outbox (lead_id) where lead_id is not null;

alter table public.meta_event_outbox enable row level security;

grant select on public.meta_event_outbox to authenticated;
grant all on public.meta_event_outbox to service_role;

create policy "antrean meta: dibaca owner dan manajer marketing"
  on public.meta_event_outbox for select to authenticated
  using (private.has_role('owner', 'admin', 'marketing_manager'));

create or replace function public.meta_worker_secret()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'meta_worker_secret'
$$;
revoke all on function public.meta_worker_secret() from public, anon, authenticated;
grant execute on function public.meta_worker_secret() to service_role;

create or replace function public.meta_outbox_claim(p_limit integer, p_worker_url text default null)
returns setof public.meta_event_outbox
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
revoke all on function public.meta_outbox_claim(integer, text) from public, anon, authenticated;
grant execute on function public.meta_outbox_claim(integer, text) to service_role;

create or replace function public.meta_outbox_finish(
  p_ids uuid[],
  p_ok boolean,
  p_error text default null,
  p_response jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_ok then
    update public.meta_event_outbox
    set status = 'terkirim', sent_at = now(), last_error = null, response = p_response
    where id = any (p_ids) and status = 'menunggu';
    return;
  end if;
  update public.meta_event_outbox
  set
    status = case when attempts >= 8 then 'gagal' else 'menunggu' end,
    next_attempt_at = now() + least(interval '6 hours', interval '1 minute' * power(2, attempts)),
    last_error = left(coalesce(nullif(btrim(p_error), ''), 'Meta menolak event.'), 500),
    response = p_response
  where id = any (p_ids) and status = 'menunggu';
end;
$$;
revoke all on function public.meta_outbox_finish(uuid[], boolean, text, jsonb) from public, anon, authenticated;
grant execute on function public.meta_outbox_finish(uuid[], boolean, text, jsonb) to service_role;

create or replace function public.retry_meta_event(p_event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_role('owner', 'admin', 'marketing_manager') then
    raise exception 'Hanya owner dan manajer marketing yang bisa mengirim ulang event.' using errcode = '42501';
  end if;
  update public.meta_event_outbox
  set status = 'menunggu', attempts = 0, next_attempt_at = now(), last_error = null
  where id = p_event and status = 'gagal' and event_time >= now() - interval '7 days';
  if not found then
    raise exception 'Event tidak bisa dikirim ulang. Event lebih dari 7 hari atau sudah terkirim.' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public.retry_meta_event(uuid) from public, anon;
grant execute on function public.retry_meta_event(uuid) to authenticated;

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

  select value into v_url from private.app_config where key = 'meta_worker_url';
  if v_url is null then
    return;
  end if;
  if not exists (
    select 1 from public.meta_event_outbox where status = 'menunggu' and next_attempt_at <= now()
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
revoke all on function private.meta_outbox_kick() from public, anon, authenticated;

select cron.schedule('meta-outbox-kick', '* * * * *', $$select private.meta_outbox_kick()$$);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'meta_event_outbox'
  ) then
    alter publication supabase_realtime add table public.meta_event_outbox;
  end if;
end;
$$;
