begin;
create extension if not exists pgtap with schema extensions;
select plan(40);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000007501', 'lembur-owner@kis.test'),
  ('00000000-0000-4000-8000-000000007502', 'lembur-hr@kis.test'),
  ('00000000-0000-4000-8000-000000007503', 'lembur-karyawan@kis.test'),
  ('00000000-0000-4000-8000-000000007504', 'lembur-atasan@kis.test'),
  ('00000000-0000-4000-8000-000000007505', 'lembur-lain@kis.test');
insert into public.user_roles (user_id, role, is_primary) values
  ('00000000-0000-4000-8000-000000007501', 'owner', true),
  ('00000000-0000-4000-8000-000000007502', 'hr_manager', true),
  ('00000000-0000-4000-8000-000000007503', 'site_supervisor', true),
  ('00000000-0000-4000-8000-000000007504', 'site_manager', true),
  ('00000000-0000-4000-8000-000000007505', 'marketing', true);
update public.profiles set activated_at = now()
where id in (
  '00000000-0000-4000-8000-000000007501', '00000000-0000-4000-8000-000000007502',
  '00000000-0000-4000-8000-000000007503', '00000000-0000-4000-8000-000000007504',
  '00000000-0000-4000-8000-000000007505'
);
update public.profiles set full_name = 'Karyawan Lembur' where id = '00000000-0000-4000-8000-000000007503';
update public.profiles set full_name = 'Atasan Lembur' where id = '00000000-0000-4000-8000-000000007504';
update public.profiles set full_name = 'Manajer HR Lembur' where id = '00000000-0000-4000-8000-000000007502';
insert into public.position_holders (position_id, user_id)
select p.id, v.user_id
from (values
  ('pengawas_lapangan', '00000000-0000-4000-8000-000000007503'::uuid),
  ('site_manager', '00000000-0000-4000-8000-000000007504'::uuid),
  ('manajer_hr', '00000000-0000-4000-8000-000000007502'::uuid)
) as v (code, user_id)
join public.positions p on p.code = v.code
where not exists (
  select 1 from public.position_holders h
  where h.position_id = p.id and h.user_id = v.user_id and h.ended_at is null
);
update public.employee_profiles
set joined_on = private.today_wib() - 800, manager_id = '00000000-0000-4000-8000-000000007504'
where user_id = '00000000-0000-4000-8000-000000007503';
insert into public.work_schedules (scope, user_id, start_time, end_time, workdays, late_tolerance_min)
values ('karyawan', '00000000-0000-4000-8000-000000007503', '08:00', '17:00', '{1,2,3,4,5}', 0);
insert into public.approval_stamps (
  id, doc_type, doc_id, subject_user_id, decision, signer_id, signer_name, signer_role, content_hash, verify_code
) values (
  '00000000-0000-4000-8000-000000007590', 'kontrak_kerja', gen_random_uuid(), '00000000-0000-4000-8000-000000007503',
  'disetujui', '00000000-0000-4000-8000-000000007503', 'Karyawan Lembur', 'site_supervisor', repeat('c', 64), repeat('d', 64)
);
insert into public.employee_documents (id, user_id, kind, path, mime_type, size_bytes) values (
  '00000000-0000-4000-8000-000000007591', '00000000-0000-4000-8000-000000007503', 'kontrak_kerja',
  '00000000-0000-4000-8000-000000007503/kontrak-lembur.pdf', 'application/pdf', 1000
);
insert into public.employment_contracts (
  number, user_id, employment_status, position_name, starts_on, base_salary, fixed_allowance, title,
  clauses, status, meterai_serial, started_at, employee_stamp_id, document_id
) values (
  'PK-2097-0001', '00000000-0000-4000-8000-000000007503', 'tetap', 'Pengawas Lapangan', private.today_wib() - 400,
  5000000, 190000, 'Perjanjian Kerja Waktu Tidak Tertentu',
  '[{"title": "Masa kerja", "body": "Berlaku sejak tanggal mulai."}]'::jsonb,
  'berlaku', 'meterai-uji-lembur', now(), '00000000-0000-4000-8000-000000007590',
  '00000000-0000-4000-8000-000000007591'
);

create temporary table uji_lbr (name text primary key, id uuid) on commit drop;
grant all on uji_lbr to authenticated;
create temporary table uji_tgl (name text primary key, d date) on commit drop;
grant all on uji_tgl to authenticated;
insert into uji_tgl
select name, date_trunc('week', private.today_wib() + 14)::date + offset_days
from (values ('senin', 0), ('selasa', 1), ('rabu', 2), ('kamis', 3), ('jumat', 4), ('sabtu', 5), ('selasa_depan', 8))
  as v (name, offset_days);
insert into uji_tgl values
  ('lalu', private.today_wib() - 1 - case extract(isodow from private.today_wib() - 1)::integer
    when 6 then 1 when 7 then 2 else 0 end);
create function pg_temp.jam(p_hari text, p_jam time)
returns timestamptz
language sql
stable
as $$ select (d + p_jam) at time zone 'Asia/Jakarta' from uji_tgl where name = p_hari $$;

select is(private.overtime_weighted_hours('hari_kerja', false, 180), 5.50, 'hari kerja: jam pertama 1,5 kali lalu 2 kali');
select is(private.overtime_weighted_hours('hari_libur', false, 600), 23.00, 'hari libur 5 hari kerja: 8 jam 2 kali, jam 9 3 kali, jam 10 4 kali');
select is(private.overtime_weighted_hours('hari_libur', true, 480), 17.00, 'hari libur 6 hari kerja: 7 jam 2 kali, jam 8 3 kali');
select is(
  private.overtime_hourly_wage('00000000-0000-4000-8000-000000007503', (select d from uji_tgl where name = 'senin')),
  30000::bigint, 'upah per jam 1/173 dari gaji pokok dan tunjangan tetap kontrak'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007503', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007503", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_overtime(pg_temp.jam('senin', '16:00'), pg_temp.jam('senin', '18:00'), 'Pengecoran lantai dua')$$,
  '22023', 'Jam lembur tidak boleh di dalam jam kerja (08.00 sampai 17.00).', 'lembur di dalam jam kerja ditolak'
);
select throws_ok(
  $$select public.request_overtime(pg_temp.jam('senin', '17:00'), pg_temp.jam('senin', '17:20'), 'Pengecoran lantai dua')$$,
  '22023', 'Lembur minimal 30 menit.', 'lembur di bawah 30 menit ditolak'
);
select throws_ok(
  $$select public.request_overtime(pg_temp.jam('senin', '17:00'), pg_temp.jam('senin', '22:00'), 'Pengecoran lantai dua')$$,
  '22023', 'Lembur hari kerja paling lama 4 jam sehari.', 'batas lembur hari kerja dijaga'
);
select throws_ok(
  $$select public.request_overtime(pg_temp.jam('lalu', '18:00'), pg_temp.jam('lalu', '20:00'), 'Perbaikan pompa air')$$,
  '22023', 'Lembur diajukan sebelum jam mulai. Minta atasan atau HR mengajukan untuk Anda.',
  'karyawan tidak mengajukan lembur yang sudah lewat'
);
select throws_ok(
  $$select public.request_overtime(pg_temp.jam('senin', '17:00'), pg_temp.jam('senin', '19:00'), 'Pengecoran lantai dua', '00000000-0000-4000-8000-000000007505')$$,
  '42501', 'Lembur untuk karyawan lain diajukan atasan atau HR.', 'karyawan tidak mengajukan lembur untuk orang lain'
);
insert into uji_lbr values ('lembur', public.request_overtime(
  pg_temp.jam('senin', '17:00'), pg_temp.jam('senin', '20:00'), 'Pengecoran lantai dua blok A'
));
select results_eq(
  $$select number like 'LBR-____-0%', minutes::integer, day_kind::text, six_day_week, status::text
    from public.overtime_requests where id = (select id from uji_lbr where name = 'lembur')$$,
  $$values (true, 180, 'hari_kerja'::text, false, 'menunggu'::text)$$,
  'lembur hari kerja bernomor menunggu persetujuan'
);
select throws_like(
  $$select public.request_overtime(pg_temp.jam('senin', '19:00'), pg_temp.jam('senin', '21:00'), 'Pengecoran lantai dua')$$,
  'Jam itu sudah ada di pengajuan LBR-%', 'jam lembur yang bertumpuk ditolak'
);
select lives_ok(
  $$select public.request_overtime(pg_temp.jam('selasa', '17:00'), pg_temp.jam('selasa', '21:00'), 'Pengecoran kolom'),
      public.request_overtime(pg_temp.jam('rabu', '17:00'), pg_temp.jam('rabu', '21:00'), 'Pengecoran balok'),
      public.request_overtime(pg_temp.jam('kamis', '17:00'), pg_temp.jam('kamis', '21:00'), 'Pengecoran pelat')$$,
  'lembur hari kerja lain di minggu yang sama bisa diajukan'
);
select throws_ok(
  $$select public.request_overtime(pg_temp.jam('jumat', '17:00'), pg_temp.jam('jumat', '21:00'), 'Pengecoran tangga')$$,
  '22023', 'Lembur hari kerja paling lama 18 jam seminggu. Sisa minggu ini 3 jam.', 'batas lembur seminggu dijaga'
);
select throws_ok(
  $$select public.request_overtime(pg_temp.jam('sabtu', '08:00'), pg_temp.jam('sabtu', '20:00'), 'Memasang rangka atap')$$,
  '22023', 'Lembur hari libur paling lama 11 jam sehari.', 'batas lembur hari libur dijaga'
);
insert into uji_lbr values ('libur', public.request_overtime(
  pg_temp.jam('sabtu', '08:00'), pg_temp.jam('sabtu', '18:00'), 'Memasang rangka atap'
));
select results_eq(
  $$select day_kind::text, minutes::integer, six_day_week
    from public.overtime_requests where id = (select id from uji_lbr where name = 'libur')$$,
  $$values ('hari_libur'::text, 600, false)$$,
  'Sabtu di jadwal lima hari kerja dihitung hari libur'
);
select lives_ok(
  $$select public.request_leave((select id from public.leave_types where name = 'Izin' and is_active), (select d from uji_tgl where name = 'selasa_depan'), (select d from uji_tgl where name = 'selasa_depan'), 'Mengurus dokumen keluarga')$$,
  'karyawan mengajukan izin sehari penuh'
);
select throws_like(
  $$select public.request_overtime(pg_temp.jam('selasa_depan', '17:00'), pg_temp.jam('selasa_depan', '19:00'), 'Pengecoran pondasi')$$,
  'Tanggal itu ada di pengajuan cuti CUTI-%', 'lembur di hari izin sehari penuh ditolak'
);
select lives_ok(
  $$select public.update_overtime_request((select id from uji_lbr where name = 'lembur'), pg_temp.jam('senin', '17:30'), pg_temp.jam('senin', '20:30'), 'Pengecoran lantai dua blok A dan B')$$,
  'pengajuan yang belum ditandatangani bisa diubah'
);
select is(
  (select starts_at = pg_temp.jam('senin', '17:30') and minutes = 180
   from public.overtime_requests where id = (select id from uji_lbr where name = 'lembur')),
  true, 'jam lembur yang diubah tersimpan'
);
select throws_ok(
  $$select public.save_overtime_settings(240, 1080, 660, 15, true)$$,
  '42501', 'Hanya owner dan manajer HR yang bisa mengubah aturan lembur.', 'karyawan tidak bisa mengubah aturan lembur'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007505', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007505", "role": "authenticated"}', true);
select results_eq(
  $$select (select count(*)::int from public.overtime_requests where user_id = '00000000-0000-4000-8000-000000007503'),
      (select count(*)::int from public.overtime_details(array[(select id from uji_lbr where name = 'lembur')]))$$,
  $$values (0, 0)$$,
  'karyawan lain tidak melihat lembur orang lain'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007504', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007504", "role": "authenticated"}', true);
select is(
  (select count(*)::int from public.overtime_requests where id = (select id from uji_lbr where name = 'lembur')),
  1, 'atasan melihat lembur anak buahnya'
);
select is(
  (select assignee_ids from public.approval_tasks
   where doc_type = 'lembur' and doc_id = (select id from uji_lbr where name = 'lembur') and status = 'menunggu'),
  array['00000000-0000-4000-8000-000000007504']::uuid[], 'langkah pertama menunggu atasan langsung'
);

reset role;
select throws_ok(
  $$select public.decide_overtime_request('00000000-0000-4000-8000-000000007502', (select id from uji_lbr where name = 'lembur'), 'disetujui')$$,
  '42501', 'Pengajuan ini sedang menunggu penyetuju lain.', 'manajer HR menunggu giliran setelah atasan'
);
select throws_ok(
  $$select public.decide_overtime_request('00000000-0000-4000-8000-000000007503', (select id from uji_lbr where name = 'lembur'), 'disetujui')$$,
  '42501', 'Pengajuan sendiri tidak bisa diputuskan sendiri.', 'karyawan tidak menyetujui lemburnya sendiri'
);
select is(
  public.decide_overtime_request('00000000-0000-4000-8000-000000007504', (select id from uji_lbr where name = 'lembur'), 'disetujui') ->> 'final',
  'false', 'atasan menyetujui lalu pengajuan lanjut ke manajer HR'
);
select is(
  (select assignee_ids from public.approval_tasks
   where doc_type = 'lembur' and doc_id = (select id from uji_lbr where name = 'lembur') and status = 'menunggu'),
  array['00000000-0000-4000-8000-000000007502']::uuid[], 'langkah kedua menunggu manajer HR'
);
select is(
  public.decide_overtime_request('00000000-0000-4000-8000-000000007502', (select id from uji_lbr where name = 'lembur'), 'disetujui') ->> 'final',
  'true', 'manajer HR menyetujui sebagai langkah terakhir'
);
select results_eq(
  $$select r.status::text,
      public.verify_approval((select s.verify_code from public.approval_stamps s
        where s.doc_type = 'lembur' and s.doc_id = r.id order by s.signed_at desc limit 1)) ->> 'document' like 'Lembur LBR-%'
    from public.overtime_requests r where r.id = (select id from uji_lbr where name = 'lembur')$$,
  $$values ('disetujui'::text, true)$$,
  'lembur disetujui dan capnya bisa diverifikasi'
);
insert into public.attendance_records (
  user_id, work_date, clock_in_at, clock_in_lat, clock_in_lng, clock_in_photo_path, clock_out_at
)
select '00000000-0000-4000-8000-000000007503', d, (d + time '08:00') at time zone 'Asia/Jakarta', -6.2, 107.0,
  'uji.webp', (d + time '19:47') at time zone 'Asia/Jakarta'
from uji_tgl where name = 'senin';

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007503', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007503", "role": "authenticated"}', true);
select results_eq(
  $$select actual_minutes, paid_minutes, weighted_hours, hourly_wage, amount
    from public.overtime_details(array[(select id from uji_lbr where name = 'lembur')])$$,
  $$values (137, 120, 3.50, 30000::bigint, 105000::bigint)$$,
  'realisasi dari jam pulang, dibulatkan 30 menit, dan upahnya terlihat oleh karyawan'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007504', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007504", "role": "authenticated"}', true);
select results_eq(
  $$select paid_minutes, hourly_wage, amount
    from public.overtime_details(array[(select id from uji_lbr where name = 'lembur')])$$,
  $$values (120, null::bigint, null::bigint)$$,
  'atasan melihat jam dibayar tanpa upah'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007502', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007502", "role": "authenticated"}', true);
insert into uji_lbr values ('susulan', public.request_overtime(
  pg_temp.jam('lalu', '18:00'), pg_temp.jam('lalu', '20:00'), 'Perbaikan pompa air gudang',
  '00000000-0000-4000-8000-000000007503'
));
select results_eq(
  $$select requested_by, status::text
    from public.overtime_requests where id = (select id from uji_lbr where name = 'susulan')$$,
  $$values ('00000000-0000-4000-8000-000000007502'::uuid, 'menunggu'::text)$$,
  'HR mengajukan lembur yang sudah lewat untuk karyawan'
);
select throws_ok(
  $$select public.cancel_overtime_request((select id from uji_lbr where name = 'lembur'))$$,
  '22023', 'Tulis alasan pembatalan minimal 5 karakter.', 'HR membatalkan lembur yang disetujui wajib beralasan'
);
select lives_ok(
  $$select public.save_overtime_settings(240, 1080, 660, 15, true)$$,
  'manajer HR mengubah pembulatan jam lembur'
);
select results_eq(
  $$select paid_minutes, weighted_hours, amount
    from public.overtime_details(array[(select id from uji_lbr where name = 'lembur')])$$,
  $$values (135, 4.00, 120000::bigint)$$,
  'pembulatan 15 menit langsung mengubah jam dan upah lembur'
);
select is(
  public.cancel_overtime_request((select id from uji_lbr where name = 'lembur'), 'Pengecoran ditunda karena hujan')::text,
  'disetujui', 'HR membatalkan lembur yang sudah disetujui dengan alasan'
);
select results_eq(
  $$select status::text, cancel_note
    from public.overtime_requests where id = (select id from uji_lbr where name = 'lembur')$$,
  $$values ('dibatalkan'::text, 'Pengecoran ditunda karena hujan'::text)$$,
  'lembur yang dibatalkan menyimpan alasannya'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007503', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007503", "role": "authenticated"}', true);
select is(
  public.cancel_overtime_request((select id from uji_lbr where name = 'libur'))::text,
  'menunggu', 'karyawan membatalkan lembur yang masih menunggu'
);

reset role;
select is(
  (select count(*)::int from public.approval_tasks
   where doc_type = 'lembur' and doc_id = (select id from uji_lbr where name = 'libur') and status = 'menunggu'),
  0, 'tugas persetujuan lembur yang dibatalkan ikut ditutup'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007501', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007501", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_overtime(pg_temp.jam('jumat', '18:00'), pg_temp.jam('jumat', '20:00'), 'Rapat evaluasi proyek')$$,
  '22023', 'Akun ini tidak memakai lembur.', 'Direktur Utama tidak mengajukan lembur'
);

select * from finish();
rollback;
