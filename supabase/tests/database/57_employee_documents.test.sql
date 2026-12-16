begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000005701', 'dok-a@kis.test'),
  ('00000000-0000-4000-8000-000000005702', 'dok-b@kis.test'),
  ('00000000-0000-4000-8000-000000005703', 'dok-hr@kis.test'),
  ('00000000-0000-4000-8000-000000005704', 'dok-owner@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000005701', 'marketing'),
  ('00000000-0000-4000-8000-000000005702', 'marketing'),
  ('00000000-0000-4000-8000-000000005703', 'hr_staff'),
  ('00000000-0000-4000-8000-000000005704', 'owner');
insert into storage.objects (bucket_id, name) values
  ('employee-documents', '00000000-0000-4000-8000-000000005701/ktp.jpg'),
  ('employee-documents', '00000000-0000-4000-8000-000000005701/sim.jpg'),
  ('employee-documents', '00000000-0000-4000-8000-000000005702/kk.pdf');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005701', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005701", "role": "authenticated"}', true);

select lives_ok(
  $$select public.add_employee_document(
    '00000000-0000-4000-8000-000000005701', 'ktp', '00000000-0000-4000-8000-000000005701/ktp.jpg',
    'image/jpeg', 2048, null, '3275010101900001')$$,
  'karyawan mengunggah dokumen sendiri'
);
select throws_ok(
  $$select public.add_employee_document(
    '00000000-0000-4000-8000-000000005702', 'kk', '00000000-0000-4000-8000-000000005702/kk.pdf',
    'application/pdf', 2048)$$,
  '42501', null, 'karyawan tidak bisa mengunggah dokumen orang lain'
);
select throws_ok(
  $$select public.add_employee_document(
    '00000000-0000-4000-8000-000000005701', 'sim', '00000000-0000-4000-8000-000000005702/kk.pdf',
    'application/pdf', 2048)$$,
  '22023', null, 'berkas harus berada di folder pemilik dokumen'
);
select throws_ok(
  $$select public.add_employee_document(
    '00000000-0000-4000-8000-000000005701', 'lainnya', '00000000-0000-4000-8000-000000005701/sim.jpg',
    'image/jpeg', 2048)$$,
  '22023', null, 'jenis lainnya wajib punya nama'
);
select throws_ok(
  $$select public.add_employee_document(
    '00000000-0000-4000-8000-000000005701', 'sim', '00000000-0000-4000-8000-000000005701/tidak-ada.jpg',
    'image/jpeg', 2048)$$,
  '22023', null, 'berkas yang belum diunggah ditolak'
);
select is(
  (select count(*)::integer from public.employee_documents),
  1, 'karyawan melihat dokumennya sendiri'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005702', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005702", "role": "authenticated"}', true);
select is(
  (select count(*)::integer from public.employee_documents),
  0, 'karyawan lain tidak melihat dokumen'
);
select throws_ok(
  $$select public.remove_employee_document(
    (select id from public.employee_documents limit 1))$$,
  '42501', null, 'karyawan lain tidak bisa menghapus dokumen'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005703', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005703", "role": "authenticated"}', true);
select lives_ok(
  $$select public.add_employee_document(
    '00000000-0000-4000-8000-000000005701', 'sim', '00000000-0000-4000-8000-000000005701/sim.jpg',
    'image/jpeg', 2048, null, null, null, ((now() at time zone 'Asia/Jakarta')::date + 7))$$,
  'HR mengunggah dokumen karyawan dengan masa berlaku'
);
select is(
  (select count(*)::integer from public.employee_documents where user_id = '00000000-0000-4000-8000-000000005701'),
  2, 'HR melihat dokumen karyawan'
);

reset role;
select cmp_ok(public.employee_document_reminders(), '>=', 2, 'pengingat dokumen terkirim');
select is(
  (select count(*)::integer from public.notifications
   where kind = 'dokumen_karyawan_berakhir'
     and user_id in ('00000000-0000-4000-8000-000000005701', '00000000-0000-4000-8000-000000005704')),
  2, 'karyawan dan owner menerima pengingat dokumen'
);

select * from finish();
rollback;
