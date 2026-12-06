begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000004501', 'marketing-laporan@kis.test'),
  ('00000000-0000-4000-8000-000000004502', 'manajer-laporan@kis.test'),
  ('00000000-0000-4000-8000-000000004503', 'owner-laporan@kis.test'),
  ('00000000-0000-4000-8000-000000004504', 'keuangan-laporan@kis.test'),
  ('00000000-0000-4000-8000-000000004505', 'manajer-lain-laporan@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000004501', 'marketing'),
  ('00000000-0000-4000-8000-000000004502', 'marketing_manager'),
  ('00000000-0000-4000-8000-000000004503', 'owner'),
  ('00000000-0000-4000-8000-000000004504', 'finance'),
  ('00000000-0000-4000-8000-000000004505', 'marketing_manager');
insert into public.teams (id, name, kind, leader_id) values
  ('00000000-0000-4000-8000-000000004541', 'Tim Uji Laporan', 'marketing', '00000000-0000-4000-8000-000000004502');
insert into public.team_members (team_id, user_id) values
  ('00000000-0000-4000-8000-000000004541', '00000000-0000-4000-8000-000000004501'),
  ('00000000-0000-4000-8000-000000004541', '00000000-0000-4000-8000-000000004502');
insert into public.projects (id, slug, name, status) values
  ('00000000-0000-4000-8000-000000004511', 'proyek-uji-laporan', 'Proyek Uji Laporan', 'tersedia');
insert into public.units (id, project_id, block, number, code, price, status) values
  ('00000000-0000-4000-8000-000000004521', '00000000-0000-4000-8000-000000004511', 'L', '1', 'LP-1', 500000000, 'booking'),
  ('00000000-0000-4000-8000-000000004522', '00000000-0000-4000-8000-000000004511', 'L', '2', 'LP-2', 500000000, 'tersedia');
insert into public.sales_commission_schemes (role, project_id, basis, amount, first_share) values
  ('marketing', '00000000-0000-4000-8000-000000004511', 'nominal', 2000000, 50);
insert into public.leads (id, full_name, phone, source_kind, owner_id, project_id, stage, first_response_at, lost_reason_code, lost_reason) values
  ('00000000-0000-4000-8000-000000004531', 'Calon Laporan Satu', '081322220451', 'meta_lead_ads',
   '00000000-0000-4000-8000-000000004501', '00000000-0000-4000-8000-000000004511', 'negosiasi', now() + interval '10 minutes', null, null),
  ('00000000-0000-4000-8000-000000004532', 'Calon Laporan Dua', '081322220452', 'meta_lead_ads',
   '00000000-0000-4000-8000-000000004501', '00000000-0000-4000-8000-000000004511', 'batal', now() + interval '50 minutes', 'harga', 'Harga di atas anggaran.'),
  ('00000000-0000-4000-8000-000000004533', 'Calon Laporan Tiga', '081322220453', 'walk_in',
   '00000000-0000-4000-8000-000000004501', '00000000-0000-4000-8000-000000004511', 'booking_fee', now() + interval '20 minutes', null, null);
insert into public.lead_activities (lead_id, actor_id, type, meta) values
  ('00000000-0000-4000-8000-000000004532', '00000000-0000-4000-8000-000000004501', 'perubahan_tahap',
   '{"from": "sudah_survei", "to": "batal"}'::jsonb);
insert into public.deals (id, lead_id, unit_id, project_id, marketing_id, list_price, final_price, payment_method, booking_fee, booking_due_at) values
  ('00000000-0000-4000-8000-000000004551', '00000000-0000-4000-8000-000000004533', '00000000-0000-4000-8000-000000004521',
   '00000000-0000-4000-8000-000000004511', '00000000-0000-4000-8000-000000004501', 500000000, 500000000, 'kpr', 5000000, now() + interval '1 day');
update public.deals set status = 'spr' where id = '00000000-0000-4000-8000-000000004551';
insert into public.payment_schedules (deal_id, seq, kind, label, amount, paid_amount) values
  ('00000000-0000-4000-8000-000000004551', 1, 'uang_muka', 'Uang muka', 50000000, 50000000);

create temporary table period as
select (now() at time zone 'Asia/Jakarta')::date as day;
grant select on period to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004501', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004501", "role": "authenticated"}', true);
select throws_ok(
  $$insert into public.marketing_spends (month, project_id, source, amount, created_by)
    values (date_trunc('month', current_date)::date, '00000000-0000-4000-8000-000000004511', 'meta_lead_ads', 2000000,
            '00000000-0000-4000-8000-000000004501')$$,
  '42501', null, 'marketing tidak bisa mencatat biaya pemasaran'
);
select throws_ok(
  $$select public.crm_report((select day from period), (select day from period), '00000000-0000-4000-8000-000000004511')$$,
  '42501', 'Laporan CRM hanya untuk owner, direksi, dan manajer marketing.', 'marketing tidak bisa membuka laporan CRM'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004502', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004502", "role": "authenticated"}', true);
select lives_ok(
  $$insert into public.marketing_spends (month, project_id, source, amount, created_by)
    values (date_trunc('month', (select day from period))::date, '00000000-0000-4000-8000-000000004511', 'meta_lead_ads', 2000000,
            '00000000-0000-4000-8000-000000004502')$$,
  'manajer marketing mencatat biaya iklan Meta bulan ini'
);
select throws_ok(
  $$insert into public.marketing_spends (month, project_id, source, amount, created_by)
    values (date_trunc('month', (select day from period))::date, '00000000-0000-4000-8000-000000004511', 'meta_lead_ads', 1000000,
            '00000000-0000-4000-8000-000000004502')$$,
  '23505', null, 'biaya sumber yang sama di bulan dan proyek yang sama tidak dicatat dua kali'
);
select throws_ok(
  $$select public.crm_report((select day from period), (select day from period) - 1, null)$$,
  '22023', 'Periode laporan tidak valid.', 'periode terbalik ditolak'
);

create temporary table report_manager as
select public.crm_report((select day from period), (select day from period), '00000000-0000-4000-8000-000000004511') as r;
select is((select (r -> 'totals' ->> 'leads')::int from report_manager), 3, 'ketua tim melihat lead anggota timnya');
select results_eq(
  $$select (f ->> 'stage'), (f ->> 'count')::int
    from report_manager, jsonb_array_elements(r -> 'funnel') with ordinality as x(f, n) order by n$$,
  $$values ('baru', 3), ('dihubungi', 3), ('prospek', 3), ('jadwal_survei', 3), ('sudah_survei', 3),
           ('negosiasi', 2), ('booking_fee', 1), ('proses_berkas', 0), ('akad', 0)$$,
  'funnel memakai tahap terjauh, termasuk lead yang batal setelah survei'
);
select results_eq(
  $$select s ->> 'source', (s ->> 'leads')::int, (s ->> 'surveyed')::int, (s ->> 'closings')::int, (s ->> 'spend')::bigint
    from report_manager, jsonb_array_elements(r -> 'sources') as s order by 1$$,
  $$values ('meta_lead_ads', 2, 2, 0, 2000000::bigint), ('walk_in', 1, 1, 1, 0::bigint)$$,
  'lead, survei, closing, dan biaya per sumber'
);
select is(
  (select (r -> 'totals' ->> 'commission')::bigint from report_manager), 2000000::bigint,
  'komisi closing ikut dihitung untuk CAC'
);
select results_eq(
  $$select (r -> 'response' ->> 'responded')::int, (r -> 'response' ->> 'withinSla')::int,
           (r -> 'response' ->> 'medianMinutes')::numeric
    from report_manager$$,
  $$values (3, 2, 20::numeric)$$,
  'waktu respons dihitung dari lead masuk sampai respons pertama'
);
select results_eq(
  $$select l ->> 'reason', (l ->> 'count')::int from report_manager, jsonb_array_elements(r -> 'lost') as l$$,
  $$values ('harga', 1)$$,
  'alasan batal terhitung'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004505', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004505", "role": "authenticated"}', true);
select is(
  (select (public.crm_report((select day from period), (select day from period), '00000000-0000-4000-8000-000000004511') -> 'totals' ->> 'leads')::int),
  0, 'manajer tim lain tidak melihat lead tim ini'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004504', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004504", "role": "authenticated"}', true);
select results_eq(
  $$select code is not null, buyer_name, final_price, paid
    from public.crm_sales_report((select day from period), (select day from period), '00000000-0000-4000-8000-000000004511')$$,
  $$values (true, 'Calon Laporan Tiga', 500000000::bigint, 50000000::bigint)$$,
  'keuangan melihat penjualan periode dengan uang yang sudah masuk'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004501', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004501", "role": "authenticated"}', true);
select throws_ok(
  $$select public.delete_marketing_spend((select id from public.marketing_spends limit 1))$$,
  '42501', 'Hanya owner dan manajer marketing yang bisa menghapus biaya pemasaran.', 'marketing tidak bisa menghapus biaya'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004503', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004503", "role": "authenticated"}', true);
select public.delete_marketing_spend(
  (select id from public.marketing_spends where project_id = '00000000-0000-4000-8000-000000004511')
);
select is(
  (select (public.crm_report((select day from period), (select day from period), '00000000-0000-4000-8000-000000004511') -> 'totals' ->> 'spend')::bigint),
  0::bigint, 'biaya yang dihapus tidak dihitung lagi'
);
reset role;

select * from finish();
rollback;
