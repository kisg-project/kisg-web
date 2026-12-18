begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000006501', 'pk-owner@kis.test'),
  ('00000000-0000-4000-8000-000000006502', 'pk-hr@kis.test'),
  ('00000000-0000-4000-8000-000000006503', 'pk-karyawan@kis.test'),
  ('00000000-0000-4000-8000-000000006504', 'pk-atasan@kis.test'),
  ('00000000-0000-4000-8000-000000006505', 'pk-fin@kis.test');
insert into public.user_roles (user_id, role, is_primary) values
  ('00000000-0000-4000-8000-000000006501', 'owner', true),
  ('00000000-0000-4000-8000-000000006502', 'hr_manager', true),
  ('00000000-0000-4000-8000-000000006503', 'marketing', true),
  ('00000000-0000-4000-8000-000000006504', 'marketing_manager', true),
  ('00000000-0000-4000-8000-000000006505', 'finance', true);
update public.profiles set full_name = 'Karyawan Dinilai' where id = '00000000-0000-4000-8000-000000006503';
update public.employee_profiles set manager_id = '00000000-0000-4000-8000-000000006504'
where user_id = '00000000-0000-4000-8000-000000006503';

create temporary table uji_pk (name text primary key, id uuid) on commit drop;
grant all on uji_pk to authenticated;

select is(private.performance_grade(4.5), 'A', 'nilai 4,5 berpredikat A');
select is(private.performance_grade(1.49), 'E', 'nilai di bawah 1,5 berpredikat E');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006503', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006503", "role": "authenticated"}', true);
select throws_ok(
  $$select public.open_performance_cycle('Semester uji', current_date - 30, current_date + 150, current_date + 160, current_date + 170)$$,
  '42501', null, 'karyawan biasa tidak bisa membuka periode'
);
select throws_ok(
  $$select public.save_competency_template(null, '[{"name": "Disiplin"}]'::jsonb)$$,
  '42501', null, 'karyawan biasa tidak bisa mengubah template kompetensi'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006502', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006502", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_performance_settings(70)$$, '42501', null, 'manajer HR tidak bisa mengubah bobot nilai'
);
select throws_ok(
  $$select public.open_performance_cycle('Semester uji', (now() at time zone 'Asia/Jakarta')::date, (now() at time zone 'Asia/Jakarta')::date + 180, (now() at time zone 'Asia/Jakarta')::date + 20, (now() at time zone 'Asia/Jakarta')::date + 10)$$,
  '22023', null, 'tenggat atasan tidak boleh sebelum tenggat penilaian diri'
);
insert into uji_pk values ('periode', public.open_performance_cycle(
  'Semester uji 2027', (now() at time zone 'Asia/Jakarta')::date - 30, (now() at time zone 'Asia/Jakarta')::date + 150,
  (now() at time zone 'Asia/Jakarta')::date + 160, (now() at time zone 'Asia/Jakarta')::date + 170
));
select throws_ok(
  $$select public.open_performance_cycle('Semester kedua', current_date, current_date + 10, current_date + 11, current_date + 12)$$,
  '23505', null, 'hanya satu periode yang boleh berjalan'
);
insert into uji_pk
select 'review', id from public.performance_reviews
where cycle_id = (select id from uji_pk where name = 'periode') and user_id = '00000000-0000-4000-8000-000000006503';
select is(
  (select appraiser_id from public.performance_reviews where id = (select id from uji_pk where name = 'review')),
  '00000000-0000-4000-8000-000000006504'::uuid, 'penilai diambil dari atasan langsung'
);
select is(
  (select count(*)::integer from public.performance_items where review_id = (select id from uji_pk where name = 'review') and kind = 'kompetensi'),
  6, 'kompetensi disalin dari template bawaan'
);
select is(
  (select count(*)::integer from public.performance_reviews r
   where r.cycle_id = (select id from uji_pk where name = 'periode') and r.user_id = '00000000-0000-4000-8000-000000006501'),
  0, 'owner tidak ikut dinilai'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006503', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006503", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_review_goals((select id from uji_pk where name = 'review'), '[{"title": "Booking unit", "weight": 100}]'::jsonb)$$,
  '42501', null, 'karyawan tidak bisa menyusun sasarannya sendiri'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006504', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006504", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_review_goals((select id from uji_pk where name = 'review'), '[{"title": "Booking unit", "weight": 60}, {"title": "Survei lokasi", "weight": 30}]'::jsonb)$$,
  '22023', null, 'total bobot sasaran wajib 100 persen'
);
select lives_ok(
  $$select public.save_review_goals((select id from uji_pk where name = 'review'), '[{"title": "Booking unit", "target": "6 unit", "weight": 60}, {"title": "Survei lokasi", "target": "20 survei", "weight": 40}]'::jsonb)$$,
  'atasan menyimpan sasaran'
);
select lives_ok(
  $$select public.submit_review_goals((select id from uji_pk where name = 'review'))$$, 'atasan mengirim sasaran'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006503', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006503", "role": "authenticated"}', true);
select is(
  (select count(*)::integer from public.performance_review_items(array[(select id from uji_pk where name = 'review')])),
  8, 'karyawan melihat sasaran dan kompetensi'
);
select throws_ok(
  $$select public.submit_self_review((select id from uji_pk where name = 'review'), '[]'::jsonb)$$,
  '22023', null, 'semua butir wajib dinilai'
);
select lives_ok(
  $$select public.submit_self_review(
    (select id from uji_pk where name = 'review'),
    (select jsonb_agg(jsonb_build_object('id', id, 'score', 5)) from public.performance_review_items(array[(select id from uji_pk where name = 'review')])),
    'Target booking tercapai.'
  )$$,
  'karyawan mengirim penilaian diri'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006504', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006504", "role": "authenticated"}', true);
select is(
  (select min(self_score)::integer from public.performance_review_items(array[(select id from uji_pk where name = 'review')])),
  5, 'atasan melihat nilai diri setelah dikirim'
);
select throws_ok(
  $$select public.submit_manager_review(
    (select id from uji_pk where name = 'review'),
    (select jsonb_agg(jsonb_build_object('id', id, 'score', 4)) from public.performance_review_items(array[(select id from uji_pk where name = 'review')])),
    ''
  )$$,
  '22023', null, 'catatan atasan wajib diisi'
);
select lives_ok(
  $$select public.submit_manager_review(
    (select id from uji_pk where name = 'review'),
    (select jsonb_agg(jsonb_build_object('id', id, 'score', case when kind = 'sasaran' and title = 'Survei lokasi' then 5 else 4 end))
     from public.performance_review_items(array[(select id from uji_pk where name = 'review')])),
    'Kinerja baik, tingkatkan follow up.'
  )$$,
  'atasan mengirim nilai'
);
select results_eq(
  $$select goal_score, competency_score, final_score, grade from public.performance_reviews where id = (select id from uji_pk where name = 'review')$$,
  $$values (4.40::numeric, 4.00::numeric, 4.24::numeric, 'B'::text)$$,
  'nilai akhir memakai bobot 60 sasaran dan 40 kompetensi'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006503', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006503", "role": "authenticated"}', true);
select is(
  (select final_score from public.performance_review_list() where id = (select id from uji_pk where name = 'review')),
  null::numeric, 'karyawan belum melihat nilai sebelum HR mengunci'
);
select is(
  (select count(manager_score)::integer from public.performance_review_items(array[(select id from uji_pk where name = 'review')])),
  0, 'nilai atasan per butir tersembunyi sebelum dikunci'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006505', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006505", "role": "authenticated"}', true);
select is(
  (select count(*)::integer from public.performance_review_list() where user_id = '00000000-0000-4000-8000-000000006503'),
  0, 'keuangan tidak melihat penilaian orang lain'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006502', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006502", "role": "authenticated"}', true);
select lives_ok(
  $$select public.return_performance_review((select id from uji_pk where name = 'review'), 'Lengkapi catatan per sasaran.')$$,
  'HR mengembalikan penilaian ke atasan'
);
select is(
  (select final_score from public.performance_reviews where id = (select id from uji_pk where name = 'review')),
  null::numeric, 'nilai dihapus saat dikembalikan'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006504', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006504", "role": "authenticated"}', true);
select lives_ok(
  $$select public.submit_manager_review(
    (select id from uji_pk where name = 'review'),
    (select jsonb_agg(jsonb_build_object('id', id, 'score', case when kind = 'sasaran' and title = 'Survei lokasi' then 5 else 4 end, 'note', 'Sesuai target'))
     from public.performance_review_items(array[(select id from uji_pk where name = 'review')])),
    'Kinerja baik, tingkatkan follow up.'
  )$$,
  'atasan mengirim ulang nilai'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006502', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006502", "role": "authenticated"}', true);
select lives_ok(
  $$select public.finalize_performance_review((select id from uji_pk where name = 'review'), null)$$, 'HR mengunci hasil'
);
select throws_ok(
  $$select public.close_performance_cycle((select id from uji_pk where name = 'periode'))$$,
  '22023', null, 'periode tidak bisa ditutup selama ada penilaian belum selesai'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000006503', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000006503", "role": "authenticated"}', true);
select results_eq(
  $$select final_score, grade from public.performance_review_list() where id = (select id from uji_pk where name = 'review')$$,
  $$values (4.24::numeric, 'B'::text)$$,
  'karyawan melihat hasil setelah dikunci'
);
select lives_ok(
  $$select public.acknowledge_performance_review((select id from uji_pk where name = 'review'), 'Terima kasih.')$$,
  'karyawan menyetujui hasil'
);
select throws_ok(
  $$select public.acknowledge_performance_review((select id from uji_pk where name = 'review'), null)$$,
  '22023', null, 'hasil tidak bisa disetujui dua kali'
);

select * from finish();
rollback;
