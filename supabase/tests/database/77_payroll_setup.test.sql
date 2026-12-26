begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000007701', 'gaji-owner@kis.test'),
  ('00000000-0000-4000-8000-000000007702', 'gaji-keuangan@kis.test'),
  ('00000000-0000-4000-8000-000000007703', 'gaji-karyawan@kis.test'),
  ('00000000-0000-4000-8000-000000007704', 'gaji-hr@kis.test');
insert into public.user_roles (user_id, role, is_primary) values
  ('00000000-0000-4000-8000-000000007701', 'owner', true),
  ('00000000-0000-4000-8000-000000007702', 'finance', true),
  ('00000000-0000-4000-8000-000000007703', 'site_supervisor', true),
  ('00000000-0000-4000-8000-000000007704', 'hr_manager', true);
update public.profiles set activated_at = now()
where id in (
  '00000000-0000-4000-8000-000000007701', '00000000-0000-4000-8000-000000007702',
  '00000000-0000-4000-8000-000000007703', '00000000-0000-4000-8000-000000007704'
);

create temporary table uji_gaji (name text primary key, id uuid) on commit drop;
grant all on uji_gaji to authenticated;

select results_eq(
  $$select scheme::text, count(*)::int from public.pph21_brackets group by scheme order by scheme$$,
  $$values ('A', 44), ('B', 40), ('C', 41), ('pasal17', 5)$$,
  'tabel TER A, B, C dan tarif pasal 17 terisi lengkap'
);
select results_eq(
  $$select rate from public.pph21_brackets where scheme = 'A' and 9000000 between lower_bound and coalesce(upper_bound, 100000000000)$$,
  $$values (1.75::numeric(5, 2))$$,
  'penghasilan 9 juta kategori A kena tarif 1,75 persen'
);
select results_eq(
  $$select wage_cap from public.bpjs_rates where program = 'jp' order by effective_from desc limit 1$$,
  $$values (11086300::bigint)$$,
  'batas upah JP terbaru Rp11.086.300'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007704', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007704", "role": "authenticated"}', true);
select is((select count(*)::int from public.payroll_components), 0, 'HR tidak melihat komponen gaji');
select is((select count(*)::int from public.bpjs_rates), 0, 'HR tidak melihat tarif BPJS');
select throws_ok(
  $$select public.save_payroll_component('Tunjangan proyek', 'tambahan', 'tetap', true, false, false, 500000)$$,
  '42501', 'Hanya Direktur Utama dan keuangan yang bisa mengatur gaji.', 'HR tidak bisa menambah komponen gaji'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007702', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007702", "role": "authenticated"}', true);
select is((select count(*)::int from public.payroll_components where is_active), 4, 'keuangan melihat empat komponen bawaan');
insert into uji_gaji values ('proyek', public.save_payroll_component(
  'Tunjangan proyek', 'tambahan', 'tetap', true, true, false, 500000
));
insert into uji_gaji values ('koperasi', public.save_payroll_component(
  'Iuran koperasi', 'potongan', 'persen_upah', false, false, false, null, 1.5
));
select results_eq(
  $$select kind::text, calc::text, default_amount, default_percent from public.payroll_components
    where id = (select id from uji_gaji where name = 'koperasi')$$,
  $$values ('potongan', 'persen_upah', 0::bigint, 1.5::numeric(5, 2))$$,
  'potongan persen tersimpan tanpa nominal'
);
select throws_ok(
  $$select public.save_payroll_component('Tunjangan Proyek', 'tambahan', 'tetap', true, false, false, 1)$$,
  '23505', 'Nama komponen sudah dipakai.', 'nama komponen tidak boleh dobel'
);
select throws_ok(
  $$select public.save_payroll_component('Bonus hadir', 'tambahan', 'per_hadir', true, true, false, 10000)$$,
  '22023', 'Dasar BPJS dan lembur hanya untuk tambahan tetap bulanan.', 'dasar BPJS hanya untuk tambahan tetap'
);
select throws_ok(
  $$select public.save_payroll_component('Gaji pokok baru', 'tambahan', 'tetap', true, true, true, 1, null,
    (select id from public.payroll_components where system_key = 'gaji_pokok'))$$,
  '22023', 'Gaji pokok dan tunjangan tetap diambil dari kontrak kerja.', 'gaji pokok tidak diubah di komponen'
);

insert into uji_gaji values ('makan1', public.set_employee_component(
  '00000000-0000-4000-8000-000000007703',
  (select id from public.payroll_components where name = 'Uang makan' and is_active),
  private.today_wib() - 30, 25000, null, 'Uang makan proyek'
));
insert into uji_gaji values ('makan2', public.set_employee_component(
  '00000000-0000-4000-8000-000000007703',
  (select id from public.payroll_components where name = 'Uang makan' and is_active),
  private.today_wib(), 30000, null, 'Naik mulai hari ini'
));
select results_eq(
  $$select amount, effective_to from public.payroll_employee_components
    where user_id = '00000000-0000-4000-8000-000000007703' order by effective_from$$,
  $$values (25000::bigint, private.today_wib() - 1), (30000::bigint, null::date)$$,
  'kenaikan menutup nilai lama tanpa menimpanya'
);
select throws_ok(
  $$select public.set_employee_component('00000000-0000-4000-8000-000000007703',
    (select id from public.payroll_components where name = 'Uang makan' and is_active),
    private.today_wib() - 5, 35000)$$,
  '22023', format('Tanggal berlaku harus sama atau setelah %s.', to_char(private.today_wib(), 'DD-MM-YYYY')),
  'tanggal berlaku tidak boleh mundur dari nilai yang berlaku'
);
select throws_ok(
  $$select public.set_employee_component('00000000-0000-4000-8000-000000007703',
    (select id from uji_gaji where name = 'koperasi'), private.today_wib(), 10000)$$,
  '22023', 'Isi persen 0,01 sampai 100.', 'komponen persen wajib diisi persen'
);
select throws_ok(
  $$select public.set_employee_component('00000000-0000-4000-8000-000000007703',
    (select id from public.payroll_components where system_key = 'gaji_pokok'), private.today_wib(), 5000000)$$,
  '22023', 'Gaji pokok dan tunjangan tetap diubah lewat kontrak kerja.', 'gaji pokok tidak diisi per karyawan'
);
select lives_ok(
  $$select public.save_employee_payroll_settings('00000000-0000-4000-8000-000000007703', 'K/1', true, true, true, false, true)$$,
  'keuangan menyimpan status PTKP dan BPJS karyawan'
);
select throws_ok(
  $$select public.save_employee_payroll_settings('00000000-0000-4000-8000-000000007703', 'K/9', true, true, true, true, true)$$,
  '22023', 'Pilih status PTKP.', 'status PTKP harus dari daftar'
);
select throws_ok(
  $$select public.save_pph21_bracket('A', 5000000, 0.1, 5500000)$$,
  '22023', 'Lapisan bertumpuk dengan lapisan lain di tabel yang sama.', 'lapisan tarif tidak boleh bertumpuk'
);
select lives_ok(
  $$select public.save_bpjs_rate('jkk', 0.54, 0, date '2026-01-01', null, 'Kelompok risiko rendah')$$,
  'tarif JKK diganti tanpa membuat baris baru'
);
select is((select count(*)::int from public.bpjs_rates where program = 'jkk'), 1, 'JKK tetap satu tarif');
select throws_ok(
  $$select public.remove_bpjs_rate((select id from public.bpjs_rates where program = 'jkk'))$$,
  '22023', 'Setiap program BPJS perlu minimal satu tarif.', 'tarif terakhir tidak bisa dihapus'
);
select public.remove_payroll_component((select id from public.payroll_components where name = 'Uang makan' and is_active));
select is(
  (select count(*)::int from public.payroll_employee_components
   where user_id = '00000000-0000-4000-8000-000000007703' and effective_to is null),
  0, 'komponen yang dihapus ikut berakhir di karyawan'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007703', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007703", "role": "authenticated"}', true);
select is(
  (select ptkp_status from public.payroll_employee_settings where user_id = '00000000-0000-4000-8000-000000007703'),
  'K/1', 'karyawan melihat status PTKP miliknya'
);
select is((select count(*)::int from public.payroll_employee_components), 2, 'karyawan melihat riwayat komponen miliknya');

select * from finish();
rollback;
