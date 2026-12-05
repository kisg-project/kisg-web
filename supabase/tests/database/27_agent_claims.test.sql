begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000002701', 'agen-klaim-a@kis.test'),
  ('00000000-0000-4000-8000-000000002702', 'agen-klaim-b@kis.test'),
  ('00000000-0000-4000-8000-000000002703', 'manajer-klaim@kis.test'),
  ('00000000-0000-4000-8000-000000002704', 'marketing-klaim@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000002701', 'agen'),
  ('00000000-0000-4000-8000-000000002702', 'agen'),
  ('00000000-0000-4000-8000-000000002703', 'marketing_manager'),
  ('00000000-0000-4000-8000-000000002704', 'marketing');
insert into public.agents (id, kind, name, phone, email, user_id) values
  ('00000000-0000-4000-8000-000000002711', 'perorangan', 'Agen Klaim A', '081200002701', 'agen-klaim-a@kis.test', '00000000-0000-4000-8000-000000002701'),
  ('00000000-0000-4000-8000-000000002712', 'perorangan', 'Agen Klaim B', '081200002702', 'agen-klaim-b@kis.test', '00000000-0000-4000-8000-000000002702');
insert into public.leads (full_name, phone, source_kind) values ('Lead Lama', '081377770001', 'website');
update public.agent_settings set enabled = true, claim_days = 30;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002701', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002701", "role": "authenticated"}', true);
select lives_ok(
  $$select public.agent_register_claim('Budi Calon', '0813 7777 0002', true)$$,
  'agen mendaftarkan konsumen baru'
);
select throws_ok(
  $$select public.agent_register_claim('Lead Lama', '081377770001', true)$$,
  '22023', 'Nomor ini sudah terdaftar di KIS Group, jadi tidak bisa diklaim.',
  'nomor yang sudah ada di CRM ditolak'
);
select throws_ok(
  $$select public.agent_register_claim('Tanpa Setuju', '081377770003', false)$$,
  '22023', 'Centang persetujuan konsumen dulu.', 'tanpa persetujuan konsumen ditolak'
);
select is((select count(*)::int from public.my_agent_claims()), 1, 'agen melihat konsumennya');
select is(
  (select status::text from public.my_agent_claims() limit 1), 'aktif', 'klaim baru terlindungi'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002702', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002702", "role": "authenticated"}', true);
select is((select count(*)::int from public.my_agent_claims()), 0, 'agen lain tidak melihat konsumen itu');
select is((select count(*)::int from public.agent_claims), 0, 'tabel klaim agen lain tertutup');
select throws_ok(
  $$select public.agent_register_claim('Budi Calon', '081377770002', true)$$,
  '22023', 'Nomor ini sudah terdaftar di KIS Group, jadi tidak bisa diklaim.',
  'konsumen yang sudah diklaim tidak bisa diklaim agen lain'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002704', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002704", "role": "authenticated"}', true);
select throws_ok(
  $$select public.agent_register_claim('Karyawan', '081377770004', true)$$,
  '42501', 'Hanya agen aktif yang bisa mendaftarkan konsumen.', 'karyawan tidak bisa mendaftarkan klaim'
);
select throws_ok(
  $$select public.extend_agent_claim((select id from public.agent_claims limit 1), 7)$$,
  '42501', null, 'marketing tidak bisa memperpanjang klaim'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002703', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002703", "role": "authenticated"}', true);
select ok(
  public.extend_agent_claim((select id from public.agent_claims limit 1), 7) > now() + interval '36 days',
  'manajer memperpanjang klaim 7 hari'
);
select is(
  (select count(*)::int from public.agent_lead_names(array(select lead_id from public.agent_claims))),
  1, 'manajer membaca nama konsumen agen di luar timnya'
);
reset role;

select is(
  (select source_kind::text || ':' || (agent_id = '00000000-0000-4000-8000-000000002711')::text
   from public.leads where phone = '+6281377770002'),
  'agen:true', 'lead tercatat dari agen pemilik klaim'
);
update public.leads set stage = 'booking_fee' where phone = '+6281377770002';
select is(
  (select status::text from public.agent_claims c join public.leads l on l.id = c.lead_id where l.phone = '+6281377770002'),
  'closing', 'booking mengunci klaim'
);
select is(
  (select count(*)::int from public.notifications
   where user_id = '00000000-0000-4000-8000-000000002701' and kind = 'konsumen_agen_closing'),
  1, 'agen diberi tahu saat konsumen booking'
);

insert into public.leads (id, full_name, phone, source_kind, agent_id)
values ('00000000-0000-4000-8000-000000002721', 'Klaim Lewat', '081377770005', 'agen', '00000000-0000-4000-8000-000000002712');
insert into public.agent_claims (agent_id, lead_id, expires_at)
values ('00000000-0000-4000-8000-000000002712', '00000000-0000-4000-8000-000000002721', now() - interval '1 minute');
select ok(public.expire_agent_claims() >= 1, 'klaim yang lewat masa berlaku dikedaluwarsakan');

set local role authenticated;
select throws_ok($$select public.expire_agent_claims()$$, '42501', null, 'akun portal tidak bisa menjalankan pelepasan klaim');
reset role;

select * from finish();
rollback;
