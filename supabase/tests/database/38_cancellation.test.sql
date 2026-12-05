begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000003801', 'marketing-batal@kis.test'),
  ('00000000-0000-4000-8000-000000003802', 'owner-batal@kis.test'),
  ('00000000-0000-4000-8000-000000003803', 'keuangan-batal@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000003801', 'marketing'),
  ('00000000-0000-4000-8000-000000003802', 'owner'),
  ('00000000-0000-4000-8000-000000003803', 'finance');
insert into public.projects (id, slug, name, status) values
  ('00000000-0000-4000-8000-000000003811', 'proyek-uji-batal', 'Proyek Uji Batal', 'tersedia');
insert into public.units (id, project_id, block, number, code, price, status) values
  ('00000000-0000-4000-8000-000000003821', '00000000-0000-4000-8000-000000003811', 'B', '1', 'BT-1', 500000000, 'booking');
insert into public.leads (id, full_name, phone, source_kind, owner_id, stage) values
  ('00000000-0000-4000-8000-000000003831', 'Pembeli Batal', '081399990001', 'manual', '00000000-0000-4000-8000-000000003801', 'booking_fee');
insert into public.deals (id, lead_id, unit_id, project_id, marketing_id, list_price, final_price, payment_method, booking_fee, booking_due_at, booking_fee_status, status, spr_status)
values ('00000000-0000-4000-8000-000000003841', '00000000-0000-4000-8000-000000003831', '00000000-0000-4000-8000-000000003821',
  '00000000-0000-4000-8000-000000003811', '00000000-0000-4000-8000-000000003801', 500000000, 500000000, 'cash_bertahap', 5000000,
  now() + interval '1 day', 'menunggu_verifikasi', 'booking', 'draf');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003801', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003801", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_cancellation('00000000-0000-4000-8000-000000003841', 'Konsumen pindah kerja ke luar kota.')$$,
  '22023', 'Booking fee belum diterima. Batalkan langsung dari daftar booking.', 'pembatalan berbayar menunggu booking fee diterima'
);
reset role;
update public.deals set booking_fee_status = 'terverifikasi', status = 'spr', spr_status = 'disetujui'
where id = '00000000-0000-4000-8000-000000003841';
insert into public.payment_schedules (id, deal_id, seq, kind, label, amount, paid_amount, status, created_by) values
  ('00000000-0000-4000-8000-000000003851', '00000000-0000-4000-8000-000000003841', 1, 'angsuran', 'Angsuran 1', 100000000, 50000000, 'sebagian', '00000000-0000-4000-8000-000000003801');
insert into public.customer_payments (schedule_id, deal_id, amount, paid_on, proof_path, status) values
  ('00000000-0000-4000-8000-000000003851', '00000000-0000-4000-8000-000000003841', 50000000, current_date, '00000000-0000-4000-8000-000000003841/bayar-1.pdf', 'diterima');

set local role authenticated;
select throws_ok(
  $$select public.request_cancellation('00000000-0000-4000-8000-000000003841', 'Konsumen pindah kerja ke luar kota.')$$,
  '22023', 'Owner belum mengisi aturan pembatalan. Hubungi owner.', 'pembatalan butuh aturan dari owner'
);
reset role;
update public.sales_settings
set cancel_fee_forfeit = true, cancel_penalty_booking = 0, cancel_penalty_spr = 10, cancel_penalty_ppjb = 25;

set local role authenticated;
select throws_ok(
  $$select public.request_cancellation('00000000-0000-4000-8000-000000003841', 'Pendek')$$,
  '22023', 'Tulis alasan pembatalan, 10 sampai 500 huruf.', 'alasan pembatalan minimal 10 huruf'
);
select lives_ok(
  $$select public.request_cancellation('00000000-0000-4000-8000-000000003841', 'Konsumen pindah kerja ke luar kota.')$$,
  'marketing mengajukan pembatalan'
);
select throws_ok(
  $$select public.request_cancellation('00000000-0000-4000-8000-000000003841', 'Konsumen pindah kerja ke luar kota.')$$,
  '22023', 'Pembatalan booking ini sudah diajukan.', 'pembatalan tidak bisa diajukan dua kali'
);
reset role;
select results_eq(
  $$select paid_total, forfeit, penalty, refund_amount, stage::text from public.cancellation_requests$$,
  $$values (55000000::bigint, 5000000::bigint, 5000000::bigint, 45000000::bigint, 'spr'::text)$$,
  'refund dihitung: booking fee hangus, penalti 10 persen di tahap SPR'
);
select throws_ok(
  $$select public.decide_cancellation('00000000-0000-4000-8000-000000003801', (select id from public.cancellation_requests limit 1), 'disetujui')$$,
  '42501', 'Pengajuan sendiri tidak bisa diputuskan sendiri.', 'pengaju tidak menyetujui pembatalan sendiri'
);
select lives_ok(
  $$select public.decide_cancellation('00000000-0000-4000-8000-000000003802', (select id from public.cancellation_requests limit 1), 'disetujui')$$,
  'owner menyetujui pembatalan'
);
select results_eq(
  $$select d.status::text, u.status::text from public.deals d join public.units u on u.id = d.unit_id
    where d.id = '00000000-0000-4000-8000-000000003841'$$,
  $$values ('batal'::text, 'tersedia'::text)$$,
  'booking batal dan unit kembali tersedia'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003801', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003801", "role": "authenticated"}', true);
select throws_ok(
  $$select public.record_refund((select id from public.cancellation_requests limit 1), current_date, 'x')$$,
  '42501', null, 'marketing tidak mencatat refund'
);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003803', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003803", "role": "authenticated"}', true);
select throws_ok(
  $$select public.record_refund((select id from public.cancellation_requests limit 1), current_date, '00000000-0000-4000-8000-000000003841/bayar-1.pdf')$$,
  '22023', 'Unggah bukti transfer refund dulu.', 'refund wajib bukti transfer refund'
);
reset role;
insert into storage.objects (bucket_id, name) values ('sales-documents', '00000000-0000-4000-8000-000000003841/refund-1.pdf');

set local role authenticated;
select lives_ok(
  $$select public.record_refund((select id from public.cancellation_requests limit 1), current_date, '00000000-0000-4000-8000-000000003841/refund-1.pdf')$$,
  'keuangan mencatat refund dengan bukti'
);
reset role;
select is(
  (select count(*)::int from public.notifications where user_id = '00000000-0000-4000-8000-000000003801' and kind = 'refund_dibayar'),
  1, 'marketing mendapat notifikasi refund ditransfer'
);

select * from finish();
rollback;