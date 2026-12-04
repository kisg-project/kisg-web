begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000001801', 'tolak-lead@kis.test'),
  ('00000000-0000-4000-8000-000000001802', 'cuti-lead@kis.test'),
  ('00000000-0000-4000-8000-000000001803', 'bobot-lead@kis.test'),
  ('00000000-0000-4000-8000-000000001804', 'kuota-lead@kis.test'),
  ('00000000-0000-4000-8000-000000001805', 'manajer-lead@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000001801', 'marketing'),
  ('00000000-0000-4000-8000-000000001802', 'marketing'),
  ('00000000-0000-4000-8000-000000001803', 'marketing'),
  ('00000000-0000-4000-8000-000000001804', 'marketing'),
  ('00000000-0000-4000-8000-000000001805', 'marketing_manager');

insert into public.work_schedules (scope, user_id, start_time, end_time, workdays, late_tolerance_min)
select 'karyawan', u, '00:00', '23:59:59', '{1,2,3,4,5,6,7}', 0
from unnest(array[
  '00000000-0000-4000-8000-000000001801'::uuid,
  '00000000-0000-4000-8000-000000001802'::uuid,
  '00000000-0000-4000-8000-000000001803'::uuid,
  '00000000-0000-4000-8000-000000001804'::uuid
]) as u;
insert into public.attendance_records (user_id, work_date, clock_in_at, clock_in_lat, clock_in_lng, clock_in_photo_path)
select u, private.today_wib(), now(), -6.2, 107.0, 'uji.webp'
from unnest(array[
  '00000000-0000-4000-8000-000000001801'::uuid,
  '00000000-0000-4000-8000-000000001802'::uuid,
  '00000000-0000-4000-8000-000000001803'::uuid,
  '00000000-0000-4000-8000-000000001804'::uuid
]) as u;

insert into public.crm_marketing_settings (user_id, accepts_leads, weight, daily_quota) values
  ('00000000-0000-4000-8000-000000001801', false, 1, null),
  ('00000000-0000-4000-8000-000000001803', true, 2, null),
  ('00000000-0000-4000-8000-000000001804', true, 1, 1);
insert into public.approval_delegations (user_id, starts_on, ends_on) values
  ('00000000-0000-4000-8000-000000001802', private.today_wib(), private.today_wib());

insert into public.leads (id, full_name, phone, source_kind) values
  ('00000000-0000-4000-8000-000000001811', 'Lead bobot satu', '+6281200001811', 'website');
insert into public.leads (id, full_name, phone, source_kind) values
  ('00000000-0000-4000-8000-000000001812', 'Lead bobot dua', '+6281200001812', 'website');
insert into public.leads (id, full_name, phone, source_kind) values
  ('00000000-0000-4000-8000-000000001813', 'Lead kuota', '+6281200001813', 'website');

select is(
  (select owner_id from public.leads where id = '00000000-0000-4000-8000-000000001811'),
  '00000000-0000-4000-8000-000000001803'::uuid,
  'lead pertama ke marketing yang menerima lead'
);
select is(
  (select owner_id from public.leads where id = '00000000-0000-4000-8000-000000001812'),
  '00000000-0000-4000-8000-000000001804'::uuid,
  'lead kedua ke marketing dengan beban terendah'
);
select is(
  (select owner_id from public.leads where id = '00000000-0000-4000-8000-000000001813'),
  '00000000-0000-4000-8000-000000001803'::uuid,
  'kuota harian penuh: lead ke marketing lain'
);
select is(
  (select count(*)::integer from public.leads
   where owner_id in ('00000000-0000-4000-8000-000000001801', '00000000-0000-4000-8000-000000001802')),
  0,
  'marketing yang menolak lead atau tidak di kantor tidak ikut giliran'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000001801", "role": "authenticated"}', true);
select lives_ok(
  $$select public.set_marketing_distribution('00000000-0000-4000-8000-000000001801', true, 5::smallint, 3::smallint)$$,
  'marketing menyalakan sendiri terima lead'
);
select results_eq(
  $$select accepts_leads, weight::integer, daily_quota::integer from public.crm_marketing_settings
    where user_id = '00000000-0000-4000-8000-000000001801'$$,
  $$values (true, 1, null::integer)$$,
  'bobot dan kuota hanya diatur manajer'
);
select is(
  (select count(*)::integer from public.crm_marketing_settings),
  1,
  'marketing hanya melihat pengaturannya sendiri'
);
select throws_ok(
  $$select public.set_marketing_distribution('00000000-0000-4000-8000-000000001803', false)$$,
  '42501', null, 'marketing tidak bisa mengatur marketing lain'
);

select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000001805", "role": "authenticated"}', true);
select lives_ok(
  $$select public.set_marketing_distribution('00000000-0000-4000-8000-000000001803', true, 3::smallint, 10::smallint)$$,
  'manajer mengatur bobot dan kuota'
);
select results_eq(
  $$select weight::integer, daily_quota::integer from public.crm_marketing_settings
    where user_id = '00000000-0000-4000-8000-000000001803'$$,
  $$values (3, 10)$$,
  'bobot dan kuota tersimpan'
);
select is(
  (select count(*)::integer from public.crm_marketing_settings),
  3,
  'manajer melihat semua pengaturan'
);
select throws_ok(
  $$select public.set_marketing_distribution('00000000-0000-4000-8000-000000001805', true)$$,
  '22023', null, 'hanya akun marketing aktif yang diatur'
);
reset role;

select * from finish();
rollback;
