begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000005501', 'marketing-harga@kis.test'),
  ('00000000-0000-4000-8000-000000005502', 'manajer-harga@kis.test'),
  ('00000000-0000-4000-8000-000000005503', 'owner-harga@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000005501', 'marketing'),
  ('00000000-0000-4000-8000-000000005502', 'marketing_manager'),
  ('00000000-0000-4000-8000-000000005503', 'owner');
insert into public.projects (id, slug, name, status, content_status) values
  ('00000000-0000-4000-8000-000000005520', 'proyek-uji-harga', 'Proyek uji harga', 'tersedia', 'terbit'),
  ('00000000-0000-4000-8000-000000005521', 'proyek-lain-harga', 'Proyek lain harga', 'tersedia', 'terbit');
insert into public.unit_types (id, project_id, slug, name, land_area, building_area, bedrooms, bathrooms, price_from) values
  ('00000000-0000-4000-8000-000000005530', '00000000-0000-4000-8000-000000005520', 'tipe-36', 'Tipe 36', 60, 36, 2, 1, 400000000),
  ('00000000-0000-4000-8000-000000005531', '00000000-0000-4000-8000-000000005521', 'tipe-lain', 'Tipe lain', 60, 36, 2, 1, 400000000);
insert into public.units (id, project_id, unit_type_id, block, number, code, price, status, position, excess_land_area) values
  ('00000000-0000-4000-8000-000000005540', '00000000-0000-4000-8000-000000005520', '00000000-0000-4000-8000-000000005530', 'A', '1', 'A-1', 400000000, 'tersedia', 'standar', 0),
  ('00000000-0000-4000-8000-000000005541', '00000000-0000-4000-8000-000000005520', '00000000-0000-4000-8000-000000005530', 'A', '2', 'A-2', 400000000, 'tersedia', 'hook', 10),
  ('00000000-0000-4000-8000-000000005542', '00000000-0000-4000-8000-000000005520', '00000000-0000-4000-8000-000000005530', 'A', '3', 'A-3', 400000000, 'booking', 'standar', 0),
  ('00000000-0000-4000-8000-000000005543', '00000000-0000-4000-8000-000000005520', '00000000-0000-4000-8000-000000005530', 'A', '4', 'A-4', 400000000, 'tersedia', 'depan_taman', 0);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005501', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005501", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_price_list('00000000-0000-4000-8000-000000005520', 'Harga Januari', now(), 0, 0, 0,
    '[{"unit_type_id": "00000000-0000-4000-8000-000000005530", "base_price": 450000000}]')$$,
  '42501', null, 'marketing tidak bisa membuat daftar harga'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005502', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005502", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_price_list('00000000-0000-4000-8000-000000005520', 'Harga Januari', now(), 0, 0, 0,
    '[{"unit_type_id": "00000000-0000-4000-8000-000000005531", "base_price": 450000000}]')$$,
  '22023', null, 'tipe dari proyek lain ditolak'
);

create temporary table price_ids (label text primary key, id uuid) on commit drop;
grant all on price_ids to authenticated;
insert into price_ids values ('pertama', public.save_price_list(
  '00000000-0000-4000-8000-000000005520', 'Harga Januari', now() - interval '1 minute',
  20000000, 15000000, 2000000,
  '[{"unit_type_id": "00000000-0000-4000-8000-000000005530", "base_price": 450000000}]',
  null, 'Kenaikan awal tahun',
  '[{"unit_id": "00000000-0000-4000-8000-000000005543", "price": 480000000}]'
));
select is(
  (select version from public.price_lists where id = (select id from price_ids where label = 'pertama')),
  1, 'versi pertama bernomor 1'
);
select is(
  public.submit_price_list((select id from price_ids where label = 'pertama')) ->> 'status',
  'menunggu', 'pengajuan manajer menunggu persetujuan'
);
select throws_ok(
  format($$select public.save_price_list('00000000-0000-4000-8000-000000005520', 'Ubah', now(), 0, 0, 0,
    '[{"unit_type_id": "00000000-0000-4000-8000-000000005530", "base_price": 1000000}]', %L)$$,
    (select id from price_ids where label = 'pertama')),
  '22023', null, 'daftar yang sudah diajukan tidak bisa diubah'
);

reset role;
select throws_ok(
  format($$select public.decide_price_list('00000000-0000-4000-8000-000000005502', %L, 'disetujui')$$,
    (select id from price_ids where label = 'pertama')),
  '42501', null, 'pengaju tidak bisa menyetujui sendiri'
);
select is(
  public.decide_price_list('00000000-0000-4000-8000-000000005503', (select id from price_ids where label = 'pertama'), 'disetujui') ->> 'applied',
  '3', 'owner menyetujui dan harga tiga unit langsung berubah'
);
select is(
  (select status::text from public.price_lists where id = (select id from price_ids where label = 'pertama')),
  'berlaku', 'daftar harga berstatus berlaku'
);
select results_eq(
  $$select code, price from public.units where project_id = '00000000-0000-4000-8000-000000005520' order by code$$,
  $$values ('A-1'::text, 450000000::bigint), ('A-2', 490000000), ('A-3', 400000000), ('A-4', 480000000)$$,
  'harga dasar, tambahan hook dan kelebihan tanah, harga khusus, unit booking tetap'
);
select is(
  (select price_from from public.unit_types where id = '00000000-0000-4000-8000-000000005530'),
  450000000::bigint, 'harga mulai tipe ikut harga dasar'
);
select is(
  (select count(*)::integer from public.unit_price_history
   where price_list_id = (select id from price_ids where label = 'pertama')),
  3, 'riwayat harga tercatat per unit'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005503', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005503", "role": "authenticated"}', true);
insert into price_ids values ('kedua', public.save_price_list(
  '00000000-0000-4000-8000-000000005520', 'Harga Maret', now() + interval '30 days',
  0, 0, 0,
  '[{"unit_type_id": "00000000-0000-4000-8000-000000005530", "base_price": 470000000}]'
));
select is(
  public.submit_price_list((select id from price_ids where label = 'kedua')) ->> 'status',
  'disetujui', 'pengajuan owner langsung disetujui dan menunggu tanggal berlaku'
);
select throws_ok(
  format($$select public.cancel_price_list(%L)$$, (select id from price_ids where label = 'pertama')),
  '22023', null, 'daftar yang sudah berlaku tidak bisa dibatalkan'
);

reset role;
select is(public.apply_due_price_lists(), 0, 'daftar terjadwal belum berlaku sebelum tanggalnya');
update public.price_lists set effective_at = now() - interval '1 minute'
where id = (select id from price_ids where label = 'kedua');
select is(public.apply_due_price_lists(), 3, 'daftar terjadwal berlaku saat tanggalnya tiba');
select is(
  (select status::text from public.price_lists where id = (select id from price_ids where label = 'pertama')),
  'diganti', 'daftar lama berstatus diganti'
);
update public.units set status = 'tersedia' where id = '00000000-0000-4000-8000-000000005542';
select is(
  (select price from public.units where id = '00000000-0000-4000-8000-000000005542'),
  470000000::bigint, 'unit yang kembali tersedia memakai harga yang berlaku'
);

select * from finish();
rollback;
