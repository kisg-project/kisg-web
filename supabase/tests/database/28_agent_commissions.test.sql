begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000002801', 'owner-komisi@kis.test'),
  ('00000000-0000-4000-8000-000000002802', 'keuangan-komisi@kis.test'),
  ('00000000-0000-4000-8000-000000002803', 'agen-komisi@kis.test'),
  ('00000000-0000-4000-8000-000000002804', 'marketing-komisi@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000002801', 'owner'),
  ('00000000-0000-4000-8000-000000002802', 'finance'),
  ('00000000-0000-4000-8000-000000002803', 'agen'),
  ('00000000-0000-4000-8000-000000002804', 'marketing');
insert into public.projects (id, slug, name, status) values
  ('00000000-0000-4000-8000-000000002811', 'proyek-uji-komisi', 'Proyek Uji Komisi', 'tersedia');
insert into public.agents (id, kind, name, phone, email, user_id) values
  ('00000000-0000-4000-8000-000000002821', 'perorangan', 'Agen Komisi', '081200002801', 'agen-komisi@kis.test', '00000000-0000-4000-8000-000000002803');
insert into public.agent_finance (agent_id, npwp) values ('00000000-0000-4000-8000-000000002821', '012345678901000');
insert into public.agent_commission_schemes (project_id, basis, rate, booking_share)
values ('00000000-0000-4000-8000-000000002811', 'persen', 2, 40);
insert into public.leads (id, full_name, phone, source_kind, agent_id, project_id) values
  ('00000000-0000-4000-8000-000000002831', 'Konsumen Komisi', '081388880001', 'agen',
   '00000000-0000-4000-8000-000000002821', '00000000-0000-4000-8000-000000002811');
insert into public.agent_claims (id, agent_id, lead_id, expires_at) values
  ('00000000-0000-4000-8000-000000002841', '00000000-0000-4000-8000-000000002821',
   '00000000-0000-4000-8000-000000002831', now() + interval '30 days');

update public.leads set stage = 'booking_fee' where id = '00000000-0000-4000-8000-000000002831';
select is(
  (select status::text from public.agent_commissions where claim_id = '00000000-0000-4000-8000-000000002841'),
  'perlu_harga', 'closing membuat komisi yang menunggu harga jual'
);
select isnt(
  (select scheme_id from public.agent_commissions where claim_id = '00000000-0000-4000-8000-000000002841'),
  null, 'skema proyek dipilih otomatis'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002804', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002804", "role": "authenticated"}', true);
select throws_ok(
  $$select public.price_agent_commission((select id from public.agent_commissions limit 1), 500000000)$$,
  '42501', null, 'marketing tidak bisa menetapkan komisi'
);
select is((select count(*)::int from public.agent_commissions), 0, 'marketing tidak melihat komisi agen');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002802', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002802", "role": "authenticated"}', true);
select is(
  public.price_agent_commission(
    (select id from public.agent_commissions where claim_id = '00000000-0000-4000-8000-000000002841'),
    500000000, 'B-12'
  ),
  10000000::bigint, 'komisi 2% dari harga jual'
);
select results_eq(
  $$select stage::text, gross, pph, net, status::text from public.agent_commission_payouts order by stage$$,
  $$values ('akad'::text, 6000000::bigint, 150000::bigint, 5850000::bigint, 'menunggu'::text),
           ('booking'::text, 4000000::bigint, 100000::bigint, 3900000::bigint, 'siap'::text)$$,
  'termin booking siap, akad menunggu, PPh 2,5% untuk perorangan ber-NPWP'
);
select throws_ok(
  $$select public.approve_commission_payout((select id from public.agent_commission_payouts where stage = 'booking'))$$,
  '42501', 'Hanya owner yang bisa menyetujui komisi.', 'keuangan tidak bisa menyetujui'
);
select throws_ok(
  $$select public.pay_commission_payout((select id from public.agent_commission_payouts where stage = 'booking'), current_date, 'REF1', 'x')$$,
  '22023', 'Termin ini belum disetujui owner atau sudah dibayar.', 'termin belum disetujui tidak bisa dibayar'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002801', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002801", "role": "authenticated"}', true);
select lives_ok(
  $$select public.approve_commission_payout((select id from public.agent_commission_payouts where stage = 'booking'))$$,
  'owner menyetujui termin booking'
);
reset role;

insert into storage.objects (bucket_id, name)
values ('agent-documents', '00000000-0000-4000-8000-000000002821/komisi-uji.pdf');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002802', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002802", "role": "authenticated"}', true);
select throws_ok(
  $$select public.pay_commission_payout((select id from public.agent_commission_payouts where stage = 'booking'), current_date, 'REF1', 'lain/komisi-uji.pdf')$$,
  '22023', 'Unggah bukti transfer dulu.', 'bukti harus di folder agen pemilik'
);
select lives_ok(
  $$select public.pay_commission_payout((select id from public.agent_commission_payouts where stage = 'booking'), (now() at time zone 'Asia/Jakarta')::date, 'REF1', '00000000-0000-4000-8000-000000002821/komisi-uji.pdf')$$,
  'keuangan mencatat transfer termin booking'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002803', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002803", "role": "authenticated"}', true);
select is((select count(*)::int from public.agent_commission_payouts), 2, 'agen melihat termin komisinya');
reset role;

select is(
  (select count(*)::int from public.notifications
   where user_id = '00000000-0000-4000-8000-000000002803' and kind = 'komisi_agen_dibayar'),
  1, 'agen diberi tahu saat komisi ditransfer'
);
update public.leads set stage = 'akad' where id = '00000000-0000-4000-8000-000000002831';
select is(
  (select status::text from public.agent_commission_payouts where stage = 'akad'),
  'siap', 'akad membuat termin akad siap disetujui'
);
update public.leads set stage = 'batal' where id = '00000000-0000-4000-8000-000000002831';
select results_eq(
  $$select stage::text, status::text from public.agent_commission_payouts order by stage$$,
  $$values ('akad'::text, 'batal'::text), ('booking'::text, 'dibayar'::text)$$,
  'konsumen batal: termin yang belum dibayar ikut batal, yang sudah dibayar tetap'
);

select * from finish();
rollback;
