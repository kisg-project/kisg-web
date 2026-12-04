begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000002601', 'owner-agen@kis.test'),
  ('00000000-0000-4000-8000-000000002602', 'agen-a@kis.test'),
  ('00000000-0000-4000-8000-000000002603', 'agen-b@kis.test'),
  ('00000000-0000-4000-8000-000000002604', 'marketing-agen@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000002601', 'owner'),
  ('00000000-0000-4000-8000-000000002602', 'agen'),
  ('00000000-0000-4000-8000-000000002603', 'agen'),
  ('00000000-0000-4000-8000-000000002604', 'marketing');
insert into public.agents (id, kind, name, phone, email, user_id) values
  ('00000000-0000-4000-8000-000000002611', 'perorangan', 'Agen A', '081200002601', 'agen-a@kis.test', '00000000-0000-4000-8000-000000002602'),
  ('00000000-0000-4000-8000-000000002612', 'perorangan', 'Agen B', '081200002602', 'agen-b@kis.test', '00000000-0000-4000-8000-000000002603');
insert into public.agent_finance (agent_id, account_number, bank_name, account_name) values
  ('00000000-0000-4000-8000-000000002611', '1234567890', 'BSN', 'Agen A'),
  ('00000000-0000-4000-8000-000000002612', '9876543210', 'BSN', 'Agen B');

select is(public.agent_portal_enabled(), false, 'portal agen nonaktif secara bawaan');
select is(
  (select phone from public.agents where id = '00000000-0000-4000-8000-000000002611'),
  '+6281200002601', 'nomor HP agen dinormalisasi ke E.164'
);
select matches(
  (select code from public.agents where id = '00000000-0000-4000-8000-000000002611'),
  '^AGN-\d{4}$', 'kode agen dibuat otomatis'
);
select throws_ok(
  $$insert into public.user_roles (user_id, role, is_primary) values ('00000000-0000-4000-8000-000000002602', 'marketing', false)$$,
  '22023', 'Role Pengelola CMS dan Agen tidak bisa digabung dengan role lain.',
  'role agen tidak bisa digabung dengan role karyawan'
);
select ok(
  (select pg_get_constraintdef(oid) from pg_constraint where conname = 'positions_role_portal') like '%agen%',
  'jabatan tidak boleh memakai role agen'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002602', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002602", "role": "authenticated"}', true);
select is((select count(*)::int from public.agents), 1, 'agen hanya melihat datanya sendiri');
select is((select count(*)::int from public.agent_finance), 1, 'agen hanya melihat rekeningnya sendiri');
select is((select count(*)::int from public.positions), 0, 'agen bukan staf, tidak melihat struktur perusahaan');
select is((select count(*)::int from public.agent_settings), 0, 'agen tidak membaca pengaturan agen langsung');
select lives_ok(
  $$update public.agent_settings set enabled = true where id$$,
  'pembaruan pengaturan oleh agen tidak berefek'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002604', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002604", "role": "authenticated"}', true);
select is((select count(*)::int from public.agents), 0, 'marketing tidak melihat daftar agen');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002601', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002601", "role": "authenticated"}', true);
select is((select count(*)::int from public.agent_finance), 2, 'owner melihat semua rekening agen');
select lives_ok(
  $$update public.agent_settings set enabled = true, claim_days = 45 where id$$,
  'owner mengaktifkan portal agen'
);
reset role;
select is(public.agent_portal_enabled(), true, 'portal agen aktif setelah diaktifkan owner');

select * from finish();
rollback;
