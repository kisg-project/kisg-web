begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000005401', 'marketing-denah@kis.test'),
  ('00000000-0000-4000-8000-000000005402', 'manajer-denah@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000005401', 'marketing'),
  ('00000000-0000-4000-8000-000000005402', 'marketing_manager');
insert into public.projects (id, slug, name, status, content_status)
values ('00000000-0000-4000-8000-000000005420', 'proyek-uji-denah', 'Proyek uji denah', 'tersedia', 'terbit');
insert into public.unit_types (id, project_id, slug, name, land_area, building_area, bedrooms, bathrooms)
values ('00000000-0000-4000-8000-000000005430', '00000000-0000-4000-8000-000000005420', 'tipe-uji', 'Tipe uji', 60, 36, 2, 1);

select throws_ok(
  $$update public.unit_types set floor_plan_path = 'denah/x.webp' where id = '00000000-0000-4000-8000-000000005430'$$,
  '23514', null, 'denah tanpa ukuran ditolak'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005401', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005401", "role": "authenticated"}', true);
select throws_ok(
  $$select public.set_unit_type_floor_plan('00000000-0000-4000-8000-000000005430', 'denah/00000000-0000-4000-8000-000000005430/a.webp', 800, 600)$$,
  '42501', null, 'marketing tidak bisa mengatur denah'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005402', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005402", "role": "authenticated"}', true);
select throws_ok(
  $$select public.set_unit_type_floor_plan('00000000-0000-4000-8000-000000005430', 'siteplan/lain/a.webp', 800, 600)$$,
  '22023', null, 'lokasi denah di luar folder tipe ditolak'
);
select throws_ok(
  $$select public.set_unit_type_floor_plan('00000000-0000-4000-8000-000000005430', 'denah/00000000-0000-4000-8000-000000005430/a.webp', 100, 600)$$,
  '22023', null, 'denah terlalu kecil ditolak'
);
select is(
  public.set_unit_type_floor_plan('00000000-0000-4000-8000-000000005430', 'denah/00000000-0000-4000-8000-000000005430/a.webp', 800, 600),
  null, 'denah pertama disimpan tanpa denah lama'
);
select is(
  public.set_unit_type_floor_plan('00000000-0000-4000-8000-000000005430', 'denah/00000000-0000-4000-8000-000000005430/b.webp', 900, 700),
  'denah/00000000-0000-4000-8000-000000005430/a.webp', 'mengganti denah mengembalikan denah lama untuk dihapus'
);
select is(
  public.clear_unit_type_floor_plan('00000000-0000-4000-8000-000000005430'),
  'denah/00000000-0000-4000-8000-000000005430/b.webp', 'denah bisa dihapus'
);
reset role;
select is(
  (select floor_plan_width from public.unit_types where id = '00000000-0000-4000-8000-000000005430'),
  null::integer, 'ukuran denah ikut kosong setelah dihapus'
);

select * from finish();
rollback;
