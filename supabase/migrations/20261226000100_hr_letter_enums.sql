create type public.hr_letter_status as enum (
  'diajukan', 'menunggu', 'dikembalikan', 'terbit', 'ditolak', 'dibatalkan'
);
create type public.hr_letter_subject as enum ('aktif', 'keluar', 'semua');

alter type public.approval_doc_type add value if not exists 'surat_hr';
alter type public.notification_kind add value if not exists 'surat_hr_diajukan';
alter type public.notification_kind add value if not exists 'surat_hr_diputuskan';
