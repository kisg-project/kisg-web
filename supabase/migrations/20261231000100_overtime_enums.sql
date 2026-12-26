create type public.overtime_status as enum ('menunggu', 'disetujui', 'ditolak', 'dibatalkan');
create type public.overtime_day_kind as enum ('hari_kerja', 'hari_libur');

alter type public.approval_doc_type add value if not exists 'lembur';
alter type public.notification_kind add value if not exists 'lembur_diajukan';
alter type public.notification_kind add value if not exists 'lembur_diputuskan';
