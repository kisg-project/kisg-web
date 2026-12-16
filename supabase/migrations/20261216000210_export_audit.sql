create or replace function public.log_export(p_report text, p_detail jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sesi berakhir. Silakan masuk lagi.' using errcode = '42501';
  end if;
  if length(coalesce(p_report, '')) not between 1 and 80 then
    raise exception 'Nama laporan tidak valid.' using errcode = '22023';
  end if;
  insert into public.audit_log (table_name, row_id, action, actor_id, new_data)
  values ('ekspor', p_report, 'ekspor', auth.uid(), coalesce(p_detail, '{}'::jsonb));
end;
$$;

revoke execute on function public.log_export(text, jsonb) from public, anon;
grant execute on function public.log_export(text, jsonb) to authenticated;