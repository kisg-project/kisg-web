create type public.lead_appointment_kind as enum ('survei', 'pertemuan');
create type public.lead_appointment_status as enum ('terjadwal', 'selesai', 'tidak_datang', 'batal');
alter type public.notification_kind add value if not exists 'janji_temu_pengingat';
alter type public.notification_kind add value if not exists 'tugas_jatuh_tempo';
