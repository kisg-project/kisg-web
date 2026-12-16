create or replace function private.meta_sha256(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_value is null or btrim(p_value) = '' then null
    else encode(extensions.digest(p_value, 'sha256'), 'hex') end
$$;
revoke all on function private.meta_sha256(text) from public, anon, authenticated;

create or replace function private.meta_crm_stage_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_time timestamptz := greatest(now(), new.created_at + interval '1 second');
  v_user jsonb;
  v_event_id text;
begin
  if new.stage is not distinct from old.stage or new.deleted_at is not null or new.merged_into_id is not null then
    return new;
  end if;
  if not exists (select 1 from private.app_config where key = 'meta_capi_enabled') then
    return new;
  end if;

  v_user := jsonb_strip_nulls(jsonb_build_object(
    'lead_id', case when new.meta_lead_id ~ '^[0-9]{1,16}$' and new.meta_lead_id::numeric <= 9007199254740991 then to_jsonb(new.meta_lead_id::bigint)
      when new.meta_lead_id is not null then to_jsonb(new.meta_lead_id) end,
    'em', case when new.email is not null then jsonb_build_array(private.meta_sha256(lower(btrim(new.email)))) end,
    'ph', jsonb_build_array(private.meta_sha256(regexp_replace(new.phone, '[^0-9]', '', 'g'))),
    'external_id', jsonb_build_array(private.meta_sha256(new.id::text)),
    'fbp', new.fbp,
    'fbc', new.fbc
  ));
  v_event_id := 'crm-' || new.id::text || '-' || new.stage::text || '-' || floor(extract(epoch from v_time))::bigint::text;

  insert into public.meta_event_outbox (event_name, event_id, event_time, action_source, lead_id, payload)
  values (
    new.stage::text,
    v_event_id,
    v_time,
    'system_generated',
    new.id,
    jsonb_build_object(
      'event_name', new.stage::text,
      'event_time', floor(extract(epoch from v_time))::bigint,
      'event_id', v_event_id,
      'action_source', 'system_generated',
      'user_data', v_user,
      'custom_data', jsonb_build_object('event_source', 'crm', 'lead_event_source', 'KIS CRM')
    )
  )
  on conflict (event_id) do nothing;
  return new;
end;
$$;
revoke all on function private.meta_crm_stage_event() from public, anon, authenticated;

create trigger meta_crm_stage_event
  after update of stage on public.leads
  for each row execute function private.meta_crm_stage_event();

create or replace function public.meta_outbox_claim(p_limit integer, p_worker_url text default null)
returns setof public.meta_event_outbox
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.remember_meta_worker_url(p_worker_url);
  insert into private.app_config (key, value) values ('meta_capi_enabled', '1')
  on conflict (key) do nothing;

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

create or replace function public.meta_capi_disable()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.app_config where key = 'meta_capi_enabled';
  update public.meta_event_outbox
  set status = 'gagal', last_error = 'Integrasi Conversions API dimatikan.'
  where status = 'menunggu';
end;
$$;
revoke all on function public.meta_capi_disable() from public, anon, authenticated;
grant execute on function public.meta_capi_disable() to service_role;
