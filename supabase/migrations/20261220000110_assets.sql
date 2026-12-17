insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('asset-photos', 'asset-photos', false, 1048576, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null check (char_length(name) between 2 and 120),
  category public.asset_category not null,
  brand text check (brand is null or char_length(brand) <= 60),
  model text check (model is null or char_length(model) <= 80),
  serial_number text check (serial_number is null or char_length(serial_number) <= 80),
  plate_number text check (plate_number is null or char_length(plate_number) <= 15),
  purchase_date date not null,
  purchase_price bigint not null check (purchase_price >= 0),
  useful_life_months smallint not null check (useful_life_months between 1 and 600),
  residual_value bigint not null default 0 check (residual_value >= 0),
  location text check (location is null or char_length(location) <= 120),
  condition public.asset_condition not null default 'baik',
  status public.asset_status not null default 'tersedia',
  photo_path text unique check (photo_path is null or char_length(photo_path) <= 300),
  notes text check (notes is null or char_length(notes) <= 1000),
  disposal_kind public.asset_disposal,
  disposed_on date,
  disposal_value bigint check (disposal_value is null or disposal_value >= 0),
  disposal_note text check (disposal_note is null or char_length(disposal_note) <= 500),
  created_by uuid references public.profiles (id),
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint assets_residual check (residual_value <= purchase_price),
  constraint assets_disposed check ((status = 'dilepas') = (disposal_kind is not null and disposed_on is not null))
);
create index assets_status_idx on public.assets (status, category) where deleted_at is null;

create table public.asset_assignments (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.assets (id) on delete cascade,
  number text not null unique,
  user_id uuid not null references public.profiles (id),
  handed_at timestamptz not null default now(),
  handed_by uuid references public.profiles (id),
  condition_out public.asset_condition not null,
  note_out text check (note_out is null or char_length(note_out) <= 500),
  acknowledged_at timestamptz,
  returned_at timestamptz,
  received_by uuid references public.profiles (id),
  condition_in public.asset_condition,
  note_in text check (note_in is null or char_length(note_in) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint asset_assignments_returned check ((returned_at is null) = (condition_in is null))
);
create unique index asset_assignments_open on public.asset_assignments (asset_id) where returned_at is null;
create index asset_assignments_user_idx on public.asset_assignments (user_id) where returned_at is null;

create trigger set_updated_at before update on public.assets
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.asset_assignments
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.assets
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.asset_assignments
  for each row execute function private.audit_row();

create or replace function private.manages_assets()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role('owner', 'admin', 'hr_manager', 'hr_staff', 'finance')
$$;

create or replace function private.asset_book_after(p_price bigint, p_residual bigint, p_life integer, p_months integer)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case
    when p_months <= 0 then p_price
    when p_months >= p_life then p_residual
    else p_price - ((p_price - p_residual) / p_life) * p_months
  end
$$;

create or replace function private.asset_book_value(
  p_price bigint,
  p_residual bigint,
  p_life integer,
  p_purchase date,
  p_at date
)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select private.asset_book_after(
    p_price,
    p_residual,
    p_life,
    ((extract(year from p_at)::integer - extract(year from p_purchase)::integer) * 12
      + extract(month from p_at)::integer - extract(month from p_purchase)::integer)
  )
$$;

create or replace view public.asset_register
with (security_invoker = true)
as
select
  a.id, a.code, a.name, a.category, a.brand, a.model, a.serial_number, a.plate_number,
  a.purchase_date, a.purchase_price, a.useful_life_months, a.residual_value, a.location,
  a.condition, a.status, a.photo_path, a.notes, a.disposal_kind, a.disposed_on,
  a.disposal_value, a.disposal_note, a.created_at, a.updated_at,
  (a.purchase_price - a.residual_value) / a.useful_life_months as monthly_depreciation,
  private.asset_book_value(
    a.purchase_price, a.residual_value, a.useful_life_months, a.purchase_date,
    coalesce(a.disposed_on, (now() at time zone 'Asia/Jakarta')::date)
  ) as book_value,
  h.id as assignment_id,
  h.number as assignment_number,
  h.user_id as holder_id,
  h.handed_at,
  h.acknowledged_at
from public.assets a
left join public.asset_assignments h on h.asset_id = a.id and h.returned_at is null
where a.deleted_at is null;

create or replace function public.asset_depreciation_schedule(p_asset uuid)
returns table (period date, depreciation bigint, accumulated bigint, book_value bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    (date_trunc('month', a.purchase_date) + make_interval(months => m - 1))::date,
    private.asset_book_after(a.purchase_price, a.residual_value, a.useful_life_months, m - 1)
      - private.asset_book_after(a.purchase_price, a.residual_value, a.useful_life_months, m),
    a.purchase_price - private.asset_book_after(a.purchase_price, a.residual_value, a.useful_life_months, m),
    private.asset_book_after(a.purchase_price, a.residual_value, a.useful_life_months, m)
  from public.assets a
  cross join generate_series(1, a.useful_life_months) as m
  where a.id = p_asset and a.deleted_at is null
  order by 1
$$;

alter table public.assets enable row level security;
alter table public.asset_assignments enable row level security;
revoke all on public.assets, public.asset_assignments from anon, authenticated;
revoke all on public.asset_register from anon, authenticated;
grant select on public.assets, public.asset_assignments, public.asset_register to authenticated;
grant all on public.assets, public.asset_assignments to service_role;
grant select on public.asset_register to service_role;

create policy "aset: pengelola dan pemegang" on public.assets
  for select to authenticated
  using (
    deleted_at is null and (
      private.manages_assets()
      or exists (
        select 1 from public.asset_assignments h
        where h.asset_id = assets.id and h.user_id = (select auth.uid())
      )
    )
  );
create policy "serah terima aset: pengelola dan pemegang" on public.asset_assignments
  for select to authenticated
  using (private.manages_assets() or user_id = (select auth.uid()));

create policy "foto aset: diunggah pengelola" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'asset-photos' and private.manages_assets());
create policy "foto aset: dibaca pengelola dan pemegang" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'asset-photos'
    and exists (select 1 from public.assets a where a.photo_path = objects.name)
  );

create or replace function private.require_asset_manager()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.manages_assets() then
    raise exception 'Anda tidak punya akses ke aset.' using errcode = '42501';
  end if;
end;
$$;

create or replace function private.lock_asset(p_asset uuid)
returns public.assets
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.assets;
begin
  perform private.require_asset_manager();
  select * into v_row from public.assets where id = p_asset and deleted_at is null for update;
  if not found then
    raise exception 'Aset tidak ditemukan.' using errcode = '22023';
  end if;
  return v_row;
end;
$$;

create or replace function private.next_asset_number(p_prefix text, p_table text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year text := to_char(now() at time zone 'Asia/Jakarta', 'YYYY');
  v_next integer;
begin
  perform pg_advisory_xact_lock(hashtext(p_prefix || ':' || v_year));
  if p_table = 'assets' then
    select coalesce(max(split_part(code, '-', 3)::integer), 0) + 1 into v_next
    from public.assets where code like p_prefix || '-' || v_year || '-%';
  else
    select coalesce(max(split_part(number, '-', 3)::integer), 0) + 1 into v_next
    from public.asset_assignments where number like p_prefix || '-' || v_year || '-%';
  end if;
  return p_prefix || '-' || v_year || '-' || lpad(v_next::text, 4, '0');
end;
$$;

create or replace function public.save_asset(
  p_name text,
  p_category public.asset_category,
  p_purchase_date date,
  p_purchase_price bigint,
  p_useful_life_months integer,
  p_id uuid default null,
  p_residual_value bigint default 0,
  p_brand text default null,
  p_model text default null,
  p_serial_number text default null,
  p_plate_number text default null,
  p_location text default null,
  p_condition public.asset_condition default 'baik',
  p_notes text default null,
  p_photo_path text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.assets;
begin
  perform private.require_asset_manager();
  if p_purchase_date > (now() at time zone 'Asia/Jakarta')::date then
    raise exception 'Tanggal beli tidak boleh di masa depan.' using errcode = '22023';
  end if;
  if coalesce(p_residual_value, 0) > p_purchase_price then
    raise exception 'Nilai sisa tidak boleh melebihi harga beli.' using errcode = '22023';
  end if;
  if p_photo_path is not null and not exists (
    select 1 from storage.objects o where o.bucket_id = 'asset-photos' and o.name = p_photo_path
  ) then
    raise exception 'Foto aset belum terunggah.' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.assets (
      code, name, category, brand, model, serial_number, plate_number, purchase_date,
      purchase_price, useful_life_months, residual_value, location, condition, notes, photo_path,
      created_by, updated_by
    )
    values (
      private.next_asset_number('AST', 'assets'), btrim(p_name), p_category,
      nullif(btrim(coalesce(p_brand, '')), ''), nullif(btrim(coalesce(p_model, '')), ''),
      nullif(btrim(coalesce(p_serial_number, '')), ''),
      nullif(upper(regexp_replace(coalesce(p_plate_number, ''), '\s+', ' ', 'g')), ''),
      p_purchase_date, p_purchase_price, p_useful_life_months, coalesce(p_residual_value, 0),
      nullif(btrim(coalesce(p_location, '')), ''), coalesce(p_condition, 'baik'),
      nullif(btrim(coalesce(p_notes, '')), ''), p_photo_path, auth.uid(), auth.uid()
    )
    returning * into v_row;
  else
    v_row := private.lock_asset(p_id);
    if v_row.status = 'dilepas' then
      raise exception 'Aset yang sudah dilepas tidak bisa diubah.' using errcode = '22023';
    end if;
    update public.assets
    set name = btrim(p_name),
      category = p_category,
      brand = nullif(btrim(coalesce(p_brand, '')), ''),
      model = nullif(btrim(coalesce(p_model, '')), ''),
      serial_number = nullif(btrim(coalesce(p_serial_number, '')), ''),
      plate_number = nullif(upper(regexp_replace(coalesce(p_plate_number, ''), '\s+', ' ', 'g')), ''),
      purchase_date = p_purchase_date,
      purchase_price = p_purchase_price,
      useful_life_months = p_useful_life_months,
      residual_value = coalesce(p_residual_value, 0),
      location = nullif(btrim(coalesce(p_location, '')), ''),
      condition = coalesce(p_condition, condition),
      notes = nullif(btrim(coalesce(p_notes, '')), ''),
      photo_path = coalesce(p_photo_path, photo_path),
      updated_by = auth.uid()
    where id = p_id
    returning * into v_row;
  end if;
  return jsonb_build_object('id', v_row.id, 'code', v_row.code);
end;
$$;

create or replace function public.assign_asset(
  p_asset uuid,
  p_user uuid,
  p_condition public.asset_condition,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.assets := private.lock_asset(p_asset);
  v_number text;
  v_id uuid;
begin
  if v_row.status <> 'tersedia' then
    raise exception 'Aset harus berstatus tersedia sebelum diserahkan.' using errcode = '22023';
  end if;
  if p_condition = 'rusak' then
    raise exception 'Aset rusak tidak bisa diserahkan.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = p_user and p.is_active and p.deleted_at is null
      and exists (select 1 from public.user_roles ur where ur.user_id = p.id and ur.role not in ('cms', 'agen'))
  ) then
    raise exception 'Penerima harus karyawan aktif.' using errcode = '22023';
  end if;
  v_number := private.next_asset_number('BAST', 'asset_assignments');
  insert into public.asset_assignments (asset_id, number, user_id, handed_by, condition_out, note_out)
  values (p_asset, v_number, p_user, auth.uid(), p_condition, nullif(btrim(coalesce(p_note, '')), ''))
  returning id into v_id;
  update public.assets set status = 'dipegang', condition = p_condition, updated_by = auth.uid()
  where id = p_asset;
  return jsonb_build_object('id', v_id, 'number', v_number);
end;
$$;

create or replace function public.acknowledge_asset(p_assignment uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.asset_assignments
  set acknowledged_at = now()
  where id = p_assignment and user_id = auth.uid() and returned_at is null and acknowledged_at is null;
  if not found then
    raise exception 'Serah terima tidak ditemukan atau sudah dikonfirmasi.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.return_asset(
  p_assignment uuid,
  p_condition public.asset_condition,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset uuid;
begin
  perform private.require_asset_manager();
  select asset_id into v_asset from public.asset_assignments where id = p_assignment and returned_at is null;
  if v_asset is null then
    raise exception 'Aset ini tidak sedang dipegang.' using errcode = '22023';
  end if;
  perform private.lock_asset(v_asset);
  update public.asset_assignments
  set returned_at = now(), received_by = auth.uid(), condition_in = p_condition,
    note_in = nullif(btrim(coalesce(p_note, '')), '')
  where id = p_assignment;
  update public.assets
  set status = case when p_condition = 'baik' then 'tersedia'::public.asset_status else 'perbaikan'::public.asset_status end,
    condition = p_condition,
    updated_by = auth.uid()
  where id = v_asset;
end;
$$;

create or replace function public.set_asset_repair(p_asset uuid, p_in_repair boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.assets := private.lock_asset(p_asset);
begin
  if p_in_repair and v_row.status <> 'tersedia' then
    raise exception 'Hanya aset tersedia yang bisa dikirim ke perbaikan.' using errcode = '22023';
  end if;
  if not p_in_repair and v_row.status <> 'perbaikan' then
    raise exception 'Aset ini tidak sedang diperbaiki.' using errcode = '22023';
  end if;
  update public.assets
  set status = case when p_in_repair then 'perbaikan'::public.asset_status else 'tersedia'::public.asset_status end,
    condition = case when p_in_repair then 'perlu_perbaikan'::public.asset_condition else 'baik'::public.asset_condition end,
    notes = coalesce(nullif(btrim(coalesce(p_note, '')), ''), notes),
    updated_by = auth.uid()
  where id = p_asset;
end;
$$;

create or replace function public.dispose_asset(
  p_asset uuid,
  p_kind public.asset_disposal,
  p_on date,
  p_value bigint default null,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.assets := private.lock_asset(p_asset);
begin
  if v_row.status in ('dipegang', 'dilepas') then
    raise exception 'Terima kembali aset dari pemegang sebelum dilepas.' using errcode = '22023';
  end if;
  if p_on < v_row.purchase_date or p_on > (now() at time zone 'Asia/Jakarta')::date then
    raise exception 'Tanggal pelepasan harus antara tanggal beli dan hari ini.' using errcode = '22023';
  end if;
  if p_kind = 'dijual' and coalesce(p_value, 0) <= 0 then
    raise exception 'Isi nilai jual aset.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_note, ''))) < 3 then
    raise exception 'Tulis alasan pelepasan aset.' using errcode = '22023';
  end if;
  update public.assets
  set status = 'dilepas', disposal_kind = p_kind, disposed_on = p_on,
    disposal_value = case when p_kind = 'dijual' then p_value else null end,
    disposal_note = btrim(p_note), updated_by = auth.uid()
  where id = p_asset;
end;
$$;

create or replace function public.delete_asset(p_asset uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.lock_asset(p_asset);
  if exists (select 1 from public.asset_assignments where asset_id = p_asset) then
    raise exception 'Aset yang pernah diserahkan tidak bisa dihapus. Lepas aset ini.' using errcode = '22023';
  end if;
  update public.assets set deleted_at = now(), updated_by = auth.uid() where id = p_asset;
end;
$$;

revoke all on function private.manages_assets() from public, anon;
grant execute on function private.manages_assets() to authenticated;
revoke all on function private.asset_book_after(bigint, bigint, integer, integer) from public, anon;
grant execute on function private.asset_book_after(bigint, bigint, integer, integer) to authenticated, service_role;
revoke all on function private.asset_book_value(bigint, bigint, integer, date, date) from public, anon;
grant execute on function private.asset_book_value(bigint, bigint, integer, date, date) to authenticated, service_role;
revoke all on function private.require_asset_manager() from public, anon, authenticated;
revoke all on function private.lock_asset(uuid) from public, anon, authenticated;
revoke all on function private.next_asset_number(text, text) from public, anon, authenticated;
revoke all on function public.asset_depreciation_schedule(uuid) from public, anon;
grant execute on function public.asset_depreciation_schedule(uuid) to authenticated;
revoke all on function public.save_asset(text, public.asset_category, date, bigint, integer, uuid, bigint, text, text, text, text, text, public.asset_condition, text, text) from public, anon;
grant execute on function public.save_asset(text, public.asset_category, date, bigint, integer, uuid, bigint, text, text, text, text, text, public.asset_condition, text, text) to authenticated;
revoke all on function public.assign_asset(uuid, uuid, public.asset_condition, text) from public, anon;
grant execute on function public.assign_asset(uuid, uuid, public.asset_condition, text) to authenticated;
revoke all on function public.acknowledge_asset(uuid) from public, anon;
grant execute on function public.acknowledge_asset(uuid) to authenticated;
revoke all on function public.return_asset(uuid, public.asset_condition, text) from public, anon;
grant execute on function public.return_asset(uuid, public.asset_condition, text) to authenticated;
revoke all on function public.set_asset_repair(uuid, boolean, text) from public, anon;
grant execute on function public.set_asset_repair(uuid, boolean, text) to authenticated;
revoke all on function public.dispose_asset(uuid, public.asset_disposal, date, bigint, text) from public, anon;
grant execute on function public.dispose_asset(uuid, public.asset_disposal, date, bigint, text) to authenticated;
revoke all on function public.delete_asset(uuid) from public, anon;
grant execute on function public.delete_asset(uuid) to authenticated;

alter publication supabase_realtime add table public.assets;
alter publication supabase_realtime add table public.asset_assignments;