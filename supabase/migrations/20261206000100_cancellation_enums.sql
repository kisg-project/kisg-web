alter type public.approval_doc_type add value if not exists 'pembatalan';
alter type public.notification_kind add value if not exists 'pembatalan_diputuskan';
alter type public.notification_kind add value if not exists 'refund_dibayar';