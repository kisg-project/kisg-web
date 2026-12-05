begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000004201', 'marketing-penawaran@kis.test'),
  ('00000000-0000-4000-8000-000000004202', 'marketing-lain-penawaran@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000004201', 'marketing'),
  ('00000000-0000-4000-8000-000000004202', 'marketing');
insert into public.projects (id, slug, name, status) values
  ('00000000-0000-4000-8000-000000004211', 'proyek-uji-penawaran', 'Proyek Uji Penawaran', 'tersedia');
insert into public.units (id, project_id, block, number, code, price, status) values
  ('00000000-0000-4000-8000-000000004221', '00000000-0000-4000-8000-000000004211', 'P', '1', 'PW-1', 500000000, 'tersedia'),
  ('00000000-0000-4000-8000-000000004222', '00000000-0000-4000-8000-000000004211', 'P', '2', 'PW-2', 500000000, 'booking');
insert into public.leads (id, full_name, phone, source_kind, owner_id, stage, first_response_at) values
  ('00000000-0000-4000-8000-000000004231', 'Calon Penawaran', '081322220042', 'manual', '00000000-0000-4000-8000-000000004201', 'prospek', now());
update public.unit_settings set booking_fee = 5000000;
update public.sales_settings set dp_min_percent = 10;
insert into public.sales_promos (id, name, kind, amount, starts_on, ends_on) values
  ('00000000-0000-4000-8000-000000004251', 'Promo Penawaran', 'nominal', 7000000,
   (now() at time zone 'Asia/Jakarta')::date - 1, (now() at time zone 'Asia/Jakarta')::date + 30);

create function pg_temp.kpr_offer(p_unit uuid, p_down bigint, p_promo uuid)
returns uuid
language sql
as $$
  select public.create_sales_offer(
    p_lead => '00000000-0000-4000-8000-000000004231',
    p_unit => p_unit,
    p_method => 'kpr',
    p_schedule => '[{"kind":"booking_fee","label":"Booking fee","amount":5000000,"dueDate":null},
      {"kind":"uang_muka","label":"Uang muka","amount":45000000,"dueDate":null},
      {"kind":"pencairan_kpr","label":"Pencairan KPR bank","amount":443000000,"dueDate":null}]'::jsonb,
    p_valid_until => (now() at time zone 'Asia/Jakarta')::date + 14,
    p_down_payment => p_down,
    p_promo => p_promo,
    p_tenor => 15::smallint,
    p_rate => 11,
    p_monthly => 4900000,
    p_note => 'Konsumen minta unit hook.'
  )
$$;
grant execute on function pg_temp.kpr_offer(uuid, bigint, uuid) to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004202', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004202", "role": "authenticated"}', true);
select throws_ok(
  $$select pg_temp.kpr_offer('00000000-0000-4000-8000-000000004221', 50000000, '00000000-0000-4000-8000-000000004251')$$,
  '42501', 'Lead tidak ditemukan atau bukan milik Anda.', 'marketing lain tidak bisa membuat penawaran untuk lead ini'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004201', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004201", "role": "authenticated"}', true);
select throws_like(
  $$select pg_temp.kpr_offer('00000000-0000-4000-8000-000000004221', 40000000, '00000000-0000-4000-8000-000000004251')$$,
  'Uang muka minimal%', 'uang muka di bawah batas ditolak'
);
select throws_ok(
  $$select pg_temp.kpr_offer('00000000-0000-4000-8000-000000004221', 50000000, null)$$,
  '22023', 'Harga unit berubah. Hitung ulang penawaran.', 'rincian yang tidak sama dengan harga ditolak'
);
select throws_ok(
  $$select pg_temp.kpr_offer('00000000-0000-4000-8000-000000004222', 50000000, '00000000-0000-4000-8000-000000004251')$$,
  '22023', 'Unit sudah tidak tersedia.', 'unit yang sudah dibooking tidak bisa ditawarkan'
);
select throws_ok(
  $$select public.create_sales_offer(
    p_lead => '00000000-0000-4000-8000-000000004231',
    p_unit => '00000000-0000-4000-8000-000000004221',
    p_method => 'cash_keras',
    p_schedule => '[{"kind":"booking_fee","label":"Booking fee","amount":5000000},{"kind":"pelunasan","label":"Pelunasan","amount":495000000}]'::jsonb,
    p_valid_until => (now() at time zone 'Asia/Jakarta')::date + 14,
    p_months => 3::smallint
  )$$,
  '22023', 'Jumlah bulan hanya untuk cash bertahap dan inhouse.', 'cash keras tanpa jumlah bulan'
);
select isnt(
  pg_temp.kpr_offer('00000000-0000-4000-8000-000000004221', 50000000, '00000000-0000-4000-8000-000000004251'),
  null, 'penawaran KPR dengan promo tersimpan'
);
select results_eq(
  $$select number like 'PNW/KIS/%', discount, final_price, booking_fee, promo_name from public.sales_offers$$,
  $$values (true, 7000000::bigint, 493000000::bigint, 5000000::bigint, 'Promo Penawaran'::text)$$,
  'nomor, potongan promo, dan booking fee diambil dari database'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004202', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004202", "role": "authenticated"}', true);
select is((select count(*) from public.sales_offers), 0::bigint, 'marketing lain tidak melihat penawaran lead orang lain');
reset role;

select results_eq(
  $$select l.stage::text, (select count(*) from public.lead_activities a where a.lead_id = l.id and a.type = 'dokumen')
    from public.leads l where l.id = '00000000-0000-4000-8000-000000004231'$$,
  $$values ('negosiasi'::text, 1::bigint)$$,
  'lead naik ke negosiasi dan penawaran tercatat di riwayat'
);

select * from finish();
rollback;
