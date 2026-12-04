begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000001901', 'suhu-lead@kis.test'),
  ('00000000-0000-4000-8000-000000001902', 'manajer-template@kis.test'),
  ('00000000-0000-4000-8000-000000001903', 'lapangan-template@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000001901', 'marketing'),
  ('00000000-0000-4000-8000-000000001902', 'marketing_manager'),
  ('00000000-0000-4000-8000-000000001903', 'site_supervisor');

insert into public.leads (id, full_name, phone, source_kind) values
  ('00000000-0000-4000-8000-000000001911', 'Lead suhu', '+6281200001911', 'website');
update public.leads set owner_id = '00000000-0000-4000-8000-000000001901'
where id = '00000000-0000-4000-8000-000000001911';

select ok(
  (select count(*) from public.wa_templates where deleted_at is null) >= 10,
  'template WhatsApp bawaan tersedia'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000001901', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000001901", "role": "authenticated"}', true);
select lives_ok(
  $$update public.leads set temperature = 'panas', tags = array['kpr', 'rumah pertama']
    where id = '00000000-0000-4000-8000-000000001911'$$,
  'marketing mengisi suhu dan tag lead miliknya'
);
select results_eq(
  $$select temperature::text, cardinality(tags) from public.leads
    where id = '00000000-0000-4000-8000-000000001911'$$,
  $$values ('panas', 2)$$,
  'suhu dan tag tersimpan'
);
select throws_ok(
  $$update public.leads set tags = array['a','b','c','d','e','f','g','h','i','j','k']
    where id = '00000000-0000-4000-8000-000000001911'$$,
  '23514', null, 'tag paling banyak sepuluh'
);
select throws_ok(
  $$update public.leads set lost_reason_code = 'harga'
    where id = '00000000-0000-4000-8000-000000001911'$$,
  '23514', null, 'alasan batal hanya untuk lead batal'
);
select lives_ok(
  $$update public.leads set stage = 'batal', lost_reason_code = 'kpr_ditolak'
    where id = '00000000-0000-4000-8000-000000001911'$$,
  'lead batal dengan alasan terstandar'
);
select ok(
  (select count(*) from public.wa_templates) >= 10,
  'marketing membaca template WhatsApp'
);
select throws_ok(
  $$insert into public.wa_templates (stage, title, body) values ('baru', 'Template marketing', 'Halo {nama}, ini template.')$$,
  '42501', null, 'marketing tidak bisa menambah template'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000001902', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000001902", "role": "authenticated"}', true);
select lives_ok(
  $$insert into public.wa_templates (stage, title, body) values ('baru', 'Template manajer', 'Halo {nama}, ini template.')$$,
  'manajer menambah template'
);
select lives_ok(
  $$update public.wa_templates set deleted_at = now() where title = 'Template manajer'$$,
  'manajer menghapus template'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000001903', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000001903", "role": "authenticated"}', true);
select is(
  (select count(*)::integer from public.wa_templates),
  0,
  'role lapangan tidak melihat template WhatsApp'
);
reset role;

select * from finish();
rollback;
