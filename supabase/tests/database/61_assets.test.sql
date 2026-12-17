begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000006101', 'aset-owner@kis.test'),
  ('00000000-0000-4000-8000-000000006102', 'aset-fin@kis.test'),
  ('00000000-0000-4000-8000-000000006103', 'aset-mkt@kis.test'),
  ('00000000-0000-4000-8000-000000006104', 'aset-lain@kis.test'),
  ('00000000-0000-4000-8000-000000006105', 'aset-cms@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000006101', 'owner'),
  ('00000000-0000-4000-8000-000000006102', 'finance'),
  ('00000000-0000-4000-8000-000000006103', 'marketing'),
  ('00000000-0000-4000-8000-000000006104', 'marketing'),
  ('00000000-0000-4000-8000-000000006105', 'cms');

select is(private.asset_book_after(12000000, 0, 24, 0), 12000000::bigint, 'nilai buku bulan beli sama dengan harga');
select is(private.asset_book_after(12000000, 0, 24, 6), 9000000::bigint, 'penyusutan garis lurus per bulan');
select is(private.asset_book_after(10000000, 1000000, 7, 7), 1000000::bigint, 'akhir umur sama dengan nilai sisa');
select is(private.asset_book_value(12000000, 0, 24, '2026-01-15', '2026-03-01'), 11000000::bigint, 'bulan berjalan dihitung dari bulan beli');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006103', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006103", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_asset('Laptop liar', 'laptop', current_date, 1000000, 12)$$,
  '42501', null, 'marketing tidak bisa mencatat aset'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006102', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006102", "role": "authenticated"}', true);
create temporary table uji_aset (name text primary key, id uuid) on commit drop;
insert into uji_aset values
  ('laptop', (public.save_asset('Laptop kantor', 'laptop', current_date - 40, 12000000, 24, null, 0, 'Lenovo', 'ThinkPad', 'SN-1') ->> 'id')::uuid);
select matches(
  (select code from public.assets where id = (select id from uji_aset where name = 'laptop')),
  '^AST-[0-9]{4}-[0-9]{4}$', 'kode aset otomatis'
);
select throws_ok(
  $$select public.save_asset('Mobil', 'kendaraan', current_date, 1000, 12, null, 2000)$$,
  '22023', 'Nilai sisa tidak boleh melebihi harga beli.', 'nilai sisa dibatasi harga beli'
);
select throws_ok(
  $$select public.assign_asset((select id from uji_aset where name = 'laptop'), '00000000-0000-4000-8000-000000006105', 'baik')$$,
  '22023', 'Penerima harus karyawan aktif.', 'akun cms tidak bisa menerima aset'
);
select matches(
  public.assign_asset((select id from uji_aset where name = 'laptop'), '00000000-0000-4000-8000-000000006103', 'baik', 'Lengkap dengan charger') ->> 'number',
  '^BAST-[0-9]{4}-[0-9]{4}$', 'serah terima bernomor'
);
select throws_ok(
  $$select public.assign_asset((select id from uji_aset where name = 'laptop'), '00000000-0000-4000-8000-000000006104', 'baik')$$,
  '22023', 'Aset harus berstatus tersedia sebelum diserahkan.', 'aset dipegang tidak bisa diserahkan lagi'
);
select throws_ok(
  $$select public.dispose_asset((select id from uji_aset where name = 'laptop'), 'hilang', current_date, null, 'Hilang di jalan')$$,
  '22023', 'Terima kembali aset dari pemegang sebelum dilepas.', 'aset dipegang tidak bisa dilepas'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006104', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006104", "role": "authenticated"}', true);
select is((select count(*)::int from public.assets where id = (select id from uji_aset where name = 'laptop')), 0, 'karyawan lain tidak melihat aset');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006103', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006103", "role": "authenticated"}', true);
select is(
  (select holder_id from public.asset_register where id = (select id from uji_aset where name = 'laptop')),
  '00000000-0000-4000-8000-000000006103'::uuid, 'pemegang melihat aset yang dipegang'
);
select lives_ok(
  $$select public.acknowledge_asset((select assignment_id from public.asset_register where id = (select id from uji_aset where name = 'laptop')))$$,
  'pemegang mengonfirmasi terima'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006101', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006101", "role": "authenticated"}', true);
select lives_ok(
  $$select public.return_asset((select assignment_id from public.asset_register where id = (select id from uji_aset where name = 'laptop')), 'perlu_perbaikan', 'Engsel longgar')$$,
  'owner menerima kembali aset'
);
select is(
  (select status::text from public.assets where id = (select id from uji_aset where name = 'laptop')),
  'perbaikan', 'aset kembali dengan kerusakan masuk perbaikan'
);
select is(
  (select count(*)::int from public.asset_depreciation_schedule((select id from uji_aset where name = 'laptop'))),
  24, 'jadwal penyusutan sepanjang umur ekonomis'
);

select * from finish();
rollback;