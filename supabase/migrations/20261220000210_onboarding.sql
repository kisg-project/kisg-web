create table public.hr_checklist_templates (
  id uuid primary key default gen_random_uuid(),
  kind public.hr_checklist_kind not null,
  title text not null check (char_length(title) between 3 and 120),
  description text check (description is null or char_length(description) <= 500),
  party public.hr_checklist_party not null,
  due_days smallint not null default 0 check (due_days between -90 and 90),
  system_key text unique check (system_key in ('aset_kembali', 'exit_interview')),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint hr_checklist_templates_system check (system_key is null or kind = 'offboarding')
);

create table public.hr_checklists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.hr_checklist_kind not null,
  status public.hr_checklist_status not null default 'berjalan',
  last_day date,
  reason public.offboarding_reason,
  note text check (note is null or char_length(note) <= 1000),
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles (id),
  cancel_note text check (cancel_note is null or char_length(cancel_note) <= 500),
  deactivated_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hr_checklists_offboarding check ((kind = 'offboarding') = (last_day is not null and reason is not null)),
  constraint hr_checklists_cancelled check ((status = 'dibatalkan') = (cancelled_at is not null))
);
create unique index hr_checklists_running on public.hr_checklists (user_id, kind) where status = 'berjalan';
create index hr_checklists_status_idx on public.hr_checklists (kind, status);

create table public.hr_checklist_tasks (
  id uuid primary key default gen_random_uuid(),
  checklist_id uuid not null references public.hr_checklists (id) on delete cascade,
  template_id uuid references public.hr_checklist_templates (id) on delete set null,
  title text not null,
  description text,
  party public.hr_checklist_party not null,
  due_days smallint not null,
  system_key text,
  done_at timestamptz,
  done_by uuid references public.profiles (id),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index hr_checklist_tasks_checklist_idx on public.hr_checklist_tasks (checklist_id);

create table public.exit_interviews (
  checklist_id uuid primary key references public.hr_checklists (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reason public.exit_reason not null,
  rating smallint not null check (rating between 1 and 5),
  liked text check (liked is null or char_length(liked) <= 1000),
  improve text check (improve is null or char_length(improve) <= 1000),
  would_return boolean not null,
  notes text check (notes is null or char_length(notes) <= 1000),
  filled_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger set_updated_at before update on public.hr_checklist_templates
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.hr_checklists
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.hr_checklist_tasks
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.exit_interviews
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.hr_checklists
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.hr_checklist_templates
  for each row execute function private.audit_row();

insert into public.hr_checklist_templates (kind, title, party, due_days, system_key) values
  ('onboarding', 'Kontrak kerja ditandatangani', 'hr', 0, null),
  ('onboarding', 'Akun portal, foto profil, dan wajah absensi aktif', 'it', 0, null),
  ('onboarding', 'Jadwal kerja dan lokasi absensi diatur', 'hr', 0, null),
  ('onboarding', 'Serah terima aset kerja', 'it', 1, null),
  ('onboarding', 'Pengenalan tim, tugas, dan tata tertib', 'atasan', 1, null),
  ('onboarding', 'Data pribadi, keluarga, dan rekening diisi', 'karyawan', 7, null),
  ('onboarding', 'Dokumen KTP, KK, dan ijazah diunggah', 'hr', 7, null),
  ('onboarding', 'Rekening gaji dan NPWP diperiksa', 'keuangan', 14, null),
  ('offboarding', 'Surat pengunduran diri atau keputusan diarsipkan', 'hr', -14, null),
  ('offboarding', 'Serah terima pekerjaan dan dokumen', 'atasan', -3, null),
  ('offboarding', 'Semua aset dikembalikan', 'it', 0, 'aset_kembali'),
  ('offboarding', 'Exit interview', 'karyawan', 0, 'exit_interview'),
  ('offboarding', 'Kasbon, reimburse, dan gaji terakhir diselesaikan', 'keuangan', 0, null);

create or replace function private.manages_checklists()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_hr()
$$;

create or replace function private.checklist_party_ok(p_party public.hr_checklist_party, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_hr() or case p_party
    when 'hr' then false
    when 'keuangan' then private.has_role('finance', 'finance_manager')
    when 'it' then private.has_role('ga_staff')
    when 'atasan' then exists (
      select 1 from public.employee_profiles e
      where e.user_id = p_user and e.manager_id = (select auth.uid())
    )
    when 'karyawan' then p_user = (select auth.uid())
  end
$$;

create or replace function private.sees_checklist(p_checklist uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.hr_checklists c
    where c.id = p_checklist and (
      private.is_hr()
      or c.user_id = (select auth.uid())
      or exists (
        select 1 from public.hr_checklist_tasks t
        where t.checklist_id = c.id and t.party <> 'hr' and private.checklist_party_ok(t.party, c.user_id)
      )
    )
  )
$$;

create or replace function private.checklist_base_date(p_checklist uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select case c.kind when 'onboarding' then e.joined_on else c.last_day end
  from public.hr_checklists c
  left join public.employee_profiles e on e.user_id = c.user_id
  where c.id = p_checklist
$$;

alter table public.hr_checklist_templates enable row level security;
alter table public.hr_checklists enable row level security;
alter table public.hr_checklist_tasks enable row level security;
alter table public.exit_interviews enable row level security;
revoke all on public.hr_checklist_templates, public.hr_checklists, public.hr_checklist_tasks, public.exit_interviews
  from anon, authenticated;
grant select on public.hr_checklist_templates, public.hr_checklists, public.hr_checklist_tasks, public.exit_interviews
  to authenticated;
grant all on public.hr_checklist_templates, public.hr_checklists, public.hr_checklist_tasks, public.exit_interviews
  to service_role;

create policy "template checklist: HR" on public.hr_checklist_templates
  for select to authenticated
  using (deleted_at is null and private.manages_checklists());
create policy "checklist: HR, karyawan, dan pihak bertugas" on public.hr_checklists
  for select to authenticated
  using (private.sees_checklist(id));
create policy "tugas checklist: mengikuti checklist" on public.hr_checklist_tasks
  for select to authenticated
  using (private.sees_checklist(checklist_id));
create policy "exit interview: HR dan karyawan" on public.exit_interviews
  for select to authenticated
  using (private.manages_checklists() or user_id = (select auth.uid()));

create or replace view public.hr_checklist_task_list
with (security_invoker = true) as
select t.id, t.checklist_id, t.title, t.description, t.party, t.due_days, t.system_key,
  t.done_at, t.done_by, t.note,
  private.checklist_base_date(t.checklist_id) + t.due_days as due_on
from public.hr_checklist_tasks t;
create or replace function private.checklist_manager(p_user uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select e.manager_id from public.employee_profiles e where e.user_id = p_user
$$;

create or replace view public.hr_checklist_overview
with (security_invoker = true) as
select c.id, c.user_id, c.kind, c.status, c.last_day, c.reason, c.note, c.created_at, c.completed_at,
  c.deactivated_at, c.cancel_note,
  private.checklist_base_date(c.id) as base_date,
  private.checklist_manager(c.user_id) as manager_id
from public.hr_checklists c;
revoke all on public.hr_checklist_overview from anon, authenticated;
grant select on public.hr_checklist_overview to authenticated, service_role;
revoke all on public.hr_checklist_task_list from anon, authenticated;
grant select on public.hr_checklist_task_list to authenticated, service_role;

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
      join public.profiles p on p.id = e.manager_id and p.is_active and p.deleted_at is null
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
    join public.profiles p on p.id = ur.user_id and p.is_active and p.deleted_at is null
    where ur.role = any (v_roles) and ur.user_id <> p_user and ur.user_id is distinct from auth.uid();
end;
$$;

create or replace function public.checklist_recipients(p_checklist uuid)
returns table (user_id uuid, tasks integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.user_id, count(*)::integer
  from public.hr_checklists c
  join public.hr_checklist_tasks t on t.checklist_id = c.id and t.done_at is null
  cross join lateral private.party_recipients(t.party, c.user_id) r
  where c.id = p_checklist and (private.is_hr() or auth.uid() is null)
  group by r.user_id
$$;

create or replace function private.notify_checklist(p_checklist uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind public.hr_checklist_kind;
  v_name text;
begin
  select c.kind, coalesce(nullif(p.full_name, ''), p.email) into v_kind, v_name
  from public.hr_checklists c join public.profiles p on p.id = c.user_id
  where c.id = p_checklist;
  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  select r.user_id, 'checklist_tugas',
    initcap(v_kind::text) || ' ' || v_name,
    r.tasks || ' tugas menunggu Anda.',
    case when r.user_id = c.user_id then '/portal/akun#checklist' else '/portal/onboarding?checklist=' || c.id end,
    'checklist:' || c.id
  from public.hr_checklists c
  cross join lateral public.checklist_recipients(c.id) r
  where c.id = p_checklist
  on conflict (user_id, dedupe_key) do nothing;
end;
$$;

create or replace function private.create_checklist(
  p_user uuid,
  p_kind public.hr_checklist_kind,
  p_last_day date,
  p_reason public.offboarding_reason,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.hr_checklists (user_id, kind, last_day, reason, note, created_by)
  values (p_user, p_kind, p_last_day, p_reason, nullif(btrim(p_note), ''), auth.uid())
  returning id into v_id;
  insert into public.hr_checklist_tasks (checklist_id, template_id, title, description, party, due_days, system_key)
  select v_id, t.id, t.title, t.description, t.party, t.due_days, t.system_key
  from public.hr_checklist_templates t
  where t.kind = p_kind and t.deleted_at is null;
  return v_id;
end;
$$;

create or replace function private.settle_checklist(p_checklist uuid)
returns public.hr_checklist_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.hr_checklists;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  select * into v_row from public.hr_checklists where id = p_checklist for update;
  if v_row.id is null or v_row.status <> 'berjalan' then
    return v_row.status;
  end if;
  update public.hr_checklist_tasks t
  set done_at = case when held.any_held then null else coalesce(t.done_at, now()) end,
    done_by = case when held.any_held then null else t.done_by end
  from (
    select exists (
      select 1 from public.asset_assignments a where a.user_id = v_row.user_id and a.returned_at is null
    ) as any_held
  ) held
  where t.checklist_id = p_checklist and t.system_key = 'aset_kembali'
    and ((held.any_held and t.done_at is not null) or (not held.any_held and t.done_at is null));
  update public.hr_checklist_tasks t
  set done_at = now(), done_by = x.filled_by
  from public.exit_interviews x
  where t.checklist_id = p_checklist and t.system_key = 'exit_interview' and t.done_at is null
    and x.checklist_id = p_checklist;
  if exists (select 1 from public.hr_checklist_tasks where checklist_id = p_checklist and done_at is null) then
    return 'berjalan'::public.hr_checklist_status;
  end if;
  if v_row.kind = 'onboarding' then
    update public.hr_checklists set status = 'selesai', completed_at = now() where id = p_checklist;
    return 'selesai'::public.hr_checklist_status;
  end if;
  if v_row.last_day >= v_today then
    return 'berjalan'::public.hr_checklist_status;
  end if;
  update public.profiles set is_active = false where id = v_row.user_id and is_active;
  update public.hr_checklists set status = 'selesai', completed_at = now(), deactivated_at = now()
  where id = p_checklist;
  return 'selesai'::public.hr_checklist_status;
end;
$$;

create or replace function private.start_onboarding()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if exists (select 1 from public.user_roles where user_id = new.user_id and role = 'owner') then
    return null;
  end if;
  if exists (select 1 from public.hr_checklists where user_id = new.user_id and kind = 'onboarding') then
    return null;
  end if;
  v_id := private.create_checklist(new.user_id, 'onboarding', null, null, null);
  perform private.notify_checklist(v_id);
  return null;
end;
$$;
create trigger start_onboarding after insert on public.employee_profiles
  for each row execute function private.start_onboarding();

create or replace function private.settle_on_asset()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.hr_checklists
  where user_id = new.user_id and kind = 'offboarding' and status = 'berjalan';
  if v_id is not null then
    perform private.settle_checklist(v_id);
  end if;
  return null;
end;
$$;
create trigger settle_offboarding after insert or update of returned_at on public.asset_assignments
  for each row execute function private.settle_on_asset();

create or replace function private.require_checklist_manager()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.manages_checklists() then
    raise exception 'Hanya owner dan HR yang bisa mengatur onboarding dan offboarding.' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.save_checklist_template(
  p_kind public.hr_checklist_kind,
  p_title text,
  p_party public.hr_checklist_party,
  p_due_days integer,
  p_id uuid default null,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.hr_checklist_templates;
  v_id uuid;
begin
  perform private.require_checklist_manager();
  if char_length(btrim(coalesce(p_title, ''))) < 3 then
    raise exception 'Isi nama tugas minimal 3 karakter.' using errcode = '22023';
  end if;
  if p_due_days is null or p_due_days not between -90 and 90 then
    raise exception 'Tenggat antara -90 dan 90 hari.' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.hr_checklist_templates (kind, title, description, party, due_days, created_by)
    values (p_kind, btrim(p_title), nullif(btrim(p_description), ''), p_party, p_due_days, auth.uid())
    returning id into v_id;
    return v_id;
  end if;
  select * into v_row from public.hr_checklist_templates where id = p_id and deleted_at is null for update;
  if v_row.id is null then
    raise exception 'Tugas template tidak ditemukan.' using errcode = 'P0002';
  end if;
  if v_row.kind <> p_kind then
    raise exception 'Jenis checklist tugas ini tidak bisa diubah.' using errcode = '22023';
  end if;
  if v_row.system_key = 'exit_interview' and p_party <> 'karyawan' then
    raise exception 'Exit interview selalu diisi karyawan.' using errcode = '22023';
  end if;
  update public.hr_checklist_templates
  set title = btrim(p_title), description = nullif(btrim(p_description), ''), party = p_party, due_days = p_due_days
  where id = p_id;
  return p_id;
end;
$$;

create or replace function public.delete_checklist_template(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_checklist_manager();
  if exists (select 1 from public.hr_checklist_templates where id = p_id and system_key is not null) then
    raise exception 'Tugas ini wajib dan selesai otomatis, jadi tidak bisa dihapus.' using errcode = '22023';
  end if;
  update public.hr_checklist_templates set deleted_at = now() where id = p_id and deleted_at is null;
  if not found then
    raise exception 'Tugas template tidak ditemukan.' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.start_offboarding(
  p_user uuid,
  p_reason public.offboarding_reason,
  p_last_day date,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform private.require_checklist_manager();
  if p_user = auth.uid() then
    raise exception 'Offboarding akun sendiri tidak bisa dimulai.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles p
    join public.employee_profiles e on e.user_id = p.id
    where p.id = p_user and p.is_active and p.deleted_at is null
  ) then
    raise exception 'Karyawan tidak ditemukan atau sudah nonaktif.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.user_roles where user_id = p_user and role = 'owner') then
    raise exception 'Akun Direktur Utama tidak bisa di-offboarding.' using errcode = '42501';
  end if;
  if p_last_day is null or p_last_day < (now() at time zone 'Asia/Jakarta')::date then
    raise exception 'Hari kerja terakhir paling cepat hari ini.' using errcode = '22023';
  end if;
  if exists (select 1 from public.hr_checklists where user_id = p_user and kind = 'offboarding' and status = 'berjalan') then
    raise exception 'Offboarding karyawan ini sudah berjalan.' using errcode = '23505';
  end if;
  update public.hr_checklists
  set status = 'dibatalkan', cancelled_at = now(), cancelled_by = auth.uid(), cancel_note = 'Karyawan mulai offboarding.'
  where user_id = p_user and kind = 'onboarding' and status = 'berjalan';
  v_id := private.create_checklist(p_user, 'offboarding', p_last_day, p_reason, p_note);
  perform private.settle_checklist(v_id);
  return v_id;
end;
$$;

create or replace function public.set_checklist_task(p_task uuid, p_done boolean, p_note text default null)
returns public.hr_checklist_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.hr_checklist_tasks;
  v_list public.hr_checklists;
begin
  select * into v_task from public.hr_checklist_tasks where id = p_task;
  select * into v_list from public.hr_checklists where id = v_task.checklist_id for update;
  if v_task.id is null or auth.uid() is null or not private.sees_checklist(v_list.id) then
    raise exception 'Tugas tidak ditemukan.' using errcode = 'P0002';
  end if;
  if not private.checklist_party_ok(v_task.party, v_list.user_id) then
    raise exception 'Tugas ini dikerjakan pihak lain.' using errcode = '42501';
  end if;
  if v_list.status <> 'berjalan' then
    raise exception 'Checklist ini sudah ditutup.' using errcode = '22023';
  end if;
  if v_task.system_key = 'aset_kembali' then
    raise exception 'Tugas ini selesai otomatis setelah semua aset diterima kembali.' using errcode = '22023';
  end if;
  if v_task.system_key = 'exit_interview' then
    raise exception 'Tugas ini selesai otomatis setelah exit interview diisi.' using errcode = '22023';
  end if;
  update public.hr_checklist_tasks
  set done_at = case when p_done then now() end,
    done_by = case when p_done then auth.uid() end,
    note = case when p_done then nullif(btrim(p_note), '') end
  where id = p_task;
  return private.settle_checklist(v_list.id);
end;
$$;

create or replace function public.save_exit_interview(
  p_checklist uuid,
  p_reason public.exit_reason,
  p_rating integer,
  p_would_return boolean,
  p_liked text default null,
  p_improve text default null,
  p_notes text default null
)
returns public.hr_checklist_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_list public.hr_checklists;
begin
  select * into v_list from public.hr_checklists where id = p_checklist for update;
  if v_list.id is null or v_list.kind <> 'offboarding' or auth.uid() is null
    or not (v_list.user_id = auth.uid() or private.manages_checklists()) then
    raise exception 'Offboarding tidak ditemukan.' using errcode = 'P0002';
  end if;
  if v_list.status <> 'berjalan' then
    raise exception 'Offboarding ini sudah ditutup.' using errcode = '22023';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'Pilih nilai 1 sampai 5.' using errcode = '22023';
  end if;
  insert into public.exit_interviews (checklist_id, user_id, reason, rating, liked, improve, would_return, notes, filled_by)
  values (p_checklist, v_list.user_id, p_reason, p_rating, nullif(btrim(p_liked), ''), nullif(btrim(p_improve), ''),
    p_would_return, nullif(btrim(p_notes), ''), auth.uid())
  on conflict (checklist_id) do update
  set reason = excluded.reason, rating = excluded.rating, liked = excluded.liked, improve = excluded.improve,
    would_return = excluded.would_return, notes = excluded.notes, filled_by = excluded.filled_by;
  return private.settle_checklist(p_checklist);
end;
$$;

create or replace function public.cancel_checklist(p_checklist uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_checklist_manager();
  if char_length(btrim(coalesce(p_note, ''))) < 3 then
    raise exception 'Tulis alasan pembatalan.' using errcode = '22023';
  end if;
  update public.hr_checklists
  set status = 'dibatalkan', cancelled_at = now(), cancelled_by = auth.uid(), cancel_note = btrim(p_note)
  where id = p_checklist and status = 'berjalan';
  if not found then
    raise exception 'Checklist tidak ditemukan atau sudah ditutup.' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.offboarding_sweep()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_count integer := 0;
begin
  for v_row in
    select c.id, c.user_id, coalesce(nullif(p.full_name, ''), p.email) as name
    from public.hr_checklists c join public.profiles p on p.id = c.user_id
    where c.kind = 'offboarding' and c.status = 'berjalan' and c.last_day < v_today
  loop
    if private.settle_checklist(v_row.id) = 'selesai' then
      v_count := v_count + 1;
    else
      insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
      select r.user_id, 'offboarding_tertunda', 'Offboarding ' || v_row.name || ' belum selesai',
        'Hari kerja terakhir sudah lewat. Akun tetap aktif sampai semua tugas selesai.',
        '/portal/onboarding?checklist=' || v_row.id,
        'offboarding:' || v_row.id || ':' || to_char(v_today, 'YYYY-MM-DD')
      from (
        select distinct ur.user_id from public.user_roles ur
        join public.profiles rp on rp.id = ur.user_id and rp.is_active and rp.deleted_at is null
        where ur.role in ('owner', 'hr_manager', 'hr_staff') and ur.user_id <> v_row.user_id
      ) r
      on conflict (user_id, dedupe_key) do nothing;
    end if;
  end loop;
  return v_count;
end;
$$;

revoke all on function private.manages_checklists() from public, anon;
grant execute on function private.manages_checklists() to authenticated;
revoke all on function private.checklist_party_ok(public.hr_checklist_party, uuid) from public, anon;
grant execute on function private.checklist_party_ok(public.hr_checklist_party, uuid) to authenticated;
revoke all on function private.sees_checklist(uuid) from public, anon;
grant execute on function private.sees_checklist(uuid) to authenticated;
revoke all on function private.checklist_base_date(uuid) from public, anon;
grant execute on function private.checklist_base_date(uuid) to authenticated, service_role;
revoke all on function private.checklist_manager(uuid) from public, anon;
grant execute on function private.checklist_manager(uuid) to authenticated, service_role;
revoke all on function private.party_recipients(public.hr_checklist_party, uuid) from public, anon, authenticated;
revoke all on function private.notify_checklist(uuid) from public, anon, authenticated;
revoke all on function private.create_checklist(uuid, public.hr_checklist_kind, date, public.offboarding_reason, text)
  from public, anon, authenticated;
revoke all on function private.settle_checklist(uuid) from public, anon, authenticated;
revoke all on function private.start_onboarding() from public, anon, authenticated;
revoke all on function private.settle_on_asset() from public, anon, authenticated;
revoke all on function private.require_checklist_manager() from public, anon, authenticated;
revoke all on function public.checklist_recipients(uuid) from public, anon;
grant execute on function public.checklist_recipients(uuid) to authenticated, service_role;
revoke all on function public.save_checklist_template(public.hr_checklist_kind, text, public.hr_checklist_party, integer, uuid, text)
  from public, anon;
grant execute on function public.save_checklist_template(public.hr_checklist_kind, text, public.hr_checklist_party, integer, uuid, text)
  to authenticated;
revoke all on function public.delete_checklist_template(uuid) from public, anon;
grant execute on function public.delete_checklist_template(uuid) to authenticated;
revoke all on function public.start_offboarding(uuid, public.offboarding_reason, date, text) from public, anon;
grant execute on function public.start_offboarding(uuid, public.offboarding_reason, date, text) to authenticated;
revoke all on function public.set_checklist_task(uuid, boolean, text) from public, anon;
grant execute on function public.set_checklist_task(uuid, boolean, text) to authenticated;
revoke all on function public.save_exit_interview(uuid, public.exit_reason, integer, boolean, text, text, text) from public, anon;
grant execute on function public.save_exit_interview(uuid, public.exit_reason, integer, boolean, text, text, text) to authenticated;
revoke all on function public.cancel_checklist(uuid, text) from public, anon;
grant execute on function public.cancel_checklist(uuid, text) to authenticated;
revoke all on function public.offboarding_sweep() from public, anon, authenticated;
grant execute on function public.offboarding_sweep() to service_role;

select cron.schedule('offboarding-sweep', '5 17 * * *', $$select public.offboarding_sweep()$$);

alter publication supabase_realtime add table public.hr_checklists;
alter publication supabase_realtime add table public.hr_checklist_tasks;
alter publication supabase_realtime add table public.exit_interviews;
alter publication supabase_realtime add table public.hr_checklist_templates;
