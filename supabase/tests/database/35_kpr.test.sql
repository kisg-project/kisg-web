begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000003501', 'marketing-kpr@kis.test'),
  ('00000000-0000-4000-8000-000000003502', 'officer-kpr@kis.test'),
  ('00000000-0000-4000-8000-000000003503', 'keuangan-kpr@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000003501', 'marketing'),
  ('00000000-0000-4000-8000-000000003502', 'kpr_officer'),
  ('00000000-0000-4000-8000-000000003503', 'finance');
insert into public.projects (id, slug, name, status) values
  ('00000000-0000-4000-8000-000000003511', 'proyek-uji-kpr', 'Proyek Uji KPR', 'tersedia');
insert into public.units (id, project_id, block, number, code, price, status) values
  ('00000000-0000-4000-8000-000000003521', '00000000-0000-4000-8000-000000003511', 'Q', '1', 'Q-1', 600000000, 'booking'),
  ('00000000-0000-4000-8000-000000003522', '00000000-0000-4000-8000-000000003511', 'Q', '2', 'Q-2', 400000000, 'booking');
insert into public.leads (id, full_name, phone, source_kind, owner_id) values
  ('00000000-0000-4000-8000-000000003531', 'Pembeli KPR', '081366660001', 'manual', '00000000-0000-4000-8000-000000003501'),
  ('00000000-0000-4000-8000-000000003532', 'Pembeli Cash', '081366660002', 'manual', '00000000-0000-4000-8000-000000003501');
insert into public.deals (id, lead_id, unit_id, project_id, marketing_id, list_price, final_price, payment_method, booking_fee, booking_due_at, booking_fee_status, status) values
  ('00000000-0000-4000-8000-000000003541', '00000000-0000-4000-8000-000000003531', '00000000-0000-4000-8000-000000003521',
   '00000000-0000-4000-8000-000000003511', '00000000-0000-4000-8000-000000003501', 600000000, 600000000, 'kpr', 5000000,
   now() + interval '1 day', 'terverifikasi', 'booking'),
  ('00000000-0000-4000-8000-000000003542', '00000000-0000-4000-8000-000000003532', '00000000-0000-4000-8000-000000003522',
   '00000000-0000-4000-8000-000000003511', '00000000-0000-4000-8000-000000003501', 400000000, 400000000, 'cash_keras', 5000000,
   now() + interval '1 day', 'terverifikasi', 'booking');
insert into public.kpr_banks (id, name) values
  ('00000000-0000-4000-8000-000000003551', 'Bank Uji Satu'),
  ('00000000-0000-4000-8000-000000003552', 'Bank Uji Dua');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003501', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003501", "role": "authenticated"}', true);
select throws_ok(
  $$select public.kpr_create('00000000-0000-4000-8000-000000003542', '00000000-0000-4000-8000-000000003551', 300000000::bigint, 180::smallint)$$,
  '22023', 'Pengajuan KPR hanya untuk booking dengan cara bayar KPR.', 'booking cash tidak bisa diajukan KPR'
);
select lives_ok(
  $$select public.kpr_create('00000000-0000-4000-8000-000000003541', '00000000-0000-4000-8000-000000003551', 540000000::bigint, 180::smallint, 'Gaji tetap')$$,
  'marketing mengajukan KPR ke bank pertama'
);
select lives_ok(
  $$select public.kpr_create('00000000-0000-4000-8000-000000003541', '00000000-0000-4000-8000-000000003552', 540000000::bigint, 240::smallint)$$,
  'marketing mengajukan KPR ke bank kedua'
);
select throws_ok(
  $$select public.kpr_create('00000000-0000-4000-8000-000000003541', '00000000-0000-4000-8000-000000003551', 540000000::bigint, 180::smallint)$$,
  '22023', 'Booking ini sudah diajukan ke bank tersebut.', 'pengajuan ganda ke bank yang sama ditolak'
);
reset role;
select set_config('test.app1', (select id::text from public.kpr_applications where bank_id = '00000000-0000-4000-8000-000000003551'), true);
select set_config('test.app2', (select id::text from public.kpr_applications where bank_id = '00000000-0000-4000-8000-000000003552'), true);

set local role authenticated;
select throws_ok(
  $$select public.kpr_advance(current_setting('test.app1')::uuid, 'slik')$$,
  '42501', null, 'marketing tidak bisa mengubah tahap KPR'
);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003502', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003502", "role": "authenticated"}', true);
select throws_ok(
  $$select public.kpr_advance(current_setting('test.app1')::uuid, 'appraisal')$$,
  '22023', 'Tahap berikutnya adalah BI checking atau SLIK.', 'tahap tidak boleh dilompati'
);
select public.kpr_advance(current_setting('test.app1')::uuid, 'slik', 'SLIK bersih');
select public.kpr_advance(current_setting('test.app1')::uuid, 'appraisal');
select throws_ok(
  $$select public.kpr_advance(current_setting('test.app1')::uuid, 'sp3k', null, 500000000::bigint)$$,
  '22023', 'Isi nomor dan tanggal SP3K.', 'SP3K wajib nomor dan tanggal'
);
select lives_ok(
  $$select public.kpr_advance(current_setting('test.app1')::uuid, 'sp3k', null, 500000000::bigint, 'SP3K/001', current_date, current_date + 30)$$,
  'SP3K terbit dengan plafon 500 juta'
);
select lives_ok(
  $$select public.kpr_advance(current_setting('test.app1')::uuid, 'akad_kredit', null, null, null, null, null, current_date)$$,
  'akad kredit tercatat'
);
reset role;
select is(
  (select stage::text from public.kpr_applications where id = current_setting('test.app2')::uuid),
  'batal', 'pengajuan ke bank lain otomatis batal setelah akad'
);
select is(
  (select count(*) from public.notifications where user_id = '00000000-0000-4000-8000-000000003501' and kind = 'kpr_tahap')::int,
  4, 'marketing menerima notifikasi setiap perubahan tahap'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003503', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003503", "role": "authenticated"}', true);
select throws_ok(
  $$select public.kpr_disburse(current_setting('test.app1')::uuid, 'termin', 'Termin pertama', 300000000::bigint, current_date)$$,
  '22023', 'Buat jadwal bayar booking ini dulu.', 'pencairan butuh jadwal bayar'
);
reset role;
insert into public.payment_schedules (deal_id, seq, kind, label, amount, created_by) values
  ('00000000-0000-4000-8000-000000003541', 1, 'pencairan_kpr', 'Pencairan KPR bank', 500000000, '00000000-0000-4000-8000-000000003501');

set local role authenticated;
select public.kpr_disburse(current_setting('test.app1')::uuid, 'termin', 'Termin pertama', 300000000::bigint, current_date);
select throws_ok(
  $$select public.kpr_disburse(current_setting('test.app1')::uuid, 'retensi', 'Retensi', 250000000::bigint, current_date)$$,
  '22023', 'Nominal melebihi sisa plafon yang disetujui.', 'pencairan tidak melebihi plafon'
);
select public.kpr_disburse(current_setting('test.app1')::uuid, 'retensi', 'Retensi sertifikat', 200000000::bigint, current_date);
reset role;
select results_eq(
  $$select paid_amount, status::text from public.payment_schedules where deal_id = '00000000-0000-4000-8000-000000003541' and kind = 'pencairan_kpr'$$,
  $$values (500000000::bigint, 'lunas'::text)$$,
  'tagihan pencairan KPR lunas dari dua pencairan'
);
select is(
  (select stage::text from public.kpr_applications where id = current_setting('test.app1')::uuid),
  'selesai', 'pengajuan selesai setelah pencairan penuh'
);

select * from finish();
rollback;