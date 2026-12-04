begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000002501', 'hold-a@kis.test'),
  ('00000000-0000-4000-8000-000000002502', 'hold-b@kis.test'),
  ('00000000-0000-4000-8000-000000002503', 'manajer-hold@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000002501', 'marketing'),
  ('00000000-0000-4000-8000-000000002502', 'marketing'),
  ('00000000-0000-4000-8000-000000002503', 'marketing_manager');
insert into public.projects (id, slug, name, status) values
  ('00000000-0000-4000-8000-000000002511', 'proyek-uji-hold', 'Proyek Uji Hold', 'tersedia');
insert into public.units (id, project_id, block, number, code, price) values
  ('00000000-0000-4000-8000-000000002521', '00000000-0000-4000-8000-000000002511', 'A', '1', 'A-1', 570000000),
  ('00000000-0000-4000-8000-000000002522', '00000000-0000-4000-8000-000000002511', 'A', '2', 'A-2', 570000000);
update public.unit_settings set hold_hours = 24, max_holds_per_person = 1;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002501', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002501", "role": "authenticated"}', true);
select ok(public.hold_unit('00000000-0000-4000-8000-000000002521') > now() + interval '23 hours', 'marketing menahan unit 24 jam');
select throws_ok(
  $$select public.hold_unit('00000000-0000-4000-8000-000000002522')$$,
  '22023', 'Batas hold Anda sudah penuh (1 unit). Lepas hold lain dulu.', 'batas hold per orang dijaga'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002502', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002502", "role": "authenticated"}', true);
select throws_ok(
  $$select public.hold_unit('00000000-0000-4000-8000-000000002521')$$,
  '22023', 'Unit sudah tidak tersedia.', 'unit yang sudah di-hold tidak bisa di-hold orang lain'
);
select throws_ok(
  $$select public.release_unit_hold('00000000-0000-4000-8000-000000002521')$$,
  '42501', 'Hanya penahan unit atau manajer yang bisa melepas hold.', 'marketing lain tidak bisa melepas hold'
);
select throws_ok($$select public.release_expired_holds()$$, '42501', null, 'akun portal tidak bisa menjalankan pelepasan otomatis');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002503', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002503", "role": "authenticated"}', true);
select lives_ok($$select public.release_unit_hold('00000000-0000-4000-8000-000000002521')$$, 'manajer melepas hold');
select is(
  (select status::text from public.units where id = '00000000-0000-4000-8000-000000002521'),
  'tersedia', 'unit tersedia lagi setelah dilepas'
);
reset role;

update public.units
set status = 'hold', held_by = '00000000-0000-4000-8000-000000002502',
    hold_expires_at = now() - interval '1 minute'
where id = '00000000-0000-4000-8000-000000002522';
select ok(public.release_expired_holds() >= 1, 'hold yang lewat waktu dilepas');
select results_eq(
  $$select status::text, held_by, hold_expires_at from public.units where id = '00000000-0000-4000-8000-000000002522'$$,
  $$values ('tersedia'::text, null::uuid, null::timestamptz)$$,
  'unit kembali tersedia tanpa penahan'
);
select is(
  (select count(*)::integer from public.notifications
   where user_id = '00000000-0000-4000-8000-000000002502' and kind = 'hold_unit_berakhir'),
  1, 'penahan diberi tahu hold berakhir'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002501', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002501", "role": "authenticated"}', true);
select lives_ok($$update public.unit_settings set hold_hours = 2$$, 'perintah ubah dari marketing tidak berefek');
select is((select hold_hours from public.unit_settings), 24, 'aturan hold tetap');
reset role;

select * from finish();
rollback;