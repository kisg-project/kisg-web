do $$
begin
  if not exists (select 1 from vault.secrets where name = 'face_template_key') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'base64'),
      'face_template_key',
      'Kunci enkripsi sidik wajah absensi'
    );
  end if;
end;
$$;

create or replace function public.face_template_key()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'face_template_key'
$$;
revoke all on function public.face_template_key() from public, anon, authenticated;
grant execute on function public.face_template_key() to service_role;

create table public.face_settings (
  id boolean primary key default true check (id),
  required boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.face_settings (id, required) values (true, true);
alter table public.face_settings enable row level security;
create policy "pengaturan wajah: dibaca akun portal" on public.face_settings
  for select to authenticated using (true);

create table public.face_templates (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  template text not null,
  model text not null,
  photo_path text not null,
  consent_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.face_templates enable row level security;
create policy "sidik wajah: tidak pernah dibaca client" on public.face_templates
  for select to authenticated using (false);
revoke all on public.face_templates from anon, authenticated;
create trigger set_updated_at before update on public.face_templates
  for each row execute function private.set_updated_at();

create table public.face_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  photo_path text not null,
  purpose text not null check (purpose in ('daftar', 'absen')),
  score real,
  matched boolean not null,
  reason text,
  created_at timestamptz not null default now()
);
create index face_checks_user_photo on public.face_checks (user_id, photo_path, created_at desc);
alter table public.face_checks enable row level security;
create policy "cek wajah: milik sendiri dan owner" on public.face_checks
  for select to authenticated
  using (user_id = (select auth.uid()) or private.has_role('owner', 'admin'));
revoke insert, update, delete on public.face_checks from anon, authenticated;

alter table public.attendance_records
  add column clock_in_face_score real,
  add column clock_out_face_score real;

create or replace function private.require_face_match()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_photo text;
  v_score real;
begin
  if current_setting('role', true) is distinct from 'authenticated'
     or not coalesce((select required from public.face_settings where id), false) then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.clock_in_exception_id is not null then
      return new;
    end if;
    v_photo := new.clock_in_photo_path;
  elsif new.clock_out_exception_id is not null then
    return new;
  elsif new.clock_out_photo_path is distinct from old.clock_out_photo_path
        and new.clock_out_photo_path is not null then
    v_photo := new.clock_out_photo_path;
  else
    return new;
  end if;
  select c.score into v_score
  from public.face_checks c
  where c.user_id = new.user_id and c.photo_path = v_photo and c.purpose = 'absen'
    and c.matched and c.created_at > now() - interval '30 minutes'
  order by c.created_at desc
  limit 1;
  if not found then
    if not exists (select 1 from public.face_templates t where t.user_id = new.user_id) then
      raise exception 'Daftarkan wajah dulu sebelum absen.' using errcode = '22023';
    end if;
    raise exception 'Wajah belum cocok. Ulangi foto atau ajukan ke atasan.' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' then
    new.clock_in_face_score := v_score;
  else
    new.clock_out_face_score := v_score;
  end if;
  return new;
end;
$$;

create trigger require_face_match
  before insert or update of clock_out_photo_path on public.attendance_records
  for each row execute function private.require_face_match();

create or replace function private.forget_face_on_deactivate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (not new.is_active and old.is_active) or (new.deleted_at is not null and old.deleted_at is null) then
    delete from public.face_templates where user_id = new.id;
  end if;
  return null;
end;
$$;

create trigger forget_face_on_deactivate
  after update of is_active, deleted_at on public.profiles
  for each row execute function private.forget_face_on_deactivate();

create or replace function public.my_face_enrolled()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.face_templates where user_id = (select auth.uid()))
$$;
revoke all on function public.my_face_enrolled() from public, anon;
grant execute on function public.my_face_enrolled() to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'face_checks'
  ) then
    alter publication supabase_realtime add table public.face_checks;
  end if;
end;
$$;

alter table public.attendance_exceptions
  add column cause text not null default 'di_luar_lokasi'
  check (cause in ('di_luar_lokasi', 'wajah_tidak_cocok'));

create or replace function public.face_enrolled_users()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select user_id from public.face_templates where private.has_role('owner', 'admin')
$$;
revoke all on function public.face_enrolled_users() from public, anon;
grant execute on function public.face_enrolled_users() to authenticated;
