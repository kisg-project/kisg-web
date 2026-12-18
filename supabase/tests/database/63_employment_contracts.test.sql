begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000006301', 'pk-owner@kis.test'),
  ('00000000-0000-4000-8000-000000006302', 'pk-hr@kis.test'),
  ('00000000-0000-4000-8000-000000006303', 'pk-karyawan@kis.test'),
  ('00000000-0000-4000-8000-000000006304', 'pk-lain@kis.test'),
  ('00000000-0000-4000-8000-000000006305', 'pk-fin@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000006301', 'owner'),
  ('00000000-0000-4000-8000-000000006302', 'hr_manager'),
  ('00000000-0000-4000-8000-000000006303', 'marketing'),
  ('00000000-0000-4000-8000-000000006304', 'marketing'),
  ('00000000-0000-4000-8000-000000006305', 'finance');
update public.profiles set full_name = 'Karyawan Kontrak' where id = '00000000-0000-4000-8000-000000006303';

create temporary table uji_pk (name text primary key, id uuid) on commit drop;
grant all on uji_pk to authenticated;

select is(
  (select count(*)::int from public.employment_contract_templates),
  5, 'template kontrak tersedia untuk lima status kerja'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006304', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006304", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_employment_contract('00000000-0000-4000-8000-000000006303', 'kontrak', 'Marketing', current_date, 5000000, null, null, current_date + 180)$$,
  '42501', null, 'karyawan biasa tidak bisa membuat kontrak'
);
select throws_ok(
  $$select public.save_contract_template('kontrak', 'Template liar', '[{"title": "Pasal", "body": "Isi pasal yang cukup panjang."}]'::jsonb)$$,
  '42501', null, 'karyawan biasa tidak bisa mengubah template kontrak'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006302', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006302", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_employment_contract('00000000-0000-4000-8000-000000006303', 'percobaan', 'Marketing', current_date, 5000000, null, null, current_date + 120)$$,
  '22023', 'Masa percobaan paling lama 3 bulan.', 'masa percobaan lebih dari 3 bulan ditolak'
);
select throws_ok(
  $$select public.save_employment_contract('00000000-0000-4000-8000-000000006303', 'kontrak', 'Marketing', current_date, 5000000)$$,
  '22023', 'Isi tanggal berakhir untuk status ini.', 'kontrak waktu tertentu wajib punya tanggal berakhir'
);
select throws_ok(
  $$select public.save_employment_contract('00000000-0000-4000-8000-000000006302', 'kontrak', 'HR', current_date, 5000000, null, null, current_date + 180)$$,
  '42501', null, 'HR tidak bisa membuat kontraknya sendiri'
);
select throws_ok(
  $$select public.save_employment_contract('00000000-0000-4000-8000-000000006301', 'tetap', 'Direktur', current_date, 5000000)$$,
  '22023', 'Karyawan tidak ditemukan.', 'Direktur Utama tidak dibuatkan kontrak'
);
insert into uji_pk values ('pertama', public.save_employment_contract(
  '00000000-0000-4000-8000-000000006303', 'kontrak', 'Marketing Executive', current_date, 5000000,
  null, 'Kantor Bekasi', current_date + 180, 750000, 'Target penjualan dibahas setiap bulan.'
));
select alike(
  (select number from public.employment_contracts where id = (select id from uji_pk where name = 'pertama')),
  'PK-____-0%', 'nomor kontrak dibuat otomatis'
);
select ok(
  (select clauses = (select t.clauses from public.employment_contract_templates t where t.employment_status = 'kontrak')
   from public.employment_contracts where id = (select id from uji_pk where name = 'pertama')),
  'pasal kontrak disalin dari template'
);
select throws_ok(
  $$select public.save_employment_contract('00000000-0000-4000-8000-000000006303', 'tetap', 'Marketing', current_date, 5000000)$$,
  '22023', 'Karyawan ini masih punya kontrak yang sedang diproses.', 'satu karyawan satu kontrak dalam proses'
);
select is(
  public.submit_employment_contract((select id from uji_pk where name = 'pertama')),
  'menunggu', 'HR mengajukan kontrak'
);
select is(
  (select assignee_ids from public.approval_tasks
   where doc_type = 'kontrak_kerja' and doc_id = (select id from uji_pk where name = 'pertama') and status = 'menunggu'),
  array['00000000-0000-4000-8000-000000006301']::uuid[], 'kontrak menunggu persetujuan Direktur Utama'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006303', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006303", "role": "authenticated"}', true);
select is(
  (select count(*)::int from public.employment_contracts where id = (select id from uji_pk where name = 'pertama')),
  0, 'karyawan belum melihat kontrak sebelum disetujui'
);

reset role;
select throws_ok(
  $$select public.decide_employment_contract('00000000-0000-4000-8000-000000006303', (select id from uji_pk where name = 'pertama'), 'disetujui')$$,
  '42501', null, 'karyawan tidak bisa menyetujui kontraknya sendiri'
);
select ok(
  (public.decide_employment_contract('00000000-0000-4000-8000-000000006301', (select id from uji_pk where name = 'pertama'), 'disetujui') ->> 'final')::boolean,
  'Direktur Utama menyetujui kontrak'
);
select throws_ok(
  $$select public.sign_employment_contract('00000000-0000-4000-8000-000000006304', (select id from uji_pk where name = 'pertama'))$$,
  '22023', 'Kontrak tidak ditemukan.', 'karyawan lain tidak bisa menandatangani'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006303', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006303", "role": "authenticated"}', true);
select is(
  (select status::text from public.employment_contracts where id = (select id from uji_pk where name = 'pertama')),
  'disetujui', 'karyawan melihat kontrak yang menunggu tanda tangannya'
);
select is(
  (select company_stamp ->> 'signer_role' from public.employment_contract_details(array[(select id from uji_pk where name = 'pertama')])),
  'owner', 'cap perusahaan tampil di detail kontrak'
);

reset role;
select ok(
  public.sign_employment_contract('00000000-0000-4000-8000-000000006303', (select id from uji_pk where name = 'pertama')) ? 'verify_code',
  'karyawan menandatangani kontrak'
);
insert into storage.objects (bucket_id, name)
values ('employee-documents', '00000000-0000-4000-8000-000000006303/kontrak-uji.pdf');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006302', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006302", "role": "authenticated"}', true);
select throws_ok(
  $$select public.seal_employment_contract((select id from uji_pk where name = 'pertama'), '00000000-0000-4000-8000-000000006303/kontrak-uji.pdf', 'application/pdf', 1000, 'abc')$$,
  '22023', 'Isi nomor seri meterai.', 'nomor seri meterai wajib'
);
select is(
  public.seal_employment_contract((select id from uji_pk where name = 'pertama'), '00000000-0000-4000-8000-000000006303/kontrak-uji.pdf', 'application/pdf', 1000, 'meterai-uji-001'),
  'berlaku', 'kontrak bermeterai yang mulai hari ini langsung berlaku'
);
select results_eq(
  $$select employment_status::text, ends_on from public.employee_profiles where user_id = '00000000-0000-4000-8000-000000006303'$$,
  $$values ('kontrak'::text, current_date + 180)$$,
  'status kerja dan tanggal berakhir karyawan mengikuti kontrak'
);
select is(
  (select kind::text || ':' || document_number from public.employee_documents
   where user_id = '00000000-0000-4000-8000-000000006303' and kind = 'kontrak_kerja'),
  'kontrak_kerja:' || (select number from public.employment_contracts where id = (select id from uji_pk where name = 'pertama')),
  'scan kontrak masuk ke dokumen karyawan'
);

reset role;
select ok(
  (select (public.verify_approval(s.verify_code) ->> 'matches')::boolean
   from public.approval_stamps s where s.id = (select employee_stamp_id from public.employment_contracts where id = (select id from uji_pk where name = 'pertama'))),
  'tanda tangan karyawan bisa diverifikasi'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006305', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006305", "role": "authenticated"}', true);
select is(
  (select base_salary from public.employment_contracts where id = (select id from uji_pk where name = 'pertama')),
  5000000::bigint, 'keuangan membaca gaji dari kontrak'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006302', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006302", "role": "authenticated"}', true);
insert into uji_pk values ('kedua', public.save_employment_contract(
  '00000000-0000-4000-8000-000000006303', 'tetap', 'Marketing Executive', current_date + 181, 6000000
));
reset role;
update public.employment_contracts
set status = 'terjadwal', employee_stamp_id = (select employee_stamp_id from public.employment_contracts where id = (select id from uji_pk where name = 'pertama')),
    meterai_serial = 'meterai-uji-002',
    document_id = (select document_id from public.employment_contracts where id = (select id from uji_pk where name = 'pertama')),
    starts_on = current_date
where id = (select id from uji_pk where name = 'kedua');
select is(public.apply_due_employment_contracts(), 1, 'kontrak terjadwal berlaku saat tanggal mulai tiba');
select results_eq(
  $$select status::text from public.employment_contracts where user_id = '00000000-0000-4000-8000-000000006303' order by number$$,
  $$values ('diganti'::text), ('berlaku'::text)$$,
  'kontrak lama menjadi riwayat saat kontrak baru berlaku'
);

select * from finish();
rollback;
