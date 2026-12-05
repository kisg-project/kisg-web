begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000003901', 'marketing-pindah@kis.test'),
  ('00000000-0000-4000-8000-000000003902', 'owner-pindah@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000003901', 'marketing'),
  ('00000000-0000-4000-8000-000000003902', 'owner');
insert into public.projects (id, slug, name, status) values
  ('00000000-0000-4000-8000-000000003911', 'proyek-uji-pindah', 'Proyek Uji Pindah', 'tersedia');
insert into public.units (id, project_id, block, number, code, price, status) values
  ('00000000-0000-4000-8000-000000003921', '00000000-0000-4000-8000-000000003911', 'P', '1', 'PD-1', 500000000, 'booking'),
  ('00000000-0000-4000-8000-000000003922', '00000000-0000-4000-8000-000000003911', 'P', '2', 'PD-2', 600000000, 'tersedia'),
  ('00000000-0000-4000-8000-000000003923', '00000000-0000-4000-8000-000000003911', 'P', '3', 'PD-3', 550000000, 'booking');
insert into public.leads (id, full_name, phone, source_kind, owner_id, stage) values
  ('00000000-0000-4000-8000-000000003931', 'Pembeli Pindah', '081311110001', 'manual', '00000000-0000-4000-8000-000000003901', 'booking_fee');
insert into public.deals (id, lead_id, unit_id, project_id, marketing_id, list_price, discount, final_price, payment_method, booking_fee, booking_due_at, booking_fee_status, status, spr_status)
values ('00000000-0000-4000-8000-000000003941', '00000000-0000-4000-8000-000000003931', '00000000-0000-4000-8000-000000003921',
  '00000000-0000-4000-8000-000000003911', '00000000-0000-4000-8000-000000003901', 500000000, 10000000, 490000000, 'kpr', 5000000,
  now() + interval '1 day', 'terverifikasi', 'spr', 'disetujui');
insert into public.deal_buyers (deal_id, full_name, nik, address, phone) values
  ('00000000-0000-4000-8000-000000003941', 'Pembeli Pindah', '3216010101010021', 'Jl. Uji Pindah No. 1, Bekasi', '+6281311110001');
insert into public.payment_schedules (id, deal_id, seq, kind, label, amount, paid_amount, status, created_by) values
  ('00000000-0000-4000-8000-000000003951', '00000000-0000-4000-8000-000000003941', 1, 'uang_muka', 'Uang muka', 45000000, 20000000, 'sebagian', '00000000-0000-4000-8000-000000003901');
insert into public.customer_payments (schedule_id, deal_id, amount, paid_on, proof_path, status) values
  ('00000000-0000-4000-8000-000000003951', '00000000-0000-4000-8000-000000003941', 20000000, current_date, '00000000-0000-4000-8000-000000003941/bayar-1.pdf', 'diterima');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003901', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003901", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_unit_transfer('00000000-0000-4000-8000-000000003941', '00000000-0000-4000-8000-000000003923', 'Konsumen ingin unit hook dekat taman.')$$,
  '22023', 'Pilih unit lain yang masih tersedia.', 'unit tujuan harus tersedia'
);
select throws_ok(
  $$select public.request_unit_transfer('00000000-0000-4000-8000-000000003941', '00000000-0000-4000-8000-000000003922', 'Pendek')$$,
  '22023', 'Tulis alasan pindah unit, 10 sampai 500 huruf.', 'alasan pindah unit minimal 10 huruf'
);
select lives_ok(
  $$select public.request_unit_transfer('00000000-0000-4000-8000-000000003941', '00000000-0000-4000-8000-000000003922', 'Konsumen ingin unit hook dekat taman.')$$,
  'marketing mengajukan pindah unit'
);
select throws_ok(
  $$select public.request_unit_transfer('00000000-0000-4000-8000-000000003941', '00000000-0000-4000-8000-000000003922', 'Konsumen ingin unit hook dekat taman.')$$,
  '22023', 'Pindah unit booking ini sudah diajukan.', 'pindah unit tidak bisa diajukan dua kali'
);
reset role;
select results_eq(
  $$select credit_amount, new_list_price, discount from public.transfer_requests$$,
  $$values (25000000::bigint, 600000000::bigint, 10000000::bigint)$$,
  'uang masuk dan diskon terbawa ke unit tujuan'
);
select throws_ok(
  $$select public.decide_unit_transfer('00000000-0000-4000-8000-000000003901', (select id from public.transfer_requests limit 1), 'disetujui')$$,
  '42501', 'Pengajuan sendiri tidak bisa diputuskan sendiri.', 'pengaju tidak menyetujui pindah unit sendiri'
);
select lives_ok(
  $$select public.decide_unit_transfer('00000000-0000-4000-8000-000000003902', (select id from public.transfer_requests limit 1), 'disetujui')$$,
  'owner menyetujui pindah unit'
);
select results_eq(
  $$select d.status::text, u.status::text from public.deals d join public.units u on u.id = d.unit_id
    where d.id = '00000000-0000-4000-8000-000000003941'$$,
  $$values ('batal'::text, 'tersedia'::text)$$,
  'booking lama batal dan unit lama tersedia'
);
select results_eq(
  $$select d.status::text, d.booking_fee, d.booking_fee_status::text, d.final_price, u.status::text, b.nik
    from public.transfer_requests r
    join public.deals d on d.id = r.new_deal_id
    join public.units u on u.id = d.unit_id
    join public.deal_buyers b on b.deal_id = d.id$$,
  $$values ('booking'::text, 25000000::bigint, 'terverifikasi'::text, 590000000::bigint, 'booking'::text, '3216010101010021'::text)$$,
  'booking baru di unit tujuan membawa uang masuk dan data pembeli'
);

select * from finish();
rollback;