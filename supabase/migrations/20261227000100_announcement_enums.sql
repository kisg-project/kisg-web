create type public.announcement_audience as enum ('semua', 'departemen', 'role', 'lokasi');

alter type public.notification_kind add value if not exists 'pengumuman';
