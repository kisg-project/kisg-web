begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000007301', 'lpv-cms@kis.test'),
  ('00000000-0000-4000-8000-000000007302', 'lpv-marketing@kis.test'),
  ('00000000-0000-4000-8000-000000007303', 'lpv-owner@kis.test');
insert into public.user_roles (user_id, role, is_primary) values
  ('00000000-0000-4000-8000-000000007301', 'cms', true),
  ('00000000-0000-4000-8000-000000007302', 'marketing', true),
  ('00000000-0000-4000-8000-000000007303', 'owner', true);

insert into public.projects (id, slug, name, content_status) values
  ('00000000-0000-4000-8000-0000000073a1', 'uji-lpv', 'Proyek Uji Varian', 'terbit');
insert into public.landing_pages (id, slug, title, project_id, content_status) values
  ('00000000-0000-4000-8000-0000000073b1', 'uji-varian', 'LP varian', '00000000-0000-4000-8000-0000000073a1', 'terbit');
insert into public.landing_page_blocks (landing_page_id, type, sort_order, content) values
  ('00000000-0000-4000-8000-0000000073b1', 'hero', 0, '{"headline": "Judul uji varian"}'),
  ('00000000-0000-4000-8000-0000000073b1', 'form_lead', 1, '{}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007301", "role": "authenticated"}', true);

select lives_ok(
  $$select public.create_landing_variant('00000000-0000-4000-8000-0000000073b1')$$,
  'akun cms membuat varian'
);
select results_eq(
  $$select variant_key, slug, content_status::text, traffic_weight from public.landing_pages where variant_of = '00000000-0000-4000-8000-0000000073b1'$$,
  $$values ('b', 'uji-varian', 'draft', 50)$$,
  'varian pertama berkunci b, draf, bobot 50, dan memakai alamat induk'
);
select is(
  (select count(*)::int from public.landing_page_blocks b join public.landing_pages lp on lp.id = b.landing_page_id where lp.variant_of = '00000000-0000-4000-8000-0000000073b1'),
  2, 'blok induk disalin ke varian'
);

do $$
begin
  perform public.create_landing_variant('00000000-0000-4000-8000-0000000073b1');
  perform public.create_landing_variant('00000000-0000-4000-8000-0000000073b1');
end;
$$;
select results_eq(
  $$select variant_key from public.landing_pages where variant_of = '00000000-0000-4000-8000-0000000073b1' order by variant_key$$,
  array['b', 'c', 'd'],
  'varian berikutnya berkunci c dan d'
);
select throws_ok(
  $$select public.create_landing_variant('00000000-0000-4000-8000-0000000073b1')$$,
  '22023', null, 'varian keempat ditolak'
);
select throws_ok(
  $$select public.create_landing_variant((select id from public.landing_pages where variant_of = '00000000-0000-4000-8000-0000000073b1' and variant_key = 'b'))$$,
  '22023', null, 'varian dari varian ditolak'
);
select throws_ok(
  $$insert into public.landing_pages (slug, title, project_id, variant_of, variant_key) select 'lain', 'Lain', project_id, id, 'z' from public.landing_pages where variant_of = '00000000-0000-4000-8000-0000000073b1' and variant_key = 'b'$$,
  '22023', null, 'baris varian bertingkat ditolak trigger'
);

update public.landing_pages set slug = 'uji-varian-baru' where id = '00000000-0000-4000-8000-0000000073b1';
select is(
  (select count(*)::int from public.landing_pages where variant_of = '00000000-0000-4000-8000-0000000073b1' and slug = 'uji-varian-baru'),
  3, 'alamat varian mengikuti induk'
);
update public.landing_pages set slug = 'dicoba-ganti' where variant_of = '00000000-0000-4000-8000-0000000073b1' and variant_key = 'b';
select is(
  (select slug from public.landing_pages where variant_of = '00000000-0000-4000-8000-0000000073b1' and variant_key = 'b'),
  'uji-varian-baru', 'alamat varian tidak bisa diubah sendiri'
);
reset role;

set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select throws_ok(
  $$select public.record_landing_visit('00000000-0000-4000-8000-0000000073b1', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')$$,
  '42501', null, 'pengunjung tidak bisa mencatat kunjungan langsung'
);
reset role;

set local role service_role;
select is(
  public.record_landing_visit('00000000-0000-4000-8000-0000000073b1', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'),
  true, 'kunjungan ke landing page terbit dicatat'
);
select is(
  public.record_landing_visit('00000000-0000-4000-8000-0000000073b1', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'),
  false, 'kunjungan ulang di hari yang sama tidak dihitung lagi'
);
select is(
  public.record_landing_visit((select id from public.landing_pages where variant_of = '00000000-0000-4000-8000-0000000073b1' and variant_key = 'b'), 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'),
  false, 'kunjungan ke varian draf tidak dicatat'
);
select throws_ok(
  $$select public.record_landing_visit('00000000-0000-4000-8000-0000000073b1', 'BUKAN-HEX')$$,
  '22023', null, 'kunci pengunjung tidak valid ditolak'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007302", "role": "authenticated"}', true);
select throws_ok(
  $$select public.create_landing_variant('00000000-0000-4000-8000-0000000073b1')$$,
  '42501', null, 'marketing tidak bisa membuat varian'
);
select throws_ok(
  $$select * from public.landing_page_report(current_date - 1, current_date + 1)$$,
  '42501', null, 'marketing tidak bisa membuka laporan landing page'
);
select is(
  (select count(*)::int from public.landing_page_visits), 0,
  'marketing tidak melihat data kunjungan'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007303", "role": "authenticated"}', true);
select results_eq(
  $$select variant_key, visitors, leads from public.landing_page_report(current_date - 1, current_date + 1) where landing_page_id = '00000000-0000-4000-8000-0000000073b1' order by variant_key$$,
  $$values ('a', 1::bigint, 0::bigint), ('b', 0::bigint, 0::bigint), ('c', 0::bigint, 0::bigint), ('d', 0::bigint, 0::bigint)$$,
  'owner melihat laporan per versi'
);

delete from public.landing_page_blocks
where type = 'form_lead'
  and landing_page_id = (select id from public.landing_pages where variant_of = '00000000-0000-4000-8000-0000000073b1' and variant_key = 'b');
select lives_ok(
  $$select public.promote_landing_variant((select id from public.landing_pages where variant_of = '00000000-0000-4000-8000-0000000073b1' and variant_key = 'b'))$$,
  'owner menjadikan varian sebagai versi utama'
);
select results_eq(
  $$select type::text from public.landing_page_blocks where landing_page_id = '00000000-0000-4000-8000-0000000073b1' order by sort_order$$,
  array['hero'],
  'blok induk diganti blok varian'
);
select is(
  (select deleted_at is not null from public.landing_pages where variant_of = '00000000-0000-4000-8000-0000000073b1' and variant_key = 'b'),
  true, 'varian yang dipakai dihapus dari daftar uji'
);

update public.landing_pages set deleted_at = now() where id = '00000000-0000-4000-8000-0000000073b1';
select is(
  (select count(*)::int from public.landing_pages where variant_of = '00000000-0000-4000-8000-0000000073b1' and deleted_at is null),
  0, 'menghapus induk ikut menghapus variannya'
);
reset role;

select * from finish();
rollback;
