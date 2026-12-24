begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000007201', 'lpb-cms@kis.test'),
  ('00000000-0000-4000-8000-000000007202', 'lpb-marketing@kis.test');
insert into public.user_roles (user_id, role, is_primary) values
  ('00000000-0000-4000-8000-000000007201', 'cms', true),
  ('00000000-0000-4000-8000-000000007202', 'marketing', true);

insert into public.projects (id, slug, name, content_status) values
  ('00000000-0000-4000-8000-0000000072a1', 'uji-lpb', 'Proyek Uji Builder', 'terbit');
insert into public.landing_pages (id, slug, title, project_id) values
  ('00000000-0000-4000-8000-0000000072b1', 'uji-builder', 'LP builder', '00000000-0000-4000-8000-0000000072a1');
insert into public.landing_page_blocks (id, landing_page_id, type, sort_order, content) values
  ('00000000-0000-4000-8000-0000000072c1', '00000000-0000-4000-8000-0000000072b1', 'hero', 0, '{"headline": "Judul uji builder"}'),
  ('00000000-0000-4000-8000-0000000072c2', '00000000-0000-4000-8000-0000000072b1', 'faq', 1, '{}'),
  ('00000000-0000-4000-8000-0000000072c3', '00000000-0000-4000-8000-0000000072b1', 'form_lead', 2, '{}');

select throws_ok(
  $$insert into public.landing_page_blocks (landing_page_id, type, content) values ('00000000-0000-4000-8000-0000000072b1', 'hero', '{}')$$,
  '23505', null, 'satu landing page hanya boleh punya satu hero'
);

alter table public.landing_pages disable trigger set_updated_at;
update public.landing_pages set updated_at = '2020-01-01' where id = '00000000-0000-4000-8000-0000000072b1';
alter table public.landing_pages enable trigger set_updated_at;
update public.landing_page_blocks set is_visible = false where id = '00000000-0000-4000-8000-0000000072c2';
select is(
  (select updated_at from public.landing_pages where id = '00000000-0000-4000-8000-0000000072b1'),
  now(), 'mengubah blok memperbarui waktu ubah landing page'
);

alter table public.landing_pages disable trigger set_updated_at;
update public.landing_pages set updated_at = '2020-01-01' where id = '00000000-0000-4000-8000-0000000072b1';
alter table public.landing_pages enable trigger set_updated_at;
delete from public.landing_page_blocks where id = '00000000-0000-4000-8000-0000000072c2';
select is(
  (select updated_at from public.landing_pages where id = '00000000-0000-4000-8000-0000000072b1'),
  now(), 'menghapus blok juga memperbarui waktu ubah landing page'
);
insert into public.landing_page_blocks (id, landing_page_id, type, sort_order, content) values
  ('00000000-0000-4000-8000-0000000072c2', '00000000-0000-4000-8000-0000000072b1', 'faq', 1, '{}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007201", "role": "authenticated"}', true);
select lives_ok(
  $$select public.reorder_landing_blocks('00000000-0000-4000-8000-0000000072b1', array['00000000-0000-4000-8000-0000000072c1', '00000000-0000-4000-8000-0000000072c3', '00000000-0000-4000-8000-0000000072c2']::uuid[])$$,
  'akun cms mengubah urutan blok'
);
select results_eq(
  $$select id::text from public.landing_page_blocks where landing_page_id = '00000000-0000-4000-8000-0000000072b1' order by sort_order$$,
  array['00000000-0000-4000-8000-0000000072c1', '00000000-0000-4000-8000-0000000072c3', '00000000-0000-4000-8000-0000000072c2'],
  'urutan baru tersimpan'
);
select throws_ok(
  $$select public.reorder_landing_blocks('00000000-0000-4000-8000-0000000072b1', array['00000000-0000-4000-8000-0000000072c1', '00000000-0000-4000-8000-0000000072c3']::uuid[])$$,
  '22023', null, 'urutan yang tidak memuat semua blok ditolak'
);
select throws_ok(
  $$select public.reorder_landing_blocks('00000000-0000-4000-8000-0000000072b1', array['00000000-0000-4000-8000-0000000072c1', '00000000-0000-4000-8000-0000000072c1', '00000000-0000-4000-8000-0000000072c3']::uuid[])$$,
  '22023', null, 'urutan dengan blok ganda ditolak'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007202", "role": "authenticated"}', true);
select throws_ok(
  $$select public.reorder_landing_blocks('00000000-0000-4000-8000-0000000072b1', array['00000000-0000-4000-8000-0000000072c1', '00000000-0000-4000-8000-0000000072c2', '00000000-0000-4000-8000-0000000072c3']::uuid[])$$,
  '42501', null, 'marketing tidak bisa mengubah urutan blok'
);
reset role;

set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select throws_ok(
  $$select public.reorder_landing_blocks('00000000-0000-4000-8000-0000000072b1', array[]::uuid[])$$,
  '42501', null, 'pengunjung tidak bisa memanggil fungsi urutan blok'
);
reset role;

select * from finish();
rollback;
