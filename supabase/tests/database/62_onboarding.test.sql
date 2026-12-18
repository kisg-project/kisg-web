begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000006201', 'onb-owner@kis.test'),
  ('00000000-0000-4000-8000-000000006202', 'onb-hr@kis.test'),
  ('00000000-0000-4000-8000-000000006203', 'onb-fin@kis.test'),
  ('00000000-0000-4000-8000-000000006204', 'onb-baru@kis.test'),
  ('00000000-0000-4000-8000-000000006205', 'onb-lain@kis.test'),
  ('00000000-0000-4000-8000-000000006206', 'onb-atasan@kis.test'),
  ('00000000-0000-4000-8000-000000006207', 'onb-hr-undangan@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000006201', 'owner'),
  ('00000000-0000-4000-8000-000000006202', 'hr_manager'),
  ('00000000-0000-4000-8000-000000006203', 'finance'),
  ('00000000-0000-4000-8000-000000006206', 'site_manager'),
  ('00000000-0000-4000-8000-000000006207', 'hr_staff');
update public.profiles set activated_at = now()
where id in (
  '00000000-0000-4000-8000-000000006202',
  '00000000-0000-4000-8000-000000006203',
  '00000000-0000-4000-8000-000000006206'
);
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000006204', 'marketing'),
  ('00000000-0000-4000-8000-000000006205', 'marketing');
update public.employee_profiles set manager_id = '00000000-0000-4000-8000-000000006206'
where user_id = '00000000-0000-4000-8000-000000006204';

create temporary table uji_onb (name text primary key, id uuid) on commit drop;
grant all on uji_onb to authenticated;
insert into uji_onb values ('onboarding', (
  select id from public.hr_checklists
  where user_id = '00000000-0000-4000-8000-000000006204' and kind = 'onboarding'
));

select is(
  (select count(*)::int from public.hr_checklist_tasks where checklist_id = (select id from uji_onb where name = 'onboarding')),
  (select count(*)::int from public.hr_checklist_templates where kind = 'onboarding' and deleted_at is null),
  'onboarding dibuat otomatis dari template'
);
select is(
  (select count(*)::int from public.hr_checklists where user_id = '00000000-0000-4000-8000-000000006201'),
  0, 'Direktur Utama tidak mendapat onboarding'
);
select is(
  (select count(*)::int from public.notifications
   where user_id = '00000000-0000-4000-8000-000000006202' and kind = 'checklist_tugas'
     and dedupe_key = 'checklist:' || (select id from uji_onb where name = 'onboarding')),
  1, 'HR mendapat notifikasi tugas onboarding'
);
select is(
  (select count(*)::int from public.notifications
   where user_id = '00000000-0000-4000-8000-000000006207' and kind = 'checklist_tugas'
     and dedupe_key = 'checklist:' || (select id from uji_onb where name = 'onboarding')),
  0, 'akun HR yang belum aktivasi tidak mendapat tugas'
);
select is(
  (select count(*)::int from public.notifications
   where user_id = '00000000-0000-4000-8000-000000006201' and kind = 'checklist_tugas'),
  0, 'owner tidak dibanjiri notifikasi onboarding'
);
select is(
  (select due_on from public.hr_checklist_task_list
   where checklist_id = (select id from uji_onb where name = 'onboarding') and due_days = 7 limit 1),
  (select joined_on + 7 from public.employee_profiles where user_id = '00000000-0000-4000-8000-000000006204'),
  'tenggat onboarding dihitung dari tanggal masuk'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006205', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006205", "role": "authenticated"}', true);
select is(
  (select count(*)::int from public.hr_checklists where id = (select id from uji_onb where name = 'onboarding')),
  0, 'karyawan lain tidak melihat onboarding'
);
select throws_ok(
  $$select public.save_checklist_template('onboarding', 'Tugas liar', 'hr', 0)$$,
  '42501', null, 'karyawan biasa tidak bisa mengubah template'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006206', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006206", "role": "authenticated"}', true);
select is(
  (select count(*)::int from public.hr_checklists where id = (select id from uji_onb where name = 'onboarding')),
  1, 'atasan langsung melihat onboarding bawahannya'
);
select lives_ok(
  $$select public.set_checklist_task((select id from public.hr_checklist_tasks
    where checklist_id = (select id from uji_onb where name = 'onboarding') and party = 'atasan' limit 1), true, 'Sudah dikenalkan')$$,
  'atasan menandai tugasnya'
);
select throws_ok(
  $$select public.set_checklist_task((select id from public.hr_checklist_tasks
    where checklist_id = (select id from uji_onb where name = 'onboarding') and party = 'hr' limit 1), true)$$,
  '42501', 'Tugas ini dikerjakan pihak lain.', 'atasan tidak bisa menandai tugas HR'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006204', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006204", "role": "authenticated"}', true);
select lives_ok(
  $$select public.set_checklist_task((select id from public.hr_checklist_tasks
    where checklist_id = (select id from uji_onb where name = 'onboarding') and party = 'karyawan' limit 1), true)$$,
  'karyawan baru menandai tugasnya sendiri'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006202', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006202", "role": "authenticated"}', true);
select is(
  (select max(public.set_checklist_task(t.id, true)::text) from public.hr_checklist_tasks t
   where t.checklist_id = (select id from uji_onb where name = 'onboarding') and t.done_at is null),
  'selesai', 'onboarding selesai setelah semua tugas ditandai'
);
select throws_ok(
  $$select public.delete_checklist_template((select id from public.hr_checklist_templates where system_key = 'aset_kembali'))$$,
  '22023', 'Tugas ini wajib dan selesai otomatis, jadi tidak bisa dihapus.', 'tugas otomatis tidak bisa dihapus'
);
select throws_ok(
  $$select public.start_offboarding('00000000-0000-4000-8000-000000006201', 'resign', (now() at time zone 'Asia/Jakarta')::date)$$,
  '42501', 'Akun Direktur Utama tidak bisa di-offboarding.', 'Direktur Utama tidak bisa di-offboarding'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006203', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006203", "role": "authenticated"}', true);
insert into uji_onb values ('aset', (public.save_asset('Laptop onboarding', 'laptop', current_date - 10, 9000000, 36) ->> 'id')::uuid);
insert into uji_onb values ('serah', (public.assign_asset(
  (select id from uji_onb where name = 'aset'), '00000000-0000-4000-8000-000000006204', 'baik') ->> 'id')::uuid);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006202', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006202", "role": "authenticated"}', true);
insert into uji_onb values ('offboarding', public.start_offboarding(
  '00000000-0000-4000-8000-000000006204', 'resign', (now() at time zone 'Asia/Jakarta')::date, 'Pindah kota'));
select throws_ok(
  $$select public.start_offboarding('00000000-0000-4000-8000-000000006204', 'resign', (now() at time zone 'Asia/Jakarta')::date)$$,
  '23505', 'Offboarding karyawan ini sudah berjalan.', 'offboarding tidak bisa dimulai dua kali'
);
select is(
  (select done_at is null from public.hr_checklist_tasks
   where checklist_id = (select id from uji_onb where name = 'offboarding') and system_key = 'aset_kembali'),
  true, 'pengembalian aset belum selesai selama aset dipegang'
);
select throws_ok(
  $$select public.set_checklist_task((select id from public.hr_checklist_tasks
    where checklist_id = (select id from uji_onb where name = 'offboarding') and system_key = 'aset_kembali'), true)$$,
  '22023', 'Tugas ini selesai otomatis setelah semua aset diterima kembali.', 'pengembalian aset tidak bisa dicentang manual'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006203', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006203", "role": "authenticated"}', true);
do $$ begin perform public.return_asset((select id from uji_onb where name = 'serah'), 'baik'); end $$;
select isnt(
  (select done_at from public.hr_checklist_tasks
   where checklist_id = (select id from uji_onb where name = 'offboarding') and system_key = 'aset_kembali'),
  null, 'pengembalian aset selesai otomatis setelah aset diterima'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006204', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006204", "role": "authenticated"}', true);
select is(
  public.save_exit_interview((select id from uji_onb where name = 'offboarding'), 'lokasi', 4, true, 'Tim solid')::text,
  'berjalan', 'exit interview diisi karyawan'
);
select is(
  (select count(*)::int from public.exit_interviews where checklist_id = (select id from uji_onb where name = 'offboarding')),
  1, 'karyawan membaca exit interview miliknya'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006202', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006202", "role": "authenticated"}', true);
select is(
  (select max(public.set_checklist_task(t.id, true)::text) from public.hr_checklist_tasks t
   where t.checklist_id = (select id from uji_onb where name = 'offboarding') and t.done_at is null),
  'berjalan', 'offboarding menunggu hari kerja terakhir lewat'
);

reset role;
select is(
  (select is_active from public.profiles where id = '00000000-0000-4000-8000-000000006204'),
  true, 'akun tetap aktif sampai hari kerja terakhir'
);
update public.hr_checklists set last_day = last_day - 1 where id = (select id from uji_onb where name = 'offboarding');
select ok(public.offboarding_sweep() >= 1, 'sweep menutup offboarding yang sudah lewat');
select is(
  (select is_active from public.profiles where id = '00000000-0000-4000-8000-000000006204'),
  false, 'akun dinonaktifkan otomatis setelah hari kerja terakhir'
);

select * from finish();
rollback;
