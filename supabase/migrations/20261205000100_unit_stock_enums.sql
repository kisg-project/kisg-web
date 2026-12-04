create type public.unit_position as enum ('standar', 'hook', 'depan_taman');
alter type public.notification_kind add value if not exists 'hold_unit_berakhir';
