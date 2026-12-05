create type public.deal_status as enum ('booking', 'spr', 'ppjb', 'akad', 'serah_terima', 'batal');
create type public.payment_method as enum ('cash_keras', 'cash_bertahap', 'kpr', 'inhouse');
create type public.booking_fee_status as enum ('menunggu_bukti', 'menunggu_verifikasi', 'terverifikasi', 'ditolak');
alter type public.notification_kind add value if not exists 'booking_perlu_verifikasi';
alter type public.notification_kind add value if not exists 'booking_diverifikasi';
alter type public.notification_kind add value if not exists 'booking_dibatalkan';
