begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

select ok(has_table_privilege('authenticated', 'public.face_settings', 'select'), 'akun portal membaca pengaturan wajah');
select ok(has_table_privilege('authenticated', 'public.face_checks', 'select'), 'akun portal membaca riwayat cek wajah');
select ok(has_table_privilege('authenticated', 'public.lead_appointments', 'select'), 'akun portal membaca janji temu lead');
select ok(has_table_privilege('authenticated', 'public.lead_tasks', 'select'), 'akun portal membaca tugas lead');

create table public.uji_tanpa_grant (id int primary key);
select ok(
  not has_table_privilege('authenticated', 'public.uji_tanpa_grant', 'select'),
  'tabel baru tidak otomatis terbuka, sama seperti production'
);

select * from finish();
rollback;