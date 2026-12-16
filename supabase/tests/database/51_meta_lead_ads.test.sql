begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000005101', 'marketing-lead-ads@kis.test'),
  ('00000000-0000-4000-8000-000000005102', 'manajer-lead-ads@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000005101', 'marketing'),
  ('00000000-0000-4000-8000-000000005102', 'marketing_manager');
insert into public.projects (id, slug, name, status, content_status)
values ('00000000-0000-4000-8000-000000005120', 'proyek-uji-lead-ads', 'Proyek uji lead ads', 'segera', 'draft');

select is(
  public.meta_leadgen_receive(jsonb_build_array(
    jsonb_build_object('leadgen_id', '910000000000001', 'form_id', '920000000000001', 'page_id', '930000000000001',
      'created_time', extract(epoch from now())::bigint),
    jsonb_build_object('leadgen_id', '910000000000001', 'form_id', '920000000000001'),
    jsonb_build_object('leadgen_id', '910000000000002', 'form_id', '920000000000001'),
    jsonb_build_object('leadgen_id', 'bukan-angka')
  )),
  2, 'webhook menyimpan lead unik dan mengabaikan id yang tidak valid'
);
select is(
  public.meta_leadgen_receive('[{"leadgen_id": "910000000000001"}]'::jsonb),
  0, 'lead yang sama tidak masuk dua kali'
);
select throws_ok(
  $$select public.meta_leadgen_receive('{"leadgen_id": "1"}'::jsonb)$$,
  '22023', null, 'isi webhook harus berupa daftar'
);

select is(
  (select count(*)::int from public.meta_leadgen_claim(10, 'http://127.0.0.1:3000/api/cron/meta-outbox')),
  2, 'worker mengambil lead yang jatuh tempo'
);
select is(
  (select count(*)::int from public.meta_leadgen_claim(10)),
  0, 'lead yang sedang diproses tidak diambil dua kali'
);

select is(
  (select is_new::text || ':' || already::text from public.ingest_meta_lead(
    (select id from public.meta_leadgen_events where leadgen_id = '910000000000001'),
    'Budi Lead Ads', '081299001234', 'budi@contoh.id', '920000000000001', 'Form Green Village', 'Rencana beli: 3 bulan'
  )),
  'true:false', 'lead iklan masuk CRM sebagai lead baru'
);
select is(
  (select source_kind::text || '|' || source_detail || '|' || meta_lead_id || '|' || phone
   from public.leads where meta_lead_id = '910000000000001'),
  'meta_lead_ads|Meta Lead Ads: Form Green Village|910000000000001|+6281299001234',
  'sumber, nama form, dan id lead Meta tersimpan'
);
select is(
  (select status || ':' || (lead_id is not null)::text from public.meta_leadgen_events where leadgen_id = '910000000000001'),
  'selesai:true', 'lead iklan ditandai selesai'
);
select is(
  (select already::text from public.ingest_meta_lead(
    (select id from public.meta_leadgen_events where leadgen_id = '910000000000001'),
    'Budi Lead Ads', '081299001234', null, '920000000000001', 'Form Green Village', null
  )),
  'true', 'memproses ulang lead yang sama tidak membuat lead baru'
);
select is(
  (select count(*)::int from public.leads where phone = '+6281299001234'),
  1, 'satu nomor tetap satu lead'
);

select public.meta_leadgen_fail(
  (select id from public.meta_leadgen_events where leadgen_id = '910000000000002'), 'Nomor HP dari Meta tidak valid.', true
);
select is(
  (select status || ':' || last_error from public.meta_leadgen_events where leadgen_id = '910000000000002'),
  'gagal:Nomor HP dari Meta tidak valid.', 'kegagalan permanen langsung berhenti dicoba'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005101', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005101", "role": "authenticated"}', true);
select is((select count(*)::int from public.meta_leadgen_events), 0, 'marketing tidak melihat lead iklan mentah');
select throws_ok(
  $$select public.set_meta_form_project('920000000000001', '00000000-0000-4000-8000-000000005120')$$,
  '42501', null, 'marketing tidak bisa mengatur proyek form iklan'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005102', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005102", "role": "authenticated"}', true);
select is((select count(*)::int from public.meta_leadgen_events), 2, 'manajer marketing melihat lead iklan');
select public.set_meta_form_project('920000000000001', '00000000-0000-4000-8000-000000005120');
select public.retry_meta_leadgen((select id from public.meta_leadgen_events where leadgen_id = '910000000000002'));
reset role;

select is(
  (select project_id from public.meta_lead_forms where form_id = '920000000000001'),
  '00000000-0000-4000-8000-000000005120'::uuid, 'form iklan dihubungkan ke proyek'
);
select is(
  (select status || ':' || attempts::text from public.meta_leadgen_events where leadgen_id = '910000000000002'),
  'menunggu:0', 'manajer mengambil ulang lead yang gagal'
);

select * from finish();
rollback;
