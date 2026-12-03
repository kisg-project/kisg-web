begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000001701', 'owner-rantai@kis.test'),
  ('00000000-0000-4000-8000-000000001702', 'manajer-rantai@kis.test'),
  ('00000000-0000-4000-8000-000000001703', 'marketing-rantai@kis.test'),
  ('00000000-0000-4000-8000-000000001704', 'wakil-rantai@kis.test'),
  ('00000000-0000-4000-8000-000000001705', 'akuntansi-rantai@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000001701', 'owner'),
  ('00000000-0000-4000-8000-000000001702', 'marketing_manager'),
  ('00000000-0000-4000-8000-000000001703', 'marketing'),
  ('00000000-0000-4000-8000-000000001704', 'marketing_admin'),
  ('00000000-0000-4000-8000-000000001705', 'finance');

insert into public.attendance_exceptions (id, user_id, work_date, kind, lat, lng, reason, photo_path) values
  ('00000000-0000-4000-8000-000000001711', '00000000-0000-4000-8000-000000001703', '2026-02-02', 'masuk', -6.2, 107.0, 'Survei lahan bersama calon pembeli.', 'a.webp');

select is(
  (select assignee_ids from public.approval_tasks where doc_id = '00000000-0000-4000-8000-000000001711' and status = 'menunggu'),
  array['00000000-0000-4000-8000-000000001702'::uuid],
  'supervisor kosong: persetujuan naik ke manajer marketing'
);
select ok(
  (select due_at between now() + interval '23 hours' and now() + interval '25 hours'
   from public.approval_tasks where doc_id = '00000000-0000-4000-8000-000000001711' and status = 'menunggu'),
  'batas waktu 24 jam'
);

insert into public.approval_delegations (user_id, delegate_id, starts_on, ends_on) values
  ('00000000-0000-4000-8000-000000001702', '00000000-0000-4000-8000-000000001704', private.today_wib(), private.today_wib() + 3);
insert into public.attendance_exceptions (id, user_id, work_date, kind, lat, lng, reason, photo_path) values
  ('00000000-0000-4000-8000-000000001712', '00000000-0000-4000-8000-000000001703', '2026-02-03', 'masuk', -6.2, 107.0, 'Bertemu notaris di Cikarang pagi ini.', 'b.webp');
select is(
  (select assignee_ids from public.approval_tasks where doc_id = '00000000-0000-4000-8000-000000001712' and status = 'menunggu'),
  array['00000000-0000-4000-8000-000000001704'::uuid],
  'manajer tidak di kantor: persetujuan ke wakilnya'
);

update public.approval_delegations set delegate_id = null
where user_id = '00000000-0000-4000-8000-000000001702';
insert into public.attendance_exceptions (id, user_id, work_date, kind, lat, lng, reason, photo_path) values
  ('00000000-0000-4000-8000-000000001713', '00000000-0000-4000-8000-000000001703', '2026-02-04', 'masuk', -6.2, 107.0, 'Pameran properti di mal Bekasi.', 'c.webp');
select is(
  (select assignee_ids from public.approval_tasks where doc_id = '00000000-0000-4000-8000-000000001713' and status = 'menunggu'),
  array['00000000-0000-4000-8000-000000001701'::uuid],
  'tidak di kantor tanpa wakil: naik ke atasan, berakhir di Direktur Utama'
);
delete from public.approval_delegations where user_id = '00000000-0000-4000-8000-000000001702';

insert into public.approval_flow_steps (doc_type, step_order, kind, position_id, label)
select 'absen_luar_lokasi', 2, 'jabatan', id, 'Manajer Keuangan' from public.positions where code = 'manajer_keuangan';
insert into public.approval_flow_steps (doc_type, step_order, kind, position_id, label, min_amount)
select 'absen_luar_lokasi', 3, 'jabatan', id, 'Staf Akuntansi', 1000000 from public.positions where code = 'staf_akuntansi';

set local role service_role;
select lives_ok(
  $$select public.decide_attendance_exception('00000000-0000-4000-8000-000000001702', '00000000-0000-4000-8000-000000001711', 'disetujui')$$,
  'manajer menyetujui langkah pertama'
);
reset role;

select is(
  (select row(status, note)::text from public.approval_tasks
   where doc_id = '00000000-0000-4000-8000-000000001711' and step_order = 2),
  '(dilewati,"jabatan belum terisi")',
  'langkah jabatan kosong dilewati dengan alasan'
);
select is(
  (select row(status, note)::text from public.approval_tasks
   where doc_id = '00000000-0000-4000-8000-000000001711' and step_order = 3),
  '(dilewati,"di bawah batas nominal")',
  'langkah di atas batas nominal dilewati untuk dokumen tanpa nominal'
);
select is(
  (select status::text from public.attendance_exceptions where id = '00000000-0000-4000-8000-000000001711'),
  'disetujui',
  'langkah terakhir selesai: dokumen disetujui'
);

delete from public.approval_flow_steps where doc_type = 'absen_luar_lokasi' and step_order > 1;

update public.approval_tasks set due_at = now() - interval '1 minute'
where doc_id = '00000000-0000-4000-8000-000000001712' and status = 'menunggu';
select is(public.approval_escalate(), 1, 'satu persetujuan lewat batas waktu');
select is(
  (select count(*)::integer from public.approval_tasks
   where doc_id = '00000000-0000-4000-8000-000000001712' and status = 'dieskalasi'),
  1,
  'tugas lama ditandai dieskalasi'
);
select ok(
  exists (
    select 1 from public.approval_tasks
    where doc_id = '00000000-0000-4000-8000-000000001712' and status = 'menunggu'
      and '00000000-0000-4000-8000-000000001701'::uuid = any (assignee_ids)
  ),
  'eskalasi naik ke atasan, berakhir di Direktur Utama'
);
select ok(
  exists (select 1 from public.notifications
          where user_id = '00000000-0000-4000-8000-000000001701' and kind = 'persetujuan_baru'),
  'penyetuju baru diberi tahu'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000001703", "role": "authenticated"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000001703', true);
select ok(
  (select count(*) from public.approval_tasks where requester_id = '00000000-0000-4000-8000-000000001703') > 0,
  'pengaju melihat riwayat persetujuannya'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000001705", "role": "authenticated"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000001705', true);
select is(
  (select count(*)::integer from public.approval_tasks),
  0,
  'karyawan lain tidak melihat persetujuan orang lain'
);
select throws_ok(
  $$insert into public.approval_delegations (user_id, starts_on, ends_on) values ('00000000-0000-4000-8000-000000001702', current_date, current_date)$$,
  '42501', null, 'tidak bisa mengisi tidak di kantor untuk orang lain'
);
select throws_ok(
  $$select public.approval_escalate()$$,
  '42501', null, 'eskalasi hanya dijalankan server'
);
select throws_ok(
  $$select public.save_approval_flow('absen_luar_lokasi', 24, 12, '[{"kind": "atasan"}]'::jsonb)$$,
  '42501', null, 'hanya Direktur Utama yang mengatur alur'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000001701", "role": "authenticated"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000001701', true);
select lives_ok(
  format(
    $$select public.save_approval_flow('absen_luar_lokasi', 48, 6, '[{"kind": "jabatan", "position_id": "%s"}, {"kind": "atasan", "label": ""}]'::jsonb)$$,
    (select id from public.positions where code = 'manajer_keuangan')
  ),
  'Direktur Utama menyimpan alur baru'
);
select results_eq(
  $$select step_order::integer, kind::text, label from public.approval_flow_steps
    where doc_type = 'absen_luar_lokasi' order by step_order$$,
  $$values (1, 'jabatan', 'Manajer Keuangan'), (2, 'atasan', 'Atasan langsung')$$,
  'langkah diurutkan ulang dan label terisi otomatis'
);
select throws_ok(
  $$select public.save_approval_flow('absen_luar_lokasi', 24, 30, '[{"kind": "atasan"}]'::jsonb)$$,
  '22023', null, 'pengingat setelah batas waktu ditolak'
);
reset role;

select * from finish();
rollback;
