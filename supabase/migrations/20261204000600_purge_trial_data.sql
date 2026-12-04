create or replace function private.purge_trial_data(p_cut timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := (p_cut at time zone 'Asia/Jakarta')::date;
  v_counts jsonb := '{}'::jsonb;
  v_rows integer;
  v_tables text[] := array[
    'attendance_records', 'attendance_exceptions', 'attendance_corrections', 'work_reports',
    'approval_tasks', 'approval_stamps', 'notifications', 'leads', 'lead_activities',
    'lead_assignments', 'form_submissions', 'utm_touchpoints', 'chat_sessions', 'chat_messages'
  ];
begin
  delete from public.approval_tasks t
  where (t.doc_type = 'absen_luar_lokasi'
         and t.doc_id in (select id from public.attendance_exceptions where work_date < v_day))
     or (t.doc_type = 'koreksi_absen'
         and t.doc_id in (select id from public.attendance_corrections where work_date < v_day));
  get diagnostics v_rows = row_count;
  v_counts := v_counts || jsonb_build_object('approval_tasks', v_rows);

  alter table public.approval_stamps disable trigger immutable;
  delete from public.approval_stamps s
  where (s.doc_type = 'absen_luar_lokasi'
         and s.doc_id in (select id from public.attendance_exceptions where work_date < v_day))
     or (s.doc_type = 'koreksi_absen'
         and s.doc_id in (select id from public.attendance_corrections where work_date < v_day));
  get diagnostics v_rows = row_count;
  alter table public.approval_stamps enable trigger immutable;
  v_counts := v_counts || jsonb_build_object('approval_stamps', v_rows);

  delete from public.attendance_records where work_date < v_day;
  get diagnostics v_rows = row_count;
  v_counts := v_counts || jsonb_build_object('attendance_records', v_rows);

  delete from public.attendance_corrections where work_date < v_day;
  delete from public.attendance_exceptions where work_date < v_day;
  get diagnostics v_rows = row_count;
  v_counts := v_counts || jsonb_build_object('attendance_exceptions', v_rows);

  delete from public.work_reports where work_date < v_day;
  get diagnostics v_rows = row_count;
  v_counts := v_counts || jsonb_build_object('work_reports', v_rows);

  delete from public.notifications where created_at < p_cut;
  get diagnostics v_rows = row_count;
  v_counts := v_counts || jsonb_build_object('notifications', v_rows);

  update public.leads set merged_into_id = null
  where created_at >= p_cut
    and merged_into_id in (select id from public.leads where created_at < p_cut);
  delete from public.form_submissions where created_at < p_cut;
  delete from public.leads where created_at < p_cut;
  get diagnostics v_rows = row_count;
  v_counts := v_counts || jsonb_build_object('leads', v_rows);

  delete from public.chat_sessions where created_at < p_cut;
  get diagnostics v_rows = row_count;
  v_counts := v_counts || jsonb_build_object('chat_sessions', v_rows);
  delete from public.chat_usage_daily where usage_date < v_day;

  delete from public.audit_log
  where table_name = any (v_tables) and (at < p_cut or at = now());

  return v_counts;
end;
$$;

revoke all on function private.purge_trial_data(timestamptz) from public, anon, authenticated, service_role;

select private.purge_trial_data(timestamptz '2026-12-01 00:00:00+07');
