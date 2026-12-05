alter type public.approval_doc_type add value if not exists 'spr';
alter type public.notification_kind add value if not exists 'spr_diputuskan';
create type public.spr_status as enum ('draf', 'menunggu_persetujuan', 'ditolak', 'disetujui', 'ditandatangani');
