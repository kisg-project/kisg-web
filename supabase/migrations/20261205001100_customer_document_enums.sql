create type public.customer_document_kind as enum (
  'ktp', 'ktp_pasangan', 'kk', 'surat_nikah', 'npwp', 'slip_gaji', 'sk_kerja', 'rekening_koran', 'izin_usaha', 'lainnya'
);
create type public.customer_document_status as enum ('menunggu_cek', 'valid', 'ditolak');
alter type public.notification_kind add value if not exists 'berkas_konsumen_ditolak';