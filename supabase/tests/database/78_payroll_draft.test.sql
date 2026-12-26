begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000007801', 'draf-owner@kis.test'),
  ('00000000-0000-4000-8000-000000007802', 'draf-keuangan@kis.test'),
  ('00000000-0000-4000-8000-000000007803', 'draf-karyawan@kis.test'),
  ('00000000-0000-4000-8000-000000007804', 'draf-marketing@kis.test'),
  ('00000000-0000-4000-8000-000000007805', 'draf-lain@kis.test');
insert into public.user_roles (user_id, role, is_primary) values
  ('00000000-0000-4000-8000-000000007801', 'owner', true),
  ('00000000-0000-4000-8000-000000007802', 'finance', true),
  ('00000000-0000-4000-8000-000000007803', 'site_supervisor', true),
  ('00000000-0000-4000-8000-000000007804', 'marketing', true),
  ('00000000-0000-4000-8000-000000007805', 'site_supervisor', true);
update public.profiles set activated_at = now()
where id in (
  '00000000-0000-4000-8000-000000007801', '00000000-0000-4000-8000-000000007802',
  '00000000-0000-4000-8000-000000007803', '00000000-0000-4000-8000-000000007804',
  '00000000-0000-4000-8000-000000007805'
);
update public.profiles set full_name = 'Karyawan Draf' where id = '00000000-0000-4000-8000-000000007803';
insert into public.approval_stamps (
  id, doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, content_hash, verify_code
) values (
  '00000000-0000-4000-8000-000000007890', 'kontrak_kerja', gen_random_uuid(), '00000000-0000-4000-8000-000000007803',
  'disetujui', '00000000-0000-4000-8000-000000007803', 'Karyawan Draf', 'site_supervisor', repeat('e', 64), repeat('f', 64)
);
insert into public.employee_documents (id, user_id, kind, path, mime_type, size_bytes) values (
  '00000000-0000-4000-8000-000000007891', '00000000-0000-4000-8000-000000007803', 'kontrak_kerja',
  '00000000-0000-4000-8000-000000007803/kontrak-draf.pdf', 'application/pdf', 1000
);
insert into public.employment_contracts (
  number, user_id, employment_status, position_name, starts_on, base_salary, fixed_allowance, title,
  clauses, status, meterai_serial, started_at, employee_stamp_id, document_id
) values (
  'PK-2095-0001', '00000000-0000-4000-8000-000000007803', 'tetap', 'Pengawas Lapangan', date '2024-06-01',
  5000000, 0, 'Perjanjian Kerja Waktu Tidak Tertentu',
  '[{"title": "Masa kerja", "body": "Berlaku sejak tanggal mulai."}]'::jsonb,
  'berlaku', 'meterai-uji-draf', now(), '00000000-0000-4000-8000-000000007890',
  '00000000-0000-4000-8000-000000007891'
);
insert into public.payroll_components (name, kind, calc, default_amount, taxable, bpjs_base, overtime_base, sort_order)
values ('Tunjangan jabatan uji', 'tambahan', 'tetap', 865000, true, false, true, 900);
insert into public.payroll_employee_components (user_id, component_id, effective_from, amount)
select '00000000-0000-4000-8000-000000007803', id, date '2024-06-01', 865000
from public.payroll_components where name = 'Tunjangan jabatan uji';

create temporary table uji_draf (name text primary key, j jsonb) on commit drop;
grant all on uji_draf to authenticated, service_role;
insert into uji_draf
select v.name, jsonb_build_object(
  'user_id', v.user_id, 'full_name', 'Karyawan Draf', 'nip', 'KIS-0001', 'ptkp_status', 'TK/0',
  'ter_category', 'A', 'inputs', '{}'::jsonb, 'gross', 5000000, 'deductions', v.deductions,
  'net', 5000000 - v.deductions, 'employer_contributions', 0, 'tax_gross', 5000000, 'tax_pension', 0, 'pph21', 0,
  'lines', v.lines
)
from (values
  ('dua', '00000000-0000-4000-8000-000000007803'::uuid, 100000::bigint, jsonb_build_array(
    jsonb_build_object('code', 'gaji_pokok', 'kind', 'pendapatan', 'label', 'Gaji pokok', 'amount', 5000000,
      'auto_amount', 5000000, 'taxable', true, 'sort_order', 10),
    jsonb_build_object('code', 'alpa', 'kind', 'potongan', 'label', 'Tidak hadir', 'amount', 100000,
      'auto_amount', 100000, 'taxable', false, 'attendance', true, 'sort_order', 110)
  )),
  ('satu', '00000000-0000-4000-8000-000000007803'::uuid, 0::bigint, jsonb_build_array(
    jsonb_build_object('code', 'gaji_pokok', 'kind', 'pendapatan', 'label', 'Gaji pokok', 'amount', 5000000,
      'auto_amount', 5000000, 'taxable', true, 'sort_order', 10)
  )),
  ('tanpa_alasan', '00000000-0000-4000-8000-000000007803'::uuid, 0::bigint, jsonb_build_array(
    jsonb_build_object('code', 'gaji_pokok', 'kind', 'pendapatan', 'label', 'Gaji pokok', 'amount', 5000000,
      'auto_amount', 4000000, 'taxable', true, 'sort_order', 10)
  )),
  ('lain', '00000000-0000-4000-8000-000000007805'::uuid, 0::bigint, '[]'::jsonb)
) as v (name, user_id, deductions, lines);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007804', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007804", "role": "authenticated"}', true);
select throws_ok(
  $$select public.payroll_period_inputs(date '2025-01-01', date '2025-01-31', 2025)$$,
  '42501', 'Hanya Direktur Utama dan keuangan yang bisa mengatur gaji.', 'marketing tidak bisa membaca data hitung gaji'
);
select throws_ok(
  $$select public.save_payroll_period('00000000-0000-4000-8000-000000007802', 2025, 1, date '2025-01-01',
    date '2025-01-31', date '2025-01-31', '{}'::jsonb, '[]'::jsonb)$$,
  '42501', null, 'akun biasa tidak bisa menyimpan draf gaji langsung'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007802', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007802", "role": "authenticated"}', true);
select lives_ok(
  $$select public.payroll_period_inputs(date '2025-01-01', date '2025-01-31', 2025)$$,
  'keuangan membaca data hitung gaji'
);
reset role;
create temporary table uji_input on commit drop as
select x as j
from jsonb_array_elements(public.payroll_period_inputs(date '2025-01-01', date '2025-01-31', 2025)) as x
where x ->> 'userId' in ('00000000-0000-4000-8000-000000007803', '00000000-0000-4000-8000-000000007805');
select is((select count(*)::int from uji_input), 1, 'hanya karyawan berkontrak yang ikut dihitung');
select is(
  (select jsonb_array_length(j -> 'days') from uji_input), 31, 'data hitung berisi setiap hari dalam periode'
);
select results_eq(
  $$select d ->> 'contract', (d ->> 'baseSalary')::bigint, (d ->> 'workday')::boolean
    from uji_input, jsonb_array_elements(j -> 'days') as d where d ->> 'date' = '2025-01-15'$$,
  $$values ('PK-2095-0001', 5000000::bigint, true)$$,
  'hari kerja membawa nomor kontrak dan gaji pokok'
);
select is(
  (select jsonb_array_length(j -> 'components') from uji_input), 1, 'komponen karyawan ikut terbawa'
);
select is(
  private.overtime_hourly_wage('00000000-0000-4000-8000-000000007803', date '2025-01-15'),
  33901::bigint, 'upah lembur per jam ikut menghitung komponen dasar lembur'
);

set local role service_role;
select throws_ok(
  $$select public.save_payroll_period('00000000-0000-4000-8000-000000007804', 2025, 1, date '2025-01-01',
    date '2025-01-31', date '2025-01-31', '{}'::jsonb, '[]'::jsonb)$$,
  '42501', 'Hanya Direktur Utama dan keuangan yang bisa mengatur gaji.', 'pelaku harus owner atau keuangan'
);
select lives_ok(
  $$select public.save_payroll_period('00000000-0000-4000-8000-000000007802', 2025, 1, date '2025-01-01',
    date '2025-01-31', date '2025-01-31', '{"month": 1}'::jsonb,
    jsonb_build_array((select j from uji_draf where name = 'dua')))$$,
  'keuangan menyimpan draf gaji Januari'
);
select results_eq(
  $$select p.status::text, p.calculated_by, count(l.id)::int
    from public.payroll_periods p
    join public.payroll_slips s on s.period_id = p.id
    join public.payroll_lines l on l.slip_id = s.id
    where p.year = 2025 and p.month = 1
    group by p.status, p.calculated_by$$,
  $$values ('draf', '00000000-0000-4000-8000-000000007802'::uuid, 2)$$,
  'draf tersimpan dengan slip dan barisnya'
);
select public.save_payroll_period('00000000-0000-4000-8000-000000007802', 2025, 1, date '2025-01-01',
  date '2025-01-31', date '2025-01-31', '{"month": 1}'::jsonb,
  jsonb_build_array((select j from uji_draf where name = 'satu')));
select is(
  (select count(*)::int from public.payroll_lines l join public.payroll_slips s on s.id = l.slip_id
   join public.payroll_periods p on p.id = s.period_id where p.year = 2025 and p.month = 1),
  1, 'hitung ulang menghapus baris yang tidak ada lagi'
);
select lives_ok(
  $$select public.save_payroll_period('00000000-0000-4000-8000-000000007802', 2025, 2, date '2025-02-01',
    date '2025-02-28', date '2025-02-28', '{"month": 2}'::jsonb,
    jsonb_build_array((select j from uji_draf where name = 'dua')))$$,
  'draf Februari dibuat setelah Januari'
);
select throws_ok(
  $$select public.save_payroll_period('00000000-0000-4000-8000-000000007802', 2025, 1, date '2025-01-01',
    date '2025-01-31', date '2025-01-31', '{}'::jsonb, '[]'::jsonb)$$,
  '22023', 'Periode sesudahnya sudah dibuat. Koreksi masuk ke periode terbaru sebagai penyesuaian.',
  'periode lama tidak bisa dihitung ulang'
);
select throws_ok(
  $$select public.save_payroll_period('00000000-0000-4000-8000-000000007802', 2024, 12, date '2024-12-01',
    date '2024-12-31', date '2024-12-31', '{}'::jsonb, '[]'::jsonb)$$,
  '22023', 'Draf baru harus setelah periode gaji terakhir.', 'draf baru tidak boleh mundur'
);
select throws_ok(
  $$select public.save_payroll_period('00000000-0000-4000-8000-000000007802', 2025, 3, date '2025-02-20',
    date '2025-03-19', date '2025-03-19', '{}'::jsonb, '[]'::jsonb)$$,
  '22023', 'Periode bertumpuk dengan periode gaji lain.', 'periode tidak boleh bertumpuk'
);
select throws_ok(
  $$select public.save_payroll_period('00000000-0000-4000-8000-000000007802', 2100, 1,
    private.today_wib() + 40, private.today_wib() + 60, private.today_wib() + 60, '{}'::jsonb, '[]'::jsonb)$$,
  '22023', 'Draf gaji baru bisa dibuat setelah periode dimulai.', 'periode yang belum mulai tidak bisa dihitung'
);
select throws_ok(
  $$select public.save_payroll_slip('00000000-0000-4000-8000-000000007802',
    (select s.id from public.payroll_slips s join public.payroll_periods p on p.id = s.period_id
     where p.year = 2025 and p.month = 2),
    (select j from uji_draf where name = 'tanpa_alasan'))$$,
  '23514', null, 'nominal yang diubah wajib punya alasan'
);
select throws_ok(
  $$select public.save_payroll_slip('00000000-0000-4000-8000-000000007802',
    (select s.id from public.payroll_slips s join public.payroll_periods p on p.id = s.period_id
     where p.year = 2025 and p.month = 2),
    (select j from uji_draf where name = 'lain'))$$,
  '22023', 'Data slip gaji tidak cocok.', 'slip tidak bisa ditimpa data karyawan lain'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007804', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007804", "role": "authenticated"}', true);
select is((select count(*)::int from public.payroll_periods), 0, 'marketing tidak melihat periode gaji');
select throws_ok(
  $$select public.delete_payroll_period((select id from public.payroll_periods limit 1))$$,
  '42501', 'Hanya Direktur Utama dan keuangan yang bisa mengatur gaji.', 'marketing tidak bisa menghapus draf'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007803', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007803", "role": "authenticated"}', true);
select is((select count(*)::int from public.payroll_slips), 0, 'karyawan tidak melihat slip yang masih draf');

reset role;
update public.payroll_periods set status = 'dibayar' where year = 2025 and month = 2;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007803', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007803", "role": "authenticated"}', true);
select results_eq(
  $$select s.net, count(l.id)::int from public.payroll_slips s left join public.payroll_lines l on l.slip_id = s.id
    group by s.net$$,
  $$values (4900000::bigint, 2)$$,
  'karyawan melihat slip dan rinciannya setelah dibayar'
);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007805', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007805", "role": "authenticated"}', true);
select is((select count(*)::int from public.payroll_slips), 0, 'karyawan lain tidak melihat slip orang lain');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007802', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007802", "role": "authenticated"}', true);
select throws_ok(
  $$select public.delete_payroll_period((select id from public.payroll_periods where year = 2025 and month = 2))$$,
  '22023', 'Hanya draf gaji yang bisa dihapus.', 'gaji yang sudah dibayar tidak bisa dihapus'
);
select throws_ok(
  $$select public.delete_payroll_period((select id from public.payroll_periods where year = 2025 and month = 1))$$,
  '22023', 'Hapus dulu draf periode sesudahnya.', 'draf lama dihapus setelah draf sesudahnya'
);

reset role;
set local role service_role;
select throws_ok(
  $$select public.save_payroll_slip('00000000-0000-4000-8000-000000007802',
    (select s.id from public.payroll_slips s join public.payroll_periods p on p.id = s.period_id
     where p.year = 2025 and p.month = 2),
    (select j from uji_draf where name = 'satu'))$$,
  '22023', 'Slip gaji sudah dikunci.', 'slip yang sudah dibayar tidak bisa diubah'
);

reset role;
update public.payroll_periods set status = 'draf' where year = 2025 and month = 2;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007802', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007802", "role": "authenticated"}', true);
select lives_ok(
  $$select public.delete_payroll_period((select id from public.payroll_periods where year = 2025 and month = 2))$$,
  'keuangan menghapus draf terbaru'
);
reset role;
select is(
  (select count(*)::int from public.payroll_slips s join public.payroll_periods p on p.id = s.period_id
   where p.year = 2025 and p.month = 2),
  0, 'slip ikut terhapus bersama draf'
);

select * from finish();
rollback;
