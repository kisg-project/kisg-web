grant select on public.face_settings, public.face_checks, public.lead_appointments, public.lead_tasks
  to authenticated;

alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
