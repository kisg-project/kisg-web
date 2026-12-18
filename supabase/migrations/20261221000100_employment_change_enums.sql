alter type public.approval_doc_type add value if not exists 'mutasi_karyawan';
alter type public.notification_kind add value if not exists 'mutasi_diputuskan';
alter type public.notification_kind add value if not exists 'mutasi_berlaku';

create type public.employment_change_kind as enum ('mutasi', 'promosi', 'demosi', 'penyesuaian_gaji');
create type public.employment_change_status as enum (
  'draf', 'menunggu', 'ditolak', 'terjadwal', 'berlaku', 'dibatalkan'
);
