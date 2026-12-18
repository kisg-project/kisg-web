begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000006901', 'srt-owner@kis.test'),
  ('00000000-0000-4000-8000-000000006902', 'srt-hr@kis.test'),
  ('00000000-0000-4000-8000-000000006903', 'srt-karyawan@kis.test'),
  ('00000000-0000-4000-8000-000000006904', 'srt-keluar@kis.test'),
  ('00000000-0000-4000-8000-000000006905', 'srt-cms@kis.test'),
  ('00000000-0000-4000-8000-000000006906', 'srt-lain@kis.test');
insert into public.user_roles (user_id, role, is_primary) values
  ('00000000-0000-4000-8000-000000006901', 'owner', true),
  ('00000000-0000-4000-8000-000000006902', 'hr_manager', true),
  ('00000000-0000-4000-8000-000000006903', 'site_supervisor', true),
  ('00000000-0000-4000-8000-000000006904', 'marketing', true),
  ('00000000-0000-4000-8000-000000006905', 'cms', true),
  ('00000000-0000-4000-8000-000000006906', 'marketing', true);
update public.profiles set activated_at = now()
where id in (
  '00000000-0000-4000-8000-000000006901', '00000000-0000-4000-8000-000000006902',
  '00000000-0000-4000-8000-000000006903', '00000000-0000-4000-8000-000000006904',
  '00000000-0000-4000-8000-000000006905', '00000000-0000-4000-8000-000000006906'
);
update public.profiles set full_name = 'Karyawan Surat' where id = '00000000-0000-4000-8000-000000006903';
update public.profiles set full_name = 'Mantan Karyawan Surat', is_active = false
where id = '00000000-0000-4000-8000-000000006904';

create temporary table uji_srt (name text primary key, id uuid) on commit drop;
grant all on uji_srt to authenticated;
insert into uji_srt values
  ('kerja', (select id from public.hr_letter_types where name = 'Surat keterangan kerja' and is_active)),
  ('paklaring', (select id from public.hr_letter_types where subject = 'keluar' and is_active order by sort_order limit 1)),
  ('tugas', (select id from public.hr_letter_types where needs_assignment and is_active order by sort_order limit 1));

select is(
  (select count(*)::int from public.hr_letter_types where is_active), 4,
  'empat template surat bawaan tersedia'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006903', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006903", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_hr_letter((select id from uji_srt where name = 'tugas'), 'Tugas ke proyek Tambun', null, 'Proyek Tambun', (now() at time zone 'Asia/Jakarta')::date, (now() at time zone 'Asia/Jakarta')::date + 2)$$,
  '42501', 'Surat ini dibuat oleh HR. Hubungi HR untuk memintanya.', 'karyawan tidak bisa meminta surat tugas sendiri'
);
select throws_ok(
  $$select public.request_hr_letter((select id from uji_srt where name = 'kerja'), 'Pengajuan KPR', '00000000-0000-4000-8000-000000006906')$$,
  '42501', 'Surat untuk karyawan lain dibuat oleh HR.', 'karyawan tidak bisa meminta surat untuk orang lain'
);
select throws_ok(
  $$select public.request_hr_letter((select id from uji_srt where name = 'kerja'), 'KPR')$$,
  '22023', 'Tulis keperluan surat 5 sampai 300 karakter.', 'keperluan terlalu pendek ditolak'
);
insert into uji_srt values ('minta', public.request_hr_letter(
  (select id from uji_srt where name = 'kerja'), 'Pengajuan KPR ke bank'
));
insert into uji_srt values ('batal', public.request_hr_letter(
  (select id from uji_srt where name = 'kerja'), 'Pengajuan kartu kredit'
));
select results_eq(
  $$select number like 'SRT-____-0%', status::text, type_name, body is null
    from public.hr_letters where id = (select id from uji_srt where name = 'minta')$$,
  $$values (true, 'diajukan'::text, 'Surat keterangan kerja'::text, true)$$,
  'karyawan meminta surat bernomor yang menunggu diperiksa HR'
);
select lives_ok(
  $$select public.cancel_hr_letter((select id from uji_srt where name = 'batal'))$$,
  'karyawan membatalkan permintaannya'
);
select throws_ok(
  $$select public.cancel_hr_letter((select id from uji_srt where name = 'batal'))$$,
  '22023', 'Permintaan tidak ditemukan atau sudah diproses.', 'permintaan yang sudah dibatalkan tidak bisa dibatalkan lagi'
);
select throws_ok(
  $$select public.submit_hr_letter((select id from uji_srt where name = 'minta'), 'Isi surat yang cukup panjang untuk diajukan.')$$,
  '42501', null, 'karyawan tidak bisa mengajukan suratnya sendiri'
);
select is(
  (select count(*)::int from public.hr_letter_candidates()), 0,
  'karyawan biasa tidak melihat daftar karyawan'
);
select throws_ok(
  $$select public.save_hr_letter_type('Surat uji', 'Menerangkan bahwa {nama} adalah karyawan.', 'aktif', false, true)$$,
  '42501', null, 'karyawan biasa tidak bisa mengubah template'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006906', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006906", "role": "authenticated"}', true);
select is(
  (select count(*)::int from public.hr_letters where id = (select id from uji_srt where name = 'minta')), 0,
  'karyawan lain tidak melihat surat orang lain'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006902', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006902", "role": "authenticated"}', true);
select results_eq(
  $$select bool_or(user_id = '00000000-0000-4000-8000-000000006904' and not is_active),
      bool_or(user_id = '00000000-0000-4000-8000-000000006905')
    from public.hr_letter_candidates()$$,
  $$values (true, false)$$,
  'HR melihat mantan karyawan tanpa akun CMS'
);
select throws_ok(
  $$select public.submit_hr_letter((select id from uji_srt where name = 'minta'), 'Menerangkan bahwa {nama} adalah karyawan aktif.')$$,
  '22023', 'Masih ada isian template yang belum terisi.', 'isian template yang tersisa ditolak'
);
select is(
  public.submit_hr_letter((select id from uji_srt where name = 'minta'), 'Menerangkan bahwa Karyawan Surat adalah karyawan aktif.'),
  'menunggu', 'HR memeriksa dan mengajukan surat'
);
select is(
  (select assignee_ids from public.approval_tasks
   where doc_type = 'surat_hr' and doc_id = (select id from uji_srt where name = 'minta') and status = 'menunggu'),
  array['00000000-0000-4000-8000-000000006901']::uuid[], 'surat menunggu persetujuan Direktur Utama'
);
select throws_ok(
  $$select public.request_hr_letter((select id from uji_srt where name = 'kerja'), 'Pengajuan KPR', '00000000-0000-4000-8000-000000006904')$$,
  '22023', 'Surat ini hanya untuk karyawan yang masih aktif.', 'keterangan kerja tidak untuk mantan karyawan'
);
select throws_ok(
  $$select public.request_hr_letter((select id from uji_srt where name = 'paklaring'), 'Melamar kerja', '00000000-0000-4000-8000-000000006903')$$,
  '22023', 'Surat ini untuk karyawan yang sudah keluar.', 'paklaring tidak untuk karyawan aktif'
);
insert into uji_srt values ('paklaring_srt', public.request_hr_letter(
  (select id from uji_srt where name = 'paklaring'), 'Melamar kerja di perusahaan lain', '00000000-0000-4000-8000-000000006904'
));
select lives_ok(
  $$select public.reject_hr_letter((select id from uji_srt where name = 'paklaring_srt'), 'Data masa kerja belum lengkap.')$$,
  'HR menolak permintaan dengan alasan'
);
select is(
  (select status::text from public.hr_letters where id = (select id from uji_srt where name = 'paklaring_srt')),
  'ditolak', 'permintaan yang ditolak berstatus ditolak'
);
insert into uji_srt values ('sendiri', public.request_hr_letter(
  (select id from uji_srt where name = 'kerja'), 'Pengajuan KPR rumah'
));
select throws_ok(
  $$select public.submit_hr_letter((select id from uji_srt where name = 'sendiri'), 'Menerangkan bahwa HR adalah karyawan aktif perusahaan.')$$,
  '42501', 'Surat untuk diri sendiri diperiksa HR lain.', 'HR tidak memeriksa suratnya sendiri'
);
select throws_ok(
  $$select public.save_hr_letter_type('Surat keterangan kerja', 'Menerangkan bahwa {nama} adalah karyawan.', 'aktif', false, true)$$,
  '23505', null, 'nama template tidak boleh sama'
);
select throws_ok(
  $$select public.save_hr_letter_type('Surat domisili kerja', 'Menerangkan bahwa {alamat} adalah karyawan.', 'aktif', false, true)$$,
  '22023', null, 'isian template yang tidak dikenal ditolak'
);
insert into uji_srt values ('baru', public.save_hr_letter_type(
  'Surat domisili kerja', 'Menerangkan bahwa {nama} bekerja di {perusahaan}.', 'aktif', false, true
));
select lives_ok(
  $$select public.remove_hr_letter_type((select id from uji_srt where name = 'baru'))$$,
  'HR menghapus template baru'
);
select is(
  (select is_active from public.hr_letter_types where id = (select id from uji_srt where name = 'baru')),
  false, 'template yang dihapus tidak aktif lagi'
);

reset role;
select throws_ok(
  $$select public.decide_hr_letter('00000000-0000-4000-8000-000000006903', (select id from uji_srt where name = 'minta'), 'disetujui')$$,
  '42501', null, 'karyawan tidak bisa menyetujui suratnya sendiri'
);
select throws_ok(
  $$select public.decide_hr_letter('00000000-0000-4000-8000-000000006901', (select id from uji_srt where name = 'minta'), 'ditolak', 'no')$$,
  '22023', 'Tulis alasan pengembalian minimal 5 karakter.', 'pengembalian wajib beralasan'
);
select is(
  public.decide_hr_letter('00000000-0000-4000-8000-000000006901', (select id from uji_srt where name = 'minta'), 'ditolak', 'Tambahkan tanggal masuk kerja.') ->> 'status',
  'dikembalikan', 'Direktur Utama mengembalikan surat ke HR'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006902', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006902", "role": "authenticated"}', true);
select is(
  public.submit_hr_letter((select id from uji_srt where name = 'minta'), 'Menerangkan bahwa Karyawan Surat adalah karyawan aktif sejak 2024.'),
  'menunggu', 'HR memperbaiki dan mengajukan lagi'
);

reset role;
select is(
  public.decide_hr_letter('00000000-0000-4000-8000-000000006901', (select id from uji_srt where name = 'minta'), 'disetujui') ->> 'status',
  'terbit', 'Direktur Utama menyetujui dan surat terbit'
);
select results_eq(
  $$select l.issued_on = (now() at time zone 'Asia/Jakarta')::date,
      (select count(*)::int from public.approval_stamps s where s.doc_type = 'surat_hr' and s.doc_id = l.id and s.decision = 'disetujui'),
      (select v.label from public.verify_approval((select s.verify_code from public.approval_stamps s where s.doc_type = 'surat_hr' and s.doc_id = l.id and s.decision = 'disetujui')) v limit 1) like 'Surat keterangan kerja SRT-%'
    from public.hr_letters l where l.id = (select id from uji_srt where name = 'minta')$$,
  $$values (true, 1, true)$$,
  'surat terbit hari ini dengan cap digital yang bisa diverifikasi'
);

select * from finish();
rollback;
