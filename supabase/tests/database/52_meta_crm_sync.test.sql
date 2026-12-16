begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

delete from private.app_config where key = 'meta_capi_enabled';

insert into public.leads (id, full_name, phone, email, source_kind, meta_lead_id, created_at) values
  ('00000000-0000-4000-8000-000000005201', 'Lead CRM Meta', '+6281299005201', 'Lead.CRM@Contoh.id', 'meta_lead_ads', '910000000005201', now() - interval '1 day'),
  ('00000000-0000-4000-8000-000000005202', 'Lead Website', '+6281299005202', null, 'website', null, now() - interval '1 day');

update public.leads set stage = 'dihubungi' where id = '00000000-0000-4000-8000-000000005201';
select is(
  (select count(*)::int from public.meta_event_outbox where lead_id = '00000000-0000-4000-8000-000000005201'),
  0, 'tahap CRM tidak diantrekan selama Conversions API belum aktif'
);

select count(*) from public.meta_outbox_claim(1);
select ok(
  exists (select 1 from private.app_config where key = 'meta_capi_enabled'),
  'worker yang aktif menandai Conversions API menyala'
);

update public.leads set stage = 'prospek' where id = '00000000-0000-4000-8000-000000005201';
select is(
  (select event_name || ':' || action_source from public.meta_event_outbox
   where lead_id = '00000000-0000-4000-8000-000000005201'),
  'prospek:system_generated', 'perubahan tahap menjadi event Conversion Leads'
);
select is(
  (select payload -> 'custom_data' from public.meta_event_outbox
   where lead_id = '00000000-0000-4000-8000-000000005201'),
  '{"event_source": "crm", "lead_event_source": "KIS CRM"}'::jsonb, 'sumber event CRM sesuai spesifikasi Meta'
);
select is(
  (select payload -> 'user_data' -> 'lead_id' from public.meta_event_outbox
   where lead_id = '00000000-0000-4000-8000-000000005201'),
  '910000000005201'::jsonb, 'id lead Meta dikirim sebagai angka'
);
select is(
  (select payload -> 'user_data' -> 'em' ->> 0 from public.meta_event_outbox
   where lead_id = '00000000-0000-4000-8000-000000005201'),
  encode(extensions.digest('lead.crm@contoh.id', 'sha256'), 'hex'), 'email di-hash setelah huruf kecil'
);
select is(
  (select payload -> 'user_data' -> 'ph' ->> 0 from public.meta_event_outbox
   where lead_id = '00000000-0000-4000-8000-000000005201'),
  encode(extensions.digest('6281299005201', 'sha256'), 'hex'), 'nomor HP di-hash tanpa tanda plus'
);
select ok(
  (select event_time > (select created_at from public.leads where id = '00000000-0000-4000-8000-000000005201')
   from public.meta_event_outbox where lead_id = '00000000-0000-4000-8000-000000005201'),
  'waktu event setelah lead dibuat'
);

update public.leads set note = 'catatan baru' where id = '00000000-0000-4000-8000-000000005201';
update public.leads set stage = 'prospek' where id = '00000000-0000-4000-8000-000000005201';
select is(
  (select count(*)::int from public.meta_event_outbox where lead_id = '00000000-0000-4000-8000-000000005201'),
  1, 'perubahan selain tahap tidak membuat event'
);

update public.leads set stage = 'dihubungi' where id = '00000000-0000-4000-8000-000000005202';
select is(
  (select (payload -> 'user_data') ? 'em' or (payload -> 'user_data') ? 'lead_id' from public.meta_event_outbox
   where lead_id = '00000000-0000-4000-8000-000000005202'),
  false, 'lead tanpa email dan tanpa id Meta tetap dikirim dengan nomor HP saja'
);

select public.meta_capi_disable();
select is(
  (select count(*)::int from public.meta_event_outbox
   where lead_id in ('00000000-0000-4000-8000-000000005201', '00000000-0000-4000-8000-000000005202') and status = 'menunggu'),
  0, 'mematikan Conversions API menghentikan antrean yang menunggu'
);
update public.leads set stage = 'negosiasi' where id = '00000000-0000-4000-8000-000000005201';
select is(
  (select count(*)::int from public.meta_event_outbox where lead_id = '00000000-0000-4000-8000-000000005201'),
  1, 'setelah dimatikan tahap CRM tidak diantrekan lagi'
);

select * from finish();
rollback;
