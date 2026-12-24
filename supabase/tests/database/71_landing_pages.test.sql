begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000007101', 'lp-cms@kis.test'),
  ('00000000-0000-4000-8000-000000007102', 'lp-marketing@kis.test'),
  ('00000000-0000-4000-8000-000000007103', 'lp-manager@kis.test');
insert into public.user_roles (user_id, role, is_primary) values
  ('00000000-0000-4000-8000-000000007101', 'cms', true),
  ('00000000-0000-4000-8000-000000007102', 'marketing', true),
  ('00000000-0000-4000-8000-000000007103', 'marketing_manager', true);

insert into public.projects (id, slug, name, content_status) values
  ('00000000-0000-4000-8000-0000000071a1', 'uji-lp-terbit', 'Proyek Uji LP', 'terbit'),
  ('00000000-0000-4000-8000-0000000071a2', 'uji-lp-draf', 'Proyek Uji LP Draf', 'draft');

insert into public.landing_pages (id, slug, title, project_id, content_status, publish_at) values
  ('00000000-0000-4000-8000-0000000071b1', 'uji-terbit', 'LP terbit', '00000000-0000-4000-8000-0000000071a1', 'terbit', null),
  ('00000000-0000-4000-8000-0000000071b2', 'uji-draf', 'LP draf', '00000000-0000-4000-8000-0000000071a1', 'draft', null),
  ('00000000-0000-4000-8000-0000000071b3', 'uji-nanti', 'LP terjadwal nanti', '00000000-0000-4000-8000-0000000071a1', 'terjadwal', now() + interval '1 day'),
  ('00000000-0000-4000-8000-0000000071b4', 'uji-lewat', 'LP terjadwal lewat', '00000000-0000-4000-8000-0000000071a1', 'terjadwal', now() - interval '1 minute'),
  ('00000000-0000-4000-8000-0000000071b5', 'uji-proyek-draf', 'LP proyek draf', '00000000-0000-4000-8000-0000000071a2', 'terbit', null);
insert into public.landing_page_blocks (landing_page_id, type, sort_order, is_visible, content) values
  ('00000000-0000-4000-8000-0000000071b1', 'hero', 0, true, '{"headline": "Judul uji landing page"}'),
  ('00000000-0000-4000-8000-0000000071b1', 'faq', 1, false, '{}'),
  ('00000000-0000-4000-8000-0000000071b2', 'hero', 0, true, '{"headline": "Judul draf landing page"}');

select throws_ok(
  $$insert into public.landing_pages (slug, title, project_id) values ('uji-terbit', 'Duplikat', '00000000-0000-4000-8000-0000000071a1')$$,
  '23505', null, 'slug landing page unik'
);
select throws_ok(
  $$insert into public.landing_pages (slug, title, project_id, content_status) values ('uji-tanpa-jadwal', 'Tanpa jadwal', '00000000-0000-4000-8000-0000000071a1', 'terjadwal')$$,
  '23514', null, 'status terjadwal wajib waktu terbit'
);
select throws_ok(
  $$insert into public.landing_pages (slug, title, project_id) values ('Bukan Slug', 'Slug salah', '00000000-0000-4000-8000-0000000071a1')$$,
  '23514', null, 'slug hanya huruf kecil, angka, dan tanda hubung'
);

set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select results_eq(
  $$select slug from public.landing_pages where slug like 'uji-%' order by slug$$,
  array['uji-lewat', 'uji-terbit'],
  'pengunjung hanya melihat yang terbit dan terjadwal yang sudah lewat, dari proyek terbit'
);
select is(
  (select count(*)::int from public.landing_page_blocks where landing_page_id = '00000000-0000-4000-8000-0000000071b1'),
  1, 'blok tersembunyi tidak terbaca pengunjung'
);
select is(
  (select count(*)::int from public.landing_page_blocks where landing_page_id = '00000000-0000-4000-8000-0000000071b2'),
  0, 'blok halaman draf tidak terbaca pengunjung'
);
select throws_ok(
  $$insert into public.landing_pages (slug, title, project_id) values ('uji-anon', 'Anon', '00000000-0000-4000-8000-0000000071a1')$$,
  '42501', null, 'pengunjung tidak bisa menulis landing page'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007101", "role": "authenticated"}', true);
select lives_ok(
  $$insert into public.landing_pages (slug, title, project_id) values ('uji-cms', 'Buatan CMS', '00000000-0000-4000-8000-0000000071a1')$$,
  'akun cms membuat landing page'
);
select lives_ok(
  $$insert into public.landing_page_blocks (landing_page_id, type, content) values ('00000000-0000-4000-8000-0000000071b2', 'cta_wa', '{}')$$,
  'akun cms menambah blok'
);
select is(
  (select count(*)::int from public.landing_pages where slug like 'uji-%'),
  6, 'akun cms melihat semua status'
);
select lives_ok(
  $$update public.landing_pages set content_status = 'arsip' where id = '00000000-0000-4000-8000-0000000071b4'$$,
  'akun cms mengarsipkan landing page'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007103", "role": "authenticated"}', true);
select is(
  (select count(*)::int from public.landing_pages where slug like 'uji-%'),
  6, 'manajer marketing membaca semua landing page untuk laporan'
);
update public.landing_pages set title = 'Diubah manajer' where id = '00000000-0000-4000-8000-0000000071b1';
reset role;
select is(
  (select title from public.landing_pages where id = '00000000-0000-4000-8000-0000000071b1'),
  'LP terbit', 'manajer marketing tidak bisa mengubah landing page'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007102", "role": "authenticated"}', true);
select results_eq(
  $$select slug from public.landing_pages where slug like 'uji-%' order by slug$$,
  array['uji-terbit'],
  'marketing hanya melihat yang sedang tayang'
);
select throws_ok(
  $$insert into public.landing_page_blocks (landing_page_id, type, content) values ('00000000-0000-4000-8000-0000000071b1', 'cta_wa', '{}')$$,
  '42501', null, 'marketing tidak bisa menambah blok'
);
reset role;

select ok(
  exists (select 1 from public.audit_log where table_name = 'landing_pages'),
  'perubahan landing page tercatat di audit log'
);

select * from finish();
rollback;
