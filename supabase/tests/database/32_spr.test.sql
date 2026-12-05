begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000003201', 'marketing-spr@kis.test'),
  ('00000000-0000-4000-8000-000000003202', 'owner-spr@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000003201', 'marketing'),
  ('00000000-0000-4000-8000-000000003202', 'owner');
insert into public.projects (id, slug, name, status) values
  ('00000000-0000-4000-8000-000000003211', 'proyek-uji-spr', 'Proyek Uji SPR', 'tersedia');
insert into public.units (id, project_id, block, number, code, price, status) values
  ('00000000-0000-4000-8000-000000003221', '00000000-0000-4000-8000-000000003211', 'S', '1', 'S-1', 600000000, 'booking');
insert into public.leads (id, full_name, phone, source_kind, owner_id) values
  ('00000000-0000-4000-8000-000000003231', 'Pembeli SPR', '081322220001', 'manual', '00000000-0000-4000-8000-000000003201');
insert into public.deals (id, lead_id, unit_id, project_id, marketing_id, list_price, final_price, payment_method, booking_fee, booking_due_at, booking_fee_status)
values ('00000000-0000-4000-8000-000000003241', '00000000-0000-4000-8000-000000003231', '00000000-0000-4000-8000-000000003221',
  '00000000-0000-4000-8000-000000003211', '00000000-0000-4000-8000-000000003201', 600000000, 600000000, 'kpr', 5000000,
  now() + interval '1 day', 'menunggu_verifikasi');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003201', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003201", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_spr('00000000-0000-4000-8000-000000003241', 'Pembeli SPR', '3216010101010001', 'Jl. Uji No. 1, Bekasi')$$,
  '22023', 'SPR dibuat setelah booking fee diterima keuangan.', 'SPR menunggu booking fee diterima'
);
reset role;
update public.deals set booking_fee_status = 'terverifikasi' where id = '00000000-0000-4000-8000-000000003241';

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003201', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003201", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_spr('00000000-0000-4000-8000-000000003241', 'Pembeli SPR', '3216010101010001', 'Jl. Uji No. 1, Bekasi')$$,
  '22023', 'Owner belum mengisi syarat SPR. Hubungi owner.', 'SPR butuh syarat dari owner'
);
reset role;
update public.sales_settings set spr_terms = 'Syarat uji: harga mengikat setelah SPR ditandatangani kedua pihak.';

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003201', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003201", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_spr('00000000-0000-4000-8000-000000003241', 'Pembeli SPR', '1234', 'Jl. Uji No. 1, Bekasi')$$,
  '22023', 'NIK harus 16 angka.', 'NIK wajib 16 angka'
);
select lives_ok(
  $$select public.request_spr('00000000-0000-4000-8000-000000003241', 'Pembeli SPR', '3216010101010001', 'Jl. Uji No. 1, Bekasi')$$,
  'marketing mengajukan SPR'
);
select throws_ok(
  $$select public.request_spr('00000000-0000-4000-8000-000000003241', 'Pembeli SPR', '3216010101010001', 'Jl. Uji No. 1, Bekasi')$$,
  '22023', 'SPR sudah diajukan atau disetujui.', 'SPR tidak bisa diajukan dua kali'
);
reset role;

select is(
  (select count(*)::int from public.approval_tasks t
   join public.spr_requests r on r.id = t.doc_id
   where t.doc_type = 'spr' and r.deal_id = '00000000-0000-4000-8000-000000003241' and t.status = 'menunggu'),
  1, 'pengajuan SPR membuat tugas persetujuan'
);
select throws_ok(
  $$select public.decide_spr('00000000-0000-4000-8000-000000003201', (select id from public.spr_requests limit 1), 'disetujui')$$,
  '42501', 'Pengajuan sendiri tidak bisa diputuskan sendiri.', 'pengaju tidak bisa menyetujui SPR sendiri'
);
select lives_ok(
  $$select public.decide_spr('00000000-0000-4000-8000-000000003202', (select id from public.spr_requests limit 1), 'disetujui')$$,
  'owner menyetujui SPR'
);
select matches(
  (select spr_number from public.deals where id = '00000000-0000-4000-8000-000000003241'),
  '^SPR/KIS/\d{4}/\d{2}/\d{4}$', 'nomor SPR dibuat saat disetujui'
);
select ok(
  (select (public.verify_approval(verify_code) ->> 'matches')::boolean
   from public.approval_stamps where doc_type = 'spr' limit 1),
  'cap persetujuan SPR bisa diverifikasi'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003201', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003201", "role": "authenticated"}', true);
select throws_ok(
  $$select public.record_spr_signed('00000000-0000-4000-8000-000000003241', 'lain/spr.pdf', 'EMT-0001')$$,
  '22023', 'Unggah PDF SPR bertanda tangan dulu.', 'SPR bermeterai wajib PDF di folder booking'
);
reset role;

select * from finish();
rollback;
