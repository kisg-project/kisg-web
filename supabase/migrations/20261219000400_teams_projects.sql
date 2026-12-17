create or replace function public.save_team(
  p_name text,
  p_kind public.team_kind,
  p_id uuid default null,
  p_leader uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_name text := btrim(coalesce(p_name, ''));
begin
  if auth.uid() is null or not private.has_role('owner', 'admin') then
    raise exception 'Hanya owner yang bisa mengatur tim.' using errcode = '42501';
  end if;
  if char_length(v_name) not between 2 and 60 then
    raise exception 'Nama tim berisi 2 sampai 60 karakter.' using errcode = '22023';
  end if;
  if p_leader is not null and not exists (
    select 1 from public.profiles p
    where p.id = p_leader and p.is_active and p.deleted_at is null
      and exists (select 1 from public.user_roles ur where ur.user_id = p.id and ur.role not in ('cms', 'agen'))
  ) then
    raise exception 'Ketua tim harus karyawan aktif.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.teams t
    where lower(t.name) = lower(v_name) and t.deleted_at is null and t.id is distinct from p_id
  ) then
    raise exception 'Nama tim sudah dipakai.' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.teams (name, kind, leader_id, created_by)
    values (v_name, p_kind, p_leader, auth.uid())
    returning id into v_id;
  else
    update public.teams
    set name = v_name, kind = p_kind, leader_id = p_leader
    where id = p_id and deleted_at is null
    returning id into v_id;
    if v_id is null then
      raise exception 'Tim tidak ditemukan.' using errcode = '22023';
    end if;
  end if;
  if p_leader is not null then
    delete from public.team_members where user_id = p_leader and team_id <> v_id;
    insert into public.team_members (team_id, user_id, created_by)
    values (v_id, p_leader, auth.uid())
    on conflict (team_id, user_id) do nothing;
  end if;
  return v_id;
end;
$$;

create or replace function public.set_team_member(p_team uuid, p_user uuid, p_receives_leads boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.has_role('owner', 'admin') then
    raise exception 'Hanya owner yang bisa mengatur tim.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.teams where id = p_team and deleted_at is null) then
    raise exception 'Tim tidak ditemukan.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = p_user and p.is_active and p.deleted_at is null
      and exists (select 1 from public.user_roles ur where ur.user_id = p.id and ur.role not in ('cms', 'agen'))
  ) then
    raise exception 'Anggota tim harus karyawan aktif.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.teams t
    where t.leader_id = p_user and t.id <> p_team and t.deleted_at is null
  ) then
    raise exception 'Karyawan ini ketua tim lain. Ganti ketua tim itu dulu.' using errcode = '22023';
  end if;
  delete from public.team_members where user_id = p_user and team_id <> p_team;
  insert into public.team_members (team_id, user_id, receives_leads, created_by)
  values (p_team, p_user, coalesce(p_receives_leads, true), auth.uid())
  on conflict (team_id, user_id) do update set receives_leads = excluded.receives_leads;
end;
$$;

create or replace function public.remove_team_member(p_team uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.has_role('owner', 'admin') then
    raise exception 'Hanya owner yang bisa mengatur tim.' using errcode = '42501';
  end if;
  if exists (select 1 from public.teams where id = p_team and leader_id = p_user) then
    raise exception 'Ketua tim tidak bisa dikeluarkan. Ganti ketua tim dulu.' using errcode = '22023';
  end if;
  delete from public.team_members where team_id = p_team and user_id = p_user;
end;
$$;

create or replace function public.delete_team(p_team uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.has_role('owner', 'admin') then
    raise exception 'Hanya owner yang bisa mengatur tim.' using errcode = '42501';
  end if;
  update public.teams set deleted_at = now(), leader_id = null
  where id = p_team and deleted_at is null;
  if not found then
    raise exception 'Tim tidak ditemukan.' using errcode = '22023';
  end if;
  delete from public.team_members where team_id = p_team;
end;
$$;

create or replace function public.assign_to_project(p_project uuid, p_user uuid, p_role public.project_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.has_role('owner', 'admin') then
    raise exception 'Hanya owner yang bisa mengatur penugasan proyek.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.projects where id = p_project and deleted_at is null) then
    raise exception 'Proyek tidak ditemukan.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = p_user and p.is_active and p.deleted_at is null
      and exists (select 1 from public.user_roles ur where ur.user_id = p.id and ur.role not in ('cms', 'agen'))
  ) then
    raise exception 'Hanya karyawan aktif yang bisa ditugaskan.' using errcode = '22023';
  end if;
  if p_role = 'marketing' and not exists (
    select 1 from public.user_roles ur
    where ur.user_id = p_user and ur.role in ('marketing', 'marketing_supervisor', 'marketing_manager')
  ) then
    raise exception 'Peran marketing hanya untuk akun marketing.' using errcode = '22023';
  end if;
  insert into public.project_assignments (project_id, user_id, role_on_project, created_by)
  values (p_project, p_user, p_role, auth.uid())
  on conflict (project_id, user_id) do update set role_on_project = excluded.role_on_project;
end;
$$;

revoke all on function public.save_team(text, public.team_kind, uuid, uuid) from public, anon;
revoke all on function public.set_team_member(uuid, uuid, boolean) from public, anon;
revoke all on function public.remove_team_member(uuid, uuid) from public, anon;
revoke all on function public.delete_team(uuid) from public, anon;
revoke all on function public.assign_to_project(uuid, uuid, public.project_role) from public, anon;
grant execute on function public.save_team(text, public.team_kind, uuid, uuid) to authenticated;
grant execute on function public.set_team_member(uuid, uuid, boolean) to authenticated;
grant execute on function public.remove_team_member(uuid, uuid) to authenticated;
grant execute on function public.delete_team(uuid) to authenticated;
grant execute on function public.assign_to_project(uuid, uuid, public.project_role) to authenticated;

alter publication supabase_realtime add table public.teams, public.team_members, public.project_assignments;
