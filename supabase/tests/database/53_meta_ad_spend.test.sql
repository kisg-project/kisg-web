begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

delete from private.app_config where key in ('meta_spend_enabled', 'meta_spend_claimed_at', 'meta_spend_error', 'meta_spend_synced_at');

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000005301', 'marketing-iklan@kis.test'),
  ('00000000-0000-4000-8000-000000005302', 'manajer-iklan@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000005301', 'marketing'),
  ('00000000-0000-4000-8000-000000005302', 'marketing_manager');
insert into public.projects (id, slug, name, status, content_status)
values ('00000000-0000-4000-8000-000000005320', 'proyek-uji-iklan', 'Proyek uji iklan', 'segera', 'draft');

select is(public.meta_spend_claim(), true, 'sinkron biaya pertama boleh jalan');
select is(public.meta_spend_claim(), false, 'sinkron biaya tidak jalan dua kali dalam 12 jam');

select is(
  public.meta_spend_apply(date_trunc('month', now())::date, '[
    {"campaign_id": "960000000005301", "campaign_name": "Kampanye uji A", "spend": "1500000.40", "impressions": "120000", "clicks": "3400", "leads": "25"},
    {"campaign_id": "960000000005302", "campaign_name": "Kampanye uji B", "spend": "750000.50"},
    {"campaign_id": "bukan-angka", "spend": "10"}
  ]'::jsonb),
  2, 'biaya per kampanye disimpan, id tidak valid diabaikan'
);
select is(
  (select spend from public.meta_campaign_spends where campaign_id = '960000000005302'),
  750001::bigint, 'biaya dibulatkan ke rupiah'
);
select is(
  (select amount from public.marketing_spends
   where month = date_trunc('month', now())::date and is_auto and source = 'meta_lead_ads' and project_id is null and deleted_at is null),
  2250001::bigint, 'total biaya Meta masuk biaya pemasaran otomatis'
);

select public.meta_spend_apply(date_trunc('month', now())::date, '[
  {"campaign_id": "960000000005301", "campaign_name": "Kampanye uji A baru", "spend": "1500000"}
]'::jsonb);
select is(
  (select count(*)::int from public.meta_campaign_spends where month = date_trunc('month', now())::date
   and campaign_id in ('960000000005301', '960000000005302')),
  1, 'kampanye tanpa biaya bulan itu dihapus dari bulan tersebut'
);
select is(
  (select name from public.meta_campaigns where campaign_id = '960000000005301'),
  'Kampanye uji A baru', 'nama kampanye diperbarui'
);
select is(
  (select amount from public.marketing_spends
   where month = date_trunc('month', now())::date and is_auto and source = 'meta_lead_ads' and project_id is null and deleted_at is null),
  1500000::bigint, 'biaya otomatis mengikuti data terbaru'
);
select throws_ok(
  $$select public.meta_spend_apply('2026-12-15', '[]'::jsonb)$$,
  '22023', null, 'bulan harus tanggal 1'
);

insert into public.leads (id, full_name, phone, source_kind)
values ('00000000-0000-4000-8000-000000005330', 'Lead kampanye', '+6281299005330', 'meta_lead_ads');
insert into public.utm_touchpoints (lead_id, utm_source, utm_medium, utm_campaign)
values ('00000000-0000-4000-8000-000000005330', 'facebook', 'lead_ads', '960000000005301');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005301', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005301", "role": "authenticated"}', true);
select is((select count(*)::int from public.meta_campaigns), 0, 'marketing tidak melihat kampanye');
select throws_ok(
  $$select * from public.meta_campaign_report(current_date, current_date)$$,
  '42501', null, 'marketing tidak membuka laporan kampanye'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005302', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005302", "role": "authenticated"}', true);
select is(
  (select spend::text || ':' || leads::text || ':' || closings::text
   from public.meta_campaign_report((now() at time zone 'Asia/Jakarta')::date, (now() at time zone 'Asia/Jakarta')::date)
   where campaign_id = '960000000005301'),
  '1500000:1:0', 'laporan kampanye menghitung biaya dan lead dari jejak iklan'
);
select public.set_meta_campaign_project('960000000005301', '00000000-0000-4000-8000-000000005320');
reset role;

select is(
  (select amount from public.marketing_spends
   where month = date_trunc('month', now())::date and is_auto and source = 'meta_lead_ads'
     and project_id = '00000000-0000-4000-8000-000000005320' and deleted_at is null),
  1500000::bigint, 'kampanye yang dihubungkan memindahkan biaya ke proyeknya'
);
select is(
  (select count(*)::int from public.marketing_spends
   where month = date_trunc('month', now())::date and is_auto and source = 'meta_lead_ads'
     and project_id is null and deleted_at is null),
  0, 'biaya tanpa proyek ikut berkurang'
);

select public.meta_spend_failed('Token kedaluwarsa.');
select is(public.meta_spend_claim(), false, 'setelah gagal, sinkron dicoba lagi satu jam kemudian');

select * from finish();
rollback;
