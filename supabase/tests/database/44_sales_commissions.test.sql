begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000004401', 'marketing-komisi@kis.test'),
  ('00000000-0000-4000-8000-000000004402', 'manajer-komisi@kis.test'),
  ('00000000-0000-4000-8000-000000004403', 'owner-komisi@kis.test'),
  ('00000000-0000-4000-8000-000000004404', 'keuangan-komisi@kis.test'),
  ('00000000-0000-4000-8000-000000004405', 'marketing-lain-komisi@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000004401', 'marketing'),
  ('00000000-0000-4000-8000-000000004402', 'marketing_manager'),
  ('00000000-0000-4000-8000-000000004403', 'owner'),
  ('00000000-0000-4000-8000-000000004404', 'finance'),
  ('00000000-0000-4000-8000-000000004405', 'marketing');
insert into public.teams (id, name, kind, leader_id) values
  ('00000000-0000-4000-8000-000000004441', 'Tim Uji Komisi', 'marketing', '00000000-0000-4000-8000-000000004402');
insert into public.team_members (team_id, user_id) values
  ('00000000-0000-4000-8000-000000004441', '00000000-0000-4000-8000-000000004401'),
  ('00000000-0000-4000-8000-000000004441', '00000000-0000-4000-8000-000000004402');
insert into public.projects (id, slug, name, status) values
  ('00000000-0000-4000-8000-000000004411', 'proyek-uji-komisi', 'Proyek Uji Komisi', 'tersedia');
insert into public.units (id, project_id, block, number, code, price, status) values
  ('00000000-0000-4000-8000-000000004421', '00000000-0000-4000-8000-000000004411', 'Q', '1', 'KM-1', 500000000, 'booking');
insert into public.leads (id, full_name, phone, source_kind, owner_id, stage, first_response_at) values
  ('00000000-0000-4000-8000-000000004431', 'Calon Komisi', '081322220044', 'manual', '00000000-0000-4000-8000-000000004401', 'booking_fee', now());
insert into public.deals (id, lead_id, unit_id, project_id, marketing_id, list_price, final_price, payment_method, booking_fee, booking_due_at) values
  ('00000000-0000-4000-8000-000000004451', '00000000-0000-4000-8000-000000004431', '00000000-0000-4000-8000-000000004421',
   '00000000-0000-4000-8000-000000004411', '00000000-0000-4000-8000-000000004401', 500000000, 500000000, 'kpr', 5000000, now() + interval '1 day');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004401', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004401", "role": "authenticated"}', true);
select throws_ok(
  $$insert into public.sales_commission_schemes (role, basis, rate) values ('marketing', 'persen', 2.5)$$,
  '42501', null, 'marketing tidak bisa mengatur skema komisi'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004403', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004403", "role": "authenticated"}', true);
select lives_ok(
  $$insert into public.sales_commission_schemes (role, project_id, basis, rate, first_share, first_trigger_percent)
    values ('marketing', '00000000-0000-4000-8000-000000004411', 'persen', 2.5, 50, 10)$$,
  'owner mengatur skema komisi marketing per proyek'
);
select lives_ok(
  $$insert into public.sales_commission_schemes (role, basis, amount, first_share)
    values ('manajer', 'nominal', 1000000, 100)$$,
  'owner mengatur skema komisi manajer untuk semua proyek'
);
reset role;

update public.deals set status = 'spr' where id = '00000000-0000-4000-8000-000000004451';
select results_eq(
  $$select role::text, user_id, status::text, gross from public.sales_commissions order by user_id$$,
  $$values ('marketing', '00000000-0000-4000-8000-000000004401'::uuid, 'berjalan', 12500000::bigint),
           ('manajer', '00000000-0000-4000-8000-000000004402'::uuid, 'berjalan', 1000000::bigint)$$,
  'SPR disetujui membuat komisi marketing dan ketua timnya dari skema'
);
select results_eq(
  $$select c.role::text, p.stage::text, p.amount, p.status::text
    from public.sales_commission_payouts p join public.sales_commissions c on c.id = p.commission_id
    order by c.role, p.stage$$,
  $$values ('marketing', 'uang_muka', 6250000::bigint, 'menunggu'),
           ('marketing', 'akad', 6250000::bigint, 'menunggu'),
           ('manajer', 'uang_muka', 1000000::bigint, 'menunggu')$$,
  'termin dibagi sesuai skema'
);

insert into public.payment_schedules (id, deal_id, seq, kind, label, amount, paid_amount) values
  ('00000000-0000-4000-8000-000000004461', '00000000-0000-4000-8000-000000004451', 1, 'uang_muka', 'Uang muka', 50000000, 40000000);
select is(
  (select count(*) from public.sales_commission_payouts where status = 'siap'),
  0::bigint, 'pembayaran 8% belum membuka termin uang muka'
);
update public.payment_schedules set paid_amount = 50000000 where id = '00000000-0000-4000-8000-000000004461';
select is(
  (select count(*) from public.sales_commission_payouts where status = 'siap' and stage = 'uang_muka'),
  2::bigint, 'pembayaran 10% membuka termin uang muka'
);
select is(
  (select count(*) from public.notifications
   where user_id = '00000000-0000-4000-8000-000000004403' and kind = 'komisi_tim_siap'),
  2::bigint, 'owner diberi tahu termin siap'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004405', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004405", "role": "authenticated"}', true);
select is((select count(*) from public.sales_commissions), 0::bigint, 'marketing lain tidak melihat komisi');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004402', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004402", "role": "authenticated"}', true);
select is((select count(*) from public.sales_commissions), 2::bigint, 'ketua tim melihat komisinya dan komisi anggota tim');
select throws_ok(
  $$select public.approve_sales_commission_payout(
    (select p.id from public.sales_commission_payouts p join public.sales_commissions c on c.id = p.commission_id
     where c.role = 'marketing' and p.stage = 'uang_muka'))$$,
  '42501', 'Hanya owner yang bisa menyetujui komisi.', 'manajer tidak bisa menyetujui komisi'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004403', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004403", "role": "authenticated"}', true);
select public.approve_sales_commission_payout(
  (select p.id from public.sales_commission_payouts p join public.sales_commissions c on c.id = p.commission_id
   where c.role = 'marketing' and p.stage = 'uang_muka')
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004404', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004404", "role": "authenticated"}', true);
select throws_ok(
  $$select public.pay_sales_commission_payout(
    (select p.id from public.sales_commission_payouts p join public.sales_commissions c on c.id = p.commission_id
     where c.role = 'marketing' and p.stage = 'uang_muka'),
    (now() at time zone 'Asia/Jakarta')::date, null, '00000000-0000-4000-8000-000000004451/komisi-palsu.pdf')$$,
  '22023', 'Unggah bukti transfer dulu.', 'transfer komisi wajib bukti'
);
reset role;

select is(
  (select count(*) from public.notifications
   where user_id = '00000000-0000-4000-8000-000000004401' and kind = 'komisi_tim_disetujui'),
  1::bigint, 'marketing diberi tahu termin disetujui'
);

update public.deals set status = 'batal', cancel_reason = 'Konsumen mundur.'
where id = '00000000-0000-4000-8000-000000004451';
select results_eq(
  $$select string_agg(distinct p.status::text, ','), string_agg(distinct c.status::text, ',')
    from public.sales_commission_payouts p join public.sales_commissions c on c.id = p.commission_id$$,
  $$values ('batal', 'batal')$$,
  'booking batal membatalkan termin yang belum dibayar'
);

select * from finish();
rollback;
