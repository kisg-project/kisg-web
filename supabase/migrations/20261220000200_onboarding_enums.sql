create type public.hr_checklist_kind as enum ('onboarding', 'offboarding');
create type public.hr_checklist_party as enum ('hr', 'keuangan', 'it', 'atasan', 'karyawan');
create type public.hr_checklist_status as enum ('berjalan', 'selesai', 'dibatalkan');
create type public.offboarding_reason as enum ('resign', 'kontrak_selesai', 'phk', 'pensiun', 'meninggal', 'lainnya');
create type public.exit_reason as enum (
  'gaji', 'karier', 'atasan', 'beban_kerja', 'lingkungan', 'lokasi', 'keluarga', 'pendidikan', 'kesehatan', 'lainnya'
);
alter type public.notification_kind add value if not exists 'checklist_tugas';
alter type public.notification_kind add value if not exists 'offboarding_tertunda';
