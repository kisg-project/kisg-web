begin;
create extension if not exists pgtap with schema extensions;
select plan(12);
update public.face_settings set required = false;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000002001', 'tertunda-absen@kis.test'),
  ('00000000-0000-4000-8000-000000002002', 'bebas-absen@kis.test'),
  ('00000000-0000-4000-8000-000000002003', 'owner-bebas@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000002001', 'marketing'),
  ('00000000-0000-4000-8000-000000002002', 'site_supervisor'),
  ('00000000-0000-4000-8000-000000002003', 'owner');

insert into public.work_locations (id, name, kind, lat, lng, radius_m) values
  ('00000000-0000-4000-8000-000000002011', 'Titik uji tertunda', 'kantor', -2.500000, 121.500000, 100);

insert into storage.objects (bucket_id, name) values
  ('attendance-photos', '00000000-0000-4000-8000-000000002001/2026-01-01/masuk-a.webp'),
  ('attendance-photos', '00000000-0000-4000-8000-000000002001/2026-01-01/pulang-a.webp'),
  ('attendance-photos', '00000000-0000-4000-8000-000000002002/2026-01-01/masuk-b.webp');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002001', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002001", "role": "authenticated"}', true);

select is(
  public.clock_attendance(
    'masuk', -2.5002, 121.5, 10, '00000000-0000-4000-8000-000000002001/2026-01-01/masuk-a.webp',
    '00000000-0000-4000-8000-000000002021', now() - interval '2 minutes', 'warna'
  ) ->> 'status',
  'ok',
  'clock in yang terkirim 2 menit setelah foto diterima'
);
select results_eq(
  $$select clock_in_at, clock_in_delayed, clock_in_liveness::text from public.attendance_records
    where user_id = '00000000-0000-4000-8000-000000002001'$$,
  $$values (now() - interval '2 minutes', true, 'warna')$$,
  'jam foto dipakai, ditandai tertunda, hasil cek wajah tersimpan'
);
select is(
  public.clock_attendance(
    'masuk', -2.5002, 121.5, 10, '00000000-0000-4000-8000-000000002001/2026-01-01/masuk-a.webp',
    '00000000-0000-4000-8000-000000002021', now() - interval '2 minutes', 'warna'
  ) ->> 'status',
  'ok',
  'kiriman ulang dengan kode yang sama tidak gagal'
);
select is(
  (select count(*)::integer from public.attendance_records
   where user_id = '00000000-0000-4000-8000-000000002001'),
  1,
  'kiriman ulang tidak membuat absen ganda'
);
select is(
  public.clock_attendance(
    'pulang', -2.5002, 121.5, 10, '00000000-0000-4000-8000-000000002001/2026-01-01/pulang-a.webp',
    '00000000-0000-4000-8000-000000002022', now() - interval '30 minutes', 'kedip'
  ) ->> 'status',
  'ok',
  'clock out yang terkirim 30 menit setelah foto diterima'
);
select results_eq(
  $$select clock_out_at, clock_out_delayed from public.attendance_records
    where user_id = '00000000-0000-4000-8000-000000002001'$$,
  $$values (now(), true)$$,
  'lewat 15 menit memakai jam server'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002002', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002002", "role": "authenticated"}', true);
select is(
  public.clock_attendance(
    'masuk', -2.0, 121.5, 10, '00000000-0000-4000-8000-000000002002/2026-01-01/masuk-b.webp',
    '00000000-0000-4000-8000-000000002023'
  ) ->> 'status',
  'di_luar_radius',
  'tanpa lokasi fleksibel, absen jauh dari titik ditolak'
);
select throws_ok(
  $$insert into public.attendance_user_settings (user_id, flexible_location)
    values ('00000000-0000-4000-8000-000000002002', true)$$,
  '42501', null, 'karyawan tidak bisa menyalakan lokasi fleksibel sendiri'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002003', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002003", "role": "authenticated"}', true);
select lives_ok(
  $$insert into public.attendance_user_settings (user_id, flexible_location, updated_by)
    values ('00000000-0000-4000-8000-000000002002', true, '00000000-0000-4000-8000-000000002003')$$,
  'owner menyalakan lokasi fleksibel'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002002', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002002", "role": "authenticated"}', true);
select is(
  public.clock_attendance(
    'masuk', -2.0, 121.5, 10, '00000000-0000-4000-8000-000000002002/2026-01-01/masuk-b.webp',
    '00000000-0000-4000-8000-000000002024'
  ) ->> 'flexible',
  'true',
  'akun lokasi fleksibel bisa absen di mana saja'
);
select results_eq(
  $$select clock_in_location_id, clock_in_flexible, clock_in_distance_m > 50000
    from public.attendance_records where user_id = '00000000-0000-4000-8000-000000002002'$$,
  $$values (null::uuid, true, true)$$,
  'absen lokasi fleksibel tanpa titik, jarak ke titik terdekat tetap dicatat'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002001', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002001", "role": "authenticated"}', true);
select is(
  (select count(*)::integer from public.attendance_user_settings),
  0,
  'karyawan lain tidak melihat pengaturan lokasi fleksibel'
);
reset role;

select * from finish();
rollback;
