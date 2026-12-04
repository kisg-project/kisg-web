alter type public.approval_doc_type add value if not exists 'koreksi_absen';
alter type public.notification_kind add value if not exists 'absen_belum_pulang';
alter type public.notification_kind add value if not exists 'koreksi_absen_diajukan';
alter type public.notification_kind add value if not exists 'koreksi_absen_diputuskan';
