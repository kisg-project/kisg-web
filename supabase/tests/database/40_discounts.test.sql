begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000004001', 'marketing-diskon@kis.test'),
  ('00000000-0000-4000-8000-000000004002', 'owner-diskon@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000004001', 'marketing'),
  ('00000000-0000-4000-8000-000000004002', 'owner');
insert into public.projects (id, slug, name, status) values
  ('00000000-0000-4000-8000-000000004011', 'proyek-uji-diskon', 'Proyek Uji Diskon', 'tersedia');
insert into public.units (id, project_id, block, number, code, price, status) values
  ('00000000-0000-4000-8000-000000004021', '00000000-0000-4000-8000-000000004011', 'D', '1', 'DS-1', 500000000, 'booking');
insert into public.leads (id, full_name, phone, source_kind, owner_id, stage) values
  ('00000000-0000-4000-8000-000000004031', 'Pembeli Diskon', '081322220009', 'manual', '00000000-0000-4000-8000-000000004001', 'booking_fee');
insert into public.deals (id, lead_id, unit_id, project_id, marketing_id, list_price, final_price, payment_method, booking_fee, booking_due_at, booking_fee_status)
values ('00000000-0000-4000-8000-000000004041', '00000000-0000-4000-8000-000000004031', '00000000-0000-4000-8000-000000004021',
  '00000000-0000-4000-8000-000000004011', '00000000-0000-4000-8000-000000004001', 500000000, 500000000, 'kpr', 5000000,
  now() + interval '1 day', 'terverifikasi');
update public.sales_settings set discount_max_marketing = 2, discount_max_manager = 5;
insert into public.sales_promos (id, name, kind, amount, starts_on, ends_on) values
  ('00000000-0000-4000-8000-000000004051', 'Promo Uji', 'nominal', 7000000, current_date - 1, current_date + 30);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004001', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004001", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_discount('00000000-0000-4000-8000-000000004041', 5000000::bigint)$$,
  '22023', 'Tulis alasan diskon, minimal 10 huruf.', 'diskon manual wajib alasan'
);
select is(
  (public.request_discount('00000000-0000-4000-8000-000000004041', 5000000::bigint, 'Pembelian tunai lebih cepat.') ->> 'applied')::boolean,
  true, 'diskon 1 persen dalam batas marketing langsung berlaku'
);
select is(
  (public.request_discount('00000000-0000-4000-8000-000000004041', 10000000::bigint, 'Konsumen membawa dua referensi.') ->> 'applied')::boolean,
  false, 'diskon total 3 persen melewati batas marketing dan menunggu persetujuan'
);
select throws_ok(
  $$select public.request_discount('00000000-0000-4000-8000-000000004041', 1000000::bigint, 'Tambahan diskon untuk konsumen.')$$,
  '22023', 'Diskon booking ini masih menunggu persetujuan.', 'tidak bisa mengajukan diskon baru selama ada yang menunggu'
);
reset role;
select is(
  (select final_price from public.deals where id = '00000000-0000-4000-8000-000000004041'),
  495000000::bigint, 'harga hanya berubah oleh diskon yang sudah berlaku'
);
select throws_ok(
  $$select public.decide_discount('00000000-0000-4000-8000-000000004001', (select id from public.discount_requests where status = 'menunggu'), 'disetujui')$$,
  '42501', 'Pengajuan sendiri tidak bisa diputuskan sendiri.', 'pengaju tidak menyetujui diskon sendiri'
);
select public.decide_discount('00000000-0000-4000-8000-000000004002', (select id from public.discount_requests where status = 'menunggu'), 'disetujui');
select results_eq(
  $$select discount, final_price from public.deals where id = '00000000-0000-4000-8000-000000004041'$$,
  $$values (15000000::bigint, 485000000::bigint)$$,
  'diskon yang disetujui owner berlaku'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004001', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004001", "role": "authenticated"}', true);
select is(
  (public.request_discount('00000000-0000-4000-8000-000000004041', null, null, '00000000-0000-4000-8000-000000004051') ->> 'amount')::bigint,
  7000000::bigint, 'promo nominal langsung berlaku'
);
select throws_ok(
  $$select public.request_discount('00000000-0000-4000-8000-000000004041', null, null, '00000000-0000-4000-8000-000000004051')$$,
  '22023', 'Promo ini sudah dipakai di booking ini.', 'promo tidak bisa dipakai dua kali'
);
reset role;
insert into public.payment_schedules (deal_id, seq, kind, label, amount, created_by) values
  ('00000000-0000-4000-8000-000000004041', 1, 'pencairan_kpr', 'Pencairan KPR bank', 478000000, '00000000-0000-4000-8000-000000004001');

set local role authenticated;
select throws_ok(
  $$select public.request_discount('00000000-0000-4000-8000-000000004041', 1000000::bigint, 'Diskon setelah jadwal dibuat.')$$,
  '22023', 'Diskon hanya bisa diberikan sebelum SPR disetujui dan jadwal bayar dibuat.', 'diskon terkunci setelah jadwal bayar dibuat'
);
reset role;

select * from finish();
rollback;