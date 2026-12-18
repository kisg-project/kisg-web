create table public.employment_changes (
  id uuid primary key default gen_random_uuid(),
  number text not null unique check (number ~ '^SK-[0-9]{4}-[0-9]{4,}$'),
  user_id uuid not null references public.profiles (id),
  kind public.employment_change_kind not null,
  effective_on date not null,
  reason text not null check (char_length(reason) between 5 and 500),
  note text check (note is null or char_length(note) between 1 and 500),
  change_position boolean not null default false,
  change_location boolean not null default false,
  change_manager boolean not null default false,
  change_salary boolean not null default false,
  from_position_id uuid references public.positions (id),
  to_position_id uuid references public.positions (id),
  from_location_id uuid references public.work_locations (id),
  to_location_id uuid references public.work_locations (id),
  from_manager_id uuid references public.profiles (id),
  to_manager_id uuid references public.profiles (id),
  from_base_salary bigint check (from_base_salary is null or from_base_salary between 0 and 10000000000),
  from_allowance bigint check (from_allowance is null or from_allowance between 0 and 10000000000),
  to_base_salary bigint check (to_base_salary is null or to_base_salary between 0 and 10000000000),
  to_allowance bigint check (to_allowance is null or to_allowance between 0 and 10000000000),
  status public.employment_change_status not null default 'draf',
  submitted_by uuid references public.profiles (id),
  submitted_at timestamptz,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  applied_at timestamptz,
  cancel_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  constraint employment_changes_something check (change_position or change_location or change_manager or change_salary),
  constraint employment_changes_position check (not change_position or to_position_id is not null),
  constraint employment_changes_salary check (
    not change_salary or (to_base_salary is not null and to_allowance is not null)
  ),
  constraint employment_changes_manager_not_self check (to_manager_id is distinct from user_id),
  constraint employment_changes_kind check (
    (kind = 'penyesuaian_gaji' and change_salary and not change_position)
    or (kind in ('promosi', 'demosi') and change_position)
    or (kind = 'mutasi' and (change_position or change_location or change_manager))
  ),
  constraint employment_changes_applied check ((status = 'berlaku') = (applied_at is not null))
);
create index employment_changes_user_idx on public.employment_changes (user_id, effective_on desc);
create unique index employment_changes_one_open on public.employment_changes (user_id)
  where status in ('draf', 'menunggu', 'ditolak', 'terjadwal');
create index employment_changes_due_idx on public.employment_changes (effective_on) where status = 'terjadwal';

create trigger set_updated_at before update on public.employment_changes
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.employment_changes
  for each row execute function private.audit_row();

alter table public.employment_changes enable row level security;
revoke all on public.employment_changes from anon, authenticated;
grant select on public.employment_changes to authenticated;
grant all on public.employment_changes to service_role;

create policy "mutasi karyawan: hr, keuangan, karyawan, dan penyetuju" on public.employment_changes
  for select to authenticated
  using (
    private.reads_contracts()
    or (user_id = (select auth.uid()) and status in ('terjadwal', 'berlaku'))
    or exists (
      select 1 from public.approval_tasks t
      where t.doc_type = 'mutasi_karyawan' and t.doc_id = employment_changes.id
        and (select auth.uid()) = any (t.assignee_ids)
    )
  );

insert into public.approval_settings (doc_type) values ('mutasi_karyawan') on conflict do nothing;

create view public.employee_compensation with (security_invoker = true) as
select distinct on (x.user_id) x.user_id, x.base_salary, x.fixed_allowance, x.source, x.source_id, x.since
from (
  select c.user_id, c.base_salary, c.fixed_allowance, 'kontrak'::text as source, c.id as source_id,
    c.starts_on as since, c.started_at as applied_at
  from public.employment_contracts c
  where c.status in ('berlaku', 'diganti')
  union all
  select m.user_id, m.to_base_salary, m.to_allowance, 'mutasi'::text, m.id, m.effective_on, m.applied_at
  from public.employment_changes m
  where m.status = 'berlaku' and m.change_salary
) x
order by x.user_id, x.since desc, x.applied_at desc nulls last;
revoke all on public.employee_compensation from anon, authenticated;
grant select on public.employee_compensation to authenticated, service_role;

create or replace function private.change_number()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year text := to_char(now() at time zone 'Asia/Jakarta', 'YYYY');
  v_next integer;
begin
  perform pg_advisory_xact_lock(hashtext('SK:' || v_year));
  select coalesce(max(split_part(number, '-', 3)::integer), 0) + 1 into v_next
  from public.employment_changes where number like 'SK-' || v_year || '-%';
  return 'SK-' || v_year || '-' || lpad(v_next::text, 4, '0');
end;
$$;

create or replace function private.employment_change_content(p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', m.id, 'number', m.number, 'user_id', m.user_id, 'kind', m.kind, 'effective_on', m.effective_on,
    'reason', m.reason, 'change_position', m.change_position, 'change_location', m.change_location,
    'change_manager', m.change_manager, 'change_salary', m.change_salary,
    'from_position_id', m.from_position_id, 'to_position_id', m.to_position_id,
    'from_location_id', m.from_location_id, 'to_location_id', m.to_location_id,
    'from_manager_id', m.from_manager_id, 'to_manager_id', m.to_manager_id,
    'from_base_salary', m.from_base_salary, 'from_allowance', m.from_allowance,
    'to_base_salary', m.to_base_salary, 'to_allowance', m.to_allowance
  )::text
  from public.employment_changes m
  where m.id = p_id
$$;

create or replace function public.save_employment_change(
  p_user uuid,
  p_kind public.employment_change_kind,
  p_effective_on date,
  p_reason text,
  p_id uuid default null,
  p_change_position boolean default false,
  p_to_position uuid default null,
  p_change_location boolean default false,
  p_to_location uuid default null,
  p_change_manager boolean default false,
  p_to_manager uuid default null,
  p_change_salary boolean default false,
  p_to_base_salary bigint default null,
  p_to_allowance bigint default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid := p_id;
  v_row public.employment_changes;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_profile public.employee_profiles;
  v_from_position uuid;
  v_from_level smallint;
  v_to public.positions;
  v_base bigint;
  v_allowance bigint;
  v_position boolean := coalesce(p_change_position, false);
  v_location boolean := coalesce(p_change_location, false);
  v_manager boolean := coalesce(p_change_manager, false);
  v_salary boolean := coalesce(p_change_salary, false);
begin
  if v_user is null or not private.is_hr() then
    raise exception 'Akun ini tidak bisa membuat mutasi karyawan.' using errcode = '42501';
  end if;
  if p_user = v_user then
    raise exception 'Mutasi Anda sendiri dibuat oleh HR lain atau owner.' using errcode = '42501';
  end if;
  select e.* into v_profile
  from public.employee_profiles e
  join public.profiles p on p.id = e.user_id and p.is_active and p.deleted_at is null
  where e.user_id = p_user;
  if v_profile.user_id is null or exists (
    select 1 from public.user_roles r where r.user_id = p_user and r.role in ('owner', 'cms', 'agen')
  ) then
    raise exception 'Karyawan tidak ditemukan.' using errcode = '22023';
  end if;
  if char_length(v_reason) not between 5 and 500 then
    raise exception 'Tulis alasan minimal 5 karakter.' using errcode = '22023';
  end if;
  if char_length(coalesce(v_note, '')) > 500 then
    raise exception 'Catatan maksimal 500 karakter.' using errcode = '22023';
  end if;
  if p_effective_on is null or p_effective_on < private.today_wib() then
    raise exception 'Tanggal berlaku paling cepat hari ini.' using errcode = '22023';
  end if;
  if p_kind = 'penyesuaian_gaji' and (not v_salary or v_position) then
    raise exception 'Penyesuaian gaji hanya mengubah gaji.' using errcode = '22023';
  end if;
  if p_kind in ('promosi', 'demosi') and not v_position then
    raise exception 'Pilih jabatan baru.' using errcode = '22023';
  end if;
  if p_kind = 'mutasi' and not (v_position or v_location or v_manager) then
    raise exception 'Pilih jabatan, lokasi, atau atasan baru.' using errcode = '22023';
  end if;

  v_from_position := private.primary_position(p_user);
  select pos.level into v_from_level from public.positions pos where pos.id = v_from_position;
  if v_position then
    select * into v_to from public.positions pos
    where pos.id = p_to_position and pos.deleted_at is null and pos.is_active;
    if v_to.id is null or v_to.parent_id is null or v_to.default_role in ('owner', 'cms', 'agen') then
      raise exception 'Jabatan baru tidak ditemukan.' using errcode = '22023';
    end if;
    if v_to.id is not distinct from v_from_position then
      raise exception 'Jabatan baru sama dengan jabatan sekarang.' using errcode = '22023';
    end if;
    if p_kind = 'promosi' and v_from_level is not null and v_to.level >= v_from_level then
      raise exception 'Promosi harus ke jabatan yang lebih tinggi.' using errcode = '22023';
    end if;
    if p_kind = 'demosi' and v_from_level is not null and v_to.level <= v_from_level then
      raise exception 'Demosi harus ke jabatan yang lebih rendah.' using errcode = '22023';
    end if;
  end if;
  if v_location then
    if p_to_location is not null and not exists (
      select 1 from public.work_locations w where w.id = p_to_location and w.is_active and w.deleted_at is null
    ) then
      raise exception 'Lokasi kerja tidak ditemukan.' using errcode = '22023';
    end if;
    if p_to_location is not distinct from v_profile.work_location_id then
      raise exception 'Lokasi kerja baru sama dengan lokasi sekarang.' using errcode = '22023';
    end if;
  end if;
  if v_manager then
    if p_to_manager = p_user then
      raise exception 'Atasan tidak boleh karyawan itu sendiri.' using errcode = '22023';
    end if;
    if p_to_manager is not null and not exists (
      select 1 from public.profiles p where p.id = p_to_manager and p.is_active and p.deleted_at is null
    ) then
      raise exception 'Atasan tidak ditemukan.' using errcode = '22023';
    end if;
    if p_to_manager is not distinct from v_profile.manager_id then
      raise exception 'Atasan baru sama dengan atasan sekarang.' using errcode = '22023';
    end if;
  end if;
  select c.base_salary, c.fixed_allowance into v_base, v_allowance
  from public.employee_compensation c where c.user_id = p_user;
  if v_salary then
    if coalesce(p_to_base_salary, -1) not between 0 and 10000000000
       or coalesce(p_to_allowance, -1) not between 0 and 10000000000 then
      raise exception 'Gaji atau tunjangan tidak valid.' using errcode = '22023';
    end if;
    if p_to_base_salary is not distinct from v_base and p_to_allowance is not distinct from v_allowance then
      raise exception 'Gaji baru sama dengan gaji sekarang.' using errcode = '22023';
    end if;
  end if;

  if v_id is null then
    if exists (
      select 1 from public.employment_changes
      where user_id = p_user and status in ('draf', 'menunggu', 'ditolak', 'terjadwal')
    ) then
      raise exception 'Karyawan ini masih punya mutasi yang sedang diproses.' using errcode = '22023';
    end if;
    insert into public.employment_changes (
      number, user_id, kind, effective_on, reason, note, change_position, change_location, change_manager,
      change_salary, from_position_id, to_position_id, from_location_id, to_location_id, from_manager_id,
      to_manager_id, from_base_salary, from_allowance, to_base_salary, to_allowance, created_by
    ) values (
      private.change_number(), p_user, p_kind, p_effective_on, v_reason, v_note, v_position, v_location,
      v_manager, v_salary, v_from_position, case when v_position then v_to.id end,
      v_profile.work_location_id, case when v_location then p_to_location end,
      v_profile.manager_id, case when v_manager then p_to_manager end, v_base, v_allowance,
      case when v_salary then p_to_base_salary end, case when v_salary then p_to_allowance end, v_user
    ) returning id into v_id;
    return v_id;
  end if;

  select * into v_row from public.employment_changes where id = v_id for update;
  if v_row.id is null or v_row.user_id <> p_user then
    raise exception 'Mutasi tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status not in ('draf', 'ditolak') then
    raise exception 'Mutasi yang sudah diajukan tidak bisa diubah.' using errcode = '22023';
  end if;
  update public.employment_changes
  set kind = p_kind, effective_on = p_effective_on, reason = v_reason, note = v_note,
      change_position = v_position, change_location = v_location, change_manager = v_manager,
      change_salary = v_salary, from_position_id = v_from_position,
      to_position_id = case when v_position then v_to.id end,
      from_location_id = v_profile.work_location_id, to_location_id = case when v_location then p_to_location end,
      from_manager_id = v_profile.manager_id, to_manager_id = case when v_manager then p_to_manager end,
      from_base_salary = v_base, from_allowance = v_allowance,
      to_base_salary = case when v_salary then p_to_base_salary end,
      to_allowance = case when v_salary then p_to_allowance end,
      status = 'draf', decided_by = null, decided_at = null, decision_note = null
  where id = v_id;
  return v_id;
end;
$$;

create or replace function public.submit_employment_change(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_row public.employment_changes;
  v_hours integer;
begin
  if v_user is null or not private.is_hr() then
    raise exception 'Akun ini tidak bisa mengajukan mutasi karyawan.' using errcode = '42501';
  end if;
  select * into v_row from public.employment_changes where id = p_id for update;
  if v_row.id is null then
    raise exception 'Mutasi tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status not in ('draf', 'ditolak') then
    raise exception 'Mutasi ini sudah diajukan.' using errcode = '22023';
  end if;
  if v_row.effective_on < private.today_wib() then
    raise exception 'Tanggal berlaku sudah lewat. Ubah tanggalnya dulu.' using errcode = '22023';
  end if;
  update public.employment_changes
  set status = 'menunggu', submitted_by = v_user, submitted_at = now(), decided_by = null,
      decided_at = null, decision_note = null
  where id = p_id;
  if private.has_role('owner') then
    select coalesce(escalate_hours, 24) into v_hours from public.approval_settings where doc_type = 'mutasi_karyawan';
    insert into public.approval_tasks (doc_type, doc_id, requester_id, label, assignee_ids, due_at)
    values ('mutasi_karyawan', p_id, v_user, 'Direktur Utama', array[v_user],
            now() + make_interval(hours => coalesce(v_hours, 24)));
  else
    perform private.approval_advance('mutasi_karyawan', p_id, v_user, null);
  end if;
  return 'menunggu';
end;
$$;

create or replace function public.cancel_employment_change(p_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.employment_changes;
  v_note text := btrim(coalesce(p_note, ''));
begin
  if auth.uid() is null or not private.is_hr() then
    raise exception 'Akun ini tidak bisa membatalkan mutasi karyawan.' using errcode = '42501';
  end if;
  if char_length(v_note) not between 5 and 500 then
    raise exception 'Tulis alasan pembatalan minimal 5 karakter.' using errcode = '22023';
  end if;
  select * into v_row from public.employment_changes where id = p_id for update;
  if v_row.id is null then
    raise exception 'Mutasi tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status not in ('draf', 'menunggu', 'ditolak', 'terjadwal') then
    raise exception 'Mutasi yang sudah berlaku tidak bisa dibatalkan.' using errcode = '22023';
  end if;
  update public.employment_changes set status = 'dibatalkan', cancel_note = v_note where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Pengajuan dibatalkan'
  where doc_type = 'mutasi_karyawan' and doc_id = p_id and status = 'menunggu';
end;
$$;

create or replace function private.apply_employment_change(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.employment_changes;
  v_new_role public.app_role;
  v_old_role public.app_role;
  v_primary public.app_role;
begin
  select * into v_row from public.employment_changes where id = p_id for update;
  if v_row.id is null or v_row.status <> 'terjadwal' then
    return;
  end if;
  if v_row.change_position then
    select pos.default_role into v_new_role from public.positions pos where pos.id = v_row.to_position_id;
    select pos.default_role into v_old_role from public.positions pos where pos.id = v_row.from_position_id;
    select r.role into v_primary from public.user_roles r where r.user_id = v_row.user_id and r.is_primary;
    if v_row.from_position_id is not null then
      update public.position_holders
      set ended_at = greatest(started_at, v_row.effective_on - 1)
      where user_id = v_row.user_id and position_id = v_row.from_position_id and ended_at is null;
    end if;
    if not exists (
      select 1 from public.position_holders h
      where h.user_id = v_row.user_id and h.position_id = v_row.to_position_id and h.ended_at is null
    ) then
      insert into public.position_holders (position_id, user_id, started_at, created_by)
      values (v_row.to_position_id, v_row.user_id, least(v_row.effective_on, private.today_wib()), v_row.decided_by);
    end if;
    if not exists (select 1 from public.user_roles r where r.user_id = v_row.user_id and r.role = v_new_role) then
      insert into public.user_roles (user_id, role, is_primary, created_by)
      values (v_row.user_id, v_new_role, false, v_row.decided_by);
    end if;
    if v_old_role is not null and v_old_role <> v_new_role and not exists (
      select 1 from public.position_holders h
      join public.positions pos on pos.id = h.position_id
      where h.user_id = v_row.user_id and h.ended_at is null and pos.default_role = v_old_role
    ) then
      delete from public.user_roles where user_id = v_row.user_id and role = v_old_role;
    end if;
    if v_primary is null or v_primary = v_old_role or not exists (
      select 1 from public.user_roles r where r.user_id = v_row.user_id and r.is_primary
    ) then
      update public.user_roles set is_primary = false where user_id = v_row.user_id and is_primary;
      update public.user_roles set is_primary = true where user_id = v_row.user_id and role = v_new_role;
    end if;
  end if;
  if v_row.change_location then
    update public.employee_profiles set work_location_id = v_row.to_location_id where user_id = v_row.user_id;
  end if;
  if v_row.change_manager then
    update public.employee_profiles set manager_id = v_row.to_manager_id where user_id = v_row.user_id;
  end if;
  update public.employment_changes set status = 'berlaku', applied_at = clock_timestamp() where id = p_id;
end;
$$;

create or replace function public.apply_due_employment_changes()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  for v_id in
    select id from public.employment_changes
    where status = 'terjadwal' and effective_on <= private.today_wib()
    order by effective_on, created_at
  loop
    perform private.apply_employment_change(v_id);
    insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
    select m.user_id, 'mutasi_berlaku',
      'Surat keputusan ' || m.number || ' berlaku hari ini',
      'Jabatan, lokasi, atasan, atau gaji Anda sudah diperbarui.',
      '/portal/akun#mutasi',
      'mutasi:' || m.id || ':berlaku'
    from public.employment_changes m
    where m.id = v_id and m.status = 'berlaku'
    on conflict (user_id, dedupe_key) do nothing;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create or replace function public.decide_employment_change(
  p_actor uuid,
  p_id uuid,
  p_decision public.approval_decision,
  p_note text default null,
  p_user_agent text default null,
  p_lat numeric default null,
  p_lng numeric default null,
  p_method public.signature_method default 'password',
  p_credential_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.employment_changes;
  v_task public.approval_tasks;
  v_is_owner boolean;
  v_role public.app_role;
  v_name text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_now timestamptz := now();
  v_hash text;
  v_code text;
  v_stamp uuid;
  v_next uuid;
  v_status public.employment_change_status;
begin
  perform set_config('request.jwt.claim.sub', p_actor::text, true);
  if p_method = 'biometrik' and not exists (
    select 1 from public.webauthn_credentials
    where user_id = p_actor and credential_id = p_credential_id and revoked_at is null
  ) then
    raise exception 'Sidik jari tidak terdaftar untuk akun ini.' using errcode = '42501';
  end if;

  select * into v_row from public.employment_changes where id = p_id for update;
  if v_row.id is null then
    raise exception 'Pengajuan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_row.status <> 'menunggu' then
    raise exception 'Pengajuan ini sudah diputuskan.' using errcode = '22023';
  end if;
  if v_row.user_id = p_actor then
    raise exception 'Mutasi Anda sendiri tidak bisa Anda setujui.' using errcode = '42501';
  end if;

  select exists (
    select 1 from public.user_roles r where r.user_id = p_actor and r.role = 'owner'
  ) and private.person_active(p_actor) into v_is_owner;
  if v_row.submitted_by = p_actor and not v_is_owner then
    raise exception 'Pengajuan sendiri tidak bisa diputuskan sendiri.' using errcode = '42501';
  end if;

  v_task := private.approval_current_task('mutasi_karyawan', p_id);
  if v_task.id is null then
    perform private.approval_advance('mutasi_karyawan', p_id, v_row.submitted_by, null);
    v_task := private.approval_current_task('mutasi_karyawan', p_id);
  end if;
  if not v_is_owner and (v_task.id is null or not (p_actor = any (v_task.assignee_ids))) then
    raise exception 'Pengajuan ini sedang menunggu penyetuju lain.' using errcode = '42501';
  end if;
  if p_decision = 'ditolak' and (v_note is null or length(v_note) < 5) then
    raise exception 'Tulis alasan penolakan minimal 5 karakter.' using errcode = '22023';
  end if;
  if length(coalesce(v_note, '')) > 500 then
    raise exception 'Catatan maksimal 500 karakter.' using errcode = '22023';
  end if;

  select max(p.full_name) into v_name from public.profiles p where p.id = p_actor;
  v_role := case
    when v_is_owner then 'owner'::public.app_role
    else coalesce(
      (select pos.default_role from public.positions pos where pos.id = v_task.position_id),
      (select r.role from public.user_roles r where r.user_id = p_actor order by r.is_primary desc limit 1)
    )
  end;

  v_hash := private.sha256_hex(private.document_content('mutasi_karyawan', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'mutasi_karyawan', p_id, v_row.user_id, p_decision, p_actor,
    coalesce(nullif(btrim(v_name), ''), 'Tanpa nama'), v_role, v_now, left(p_user_agent, 500),
    round(p_lat, 6), round(p_lng, 6), v_note, v_hash, v_code, p_method,
    case when p_method = 'biometrik' then p_credential_id end
  ) returning id into v_stamp;
  if p_method = 'biometrik' then
    update public.webauthn_credentials set last_used_at = v_now where credential_id = p_credential_id;
  end if;

  if v_task.id is not null then
    update public.approval_tasks
    set status = p_decision::text::public.approval_task_status,
        acted_by = p_actor,
        acted_at = v_now,
        note = case
          when not (p_actor = any (v_task.assignee_ids)) then coalesce(v_note, 'Diputuskan Direktur Utama')
          else v_note
        end,
        stamp_id = v_stamp
    where id = v_task.id;
  end if;

  if p_decision = 'disetujui' and not v_is_owner then
    v_next := private.approval_advance('mutasi_karyawan', p_id, v_row.submitted_by, null);
    if v_next is not null then
      return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', false, 'status', 'menunggu');
    end if;
  end if;

  update public.employment_changes
  set status = case when p_decision = 'disetujui' then 'terjadwal' else 'ditolak' end::public.employment_change_status,
      decided_by = p_actor, decided_at = v_now, decision_note = v_note
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'mutasi_karyawan' and doc_id = p_id and status = 'menunggu';
  if p_decision = 'disetujui' and v_row.effective_on <= private.today_wib() then
    perform private.apply_employment_change(p_id);
  end if;
  select status into v_status from public.employment_changes where id = p_id;

  return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', true, 'status', v_status);
end;
$$;

create or replace function public.employment_change_details(p_ids uuid[])
returns table (
  id uuid,
  number text,
  user_id uuid,
  full_name text,
  nip text,
  kind public.employment_change_kind,
  effective_on date,
  reason text,
  note text,
  change_position boolean,
  change_location boolean,
  change_manager boolean,
  change_salary boolean,
  from_position text,
  to_position text,
  from_location text,
  to_location text,
  from_manager text,
  to_manager text,
  from_base_salary bigint,
  from_allowance bigint,
  to_base_salary bigint,
  to_allowance bigint,
  status public.employment_change_status,
  submitted_by_name text,
  decision_note text,
  cancel_note text,
  company_stamp jsonb,
  to_position_id uuid,
  to_location_id uuid,
  to_manager_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.number, m.user_id, coalesce(nullif(p.full_name, ''), p.email), e.nip, m.kind, m.effective_on,
    m.reason, case when private.reads_contracts() then m.note end,
    m.change_position, m.change_location, m.change_manager, m.change_salary,
    fp.title, tp.title, fl.name, tl.name,
    coalesce(nullif(fm.full_name, ''), fm.email), coalesce(nullif(tm.full_name, ''), tm.email),
    m.from_base_salary, m.from_allowance, m.to_base_salary, m.to_allowance, m.status, sp.full_name,
    m.decision_note, m.cancel_note,
    (
      select jsonb_build_object('signer_name', s.signer_name, 'signer_role', s.signer_role,
        'signed_at', s.signed_at, 'verify_code', s.verify_code)
      from public.approval_stamps s
      where s.doc_type = 'mutasi_karyawan' and s.doc_id = m.id and s.decision = 'disetujui'
      order by s.signed_at desc
      limit 1
    ),
    m.to_position_id, m.to_location_id, m.to_manager_id
  from public.employment_changes m
  join public.profiles p on p.id = m.user_id
  left join public.employee_profiles e on e.user_id = m.user_id
  left join public.positions fp on fp.id = m.from_position_id
  left join public.positions tp on tp.id = m.to_position_id
  left join public.work_locations fl on fl.id = m.from_location_id
  left join public.work_locations tl on tl.id = m.to_location_id
  left join public.profiles fm on fm.id = m.from_manager_id
  left join public.profiles tm on tm.id = m.to_manager_id
  left join public.profiles sp on sp.id = m.submitted_by
  where m.id = any (p_ids)
    and (
      private.reads_contracts()
      or (m.user_id = (select auth.uid()) and m.status in ('terjadwal', 'berlaku'))
      or exists (
        select 1 from public.approval_tasks t
        where t.doc_type = 'mutasi_karyawan' and t.doc_id = m.id and (select auth.uid()) = any (t.assignee_ids)
      )
    )
$$;

create or replace function public.change_candidates()
returns table (
  user_id uuid,
  full_name text,
  nip text,
  position_id uuid,
  position_title text,
  position_level smallint,
  location_id uuid,
  location_name text,
  manager_id uuid,
  manager_name text,
  base_salary bigint,
  fixed_allowance bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.user_id, coalesce(nullif(p.full_name, ''), p.email), e.nip, pos.id, pos.title, pos.level,
    w.id, w.name, m.id, coalesce(nullif(m.full_name, ''), m.email), c.base_salary, c.fixed_allowance
  from public.employee_profiles e
  join public.profiles p on p.id = e.user_id and p.is_active and p.deleted_at is null
  left join public.positions pos on pos.id = private.primary_position(e.user_id)
  left join public.work_locations w on w.id = e.work_location_id
  left join public.profiles m on m.id = e.manager_id
  left join public.employee_compensation c on c.user_id = e.user_id
  where private.is_hr()
    and not exists (
      select 1 from public.user_roles r where r.user_id = e.user_id and r.role in ('owner', 'cms', 'agen')
    )
  order by 2
$$;

create or replace function private.document_content(p_doc_type public.approval_doc_type, p_doc_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case p_doc_type
    when 'absen_luar_lokasi' then (
      select jsonb_build_object(
        'id', e.id, 'user_id', e.user_id, 'work_date', e.work_date, 'kind', e.kind,
        'requested_at', to_char(e.requested_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'lat', e.lat, 'lng', e.lng, 'nearest_location_id', e.nearest_location_id,
        'nearest_distance_m', e.nearest_distance_m, 'reason', e.reason, 'photo_path', e.photo_path
      )::text
      from public.attendance_exceptions e where e.id = p_doc_id
    )
    when 'koreksi_absen' then (
      select jsonb_build_object(
        'id', c.id, 'user_id', c.user_id, 'record_id', c.record_id, 'work_date', c.work_date,
        'clock_out_at', to_char(c.clock_out_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'reason', c.reason
      )::text
      from public.attendance_corrections c where c.id = p_doc_id
    )
    when 'spr' then coalesce(
      (select r.superseded_content from public.spr_requests r where r.id = p_doc_id),
      private.spr_content(p_doc_id)
    )
    when 'ppjb' then coalesce(
      (select r.superseded_content from public.ppjb_requests r where r.id = p_doc_id),
      private.ppjb_content(p_doc_id)
    )
    when 'pembatalan' then private.cancellation_content(p_doc_id)
    when 'pindah_unit' then private.transfer_content(p_doc_id)
    when 'diskon' then private.discount_content(p_doc_id)
    when 'alih_nama' then private.buyer_transfer_content(p_doc_id)
    when 'analisa_konsumen' then private.consumer_analysis_content(p_doc_id)
    when 'daftar_harga' then private.price_list_content(p_doc_id)
    when 'kontrak_kerja' then private.employment_contract_content(p_doc_id)
    when 'mutasi_karyawan' then private.employment_change_content(p_doc_id)
  end
$$;

create or replace function public.verify_approval(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_stamp public.approval_stamps;
  v_subject text;
  v_label text;
  v_superseded boolean := false;
begin
  if p_code is null or p_code !~ '^[0-9a-f]{64}$' then
    return null;
  end if;
  select * into v_stamp from public.approval_stamps where verify_code = p_code;
  if v_stamp.id is null then
    return null;
  end if;
  select full_name into v_subject from public.profiles where id = v_stamp.subject_user_id;
  if v_stamp.doc_type = 'absen_luar_lokasi' then
    select case e.kind when 'masuk' then 'Clock in' else 'Clock out' end
      || ' di luar lokasi, ' || to_char(e.work_date, 'DD-MM-YYYY')
    into v_label
    from public.attendance_exceptions e where e.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'koreksi_absen' then
    select 'Koreksi jam pulang, ' || to_char(c.work_date, 'DD-MM-YYYY')
    into v_label
    from public.attendance_corrections c where c.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'spr' then
    select 'Surat Pemesanan Rumah ' || coalesce(r.superseded_number, d.spr_number, d.code) || ', unit ' || u.code,
      r.superseded_at is not null
    into v_label, v_superseded
    from public.spr_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = d.unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'ppjb' then
    select 'Perjanjian Pengikatan Jual Beli ' || coalesce(r.superseded_number, d.ppjb_number, d.code) || ', unit ' || u.code,
      r.superseded_at is not null
    into v_label, v_superseded
    from public.ppjb_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = d.unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'pembatalan' then
    select 'Pembatalan booking ' || d.code || ', unit ' || u.code
    into v_label
    from public.cancellation_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = d.unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'pindah_unit' then
    select 'Pindah unit ' || d.code || ' dari ' || u.code || ' ke ' || nu.code
    into v_label
    from public.transfer_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = r.old_unit_id
    join public.units nu on nu.id = r.new_unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'diskon' then
    select 'Diskon booking ' || d.code || ', unit ' || u.code
    into v_label
    from public.discount_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = d.unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'alih_nama' then
    select 'Alih nama booking ' || d.code || ', unit ' || u.code || ', dari '
      || coalesce(r.old_buyer ->> 'full_name', '-') || ' ke ' || r.full_name
    into v_label
    from public.buyer_transfer_requests r
    join public.deals d on d.id = r.deal_id
    join public.units u on u.id = d.unit_id
    where r.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'analisa_konsumen' then
    select 'Analisa konsumen ' || a.number || ', ' || a.full_name
    into v_label
    from public.consumer_analyses a
    where a.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'daftar_harga' then
    select 'Daftar harga ' || p.name || ' versi ' || l.version || ', ' || l.name
    into v_label
    from public.price_lists l
    join public.projects p on p.id = l.project_id
    where l.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'kontrak_kerja' then
    select c.title || ' ' || c.number
    into v_label
    from public.employment_contracts c
    where c.id = v_stamp.doc_id;
  elsif v_stamp.doc_type = 'mutasi_karyawan' then
    select 'Surat keputusan ' || case m.kind
        when 'promosi' then 'promosi'
        when 'demosi' then 'demosi'
        when 'penyesuaian_gaji' then 'penyesuaian gaji'
        else 'mutasi'
      end || ' ' || m.number
    into v_label
    from public.employment_changes m
    where m.id = v_stamp.doc_id;
  end if;
  return jsonb_build_object(
    'doc_type', v_stamp.doc_type,
    'document', coalesce(v_label, 'Dokumen tidak ditemukan'),
    'subject', v_subject,
    'decision', v_stamp.decision,
    'signer_name', v_stamp.signer_name,
    'signer_role', v_stamp.signer_role,
    'signed_at', v_stamp.signed_at,
    'method', v_stamp.method,
    'superseded', coalesce(v_superseded, false),
    'matches', coalesce(
      private.sha256_hex(private.document_content(v_stamp.doc_type, v_stamp.doc_id)) = v_stamp.content_hash,
      false
    )
  );
end;
$$;

revoke all on function private.change_number() from public, anon, authenticated;
revoke all on function private.employment_change_content(uuid) from public, anon, authenticated;
revoke all on function private.apply_employment_change(uuid) from public, anon, authenticated;
revoke all on function public.save_employment_change(uuid, public.employment_change_kind, date, text, uuid, boolean, uuid, boolean, uuid, boolean, uuid, boolean, bigint, bigint, text)
  from public, anon;
grant execute on function public.save_employment_change(uuid, public.employment_change_kind, date, text, uuid, boolean, uuid, boolean, uuid, boolean, uuid, boolean, bigint, bigint, text)
  to authenticated;
revoke all on function public.submit_employment_change(uuid) from public, anon;
grant execute on function public.submit_employment_change(uuid) to authenticated;
revoke all on function public.cancel_employment_change(uuid, text) from public, anon;
grant execute on function public.cancel_employment_change(uuid, text) to authenticated;
revoke all on function public.employment_change_details(uuid[]) from public, anon;
grant execute on function public.employment_change_details(uuid[]) to authenticated;
revoke all on function public.change_candidates() from public, anon;
grant execute on function public.change_candidates() to authenticated;
revoke all on function public.apply_due_employment_changes() from public, anon, authenticated;
grant execute on function public.apply_due_employment_changes() to service_role;
revoke all on function public.decide_employment_change(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text)
  from public, anon, authenticated;
grant execute on function public.decide_employment_change(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text)
  to service_role;

select cron.schedule('employment-changes-apply', '15 17 * * *', $$select public.apply_due_employment_changes()$$);

alter publication supabase_realtime add table public.employment_changes;
