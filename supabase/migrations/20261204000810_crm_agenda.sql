
create table public.lead_appointments (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  kind public.lead_appointment_kind not null default 'survei',
  starts_at timestamptz not null,
  location text,
  note text,
  status public.lead_appointment_status not null default 'terjadwal',
  outcome text,
  assigned_to uuid references public.profiles (id),
  client_id uuid unique,
  completed_at timestamptz,
  reminded_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint lead_appointments_location_length check (location is null or char_length(location) <= 200),
  constraint lead_appointments_note_length check (note is null or char_length(note) <= 500),
  constraint lead_appointments_outcome_length check (outcome is null or char_length(outcome) <= 1000),
  constraint lead_appointments_outcome_done check (status = 'terjadwal' or completed_at is not null)
);
create index lead_appointments_lead_idx on public.lead_appointments (lead_id, starts_at desc)
  where deleted_at is null;
create index lead_appointments_upcoming_idx on public.lead_appointments (assigned_to, starts_at)
  where deleted_at is null and status = 'terjadwal';

create table public.lead_tasks (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  title text not null,
  due_at timestamptz not null,
  done_at timestamptz,
  reminded_at timestamptz,
  assigned_to uuid references public.profiles (id),
  client_id uuid unique,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint lead_tasks_title_length check (char_length(title) between 3 and 160)
);
create index lead_tasks_lead_idx on public.lead_tasks (lead_id, due_at) where deleted_at is null;
create index lead_tasks_open_idx on public.lead_tasks (assigned_to, due_at)
  where deleted_at is null and done_at is null;

alter table public.lead_appointments enable row level security;
alter table public.lead_tasks enable row level security;
create policy "janji temu: mengikuti akses lead" on public.lead_appointments
  for select to authenticated
  using (deleted_at is null and exists (select 1 from public.leads l where l.id = lead_appointments.lead_id));
create policy "tugas lead: mengikuti akses lead" on public.lead_tasks
  for select to authenticated
  using (deleted_at is null and exists (select 1 from public.leads l where l.id = lead_tasks.lead_id));
revoke insert, update, delete on public.lead_appointments, public.lead_tasks from anon, authenticated;

create trigger set_updated_at before update on public.lead_appointments
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.lead_tasks
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.lead_appointments
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.lead_tasks
  for each row execute function private.audit_row();

create or replace function public.crm_agenda_sweep()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_rows integer;
begin
  with due as (
    update public.lead_appointments a
    set reminded_at = now()
    from public.leads l
    where l.id = a.lead_id and a.deleted_at is null and a.status = 'terjadwal'
      and a.reminded_at is null and a.starts_at <= now() + interval '60 minutes'
      and a.starts_at > now() - interval '30 minutes'
      and coalesce(a.assigned_to, l.owner_id) is not null
    returning a.id, coalesce(a.assigned_to, l.owner_id) as user_id, a.kind, a.starts_at, l.full_name, l.id as lead_id
  )
  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  select user_id, 'janji_temu_pengingat',
    case when kind = 'survei' then 'Survei ' else 'Janji temu ' end || full_name,
    'Pukul ' || to_char(starts_at at time zone 'Asia/Jakarta', 'HH24.MI') || ' WIB.',
    '/portal/crm/' || lead_id, 'janji-temu:' || id
  from due
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_rows = row_count;
  v_count := v_count + v_rows;

  with due as (
    update public.lead_tasks t
    set reminded_at = now()
    from public.leads l
    where l.id = t.lead_id and t.deleted_at is null and t.done_at is null
      and t.reminded_at is null and t.due_at <= now()
      and coalesce(t.assigned_to, l.owner_id) is not null
    returning t.id, coalesce(t.assigned_to, l.owner_id) as user_id, t.title, l.full_name, l.id as lead_id
  )
  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  select user_id, 'tugas_jatuh_tempo', 'Tugas jatuh tempo: ' || title, full_name,
    '/portal/crm/' || lead_id, 'tugas-lead:' || id
  from due
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics v_rows = row_count;
  return v_count + v_rows;
end;
$$;
revoke all on function public.crm_agenda_sweep() from public, anon, authenticated;

select cron.schedule('crm-agenda-sweep', '*/5 * * * *', $$select public.crm_agenda_sweep()$$);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'lead_appointments'
  ) then
    alter publication supabase_realtime add table public.lead_appointments;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'lead_tasks'
  ) then
    alter publication supabase_realtime add table public.lead_tasks;
  end if;
end;
$$;