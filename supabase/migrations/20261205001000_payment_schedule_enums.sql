create type public.schedule_kind as enum ('booking_fee', 'uang_muka', 'angsuran', 'pelunasan', 'pencairan_kpr');
create type public.installment_status as enum ('belum_bayar', 'sebagian', 'lunas');
create type public.customer_payment_status as enum ('menunggu_verifikasi', 'diterima', 'ditolak');
alter type public.notification_kind add value if not exists 'tagihan_jatuh_tempo';
alter type public.notification_kind add value if not exists 'pembayaran_perlu_verifikasi';
alter type public.notification_kind add value if not exists 'pembayaran_diverifikasi';
