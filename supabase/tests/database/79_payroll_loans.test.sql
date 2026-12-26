begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000007901', 'kasbon-owner@kis.test'),
  ('00000000-0000-4000-8000-000000007902', 'kasbon-keuangan@kis.test'),
  ('00000000-0000-4000-8000-000000007903', 'kasbon-karyawan@kis.test'),
  ('00000000-0000-4000-8000-000000007904', 'kasbon-marketing@kis.test'),
  ('00000000-0000-4000-8000-000000007905', 'kasbon-atasan@kis.test');
insert into public.user_roles (user_id, role, is_primary) values
  ('00000000-0000-4000-8000-000000007901', 'owner', true),
  ('00000000-0000-4000-8000-000000007902', 'finance', true),
  ('00000000-0000-4000-8000-000000007903', 'site_supervisor', true),
  ('00000000-0000-4000-8000-000000007904', 'marketing', true),
  ('00000000-0000-4000-8000-000000007905', 'site_manager', true);
update public.profiles set activated_at = now()
where id in (
  '00000000-0000-4000-8000-000000007901', '00000000-0000-4000-8000-000000007902',
  '00000000-0000-4000-8000-000000007903', '00000000-0000-4000-8000-000000007904',
  '00000000-0000-4000-8000-000000007905'
);
update public.profiles set full_name = 'Karyawan Kasbon' where id = '00000000-0000-4000-8000-000000007903';
update public.employee_profiles set manager_id = '00000000-0000-4000-8000-000000007905'
where user_id = '00000000-0000-4000-8000-000000007903';

create temporary table uji_bulan on commit drop as
select date_trunc('month', private.today_wib())::date as ini;
grant select on uji_bulan to authenticated, service_role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007904', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007904", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_employee_loan('00000000-0000-4000-8000-000000007911',
    '00000000-0000-4000-8000-000000007903', 1000000, 400000, (select ini from uji_bulan), 'Biaya sekolah anak')$$,
  '42501', 'Hanya Direktur Utama dan keuangan yang bisa mengatur gaji.', 'marketing tidak bisa mencatat kasbon'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007902', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007902", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_employee_loan('00000000-0000-4000-8000-000000007911',
    '00000000-0000-4000-8000-000000007903', 5000, 5000, (select ini from uji_bulan), 'Biaya sekolah anak')$$,
  '22023', 'Nominal kasbon Rp10.000 sampai Rp1.000.000.000.', 'nominal kasbon terlalu kecil ditolak'
);
select throws_ok(
  $$select public.request_employee_loan('00000000-0000-4000-8000-000000007911',
    '00000000-0000-4000-8000-000000007903', 1000000, 2000000, (select ini from uji_bulan), 'Biaya sekolah anak')$$,
  '22023', 'Cicilan per bulan minimal Rp10.000 dan tidak melebihi kasbon.', 'cicilan tidak boleh melebihi kasbon'
);
select throws_ok(
  $$select public.request_employee_loan('00000000-0000-4000-8000-000000007911',
    '00000000-0000-4000-8000-000000007903', 1000000, 400000, (select ini + interval '14 months' from uji_bulan)::date,
    'Biaya sekolah anak')$$,
  '22023', 'Mulai potong paling cepat bulan lalu dan paling lambat 12 bulan lagi.', 'bulan mulai potong dibatasi'
);
select throws_ok(
  $$select public.request_employee_loan('00000000-0000-4000-8000-000000007911',
    '00000000-0000-4000-8000-000000007903', 1000000, 400000, (select ini from uji_bulan), 'Uang')$$,
  '22023', 'Tulis keperluan kasbon 5 sampai 300 karakter.', 'keperluan kasbon wajib jelas'
);
select throws_ok(
  $$select public.request_employee_loan('00000000-0000-4000-8000-000000007911',
    '00000000-0000-4000-8000-000000007999', 1000000, 400000, (select ini from uji_bulan), 'Biaya sekolah anak')$$,
  '22023', 'Pilih karyawan.', 'kasbon hanya untuk karyawan yang punya data kepegawaian'
);
select lives_ok(
  $$select public.request_employee_loan('00000000-0000-4000-8000-000000007911',
    '00000000-0000-4000-8000-000000007903', 1000000, 400000, (select ini from uji_bulan), 'Biaya sekolah anak')$$,
  'keuangan mencatat kasbon karyawan'
);
select is(
  public.request_employee_loan('00000000-0000-4000-8000-000000007911',
    '00000000-0000-4000-8000-000000007903', 1000000, 400000, (select ini from uji_bulan), 'Biaya sekolah anak'),
  '00000000-0000-4000-8000-000000007911'::uuid, 'kirim ulang dengan id yang sama tidak membuat kasbon baru'
);
select results_eq(
  $$select count(*)::int, bool_and(number ~ '^KSB-[0-9]{4}-[0-9]{4,}$'), max(status::text), max(requested_by::text)
    from public.employee_loans where user_id = '00000000-0000-4000-8000-000000007903'$$,
  $$values (1, true, 'menunggu', '00000000-0000-4000-8000-000000007902')$$,
  'kasbon tersimpan dengan nomor KSB dan menunggu persetujuan'
);
select throws_ok(
  $$select public.close_employee_loan('00000000-0000-4000-8000-000000007911', 'lunas', 'Dibayar tunai')$$,
  '22023', 'Hanya kasbon yang disetujui yang bisa ditandai lunas.', 'kasbon yang belum disetujui tidak bisa lunas'
);
select throws_ok(
  $$select public.close_employee_loan('00000000-0000-4000-8000-000000007911', 'dibatalkan', 'Ok')$$,
  '22023', 'Tulis alasan 5 sampai 300 karakter.', 'pembatalan wajib punya alasan'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007903', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007903", "role": "authenticated"}', true);
select is((select count(*)::int from public.employee_loans), 1, 'karyawan melihat kasbonnya sendiri');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007904', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007904", "role": "authenticated"}', true);
select is((select count(*)::int from public.employee_loans), 0, 'akun lain tidak melihat kasbon orang lain');
select throws_ok(
  $$select public.decide_employee_loan('00000000-0000-4000-8000-000000007901',
    '00000000-0000-4000-8000-000000007911', 'disetujui')$$,
  '42501', null, 'akun biasa tidak bisa memutuskan kasbon langsung'
);

reset role;
set local role service_role;
select throws_ok(
  $$select public.decide_employee_loan('00000000-0000-4000-8000-000000007903',
    '00000000-0000-4000-8000-000000007911', 'disetujui')$$,
  '42501', 'Kasbon sendiri tidak bisa diputuskan sendiri.', 'karyawan tidak bisa menyetujui kasbonnya sendiri'
);
select lives_ok(
  $$select public.decide_employee_loan('00000000-0000-4000-8000-000000007901',
    '00000000-0000-4000-8000-000000007911', 'disetujui', 'Disetujui')$$,
  'Direktur Utama menyetujui kasbon'
);
select throws_ok(
  $$select public.decide_employee_loan('00000000-0000-4000-8000-000000007901',
    '00000000-0000-4000-8000-000000007911', 'disetujui')$$,
  '22023', 'Kasbon ini sudah diputuskan atau dibatalkan.', 'kasbon tidak bisa diputuskan dua kali'
);

reset role;
select results_eq(
  $$select status::text, decided_by from public.employee_loans where id = '00000000-0000-4000-8000-000000007911'$$,
  $$values ('disetujui', '00000000-0000-4000-8000-000000007901'::uuid)$$,
  'kasbon berjalan setelah disetujui'
);
select results_eq(
  $$select v ->> 'document', (v ->> 'matches')::boolean
    from public.approval_stamps s, lateral (select public.verify_approval(s.verify_code) as v) x
    where s.doc_type = 'kasbon' and s.doc_id = '00000000-0000-4000-8000-000000007911'$$,
  $$select 'Kasbon ' || number || ', cicilan mulai ' || to_char(start_month, 'MM-YYYY'), true
    from public.employee_loans where id = '00000000-0000-4000-8000-000000007911'$$,
  'cap persetujuan kasbon bisa diverifikasi'
);
select results_eq(
  $$select (l ->> 'installment')::bigint, (l ->> 'remaining')::bigint
    from jsonb_array_elements(private.payroll_employee_inputs('00000000-0000-4000-8000-000000007903',
      (select ini from uji_bulan), (select (ini + interval '1 month - 1 day')::date from uji_bulan),
      extract(year from (select ini from uji_bulan))::integer) -> 'loans') as l$$,
  $$values (400000::bigint, 1000000::bigint)$$,
  'kasbon yang disetujui masuk ke data hitung gaji'
);

create temporary table uji_slip on commit drop as
select jsonb_build_object(
  'user_id', '00000000-0000-4000-8000-000000007903', 'full_name', 'Karyawan Kasbon', 'nip', 'KIS-0079',
  'ptkp_status', 'TK/0', 'ter_category', 'A', 'inputs', '{}'::jsonb, 'gross', 5000000, 'deductions', 400000,
  'net', 4600000, 'employer_contributions', 0, 'tax_gross', 5000000, 'tax_pension', 0, 'pph21', 0,
  'lines', jsonb_build_array(
    jsonb_build_object('code', 'gaji_pokok', 'kind', 'pendapatan', 'label', 'Gaji pokok', 'amount', 5000000,
      'auto_amount', 5000000, 'taxable', true, 'sort_order', 10),
    jsonb_build_object('code', 'kasbon:00000000-0000-4000-8000-000000007911', 'kind', 'potongan',
      'label', 'Kasbon', 'amount', 400000, 'auto_amount', 400000, 'taxable', false, 'sort_order', 180)
  )
) as j;
grant select on uji_slip to service_role;
set local role service_role;
select lives_ok(
  $$select public.save_payroll_period('00000000-0000-4000-8000-000000007902', 2025, 1, date '2025-01-01',
    date '2025-01-31', date '2025-01-31', '{"month": 1}'::jsonb, jsonb_build_array((select j from uji_slip)))$$,
  'draf gaji berisi potongan kasbon tersimpan'
);
reset role;
select is(
  private.loan_deducted('00000000-0000-4000-8000-000000007911'), 400000::bigint,
  'potongan kasbon dihitung dari baris gaji'
);
select is(
  (select (l ->> 'remaining')::bigint
   from jsonb_array_elements(private.payroll_employee_inputs('00000000-0000-4000-8000-000000007903',
     (select ini from uji_bulan), (select (ini + interval '1 month - 1 day')::date from uji_bulan),
     extract(year from (select ini from uji_bulan))::integer) -> 'loans') as l),
  600000::bigint, 'sisa kasbon berkurang dari potongan periode sebelumnya'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007902', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007902", "role": "authenticated"}', true);
select throws_ok(
  $$select public.close_employee_loan('00000000-0000-4000-8000-000000007911', 'dibatalkan', 'Tidak jadi kasbon')$$,
  '22023', 'Kasbon sudah dipotong dari gaji. Tandai lunas kalau sisanya dibayar tunai.',
  'kasbon yang sudah dipotong tidak bisa dibatalkan'
);
select lives_ok(
  $$select public.close_employee_loan('00000000-0000-4000-8000-000000007911', 'lunas', 'Sisa dibayar tunai')$$,
  'keuangan menandai kasbon lunas'
);
reset role;
select results_eq(
  $$select status::text, closed_by, close_note from public.employee_loans
    where id = '00000000-0000-4000-8000-000000007911'$$,
  $$values ('lunas', '00000000-0000-4000-8000-000000007902'::uuid, 'Sisa dibayar tunai')$$,
  'pelunasan tercatat dengan pelaku dan keterangan'
);
select is(
  jsonb_array_length(private.payroll_employee_inputs('00000000-0000-4000-8000-000000007903',
    (select ini from uji_bulan), (select (ini + interval '1 month - 1 day')::date from uji_bulan),
    extract(year from (select ini from uji_bulan))::integer) -> 'loans'),
  0, 'kasbon lunas tidak dipotong lagi'
);

insert into public.payroll_periods (year, month, starts_on, ends_on, pay_on, status)
select extract(year from ini + interval '2 months')::integer, extract(month from ini + interval '2 months')::integer,
  (ini + interval '2 months')::date, (ini + interval '3 months - 1 day')::date, (ini + interval '3 months')::date, 'diajukan'
from uji_bulan;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007902', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007902", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_employee_loan('00000000-0000-4000-8000-000000007912',
    '00000000-0000-4000-8000-000000007903', 500000, 100000, (select (ini + interval '2 months')::date from uji_bulan),
    'Perbaikan motor')$$,
  '22023', 'Gaji bulan itu sudah diajukan. Pilih bulan berikutnya.', 'bulan yang gajinya sudah diajukan tidak bisa dipilih'
);
reset role;

insert into public.projects (id, slug, name, status) values
  ('00000000-0000-4000-8000-000000007921', 'proyek-uji-kasbon', 'Proyek Uji Kasbon', 'tersedia');
insert into public.units (id, project_id, block, number, code, price, status) values
  ('00000000-0000-4000-8000-000000007922', '00000000-0000-4000-8000-000000007921', 'K', '1', 'K-1', 600000000, 'booking');
insert into public.leads (id, full_name, phone, source_kind, owner_id) values
  ('00000000-0000-4000-8000-000000007923', 'Pembeli Kasbon', '081322227901', 'manual', '00000000-0000-4000-8000-000000007904');
insert into public.deals (id, lead_id, unit_id, project_id, marketing_id, list_price, final_price, payment_method, booking_fee, booking_due_at)
values ('00000000-0000-4000-8000-000000007924', '00000000-0000-4000-8000-000000007923', '00000000-0000-4000-8000-000000007922',
  '00000000-0000-4000-8000-000000007921', '00000000-0000-4000-8000-000000007904', 600000000, 600000000, 'kpr', 5000000,
  now() + interval '1 day');
insert into public.sales_commissions (id, deal_id, role, user_id, base_price)
values ('00000000-0000-4000-8000-000000007925', '00000000-0000-4000-8000-000000007924', 'manajer',
  '00000000-0000-4000-8000-000000007903', 600000000);
insert into public.sales_commission_payouts (commission_id, stage, share, amount, status, paid_on, paid_at, paid_by) values
  ('00000000-0000-4000-8000-000000007925', 'uang_muka', 50, 2500000, 'dibayar', (select ini + 4 from uji_bulan), now(),
   '00000000-0000-4000-8000-000000007902'),
  ('00000000-0000-4000-8000-000000007925', 'akad', 50, 2500000, 'disetujui', null, null, null);
select results_eq(
  $$select (c ->> 'amount')::bigint, c ->> 'label' like '% termin uang muka'
    from jsonb_array_elements(private.payroll_employee_inputs('00000000-0000-4000-8000-000000007903',
      (select ini from uji_bulan), (select (ini + interval '1 month - 1 day')::date from uji_bulan),
      extract(year from (select ini from uji_bulan))::integer) -> 'commissions') as c$$,
  $$values (2500000::bigint, true)$$,
  'hanya termin komisi yang sudah ditransfer di periode itu yang masuk slip'
);

insert into public.attendance_records (user_id, work_date, clock_in_at, clock_in_lat, clock_in_lng, clock_in_photo_path, late_minutes)
values
  ('00000000-0000-4000-8000-000000007903', date '2025-03-03', timestamptz '2025-03-03 08:30+07', 0, 0, 'a', 10),
  ('00000000-0000-4000-8000-000000007903', date '2025-03-04', timestamptz '2025-03-04 08:30+07', 0, 0, 'b', 0),
  ('00000000-0000-4000-8000-000000007903', date '2025-03-05', timestamptz '2025-03-05 08:30+07', 0, 0, 'c', 15);
select is(
  (select count(*)::int from public.notifications where kind = 'terlambat_berulang'
   and user_id in ('00000000-0000-4000-8000-000000007903', '00000000-0000-4000-8000-000000007905')),
  0, 'belum ada pengingat sebelum batas terlambat'
);
insert into public.attendance_records (user_id, work_date, clock_in_at, clock_in_lat, clock_in_lng, clock_in_photo_path, late_minutes)
values ('00000000-0000-4000-8000-000000007903', date '2025-03-06', timestamptz '2025-03-06 08:30+07', 0, 0, 'd', 20);
select results_eq(
  $$select user_id, title, href from public.notifications where kind = 'terlambat_berulang'
    and user_id in ('00000000-0000-4000-8000-000000007903', '00000000-0000-4000-8000-000000007905')
    order by href$$,
  $$values
    ('00000000-0000-4000-8000-000000007903'::uuid, 'Anda sudah terlambat 3 kali periode ini', '/portal/absensi'),
    ('00000000-0000-4000-8000-000000007905'::uuid, 'Karyawan Kasbon terlambat 3 kali periode ini', '/portal/notifikasi')$$,
  'karyawan dan atasan mendapat pengingat di terlambat ketiga'
);
update public.attendance_records set late_minutes = 5
where user_id = '00000000-0000-4000-8000-000000007903' and work_date = date '2025-03-04';
select is(
  (select count(*)::int from public.notifications where kind = 'terlambat_berulang'
   and user_id in ('00000000-0000-4000-8000-000000007903', '00000000-0000-4000-8000-000000007905')),
  2, 'terlambat berikutnya tidak mengirim pengingat lagi'
);

select * from finish();
rollback;
