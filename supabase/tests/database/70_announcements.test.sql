begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000007001', 'png-owner@kis.test'),
  ('00000000-0000-4000-8000-000000007002', 'png-hr@kis.test'),
  ('00000000-0000-4000-8000-000000007003', 'png-pengawas@kis.test'),
  ('00000000-0000-4000-8000-000000007004', 'png-marketing@kis.test'),
  ('00000000-0000-4000-8000-000000007005', 'png-cms@kis.test'),
  ('00000000-0000-4000-8000-000000007006', 'png-keuangan@kis.test');
insert into public.user_roles (user_id, role, is_primary) values
  ('00000000-0000-4000-8000-000000007001', 'owner', true),
  ('00000000-0000-4000-8000-000000007002', 'hr_manager', true),
  ('00000000-0000-4000-8000-000000007003', 'site_supervisor', true),
  ('00000000-0000-4000-8000-000000007004', 'marketing', true),
  ('00000000-0000-4000-8000-000000007005', 'cms', true),
  ('00000000-0000-4000-8000-000000007006', 'finance', true);
update public.profiles set activated_at = now()
where id in (
  '00000000-0000-4000-8000-000000007001', '00000000-0000-4000-8000-000000007002',
  '00000000-0000-4000-8000-000000007003', '00000000-0000-4000-8000-000000007004',
  '00000000-0000-4000-8000-000000007005', '00000000-0000-4000-8000-000000007006'
);

create temporary table uji_png (name text primary key, id uuid) on commit drop;
grant all on uji_png to authenticated;
with d as (
  insert into public.departments (code, name) values ('UJIPNG', 'Departemen Uji Pengumuman') returning id
)
insert into uji_png select 'departemen', id from d;
with w as (
  insert into public.work_locations (name, kind, lat, lng, radius_m)
  values ('Kantor Uji Pengumuman', 'kantor', -6.2, 107.0, 100) returning id
)
insert into uji_png select 'lokasi', id from w;
with p as (
  insert into public.positions (code, title, department_id, level, default_role, parent_id)
  values ('UJIPNG-1', 'Pengawas Uji Pengumuman', (select id from uji_png where name = 'departemen'), 5, 'site_supervisor',
    (select id from public.positions where code = 'direktur_utama'))
  returning id
)
insert into uji_png select 'jabatan', id from p;
insert into public.position_holders (position_id, user_id)
values ((select id from uji_png where name = 'jabatan'), '00000000-0000-4000-8000-000000007003');
update public.employee_profiles set work_location_id = (select id from uji_png where name = 'lokasi')
where user_id = '00000000-0000-4000-8000-000000007004';
insert into storage.objects (bucket_id, name) values
  ('announcement-files', '00000000-0000-4000-8000-000000007002/jadwal-libur.pdf');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007006', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007006", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_announcement('Libur akhir tahun', 'Kantor libur tanggal 31 Desember.', 'semua', '{}', '{}', '{}', false)$$,
  '42501', null, 'karyawan biasa tidak bisa membuat pengumuman'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007002', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007002", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_announcement('Libur akhir tahun', 'Kantor libur tanggal 31 Desember.', 'role', '{}', '{}', '{}', false)$$,
  '22023', 'Pilih role penerima.', 'penerima per role wajib memilih role'
);
select throws_ok(
  $$select public.save_announcement('Libur akhir tahun', 'Kantor libur tanggal 31 Desember.', 'role', '{}', array['cms']::public.app_role[], '{}', false)$$,
  '22023', 'Pilih role penerima.', 'role CMS tidak bisa menjadi penerima'
);
select throws_ok(
  $$select public.save_announcement('Libur akhir tahun', 'Kantor libur tanggal 31 Desember.', 'semua', '{}', '{}', '{}', false, now() + interval '120 days')$$,
  '22023', 'Jadwal tayang paling lama 90 hari ke depan.', 'jadwal lebih dari 90 hari ditolak'
);
select throws_ok(
  $$select public.save_announcement('Libur akhir tahun', 'Kantor libur tanggal 31 Desember.', 'semua', '{}', '{}', '{}', false, null, '[{"path": "00000000-0000-4000-8000-000000007002/tidak-ada.pdf", "name": "a.pdf", "mime": "application/pdf", "size": 1000}]'::jsonb)$$,
  '22023', 'Unggah lampiran lagi, lalu simpan.', 'lampiran yang belum terunggah ditolak'
);
insert into uji_png values ('semua', public.save_announcement(
  'Libur akhir tahun', 'Kantor libur tanggal 31 Desember. Masuk lagi 2 Januari.', 'semua', '{}', '{}', '{}', true,
  null, '[{"path": "00000000-0000-4000-8000-000000007002/jadwal-libur.pdf", "name": "Jadwal libur.pdf", "mime": "application/pdf", "size": 2000}]'::jsonb
));
select results_eq(
  $$select a.must_read, a.notified_at is null, (select count(*)::int from public.announcement_files f where f.announcement_id = a.id)
    from public.announcements a where a.id = (select id from uji_png where name = 'semua')$$,
  $$values (true, true, 1)$$,
  'HR membuat pengumuman wajib dibaca dengan satu lampiran'
);
insert into uji_png values ('departemen_png', public.save_announcement(
  'Rapat departemen', 'Rapat evaluasi departemen hari Senin pukul 09.00.', 'departemen',
  array[(select id from uji_png where name = 'departemen')], '{}', '{}', false
));
insert into uji_png values ('role_png', public.save_announcement(
  'Tutup buku bulanan', 'Laporan kas diserahkan paling lambat tanggal 28.', 'role',
  '{}', array['finance']::public.app_role[], '{}', false
));
insert into uji_png values ('lokasi_png', public.save_announcement(
  'Perbaikan listrik kantor', 'Listrik kantor padam Sabtu pukul 08.00 sampai 12.00.', 'lokasi',
  '{}', '{}', array[(select id from uji_png where name = 'lokasi')], false
));
insert into uji_png values ('jadwal', public.save_announcement(
  'Inspeksi K3', 'Inspeksi K3 proyek minggu depan, siapkan APD lengkap.', 'role',
  '{}', array['site_supervisor']::public.app_role[], '{}', false, now() + interval '1 day'
));
select lives_ok(
  $$select public.save_announcement('Inspeksi K3 proyek', 'Inspeksi K3 proyek minggu depan, siapkan APD lengkap.', 'role', '{}', array['site_supervisor']::public.app_role[], '{}', true, now() + interval '2 days', '[]'::jsonb, (select id from uji_png where name = 'jadwal'))$$,
  'pengumuman terjadwal masih bisa diubah'
);

reset role;
select is(
  (select array_agg(t order by t)::text from public.claim_announcement_notice((select id from uji_png where name = 'semua')) t
   where t in ('00000000-0000-4000-8000-000000007002', '00000000-0000-4000-8000-000000007003', '00000000-0000-4000-8000-000000007005')),
  '{00000000-0000-4000-8000-000000007003}',
  'penerima semua karyawan tanpa pembuat dan tanpa akun CMS'
);
select is(
  (select count(*)::int from public.claim_announcement_notice((select id from uji_png where name = 'semua'))),
  0, 'notifikasi satu pengumuman hanya dikirim sekali'
);
select is(
  (select count(*)::int from public.claim_announcement_notice((select id from uji_png where name = 'jadwal'))),
  0, 'pengumuman terjadwal belum dikirim'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007002', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007002", "role": "authenticated"}', true);
select throws_ok(
  $$select public.save_announcement('Libur akhir tahun', 'Kantor libur tanggal 31 Desember.', 'semua', '{}', '{}', '{}', false, null, '[]'::jsonb, (select id from uji_png where name = 'semua'))$$,
  '22023', 'Pengumuman yang sudah tayang tidak bisa diubah. Tarik lalu buat yang baru.', 'pengumuman yang sudah tayang tidak bisa diubah'
);
select is(
  (select count(*)::int from public.announcements where id in (select id from uji_png where name in ('semua', 'departemen_png', 'role_png', 'lokasi_png', 'jadwal'))),
  5, 'HR melihat semua pengumuman termasuk yang terjadwal'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007003', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007003", "role": "authenticated"}', true);
select is(
  (select array_agg(n.name order by n.name)::text from public.announcements a join uji_png n on n.id = a.id),
  '{departemen_png,semua}', 'pengawas melihat pengumuman umum dan departemennya, bukan yang terjadwal'
);
select is(
  (select count(*)::int from public.announcement_files f where f.announcement_id = (select id from uji_png where name = 'semua')),
  1, 'penerima melihat lampiran'
);
select lives_ok(
  $$select public.mark_announcement_read((select id from uji_png where name = 'semua'))$$,
  'penerima menandai sudah dibaca'
);
select lives_ok(
  $$select public.mark_announcement_read((select id from uji_png where name = 'semua'))$$,
  'menandai ulang tidak gagal'
);
select is(
  (select read_at is not null from public.my_announcements() where id = (select id from uji_png where name = 'semua')),
  true, 'tanda baca tercatat di daftar pengumuman saya'
);
select throws_ok(
  $$select public.mark_announcement_read((select id from uji_png where name = 'role_png'))$$,
  '22023', 'Pengumuman tidak ditemukan.', 'bukan penerima tidak bisa menandai dibaca'
);
select is(
  (select count(*)::int from public.announcement_readers((select id from uji_png where name = 'semua'))),
  0, 'karyawan biasa tidak melihat daftar pembaca'
);
select throws_ok(
  $$select public.withdraw_announcement((select id from uji_png where name = 'semua'))$$,
  '42501', null, 'karyawan biasa tidak bisa menarik pengumuman'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007004', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007004", "role": "authenticated"}', true);
select is(
  (select array_agg(n.name order by n.name)::text from public.my_announcements() m join uji_png n on n.id = m.id),
  '{lokasi_png,semua}', 'marketing di lokasi itu melihat pengumuman lokasinya'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007006', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007006", "role": "authenticated"}', true);
select is(
  (select array_agg(n.name order by n.name)::text from public.my_announcements() m join uji_png n on n.id = m.id),
  '{role_png,semua}', 'keuangan melihat pengumuman untuk role-nya'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007005', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007005", "role": "authenticated"}', true);
select is(
  (select count(*)::int from public.my_announcements() m join uji_png n on n.id = m.id),
  0, 'akun CMS tidak menerima pengumuman'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007002', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007002", "role": "authenticated"}', true);
select results_eq(
  $$select recipients >= 4, reads from public.announcement_stats(array[(select id from uji_png where name = 'semua')])$$,
  $$values (true, 1)$$,
  'HR melihat jumlah penerima dan pembaca'
);
select is(
  (select read_at is not null from public.announcement_readers((select id from uji_png where name = 'semua'))
   where user_id = '00000000-0000-4000-8000-000000007003'),
  true, 'HR melihat siapa yang sudah membaca'
);
select is(
  (select count(*)::int from public.announcement_readers((select id from uji_png where name = 'semua'))
   where user_id in ('00000000-0000-4000-8000-000000007002', '00000000-0000-4000-8000-000000007005')),
  0, 'daftar pembaca tanpa pembuat dan akun CMS'
);
select lives_ok(
  $$select public.withdraw_announcement((select id from uji_png where name = 'lokasi_png'))$$,
  'HR menarik pengumuman'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000007004', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000007004", "role": "authenticated"}', true);
select is(
  (select count(*)::int from public.announcements where id = (select id from uji_png where name = 'lokasi_png')),
  0, 'pengumuman yang ditarik hilang dari penerima'
);

reset role;
update public.announcements set publish_at = now() - interval '1 minute'
where id = (select id from uji_png where name = 'jadwal');
select ok(public.publish_due_announcements() >= 3, 'pengumuman yang jatuh tempo diterbitkan');
select is(
  (select count(*)::int from public.notifications
   where user_id = '00000000-0000-4000-8000-000000007003' and kind = 'pengumuman'),
  2, 'pengawas menerima notifikasi pengumuman departemen dan pengumuman terjadwal'
);
select is(
  (select notified_at is not null from public.announcements where id = (select id from uji_png where name = 'jadwal')),
  true, 'pengumuman terjadwal tercatat sudah dikirim'
);

select * from finish();
rollback;
