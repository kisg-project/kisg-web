insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('announcement-files', 'announcement-files', false, 5242880, array['application/pdf', 'image/webp', 'image/jpeg'])
on conflict (id) do nothing;

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 120),
  body text not null check (char_length(body) between 10 and 5000),
  audience public.announcement_audience not null default 'semua',
  department_ids uuid[] not null default '{}',
  roles public.app_role[] not null default '{}',
  location_ids uuid[] not null default '{}',
  must_read boolean not null default false,
  publish_at timestamptz not null default now(),
  notified_at timestamptz,
  withdrawn_at timestamptz,
  withdrawn_by uuid references public.profiles (id),
  created_by uuid not null references public.profiles (id),
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint announcements_target check (
    case audience
      when 'semua' then cardinality(department_ids) = 0 and cardinality(roles) = 0 and cardinality(location_ids) = 0
      when 'departemen' then cardinality(department_ids) between 1 and 50 and cardinality(roles) = 0 and cardinality(location_ids) = 0
      when 'role' then cardinality(roles) between 1 and 50 and cardinality(department_ids) = 0 and cardinality(location_ids) = 0
      else cardinality(location_ids) between 1 and 50 and cardinality(department_ids) = 0 and cardinality(roles) = 0
    end
  )
);
create index announcements_publish_idx on public.announcements (publish_at desc) where withdrawn_at is null;
create index announcements_pending_idx on public.announcements (publish_at)
  where notified_at is null and withdrawn_at is null;

create table public.announcement_files (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  path text not null unique,
  name text not null check (char_length(name) between 1 and 120),
  mime text not null check (mime in ('application/pdf', 'image/webp', 'image/jpeg')),
  size integer not null check (size between 1 and 5242880),
  sort_order smallint not null default 0,
  created_at timestamptz not null default now()
);
create index announcement_files_announcement_idx on public.announcement_files (announcement_id, sort_order);

create table public.announcement_reads (
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (announcement_id, user_id)
);
create index announcement_reads_user_idx on public.announcement_reads (user_id);

create trigger set_updated_at before update on public.announcements
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.announcements
  for each row execute function private.audit_row();

create or replace function private.announcement_targets(p_id uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.announcements a
    join public.profiles p on p.id = p_user and p.is_active and p.deleted_at is null
    where a.id = p_id
      and exists (select 1 from public.user_roles r where r.user_id = p_user)
      and not exists (
        select 1 from public.user_roles r where r.user_id = p_user and r.role in ('cms', 'agen')
      )
      and case a.audience
        when 'semua' then true
        when 'departemen' then exists (
          select 1 from public.position_holders h
          join public.positions pos on pos.id = h.position_id
          where h.user_id = p_user and h.ended_at is null and pos.department_id = any (a.department_ids)
        )
        when 'role' then exists (
          select 1 from public.user_roles r where r.user_id = p_user and r.role = any (a.roles)
        )
        else exists (
          select 1 from public.employee_profiles e
          where e.user_id = p_user and e.work_location_id = any (a.location_ids)
        )
      end
  )
$$;

create or replace function private.announcement_recipients(p_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.profiles p
  where p.is_active and p.deleted_at is null and private.announcement_targets(p_id, p.id)
$$;

alter table public.announcements enable row level security;
alter table public.announcement_files enable row level security;
alter table public.announcement_reads enable row level security;
revoke all on public.announcements, public.announcement_files, public.announcement_reads from anon, authenticated;
grant select on public.announcements, public.announcement_files, public.announcement_reads to authenticated;
grant all on public.announcements, public.announcement_files, public.announcement_reads to service_role;

create policy "pengumuman: HR dan penerima" on public.announcements
  for select to authenticated
  using (
    private.is_hr()
    or (
      withdrawn_at is null and publish_at <= now()
      and private.announcement_targets(id, (select auth.uid()))
    )
  );
create policy "lampiran pengumuman: yang bisa melihat pengumuman" on public.announcement_files
  for select to authenticated
  using (exists (select 1 from public.announcements a where a.id = announcement_id));
create policy "tanda baca: pemilik dan HR" on public.announcement_reads
  for select to authenticated
  using (user_id = (select auth.uid()) or private.is_hr());

create or replace function public.save_announcement(
  p_title text,
  p_body text,
  p_audience public.announcement_audience,
  p_department_ids uuid[],
  p_roles public.app_role[],
  p_location_ids uuid[],
  p_must_read boolean,
  p_publish_at timestamptz default null,
  p_files jsonb default '[]'::jsonb,
  p_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_departments uuid[] := case when p_audience = 'departemen' then coalesce(p_department_ids, '{}') else '{}' end;
  v_roles public.app_role[] := case when p_audience = 'role' then coalesce(p_roles, '{}') else '{}' end;
  v_locations uuid[] := case when p_audience = 'lokasi' then coalesce(p_location_ids, '{}') else '{}' end;
  v_publish timestamptz := coalesce(p_publish_at, now());
  v_files jsonb := coalesce(p_files, '[]'::jsonb);
  v_row public.announcements;
  v_item jsonb;
  v_order smallint := 0;
  v_id uuid;
begin
  if v_user is null or not private.person_active(v_user) or not private.is_hr() then
    raise exception 'Hanya owner dan HR yang bisa membuat pengumuman.' using errcode = '42501';
  end if;
  if char_length(v_title) not between 3 and 120 then
    raise exception 'Judul pengumuman 3 sampai 120 karakter.' using errcode = '22023';
  end if;
  if char_length(v_body) not between 10 and 5000 then
    raise exception 'Isi pengumuman 10 sampai 5.000 karakter.' using errcode = '22023';
  end if;
  if p_audience = 'departemen' and (
    cardinality(v_departments) = 0
    or (select count(*) from public.departments d where d.id = any (v_departments) and d.deleted_at is null)
      <> cardinality(array(select distinct unnest(v_departments)))
  ) then
    raise exception 'Pilih departemen penerima.' using errcode = '22023';
  end if;
  if p_audience = 'role' and (
    cardinality(v_roles) = 0 or v_roles && array['cms', 'agen']::public.app_role[]
  ) then
    raise exception 'Pilih role penerima.' using errcode = '22023';
  end if;
  if p_audience = 'lokasi' and (
    cardinality(v_locations) = 0
    or (select count(*) from public.work_locations w where w.id = any (v_locations) and w.deleted_at is null)
      <> cardinality(array(select distinct unnest(v_locations)))
  ) then
    raise exception 'Pilih lokasi kerja penerima.' using errcode = '22023';
  end if;
  if v_publish > now() + interval '90 days' then
    raise exception 'Jadwal tayang paling lama 90 hari ke depan.' using errcode = '22023';
  end if;
  if v_publish < now() then
    v_publish := now();
  end if;
  if jsonb_typeof(v_files) <> 'array' or jsonb_array_length(v_files) > 5 then
    raise exception 'Lampiran paling banyak 5 berkas.' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(v_files) loop
    if coalesce(v_item ->> 'path', '') not like v_user::text || '/%'
      or v_item ->> 'mime' not in ('application/pdf', 'image/webp', 'image/jpeg')
      or coalesce((v_item ->> 'size')::bigint, 0) not between 1 and 5242880
      or char_length(btrim(coalesce(v_item ->> 'name', ''))) not between 1 and 120
      or not exists (
        select 1 from storage.objects o
        where o.bucket_id = 'announcement-files' and o.name = v_item ->> 'path'
      )
    then
      raise exception 'Unggah lampiran lagi, lalu simpan.' using errcode = '22023';
    end if;
  end loop;

  if p_id is null then
    insert into public.announcements (
      title, body, audience, department_ids, roles, location_ids, must_read, publish_at, created_by, updated_by
    ) values (
      v_title, v_body, p_audience, v_departments, v_roles, v_locations, coalesce(p_must_read, false),
      v_publish, v_user, v_user
    ) returning id into v_id;
  else
    select * into v_row from public.announcements where id = p_id for update;
    if v_row.id is null or v_row.withdrawn_at is not null then
      raise exception 'Pengumuman tidak ditemukan.' using errcode = '22023';
    end if;
    if v_row.notified_at is not null then
      raise exception 'Pengumuman yang sudah tayang tidak bisa diubah. Tarik lalu buat yang baru.' using errcode = '22023';
    end if;
    update public.announcements
    set title = v_title, body = v_body, audience = p_audience, department_ids = v_departments,
        roles = v_roles, location_ids = v_locations, must_read = coalesce(p_must_read, false),
        publish_at = v_publish, updated_by = v_user
    where id = p_id;
    delete from public.announcement_files f
    where f.announcement_id = p_id
      and not exists (select 1 from jsonb_array_elements(v_files) e where e.value ->> 'path' = f.path);
    v_id := p_id;
  end if;

  for v_item in select value from jsonb_array_elements(v_files) loop
    insert into public.announcement_files (announcement_id, path, name, mime, size, sort_order)
    values (
      v_id, v_item ->> 'path', btrim(v_item ->> 'name'), v_item ->> 'mime',
      (v_item ->> 'size')::integer, v_order
    )
    on conflict (path) do update set sort_order = excluded.sort_order, name = excluded.name
    where public.announcement_files.announcement_id = v_id;
    if not found then
      raise exception 'Unggah lampiran lagi, lalu simpan.' using errcode = '22023';
    end if;
    v_order := v_order + 1;
  end loop;
  return v_id;
end;
$$;

create or replace function public.withdraw_announcement(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.is_hr() then
    raise exception 'Hanya owner dan HR yang bisa menarik pengumuman.' using errcode = '42501';
  end if;
  update public.announcements
  set withdrawn_at = now(), withdrawn_by = auth.uid()
  where id = p_id and withdrawn_at is null;
  if not found then
    raise exception 'Pengumuman tidak ditemukan atau sudah ditarik.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.mark_announcement_read(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.announcements a
    where a.id = p_id and a.withdrawn_at is null and a.publish_at <= now()
      and private.announcement_targets(a.id, auth.uid())
  ) then
    raise exception 'Pengumuman tidak ditemukan.' using errcode = '22023';
  end if;
  insert into public.announcement_reads (announcement_id, user_id)
  values (p_id, auth.uid())
  on conflict do nothing;
end;
$$;

create or replace function public.my_announcements(p_limit integer default 100)
returns table (
  id uuid,
  title text,
  body text,
  must_read boolean,
  publish_at timestamptz,
  created_by uuid,
  read_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.title, a.body, a.must_read, a.publish_at, a.created_by, r.read_at
  from public.announcements a
  left join public.announcement_reads r on r.announcement_id = a.id and r.user_id = auth.uid()
  where auth.uid() is not null
    and a.withdrawn_at is null
    and a.publish_at <= now()
    and private.announcement_targets(a.id, auth.uid())
  order by a.publish_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 200)
$$;

create or replace function public.announcement_stats(p_ids uuid[])
returns table (announcement_id uuid, recipients integer, reads integer)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id,
    (select count(*)::int from private.announcement_recipients(a.id)),
    (select count(*)::int from public.announcement_reads r
     where r.announcement_id = a.id and r.user_id in (select private.announcement_recipients(a.id)))
  from public.announcements a
  where private.is_hr() and a.id = any (p_ids)
$$;

create or replace function public.announcement_readers(p_id uuid)
returns table (user_id uuid, full_name text, nip text, read_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, coalesce(nullif(p.full_name, ''), p.email), e.nip, r.read_at
  from private.announcement_recipients(p_id) t(id)
  join public.profiles p on p.id = t.id
  left join public.employee_profiles e on e.user_id = p.id
  left join public.announcement_reads r on r.announcement_id = p_id and r.user_id = p.id
  where private.is_hr()
  order by r.read_at is not null, 2
$$;

create or replace function public.claim_announcement_notice(p_id uuid)
returns setof uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.announcements;
begin
  update public.announcements
  set notified_at = now()
  where id = p_id and notified_at is null and withdrawn_at is null and publish_at <= now()
  returning * into v_row;
  if v_row.id is null then
    return;
  end if;
  return query
    select t.id from private.announcement_recipients(p_id) t(id) where t.id <> v_row.created_by;
end;
$$;

create or replace function public.publish_due_announcements()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.announcements;
  v_count integer := 0;
begin
  for v_row in
    update public.announcements
    set notified_at = now()
    where notified_at is null and withdrawn_at is null and publish_at <= now()
    returning *
  loop
    insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
    select t.id, 'pengumuman', v_row.title,
      case when v_row.must_read then 'Wajib dibaca. ' else '' end || left(v_row.body, 140),
      '/portal/pengumuman?pengumuman=' || v_row.id,
      'pengumuman:' || v_row.id || ':' || t.id
    from private.announcement_recipients(v_row.id) t(id)
    where t.id <> v_row.created_by
    on conflict do nothing;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function private.announcement_targets(uuid, uuid) from public, anon;
grant execute on function private.announcement_targets(uuid, uuid) to authenticated;
revoke all on function private.announcement_recipients(uuid) from public, anon, authenticated;
revoke all on function public.save_announcement(text, text, public.announcement_audience, uuid[], public.app_role[], uuid[], boolean, timestamptz, jsonb, uuid) from public, anon;
grant execute on function public.save_announcement(text, text, public.announcement_audience, uuid[], public.app_role[], uuid[], boolean, timestamptz, jsonb, uuid) to authenticated;
revoke all on function public.withdraw_announcement(uuid) from public, anon;
grant execute on function public.withdraw_announcement(uuid) to authenticated;
revoke all on function public.mark_announcement_read(uuid) from public, anon;
grant execute on function public.mark_announcement_read(uuid) to authenticated;
revoke all on function public.my_announcements(integer) from public, anon;
grant execute on function public.my_announcements(integer) to authenticated;
revoke all on function public.announcement_stats(uuid[]) from public, anon;
grant execute on function public.announcement_stats(uuid[]) to authenticated;
revoke all on function public.announcement_readers(uuid) from public, anon;
grant execute on function public.announcement_readers(uuid) to authenticated;
revoke all on function public.claim_announcement_notice(uuid) from public, anon, authenticated;
grant execute on function public.claim_announcement_notice(uuid) to service_role;
revoke all on function public.publish_due_announcements() from public, anon, authenticated;
grant execute on function public.publish_due_announcements() to service_role;

select cron.schedule('publish-announcements', '* * * * *', $$select public.publish_due_announcements()$$);

alter publication supabase_realtime add table public.announcements, public.announcement_reads;
