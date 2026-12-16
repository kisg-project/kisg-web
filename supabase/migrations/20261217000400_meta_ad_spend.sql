create table public.meta_campaigns (
  campaign_id text primary key,
  name text not null,
  project_id uuid references public.projects (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meta_campaigns_id check (campaign_id ~ '^[0-9]{1,30}$'),
  constraint meta_campaigns_name check (char_length(name) between 1 and 300)
);

create trigger set_updated_at before update on public.meta_campaigns
  for each row execute function private.set_updated_at();

alter table public.meta_campaigns enable row level security;
grant select on public.meta_campaigns to authenticated;
grant all on public.meta_campaigns to service_role;

create policy "kampanye meta: dibaca owner, direksi, dan manajer marketing"
  on public.meta_campaigns for select to authenticated
  using (private.has_role('owner', 'admin', 'direktur', 'general_manager', 'marketing_manager', 'marketing_supervisor'));

create table public.meta_campaign_spends (
  month date not null,
  campaign_id text not null references public.meta_campaigns (campaign_id) on delete cascade,
  spend bigint not null default 0,
  impressions bigint not null default 0,
  clicks bigint not null default 0,
  meta_leads integer not null default 0,
  synced_at timestamptz not null default now(),
  primary key (month, campaign_id),
  constraint meta_campaign_spends_month check (month = date_trunc('month', month)::date),
  constraint meta_campaign_spends_values check (spend >= 0 and impressions >= 0 and clicks >= 0 and meta_leads >= 0)
);

alter table public.meta_campaign_spends enable row level security;
grant select on public.meta_campaign_spends to authenticated;
grant all on public.meta_campaign_spends to service_role;

create policy "biaya kampanye meta: dibaca owner, direksi, dan manajer marketing"
  on public.meta_campaign_spends for select to authenticated
  using (private.has_role('owner', 'admin', 'direktur', 'general_manager', 'marketing_manager', 'marketing_supervisor'));

create or replace function private.meta_spend_rollup(p_month date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
  v_id uuid;
begin
  for v_row in
    select c.project_id, sum(s.spend)::bigint as amount
    from public.meta_campaign_spends s
    join public.meta_campaigns c on c.campaign_id = s.campaign_id
    where s.month = p_month
    group by c.project_id
  loop
    select id into v_id from public.marketing_spends
    where month = p_month and is_auto and source = 'meta_lead_ads' and deleted_at is null
      and project_id is not distinct from v_row.project_id;
    if v_row.amount < 1000 then
      update public.marketing_spends set deleted_at = now() where id = v_id;
    elsif v_id is null then
      insert into public.marketing_spends (month, project_id, source, amount, note, is_auto)
      values (p_month, v_row.project_id, 'meta_lead_ads', v_row.amount, 'Biaya iklan Meta (otomatis)', true);
    else
      update public.marketing_spends set amount = v_row.amount where id = v_id and amount <> v_row.amount;
    end if;
  end loop;

  update public.marketing_spends m set deleted_at = now()
  where m.month = p_month and m.is_auto and m.source = 'meta_lead_ads' and m.deleted_at is null
    and not exists (
      select 1 from public.meta_campaign_spends s
      join public.meta_campaigns c on c.campaign_id = s.campaign_id
      where s.month = p_month and c.project_id is not distinct from m.project_id
      group by c.project_id
      having sum(s.spend) >= 1000
    );
end;
$$;
revoke all on function private.meta_spend_rollup(date) from public, anon, authenticated;

create or replace function public.meta_spend_claim()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_last timestamptz;
begin
  insert into private.app_config (key, value) values ('meta_spend_enabled', '1')
  on conflict (key) do nothing;
  select value::timestamptz into v_last from private.app_config where key = 'meta_spend_claimed_at' for update;
  if v_last is not null and v_last > now() - interval '12 hours' then
    return false;
  end if;
  insert into private.app_config (key, value) values ('meta_spend_claimed_at', now()::text)
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return true;
end;
$$;
revoke all on function public.meta_spend_claim() from public, anon, authenticated;
grant execute on function public.meta_spend_claim() to service_role;

create or replace function public.meta_spend_disable()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.app_config where key in ('meta_spend_enabled', 'meta_spend_claimed_at', 'meta_spend_error');
$$;
revoke all on function public.meta_spend_disable() from public, anon, authenticated;
grant execute on function public.meta_spend_disable() to service_role;

create or replace function public.meta_spend_failed(p_error text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.app_config (key, value) values
    ('meta_spend_claimed_at', (now() - interval '11 hours')::text),
    ('meta_spend_error', left(coalesce(nullif(btrim(p_error), ''), 'Sinkron biaya iklan gagal.'), 500))
  on conflict (key) do update set value = excluded.value, updated_at = now();
$$;
revoke all on function public.meta_spend_failed(text) from public, anon, authenticated;
grant execute on function public.meta_spend_failed(text) to service_role;

create or replace function public.meta_spend_status()
returns table (synced_at timestamptz, last_error text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.has_role('owner', 'admin', 'marketing_manager') then
    raise exception 'Hanya owner dan manajer marketing yang bisa melihat sinkron biaya iklan.' using errcode = '42501';
  end if;
  return query select
    (select value::timestamptz from private.app_config where key = 'meta_spend_synced_at'),
    (select value from private.app_config where key = 'meta_spend_error');
end;
$$;
revoke all on function public.meta_spend_status() from public, anon;
grant execute on function public.meta_spend_status() to authenticated;
create or replace function public.meta_spend_apply(p_month date, p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows jsonb;
begin
  if p_month is null or p_month <> date_trunc('month', p_month)::date then
    raise exception 'Bulan tidak valid.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Data biaya tidak valid.' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'campaign_id', x.campaign_id, 'name', x.name, 'spend', x.spend,
    'impressions', x.impressions, 'clicks', x.clicks, 'meta_leads', x.meta_leads)), '[]'::jsonb)
  into v_rows
  from (select
    r ->> 'campaign_id' as campaign_id,
    left(coalesce(nullif(btrim(r ->> 'campaign_name'), ''), 'Kampanye ' || (r ->> 'campaign_id')), 300) as name,
    greatest(0, round(coalesce(nullif(r ->> 'spend', '')::numeric, 0)))::bigint as spend,
    greatest(0, coalesce(nullif(r ->> 'impressions', '')::bigint, 0)) as impressions,
    greatest(0, coalesce(nullif(r ->> 'clicks', '')::bigint, 0)) as clicks,
    greatest(0, coalesce(nullif(r ->> 'leads', '')::integer, 0)) as meta_leads
  from jsonb_array_elements(p_rows) as r
  where (r ->> 'campaign_id') ~ '^[0-9]{1,30}$') as x;

  insert into public.meta_campaigns (campaign_id, name)
  select distinct on (r.campaign_id) r.campaign_id, r.name from jsonb_to_recordset(v_rows) as r(campaign_id text, name text, spend bigint, impressions bigint, clicks bigint, meta_leads integer)
  on conflict (campaign_id) do update set name = excluded.name
  where public.meta_campaigns.name is distinct from excluded.name;

  delete from public.meta_campaign_spends s
  where s.month = p_month and not exists (select 1 from jsonb_to_recordset(v_rows) as r(campaign_id text, name text, spend bigint, impressions bigint, clicks bigint, meta_leads integer) where r.campaign_id = s.campaign_id);

  insert into public.meta_campaign_spends (month, campaign_id, spend, impressions, clicks, meta_leads, synced_at)
  select distinct on (r.campaign_id) p_month, r.campaign_id, r.spend, r.impressions, r.clicks, r.meta_leads, now()
  from jsonb_to_recordset(v_rows) as r(campaign_id text, name text, spend bigint, impressions bigint, clicks bigint, meta_leads integer)
  on conflict (month, campaign_id) do update set
    spend = excluded.spend, impressions = excluded.impressions, clicks = excluded.clicks,
    meta_leads = excluded.meta_leads, synced_at = now();

  perform private.meta_spend_rollup(p_month);
  insert into private.app_config (key, value) values ('meta_spend_synced_at', now()::text)
  on conflict (key) do update set value = excluded.value, updated_at = now();
  delete from private.app_config where key = 'meta_spend_error';
  return jsonb_array_length(v_rows);
end;
$$;
revoke all on function public.meta_spend_apply(date, jsonb) from public, anon, authenticated;
grant execute on function public.meta_spend_apply(date, jsonb) to service_role;

create or replace function public.set_meta_campaign_project(p_campaign text, p_project uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date;
begin
  if not private.has_role('owner', 'admin', 'marketing_manager') then
    raise exception 'Hanya owner dan manajer marketing yang bisa mengatur kampanye.' using errcode = '42501';
  end if;
  if p_project is not null and not exists (
    select 1 from public.projects where id = p_project and deleted_at is null
  ) then
    raise exception 'Proyek tidak ditemukan.' using errcode = '22023';
  end if;
  update public.meta_campaigns set project_id = p_project where campaign_id = p_campaign;
  if not found then
    raise exception 'Kampanye tidak ditemukan.' using errcode = 'P0002';
  end if;
  for v_month in select distinct month from public.meta_campaign_spends where campaign_id = p_campaign loop
    perform private.meta_spend_rollup(v_month);
  end loop;
end;
$$;
revoke all on function public.set_meta_campaign_project(text, uuid) from public, anon;
grant execute on function public.set_meta_campaign_project(text, uuid) to authenticated;

create or replace function public.meta_campaign_report(p_from date, p_to date, p_project uuid default null)
returns table (
  campaign_id text,
  name text,
  project_name text,
  spend bigint,
  impressions bigint,
  clicks bigint,
  meta_leads bigint,
  leads bigint,
  closings bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_from timestamptz;
  v_to timestamptz;
begin
  if not private.has_role('owner', 'admin', 'direktur', 'general_manager', 'marketing_manager', 'marketing_supervisor') then
    raise exception 'Laporan kampanye hanya untuk owner, direksi, dan manajer marketing.' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 731 then
    raise exception 'Periode laporan tidak valid.' using errcode = '22023';
  end if;
  v_from := p_from::timestamp at time zone 'Asia/Jakarta';
  v_to := (p_to + 1)::timestamp at time zone 'Asia/Jakarta';

  return query
  with first_touch as (
    select distinct on (t.lead_id) t.lead_id, c.campaign_id
    from public.utm_touchpoints t
    join public.meta_campaigns c
      on t.utm_campaign = c.campaign_id or lower(btrim(t.utm_campaign)) = lower(c.name)
    where t.lead_id is not null
    order by t.lead_id, t.occurred_at
  ),
  campaign_leads as (
    select ft.campaign_id, l.id, l.owner_id
    from first_touch ft
    join public.leads l on l.id = ft.lead_id
    where l.deleted_at is null and l.merged_into_id is null
      and l.created_at >= v_from and l.created_at < v_to
      and (p_project is null or l.project_id = p_project)
      and private.report_sees_lead(l.owner_id)
  ),
  totals as (
    select s.campaign_id, sum(s.spend)::bigint as spend, sum(s.impressions)::bigint as impressions,
      sum(s.clicks)::bigint as clicks, sum(s.meta_leads)::bigint as meta_leads
    from public.meta_campaign_spends s
    where s.month >= date_trunc('month', p_from)::date and s.month <= p_to
    group by s.campaign_id
  )
  select c.campaign_id, c.name, p.name,
    coalesce(t.spend, 0), coalesce(t.impressions, 0), coalesce(t.clicks, 0), coalesce(t.meta_leads, 0),
    (select count(*) from campaign_leads cl where cl.campaign_id = c.campaign_id),
    (select count(distinct d.lead_id) from campaign_leads cl
      join public.deals d on d.lead_id = cl.id
      where cl.campaign_id = c.campaign_id and d.status in ('spr', 'ppjb', 'akad', 'serah_terima'))
  from public.meta_campaigns c
  left join totals t on t.campaign_id = c.campaign_id
  left join public.projects p on p.id = c.project_id
  where (p_project is null or c.project_id = p_project)
    and (t.campaign_id is not null or exists (select 1 from campaign_leads cl where cl.campaign_id = c.campaign_id))
  order by coalesce(t.spend, 0) desc, c.name;
end;
$$;
revoke all on function public.meta_campaign_report(date, date, uuid) from public, anon;
grant execute on function public.meta_campaign_report(date, date, uuid) to authenticated;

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
  ) and not (
    exists (select 1 from private.app_config where key = 'meta_spend_enabled')
    and coalesce(
      (select value::timestamptz from private.app_config where key = 'meta_spend_claimed_at'),
      '-infinity'::timestamptz
    ) < now() - interval '12 hours'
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
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'meta_campaigns'
  ) then
    alter publication supabase_realtime add table public.meta_campaigns;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'meta_campaign_spends'
  ) then
    alter publication supabase_realtime add table public.meta_campaign_spends;
  end if;
end;
$$;
