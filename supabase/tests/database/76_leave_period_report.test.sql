begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000007601', 'lapcuti-owner@kis.test'),
  ('00000000-0000-4000-8000-000000007602', 'lapcuti-hr@kis.test'),
  ('00000000-0000-4000-8000-000000007603', 'lapcuti-karyawan@kis.test'),
  ('00000000-0000-4000-8000-000000007605', 'lapcuti-lain@kis.test');
insert into public.user_roles (user_id, role, is_primary) values
  ('00000000-0000-4000-8000-000000007601', 'owner', true),
  ('00000000-0000-4000-8000-000000007602', 'hr_manager', true),
  ('00000000-0000-4000-8000-000000007603', 'site_supervisor', true),
  ('00000000-0000-4000-8000-000000007605', 'marketing', true);
update public.profiles set activated_at = now()
where id in (
  '00000000-0000-4000-8000-000000007601', '00000000-0000-4000-8000-000000007602',
  '00000000-0000-4000-8000-000000007603', '00000000-0000-4000-8000-000000007605'
);
update public.employee_profiles set joined_on = private.today_wib() - 800
where user_id = '00000000-0000-4000-8000-000000007603';
insert into public.work_schedules (scope, user_id, start_time, end_time, workdays, late_tolerance_min)
values ('karyawan', '00000000-0000-4000-8000-000000007603', '08:00', '17:00', '{1,2,3,4,5}', 0);
select public.leave_daily();

create temporary table uji_lap (name text primary key, id uuid) on commit drop;
grant all on uji_lap to authenticated;
create temporary table uji_tgl (name text primary key, d date) on commit drop;
grant all on uji_tgl to authenticated;
insert into uji_tgl values ('senin', date_trunc('week', private.today_wib() + 14)::date);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007603', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007603", "role": "authenticated"}', true);
insert into uji_lap values ('disetujui', public.request_leave(
  (select id from public.leave_types where name = 'Cuti tahunan' and is_active),
  (select d from uji_tgl), (select d from uji_tgl) + 4, 'Pulang kampung ke Solo'
));
insert into uji_lap values ('menunggu', public.request_leave(
  (select id from public.leave_types where name = 'Cuti tahunan' and is_active),
  (select d from uji_tgl) + 7, (select d from uji_tgl) + 7, 'Mengurus surat tanah'
));

reset role;
select public.decide_leave_request(
  '00000000-0000-4000-8000-000000007601', (select id from uji_lap where name = 'disetujui'), 'disetujui'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007602', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007602", "role": "authenticated"}', true);
select results_eq(
  $$select number like 'CUTI-%', days, period_days
    from public.leave_period_report((select d from uji_tgl) + 2, (select d from uji_tgl) + 10)
    where id = (select id from uji_lap where name = 'disetujui')$$,
  $$values (true, 5.0, 3::numeric)$$,
  'hari cuti dihitung hanya yang jatuh di periode'
);
select is(
  (select count(*)::int from public.leave_period_report((select d from uji_tgl), (select d from uji_tgl) + 10)
   where id = (select id from uji_lap where name = 'menunggu')),
  0, 'pengajuan yang belum disetujui tidak masuk laporan'
);
select throws_ok(
  $$select * from public.leave_period_report((select d from uji_tgl), (select d from uji_tgl) + 400)$$,
  '22023', 'Pilih periode paling lama satu tahun.', 'periode lebih dari setahun ditolak'
);
select throws_ok(
  $$select * from public.leave_period_report((select d from uji_tgl), (select d from uji_tgl) - 1)$$,
  '22023', 'Pilih periode paling lama satu tahun.', 'tanggal akhir sebelum tanggal awal ditolak'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007603', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007603", "role": "authenticated"}', true);
select is(
  (select count(*)::int from public.leave_period_report((select d from uji_tgl), (select d from uji_tgl) + 10)
   where user_id = '00000000-0000-4000-8000-000000007603'),
  1, 'karyawan melihat cutinya sendiri di laporan'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007605', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007605", "role": "authenticated"}', true);
select is(
  (select count(*)::int from public.leave_period_report((select d from uji_tgl), (select d from uji_tgl) + 10)
   where user_id = '00000000-0000-4000-8000-000000007603'),
  0, 'karyawan lain tidak melihat cuti orang lain di laporan'
);

reset role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{}', true);
select throws_ok(
  $$select * from public.leave_period_report(private.today_wib(), private.today_wib())$$,
  '42501', 'Sesi berakhir. Silakan masuk lagi.', 'laporan butuh sesi masuk'
);

select * from finish();
rollback;
