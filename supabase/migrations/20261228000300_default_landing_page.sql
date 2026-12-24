with project as (
  select id
  from public.projects
  where slug = 'sejahtera-green-village'
    and deleted_at is null
    and status <> 'sold_out'
    and not exists (
      select 1
      from public.landing_pages
      where slug = 'sejahtera-green-village' and variant_of is null and deleted_at is null
    )
),
page as (
  insert into public.landing_pages (slug, title, project_id, content_status, chat_enabled, seo_title)
  select
    'sejahtera-green-village',
    'Sejahtera Green Village',
    id,
    'terbit',
    true,
    'Rumah di Tambun Selatan: Sejahtera Green Village'
  from project
  returning id
)
insert into public.landing_page_blocks (landing_page_id, type, sort_order, content)
select page.id, block.type::public.lp_block_type, block.sort_order, block.content
from page
cross join (
  values
    ('hero', 0, jsonb_build_object(
      'headline', 'Sejahtera Green Village, rumah baru di Tambun Selatan',
      'subheadline', 'Perumahan di Mangunjaya, Tambun Selatan. Dekat Stasiun Tambun dan Gerbang Tol Bekasi Timur.',
      'ctaLabel', 'Minta daftar harga'
    )),
    ('tipe_unit', 1, jsonb_build_object('title', 'Tipe dan harga')),
    ('galeri', 2, jsonb_build_object('title', 'Galeri Sejahtera Green Village')),
    ('simulasi_kpr', 3, jsonb_build_object('title', 'Simulasi cicilan KPR')),
    ('lokasi', 4, jsonb_build_object('title', 'Lokasi dan akses')),
    ('faq', 5, jsonb_build_object('title', 'Pertanyaan seputar Sejahtera Green Village')),
    ('form_lead', 6, jsonb_build_object(
      'title', 'Minta daftar harga dan simulasi KPR',
      'description', 'Marketing menghubungi Anda lewat WhatsApp untuk daftar harga, unit tersedia, dan jadwal survei.'
    )),
    ('cta_wa', 7, jsonb_build_object(
      'title', 'Tanya unit dan harga lewat WhatsApp',
      'text', 'Marketing menjawab pertanyaan unit, KPR, dan jadwal survei.',
      'message', 'Halo, saya ingin info harga dan unit Sejahtera Green Village.'
    ))
) as block (type, sort_order, content);
