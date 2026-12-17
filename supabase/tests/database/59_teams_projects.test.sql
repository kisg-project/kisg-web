begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000005901', 'tim-owner@kis.test'),
  ('00000000-0000-4000-8000-000000005902', 'tim-m1@kis.test'),
  ('00000000-0000-4000-8000-000000005903', 'tim-m2@kis.test'),
  ('00000000-0000-4000-8000-000000005904', 'tim-site@kis.test'),
  ('00000000-0000-4000-8000-000000005905', 'tim-cms@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000005901', 'owner'),
  ('00000000-0000-4000-8000-000000005902', 'marketing'),
  ('00000000-0000-4000-8000-000000005903', 'marketing'),
  ('00000000-0000-4000-8000-000000005904', 'site_manager'),
  ('00000000-0000-4000-8000-000000005905', 'cms');
insert into public.projects (id, slug, name) values
  ('00000000-0000-4000-8000-000000005990', 'uji-tim-proyek', 'Uji tim proyek');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005902', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005902", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_team('Tim liar', 'marketing')$$,
  '42501', null, 'marketing tidak bisa membuat tim'
);
select throws_ok(
  $$select public.assign_to_project('00000000-0000-4000-8000-000000005990', '00000000-0000-4000-8000-000000005902', 'marketing')$$,
  '42501', null, 'marketing tidak bisa menugaskan diri ke proyek'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005901', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005901", "role": "authenticated"}', true);
create temporary table uji_tim (name text primary key, id uuid) on commit drop;
insert into uji_tim values
  ('a', public.save_team('Tim Uji A', 'marketing', null, '00000000-0000-4000-8000-000000005902')),
  ('b', public.save_team('Tim Uji B', 'marketing'));
select is(
  (select team_id from public.team_members where user_id = '00000000-0000-4000-8000-000000005902'),
  (select id from uji_tim where name = 'a'),
  'ketua otomatis menjadi anggota tim'
);
select throws_ok(
  $$select public.save_team('tim uji a', 'lapangan')$$,
  '22023', null, 'nama tim tidak boleh kembar'
);
select lives_ok(
  $$select public.set_team_member((select id from uji_tim where name = 'a'), '00000000-0000-4000-8000-000000005903', false)$$,
  'owner menambah anggota yang tidak ikut giliran lead'
);
select is(
  (select receives_leads from public.team_members where user_id = '00000000-0000-4000-8000-000000005903'),
  false, 'pilihan giliran lead tersimpan'
);
select public.set_team_member((select id from uji_tim where name = 'b'), '00000000-0000-4000-8000-000000005903', true);
select is(
  (select count(*)::integer from public.team_members
   where user_id = '00000000-0000-4000-8000-000000005903' and team_id = (select id from uji_tim where name = 'b')),
  1, 'anggota pindah tim tanpa tercatat ganda'
);
select throws_ok(
  $$select public.set_team_member((select id from uji_tim where name = 'b'), '00000000-0000-4000-8000-000000005902', true)$$,
  '22023', null, 'ketua tim lain tidak bisa dipindah'
);
select throws_ok(
  $$select public.remove_team_member((select id from uji_tim where name = 'a'), '00000000-0000-4000-8000-000000005902')$$,
  '22023', null, 'ketua tim tidak bisa dikeluarkan'
);
select throws_ok(
  $$select public.set_team_member((select id from uji_tim where name = 'a'), '00000000-0000-4000-8000-000000005905', true)$$,
  '22023', null, 'akun CMS tidak bisa menjadi anggota tim'
);
select throws_ok(
  $$select public.assign_to_project('00000000-0000-4000-8000-000000005990', '00000000-0000-4000-8000-000000005904', 'marketing')$$,
  '22023', null, 'peran marketing di proyek hanya untuk akun marketing'
);
select public.assign_to_project('00000000-0000-4000-8000-000000005990', '00000000-0000-4000-8000-000000005903', 'marketing');
select public.assign_to_project('00000000-0000-4000-8000-000000005990', '00000000-0000-4000-8000-000000005903', 'supervisor');
select is(
  (select role_on_project::text from public.project_assignments
   where project_id = '00000000-0000-4000-8000-000000005990' and user_id = '00000000-0000-4000-8000-000000005903'),
  'supervisor', 'penugasan ulang mengganti peran, bukan menambah baris'
);
select public.delete_team((select id from uji_tim where name = 'a'));
select is(
  (select count(*)::integer from public.team_members where team_id = (select id from uji_tim where name = 'a')),
  0, 'tim yang dihapus tidak punya anggota'
);
select isnt(
  (select deleted_at from public.teams where id = (select id from uji_tim where name = 'a')),
  null, 'tim dihapus lunak'
);

select * from finish();
rollback;