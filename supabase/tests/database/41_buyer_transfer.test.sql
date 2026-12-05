begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000004101', 'marketing-alih@kis.test'),
  ('00000000-0000-4000-8000-000000004102', 'owner-alih@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000004101', 'marketing'),
  ('00000000-0000-4000-8000-000000004102', 'owner');
insert into public.projects (id, slug, name, status) values
  ('00000000-0000-4000-8000-000000004111', 'proyek-uji-alih', 'Proyek Uji Alih', 'tersedia');
insert into public.units (id, project_id, block, number, code, price, status) values
  ('00000000-0000-4000-8000-000000004121', '00000000-0000-4000-8000-000000004111', 'A', '1', 'AL-1', 500000000, 'booking');
insert into public.leads (id, full_name, phone, source_kind, owner_id, stage) values
  ('00000000-0000-4000-8000-000000004131', 'Pembeli Lama', '081322220010', 'manual', '00000000-0000-4000-8000-000000004101', 'booking_fee');
insert into public.deals (id, lead_id, unit_id, project_id, marketing_id, list_price, final_price, payment_method, booking_fee, booking_due_at, booking_fee_status)
values ('00000000-0000-4000-8000-000000004141', '00000000-0000-4000-8000-000000004131', '00000000-0000-4000-8000-000000004121',
  '00000000-0000-4000-8000-000000004111', '00000000-0000-4000-8000-000000004101', 500000000, 500000000, 'kpr', 5000000,
  now() + interval '1 day', 'terverifikasi');
update public.sales_settings set spr_terms = 'Syarat SPR uji.', name_transfer_fee = null;
insert into public.customer_documents (lead_id, kind, path, mime_type, size_bytes, status) values
  ('00000000-0000-4000-8000-000000004131', 'ktp', '00000000-0000-4000-8000-000000004131/ktp-uji.webp', 'image/webp', 1000, 'valid');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004101', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004101", "role": "authenticated"}', true);
select public.request_spr('00000000-0000-4000-8000-000000004141', 'Pembeli Lama', '3201010101010001', 'Jalan Lama Nomor 1');
reset role;
select public.decide_spr('00000000-0000-4000-8000-000000004102',
  (select id from public.spr_requests where deal_id = '00000000-0000-4000-8000-000000004141'), 'disetujui');
select is(
  (select status::text from public.deals where id = '00000000-0000-4000-8000-000000004141'),
  'spr', 'SPR pembeli lama disetujui'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004101', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004101", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_buyer_transfer('00000000-0000-4000-8000-000000004141', 'Pembeli Baru', '3201010101010002',
    'Jalan Baru Nomor 2', '+6281322220011', 'Pembeli lama pindah ke luar kota.')$$,
  '22023', 'Owner belum mengatur biaya alih nama. Hubungi owner.', 'alih nama menunggu biaya dari owner'
);
reset role;
update public.sales_settings set name_transfer_fee = 2500000;

set local role authenticated;
select throws_ok(
  $$select public.request_buyer_transfer('00000000-0000-4000-8000-000000004141', 'Pembeli Baru', '3201010101010002',
    'Jalan Baru Nomor 2', '+6281322220011', 'Pembeli lama pindah ke luar kota.')$$,
  '22023', 'Unggah bukti transfer biaya alih nama dulu.', 'biaya alih nama wajib ada buktinya'
);
reset role;
insert into storage.objects (bucket_id, name) values
  ('sales-documents', '00000000-0000-4000-8000-000000004141/alih_nama-uji.pdf');

set local role authenticated;
select throws_ok(
  $$select public.request_buyer_transfer('00000000-0000-4000-8000-000000004141', 'Pembeli Lama', '3201010101010001',
    'Jalan Lama Nomor 1', '+6281322220011', 'Pembeli lama pindah ke luar kota.', null, null, null, null,
    '00000000-0000-4000-8000-000000004141/alih_nama-uji.pdf')$$,
  '22023', 'Pembeli baru sama dengan pembeli sekarang.', 'pembeli baru harus orang lain'
);
select lives_ok(
  $$select public.request_buyer_transfer('00000000-0000-4000-8000-000000004141', 'Pembeli Baru', '3201010101010002',
    'Jalan Baru Nomor 2', '+6281322220011', 'Pembeli lama pindah ke luar kota.', null, null, null, null,
    '00000000-0000-4000-8000-000000004141/alih_nama-uji.pdf')$$,
  'marketing mengajukan alih nama dengan bukti biaya'
);
select throws_ok(
  $$select public.request_buyer_transfer('00000000-0000-4000-8000-000000004141', 'Pembeli Ketiga', '3201010101010003',
    'Jalan Ketiga Nomor 3', '+6281322220012', 'Pengajuan kedua untuk booking yang sama.', null, null, null, null,
    '00000000-0000-4000-8000-000000004141/alih_nama-uji.pdf')$$,
  '22023', 'Alih nama booking ini masih menunggu persetujuan.', 'tidak dobel selama ada yang menunggu'
);
reset role;

select throws_ok(
  $$select public.decide_buyer_transfer('00000000-0000-4000-8000-000000004101',
    (select id from public.buyer_transfer_requests where status = 'menunggu'), 'disetujui')$$,
  '42501', 'Pengajuan sendiri tidak bisa diputuskan sendiri.', 'pengaju tidak menyetujui alih nama sendiri'
);
select public.decide_buyer_transfer('00000000-0000-4000-8000-000000004102',
  (select id from public.buyer_transfer_requests where status = 'menunggu'), 'disetujui');
select results_eq(
  $$select status::text, spr_status::text, spr_number from public.deals where id = '00000000-0000-4000-8000-000000004141'$$,
  $$values ('booking', 'draf', null::text)$$,
  'booking kembali ke tahap SPR baru'
);
select results_eq(
  $$select b.full_name, b.phone, c.status::text
    from public.deal_buyers b
    cross join public.customer_documents c
    where b.deal_id = '00000000-0000-4000-8000-000000004141' and c.lead_id = '00000000-0000-4000-8000-000000004131'$$,
  $$values ('Pembeli Baru', '+6281322220011', 'ditolak')$$,
  'data pembeli berganti dan berkas lama perlu diganti'
);
select is(
  (
    select (v ->> 'superseded')::boolean and (v ->> 'matches')::boolean
    from (
      select public.verify_approval(s.verify_code) as v
      from public.approval_stamps s
      where s.doc_type = 'spr'
        and s.doc_id = (select id from public.spr_requests where deal_id = '00000000-0000-4000-8000-000000004141')
    ) x
  ),
  true, 'cap SPR lama tetap asli dan ditandai sudah diganti'
);

select * from finish();
rollback;
