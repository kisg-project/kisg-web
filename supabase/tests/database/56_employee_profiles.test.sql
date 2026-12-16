begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000005601', 'karyawan-a@kis.test'),
  ('00000000-0000-4000-8000-000000005602', 'karyawan-b@kis.test'),
  ('00000000-0000-4000-8000-000000005603', 'hr@kis.test'),
  ('00000000-0000-4000-8000-000000005604', 'keuangan@kis.test'),
  ('00000000-0000-4000-8000-000000005605', 'owner-hr@kis.test'),
  ('00000000-0000-4000-8000-000000005606', 'cms-hr@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000005601', 'marketing'),
  ('00000000-0000-4000-8000-000000005602', 'marketing'),
  ('00000000-0000-4000-8000-000000005603', 'hr_staff'),
  ('00000000-0000-4000-8000-000000005604', 'finance'),
  ('00000000-0000-4000-8000-000000005605', 'owner'),
  ('00000000-0000-4000-8000-000000005606', 'cms');

select matches(
  (select nip from public.employee_profiles where user_id = '00000000-0000-4000-8000-000000005601'),
  '^KIS-[0-9]{4}-[0-9]{4}$', 'karyawan baru langsung mendapat NIP'
);
select cmp_ok(
  (select split_part(nip, '-', 3)::integer from public.employee_profiles where user_id = '00000000-0000-4000-8000-000000005602'),
  '>',
  (select split_part(nip, '-', 3)::integer from public.employee_profiles where user_id = '00000000-0000-4000-8000-000000005601'),
  'NIP berurutan'
);
select is(
  (select count(*)::integer from public.employee_profiles where user_id = '00000000-0000-4000-8000-000000005606'),
  0, 'akun CMS bukan karyawan'
);
select throws_ok(
  $$update public.employee_profiles set employment_status = 'kontrak' where user_id = '00000000-0000-4000-8000-000000005601'$$,
  '23514', null, 'kontrak wajib punya tanggal berakhir'
);
update public.employee_profiles set nip = 'KIS-1999-9999' where user_id = '00000000-0000-4000-8000-000000005601';
select isnt(
  (select nip from public.employee_profiles where user_id = '00000000-0000-4000-8000-000000005601'),
  'KIS-1999-9999', 'NIP tidak bisa diubah'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005601', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005601", "role": "authenticated"}', true);
select is(
  (select count(*)::integer from public.employee_profiles),
  1, 'karyawan hanya melihat profil kerjanya sendiri'
);
update public.employee_profiles set employment_status = 'harian' where user_id = '00000000-0000-4000-8000-000000005601';
select is(
  (select employment_status::text from public.employee_profiles where user_id = '00000000-0000-4000-8000-000000005601'),
  'tetap', 'karyawan tidak bisa mengubah status kerjanya'
);
insert into public.employee_personal (user_id, birth_place, gender)
values ('00000000-0000-4000-8000-000000005601', 'Bekasi', 'perempuan');
insert into public.employee_sensitive (user_id, nik, bank_account_number)
values ('00000000-0000-4000-8000-000000005601', '3275010101900001', '1234567890');
select throws_ok(
  $$insert into public.employee_sensitive (user_id, nik) values ('00000000-0000-4000-8000-000000005602', '3275010101900002')$$,
  '42501', null, 'karyawan tidak bisa mengisi data sensitif orang lain'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005602', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005602", "role": "authenticated"}', true);
select is(
  (select count(*)::integer from public.employee_personal),
  0, 'karyawan lain tidak melihat data pribadi'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005603', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005603", "role": "authenticated"}', true);
select is(
  (select birth_place from public.employee_personal where user_id = '00000000-0000-4000-8000-000000005601'),
  'Bekasi', 'HR melihat data pribadi'
);
select is(
  (select count(*)::integer from public.employee_sensitive),
  0, 'HR tidak melihat data sensitif'
);
update public.employee_profiles set employment_status = 'kontrak', ends_on = (now() at time zone 'Asia/Jakarta')::date + 10
where user_id = '00000000-0000-4000-8000-000000005601';

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005604', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005604", "role": "authenticated"}', true);
select is(
  (select nik from public.employee_sensitive where user_id = '00000000-0000-4000-8000-000000005601'),
  '3275010101900001', 'keuangan melihat data sensitif'
);

reset role;
select cmp_ok(public.employment_end_reminders(), '>=', 1, 'pengingat kontrak berakhir terkirim');
select is(
  (select count(*)::integer from public.notifications
   where user_id = '00000000-0000-4000-8000-000000005605' and kind = 'kontrak_karyawan_berakhir'
     and dedupe_key like 'kontrak:00000000-0000-4000-8000-000000005601:%'),
  1, 'owner menerima pengingat kontrak'
);

select * from finish();
rollback;
