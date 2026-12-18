begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000006701', 'srt-hr@kis.test'),
  ('00000000-0000-4000-8000-000000006702', 'srt-pengawas@kis.test'),
  ('00000000-0000-4000-8000-000000006703', 'srt-atasan@kis.test'),
  ('00000000-0000-4000-8000-000000006704', 'srt-lain@kis.test');
insert into public.user_roles (user_id, role, is_primary) values
  ('00000000-0000-4000-8000-000000006701', 'hr_manager', true),
  ('00000000-0000-4000-8000-000000006702', 'site_supervisor', true),
  ('00000000-0000-4000-8000-000000006703', 'site_manager', true),
  ('00000000-0000-4000-8000-000000006704', 'marketing', true);
update public.profiles set activated_at = now(), full_name = 'Pengawas Sertifikat'
where id = '00000000-0000-4000-8000-000000006702';
update public.profiles set activated_at = now()
where id in ('00000000-0000-4000-8000-000000006701', '00000000-0000-4000-8000-000000006703');
update public.employee_profiles set manager_id = '00000000-0000-4000-8000-000000006703'
where user_id = '00000000-0000-4000-8000-000000006702';
insert into storage.objects (bucket_id, name) values
  ('employee-documents', '00000000-0000-4000-8000-000000006702/k3-lama.pdf'),
  ('employee-documents', '00000000-0000-4000-8000-000000006702/k3-baru.pdf'),
  ('employee-documents', '00000000-0000-4000-8000-000000006702/ktp.jpg');

create temporary table uji_srt (name text primary key, id uuid) on commit drop;
grant all on uji_srt to authenticated;
insert into uji_srt values ('jabatan', (
  select id from public.positions where default_role = 'site_supervisor' order by sort_order, id limit 1
));
insert into public.position_holders (position_id, user_id)
select (select id from uji_srt where name = 'jabatan'), '00000000-0000-4000-8000-000000006702'
where not exists (
  select 1 from public.position_holders
  where user_id = '00000000-0000-4000-8000-000000006702'
    and position_id = (select id from uji_srt where name = 'jabatan') and ended_at is null
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006702', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006702", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_certificate_type('Sertifikat K3 Umum')$$,
  '42501', null, 'karyawan biasa tidak bisa membuat jenis sertifikat'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006701', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006701", "role": "authenticated"}', true);
insert into uji_srt values ('k3', public.save_certificate_type('Sertifikat K3 Umum', 'Kemnaker', 36));
select throws_ok(
  $$select public.save_certificate_type('sertifikat k3 umum')$$,
  '23505', 'Nama sertifikat sudah dipakai.', 'nama jenis sertifikat unik tanpa melihat huruf besar'
);
select lives_ok(
  $$select public.set_position_certificates((select id from uji_srt where name = 'jabatan'), array[(select id from uji_srt where name = 'k3')])$$,
  'HR mengatur sertifikat wajib untuk jabatan'
);
select is(
  (select count(*)::int from public.position_certificates where position_id = (select id from uji_srt where name = 'jabatan')),
  1, 'satu sertifikat wajib tersimpan'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006702', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006702", "role": "authenticated"}', true);
select results_eq(
  $$select status from public.certificate_compliance('00000000-0000-4000-8000-000000006702')$$,
  $$values ('belum_ada'::text)$$,
  'karyawan tanpa sertifikat wajib ditandai belum ada'
);
select throws_ok(
  $$select public.add_employee_certificate('00000000-0000-4000-8000-000000006702', (select id from uji_srt where name = 'k3'), '00000000-0000-4000-8000-000000006702/k3-lama.pdf', 'application/pdf', 1000)$$,
  '22023', 'Isi tanggal terbit atau tanggal berlaku sertifikat.', 'sertifikat bermasa berlaku butuh tanggal'
);
insert into uji_srt values ('lama', public.add_employee_certificate(
  '00000000-0000-4000-8000-000000006702', (select id from uji_srt where name = 'k3'),
  '00000000-0000-4000-8000-000000006702/k3-lama.pdf', 'application/pdf', 1000, 'K3-001',
  date '2025-01-10'
));
select results_eq(
  $$select kind::text, expires_on from public.employee_documents where id = (select id from uji_srt where name = 'lama')$$,
  $$values ('sertifikat'::text, date '2028-01-09')$$,
  'tanggal berlaku dihitung dari tanggal terbit dan masa berlaku jenis'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006703', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006703", "role": "authenticated"}', true);
select results_eq(
  $$select user_id, status from public.certificate_compliance()$$,
  $$values ('00000000-0000-4000-8000-000000006702'::uuid, 'berlaku'::text)$$,
  'atasan langsung melihat sertifikat wajib bawahannya'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006704', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006704", "role": "authenticated"}', true);
select is(
  (select count(*)::int from public.certificate_compliance('00000000-0000-4000-8000-000000006702')),
  0, 'rekan kerja tidak melihat sertifikat karyawan lain'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006701', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006701", "role": "authenticated"}', true);
select lives_ok(
  $$select public.update_employee_certificate((select id from uji_srt where name = 'lama'), (select id from uji_srt where name = 'k3'), 'K3-001', date '2025-01-10', (now() at time zone 'Asia/Jakarta')::date + 10)$$,
  'HR mengubah tanggal berlaku sertifikat'
);
select results_eq(
  $$select status from public.certificate_compliance('00000000-0000-4000-8000-000000006702')$$,
  $$values ('segera_habis'::text)$$,
  'sertifikat yang habis dalam 60 hari ditandai segera habis'
);
insert into uji_srt values ('ktp', public.add_employee_document(
  '00000000-0000-4000-8000-000000006702', 'ktp', '00000000-0000-4000-8000-000000006702/ktp.jpg', 'image/jpeg', 1000
));
select throws_ok(
  $$select public.update_employee_certificate((select id from uji_srt where name = 'ktp'), (select id from uji_srt where name = 'k3'))$$,
  '22023', 'Dokumen ini bukan sertifikat.', 'dokumen selain sertifikat tidak bisa diberi jenis sertifikat'
);

reset role;
select is(
  public.certificate_reminders(), 3,
  'pengingat dikirim ke karyawan, atasan, dan HR'
);
select results_eq(
  $$select dedupe_key from public.notifications where user_id = '00000000-0000-4000-8000-000000006702' and kind = 'sertifikat_berakhir'$$,
  $$values ('sertifikat:' || (select id from uji_srt where name = 'lama') || ':14')$$,
  'pengingat 14 hari tercatat sekali per sertifikat'
);
select is(public.certificate_reminders(), 0, 'pengingat tidak dikirim dua kali');
select is(
  (public.employee_document_reminders() >= 0
    and not exists (
      select 1 from public.notifications
      where kind = 'dokumen_karyawan_berakhir'
        and dedupe_key like 'dokumen:' || (select id from uji_srt where name = 'lama') || ':%'
    )),
  true, 'sertifikat tidak ikut pengingat dokumen umum'
);
select throws_ok(
  $$update public.employee_documents set certificate_type_id = (select id from uji_srt where name = 'k3') where id = (select id from uji_srt where name = 'ktp')$$,
  '23514', null, 'jenis sertifikat hanya untuk dokumen sertifikat'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006702', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006702", "role": "authenticated"}', true);
insert into uji_srt values ('baru', public.add_employee_certificate(
  '00000000-0000-4000-8000-000000006702', (select id from uji_srt where name = 'k3'),
  '00000000-0000-4000-8000-000000006702/k3-baru.pdf', 'application/pdf', 1000, 'K3-002',
  (now() at time zone 'Asia/Jakarta')::date
));
select results_eq(
  $$select document_id, status from public.certificate_compliance('00000000-0000-4000-8000-000000006702')$$,
  $$values ((select id from uji_srt where name = 'baru'), 'berlaku'::text)$$,
  'sertifikat terbaru menggantikan yang hampir habis'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006701', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006701", "role": "authenticated"}', true);
select lives_ok(
  $$select public.remove_certificate_type((select id from uji_srt where name = 'k3'))$$,
  'HR menghapus jenis sertifikat'
);
select is(
  (select count(*)::int from public.certificate_compliance('00000000-0000-4000-8000-000000006702')),
  0, 'jenis yang dihapus tidak lagi diwajibkan'
);

select * from finish();
rollback;
