begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000003701', 'marketing-akad@kis.test'),
  ('00000000-0000-4000-8000-000000003702', 'keuangan-akad@kis.test'),
  ('00000000-0000-4000-8000-000000003703', 'manajer-akad@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000003701', 'marketing'),
  ('00000000-0000-4000-8000-000000003702', 'finance'),
  ('00000000-0000-4000-8000-000000003703', 'marketing_manager');
insert into public.projects (id, slug, name, status) values
  ('00000000-0000-4000-8000-000000003711', 'proyek-uji-akad', 'Proyek Uji Akad', 'tersedia');
insert into public.units (id, project_id, block, number, code, price, status) values
  ('00000000-0000-4000-8000-000000003721', '00000000-0000-4000-8000-000000003711', 'A', '1', 'AK-1', 500000000, 'booking'),
  ('00000000-0000-4000-8000-000000003722', '00000000-0000-4000-8000-000000003711', 'A', '2', 'AK-2', 500000000, 'booking');
insert into public.leads (id, full_name, phone, source_kind, owner_id, stage) values
  ('00000000-0000-4000-8000-000000003731', 'Pembeli Akad', '081388880001', 'manual', '00000000-0000-4000-8000-000000003701', 'booking_fee'),
  ('00000000-0000-4000-8000-000000003732', 'Pembeli Akad KPR', '081388880002', 'manual', '00000000-0000-4000-8000-000000003701', 'booking_fee');
insert into public.deals (id, lead_id, unit_id, project_id, marketing_id, list_price, final_price, payment_method, booking_fee, booking_due_at, booking_fee_status, status, spr_status, ppjb_status) values
  ('00000000-0000-4000-8000-000000003741', '00000000-0000-4000-8000-000000003731', '00000000-0000-4000-8000-000000003721',
   '00000000-0000-4000-8000-000000003711', '00000000-0000-4000-8000-000000003701', 500000000, 500000000, 'cash_keras', 5000000,
   now() + interval '1 day', 'terverifikasi', 'ppjb', 'ditandatangani', 'disetujui'),
  ('00000000-0000-4000-8000-000000003742', '00000000-0000-4000-8000-000000003732', '00000000-0000-4000-8000-000000003722',
   '00000000-0000-4000-8000-000000003711', '00000000-0000-4000-8000-000000003701', 500000000, 500000000, 'kpr', 5000000,
   now() + interval '1 day', 'terverifikasi', 'ppjb', 'ditandatangani', 'ditandatangani');
insert into public.payment_schedules (deal_id, seq, kind, label, amount, paid_amount, status, created_by) values
  ('00000000-0000-4000-8000-000000003741', 1, 'booking_fee', 'Booking fee', 5000000, 5000000, 'lunas', '00000000-0000-4000-8000-000000003701'),
  ('00000000-0000-4000-8000-000000003741', 2, 'pelunasan', 'Pelunasan', 495000000, 0, 'belum_bayar', '00000000-0000-4000-8000-000000003701'),
  ('00000000-0000-4000-8000-000000003742', 1, 'booking_fee', 'Booking fee', 5000000, 5000000, 'lunas', '00000000-0000-4000-8000-000000003701'),
  ('00000000-0000-4000-8000-000000003742', 2, 'pencairan_kpr', 'Pencairan KPR bank', 495000000, 0, 'belum_bayar', '00000000-0000-4000-8000-000000003701');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003702', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003702", "role": "authenticated"}', true);
select throws_ok(
  $$select public.record_akad('00000000-0000-4000-8000-000000003741', (now() at time zone 'Asia/Jakarta')::date, 'AJB-01/2026', (now() at time zone 'Asia/Jakarta')::date, 'Notaris Uji')$$,
  '22023', 'Akad dicatat setelah PPJB bertanda tangan dan bermeterai.', 'akad menunggu PPJB bermeterai'
);
reset role;
update public.deals set ppjb_status = 'ditandatangani' where id = '00000000-0000-4000-8000-000000003741';

set local role authenticated;
select throws_ok(
  $$select public.record_akad('00000000-0000-4000-8000-000000003741', (now() at time zone 'Asia/Jakarta')::date, 'AJB-01/2026', (now() at time zone 'Asia/Jakarta')::date, 'Notaris Uji')$$,
  '22023', 'Masih ada tagihan konsumen yang belum lunas.', 'akad menunggu tagihan lunas'
);
select throws_ok(
  $$select public.record_akad('00000000-0000-4000-8000-000000003742', (now() at time zone 'Asia/Jakarta')::date, 'AJB-02/2026', (now() at time zone 'Asia/Jakarta')::date, 'Notaris Uji')$$,
  '22023', 'Catat akad kredit di proses KPR dulu.', 'akad KPR menunggu akad kredit di bank'
);
reset role;
update public.payment_schedules set paid_amount = amount, status = 'lunas' where deal_id = '00000000-0000-4000-8000-000000003741';

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003701', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003701", "role": "authenticated"}', true);
select throws_ok(
  $$select public.record_akad('00000000-0000-4000-8000-000000003741', (now() at time zone 'Asia/Jakarta')::date, 'AJB-01/2026', (now() at time zone 'Asia/Jakarta')::date, 'Notaris Uji')$$,
  '42501', null, 'marketing tidak bisa mencatat akad'
);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003702', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003702", "role": "authenticated"}', true);
select throws_ok(
  $$select public.record_akad('00000000-0000-4000-8000-000000003741', (now() at time zone 'Asia/Jakarta')::date, 'AJB-01/2026', (now() at time zone 'Asia/Jakarta')::date, 'Notaris Uji', 'lain/ajb-1.pdf')$$,
  '22023', 'Scan akta AJB tidak dikenal. Unggah ulang.', 'scan AJB wajib di folder booking'
);
select lives_ok(
  $$select public.record_akad('00000000-0000-4000-8000-000000003741', (now() at time zone 'Asia/Jakarta')::date, 'AJB-01/2026', (now() at time zone 'Asia/Jakarta')::date, 'Notaris Uji')$$,
  'keuangan mencatat akad'
);
reset role;
select results_eq(
  $$select d.status::text, u.status::text, l.stage::text from public.deals d
    join public.units u on u.id = d.unit_id join public.leads l on l.id = d.lead_id
    where d.id = '00000000-0000-4000-8000-000000003741'$$,
  $$values ('akad'::text, 'terjual'::text, 'akad'::text)$$,
  'akad membuat booking akad, unit terjual, dan lead akad'
);

set local role authenticated;
select throws_ok(
  $$select public.record_handover('00000000-0000-4000-8000-000000003741', (now() at time zone 'Asia/Jakarta')::date, 2::smallint)$$,
  '42501', null, 'keuangan tidak mencatat serah terima'
);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003703', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003703", "role": "authenticated"}', true);
select throws_ok(
  $$select public.record_handover('00000000-0000-4000-8000-000000003741', (now() at time zone 'Asia/Jakarta')::date + 1, 2::smallint)$$,
  '22023', 'Tanggal serah terima antara tanggal akad dan hari ini.', 'tanggal serah terima tidak di masa depan'
);
select throws_ok(
  $$select public.record_handover('00000000-0000-4000-8000-000000003741', (now() at time zone 'Asia/Jakarta')::date, 0::smallint)$$,
  '22023', 'Isi jumlah kunci, 1 sampai 50.', 'jumlah kunci wajib'
);
select matches(
  public.record_handover('00000000-0000-4000-8000-000000003741', (now() at time zone 'Asia/Jakarta')::date, 3::smallint, '1234 kWh', '56 m3', 'Unit bersih'),
  '^BAST/KIS/\d{4}/\d{2}/\d{4}$', 'serah terima membuat nomor BAST'
);
select throws_ok(
  $$select public.record_bast_signed('00000000-0000-4000-8000-000000003741', '00000000-0000-4000-8000-000000003741/spr-1.pdf')$$,
  '22023', 'Unggah PDF BAST bertanda tangan dulu.', 'BAST bertanda tangan wajib file BAST'
);
reset role;
select is(
  (select status::text from public.deals where id = '00000000-0000-4000-8000-000000003741'),
  'serah_terima', 'booking pindah ke serah terima'
);

select * from finish();
rollback;