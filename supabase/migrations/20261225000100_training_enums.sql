create type public.training_kind as enum ('internal', 'eksternal');
create type public.training_status as enum ('terjadwal', 'selesai', 'dibatalkan');
create type public.training_attendance as enum ('terdaftar', 'hadir', 'tidak_hadir');
create type public.training_result as enum ('lulus', 'tidak_lulus');
create type public.training_request_status as enum ('menunggu', 'disetujui', 'ditolak', 'dibatalkan');

alter type public.approval_doc_type add value if not exists 'pelatihan';
alter type public.notification_kind add value if not exists 'pelatihan_peserta';
alter type public.notification_kind add value if not exists 'pelatihan_diputuskan';
