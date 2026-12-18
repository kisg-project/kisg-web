alter type public.approval_doc_type add value if not exists 'surat_peringatan';
alter type public.notification_kind add value if not exists 'sp_diputuskan';
alter type public.notification_kind add value if not exists 'sp_terbit';
alter type public.notification_kind add value if not exists 'sp_diterima';
alter type public.notification_kind add value if not exists 'sp_berakhir';

create type public.warning_level as enum ('sp1', 'sp2', 'sp3');
create type public.warning_letter_status as enum (
  'draf', 'menunggu', 'ditolak', 'terbit', 'dicabut', 'dibatalkan'
);
