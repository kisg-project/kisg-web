create type public.commission_basis as enum ('persen', 'nominal');
create type public.commission_stage as enum ('booking', 'akad');
create type public.commission_status as enum ('perlu_harga', 'berjalan', 'selesai', 'batal');
create type public.payout_status as enum ('menunggu', 'siap', 'disetujui', 'dibayar', 'batal');
alter type public.notification_kind add value if not exists 'komisi_agen_siap';
alter type public.notification_kind add value if not exists 'komisi_agen_dibayar';
