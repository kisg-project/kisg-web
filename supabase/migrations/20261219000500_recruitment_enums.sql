alter type public.application_status add value if not exists 'penawaran' before 'diterima';
create type public.interview_mode as enum ('langsung', 'online');
create type public.interview_result as enum ('lolos', 'tidak_lolos');
alter type public.notification_kind add value if not exists 'lamaran_baru';
alter type public.notification_kind add value if not exists 'wawancara_dijadwalkan';
