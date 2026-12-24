create type public.lp_block_type as enum (
  'hero', 'keunggulan', 'tipe_unit', 'galeri', 'lokasi', 'simulasi_kpr', 'promo', 'testimoni',
  'faq', 'form_lead', 'cta_wa'
);

create table public.landing_pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  project_id uuid not null references public.projects (id),
  meta_campaign_id text references public.meta_campaigns (campaign_id) on delete set null,
  content_status public.content_status not null default 'draft',
  publish_at timestamptz,
  variant_of uuid references public.landing_pages (id) on delete cascade,
  variant_key text check (variant_key is null or variant_key ~ '^[a-z0-9]{1,12}$'),
  traffic_weight integer not null default 100 check (traffic_weight between 0 and 100),
  chat_enabled boolean not null default true,
  seo_title text check (seo_title is null or char_length(seo_title) between 10 and 70),
  seo_description text check (seo_description is null or char_length(seo_description) between 50 and 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  deleted_at timestamptz,
  constraint landing_pages_variant check ((variant_of is null) = (variant_key is null)),
  constraint landing_pages_schedule check (content_status <> 'terjadwal' or publish_at is not null)
);
create unique index landing_pages_slug_unique on public.landing_pages (slug)
  where variant_of is null and deleted_at is null;
create unique index landing_pages_variant_unique on public.landing_pages (variant_of, variant_key)
  where deleted_at is null;
create index landing_pages_project_idx on public.landing_pages (project_id) where deleted_at is null;

create table public.landing_page_blocks (
  id uuid primary key default gen_random_uuid(),
  landing_page_id uuid not null references public.landing_pages (id) on delete cascade,
  type public.lp_block_type not null,
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  content jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index landing_page_blocks_page_idx on public.landing_page_blocks (landing_page_id, sort_order);

alter table public.form_submissions
  add column landing_page_id uuid references public.landing_pages (id) on delete set null;
alter table public.utm_touchpoints
  add column landing_page_id uuid references public.landing_pages (id) on delete set null;
create index form_submissions_landing_idx on public.form_submissions (landing_page_id, created_at)
  where landing_page_id is not null;

create trigger set_updated_at before update on public.landing_pages
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.landing_page_blocks
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.landing_pages
  for each row execute function private.audit_row();
create trigger audit after insert or update or delete on public.landing_page_blocks
  for each row execute function private.audit_row();

create or replace function private.landing_page_live(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.landing_pages lp
    join public.projects p on p.id = lp.project_id
    left join public.landing_pages parent on parent.id = lp.variant_of
    where lp.id = p_id
      and lp.deleted_at is null
      and p.deleted_at is null
      and p.content_status = 'terbit'
      and (lp.content_status = 'terbit' or (lp.content_status = 'terjadwal' and lp.publish_at <= now()))
      and (
        lp.variant_of is null
        or (
          parent.deleted_at is null
          and (parent.content_status = 'terbit'
            or (parent.content_status = 'terjadwal' and parent.publish_at <= now()))
        )
      )
  );
$$;
revoke all on function private.landing_page_live(uuid) from public;
grant execute on function private.landing_page_live(uuid) to anon, authenticated;

alter table public.landing_pages enable row level security;
alter table public.landing_page_blocks enable row level security;

revoke all on public.landing_pages, public.landing_page_blocks from anon, authenticated;
grant select on public.landing_pages, public.landing_page_blocks to anon, authenticated;
grant insert, update, delete on public.landing_pages, public.landing_page_blocks to authenticated;
grant all on public.landing_pages, public.landing_page_blocks to service_role;

create policy "landing page: publik yang terbit"
  on public.landing_pages for select to anon, authenticated
  using (private.landing_page_live(id));
create policy "landing page: dibaca pengelola dan marketing"
  on public.landing_pages for select to authenticated
  using (private.has_role('owner', 'admin', 'cms', 'direktur', 'general_manager', 'marketing_manager', 'marketing_supervisor'));
create policy "landing page: dikelola cms dan owner"
  on public.landing_pages for all to authenticated
  using (private.has_role('owner', 'admin', 'cms'))
  with check (private.has_role('owner', 'admin', 'cms'));

create policy "blok landing page: publik yang terbit"
  on public.landing_page_blocks for select to anon, authenticated
  using (is_visible and private.landing_page_live(landing_page_id));
create policy "blok landing page: dibaca pengelola dan marketing"
  on public.landing_page_blocks for select to authenticated
  using (private.has_role('owner', 'admin', 'cms', 'direktur', 'general_manager', 'marketing_manager', 'marketing_supervisor'));
create policy "blok landing page: dikelola cms dan owner"
  on public.landing_page_blocks for all to authenticated
  using (private.has_role('owner', 'admin', 'cms'))
  with check (private.has_role('owner', 'admin', 'cms'));
