create or replace function private.party_recipients(p_party public.hr_checklist_party, p_user uuid)
returns table (user_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_roles public.app_role[];
begin
  if p_party = 'karyawan' then
    return query select p.id from public.profiles p where p.id = p_user and p.is_active and p.deleted_at is null;
    return;
  end if;
  if p_party = 'atasan' then
    return query
      select e.manager_id from public.employee_profiles e
      join public.profiles p on p.id = e.manager_id
        and p.is_active and p.deleted_at is null and p.activated_at is not null
      where e.user_id = p_user and e.manager_id is not null;
    if found then
      return;
    end if;
    p_party := 'hr';
  end if;
  v_roles := case p_party
    when 'hr' then array['hr_manager', 'hr_staff']::public.app_role[]
    when 'keuangan' then array['finance', 'finance_manager']::public.app_role[]
    else array['ga_staff']::public.app_role[]
  end;
  return query
    select distinct ur.user_id from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
      and p.is_active and p.deleted_at is null and p.activated_at is not null
    where ur.role = any (v_roles) and ur.user_id <> p_user and ur.user_id is distinct from auth.uid();
end;
$$;
