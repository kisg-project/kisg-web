begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000002201', 'uji-hapus@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000002201', 'marketing');

insert into public.attendance_records (
  id, user_id, work_date, clock_in_at, clock_in_lat, clock_in_lng, clock_in_photo_path
) values
  ('00000000-0000-4000-8000-000000002211', '00000000-0000-4000-8000-000000002201',
   private.today_wib() - 10, now() - interval '10 days', -6.2, 106.9,
   '00000000-0000-4000-8000-000000002201/lama/masuk.webp'),
  ('00000000-0000-4000-8000-000000002212', '00000000-0000-4000-8000-000000002201',
   private.today_wib() - 1, now() - interval '1 day', -6.2, 106.9,
   '00000000-0000-4000-8000-000000002201/baru/masuk.webp');

insert into public.attendance_exceptions (
  id, user_id, work_date, kind, lat, lng, reason, photo_path
) values (
  '00000000-0000-4000-8000-000000002221', '00000000-0000-4000-8000-000000002201',
  private.today_wib() - 10, 'masuk', -6.3, 107.0, 'Survei lahan di lokasi lain.',
  '00000000-0000-4000-8000-000000002201/lama/luar.webp'
);

insert into public.work_reports (user_id, work_date, kind, content) values
  ('00000000-0000-4000-8000-000000002201', private.today_wib() - 10, 'rencana', 'Rencana kerja lama uji.'),
  ('00000000-0000-4000-8000-000000002201', private.today_wib() - 1, 'rencana', 'Rencana kerja baru uji.');

insert into public.notifications (user_id, kind, title, dedupe_key, created_at) values
  ('00000000-0000-4000-8000-000000002201', 'lead_baru', 'Lama', 'uji-hapus-lama', now() - interval '10 days'),
  ('00000000-0000-4000-8000-000000002201', 'lead_baru', 'Baru', 'uji-hapus-baru', now() - interval '1 day');

insert into public.leads (
  id, full_name, phone, source_kind, consent_pdp_at, consent_text_version, created_at
) values
  ('00000000-0000-4000-8000-000000002231', 'Lead Lama Uji', '+6281200002231', 'website',
   now() - interval '10 days', 'uji', now() - interval '10 days'),
  ('00000000-0000-4000-8000-000000002232', 'Lead Baru Uji', '+6281200002232', 'website',
   now() - interval '1 day', 'uji', now() - interval '1 day');
update public.leads set merged_into_id = '00000000-0000-4000-8000-000000002231'
where id = '00000000-0000-4000-8000-000000002232';

insert into public.chat_sessions (id, ip_hash, created_at) values
  ('00000000-0000-4000-8000-000000002241', 'uji-lama', now() - interval '10 days'),
  ('00000000-0000-4000-8000-000000002242', 'uji-baru', now() - interval '1 day');
insert into public.chat_messages (session_id, role, content) values
  ('00000000-0000-4000-8000-000000002241', 'user', 'Halo, ini pesan lama.');

select ok(
  exists (select 1 from public.approval_tasks where doc_id = '00000000-0000-4000-8000-000000002221'),
  'pengajuan lama punya tugas persetujuan sebelum dihapus'
);

select lives_ok(
  $$select private.purge_trial_data(now() - interval '5 days')$$,
  'data uji sebelum batas dihapus tanpa galat'
);

select is(
  (select array_agg(id order by id) from public.attendance_records
   where user_id = '00000000-0000-4000-8000-000000002201'),
  array['00000000-0000-4000-8000-000000002212'::uuid],
  'absen sebelum batas terhapus, sesudah batas tetap'
);
select is(
  (select count(*)::integer from public.attendance_exceptions
   where id = '00000000-0000-4000-8000-000000002221'),
  0, 'pengajuan di luar lokasi lama terhapus'
);
select is(
  (select count(*)::integer from public.approval_tasks
   where doc_id = '00000000-0000-4000-8000-000000002221'),
  0, 'tugas persetujuan pengajuan lama ikut terhapus'
);
select is(
  (select array_agg(content) from public.work_reports
   where user_id = '00000000-0000-4000-8000-000000002201'),
  array['Rencana kerja baru uji.'],
  'laporan harian sebelum batas terhapus'
);
select is(
  (select array_agg(title) from public.notifications
   where user_id = '00000000-0000-4000-8000-000000002201' and kind <> 'checklist_tugas'),
  array['Baru'],
  'notifikasi sebelum batas terhapus'
);
select is(
  (select array_agg(full_name) from public.leads
   where id in ('00000000-0000-4000-8000-000000002231', '00000000-0000-4000-8000-000000002232')),
  array['Lead Baru Uji'],
  'lead sebelum batas terhapus'
);
select is(
  (select merged_into_id from public.leads where id = '00000000-0000-4000-8000-000000002232'),
  null,
  'lead baru yang digabung ke lead lama tetap ada tanpa rujukan'
);
select is(
  (select count(*)::integer from public.chat_messages
   where session_id = '00000000-0000-4000-8000-000000002241'),
  0, 'pesan chat lama ikut terhapus'
);
select is(
  (select array_agg(ip_hash) from public.chat_sessions
   where id in ('00000000-0000-4000-8000-000000002241', '00000000-0000-4000-8000-000000002242')),
  array['uji-baru'],
  'sesi chat sebelum batas terhapus'
);
select is(
  (select count(*)::integer from public.audit_log
   where table_name = 'leads' and row_id = '00000000-0000-4000-8000-000000002231'),
  0, 'jejak lead lama di log audit ikut dibersihkan'
);

set local role authenticated;
select throws_ok(
  $$select private.purge_trial_data(now())$$,
  '42501', null, 'akun portal tidak bisa menjalankan penghapusan'
);
reset role;

select * from finish();
rollback;
