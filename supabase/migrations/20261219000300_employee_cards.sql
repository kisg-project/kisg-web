alter table public.employee_profiles
  add column card_token uuid not null default gen_random_uuid(),
  add column card_issued_at timestamptz not null default now(),
  add column rfid_uid text;
alter table public.employee_profiles
  add constraint employee_profiles_card_token_key unique (card_token),
  add constraint employee_profiles_rfid_format check (rfid_uid is null or rfid_uid ~ '^[0-9A-F]{8,20}$');
create unique index employee_profiles_rfid_uid_key on public.employee_profiles (rfid_uid)
  where rfid_uid is not null;

create or replace function private.keep_card_token()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('kis.card_reissue', true), '') <> 'on' then
    new.card_token := old.card_token;
    new.card_issued_at := old.card_issued_at;
  end if;
  return new;
end;
$$;
create trigger keep_card_token before update on public.employee_profiles
  for each row execute function private.keep_card_token();

create or replace function public.reissue_employee_card(p_user uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token uuid;
begin
  if auth.uid() is null or not private.is_hr() then
    raise exception 'Hanya HR yang bisa menerbitkan ulang kartu pegawai.' using errcode = '42501';
  end if;
  perform set_config('kis.card_reissue', 'on', true);
  update public.employee_profiles
  set card_token = gen_random_uuid(), card_issued_at = now()
  where user_id = p_user
  returning card_token into v_token;
  perform set_config('kis.card_reissue', '', true);
  if v_token is null then
    raise exception 'Karyawan tidak ditemukan.' using errcode = '22023';
  end if;
  return v_token;
end;
$$;

create or replace function private.primary_position(p_user uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select h.position_id
  from public.position_holders h
  join public.positions pos on pos.id = h.position_id
  left join public.user_roles ur on ur.user_id = h.user_id and ur.is_primary
  where h.user_id = p_user
    and (h.ended_at is null or h.ended_at >= (now() at time zone 'Asia/Jakarta')::date)
  order by (pos.default_role is not distinct from ur.role) desc, pos.level, h.started_at, pos.sort_order, pos.title
  limit 1
$$;

create or replace function public.verify_employee_card(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'full_name', p.full_name,
    'nip', e.nip,
    'active', p.is_active and p.deleted_at is null,
    'issued_at', e.card_issued_at,
    'position', (
      select jsonb_build_object('title', pos.title, 'department', d.name)
      from public.positions pos
      left join public.departments d on d.id = pos.department_id
      where pos.id = private.primary_position(e.user_id)
    )
  )
  from public.employee_profiles e
  join public.profiles p on p.id = e.user_id
  where e.card_token = p_token
$$;

create or replace function public.employee_card_avatar(p_token uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.avatar_path
  from public.employee_profiles e
  join public.profiles p on p.id = e.user_id
  where e.card_token = p_token and p.is_active and p.deleted_at is null
$$;

revoke all on function private.keep_card_token() from public, anon, authenticated;
revoke all on function private.primary_position(uuid) from public, anon, authenticated;
revoke all on function public.reissue_employee_card(uuid) from public, anon;
grant execute on function public.reissue_employee_card(uuid) to authenticated;
revoke all on function public.verify_employee_card(uuid) from public;
grant execute on function public.verify_employee_card(uuid) to anon, authenticated;
revoke all on function public.employee_card_avatar(uuid) from public, anon, authenticated;
grant execute on function public.employee_card_avatar(uuid) to service_role;
