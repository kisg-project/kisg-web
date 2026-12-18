begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000006601', 'sp-owner@kis.test'),
  ('00000000-0000-4000-8000-000000006602', 'sp-hr@kis.test'),
  ('00000000-0000-4000-8000-000000006603', 'sp-karyawan@kis.test'),
  ('00000000-0000-4000-8000-000000006604', 'sp-atasan@kis.test'),
  ('00000000-0000-4000-8000-000000006605', 'sp-lain@kis.test');
insert into public.user_roles (user_id, role, is_primary) values
  ('00000000-0000-4000-8000-000000006601', 'owner', true),
  ('00000000-0000-4000-8000-000000006602', 'hr_manager', true),
  ('00000000-0000-4000-8000-000000006603', 'marketing', true),
  ('00000000-0000-4000-8000-000000006604', 'marketing_manager', true),
  ('00000000-0000-4000-8000-000000006605', 'marketing', true);
update public.profiles set full_name = 'Karyawan Peringatan' where id = '00000000-0000-4000-8000-000000006603';
update public.employee_profiles set manager_id = '00000000-0000-4000-8000-000000006604'
where user_id = '00000000-0000-4000-8000-000000006603';
insert into storage.objects (bucket_id, name) values
  ('warning-evidence', '00000000-0000-4000-8000-000000006603/bukti-1.jpg'),
  ('warning-evidence', '00000000-0000-4000-8000-000000006603/bukti-2.pdf');

create temporary table uji_sp (name text primary key, id uuid) on commit drop;
grant all on uji_sp to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006605', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006605", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_warning_letter('00000000-0000-4000-8000-000000006603', 'sp1', 'Terlambat berulang', 'Terlambat lima kali dalam sebulan.', (now() at time zone 'Asia/Jakarta')::date)$$,
  '42501', null, 'rekan kerja biasa tidak bisa membuat surat peringatan'
);
select is(
  (select count(*)::int from public.warning_candidates()), 0,
  'rekan kerja biasa tidak punya kandidat surat peringatan'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006604', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006604", "role": "authenticated"}', true);
select results_eq(
  $$select user_id, next_level::text from public.warning_candidates()$$,
  $$values ('00000000-0000-4000-8000-000000006603'::uuid, 'sp1'::text)$$,
  'atasan langsung hanya melihat bawahannya dengan tingkat awal SP1'
);
select throws_ok(
  $$select public.save_warning_letter('00000000-0000-4000-8000-000000006603', 'sp1', 'Terlambat berulang', 'Terlambat lima kali dalam sebulan.', (now() at time zone 'Asia/Jakarta')::date + 1)$$,
  '22023', 'Tanggal kejadian paling lama setahun lalu dan tidak boleh di masa depan.', 'tanggal kejadian di masa depan ditolak'
);
select throws_ok(
  $$select public.save_warning_letter('00000000-0000-4000-8000-000000006603', 'sp1', 'Terlambat berulang', 'Terlambat lima kali dalam sebulan.', (now() at time zone 'Asia/Jakarta')::date, '[{"path": "00000000-0000-4000-8000-000000006603/tidak-ada.jpg", "mime": "image/jpeg", "size": 1000}]'::jsonb)$$,
  '22023', 'Unggah bukti lagi, lalu simpan.', 'bukti yang belum terunggah ditolak'
);
insert into uji_sp values ('pertama', public.save_warning_letter(
  '00000000-0000-4000-8000-000000006603', 'sp1', 'Terlambat masuk kerja berulang',
  'Terlambat lebih dari 30 menit sebanyak lima kali selama November.', (now() at time zone 'Asia/Jakarta')::date - 3,
  '[{"path": "00000000-0000-4000-8000-000000006603/bukti-1.jpg", "mime": "image/jpeg", "size": 2000}, {"path": "00000000-0000-4000-8000-000000006603/bukti-2.pdf", "mime": "application/pdf", "size": 4000}]'::jsonb
));
select results_eq(
  $$select w.number like 'SP-____-0%', w.valid_months::int, (select count(*)::int from public.warning_letter_evidence e where e.letter_id = w.id)
    from public.warning_letters w where w.id = (select id from uji_sp where name = 'pertama')$$,
  $$values (true, 6, 2)$$,
  'atasan membuat draf bernomor dengan masa berlaku 6 bulan dan dua bukti'
);
select throws_ok(
  $$select public.save_warning_letter('00000000-0000-4000-8000-000000006603', 'sp2', 'Pelanggaran lain', 'Kronologi pelanggaran lain.', (now() at time zone 'Asia/Jakarta')::date)$$,
  '22023', 'Karyawan ini masih punya surat peringatan yang sedang diproses.', 'satu karyawan satu surat peringatan dalam proses'
);
select is(
  public.submit_warning_letter((select id from uji_sp where name = 'pertama')),
  'menunggu', 'atasan mengajukan surat peringatan'
);
select is(
  (select assignee_ids from public.approval_tasks
   where doc_type = 'surat_peringatan' and doc_id = (select id from uji_sp where name = 'pertama') and status = 'menunggu'),
  array['00000000-0000-4000-8000-000000006601']::uuid[], 'surat peringatan menunggu persetujuan Direktur Utama'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006603', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006603", "role": "authenticated"}', true);
select is(
  (select count(*)::int from public.warning_letters where id = (select id from uji_sp where name = 'pertama')),
  0, 'karyawan belum melihat surat peringatan sebelum terbit'
);

reset role;
select throws_ok(
  $$select public.decide_warning_letter('00000000-0000-4000-8000-000000006603', (select id from uji_sp where name = 'pertama'), 'disetujui')$$,
  '42501', null, 'karyawan tidak bisa memutuskan surat peringatannya sendiri'
);
select is(
  public.decide_warning_letter('00000000-0000-4000-8000-000000006601', (select id from uji_sp where name = 'pertama'), 'disetujui') ->> 'status',
  'terbit', 'Direktur Utama menyetujui dan surat peringatan terbit'
);
select results_eq(
  $$select issued_on = (now() at time zone 'Asia/Jakarta')::date,
      valid_until = ((now() at time zone 'Asia/Jakarta')::date + interval '6 months')::date - 1
    from public.warning_letters where id = (select id from uji_sp where name = 'pertama')$$,
  $$values (true, true)$$,
  'masa berlaku dimulai hari terbit selama 6 bulan'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006603', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006603", "role": "authenticated"}', true);
select results_eq(
  $$select level::text, company_stamp ->> 'signer_role', employee_stamp is null, jsonb_array_length(evidence)
    from public.warning_letter_details(array[(select id from uji_sp where name = 'pertama')])$$,
  $$values ('sp1'::text, 'owner'::text, true, 2)$$,
  'karyawan melihat surat peringatan terbit beserta cap Direktur Utama dan buktinya'
);
select ok(
  public.warning_evidence_path((select (evidence -> 0 ->> 'id')::uuid from public.warning_letter_details(array[(select id from uji_sp where name = 'pertama')]))) is not null,
  'karyawan bisa membuka bukti surat peringatannya'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006605', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006605", "role": "authenticated"}', true);
select is(
  (select count(*)::int from public.warning_letter_details(array[(select id from uji_sp where name = 'pertama')])),
  0, 'rekan kerja lain tidak melihat surat peringatan'
);

reset role;
select is(
  (public.sign_warning_letter('00000000-0000-4000-8000-000000006603', (select id from uji_sp where name = 'pertama'), 'Saya akan datang tepat waktu.') ? 'verify_code'),
  true, 'karyawan menandatangani tanda terima dengan tanggapan'
);
select throws_ok(
  $$select public.sign_warning_letter('00000000-0000-4000-8000-000000006603', (select id from uji_sp where name = 'pertama'))$$,
  '22023', 'Surat ini tidak sedang menunggu tanda tangan Anda.', 'tanda terima hanya sekali'
);
select results_eq(
  $$select v.value ->> 'document' like 'Tanda terima Surat peringatan SP1 %', (v.value ->> 'matches')::boolean
    from public.approval_stamps s
    cross join lateral (select public.verify_approval(s.verify_code) as value) v
    where s.doc_type = 'surat_peringatan' and s.doc_id = (select id from uji_sp where name = 'pertama')
      and s.signer_id = '00000000-0000-4000-8000-000000006603'$$,
  $$values (true, true)$$,
  'tanda terima bisa diverifikasi dan isinya cocok'
);
select is(
  (select (public.verify_approval(s.verify_code) ->> 'matches')::boolean from public.approval_stamps s
   where s.doc_type = 'surat_peringatan' and s.doc_id = (select id from uji_sp where name = 'pertama')
     and s.signer_id = '00000000-0000-4000-8000-000000006601'),
  true, 'cap Direktur Utama tetap cocok setelah surat terbit dan ditandatangani'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006602', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006602", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_warning_letter('00000000-0000-4000-8000-000000006603', 'sp1', 'Meninggalkan kantor tanpa izin', 'Keluar kantor dua jam tanpa izin atasan.', (now() at time zone 'Asia/Jakarta')::date)$$,
  '22023', 'Karyawan masih punya surat peringatan aktif. Tingkat paling rendah sekarang SP2.',
  'SP baru tidak boleh lebih rendah dari tingkat berikutnya'
);
insert into uji_sp values ('kedua', public.save_warning_letter(
  '00000000-0000-4000-8000-000000006603', 'sp3', 'Membocorkan data konsumen',
  'Mengirim daftar konsumen ke pihak luar tanpa izin.', (now() at time zone 'Asia/Jakarta')::date
));
select is(
  (select suggested_level::text || '/' || level::text from public.warning_letters where id = (select id from uji_sp where name = 'kedua')),
  'sp2/sp3', 'HR boleh langsung memilih SP3 untuk pelanggaran berat'
);
select is(public.submit_warning_letter((select id from uji_sp where name = 'kedua')), 'menunggu', 'HR mengajukan SP3');
reset role;
select is(
  public.decide_warning_letter('00000000-0000-4000-8000-000000006601', (select id from uji_sp where name = 'kedua'), 'disetujui') ->> 'status',
  'terbit', 'SP3 terbit'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006602', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006602", "role": "authenticated"}', true);
select lives_ok(
  $$select public.refuse_warning_letter((select id from uji_sp where name = 'kedua'), 'Menolak tanda tangan, disaksikan atasan.')$$,
  'HR mencatat penolakan tanda tangan'
);
select results_eq(
  $$select refused_at is not null, refused_note is not null
    from public.warning_letter_details(array[(select id from uji_sp where name = 'kedua')])$$,
  $$values (true, true)$$,
  'HR mencatat karyawan menolak menandatangani'
);
select lives_ok(
  $$select public.revoke_warning_letter((select id from uji_sp where name = 'kedua'), 'Bukti tidak cukup setelah diperiksa ulang.')$$,
  'HR mencabut SP3'
);
select results_eq(
  $$select active_level::text, next_level::text from public.warning_candidates()
    where user_id = '00000000-0000-4000-8000-000000006603'$$,
  $$values ('sp1'::text, 'sp2'::text)$$,
  'SP yang dicabut tidak lagi dihitung'
);

reset role;
update public.warning_letters
set issued_on = (now() at time zone 'Asia/Jakarta')::date - 200, valid_until = (now() at time zone 'Asia/Jakarta')::date - 1
where id = (select id from uji_sp where name = 'pertama');
select is(public.warning_letters_expired(), 2, 'karyawan dan pengaju diberi tahu saat masa berlaku habis');

select * from finish();
rollback;
