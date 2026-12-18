begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000006401', 'sk-owner@kis.test'),
  ('00000000-0000-4000-8000-000000006402', 'sk-hr@kis.test'),
  ('00000000-0000-4000-8000-000000006403', 'sk-karyawan@kis.test'),
  ('00000000-0000-4000-8000-000000006404', 'sk-lain@kis.test'),
  ('00000000-0000-4000-8000-000000006405', 'sk-fin@kis.test');
insert into public.user_roles (user_id, role, is_primary) values
  ('00000000-0000-4000-8000-000000006401', 'owner', true),
  ('00000000-0000-4000-8000-000000006402', 'hr_manager', true),
  ('00000000-0000-4000-8000-000000006403', 'marketing', true),
  ('00000000-0000-4000-8000-000000006404', 'marketing', true),
  ('00000000-0000-4000-8000-000000006405', 'finance', true);
update public.profiles set full_name = 'Karyawan Mutasi' where id = '00000000-0000-4000-8000-000000006403';
insert into public.approval_stamps (
  id, doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, content_hash, verify_code
) values (
  '00000000-0000-4000-8000-000000006490', 'kontrak_kerja', gen_random_uuid(), '00000000-0000-4000-8000-000000006403',
  'disetujui', '00000000-0000-4000-8000-000000006403', 'Karyawan Mutasi', 'marketing', repeat('a', 64), repeat('b', 64)
);
insert into public.employee_documents (id, user_id, kind, path, mime_type, size_bytes) values (
  '00000000-0000-4000-8000-000000006491', '00000000-0000-4000-8000-000000006403', 'kontrak_kerja',
  '00000000-0000-4000-8000-000000006403/kontrak-sk.pdf', 'application/pdf', 1000
);
insert into public.employment_contracts (
  number, user_id, employment_status, position_name, starts_on, base_salary, fixed_allowance, title,
  clauses, status, meterai_serial, started_at, employee_stamp_id, document_id
) values (
  'PK-2098-0001', '00000000-0000-4000-8000-000000006403', 'tetap', 'Marketing', (now() at time zone 'Asia/Jakarta')::date - 400, 5000000, 500000,
  'Perjanjian Kerja Waktu Tidak Tertentu', '[{"title": "Masa kerja", "body": "Berlaku sejak tanggal mulai."}]'::jsonb,
  'berlaku', 'meterai-uji-sk', now(), '00000000-0000-4000-8000-000000006490',
  '00000000-0000-4000-8000-000000006491'
);

create temporary table uji_sk (name text primary key, id uuid) on commit drop;
grant all on uji_sk to authenticated;

select is(
  (select base_salary from public.employee_compensation where user_id = '00000000-0000-4000-8000-000000006403'),
  5000000::bigint, 'gaji sekarang diambil dari kontrak berlaku'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006404', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006404", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_employment_change('00000000-0000-4000-8000-000000006403', 'penyesuaian_gaji', (now() at time zone 'Asia/Jakarta')::date, 'Kenaikan tahunan', p_change_salary => true, p_to_base_salary => 6000000, p_to_allowance => 500000)$$,
  '42501', null, 'karyawan biasa tidak bisa membuat mutasi'
);
select is(
  (select count(*)::int from public.employee_compensation where user_id = '00000000-0000-4000-8000-000000006403'),
  0, 'karyawan lain tidak melihat gaji rekan kerja'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006402', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006402", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_employment_change('00000000-0000-4000-8000-000000006403', 'promosi', (now() at time zone 'Asia/Jakarta')::date, 'Kinerja baik')$$,
  '22023', 'Pilih jabatan baru.', 'promosi wajib memilih jabatan baru'
);
select throws_ok(
  $$select public.save_employment_change('00000000-0000-4000-8000-000000006403', 'promosi', (now() at time zone 'Asia/Jakarta')::date, 'Kinerja baik', p_change_position => true, p_to_position => (select id from public.positions where code = 'admin_marketing'))$$,
  '22023', 'Promosi harus ke jabatan yang lebih tinggi.', 'promosi ke jabatan setingkat ditolak'
);
select throws_ok(
  $$select public.save_employment_change('00000000-0000-4000-8000-000000006403', 'penyesuaian_gaji', (now() at time zone 'Asia/Jakarta')::date, 'Tetap sama', p_change_salary => true, p_to_base_salary => 5000000, p_to_allowance => 500000)$$,
  '22023', 'Gaji baru sama dengan gaji sekarang.', 'gaji yang tidak berubah ditolak'
);
select throws_ok(
  $$select public.save_employment_change('00000000-0000-4000-8000-000000006403', 'mutasi', (now() at time zone 'Asia/Jakarta')::date - 1, 'Pindah lokasi', p_change_manager => true, p_to_manager => '00000000-0000-4000-8000-000000006404')$$,
  '22023', 'Tanggal berlaku paling cepat hari ini.', 'tanggal berlaku di masa lalu ditolak'
);
select throws_ok(
  $$select public.save_employment_change('00000000-0000-4000-8000-000000006401', 'penyesuaian_gaji', (now() at time zone 'Asia/Jakarta')::date, 'Kenaikan', p_change_salary => true, p_to_base_salary => 1, p_to_allowance => 0)$$,
  '22023', 'Karyawan tidak ditemukan.', 'Direktur Utama tidak bisa dimutasi'
);
insert into uji_sk values ('promosi', public.save_employment_change(
  '00000000-0000-4000-8000-000000006403', 'promosi', (now() at time zone 'Asia/Jakarta')::date, 'Target penjualan tercapai tiga bulan berturut-turut',
  p_change_position => true, p_to_position => (select id from public.positions where code = 'supervisor_marketing'),
  p_change_manager => true, p_to_manager => '00000000-0000-4000-8000-000000006404',
  p_change_salary => true, p_to_base_salary => 6500000, p_to_allowance => 750000
));
select results_eq(
  $$select number like 'SK-____-0%', (select code from public.positions where id = from_position_id), from_base_salary
    from public.employment_changes where id = (select id from uji_sk where name = 'promosi')$$,
  $$values (true, 'marketing'::text, 5000000::bigint)$$,
  'nomor surat keputusan dibuat dan posisi serta gaji lama dicatat'
);
select throws_ok(
  $$select public.save_employment_change('00000000-0000-4000-8000-000000006403', 'penyesuaian_gaji', (now() at time zone 'Asia/Jakarta')::date, 'Kenaikan lagi', p_change_salary => true, p_to_base_salary => 7000000, p_to_allowance => 0)$$,
  '22023', 'Karyawan ini masih punya mutasi yang sedang diproses.', 'satu karyawan satu mutasi dalam proses'
);
select is(
  public.submit_employment_change((select id from uji_sk where name = 'promosi')),
  'menunggu', 'HR mengajukan promosi'
);
select is(
  (select assignee_ids from public.approval_tasks
   where doc_type = 'mutasi_karyawan' and doc_id = (select id from uji_sk where name = 'promosi') and status = 'menunggu'),
  array['00000000-0000-4000-8000-000000006401']::uuid[], 'promosi menunggu persetujuan Direktur Utama'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006403', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006403", "role": "authenticated"}', true);
select is(
  (select count(*)::int from public.employment_changes where id = (select id from uji_sk where name = 'promosi')),
  0, 'karyawan belum melihat promosi sebelum disetujui'
);

reset role;
select throws_ok(
  $$select public.decide_employment_change('00000000-0000-4000-8000-000000006403', (select id from uji_sk where name = 'promosi'), 'disetujui')$$,
  '42501', null, 'karyawan tidak bisa menyetujui mutasinya sendiri'
);
select is(
  public.decide_employment_change('00000000-0000-4000-8000-000000006401', (select id from uji_sk where name = 'promosi'), 'disetujui') ->> 'status',
  'berlaku', 'promosi yang berlaku hari ini langsung diterapkan saat disetujui'
);
select results_eq(
  $$select pos.code from public.position_holders h join public.positions pos on pos.id = h.position_id
    where h.user_id = '00000000-0000-4000-8000-000000006403' and h.ended_at is null$$,
  $$values ('supervisor_marketing'::text)$$,
  'jabatan lama dilepas dan jabatan baru dipasang'
);
select results_eq(
  $$select role::text, is_primary from public.user_roles where user_id = '00000000-0000-4000-8000-000000006403'$$,
  $$values ('marketing_supervisor'::text, true)$$,
  'role akun mengikuti jabatan baru dan menjadi role utama'
);
select is(
  (select manager_id from public.employee_profiles where user_id = '00000000-0000-4000-8000-000000006403'),
  '00000000-0000-4000-8000-000000006404'::uuid, 'atasan langsung ikut berubah'
);
select results_eq(
  $$select base_salary, fixed_allowance, source from public.employee_compensation
    where user_id = '00000000-0000-4000-8000-000000006403'$$,
  $$values (6500000::bigint, 750000::bigint, 'mutasi'::text)$$,
  'gaji baru menjadi sumber penggajian'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006403', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006403", "role": "authenticated"}', true);
select results_eq(
  $$select to_position, company_stamp ->> 'signer_role', note from public.employment_change_details(array[(select id from uji_sk where name = 'promosi')])$$,
  $$values ('Supervisor Marketing'::text, 'owner'::text, null::text)$$,
  'karyawan melihat surat keputusannya tanpa catatan internal'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006405', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006405", "role": "authenticated"}', true);
select is(
  (select base_salary from public.employee_compensation where user_id = '00000000-0000-4000-8000-000000006403'),
  6500000::bigint, 'keuangan membaca gaji terbaru'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006402', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006402", "role": "authenticated"}', true);
insert into uji_sk values ('gaji', public.save_employment_change(
  '00000000-0000-4000-8000-000000006403', 'penyesuaian_gaji', (now() at time zone 'Asia/Jakarta')::date + 30, 'Penyesuaian inflasi',
  p_change_salary => true, p_to_base_salary => 7000000, p_to_allowance => 750000
));
select is(public.submit_employment_change((select id from uji_sk where name = 'gaji')), 'menunggu', 'HR mengajukan penyesuaian gaji');
reset role;
select is(
  public.decide_employment_change('00000000-0000-4000-8000-000000006401', (select id from uji_sk where name = 'gaji'), 'disetujui') ->> 'status',
  'terjadwal', 'perubahan gaji bulan depan menunggu tanggal berlaku'
);
update public.employment_changes set effective_on = (now() at time zone 'Asia/Jakarta')::date where id = (select id from uji_sk where name = 'gaji');
select is(public.apply_due_employment_changes(), 1, 'perubahan terjadwal berlaku saat tanggalnya tiba');
select is(
  (select base_salary from public.employee_compensation where user_id = '00000000-0000-4000-8000-000000006403'),
  7000000::bigint, 'gaji terjadwal menjadi gaji sekarang'
);

select * from finish();
rollback;
