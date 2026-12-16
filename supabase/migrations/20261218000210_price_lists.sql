create type public.price_list_status as enum (
  'draf', 'menunggu', 'disetujui', 'ditolak', 'berlaku', 'diganti', 'dibatalkan'
);

create table public.price_lists (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  version integer not null check (version > 0),
  name text not null check (char_length(name) between 3 and 80),
  effective_at timestamptz not null,
  hook_surcharge bigint not null default 0 check (hook_surcharge between 0 and 10000000000),
  garden_surcharge bigint not null default 0 check (garden_surcharge between 0 and 10000000000),
  excess_land_price bigint not null default 0 check (excess_land_price between 0 and 1000000000),
  note text check (note is null or char_length(note) <= 500),
  status public.price_list_status not null default 'draf',
  submitted_by uuid references public.profiles (id),
  submitted_at timestamptz,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  applied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  unique (project_id, version)
);
create index price_lists_due_idx on public.price_lists (effective_at) where status = 'disetujui';
create index price_lists_project_idx on public.price_lists (project_id, version desc);

create table public.price_list_items (
  price_list_id uuid not null references public.price_lists (id) on delete cascade,
  unit_type_id uuid not null references public.unit_types (id),
  base_price bigint not null check (base_price between 1000000 and 100000000000),
  primary key (price_list_id, unit_type_id)
);

create table public.price_list_overrides (
  price_list_id uuid not null references public.price_lists (id) on delete cascade,
  unit_id uuid not null references public.units (id),
  price bigint not null check (price between 1000000 and 100000000000),
  primary key (price_list_id, unit_id)
);

create table public.unit_price_history (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units (id) on delete cascade,
  old_price bigint,
  new_price bigint,
  price_list_id uuid references public.price_lists (id) on delete set null,
  changed_by uuid references public.profiles (id),
  changed_at timestamptz not null default now()
);
create index unit_price_history_unit_idx on public.unit_price_history (unit_id, changed_at desc);

alter table public.price_lists enable row level security;
alter table public.price_list_items enable row level security;
alter table public.price_list_overrides enable row level security;
alter table public.unit_price_history enable row level security;

grant select on public.price_lists, public.price_list_items, public.price_list_overrides,
  public.unit_price_history to authenticated;
grant all on public.price_lists, public.price_list_items, public.price_list_overrides,
  public.unit_price_history to service_role;

create policy "daftar harga: dibaca tim penjualan atau penyetuju" on public.price_lists
  for select to authenticated
  using (
    private.has_role('owner', 'admin', 'marketing_manager', 'marketing', 'finance')
    or exists (
      select 1 from public.approval_tasks t
      where t.doc_type = 'daftar_harga' and t.doc_id = price_lists.id
        and (select auth.uid()) = any (t.assignee_ids)
    )
  );
create policy "harga tipe: mengikuti daftar harga" on public.price_list_items
  for select to authenticated
  using (exists (select 1 from public.price_lists l where l.id = price_list_items.price_list_id));
create policy "harga khusus: mengikuti daftar harga" on public.price_list_overrides
  for select to authenticated
  using (exists (select 1 from public.price_lists l where l.id = price_list_overrides.price_list_id));
create policy "riwayat harga: dibaca tim penjualan" on public.unit_price_history
  for select to authenticated
  using (private.has_role('owner', 'admin', 'marketing_manager', 'marketing', 'finance'));

create trigger set_updated_at before update on public.price_lists
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.price_lists
  for each row execute function private.audit_row();

insert into public.approval_settings (doc_type) values ('daftar_harga') on conflict do nothing;

create or replace function private.price_for_unit(p_list uuid, p_unit uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select o.price from public.price_list_overrides o where o.price_list_id = l.id and o.unit_id = u.id),
    (
      select i.base_price
        + case u.position when 'hook' then l.hook_surcharge when 'depan_taman' then l.garden_surcharge else 0 end
        + round(u.excess_land_area * l.excess_land_price)::bigint
      from public.price_list_items i
      where i.price_list_id = l.id and i.unit_type_id = u.unit_type_id
    )
  )
  from public.units u
  join public.price_lists l on l.id = p_list and l.project_id = u.project_id
  where u.id = p_unit
$$;

create or replace function private.record_unit_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_list uuid := nullif(current_setting('kis.price_list', true), '')::uuid;
begin
  if v_list is null and old.status is distinct from new.status then
    select l.id into v_list from public.price_lists l
    where l.project_id = new.project_id and l.status = 'berlaku'
    order by l.applied_at desc nulls last
    limit 1;
  end if;
  insert into public.unit_price_history (unit_id, old_price, new_price, price_list_id, changed_by)
  values (
    new.id, old.price, new.price, v_list,
    coalesce((select auth.uid()), nullif(current_setting('kis.price_actor', true), '')::uuid)
  );
  return null;
end;
$$;
create trigger record_price after update on public.units
  for each row when (old.price is distinct from new.price)
  execute function private.record_unit_price();

create or replace function private.reprice_returned_unit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_list uuid;
  v_price bigint;
begin
  select l.id into v_list from public.price_lists l
  where l.project_id = new.project_id and l.status = 'berlaku'
  order by l.applied_at desc nulls last
  limit 1;
  if v_list is not null then
    v_price := private.price_for_unit(v_list, new.id);
    if v_price is not null then
      new.price := v_price;
    end if;
  end if;
  return new;
end;
$$;
create trigger reprice_returned before update of status on public.units
  for each row when (new.status = 'tersedia' and old.status in ('booking', 'terjual'))
  execute function private.reprice_returned_unit();

create or replace function private.apply_price_list(p_list uuid, p_actor uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_list public.price_lists;
  v_count integer;
begin
  select * into v_list from public.price_lists where id = p_list for update;
  if v_list.id is null or v_list.status <> 'disetujui' then
    return 0;
  end if;
  perform set_config('kis.price_list', p_list::text, true);
  perform set_config('kis.price_actor', coalesce(p_actor, v_list.decided_by)::text, true);
  with priced as (
    select u.id, private.price_for_unit(p_list, u.id) as price
    from public.units u
    where u.project_id = v_list.project_id and u.deleted_at is null and u.status in ('tersedia', 'hold')
  )
  update public.units u set price = p.price
  from priced p
  where u.id = p.id and p.price is not null and u.price is distinct from p.price;
  get diagnostics v_count = row_count;
  update public.unit_types t set price_from = i.base_price
  from public.price_list_items i
  where i.price_list_id = p_list and t.id = i.unit_type_id and t.price_from is distinct from i.base_price;
  update public.price_lists set status = 'diganti'
  where project_id = v_list.project_id and status = 'berlaku' and id <> p_list;
  update public.price_lists set status = 'berlaku', applied_at = now() where id = p_list;
  perform set_config('kis.price_list', '', true);
  perform set_config('kis.price_actor', '', true);
  return v_count;
end;
$$;

create or replace function public.apply_due_price_lists()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_total integer := 0;
begin
  for v_id in
    select id from public.price_lists
    where status = 'disetujui' and effective_at <= now()
    order by effective_at, version
  loop
    v_total := v_total + private.apply_price_list(v_id, null);
  end loop;
  return v_total;
end;
$$;

create or replace function private.price_list_content(p_list uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', l.id, 'project_id', l.project_id, 'version', l.version, 'name', l.name,
    'effective_at', to_char(l.effective_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'hook_surcharge', l.hook_surcharge, 'garden_surcharge', l.garden_surcharge,
    'excess_land_price', l.excess_land_price, 'note', l.note,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('unit_type_id', i.unit_type_id, 'base_price', i.base_price)
        order by i.unit_type_id)
      from public.price_list_items i where i.price_list_id = l.id
    ), '[]'::jsonb),
    'overrides', coalesce((
      select jsonb_agg(jsonb_build_object('unit_id', o.unit_id, 'price', o.price) order by o.unit_id)
      from public.price_list_overrides o where o.price_list_id = l.id
    ), '[]'::jsonb)
  )::text
  from public.price_lists l
  where l.id = p_list
$$;

create or replace function public.save_price_list(
  p_project uuid,
  p_name text,
  p_effective_at timestamptz,
  p_hook bigint,
  p_garden bigint,
  p_excess bigint,
  p_items jsonb,
  p_id uuid default null,
  p_note text default null,
  p_overrides jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_list public.price_lists;
  v_id uuid := p_id;
  v_name text := btrim(coalesce(p_name, ''));
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_count integer;
begin
  if v_user is null or not private.has_role('owner', 'admin', 'marketing_manager') then
    raise exception 'Akun ini tidak bisa mengubah daftar harga.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.projects where id = p_project and deleted_at is null) then
    raise exception 'Proyek tidak ditemukan.' using errcode = '22023';
  end if;
  if char_length(v_name) not between 3 and 80 then
    raise exception 'Nama daftar harga 3 sampai 80 huruf.' using errcode = '22023';
  end if;
  if p_effective_at is null then
    raise exception 'Isi tanggal mulai berlaku.' using errcode = '22023';
  end if;
  if coalesce(p_hook, -1) not between 0 and 10000000000
     or coalesce(p_garden, -1) not between 0 and 10000000000
     or coalesce(p_excess, -1) not between 0 and 1000000000 then
    raise exception 'Tambahan harga tidak valid.' using errcode = '22023';
  end if;
  if char_length(coalesce(v_note, '')) > 500 then
    raise exception 'Catatan maksimal 500 karakter.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Isi harga dasar minimal satu tipe.' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_overrides, '[]'::jsonb)) <> 'array' then
    raise exception 'Harga khusus tidak valid.' using errcode = '22023';
  end if;

  select count(*) into v_count from jsonb_to_recordset(p_items) as r(unit_type_id uuid, base_price bigint);
  if v_count <> (select count(distinct unit_type_id) from jsonb_to_recordset(p_items) as r(unit_type_id uuid, base_price bigint)) then
    raise exception 'Satu tipe hanya boleh punya satu harga dasar.' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as x(unit_type_id uuid, base_price bigint)
    where x.unit_type_id is null or not exists (
      select 1 from public.unit_types t
      where t.id = x.unit_type_id and t.project_id = p_project and t.deleted_at is null
    )
  ) then
    raise exception 'Tipe unit tidak sesuai proyek.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_items) as r(unit_type_id uuid, base_price bigint) where coalesce(base_price, 0) not between 1000000 and 100000000000) then
    raise exception 'Harga dasar antara Rp1 juta dan Rp100 miliar.' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_to_recordset(coalesce(p_overrides, '[]'::jsonb)) as r(unit_id uuid, price bigint)) > 500 then
    raise exception 'Harga khusus maksimal 500 unit.' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_to_recordset(coalesce(p_overrides, '[]'::jsonb)) as r(unit_id uuid, price bigint))
     <> (select count(distinct unit_id) from jsonb_to_recordset(coalesce(p_overrides, '[]'::jsonb)) as r(unit_id uuid, price bigint)) then
    raise exception 'Satu unit hanya boleh punya satu harga khusus.' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(coalesce(p_overrides, '[]'::jsonb)) as x(unit_id uuid, price bigint)
    where x.unit_id is null or not exists (
      select 1 from public.units u
      where u.id = x.unit_id and u.project_id = p_project and u.deleted_at is null
    )
  ) then
    raise exception 'Unit harga khusus tidak sesuai proyek.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_to_recordset(coalesce(p_overrides, '[]'::jsonb)) as r(unit_id uuid, price bigint) where coalesce(price, 0) not between 1000000 and 100000000000) then
    raise exception 'Harga khusus antara Rp1 juta dan Rp100 miliar.' using errcode = '22023';
  end if;

  if v_id is null then
    perform pg_advisory_xact_lock(hashtext('price_list:' || p_project::text));
    insert into public.price_lists (
      project_id, version, name, effective_at, hook_surcharge, garden_surcharge, excess_land_price,
      note, created_by
    ) values (
      p_project,
      coalesce((select max(version) from public.price_lists where project_id = p_project), 0) + 1,
      v_name, p_effective_at, p_hook, p_garden, p_excess, v_note, v_user
    ) returning id into v_id;
  else
    select * into v_list from public.price_lists where id = v_id for update;
    if v_list.id is null or v_list.project_id <> p_project then
      raise exception 'Daftar harga tidak ditemukan.' using errcode = '22023';
    end if;
    if v_list.status not in ('draf', 'ditolak') then
      raise exception 'Daftar harga yang sudah diajukan tidak bisa diubah.' using errcode = '22023';
    end if;
    update public.price_lists
    set name = v_name, effective_at = p_effective_at, hook_surcharge = p_hook,
        garden_surcharge = p_garden, excess_land_price = p_excess, note = v_note, status = 'draf',
        decided_by = null, decided_at = null, decision_note = null
    where id = v_id;
    delete from public.price_list_items where price_list_id = v_id;
    delete from public.price_list_overrides where price_list_id = v_id;
  end if;

  insert into public.price_list_items (price_list_id, unit_type_id, base_price)
  select v_id, unit_type_id, base_price from jsonb_to_recordset(p_items) as r(unit_type_id uuid, base_price bigint);
  insert into public.price_list_overrides (price_list_id, unit_id, price)
  select v_id, unit_id, price from jsonb_to_recordset(coalesce(p_overrides, '[]'::jsonb)) as r(unit_id uuid, price bigint);
  return v_id;
end;
$$;

create or replace function public.submit_price_list(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_list public.price_lists;
  v_applied integer := null;
begin
  if v_user is null or not private.has_role('owner', 'admin', 'marketing_manager') then
    raise exception 'Akun ini tidak bisa mengajukan daftar harga.' using errcode = '42501';
  end if;
  select * into v_list from public.price_lists where id = p_id for update;
  if v_list.id is null then
    raise exception 'Daftar harga tidak ditemukan.' using errcode = '22023';
  end if;
  if v_list.status not in ('draf', 'ditolak') then
    raise exception 'Daftar harga ini sudah diajukan.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.price_list_items where price_list_id = p_id) then
    raise exception 'Isi harga dasar minimal satu tipe.' using errcode = '22023';
  end if;
  if private.has_role('owner') then
    update public.price_lists
    set status = 'disetujui', submitted_by = v_user, submitted_at = now(), decided_by = v_user,
        decided_at = now(), decision_note = null
    where id = p_id;
    if v_list.effective_at <= now() then
      v_applied := private.apply_price_list(p_id, v_user);
    end if;
    return jsonb_build_object('status', case when v_applied is null then 'disetujui' else 'berlaku' end,
      'applied', v_applied);
  end if;
  update public.price_lists
  set status = 'menunggu', submitted_by = v_user, submitted_at = now(), decided_by = null,
      decided_at = null, decision_note = null
  where id = p_id;
  perform private.approval_advance('daftar_harga', p_id, v_user, null);
  return jsonb_build_object('status', 'menunggu', 'applied', null);
end;
$$;

create or replace function public.cancel_price_list(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_list public.price_lists;
begin
  if v_user is null or not private.has_role('owner', 'admin', 'marketing_manager') then
    raise exception 'Akun ini tidak bisa membatalkan daftar harga.' using errcode = '42501';
  end if;
  select * into v_list from public.price_lists where id = p_id for update;
  if v_list.id is null then
    raise exception 'Daftar harga tidak ditemukan.' using errcode = '22023';
  end if;
  if v_list.status not in ('draf', 'ditolak', 'menunggu', 'disetujui') then
    raise exception 'Daftar harga yang sudah berlaku tidak bisa dibatalkan.' using errcode = '22023';
  end if;
  update public.price_lists set status = 'dibatalkan' where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Pengajuan dibatalkan'
  where doc_type = 'daftar_harga' and doc_id = p_id and status = 'menunggu';
end;
$$;

create or replace function public.decide_price_list(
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
  v_list public.price_lists;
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
  v_applied integer := null;
begin
  perform set_config('request.jwt.claim.sub', p_actor::text, true);
  if p_method = 'biometrik' and not exists (
    select 1 from public.webauthn_credentials
    where user_id = p_actor and credential_id = p_credential_id and revoked_at is null
  ) then
    raise exception 'Sidik jari tidak terdaftar untuk akun ini.' using errcode = '42501';
  end if;

  select * into v_list from public.price_lists where id = p_id for update;
  if v_list.id is null then
    raise exception 'Pengajuan tidak ditemukan.' using errcode = '22023';
  end if;
  if v_list.status <> 'menunggu' then
    raise exception 'Pengajuan ini sudah diputuskan.' using errcode = '22023';
  end if;
  if v_list.submitted_by = p_actor then
    raise exception 'Pengajuan sendiri tidak bisa diputuskan sendiri.' using errcode = '42501';
  end if;

  select exists (
    select 1 from public.user_roles r where r.user_id = p_actor and r.role = 'owner'
  ) and private.person_active(p_actor) into v_is_owner;

  v_task := private.approval_current_task('daftar_harga', p_id);
  if v_task.id is null then
    perform private.approval_advance('daftar_harga', p_id, v_list.submitted_by, null);
    v_task := private.approval_current_task('daftar_harga', p_id);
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

  v_hash := private.sha256_hex(private.document_content('daftar_harga', p_id));
  v_code := private.sha256_hex(
    v_hash || '|' || p_actor::text || '|'
      || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
  insert into public.approval_stamps (
    doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, signed_at,
    user_agent, lat, lng, note, content_hash, verify_code, method, credential_id
  ) values (
    'daftar_harga', p_id, v_list.submitted_by, p_decision, p_actor,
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
    v_next := private.approval_advance('daftar_harga', p_id, v_list.submitted_by, null);
    if v_next is not null then
      return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', false);
    end if;
  end if;

  update public.price_lists
  set status = case when p_decision = 'disetujui' then 'disetujui' else 'ditolak' end::public.price_list_status,
      decided_by = p_actor, decided_at = v_now, decision_note = v_note
  where id = p_id;
  update public.approval_tasks
  set status = 'dibatalkan', note = 'Dokumen sudah diputuskan'
  where doc_type = 'daftar_harga' and doc_id = p_id and status = 'menunggu';
  if p_decision = 'disetujui' and v_list.effective_at <= v_now then
    v_applied := private.apply_price_list(p_id, p_actor);
  end if;

  return jsonb_build_object('verify_code', v_code, 'signed_at', v_now, 'final', true, 'applied', v_applied);
end;
$$;

create or replace function public.price_list_details(p_ids uuid[])
returns table (
  id uuid,
  project_name text,
  version integer,
  name text,
  effective_at timestamptz,
  hook_surcharge bigint,
  garden_surcharge bigint,
  excess_land_price bigint,
  note text,
  submitted_by_name text,
  submitted_at timestamptz,
  items jsonb,
  override_count integer,
  affected_units integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, p.name, l.version, l.name, l.effective_at, l.hook_surcharge, l.garden_surcharge,
    l.excess_land_price, l.note, m.full_name, l.submitted_at,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'type_name', t.name, 'old_price', t.price_from, 'new_price', i.base_price
      ) order by t.sort_order, t.name)
      from public.price_list_items i
      join public.unit_types t on t.id = i.unit_type_id
      where i.price_list_id = l.id
    ), '[]'::jsonb),
    (select count(*)::integer from public.price_list_overrides o where o.price_list_id = l.id),
    (
      select count(*)::integer from public.units u
      where u.project_id = l.project_id and u.deleted_at is null and u.status in ('tersedia', 'hold')
        and private.price_for_unit(l.id, u.id) is distinct from u.price
        and private.price_for_unit(l.id, u.id) is not null
    )
  from public.price_lists l
  join public.projects p on p.id = l.project_id
  left join public.profiles m on m.id = l.submitted_by
  where l.id = any (p_ids)
    and (
      private.has_role('owner', 'admin', 'marketing_manager')
      or l.submitted_by = (select auth.uid())
      or exists (
        select 1 from public.approval_tasks t
        where t.doc_type = 'daftar_harga' and t.doc_id = l.id and (select auth.uid()) = any (t.assignee_ids)
      )
    )
$$;

create or replace function public.price_list_preview(p_id uuid)
returns table (
  unit_id uuid,
  unit_code text,
  unit_status public.unit_status,
  type_name text,
  old_price bigint,
  new_price bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, u.code, u.status, t.name, u.price, private.price_for_unit(l.id, u.id)
  from public.price_lists l
  join public.units u on u.project_id = l.project_id and u.deleted_at is null
  left join public.unit_types t on t.id = u.unit_type_id
  where l.id = p_id
    and private.has_role('owner', 'admin', 'marketing_manager', 'marketing', 'finance')
  order by u.code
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

revoke all on function private.price_for_unit(uuid, uuid) from public, anon, authenticated;
revoke all on function private.record_unit_price() from public, anon, authenticated;
revoke all on function private.reprice_returned_unit() from public, anon, authenticated;
revoke all on function private.apply_price_list(uuid, uuid) from public, anon, authenticated;
revoke all on function private.price_list_content(uuid) from public, anon, authenticated;
revoke all on function public.apply_due_price_lists() from public, anon, authenticated;
grant execute on function public.apply_due_price_lists() to service_role;
revoke all on function public.save_price_list(uuid, text, timestamptz, bigint, bigint, bigint, jsonb, uuid, text, jsonb) from public, anon;
grant execute on function public.save_price_list(uuid, text, timestamptz, bigint, bigint, bigint, jsonb, uuid, text, jsonb) to authenticated;
revoke all on function public.submit_price_list(uuid) from public, anon;
grant execute on function public.submit_price_list(uuid) to authenticated;
revoke all on function public.cancel_price_list(uuid) from public, anon;
grant execute on function public.cancel_price_list(uuid) to authenticated;
revoke all on function public.price_list_details(uuid[]) from public, anon;
grant execute on function public.price_list_details(uuid[]) to authenticated;
revoke all on function public.price_list_preview(uuid) from public, anon;
grant execute on function public.price_list_preview(uuid) to authenticated;
revoke all on function public.decide_price_list(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) from public, anon, authenticated;
grant execute on function public.decide_price_list(uuid, uuid, public.approval_decision, text, text, numeric, numeric, public.signature_method, text) to service_role;

select cron.schedule('apply-due-price-lists', '*/5 * * * *', $$select public.apply_due_price_lists()$$);

do $$
declare
  v_table text;
begin
  foreach v_table in array array['price_lists', 'price_list_items', 'price_list_overrides', 'unit_price_history'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;
