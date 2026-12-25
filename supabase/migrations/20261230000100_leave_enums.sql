create type public.leave_status as enum ('menunggu', 'disetujui', 'ditolak', 'dibatalkan');
create type public.leave_half as enum ('pagi', 'siang');
create type public.leave_attachment_rule as enum ('tidak', 'lebih_dari_sehari', 'wajib');
create type public.leave_day_basis as enum ('hari_kerja', 'kalender');
create type public.leave_grant_kind as enum ('tahunan', 'sisa_tahun_lalu', 'penyesuaian');
create type public.holiday_kind as enum ('libur_nasional', 'cuti_bersama', 'libur_perusahaan');

alter type public.approval_doc_type add value if not exists 'cuti';
alter type public.notification_kind add value if not exists 'cuti_diajukan';
alter type public.notification_kind add value if not exists 'cuti_diputuskan';
