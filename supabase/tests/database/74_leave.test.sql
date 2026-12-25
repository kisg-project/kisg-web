begin;
create extension if not exists pgtap with schema extensions;
select plan(44);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000007401', 'cuti-owner@kis.test'),
  ('00000000-0000-4000-8000-000000007402', 'cuti-hr@kis.test'),
  ('00000000-0000-4000-8000-000000007403', 'cuti-karyawan@kis.test'),
  ('00000000-0000-4000-8000-000000007404', 'cuti-atasan@kis.test'),
  ('00000000-0000-4000-8000-000000007405', 'cuti-lain@kis.test');
insert into public.user_roles (user_id, role, is_primary) values
  ('00000000-0000-4000-8000-000000007401', 'owner', true),
  ('00000000-0000-4000-8000-000000007402', 'hr_manager', true),
  ('00000000-0000-4000-8000-000000007403', 'site_supervisor', true),
  ('00000000-0000-4000-8000-000000007404', 'site_manager', true),
  ('00000000-0000-4000-8000-000000007405', 'marketing', true);
update public.profiles set activated_at = now()
where id in (
  '00000000-0000-4000-8000-000000007401', '00000000-0000-4000-8000-000000007402',
  '00000000-0000-4000-8000-000000007403', '00000000-0000-4000-8000-000000007404',
  '00000000-0000-4000-8000-000000007405'
);
update public.profiles set full_name = 'Karyawan Cuti' where id = '00000000-0000-4000-8000-000000007403';
update public.profiles set full_name = 'Atasan Cuti' where id = '00000000-0000-4000-8000-000000007404';
update public.profiles set full_name = 'Manajer HR Cuti' where id = '00000000-0000-4000-8000-000000007402';
insert into public.position_holders (position_id, user_id)
select p.id, v.user_id
from (values
  ('pengawas_lapangan', '00000000-0000-4000-8000-000000007403'::uuid),
  ('site_manager', '00000000-0000-4000-8000-000000007404'::uuid),
  ('manajer_hr', '00000000-0000-4000-8000-000000007402'::uuid)
) as v (code, user_id)
join public.positions p on p.code = v.code
where not exists (
  select 1 from public.position_holders h
  where h.position_id = p.id and h.user_id = v.user_id and h.ended_at is null
);
update public.employee_profiles
set joined_on = private.today_wib() - 800, manager_id = '00000000-0000-4000-8000-000000007404'
where user_id = '00000000-0000-4000-8000-000000007403';
update public.employee_profiles
set joined_on = make_date(extract(year from private.today_wib())::integer - 1, 7, 15)
where user_id = '00000000-0000-4000-8000-000000007405';
insert into public.employee_personal (user_id, gender)
values ('00000000-0000-4000-8000-000000007403', 'laki_laki');
insert into public.work_schedules (scope, user_id, start_time, end_time, workdays, late_tolerance_min)
values ('karyawan', '00000000-0000-4000-8000-000000007403', '08:00', '17:00', '{1,2,3,4,5}', 0);

create temporary table uji_cuti (name text primary key, id uuid) on commit drop;
grant all on uji_cuti to authenticated;
insert into uji_cuti
select case name
    when 'Cuti tahunan' then 'tahunan' when 'Sakit' then 'sakit' when 'Izin' then 'izin'
    when 'Cuti melahirkan' then 'melahirkan' end, id
from public.leave_types
where name in ('Cuti tahunan', 'Sakit', 'Izin', 'Cuti melahirkan') and is_active;

create temporary table uji_tgl (name text primary key, d date) on commit drop;
grant all on uji_tgl to authenticated;
insert into uji_tgl values
  ('senin', date_trunc('week', private.today_wib() + 14)::date),
  ('lalu', private.today_wib() - 1 - case extract(isodow from private.today_wib() - 1)::integer
    when 6 then 1 when 7 then 2 else 0 end);
insert into public.attendance_records (user_id, work_date, clock_in_at, clock_in_lat, clock_in_lng, clock_in_photo_path)
select '00000000-0000-4000-8000-000000007403', d, (d + time '08:00') at time zone 'Asia/Jakarta', -6.2, 107.0, 'uji.webp'
from uji_tgl where name = 'lalu';

select is(
  (select count(*)::int from public.leave_types where is_active), 13,
  'tiga belas jenis cuti dan izin bawaan tersedia'
);
select is(public.leave_daily() >= 2, true, 'tugas harian membagikan hak cuti tahunan');
select is(
  (select days from public.leave_grants
   where user_id = '00000000-0000-4000-8000-000000007403' and kind = 'tahunan'
     and year = extract(year from private.today_wib())),
  12.0, 'karyawan lebih dari setahun mendapat 12 hari'
);
select results_eq(
  $$select days, starts_on = make_date(extract(year from private.today_wib())::integer, 7, 15)
    from public.leave_grants
    where user_id = '00000000-0000-4000-8000-000000007405' and kind = 'tahunan'
      and year = extract(year from private.today_wib())$$,
  $$values (6.0, true)$$,
  'tahun pertama dihitung proporsional sejak genap setahun bekerja'
);
select is(
  (select count(*)::int from public.leave_grants where user_id = '00000000-0000-4000-8000-000000007401'),
  0, 'Direktur Utama tidak mendapat saldo cuti'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007403', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007403", "role": "authenticated"}', true);
select is(
  public.leave_day_preview((select id from uji_cuti where name = 'tahunan'), (select d from uji_tgl where name = 'senin'), (select d from uji_tgl where name = 'senin') + 6),
  5.0, 'Senin sampai Minggu dihitung lima hari kerja'
);
select is(
  public.leave_day_preview((select id from uji_cuti where name = 'tahunan'), (select d from uji_tgl where name = 'senin'), (select d from uji_tgl where name = 'senin'), 'pagi'),
  0.5, 'setengah hari dihitung 0,5'
);
select throws_ok(
  $$select public.request_leave((select id from uji_cuti where name = 'melahirkan'), (select d from uji_tgl where name = 'senin'), (select d from uji_tgl where name = 'senin') + 30, 'Persiapan melahirkan anak pertama')$$,
  '22023', 'Cuti melahirkan tidak berlaku untuk karyawan ini.', 'jenis khusus perempuan ditolak untuk karyawan laki-laki'
);
select throws_ok(
  $$select public.request_leave((select id from uji_cuti where name = 'sakit'), (select d from uji_tgl where name = 'senin'), (select d from uji_tgl where name = 'senin') + 1, 'Demam tinggi dan flu')$$,
  '22023', 'Lampirkan surat pendukung untuk sakit.', 'sakit lebih dari sehari wajib surat dokter'
);
select throws_ok(
  $$select public.request_leave((select id from uji_cuti where name = 'izin'), (select d from uji_tgl where name = 'lalu'), (select d from uji_tgl where name = 'lalu'), 'Mengurus dokumen keluarga')$$,
  '22023', 'Ada absen masuk di tanggal yang dipilih. Pilih tanggal lain atau ajukan setengah hari.',
  'izin sehari penuh ditolak di tanggal yang sudah absen masuk'
);
insert into uji_cuti values ('izin_setengah', public.request_leave(
  (select id from uji_cuti where name = 'izin'), (select d from uji_tgl where name = 'lalu'),
  (select d from uji_tgl where name = 'lalu'), 'Mengurus dokumen keluarga', 'siang'
));
select is(
  (select days from public.leave_requests where id = (select id from uji_cuti where name = 'izin_setengah')),
  0.5, 'izin setengah hari tetap bisa di tanggal yang sudah absen masuk'
);
select throws_ok(
  $$select public.request_leave((select id from uji_cuti where name = 'izin'), (select d from uji_tgl where name = 'senin'), (select d from uji_tgl where name = 'senin'), 'Mengurus dokumen keluarga', null, null, null, null, '00000000-0000-4000-8000-000000007405')$$,
  '42501', 'Pengajuan untuk karyawan lain dibuat oleh HR.', 'karyawan tidak bisa mengajukan untuk orang lain'
);
insert into uji_cuti values ('cuti', public.request_leave(
  (select id from uji_cuti where name = 'tahunan'), (select d from uji_tgl where name = 'senin'),
  (select d from uji_tgl where name = 'senin') + 4, 'Pulang kampung ke Yogyakarta', null, 'Laporan harian dipegang rekan'
));
select results_eq(
  $$select number like 'CUTI-____-0%', days, status::text, uses_balance
    from public.leave_requests where id = (select id from uji_cuti where name = 'cuti')$$,
  $$values (true, 5.0, 'menunggu'::text, true)$$,
  'cuti tahunan bernomor menunggu persetujuan'
);
select throws_like(
  $$select public.request_leave((select id from uji_cuti where name = 'tahunan'), (select d from uji_tgl where name = 'senin') + 4, (select d from uji_tgl where name = 'senin') + 7, 'Tambahan libur keluarga')$$,
  'Tanggal itu sudah ada di pengajuan CUTI-%', 'tanggal yang bertumpuk ditolak'
);
select is(
  (select pending from public.leave_balance()), 5.0, 'cuti yang diajukan menahan saldo'
);
select throws_like(
  $$select public.request_leave((select id from uji_cuti where name = 'tahunan'), (select d from uji_tgl where name = 'senin') + 7, (select d from uji_tgl where name = 'senin') + 18, 'Liburan panjang bersama keluarga')$$,
  'Saldo cuti tidak cukup.%', 'saldo yang sudah ditahan pengajuan lain tidak bisa dipakai lagi'
);
select lives_ok(
  $$select public.update_leave_request((select id from uji_cuti where name = 'cuti'), (select id from uji_cuti where name = 'tahunan'), (select d from uji_tgl where name = 'senin'), (select d from uji_tgl where name = 'senin') + 4, 'Pulang kampung ke Yogyakarta bersama keluarga', null, 'Laporan harian dipegang rekan')$$,
  'pengajuan yang belum ditandatangani bisa diubah'
);
select throws_ok(
  $$select public.adjust_leave_balance('00000000-0000-4000-8000-000000007403', 2, 'Tambah saldo sendiri')$$,
  '42501', 'Hanya HR yang bisa mengubah saldo cuti.', 'karyawan tidak bisa mengubah saldo'
);
select throws_ok(
  $$select public.save_public_holiday((select d from uji_tgl where name = 'senin'), 'Libur uji', 'libur_perusahaan')$$,
  '42501', 'Hanya HR yang bisa mengubah hari libur.', 'karyawan tidak bisa mengatur hari libur'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007405', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007405", "role": "authenticated"}', true);
select results_eq(
  $$select (select count(*)::int from public.leave_requests where user_id = '00000000-0000-4000-8000-000000007403'),
      (select count(*)::int from public.leave_grants where user_id = '00000000-0000-4000-8000-000000007403')$$,
  $$values (0, 0)$$,
  'karyawan lain tidak melihat cuti dan saldo orang lain'
);
select throws_ok(
  $$select * from public.leave_balance('00000000-0000-4000-8000-000000007403')$$,
  '42501', 'Tidak berhak melihat saldo cuti ini.', 'karyawan lain tidak bisa membuka saldo orang lain'
);
select throws_ok(
  $$select public.save_leave_settings(14, 12, true, 0, 3)$$,
  '42501', null, 'karyawan biasa tidak bisa mengubah aturan cuti'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007404', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007404", "role": "authenticated"}', true);
select results_eq(
  $$select (select count(*)::int from public.leave_requests where id = (select id from uji_cuti where name = 'cuti')),
      (select pending from public.leave_balance('00000000-0000-4000-8000-000000007403'))$$,
  $$values (1, 5.0)$$,
  'atasan melihat pengajuan dan saldo anak buahnya'
);
select is(
  (select assignee_ids from public.approval_tasks
   where doc_type = 'cuti' and doc_id = (select id from uji_cuti where name = 'cuti') and status = 'menunggu'),
  array['00000000-0000-4000-8000-000000007404']::uuid[], 'langkah pertama menunggu atasan langsung'
);

reset role;
select throws_ok(
  $$select public.decide_leave_request('00000000-0000-4000-8000-000000007403', (select id from uji_cuti where name = 'cuti'), 'disetujui')$$,
  '42501', 'Pengajuan sendiri tidak bisa diputuskan sendiri.', 'karyawan tidak bisa menyetujui cutinya sendiri'
);
select throws_ok(
  $$select public.decide_leave_request('00000000-0000-4000-8000-000000007402', (select id from uji_cuti where name = 'cuti'), 'disetujui')$$,
  '42501', 'Pengajuan ini sedang menunggu penyetuju lain.', 'manajer HR menunggu giliran setelah atasan'
);
select is(
  public.decide_leave_request('00000000-0000-4000-8000-000000007404', (select id from uji_cuti where name = 'cuti'), 'disetujui') ->> 'final',
  'false', 'atasan menyetujui lalu pengajuan lanjut ke manajer HR'
);
select is(
  (select assignee_ids from public.approval_tasks
   where doc_type = 'cuti' and doc_id = (select id from uji_cuti where name = 'cuti') and status = 'menunggu'),
  array['00000000-0000-4000-8000-000000007402']::uuid[], 'langkah kedua menunggu manajer HR'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007403', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007403", "role": "authenticated"}', true);
select throws_ok(
  $$select public.update_leave_request((select id from uji_cuti where name = 'cuti'), (select id from uji_cuti where name = 'tahunan'), (select d from uji_tgl where name = 'senin'), (select d from uji_tgl where name = 'senin') + 3, 'Pulang kampung ke Yogyakarta')$$,
  '22023', 'Pengajuan sudah ditandatangani penyetuju. Batalkan lalu ajukan ulang.', 'pengajuan yang sudah ditandatangani tidak bisa diubah'
);
select is(
  public.cancel_leave_request((select id from uji_cuti where name = 'izin_setengah'))::text,
  'menunggu', 'karyawan membatalkan izin yang masih menunggu'
);
select throws_ok(
  $$select public.cancel_leave_request((select id from uji_cuti where name = 'izin_setengah'))$$,
  '22023', 'Pengajuan ini sudah selesai.', 'pengajuan yang sudah dibatalkan tidak bisa dibatalkan lagi'
);

reset role;
select is(
  (select count(*)::int from public.approval_tasks
   where doc_type = 'cuti' and doc_id = (select id from uji_cuti where name = 'izin_setengah') and status = 'menunggu'),
  0, 'tugas persetujuan izin yang dibatalkan ikut ditutup'
);
select is(
  public.decide_leave_request('00000000-0000-4000-8000-000000007402', (select id from uji_cuti where name = 'cuti'), 'disetujui') ->> 'final',
  'true', 'manajer HR menyetujui sebagai langkah terakhir'
);
select results_eq(
  $$select r.status::text, (select sum(u.days) from public.leave_usages u where u.request_id = r.id),
      public.verify_approval((select s.verify_code from public.approval_stamps s
        where s.doc_type = 'cuti' and s.doc_id = r.id order by s.signed_at desc limit 1)) ->> 'document' like 'Cuti tahunan CUTI-%'
    from public.leave_requests r where r.id = (select id from uji_cuti where name = 'cuti')$$,
  $$values ('disetujui'::text, 5.0, true)$$,
  'cuti disetujui memotong saldo dan capnya bisa diverifikasi'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007402', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007402", "role": "authenticated"}', true);
select lives_ok(
  $$select public.adjust_leave_balance('00000000-0000-4000-8000-000000007403', 2, 'Tambahan cuti proyek selesai')$$,
  'HR menambah saldo dengan alasan'
);
select throws_like(
  $$select public.adjust_leave_balance('00000000-0000-4000-8000-000000007403', -50, 'Koreksi saldo cuti')$$,
  'Saldo cuti tidak cukup.%', 'pengurangan melebihi saldo ditolak'
);
select throws_ok(
  $$select public.adjust_leave_balance('00000000-0000-4000-8000-000000007402', 2, 'Tambah saldo sendiri')$$,
  '42501', 'Saldo cuti sendiri diubah oleh HR lain.', 'HR tidak mengubah saldonya sendiri'
);
select throws_ok(
  $$select public.cancel_leave_request((select id from uji_cuti where name = 'cuti'))$$,
  '22023', 'Tulis alasan pembatalan minimal 5 karakter.', 'HR membatalkan cuti yang disetujui wajib beralasan'
);
select is(
  public.cancel_leave_request((select id from uji_cuti where name = 'cuti'), 'Proyek mendesak, cuti dijadwalkan ulang')::text,
  'disetujui', 'HR membatalkan cuti yang sudah disetujui dengan alasan'
);
select is(
  (select count(*)::int from public.leave_usages where request_id = (select id from uji_cuti where name = 'cuti')),
  0, 'cuti yang dibatalkan HR mengembalikan saldo'
);
select lives_ok(
  $$select public.save_public_holiday((select d from uji_tgl where name = 'senin') + 1, 'Libur uji perusahaan', 'libur_perusahaan')$$,
  'HR menambah hari libur'
);
select is(
  public.leave_day_preview((select id from uji_cuti where name = 'tahunan'), (select d from uji_tgl where name = 'senin'), (select d from uji_tgl where name = 'senin') + 4, null, '00000000-0000-4000-8000-000000007403'),
  4.0, 'hari libur tidak dihitung sebagai hari cuti'
);
select throws_ok(
  $$select public.save_leave_type('Cuti uji kalender', false, true, 'tidak', 'kalender', true, 0)$$,
  '22023', 'Setengah hari hanya untuk jenis yang dihitung hari kerja.', 'jenis kalender tidak bisa setengah hari'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007401', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007401", "role": "authenticated"}', true);
select throws_ok(
  $$select public.request_leave((select id from uji_cuti where name = 'izin'), (select d from uji_tgl where name = 'senin'), (select d from uji_tgl where name = 'senin'), 'Keperluan keluarga')$$,
  '22023', 'Akun ini tidak memakai cuti dan izin.', 'Direktur Utama tidak mengajukan cuti'
);

select * from finish();
rollback;
