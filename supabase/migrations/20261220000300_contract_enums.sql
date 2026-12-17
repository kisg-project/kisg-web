alter type public.approval_doc_type add value if not exists 'kontrak_kerja';
alter type public.notification_kind add value if not exists 'kontrak_kerja_tanda_tangan';
alter type public.notification_kind add value if not exists 'kontrak_kerja_diputuskan';
alter type public.notification_kind add value if not exists 'kontrak_kerja_ditandatangani';

create type public.employment_contract_status as enum (
  'draf', 'menunggu', 'ditolak', 'disetujui', 'ditandatangani', 'terjadwal', 'berlaku', 'diganti', 'dibatalkan'
);
