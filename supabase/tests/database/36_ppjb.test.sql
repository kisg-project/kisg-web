begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000003601', 'marketing-ppjb@kis.test'),
  ('00000000-0000-4000-8000-000000003602', 'owner-ppjb@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000003601', 'marketing'),
  ('00000000-0000-4000-8000-000000003602', 'owner');
insert into public.projects (id, slug, name, status) values
  ('00000000-0000-4000-8000-000000003611', 'proyek-uji-ppjb', 'Proyek Uji PPJB', 'tersedia');
insert into public.units (id, project_id, block, number, code, price, status) values
  ('00000000-0000-4000-8000-000000003621', '00000000-0000-4000-8000-000000003611', 'P', '1', 'P-1', 600000000, 'booking');
insert into public.leads (id, full_name, phone, source_kind, owner_id) values
  ('00000000-0000-4000-8000-000000003631', 'Pembeli PPJB', '081377770001', 'manual', '00000000-0000-4000-8000-000000003601');
insert into public.deals (id, lead_id, unit_id, project_id, marketing_id, list_price, final_price, payment_method, booking_fee, booking_due_at, booking_fee_status, status, spr_status, spr_number)
values ('00000000-0000-4000-8000-000000003641', '00000000-0000-4000-8000-000000003631', '00000000-0000-4000-8000-000000003621',
  '00000000-0000-4000-8000-000000003611', '00000000-0000-4000-8000-000000003601', 600000000, 600000000, 'cash_bertahap', 5000000,
  now() + interval '1 day', 'terverifikasi', 'spr', 'disetujui', 'SPR/KIS/2026/12/0901');
insert into public.deal_buyers (deal_id, full_name, nik, address, phone) values
  ('00000000-0000-4000-8000-000000003641', 'Pembeli PPJB', '3216010101010009', 'Jl. Uji No. 9, Bekasi', '+6281377770001');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003601', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003601", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_ppjb('00000000-0000-4000-8000-000000003641')$$,
  '22023', 'PPJB dibuat setelah SPR bertanda tangan dan bermeterai.', 'PPJB menunggu SPR bermeterai'
);
reset role;
update public.deals set spr_status = 'ditandatangani' where id = '00000000-0000-4000-8000-000000003641';

set local role authenticated;
select throws_ok(
  $$select public.request_ppjb('00000000-0000-4000-8000-000000003641')$$,
  '22023', 'Buat jadwal bayar dulu sebelum PPJB.', 'PPJB butuh jadwal bayar'
);
reset role;
insert into public.payment_schedules (deal_id, seq, kind, label, amount, due_date, created_by) values
  ('00000000-0000-4000-8000-000000003641', 1, 'booking_fee', 'Booking fee', 5000000, current_date, '00000000-0000-4000-8000-000000003601'),
  ('00000000-0000-4000-8000-000000003641', 2, 'angsuran', 'Angsuran 1', 595000000, current_date + 30, '00000000-0000-4000-8000-000000003601');

set local role authenticated;
select throws_ok(
  $$select public.request_ppjb('00000000-0000-4000-8000-000000003641')$$,
  '22023', 'Owner belum mengisi isi PPJB dan penandatangan perusahaan. Hubungi owner.', 'PPJB butuh isi dari owner'
);
reset role;
update public.sales_settings
set ppjb_terms = 'Pasal uji: penjual dan pembeli sepakat mengikatkan diri untuk jual beli.',
    ppjb_signer_name = 'Direktur Uji', ppjb_signer_title = 'Direktur Utama';

set local role authenticated;
select lives_ok(
  $$select public.request_ppjb('00000000-0000-4000-8000-000000003641')$$,
  'marketing mengajukan PPJB'
);
select throws_ok(
  $$select public.request_ppjb('00000000-0000-4000-8000-000000003641')$$,
  '22023', 'PPJB sudah diajukan atau disetujui.', 'PPJB tidak bisa diajukan dua kali'
);
reset role;
select is(
  (select count(*)::int from public.approval_tasks t
   join public.ppjb_requests r on r.id = t.doc_id
   where t.doc_type = 'ppjb' and r.deal_id = '00000000-0000-4000-8000-000000003641' and t.status = 'menunggu'),
  1, 'pengajuan PPJB membuat tugas persetujuan'
);
select throws_ok(
  $$select public.decide_ppjb('00000000-0000-4000-8000-000000003601', (select id from public.ppjb_requests limit 1), 'disetujui')$$,
  '42501', 'Pengajuan sendiri tidak bisa diputuskan sendiri.', 'pengaju tidak bisa menyetujui PPJB sendiri'
);
select lives_ok(
  $$select public.decide_ppjb('00000000-0000-4000-8000-000000003602', (select id from public.ppjb_requests limit 1), 'disetujui')$$,
  'owner menyetujui PPJB'
);
select results_eq(
  $$select status::text, ppjb_status::text from public.deals where id = '00000000-0000-4000-8000-000000003641'$$,
  $$values ('ppjb'::text, 'disetujui'::text)$$,
  'booking pindah ke tahap PPJB'
);
select matches(
  (select ppjb_number from public.deals where id = '00000000-0000-4000-8000-000000003641'),
  '^PPJB/KIS/\d{4}/\d{2}/\d{4}$', 'nomor PPJB dibuat saat disetujui'
);
select ok(
  (select (public.verify_approval(verify_code) ->> 'matches')::boolean
   from public.approval_stamps where doc_type = 'ppjb' limit 1),
  'cap persetujuan PPJB bisa diverifikasi'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003601', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003601", "role": "authenticated"}', true);
select throws_ok(
  $$select public.record_ppjb_signed('00000000-0000-4000-8000-000000003641', '00000000-0000-4000-8000-000000003641/spr-1.pdf', 'EMT-0002')$$,
  '22023', 'Unggah PDF PPJB bertanda tangan dulu.', 'PPJB bermeterai wajib file PPJB di folder booking'
);
reset role;

select * from finish();
rollback;