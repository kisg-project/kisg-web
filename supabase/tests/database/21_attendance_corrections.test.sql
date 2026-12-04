begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000002101', 'lupa-pulang@kis.test'),
  ('00000000-0000-4000-8000-000000002102', 'rekan-lupa@kis.test'),
  ('00000000-0000-4000-8000-000000002103', 'owner-koreksi@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000002101', 'site_supervisor'),
  ('00000000-0000-4000-8000-000000002102', 'marketing'),
  ('00000000-0000-4000-8000-000000002103', 'owner');

insert into public.attendance_records (
  id, user_id, work_date, clock_in_at, clock_in_lat, clock_in_lng, clock_in_photo_path
) values (
  '00000000-0000-4000-8000-000000002111', '00000000-0000-4000-8000-000000002101',
  private.today_wib() - 1,
  ((private.today_wib() - 1) + time '09:00') at time zone 'Asia/Jakarta',
  -6.2, 106.9, '00000000-0000-4000-8000-000000002101/kemarin/masuk.webp'
), (
  '00000000-0000-4000-8000-000000002112', '00000000-0000-4000-8000-000000002101',
  private.today_wib(),
  (private.today_wib() + time '00:00') at time zone 'Asia/Jakarta',
  -6.2, 106.9, '00000000-0000-4000-8000-000000002101/hari-ini/masuk.webp'
);
insert into public.work_schedules (scope, user_id, start_time, end_time, workdays, late_tolerance_min)
values ('karyawan', '00000000-0000-4000-8000-000000002101', '00:00', '00:01', '{1,2,3,4,5,6,7}', 0);

select ok(public.attendance_clock_out_sweep() >= 1, 'sweep berjalan');
select is(
  (select forgot_clock_out from public.attendance_records
   where id = '00000000-0000-4000-8000-000000002111'),
  true,
  'hari kemarin tanpa jam pulang ditandai lupa clock out'
);
select is(
  (select clock_out_at from public.attendance_records
   where id = '00000000-0000-4000-8000-000000002111'),
  null,
  'tidak ada jam pulang karangan'
);
select is(
  (select count(*)::integer from public.notifications
   where user_id = '00000000-0000-4000-8000-000000002101'
     and dedupe_key = 'lupa-pulang:00000000-0000-4000-8000-000000002111'),
  1,
  'karyawan diberi tahu untuk mengajukan koreksi'
);
select is(
  (select count(*)::integer from public.notifications
   where dedupe_key = 'belum-pulang:00000000-0000-4000-8000-000000002112'),
  case when now() >= (private.today_wib() + time '00:31') at time zone 'Asia/Jakarta' then 1 else 0 end,
  'pengingat clock out dikirim 30 menit setelah jam pulang'
);
select is(
  (select forgot_clock_out from public.attendance_records
   where id = '00000000-0000-4000-8000-000000002112'),
  false,
  'hari ini belum ditandai lupa clock out'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002101', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002101", "role": "authenticated"}', true);

select throws_ok(
  $$select public.request_clock_out_correction(
    '00000000-0000-4000-8000-000000002111',
    ((private.today_wib() - 1) + time '08:00') at time zone 'Asia/Jakarta',
    'Lupa clock out karena buru-buru ke proyek lain.'
  )$$,
  '22023', 'Jam pulang harus setelah jam masuk.', 'jam pulang sebelum jam masuk ditolak'
);
select throws_ok(
  $$select public.request_clock_out_correction(
    '00000000-0000-4000-8000-000000002111',
    (private.today_wib() + time '01:00') at time zone 'Asia/Jakarta',
    'Lupa clock out karena buru-buru ke proyek lain.'
  )$$,
  '22023', 'Jam pulang harus di tanggal yang sama dengan jam masuk.', 'jam pulang di hari lain ditolak'
);
select throws_ok(
  $$select public.request_clock_out_correction(
    '00000000-0000-4000-8000-000000002111',
    ((private.today_wib() - 1) + time '17:00') at time zone 'Asia/Jakarta',
    'Lupa'
  )$$,
  '22023', 'Tulis alasan minimal 10 karakter.', 'alasan terlalu pendek ditolak'
);
select throws_ok(
  $$select public.request_clock_out_correction(
    '00000000-0000-4000-8000-000000002112',
    (private.today_wib() + time '00:05') at time zone 'Asia/Jakarta',
    'Lupa clock out karena buru-buru ke proyek lain.'
  )$$,
  '22023', 'Hari ini masih bisa clock out seperti biasa.', 'hari ini memakai clock out biasa'
);
select lives_ok(
  $$select public.request_clock_out_correction(
    '00000000-0000-4000-8000-000000002111',
    ((private.today_wib() - 1) + time '17:10') at time zone 'Asia/Jakarta',
    'Lupa clock out karena buru-buru ke proyek lain.'
  )$$,
  'koreksi jam pulang diajukan'
);
select throws_ok(
  $$select public.request_clock_out_correction(
    '00000000-0000-4000-8000-000000002111',
    ((private.today_wib() - 1) + time '17:20') at time zone 'Asia/Jakarta',
    'Lupa clock out karena buru-buru ke proyek lain.'
  )$$,
  '22023', 'Koreksi untuk hari itu masih menunggu persetujuan.', 'tidak bisa mengajukan dua kali'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002102', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002102", "role": "authenticated"}', true);
select is(
  (select count(*)::integer from public.attendance_corrections),
  0,
  'karyawan lain tidak melihat koreksi orang lain'
);
reset role;

select ok(
  (select '00000000-0000-4000-8000-000000002103'::uuid = any (assignee_ids)
   from public.approval_tasks
   where doc_type = 'koreksi_absen' and status = 'menunggu'
     and doc_id = (select id from public.attendance_corrections
                   where record_id = '00000000-0000-4000-8000-000000002111')),
  'koreksi masuk rantai persetujuan'
);
select throws_ok(
  $$select public.decide_attendance_correction(
    '00000000-0000-4000-8000-000000002101',
    (select id from public.attendance_corrections where record_id = '00000000-0000-4000-8000-000000002111'),
    'disetujui'
  )$$,
  '42501', 'Pengajuan sendiri tidak bisa diputuskan sendiri.', 'pengaju tidak bisa menyetujui sendiri'
);

create temporary table keputusan on commit drop as
select public.decide_attendance_correction(
  '00000000-0000-4000-8000-000000002103',
  (select id from public.attendance_corrections where record_id = '00000000-0000-4000-8000-000000002111'),
  'disetujui'
) as hasil;

select results_eq(
  $$select r.clock_out_at, r.clock_out_correction_id = c.id, c.status::text
    from public.attendance_records r
    join public.attendance_corrections c on c.record_id = r.id
    where r.id = '00000000-0000-4000-8000-000000002111'$$,
  $$values (((private.today_wib() - 1) + time '17:10') at time zone 'Asia/Jakarta', true, 'disetujui')$$,
  'disetujui: jam pulang terisi dari koreksi'
);
select is(
  (select public.verify_approval(hasil ->> 'verify_code') ->> 'matches' from keputusan),
  'true',
  'cap koreksi bisa diverifikasi'
);
select is(
  (select public.verify_approval(hasil ->> 'verify_code') ->> 'document' from keputusan),
  'Koreksi jam pulang, ' || to_char(private.today_wib() - 1, 'DD-MM-YYYY'),
  'nama dokumen di halaman verifikasi'
);

select * from finish();
rollback;
