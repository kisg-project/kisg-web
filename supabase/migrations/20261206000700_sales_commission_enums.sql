create type public.sales_commission_role as enum ('marketing', 'manajer');
create type public.sales_commission_stage as enum ('uang_muka', 'akad');
alter type public.notification_kind add value if not exists 'komisi_tim_siap';
alter type public.notification_kind add value if not exists 'komisi_tim_disetujui';
alter type public.notification_kind add value if not exists 'komisi_tim_dibayar';
