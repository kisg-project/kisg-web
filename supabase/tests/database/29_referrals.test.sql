begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000002901', 'owner-referral@kis.test'),
  ('00000000-0000-4000-8000-000000002902', 'marketing-referral@kis.test'),
  ('00000000-0000-4000-8000-000000002903', 'keuangan-referral@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000002901', 'owner'),
  ('00000000-0000-4000-8000-000000002902', 'marketing'),
  ('00000000-0000-4000-8000-000000002903', 'finance');
insert into public.leads (id, full_name, phone, source_kind) values
  ('00000000-0000-4000-8000-000000002911', 'Pembeli Baru', '081399990001', 'website'),
  ('00000000-0000-4000-8000-000000002912', 'Pembeli Kedua', '081399990002', 'website');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002902', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002902", "role": "authenticated"}', true);
select throws_ok(
  $$select public.create_referral_code('Bu Sari', '081377771111')$$,
  '22023', 'Program referral sedang tidak aktif.', 'kode tidak bisa dibuat saat program nonaktif'
);
reset role;
update public.referral_settings set enabled = true, reward_amount = 2500000;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002902', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002902", "role": "authenticated"}', true);
select matches(public.create_referral_code('Bu Sari', '0813 7777 1111'), '^KIS[A-Z0-9]{5}$', 'marketing membuat kode referral');
select is(
  public.create_referral_code('Bu Sari', '081377771111'),
  (select code from public.referral_codes where holder_phone = '+6281377771111'),
  'nomor yang sama memakai kode yang sudah ada'
);
select is((select count(*)::int from public.referral_rewards), 0, 'marketing tidak melihat hadiah referral');
select throws_ok(
  $$select public.attach_referral_code('00000000-0000-4000-8000-000000002911', (select code from public.referral_codes limit 1))$$,
  '42501', null, 'marketing tidak bisa menautkan kode secara manual'
);
reset role;

select ok(
  public.attach_referral_from_form('00000000-0000-4000-8000-000000002911', lower((select code from public.referral_codes limit 1))),
  'lead dari tautan referral tertaut ke kodenya'
);
select is(
  (select amount from public.referral_rewards where lead_id = '00000000-0000-4000-8000-000000002911'),
  2500000::bigint, 'hadiah mengikuti nominal saat lead masuk'
);
select ok(
  not public.attach_referral_from_form('00000000-0000-4000-8000-000000002911', (select code from public.referral_codes limit 1)),
  'lead yang sudah punya kode tidak bisa ditautkan lagi'
);
select ok(not public.attach_referral_from_form('00000000-0000-4000-8000-000000002912', 'KISZZZZZ'), 'kode yang tidak ada diabaikan');

update public.leads set stage = 'akad' where id = '00000000-0000-4000-8000-000000002911';
select is(
  (select status::text from public.referral_rewards where lead_id = '00000000-0000-4000-8000-000000002911'),
  'siap', 'akad membuat hadiah siap disetujui'
);
select ok(
  exists (select 1 from public.notifications where user_id = '00000000-0000-4000-8000-000000002901' and kind = 'referral_hadiah_siap'),
  'owner diberi tahu hadiah siap'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002903', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002903", "role": "authenticated"}', true);
select throws_ok(
  $$select public.approve_referral_reward((select id from public.referral_rewards limit 1))$$,
  '42501', 'Hanya owner yang bisa menyetujui hadiah referral.', 'keuangan tidak bisa menyetujui hadiah'
);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002901', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002901", "role": "authenticated"}', true);
select lives_ok($$select public.approve_referral_reward((select id from public.referral_rewards limit 1))$$, 'owner menyetujui hadiah');
select throws_ok(
  $$select public.pay_referral_reward((select id from public.referral_rewards limit 1), current_date, 'TRF', 'lain/bukti.pdf')$$,
  '22023', 'Unggah bukti transfer dulu.', 'pembayaran wajib bukti di folder hadiah'
);
reset role;

select * from finish();
rollback;
