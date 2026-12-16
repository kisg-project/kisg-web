alter table public.chat_sessions
  add column agent_id uuid references public.profiles (id) on delete set null,
  add column taken_at timestamptz,
  add column handoff_summary text check (char_length(handoff_summary) <= 300),
  drop constraint chat_sessions_status_check,
  add constraint chat_sessions_status_check
    check (status in ('aktif', 'diserahkan', 'dipegang', 'selesai')),
  add constraint chat_sessions_agent check ((status = 'dipegang') = (agent_id is not null));
create index chat_sessions_agent on public.chat_sessions (agent_id, last_message_at desc)
  where agent_id is not null;

alter table public.chat_messages
  add column sender_id uuid references public.profiles (id) on delete set null,
  add column client_id uuid,
  drop constraint chat_messages_role_check,
  add constraint chat_messages_role_check check (role in ('user', 'assistant', 'agent'));
create unique index chat_messages_client on public.chat_messages (client_id) where client_id is not null;

create or replace function private.marketing_on_duty(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.attendance_records a
    cross join lateral private.effective_schedule(a.user_id, a.clock_in_location_id) s
    where a.user_id = p_user
      and a.work_date = private.today_wib()
      and a.clock_out_at is null
      and extract(isodow from now() at time zone 'Asia/Jakarta')::integer = any (s.workdays)
      and (now() at time zone 'Asia/Jakarta')::time between s.start_time and s.end_time
  );
$$;

create or replace function private.chat_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role('owner', 'admin', 'marketing_manager');
$$;

create or replace function public.chat_on_duty_marketing()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct r.user_id
  from public.user_roles r
  join public.profiles p on p.id = r.user_id and p.is_active and p.deleted_at is null
  where r.role = 'marketing' and private.marketing_on_duty(r.user_id);
$$;

create or replace function public.chat_can_take()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.chat_manager()
    or (private.has_role('marketing') and private.marketing_on_duty(auth.uid()));
$$;

create or replace function public.take_chat(p_session uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_session public.chat_sessions%rowtype;
  v_owner uuid;
begin
  if not public.chat_can_take() then
    raise exception 'Clock in dulu untuk mengambil alih chat.' using errcode = '42501';
  end if;
  select * into v_session from public.chat_sessions where id = p_session for update;
  if not found then
    raise exception 'Percakapan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_session.status = 'dipegang' and v_session.agent_id = v_uid then
    return;
  end if;
  if v_session.status = 'dipegang' and not private.chat_manager() then
    raise exception 'Percakapan ini sudah dipegang marketing lain.' using errcode = '22023';
  end if;
  if not private.chat_manager() and v_session.lead_id is not null then
    select owner_id into v_owner from public.leads where id = v_session.lead_id;
    if v_owner is not null and v_owner <> v_uid and private.marketing_on_duty(v_owner) then
      raise exception 'Percakapan ini untuk marketing pemilik lead.' using errcode = '22023';
    end if;
  end if;
  update public.chat_sessions
  set status = 'dipegang', agent_id = v_uid, taken_at = now()
  where id = p_session;
end;
$$;

create or replace function public.send_chat_reply(p_session uuid, p_content text, p_client_id uuid)
returns table (message_id uuid, sent_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_text text := btrim(coalesce(p_content, ''));
begin
  if exists (
    select 1 from public.chat_messages m
    where m.client_id = p_client_id and m.session_id = p_session and m.sender_id = v_uid
  ) then
    return query
    select m.id, m.created_at from public.chat_messages m where m.client_id = p_client_id;
    return;
  end if;
  if length(v_text) < 1 or length(v_text) > 2000 then
    raise exception 'Tulis balasan 1 sampai 2000 karakter.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.chat_sessions s
    where s.id = p_session and s.status = 'dipegang' and s.agent_id = v_uid
  ) then
    raise exception 'Ambil alih percakapan dulu sebelum membalas.' using errcode = '22023';
  end if;
  return query
  with inserted as (
    insert into public.chat_messages (session_id, role, content, sender_id, client_id)
    values (p_session, 'agent', v_text, v_uid, p_client_id)
    returning chat_messages.id, chat_messages.created_at
  )
  select inserted.id, inserted.created_at from inserted;
  update public.chat_sessions set last_message_at = now() where id = p_session;
end;
$$;

create or replace function public.release_chat(p_session uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.chat_sessions
  set status = 'aktif', agent_id = null, taken_at = null
  where id = p_session
    and status = 'dipegang'
    and (agent_id = auth.uid() or private.chat_manager());
  if not found then
    raise exception 'Percakapan ini tidak sedang Anda pegang.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.transfer_chat(p_session uuid, p_agent uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.chat_manager() then
    raise exception 'Hanya manajer marketing yang bisa memindahkan chat.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.user_roles r
    join public.profiles p on p.id = r.user_id and p.is_active and p.deleted_at is null
    where r.user_id = p_agent and r.role in ('marketing', 'marketing_manager')
  ) then
    raise exception 'Pilih marketing yang aktif.' using errcode = '22023';
  end if;
  update public.chat_sessions
  set status = 'dipegang', agent_id = p_agent, taken_at = now()
  where id = p_session;
  if not found then
    raise exception 'Percakapan tidak ditemukan.' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.chat_on_duty_marketing() from public, anon, authenticated;
grant execute on function public.chat_on_duty_marketing() to service_role;
revoke execute on function public.chat_can_take() from public, anon;
grant execute on function public.chat_can_take() to authenticated;
revoke execute on function public.take_chat(uuid) from public, anon;
grant execute on function public.take_chat(uuid) to authenticated;
revoke execute on function public.send_chat_reply(uuid, text, uuid) from public, anon;
grant execute on function public.send_chat_reply(uuid, text, uuid) to authenticated;
revoke execute on function public.release_chat(uuid) from public, anon;
grant execute on function public.release_chat(uuid) to authenticated;
revoke execute on function public.transfer_chat(uuid, uuid) from public, anon;
grant execute on function public.transfer_chat(uuid, uuid) to authenticated;

alter publication supabase_realtime add table public.chat_sessions, public.chat_messages;
