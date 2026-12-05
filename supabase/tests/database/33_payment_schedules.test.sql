begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000003301', 'marketing-tagihan@kis.test'),
  ('00000000-0000-4000-8000-000000003302', 'keuangan-tagihan@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000003301', 'marketing'),
  ('00000000-0000-4000-8000-000000003302', 'finance');
insert into public.projects (id, slug, name, status) values
  ('00000000-0000-4000-8000-000000003311', 'proyek-uji-tagihan', 'Proyek Uji Tagihan', 'tersedia');
insert into public.units (id, project_id, block, number, code, price, status) values
  ('00000000-0000-4000-8000-000000003321', '00000000-0000-4000-8000-000000003311', 'T', '1', 'T-1', 600000000, 'booking'),
  ('00000000-0000-4000-8000-000000003322', '00000000-0000-4000-8000-000000003311', 'T', '2', 'T-2', 300000000, 'booking');
insert into public.leads (id, full_name, phone, source_kind, owner_id) values
  ('00000000-0000-4000-8000-000000003331', 'Pembeli KPR', '081344440001', 'manual', '00000000-0000-4000-8000-000000003301'),
  ('00000000-0000-4000-8000-000000003332', 'Pembeli Bertahap', '081344440002', 'manual', '00000000-0000-4000-8000-000000003301');
insert into public.deals (id, lead_id, unit_id, project_id, marketing_id, list_price, final_price, payment_method, booking_fee, booking_due_at, booking_fee_status, spr_status, status) values
  ('00000000-0000-4000-8000-000000003341', '00000000-0000-4000-8000-000000003331', '00000000-0000-4000-8000-000000003321',
   '00000000-0000-4000-8000-000000003311', '00000000-0000-4000-8000-000000003301', 600000000, 600000000, 'kpr', 5000000,
   now() + interval '1 day', 'terverifikasi', 'disetujui', 'spr'),
  ('00000000-0000-4000-8000-000000003342', '00000000-0000-4000-8000-000000003332', '00000000-0000-4000-8000-000000003322',
   '00000000-0000-4000-8000-000000003311', '00000000-0000-4000-8000-000000003301', 300000000, 300000000, 'cash_bertahap', 5000000,
   now() + interval '1 day', 'terverifikasi', 'disetujui', 'spr');
update public.sales_settings set dp_min_percent = 10, max_cash_bertahap_months = 12;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003301', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003301", "role": "authenticated"}', true);
select throws_ok(
  $$select public.create_payment_schedule('00000000-0000-4000-8000-000000003341', 20000000::bigint, 1::smallint, current_date + 30)$$,
  '22023', null, 'uang muka KPR di bawah batas minimal ditolak'
);
select is(
  public.create_payment_schedule('00000000-0000-4000-8000-000000003341', 60000000::bigint, 1::smallint, current_date + 30),
  3, 'jadwal KPR: booking fee, uang muka, pencairan bank'
);
select results_eq(
  $$select kind::text, amount, status::text from public.payment_schedules where deal_id = '00000000-0000-4000-8000-000000003341' order by seq$$,
  $$values ('booking_fee'::text, 5000000::bigint, 'lunas'::text), ('uang_muka'::text, 55000000::bigint, 'belum_bayar'::text), ('pencairan_kpr'::text, 540000000::bigint, 'belum_bayar'::text)$$,
  'nominal jadwal KPR benar'
);
select throws_ok(
  $$select public.create_payment_schedule('00000000-0000-4000-8000-000000003342', 0::bigint, 24::smallint, current_date + 30)$$,
  '22023', 'Cash bertahap maksimal 12 bulan.', 'tenor cash bertahap dibatasi aturan owner'
);
select is(
  public.create_payment_schedule('00000000-0000-4000-8000-000000003342', 0::bigint, 6::smallint, current_date + 30),
  7, 'jadwal cash bertahap 6 angsuran'
);
select is(
  (select sum(amount)::bigint from public.payment_schedules where deal_id = '00000000-0000-4000-8000-000000003342'),
  300000000::bigint, 'total jadwal sama dengan harga jual'
);
select throws_ok(
  $$select public.submit_customer_payment((select id from public.payment_schedules where deal_id = '00000000-0000-4000-8000-000000003341' and kind = 'uang_muka'), 999000000::bigint, current_date, 'x')$$,
  '22023', 'Nominal melebihi sisa tagihan.', 'nominal tidak boleh melebihi sisa'
);
reset role;

insert into storage.objects (bucket_id, name)
values ('sales-documents', '00000000-0000-4000-8000-000000003341/bayar-uji.pdf');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003301', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003301", "role": "authenticated"}', true);
select lives_ok(
  $$select public.submit_customer_payment((select id from public.payment_schedules where deal_id = '00000000-0000-4000-8000-000000003341' and kind = 'uang_muka'), 25000000::bigint, (now() at time zone 'Asia/Jakarta')::date, '00000000-0000-4000-8000-000000003341/bayar-uji.pdf')$$,
  'marketing mengirim bukti bayar sebagian'
);
select throws_ok(
  $$select public.create_payment_schedule('00000000-0000-4000-8000-000000003341', 60000000::bigint, 1::smallint, current_date + 30)$$,
  '22023', 'Jadwal tidak bisa diubah karena sudah ada pembayaran.', 'jadwal terkunci setelah ada pembayaran'
);
select throws_ok(
  $$select public.verify_customer_payment((select id from public.customer_payments limit 1), true)$$,
  '42501', null, 'marketing tidak bisa memverifikasi pembayaran'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003302', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003302", "role": "authenticated"}', true);
select lives_ok($$select public.verify_customer_payment((select id from public.customer_payments limit 1), true)$$, 'keuangan menerima pembayaran');
reset role;

select results_eq(
  $$select paid_amount, status::text from public.payment_schedules where deal_id = '00000000-0000-4000-8000-000000003341' and kind = 'uang_muka'$$,
  $$values (25000000::bigint, 'sebagian'::text)$$,
  'tagihan tercatat dibayar sebagian'
);

select * from finish();
rollback;
