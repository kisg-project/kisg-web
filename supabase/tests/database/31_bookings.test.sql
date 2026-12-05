begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000003101', 'marketing-booking@kis.test'),
  ('00000000-0000-4000-8000-000000003102', 'marketing-lain-booking@kis.test'),
  ('00000000-0000-4000-8000-000000003103', 'keuangan-booking@kis.test'),
  ('00000000-0000-4000-8000-000000003104', 'manajer-booking@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000003101', 'marketing'),
  ('00000000-0000-4000-8000-000000003102', 'marketing'),
  ('00000000-0000-4000-8000-000000003103', 'finance'),
  ('00000000-0000-4000-8000-000000003104', 'marketing_manager');
insert into public.projects (id, slug, name, status) values
  ('00000000-0000-4000-8000-000000003111', 'proyek-uji-booking', 'Proyek Uji Booking', 'tersedia');
insert into public.units (id, project_id, block, number, code, price) values
  ('00000000-0000-4000-8000-000000003121', '00000000-0000-4000-8000-000000003111', 'B', '1', 'B-1', 600000000),
  ('00000000-0000-4000-8000-000000003122', '00000000-0000-4000-8000-000000003111', 'B', '2', 'B-2', 600000000);
insert into public.leads (id, full_name, phone, source_kind, owner_id) values
  ('00000000-0000-4000-8000-000000003131', 'Pembeli Booking', '081311110001', 'manual', '00000000-0000-4000-8000-000000003101'),
  ('00000000-0000-4000-8000-000000003132', 'Pembeli Lain', '081311110002', 'manual', '00000000-0000-4000-8000-000000003102');
update public.unit_settings set booking_fee = 5000000, booking_proof_hours = 24;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003101', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003101", "role": "authenticated"}', true);
select throws_ok(
  $$select public.book_unit('00000000-0000-4000-8000-000000003121', '00000000-0000-4000-8000-000000003132', 'kpr')$$,
  '22023', 'Lead tidak ditemukan atau bukan milik Anda.', 'marketing tidak bisa booking untuk lead marketing lain'
);
select lives_ok(
  $$select public.book_unit('00000000-0000-4000-8000-000000003121', '00000000-0000-4000-8000-000000003131', 'kpr')$$,
  'marketing booking unit untuk lead miliknya'
);
reset role;

select results_eq(
  $$select status::text from public.units where id = '00000000-0000-4000-8000-000000003121'$$,
  $$values ('booking'::text)$$, 'unit terkunci saat booking'
);
select is(
  (select stage::text from public.leads where id = '00000000-0000-4000-8000-000000003131'),
  'booking_fee', 'lead masuk tahap booking fee'
);
select results_eq(
  $$select booking_fee, final_price, booking_fee_status::text from public.deals where unit_id = '00000000-0000-4000-8000-000000003121'$$,
  $$values (5000000::bigint, 600000000::bigint, 'menunggu_bukti'::text)$$,
  'booking memakai harga unit dan booking fee dari pengaturan'
);
select matches((select code from public.deals limit 1), '^BK-\d{6}-\d{4}$', 'kode booking otomatis');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003102', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003102", "role": "authenticated"}', true);
select throws_ok(
  $$select public.book_unit('00000000-0000-4000-8000-000000003121', '00000000-0000-4000-8000-000000003132', 'cash_keras')$$,
  '22023', 'Unit sudah tidak tersedia.', 'unit yang sudah dibooking tidak bisa dibooking lagi'
);
select is((select count(*)::int from public.deal_list()), 0, 'marketing lain tidak melihat booking itu');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003101', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003101", "role": "authenticated"}', true);
select throws_ok(
  $$select public.submit_booking_proof((select id from public.deals limit 1), 'lain/bukti.pdf', current_date)$$,
  '22023', 'Unggah bukti transfer dulu.', 'bukti wajib ada di folder booking'
);
reset role;
insert into storage.objects (bucket_id, name)
select 'sales-documents', id::text || '/booking-uji.pdf' from public.deals limit 1;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003101', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003101", "role": "authenticated"}', true);
select lives_ok(
  $$select public.submit_booking_proof((select id from public.deals limit 1), (select id::text || '/booking-uji.pdf' from public.deals limit 1), (now() at time zone 'Asia/Jakarta')::date)$$,
  'marketing mengirim bukti booking fee'
);
select throws_ok(
  $$select public.verify_booking_fee((select id from public.deals limit 1), true)$$,
  '42501', null, 'marketing tidak bisa memverifikasi booking fee'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003103', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003103", "role": "authenticated"}', true);
select lives_ok($$select public.verify_booking_fee((select id from public.deals limit 1), true)$$, 'keuangan menerima booking fee');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003104', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003104", "role": "authenticated"}', true);
select throws_ok(
  $$select public.cancel_booking((select id from public.deals limit 1), 'Konsumen mundur.')$$,
  '22023', null, 'booking terverifikasi tidak bisa dibatalkan langsung'
);
reset role;

insert into public.deals (lead_id, unit_id, project_id, list_price, final_price, payment_method, booking_fee, booking_due_at)
values ('00000000-0000-4000-8000-000000003132', '00000000-0000-4000-8000-000000003122', '00000000-0000-4000-8000-000000003111',
  600000000, 600000000, 'kpr', 5000000, now() - interval '1 minute');
update public.units set status = 'booking' where id = '00000000-0000-4000-8000-000000003122';
select ok(public.expire_unpaid_bookings() >= 1, 'booking tanpa bukti sampai batas waktu dibatalkan');
select is(
  (select status::text from public.units where id = '00000000-0000-4000-8000-000000003122'),
  'tersedia', 'unit tersedia lagi setelah booking kedaluwarsa'
);

select * from finish();
rollback;
