create type public.employee_loan_status as enum ('menunggu', 'disetujui', 'ditolak', 'dibatalkan', 'lunas');
alter type public.approval_doc_type add value if not exists 'kasbon';
alter type public.notification_kind add value if not exists 'kasbon_diputuskan';
alter type public.notification_kind add value if not exists 'terlambat_berulang';
