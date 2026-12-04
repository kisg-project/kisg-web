alter type public.app_role add value if not exists 'agen';
alter type public.lead_source_kind add value if not exists 'agen';
create type public.agent_kind as enum ('perorangan', 'kantor');
