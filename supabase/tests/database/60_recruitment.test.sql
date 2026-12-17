begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000006001', 'rek-owner@kis.test'),
  ('00000000-0000-4000-8000-000000006002', 'rek-hr@kis.test'),
  ('00000000-0000-4000-8000-000000006003', 'rek-site@kis.test'),
  ('00000000-0000-4000-8000-000000006004', 'rek-mkt@kis.test'),
  ('00000000-0000-4000-8000-000000006005', 'rek-baru@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000006001', 'owner'),
  ('00000000-0000-4000-8000-000000006002', 'hr_staff'),
  ('00000000-0000-4000-8000-000000006003', 'site_manager'),
  ('00000000-0000-4000-8000-000000006004', 'marketing'),
  ('00000000-0000-4000-8000-000000006005', 'marketing');
insert into public.careers (id, slug, title, content_status) values
  ('00000000-0000-4000-8000-000000006090', 'uji-rekrutmen', 'Uji rekrutmen', 'terbit');
insert into public.job_applications (id, career_id, full_name, phone, email, cv_path, consent_pdp_at, consent_text_version) values
  ('00000000-0000-4000-8000-000000006091', '00000000-0000-4000-8000-000000006090', 'Pelamar Satu', '+6281200006091', 'satu@kis.test', 'x/1.pdf', now(), 'v1'),
  ('00000000-0000-4000-8000-000000006092', '00000000-0000-4000-8000-000000006090', 'Pelamar Dua', '+6281200006092', 'dua@kis.test', 'x/2.pdf', now(), 'v1');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006004', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006004", "role": "authenticated"}', true);
select is((select count(*)::int from public.job_applications where career_id = '00000000-0000-4000-8000-000000006090'), 0, 'marketing tidak melihat lamaran');
select throws_ok(
  $$select public.move_application('00000000-0000-4000-8000-000000006091', 'diproses')$$,
  '42501', null, 'marketing tidak bisa memindah tahap'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006002', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006002", "role": "authenticated"}', true);
select is((select count(*)::int from public.job_applications where career_id = '00000000-0000-4000-8000-000000006090'), 2, 'hr melihat semua lamaran');
select lives_ok(
  $$select public.move_application('00000000-0000-4000-8000-000000006091', 'diproses', 'Berkas lengkap')$$,
  'hr memindah ke seleksi berkas'
);
select throws_ok(
  $$select public.move_application('00000000-0000-4000-8000-000000006091', 'penawaran')$$,
  '22023', 'Buat offering letter dulu.', 'penawaran butuh offering letter'
);
select throws_ok(
  $$select public.move_application('00000000-0000-4000-8000-000000006092', 'ditolak')$$,
  '22023', 'Tulis alasan penolakan.', 'tolak butuh alasan'
);
select throws_ok(
  $$select public.move_application('00000000-0000-4000-8000-000000006091', 'diterima')$$,
  '22023', null, 'diterima hanya lewat jadikan karyawan'
);
select lives_ok(
  $$select public.schedule_interview('00000000-0000-4000-8000-000000006091', now() + interval '1 day', 'langsung', 'Kantor KIS', '00000000-0000-4000-8000-000000006003')$$,
  'hr menjadwalkan wawancara'
);
select is(
  (select status::text from public.job_applications where id = '00000000-0000-4000-8000-000000006091'),
  'wawancara', 'jadwal wawancara memindah tahap ke wawancara'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006003', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006003", "role": "authenticated"}', true);
select is((select count(*)::int from public.job_applications where career_id = '00000000-0000-4000-8000-000000006090'), 1, 'pewawancara hanya melihat pelamar yang diwawancarai');
select lives_ok(
  $$select public.score_interview((select id from public.job_interviews where application_id = '00000000-0000-4000-8000-000000006091'), 4, 'lolos', 'Komunikasi baik')$$,
  'pewawancara memberi nilai'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006002', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006002", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_job_offer('00000000-0000-4000-8000-000000006091', 'Staf marketing', 'tetap', current_date + 14, 5000000, current_date + 7, null, current_date + 200)$$,
  '23514', null, 'karyawan tetap tanpa tanggal berakhir'
);
select matches(
  (public.save_job_offer('00000000-0000-4000-8000-000000006091', 'Staf marketing', 'kontrak', current_date + 14, 5000000, current_date + 7, 'Marketing', current_date + 380) ->> 'number'),
  '^OL-[0-9]{4}-[0-9]{4}$', 'offering letter bernomor'
);
select throws_ok(
  $$select public.hire_applicant('00000000-0000-4000-8000-000000006091', '00000000-0000-4000-8000-000000006005')$$,
  '42501', null, 'staf hr tidak bisa menjadikan karyawan'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006001', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006001", "role": "authenticated"}', true);
select lives_ok(
  $$select public.hire_applicant('00000000-0000-4000-8000-000000006091', '00000000-0000-4000-8000-000000006005')$$,
  'owner menjadikan pelamar karyawan'
);
select is(
  (select employment_status::text from public.employee_profiles where user_id = '00000000-0000-4000-8000-000000006005'),
  'kontrak', 'status kerja dari offering letter'
);

select * from finish();
rollback;