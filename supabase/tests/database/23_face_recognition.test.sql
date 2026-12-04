begin;
create extension if not exists pgtap with schema extensions;
select plan(13);
update public.face_settings set required = true;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000002301', 'wajah-a@kis.test'),
  ('00000000-0000-4000-8000-000000002302', 'wajah-b@kis.test'),
  ('00000000-0000-4000-8000-000000002303', 'owner-wajah@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000002301', 'marketing'),
  ('00000000-0000-4000-8000-000000002302', 'marketing'),
  ('00000000-0000-4000-8000-000000002303', 'owner');
insert into public.work_locations (id, name, kind, lat, lng, radius_m) values
  ('00000000-0000-4000-8000-000000002311', 'Titik uji wajah', 'kantor', -3.5, 122.5, 100);
insert into storage.objects (bucket_id, name) values
  ('attendance-photos', '00000000-0000-4000-8000-000000002301/2026-01-01/masuk-a.webp'),
  ('attendance-photos', '00000000-0000-4000-8000-000000002301/2026-01-01/masuk-b.webp');

select is((select required from public.face_settings), true, 'pencocokan wajah bisa diaktifkan');
select ok(length(public.face_template_key()) >= 40, 'kunci sidik wajah tersedia untuk server');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002301', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002301", "role": "authenticated"}', true);

select throws_ok(
  $$select public.face_template_key()$$, '42501', null, 'akun portal tidak bisa membaca kunci'
);
select throws_ok(
  $$select public.clock_attendance('masuk', -3.5002, 122.5, 10,
    '00000000-0000-4000-8000-000000002301/2026-01-01/masuk-a.webp',
    '00000000-0000-4000-8000-000000002321')$$,
  '22023', 'Daftarkan wajah dulu sebelum absen.', 'belum daftar wajah tidak bisa absen'
);
select is(public.my_face_enrolled(), false, 'status pendaftaran sendiri terbaca');
reset role;

insert into public.face_templates (user_id, template, model, photo_path, consent_at) values (
  '00000000-0000-4000-8000-000000002301', 'v1.uji', 'sface-2021dec-int8',
  '00000000-0000-4000-8000-000000002301/wajah/daftar-a.webp', now()
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002301', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002301", "role": "authenticated"}', true);
select throws_ok(
  $$select count(*) from public.face_templates$$, '42501', null, 'sidik wajah tidak pernah terbaca client'
);
select throws_ok(
  $$insert into public.face_checks (user_id, photo_path, purpose, score, matched)
    values ('00000000-0000-4000-8000-000000002301',
            '00000000-0000-4000-8000-000000002301/2026-01-01/masuk-a.webp', 'absen', 0.9, true)$$,
  '42501', null, 'karyawan tidak bisa menulis hasil cek wajah sendiri'
);
select throws_ok(
  $$select public.clock_attendance('masuk', -3.5002, 122.5, 10,
    '00000000-0000-4000-8000-000000002301/2026-01-01/masuk-a.webp',
    '00000000-0000-4000-8000-000000002321')$$,
  '22023', 'Wajah belum cocok. Ulangi foto atau ajukan ke atasan.', 'tanpa cek wajah yang cocok absen ditolak'
);
reset role;

insert into public.face_checks (user_id, photo_path, purpose, score, matched) values
  ('00000000-0000-4000-8000-000000002301', '00000000-0000-4000-8000-000000002301/2026-01-01/masuk-a.webp', 'absen', 0.82, true);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002301', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002301", "role": "authenticated"}', true);
select is(
  public.clock_attendance('masuk', -3.5002, 122.5, 10,
    '00000000-0000-4000-8000-000000002301/2026-01-01/masuk-a.webp',
    '00000000-0000-4000-8000-000000002321') ->> 'status',
  'ok', 'wajah cocok, absen tercatat'
);
select is(
  (select round(clock_in_face_score::numeric, 2) from public.attendance_records
   where user_id = '00000000-0000-4000-8000-000000002301'),
  0.82, 'skor kecocokan wajah tersimpan di absensi'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002302', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002302", "role": "authenticated"}', true);
select is((select count(*)::integer from public.face_enrolled_users()), 0, 'karyawan lain tidak melihat siapa yang terdaftar');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002303', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002303", "role": "authenticated"}', true);
select is(
  (select array_agg(u) from public.face_enrolled_users() u),
  array['00000000-0000-4000-8000-000000002301'::uuid],
  'owner melihat karyawan yang sudah daftar wajah'
);
reset role;

update public.profiles set is_active = false where id = '00000000-0000-4000-8000-000000002301';
select is(
  (select count(*)::integer from public.face_templates where user_id = '00000000-0000-4000-8000-000000002301'),
  0, 'sidik wajah terhapus saat akun dinonaktifkan'
);

select * from finish();
rollback;