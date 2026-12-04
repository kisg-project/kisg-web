create or replace function private.refresh_role_inheritance()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('private.refresh_role_inheritance'));
  delete from private.role_inheritance where true;
  insert into private.role_inheritance (user_id, role, position_id)
  select distinct r.user_id, pos.default_role, pos.id
  from public.positions pos
  cross join lateral private.resolve_position(coalesce(pos.delegate_to_id, pos.parent_id)) as r(user_id)
  where pos.deleted_at is null
    and pos.is_active
    and pos.parent_id is not null
    and private.position_vacant(pos.id)
  on conflict do nothing;
end;
$$;
