begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000006801', 'plt-owner@kis.test'),
  ('00000000-0000-4000-8000-000000006802', 'plt-hr@kis.test'),
  ('00000000-0000-4000-8000-000000006803', 'plt-pengawas@kis.test'),
  ('00000000-0000-4000-8000-000000006804', 'plt-atasan@kis.test'),
  ('00000000-0000-4000-8000-000000006805', 'plt-marketing@kis.test'),
  ('00000000-0000-4000-8000-000000006806', 'plt-cms@kis.test');
insert into public.user_roles (user_id, role, is_primary) values
  ('00000000-0000-4000-8000-000000006801', 'owner', true),
  ('00000000-0000-4000-8000-000000006802', 'hr_manager', true),
  ('00000000-0000-4000-8000-000000006803', 'site_supervisor', true),
  ('00000000-0000-4000-8000-000000006804', 'site_manager', true),
  ('00000000-0000-4000-8000-000000006805', 'marketing', true),
  ('00000000-0000-4000-8000-000000006806', 'cms', true);
update public.profiles set activated_at = now()
where id in (
  '00000000-0000-4000-8000-000000006801', '00000000-0000-4000-8000-000000006802',
  '00000000-0000-4000-8000-000000006803', '00000000-0000-4000-8000-000000006804',
  '00000000-0000-4000-8000-000000006805', '00000000-0000-4000-8000-000000006806'
);
update public.profiles set full_name = 'Pengawas Pelatihan' where id = '00000000-0000-4000-8000-000000006803';
update public.employee_profiles set manager_id = '00000000-0000-4000-8000-000000006804'
where user_id = '00000000-0000-4000-8000-000000006803';
insert into storage.objects (bucket_id, name) values
  ('employee-documents', '00000000-0000-4000-8000-000000006803/k3-pelatihan.pdf');

create temporary table uji_plt (name text primary key, id uuid) on commit drop;
grant all on uji_plt to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006805', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006805", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_training_program('K3 dasar', 'eksternal', 'Lembaga K3', (now() at time zone 'Asia/Jakarta')::date + 7, (now() at time zone 'Asia/Jakarta')::date + 8)$$,
  '42501', null, 'karyawan biasa tidak bisa membuat program pelatihan'
);
select is(
  (select count(*)::int from public.training_candidates()), 0,
  'karyawan biasa tidak melihat kandidat peserta'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006802', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006802", "role": "authenticated"}', true);
insert into uji_plt values ('k3', public.save_certificate_type('Sertifikat K3 Pelatihan Uji', 'Kemnaker', 36));
select throws_ok(
  $$select public.save_training_program('K3 dasar', 'eksternal', 'Lembaga K3', (now() at time zone 'Asia/Jakarta')::date + 8, (now() at time zone 'Asia/Jakarta')::date + 7)$$,
  '22023', 'Tanggal selesai tidak boleh sebelum tanggal mulai.', 'tanggal selesai sebelum mulai ditolak'
);
insert into uji_plt values ('program', public.save_training_program(
  'K3 dasar pengawas', 'eksternal', 'Lembaga K3', (now() at time zone 'Asia/Jakarta')::date + 7,
  (now() at time zone 'Asia/Jakarta')::date + 8, 500000, 'Balai K3 Bekasi', null,
  (select id from uji_plt where name = 'k3')
));
select results_eq(
  $$select status::text, cost_per_person, certificate_type_id from public.training_programs where id = (select id from uji_plt where name = 'program')$$,
  $$values ('terjadwal'::text, 500000::bigint, (select id from uji_plt where name = 'k3'))$$,
  'HR membuat program terjadwal dengan biaya dan jenis sertifikat'
);
select is(
  (select count(*)::int from public.training_candidates()
   where user_id in ('00000000-0000-4000-8000-000000006803', '00000000-0000-4000-8000-000000006806')),
  1, 'kandidat peserta tidak memuat akun CMS'
);
select is(
  public.set_training_participants((select id from uji_plt where name = 'program'), array[
    '00000000-0000-4000-8000-000000006803', '00000000-0000-4000-8000-000000006805'
  ]::uuid[]),
  2, 'HR menambahkan dua peserta'
);
select is(
  public.set_training_participants((select id from uji_plt where name = 'program'), array[
    '00000000-0000-4000-8000-000000006803', '00000000-0000-4000-8000-000000006805'
  ]::uuid[]),
  0, 'peserta yang sama tidak ditambahkan dua kali'
);
insert into uji_plt values
  ('ikut_pengawas', (select id from public.training_participants where program_id = (select id from uji_plt where name = 'program') and user_id = '00000000-0000-4000-8000-000000006803')),
  ('ikut_marketing', (select id from public.training_participants where program_id = (select id from uji_plt where name = 'program') and user_id = '00000000-0000-4000-8000-000000006805'));

reset role;
select is(
  (select count(*)::int from public.notifications
   where user_id = '00000000-0000-4000-8000-000000006803' and kind = 'pelatihan_peserta'),
  1, 'peserta menerima satu notifikasi terdaftar'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006805', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006805", "role": "authenticated"}', true);
select results_eq(
  $$select (select count(*)::int from public.training_programs where id = (select id from uji_plt where name = 'program')),
      (select count(*)::int from public.training_participants where program_id = (select id from uji_plt where name = 'program'))$$,
  $$values (1, 1)$$,
  'peserta melihat program dan hanya baris pesertanya sendiri'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006804', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006804", "role": "authenticated"}', true);
select is(
  (select count(*)::int from public.training_participants where id = (select id from uji_plt where name = 'ikut_pengawas')),
  1, 'atasan melihat pelatihan bawahannya'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006802', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006802", "role": "authenticated"}', true);
select throws_ok(
  $$select public.record_training_result((select id from uji_plt where name = 'ikut_marketing'), 'tidak_hadir', 'lulus')$$,
  '22023', 'Hasil hanya untuk peserta yang hadir.', 'peserta tidak hadir tidak diberi hasil'
);
select throws_ok(
  $$select public.close_training_program((select id from uji_plt where name = 'program'), 'selesai')$$,
  '22023', 'Catat kehadiran semua peserta sebelum menutup pelatihan.', 'pelatihan tidak bisa ditutup sebelum kehadiran lengkap'
);
select lives_ok(
  $$select public.record_training_result((select id from uji_plt where name = 'ikut_pengawas'), 'hadir', 'lulus', 88.5, 'Aktif di praktik')$$,
  'HR mencatat peserta hadir dan lulus'
);
select lives_ok(
  $$select public.record_training_result((select id from uji_plt where name = 'ikut_marketing'), 'tidak_hadir')$$,
  'HR mencatat peserta tidak hadir'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006805', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006805", "role": "authenticated"}', true);
select throws_ok(
  $$select public.add_training_certificate((select id from uji_plt where name = 'ikut_marketing'), '00000000-0000-4000-8000-000000006805/x.pdf', 'application/pdf', 1000)$$,
  '22023', 'Sertifikat hanya untuk peserta yang hadir.', 'peserta tidak hadir tidak bisa mengunggah sertifikat'
);
select throws_ok(
  $$select public.add_training_certificate((select id from uji_plt where name = 'ikut_pengawas'), '00000000-0000-4000-8000-000000006803/k3-pelatihan.pdf', 'application/pdf', 1000)$$,
  '42501', null, 'peserta lain tidak bisa mengunggah sertifikat orang lain'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006803', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006803", "role": "authenticated"}', true);
insert into uji_plt values ('sertifikat', public.add_training_certificate(
  (select id from uji_plt where name = 'ikut_pengawas'),
  '00000000-0000-4000-8000-000000006803/k3-pelatihan.pdf', 'application/pdf', 1000, 'K3-PLT-01',
  (now() at time zone 'Asia/Jakarta')::date
));
select results_eq(
  $$select d.kind::text, d.certificate_type_id, p.certificate_document_id = d.id
    from public.employee_documents d
    join public.training_participants p on p.id = (select id from uji_plt where name = 'ikut_pengawas')
    where d.id = (select id from uji_plt where name = 'sertifikat')$$,
  $$values ('sertifikat'::text, (select id from uji_plt where name = 'k3'), true)$$,
  'peserta mengunggah sertifikat yang masuk ke berkas karyawan dengan jenisnya'
);
select throws_ok(
  $$select public.add_training_certificate((select id from uji_plt where name = 'ikut_pengawas'), '00000000-0000-4000-8000-000000006803/k3-pelatihan.pdf', 'application/pdf', 1000)$$,
  '22023', 'Sertifikat pelatihan ini sudah diunggah.', 'sertifikat pelatihan tidak diunggah dua kali'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006802', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006802", "role": "authenticated"}', true);
select throws_ok(
  $$select public.record_training_result((select id from uji_plt where name = 'ikut_pengawas'), 'tidak_hadir')$$,
  '22023', 'Peserta ini sudah punya sertifikat pelatihan.', 'kehadiran peserta bersertifikat tidak bisa dibatalkan'
);
select throws_ok(
  $$select public.set_training_participants((select id from uji_plt where name = 'program'), array['00000000-0000-4000-8000-000000006805']::uuid[])$$,
  '22023', 'Peserta yang sudah tercatat hadirnya tidak bisa dihapus.', 'peserta yang sudah dicatat tidak bisa dihapus'
);
select lives_ok(
  $$select public.close_training_program((select id from uji_plt where name = 'program'), 'selesai')$$,
  'HR menutup pelatihan setelah kehadiran lengkap'
);
select throws_ok(
  $$select public.set_training_participants((select id from uji_plt where name = 'program'), array[]::uuid[])$$,
  '22023', 'Pelatihan tidak ditemukan atau sudah ditutup.', 'peserta pelatihan yang sudah selesai terkunci'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006803', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006803", "role": "authenticated"}', true);
select throws_ok(
  $$select public.submit_training_request('Kursus AutoCAD', 'eksternal', 'Lembaga Kursus', (now() at time zone 'Asia/Jakarta')::date - 1, (now() at time zone 'Asia/Jakarta')::date, 'Untuk membaca gambar kerja')$$,
  '22023', 'Tanggal mulai tidak boleh sebelum hari ini.', 'pengajuan untuk tanggal lalu ditolak'
);
insert into uji_plt values ('gratis', public.submit_training_request(
  'Webinar keselamatan kerja', 'eksternal', 'Asosiasi K3', (now() at time zone 'Asia/Jakarta')::date + 3,
  (now() at time zone 'Asia/Jakarta')::date + 3, 'Menambah wawasan keselamatan di proyek'
));
insert into uji_plt values ('berbayar', public.submit_training_request(
  'Kursus AutoCAD', 'eksternal', 'Lembaga Kursus', (now() at time zone 'Asia/Jakarta')::date + 10,
  (now() at time zone 'Asia/Jakarta')::date + 12, 'Untuk membaca dan merevisi gambar kerja', 1500000
));
insert into uji_plt values ('batal', public.submit_training_request(
  'Seminar material', 'internal', 'Tim teknik', (now() at time zone 'Asia/Jakarta')::date + 5,
  (now() at time zone 'Asia/Jakarta')::date + 5, 'Mengenal material baru untuk proyek'
));
insert into uji_plt values ('tolak', public.submit_training_request(
  'Seminar pemasaran', 'eksternal', 'Lembaga Pemasaran', (now() at time zone 'Asia/Jakarta')::date + 5,
  (now() at time zone 'Asia/Jakarta')::date + 5, 'Ingin tahu cara pemasaran properti'
));
select results_eq(
  $$select number like 'PLT-____-%', status::text from public.training_requests where id = (select id from uji_plt where name = 'gratis')$$,
  $$values (true, 'menunggu'::text)$$,
  'pengajuan bernomor dan menunggu persetujuan'
);
select is(
  (select '00000000-0000-4000-8000-000000006804' = any (assignee_ids) from public.approval_tasks
   where doc_type = 'pelatihan' and doc_id = (select id from uji_plt where name = 'berbayar') and status = 'menunggu'),
  true, 'pengajuan menunggu persetujuan atasan langsung'
);
select lives_ok(
  $$select public.cancel_training_request((select id from uji_plt where name = 'batal'))$$,
  'pengaju membatalkan pengajuannya'
);
select throws_ok(
  $$select public.cancel_training_request((select id from uji_plt where name = 'batal'))$$,
  '22023', 'Pengajuan tidak ditemukan atau sudah diputuskan.', 'pengajuan yang sudah dibatalkan tidak bisa dibatalkan lagi'
);

reset role;
select throws_ok(
  $$select public.decide_training_request('00000000-0000-4000-8000-000000006805', (select id from uji_plt where name = 'gratis'), 'disetujui')$$,
  '42501', 'Pengajuan ini sedang menunggu penyetuju lain.', 'karyawan lain tidak bisa memutuskan pengajuan'
);
select is(
  public.decide_training_request('00000000-0000-4000-8000-000000006804', (select id from uji_plt where name = 'gratis'), 'disetujui') ->> 'status',
  'disetujui', 'pelatihan tanpa biaya cukup disetujui atasan'
);
select results_eq(
  $$select p.status::text, tp.user_id from public.training_programs p
    join public.training_participants tp on tp.program_id = p.id
    where p.request_id = (select id from uji_plt where name = 'gratis')$$,
  $$values ('terjadwal'::text, '00000000-0000-4000-8000-000000006803'::uuid)$$,
  'pengajuan yang disetujui menjadi program dengan pengaju sebagai peserta'
);
select is(
  public.decide_training_request('00000000-0000-4000-8000-000000006804', (select id from uji_plt where name = 'berbayar'), 'disetujui') ->> 'final',
  'false', 'pelatihan berbayar masih menunggu Direktur Utama setelah atasan setuju'
);
select is(
  public.decide_training_request('00000000-0000-4000-8000-000000006801', (select id from uji_plt where name = 'berbayar'), 'disetujui') ->> 'status',
  'disetujui', 'Direktur Utama menyetujui pelatihan berbayar'
);
select throws_ok(
  $$select public.decide_training_request('00000000-0000-4000-8000-000000006804', (select id from uji_plt where name = 'tolak'), 'ditolak')$$,
  '22023', 'Tulis alasan penolakan minimal 5 karakter.', 'penolakan wajib beralasan'
);
select results_eq(
  $$select public.decide_training_request('00000000-0000-4000-8000-000000006804', (select id from uji_plt where name = 'tolak'), 'ditolak', 'Belum relevan dengan tugas') ->> 'status',
      (select count(*)::int from public.training_programs where request_id = (select id from uji_plt where name = 'tolak'))$$,
  $$values ('ditolak'::text, 0)$$,
  'pengajuan ditolak tanpa membuat program'
);
select is(
  private.document_content('pelatihan', (select id from uji_plt where name = 'berbayar')) like '%Kursus AutoCAD%',
  true, 'isi pengajuan pelatihan ikut dicap'
);

select * from finish();
rollback;
