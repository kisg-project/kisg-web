alter type public.notification_kind add value if not exists 'penilaian_sasaran';
alter type public.notification_kind add value if not exists 'penilaian_diri';
alter type public.notification_kind add value if not exists 'penilaian_atasan';
alter type public.notification_kind add value if not exists 'penilaian_hr';
alter type public.notification_kind add value if not exists 'penilaian_selesai';

create type public.performance_cycle_status as enum ('berjalan', 'ditutup');
create type public.performance_review_status as enum (
  'sasaran', 'penilaian_diri', 'penilaian_atasan', 'peninjauan_hr', 'selesai'
);
create type public.performance_item_kind as enum ('sasaran', 'kompetensi');
