begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000004601', 'marketing-siteplan@kis.test'),
  ('00000000-0000-4000-8000-000000004602', 'manajer-siteplan@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000004601', 'marketing'),
  ('00000000-0000-4000-8000-000000004602', 'marketing_manager');
insert into public.projects (id, slug, name, status, content_status) values
  ('00000000-0000-4000-8000-000000004611', 'proyek-uji-siteplan', 'Proyek Uji Siteplan', 'tersedia', 'terbit');
insert into public.units (id, project_id, block, number, code, price, status) values
  ('00000000-0000-4000-8000-000000004621', '00000000-0000-4000-8000-000000004611', 'S', '1', 'SP-1', 500000000, 'tersedia');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004601', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004601", "role": "authenticated"}', true);
select throws_ok(
  $$select public.set_project_siteplan('00000000-0000-4000-8000-000000004611',
    'siteplan/00000000-0000-4000-8000-000000004611/a.webp', 2000, 1200)$$,
  '42501', 'Hanya owner dan manajer marketing yang bisa mengatur siteplan.', 'marketing tidak bisa mengatur siteplan'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004602', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004602", "role": "authenticated"}', true);
select throws_ok(
  $$select public.set_unit_siteplan('00000000-0000-4000-8000-000000004621', '[[0.1,0.1],[0.2,0.1],[0.2,0.2]]'::jsonb)$$,
  '22023', 'Unggah siteplan proyek dulu.', 'kavling tidak bisa ditandai sebelum siteplan diunggah'
);
select throws_ok(
  $$select public.set_project_siteplan('00000000-0000-4000-8000-000000004611', 'siteplan/proyek-lain/a.webp', 2000, 1200)$$,
  '22023', 'Lokasi gambar siteplan tidak valid.', 'gambar harus di folder proyeknya'
);
select throws_ok(
  $$select public.set_project_siteplan('00000000-0000-4000-8000-000000004611',
    'siteplan/00000000-0000-4000-8000-000000004611/a.webp', 100, 1200)$$,
  '22023', 'Ukuran gambar siteplan minimal 200 piksel.', 'gambar terlalu kecil ditolak'
);
select is(
  public.set_project_siteplan('00000000-0000-4000-8000-000000004611',
    'siteplan/00000000-0000-4000-8000-000000004611/a.webp', 2000, 1200),
  null, 'manajer marketing mengunggah siteplan pertama'
);
select is(
  public.set_project_siteplan('00000000-0000-4000-8000-000000004611',
    'siteplan/00000000-0000-4000-8000-000000004611/b.webp', 2400, 1600),
  'siteplan/00000000-0000-4000-8000-000000004611/a.webp', 'mengganti siteplan mengembalikan gambar lama untuk dihapus'
);
select throws_ok(
  $$select public.set_unit_siteplan('00000000-0000-4000-8000-000000004621', '[[0.1,0.1],[1.2,0.1],[0.2,0.2]]'::jsonb)$$,
  '22023', 'Tandai kavling dengan 3 sampai 16 titik di dalam gambar.', 'titik di luar gambar ditolak'
);
select throws_ok(
  $$select public.set_unit_siteplan('00000000-0000-4000-8000-000000004621', '[[0.1,0.1],["a",0.1],[0.2,0.2]]'::jsonb)$$,
  '22023', 'Tandai kavling dengan 3 sampai 16 titik di dalam gambar.', 'titik bukan angka ditolak'
);
select public.set_unit_siteplan('00000000-0000-4000-8000-000000004621', '[[0.1,0.1],[0.2,0.1],[0.2,0.2],[0.1,0.2]]'::jsonb);
reset role;
select is(
  (select jsonb_array_length(siteplan_points) from public.units where id = '00000000-0000-4000-8000-000000004621'),
  4, 'kavling tersimpan sebagai titik di gambar'
);
set local role anon;
select is(
  (select jsonb_array_length(u.siteplan_points) from public.units u
   join public.projects p on p.id = u.project_id
   where u.id = '00000000-0000-4000-8000-000000004621' and p.siteplan_path is not null),
  4, 'pengunjung website membaca siteplan dan kavling'
);
select throws_ok(
  $$select hold_note, held_by from public.units where id = '00000000-0000-4000-8000-000000004621'$$,
  '42501', null, 'pengunjung website tidak bisa membaca catatan dan pemegang hold'
);
reset role;

select * from finish();
rollback;
