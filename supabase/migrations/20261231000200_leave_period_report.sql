create or replace function public.leave_period_report(p_from date, p_to date)
returns table (
  id uuid,
  user_id uuid,
  number text,
  type_name text,
  uses_balance boolean,
  paid boolean,
  starts_on date,
  ends_on date,
  half public.leave_half,
  days numeric,
  period_days numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if auth.uid() is null then
    raise exception 'Sesi berakhir. Silakan masuk lagi.' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'Pilih periode paling lama satu tahun.' using errcode = '22023';
  end if;
  return query
  select r.id, r.user_id, r.number, r.type_name, r.uses_balance, r.paid, r.starts_on, r.ends_on, r.half, r.days,
    private.leave_day_count(r.user_id, greatest(r.starts_on, p_from), least(r.ends_on, p_to), t.day_basis, r.half)
  from public.leave_requests r
  join public.leave_types t on t.id = r.type_id
  where r.status = 'disetujui' and r.starts_on <= p_to and r.ends_on >= p_from
    and private.reads_leave_of(r.user_id)
  order by r.starts_on, r.number;
end;
$$;

revoke all on function public.leave_period_report(date, date) from public, anon;
grant execute on function public.leave_period_report(date, date) to authenticated;