create type public.attendance_liveness as enum ('warna', 'kedip');

alter table public.attendance_records
  add column clock_in_liveness public.attendance_liveness,
  add column clock_out_liveness public.attendance_liveness,
  add column clock_in_delayed boolean not null default false,
  add column clock_out_delayed boolean not null default false,
  add column clock_in_client_id uuid,
  add column clock_out_client_id uuid,
  add column clock_in_flexible boolean not null default false,
  add column clock_out_flexible boolean not null default false,
  add column clock_in_area text,
  add column clock_out_area text,
  add constraint attendance_records_area_length check (
    (clock_in_area is null or char_length(clock_in_area) <= 200)
    and (clock_out_area is null or char_length(clock_out_area) <= 200)
  );

create table public.attendance_user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  flexible_location boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);

alter table public.attendance_user_settings enable row level security;
revoke all on public.attendance_user_settings from anon, authenticated;
grant select, insert, update on public.attendance_user_settings to authenticated;
grant all on public.attendance_user_settings to service_role;

create policy "pengaturan absensi: dibaca karyawan itu dan owner"
  on public.attendance_user_settings for select to authenticated
  using (user_id = (select auth.uid()) or private.has_role('owner', 'admin'));

create policy "pengaturan absensi: dibuat owner"
  on public.attendance_user_settings for insert to authenticated
  with check (private.has_role('owner', 'admin'));

create policy "pengaturan absensi: diubah owner"
  on public.attendance_user_settings for update to authenticated
  using (private.has_role('owner', 'admin'))
  with check (private.has_role('owner', 'admin'));

create trigger audit after insert or update or delete on public.attendance_user_settings
  for each row execute function private.audit_row();

create unique index attendance_records_in_client on public.attendance_records (clock_in_client_id)
  where clock_in_client_id is not null;
create unique index attendance_records_out_client on public.attendance_records (clock_out_client_id)
  where clock_out_client_id is not null;

create or replace function public.clock_attendance(
  p_kind public.attendance_kind,
  p_lat numeric,
  p_lng numeric,
  p_accuracy numeric,
  p_photo_path text,
  p_client_id uuid,
  p_captured_at timestamptz default null,
  p_liveness public.attendance_liveness default 'kedip'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := now();
  v_at timestamptz;
  v_delayed boolean;
  v_today date;
  v_near record;
  v_schedule public.work_schedules;
  v_record public.attendance_records;
  v_minutes integer;
  v_flexible boolean;
  v_location uuid;
  v_distance integer;
begin
  if v_user is null or not private.must_attend() then
    raise exception 'Akun ini tidak memakai absensi.' using errcode = '42501';
  end if;
  if p_client_id is null then
    raise exception 'Kode absen tidak valid.' using errcode = '22023';
  end if;

  select * into v_record from public.attendance_records r
  where r.user_id = v_user
    and ((p_kind = 'masuk' and r.clock_in_client_id = p_client_id)
      or (p_kind = 'pulang' and r.clock_out_client_id = p_client_id));
  if v_record.id is not null then
    return jsonb_build_object(
      'status', 'ok',
      'record_id', v_record.id,
      'location_id', case when p_kind = 'masuk' then v_record.clock_in_location_id else v_record.clock_out_location_id end,
      'distance_m', case when p_kind = 'masuk' then v_record.clock_in_distance_m else v_record.clock_out_distance_m end,
      'late_minutes', v_record.late_minutes,
      'early_minutes', v_record.early_minutes,
      'clock_at', case when p_kind = 'masuk' then v_record.clock_in_at else v_record.clock_out_at end,
      'delayed', case when p_kind = 'masuk' then v_record.clock_in_delayed else v_record.clock_out_delayed end,
      'flexible', case when p_kind = 'masuk' then v_record.clock_in_flexible else v_record.clock_out_flexible end
    );
  end if;

  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Lokasi tidak valid.' using errcode = '22023';
  end if;
  if not private.own_attendance_photo(p_photo_path) then
    raise exception 'Foto absensi tidak ditemukan.' using errcode = '22023';
  end if;

  v_at := case
    when p_captured_at is not null
      and p_captured_at <= v_now + interval '1 minute'
      and p_captured_at >= v_now - interval '15 minutes'
    then least(p_captured_at, v_now)
    else v_now
  end;
  v_delayed := p_captured_at is not null and v_now - p_captured_at > interval '1 minute';
  v_today := (v_at at time zone 'Asia/Jakarta')::date;

  v_flexible := exists (
    select 1 from public.attendance_user_settings s
    where s.user_id = v_user and s.flexible_location
  );
  select * into v_near from private.nearest_location(p_lat, p_lng);
  if v_near.location_id is null and not v_flexible then
    raise exception 'Belum ada titik absensi aktif. Hubungi owner.' using errcode = '22023';
  end if;
  v_flexible := v_flexible and (v_near.location_id is null or v_near.distance_m > v_near.radius_m);
  v_location := case when v_flexible then null else v_near.location_id end;
  v_distance := v_near.distance_m;
  if not v_flexible and v_near.distance_m > v_near.radius_m then
    return jsonb_build_object(
      'status', 'di_luar_radius',
      'nearest_location_id', v_near.location_id,
      'distance_m', v_near.distance_m,
      'radius_m', v_near.radius_m
    );
  end if;

  v_record := null;
  select * into v_record from public.attendance_records
  where user_id = v_user and work_date = v_today;
  v_schedule := private.effective_schedule(v_user, v_location);

  if p_kind = 'masuk' then
    if v_record.id is not null then
      raise exception 'Anda sudah clock in hari ini.' using errcode = '22023';
    end if;
    v_minutes := greatest(0, floor(extract(epoch from (
      (v_at at time zone 'Asia/Jakarta')::time - v_schedule.start_time
    )) / 60)::integer - v_schedule.late_tolerance_min);
    insert into public.attendance_records (
      user_id, work_date, clock_in_at, clock_in_location_id, clock_in_lat, clock_in_lng,
      clock_in_accuracy_m, clock_in_distance_m, clock_in_photo_path, late_minutes,
      clock_in_liveness, clock_in_delayed, clock_in_client_id, clock_in_flexible
    ) values (
      v_user, v_today, v_at, v_location, p_lat, p_lng, p_accuracy, v_distance,
      p_photo_path, v_minutes, p_liveness, v_delayed, p_client_id, v_flexible
    ) returning * into v_record;
  else
    if v_record.id is null then
      raise exception 'Clock in dulu sebelum clock out.' using errcode = '22023';
    end if;
    if v_record.clock_out_at is not null then
      raise exception 'Anda sudah clock out hari ini.' using errcode = '22023';
    end if;
    v_minutes := greatest(0, floor(extract(epoch from (
      v_schedule.end_time - (v_at at time zone 'Asia/Jakarta')::time
    )) / 60)::integer);
    update public.attendance_records
    set clock_out_at = greatest(v_at, v_record.clock_in_at),
        clock_out_location_id = v_location, clock_out_lat = p_lat,
        clock_out_lng = p_lng, clock_out_accuracy_m = p_accuracy, clock_out_distance_m = v_distance,
        clock_out_photo_path = p_photo_path, early_minutes = v_minutes,
        clock_out_liveness = p_liveness, clock_out_delayed = v_delayed, clock_out_client_id = p_client_id,
        clock_out_flexible = v_flexible
    where id = v_record.id
    returning * into v_record;
  end if;

  return jsonb_build_object(
    'status', 'ok',
    'record_id', v_record.id,
    'location_id', v_location,
    'distance_m', v_distance,
    'late_minutes', v_record.late_minutes,
    'early_minutes', v_record.early_minutes,
    'clock_at', v_at,
    'delayed', v_delayed,
    'flexible', v_flexible
  );
end;
$$;

revoke all on function public.clock_attendance(
  public.attendance_kind, numeric, numeric, numeric, text, uuid, timestamptz, public.attendance_liveness
) from public, anon;
grant execute on function public.clock_attendance(
  public.attendance_kind, numeric, numeric, numeric, text, uuid, timestamptz, public.attendance_liveness
) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'attendance_user_settings'
  ) then
    alter publication supabase_realtime add table public.attendance_user_settings;
  end if;
end
$$;
