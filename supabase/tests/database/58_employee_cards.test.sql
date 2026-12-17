begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000005801', 'kartu-a@kis.test'),
  ('00000000-0000-4000-8000-000000005802', 'kartu-b@kis.test'),
  ('00000000-0000-4000-8000-000000005803', 'kartu-hr@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000005801', 'marketing'),
  ('00000000-0000-4000-8000-000000005802', 'hr_staff'),
  ('00000000-0000-4000-8000-000000005803', 'hr_staff');
delete from public.position_holders
where user_id in ('00000000-0000-4000-8000-000000005801', '00000000-0000-4000-8000-000000005802');
insert into public.position_holders (position_id, user_id)
select id, '00000000-0000-4000-8000-000000005801' from public.positions where code in ('manajer_keuangan', 'marketing');
insert into public.position_holders (position_id, user_id)
select id, '00000000-0000-4000-8000-000000005802' from public.positions where code in ('staf_pajak', 'kasir');

create temporary table card_tokens on commit drop as
select user_id, card_token from public.employee_profiles
where user_id in ('00000000-0000-4000-8000-000000005801', '00000000-0000-4000-8000-000000005802');
grant select on card_tokens to anon, authenticated;

set local role anon;
select is(
  public.verify_employee_card((select card_token from card_tokens where user_id = '00000000-0000-4000-8000-000000005801')) #>> '{position,title}',
  'Marketing', 'jabatan utama mengikuti role utama, bukan jabatan rangkap'
);
select is(
  public.verify_employee_card((select card_token from card_tokens where user_id = '00000000-0000-4000-8000-000000005802')) #>> '{position,title}',
  'Kasir', 'tanpa jabatan yang cocok dengan role utama, dipilih jabatan pertama di struktur'
);
select is(
  (public.verify_employee_card((select card_token from card_tokens where user_id = '00000000-0000-4000-8000-000000005801')) ->> 'active')::boolean,
  true, 'kartu karyawan aktif berlaku'
);
select is(public.verify_employee_card(gen_random_uuid()), null, 'token asing tidak dikenali');
select throws_ok(
  $$select public.employee_card_avatar(gen_random_uuid())$$,
  '42501', null, 'foto kartu tidak bisa dibaca pengunjung langsung'
);
select throws_ok(
  $$select public.reissue_employee_card('00000000-0000-4000-8000-000000005801')$$,
  '42501', null, 'pengunjung tidak bisa menerbitkan ulang kartu'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005801', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005801", "role": "authenticated"}', true);
select throws_ok(
  $$select public.reissue_employee_card('00000000-0000-4000-8000-000000005801')$$,
  '42501', null, 'karyawan biasa tidak bisa menerbitkan ulang kartu'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005803', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005803", "role": "authenticated"}', true);
update public.employee_profiles set card_token = gen_random_uuid()
where user_id = '00000000-0000-4000-8000-000000005801';
select is(
  (select card_token from public.employee_profiles where user_id = '00000000-0000-4000-8000-000000005801'),
  (select card_token from card_tokens where user_id = '00000000-0000-4000-8000-000000005801'),
  'token kartu tidak bisa diubah langsung'
);
select isnt(
  public.reissue_employee_card('00000000-0000-4000-8000-000000005801'),
  (select card_token from card_tokens where user_id = '00000000-0000-4000-8000-000000005801'),
  'HR menerbitkan ulang kartu dengan token baru'
);
select is(
  public.verify_employee_card((select card_token from card_tokens where user_id = '00000000-0000-4000-8000-000000005801')),
  null, 'QR kartu lama tidak berlaku setelah terbit ulang'
);
select throws_ok(
  $$update public.employee_profiles set rfid_uid = 'bukan-hex' where user_id = '00000000-0000-4000-8000-000000005801'$$,
  '23514', null, 'UID RFID wajib heksadesimal'
);
update public.employee_profiles set rfid_uid = '04A1B2C3' where user_id = '00000000-0000-4000-8000-000000005801';
select throws_ok(
  $$update public.employee_profiles set rfid_uid = '04A1B2C3' where user_id = '00000000-0000-4000-8000-000000005802'$$,
  '23505', null, 'UID RFID tidak boleh dipakai dua kartu'
);

select * from finish();
rollback;