create type public.agent_claim_status as enum ('aktif', 'closing', 'kedaluwarsa', 'dibatalkan');
alter type public.notification_kind add value if not exists 'klaim_agen_berakhir';
alter type public.notification_kind add value if not exists 'konsumen_agen_closing';
