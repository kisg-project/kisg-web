begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000003401', 'marketing-berkas@kis.test'),
  ('00000000-0000-4000-8000-000000003402', 'marketing-lain-berkas@kis.test'),
  ('00000000-0000-4000-8000-000000003403', 'keuangan-berkas@kis.test'),
  ('00000000-0000-4000-8000-000000003404', 'manajer-berkas@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000003401', 'marketing'),
  ('00000000-0000-4000-8000-000000003402', 'marketing'),
  ('00000000-0000-4000-8000-000000003403', 'finance'),
  ('00000000-0000-4000-8000-000000003404', 'marketing_manager');
insert into public.leads (id, full_name, phone, source_kind, owner_id) values
  ('00000000-0000-4000-8000-000000003431', 'Pembeli Berkas', '081355550001', 'manual', '00000000-0000-4000-8000-000000003401'),
  ('00000000-0000-4000-8000-000000003432', 'Pembeli Berkas Ganda', '081355550002', 'manual', '00000000-0000-4000-8000-000000003401');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003401', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003401", "role": "authenticated"}', true);
select throws_ok(
  $$select public.add_customer_document('00000000-0000-4000-8000-000000003431', 'ktp', 'lain/ktp.webp', 'image/webp', 1000)$$,
  '22023', 'Berkas tidak dikenal. Unggah ulang.', 'path di luar folder lead ditolak'
);
select throws_ok(
  $$select public.add_customer_document('00000000-0000-4000-8000-000000003431', 'lainnya', '00000000-0000-4000-8000-000000003431/x.pdf', 'application/pdf', 1000)$$,
  '22023', 'Tulis nama berkas untuk jenis lainnya.', 'jenis lainnya wajib diberi nama'
);
select lives_ok(
  $$select public.add_customer_document('00000000-0000-4000-8000-000000003431', 'ktp', '00000000-0000-4000-8000-000000003431/ktp-1.webp', 'image/webp', 120000)$$,
  'pemilik lead mengunggah KTP'
);
select lives_ok(
  $$select public.add_customer_document('00000000-0000-4000-8000-000000003432', 'npwp', '00000000-0000-4000-8000-000000003432/npwp-1.pdf', 'application/pdf', 90000)$$,
  'pemilik lead mengunggah NPWP di lead ganda'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003402', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003402", "role": "authenticated"}', true);
select is((select count(*) from public.customer_documents)::int, 0, 'marketing lain tidak melihat berkas lead orang lain');
select throws_ok(
  $$select public.add_customer_document('00000000-0000-4000-8000-000000003431', 'kk', '00000000-0000-4000-8000-000000003431/kk-1.webp', 'image/webp', 1000)$$,
  '42501', null, 'marketing lain tidak bisa mengunggah ke lead orang lain'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003403', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003403", "role": "authenticated"}', true);
select is((select count(*) from public.customer_documents)::int, 2, 'keuangan melihat berkas konsumen');
select throws_ok(
  $$select public.review_customer_document((select id from public.customer_documents where kind = 'ktp'), false)$$,
  '22023', 'Tulis alasan penolakan.', 'tolak tanpa alasan ditolak'
);
select public.review_customer_document((select id from public.customer_documents where kind = 'ktp'), false, 'Foto buram');

reset role;
select is(
  (select count(*) from public.notifications where user_id = '00000000-0000-4000-8000-000000003401' and kind = 'berkas_konsumen_ditolak')::int,
  1, 'pengunggah mendapat notifikasi berkas ditolak'
);
select set_config('test.npwp', (select id::text from public.customer_documents where kind = 'npwp'), true);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003404', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003404", "role": "authenticated"}', true);
select public.review_customer_document(current_setting('test.npwp')::uuid, true);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003401', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003401", "role": "authenticated"}', true);
select throws_ok(
  $$select public.remove_customer_document((select id from public.customer_documents where kind = 'npwp'))$$,
  '42501', null, 'berkas valid hanya bisa dihapus manajer'
);
select public.remove_customer_document((select id from public.customer_documents where kind = 'ktp'));
select is((select count(*) from public.customer_documents where kind = 'ktp')::int, 0, 'berkas yang dihapus tidak tampil');

reset role;
update public.leads set merged_into_id = '00000000-0000-4000-8000-000000003431'
where id = '00000000-0000-4000-8000-000000003432';
select is(
  (select lead_id from public.customer_documents where kind = 'npwp'),
  '00000000-0000-4000-8000-000000003431'::uuid,
  'berkas ikut pindah saat lead digabung'
);

select * from finish();
rollback;