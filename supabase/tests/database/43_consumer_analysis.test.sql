begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000004301', 'marketing-analisa@kis.test'),
  ('00000000-0000-4000-8000-000000004302', 'manajer-analisa@kis.test'),
  ('00000000-0000-4000-8000-000000004303', 'owner-analisa@kis.test'),
  ('00000000-0000-4000-8000-000000004304', 'marketing-lain-analisa@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000004301', 'marketing'),
  ('00000000-0000-4000-8000-000000004302', 'marketing_manager'),
  ('00000000-0000-4000-8000-000000004303', 'owner'),
  ('00000000-0000-4000-8000-000000004304', 'marketing');
insert into public.projects (id, slug, name, status) values
  ('00000000-0000-4000-8000-000000004311', 'proyek-uji-analisa', 'Proyek Uji Analisa', 'tersedia');
insert into public.units (id, project_id, block, number, code, price, status) values
  ('00000000-0000-4000-8000-000000004321', '00000000-0000-4000-8000-000000004311', 'K', '1', 'AN-1', 500000000, 'tersedia');
insert into public.leads (id, full_name, phone, source_kind, owner_id, stage, first_response_at) values
  ('00000000-0000-4000-8000-000000004331', 'Calon Analisa', '081322220043', 'manual', '00000000-0000-4000-8000-000000004301', 'negosiasi', now());
update public.sales_settings set analysis_max_ratio = 35;

create function pg_temp.analyze_lead(p_conclusion text)
returns uuid
language sql
as $$
  select public.request_consumer_analysis(
    p_lead => '00000000-0000-4000-8000-000000004331',
    p_price => 1,
    p_full_name => 'Calon Analisa',
    p_marital_status => 'menikah',
    p_employment_type => 'karyawan_tetap',
    p_monthly_income => 20000000,
    p_kpr_tenor_years => 15::smallint,
    p_kpr_rate_percent => 0,
    p_kpr_installment => 2444444,
    p_recommendation => 'kpr',
    p_conclusion => p_conclusion,
    p_unit => '00000000-0000-4000-8000-000000004321',
    p_existing_installments => 2000000,
    p_living_cost => 5000000,
    p_dp_capacity => 60000000
  )
$$;
grant execute on function pg_temp.analyze_lead(text) to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004304', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004304", "role": "authenticated"}', true);
select throws_ok(
  $$select pg_temp.analyze_lead('Penghasilan stabil, cocok KPR 15 tahun.')$$,
  '42501', 'Lead tidak ditemukan atau bukan milik Anda.', 'marketing lain tidak bisa menganalisa lead ini'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004301', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004301", "role": "authenticated"}', true);
select throws_ok(
  $$select pg_temp.analyze_lead('Cocok.')$$,
  '22023', 'Tulis kesimpulan marketing, minimal 10 huruf.', 'kesimpulan wajib'
);
select lives_ok(
  $$select pg_temp.analyze_lead('Penghasilan stabil, cocok KPR 15 tahun.')$$,
  'marketing mengajukan analisa konsumen'
);
select results_eq(
  $$select number like 'AK/KIS/%', price, total_income, current_ratio, max_installment, kpr_ratio, max_ratio
    from public.consumer_analyses$$,
  $$values (true, 500000000::bigint, 20000000::bigint, 10.00::numeric, 5000000::bigint, 22.22::numeric, 35.00::numeric)$$,
  'harga dari unit, rasio dan batas cicilan dihitung database'
);
select throws_ok(
  $$select pg_temp.analyze_lead('Pengajuan kedua untuk lead yang sama.')$$,
  '22023', 'Analisa konsumen lead ini masih menunggu persetujuan.', 'tidak dobel selama ada yang menunggu'
);
reset role;

select is(
  (select assignee_ids from public.approval_tasks where doc_type = 'analisa_konsumen' and status = 'menunggu'),
  array['00000000-0000-4000-8000-000000004302'::uuid],
  'langkah pertama ke manajer marketing'
);
select throws_ok(
  $$select public.decide_consumer_analysis('00000000-0000-4000-8000-000000004301',
    (select id from public.consumer_analyses), 'disetujui')$$,
  '42501', 'Pengajuan sendiri tidak bisa diputuskan sendiri.', 'pengaju tidak menyetujui analisa sendiri'
);
select is(
  (public.decide_consumer_analysis('00000000-0000-4000-8000-000000004302',
    (select id from public.consumer_analyses), 'disetujui') ->> 'final')::boolean,
  false, 'persetujuan manajer naik ke Direktur Utama'
);
select public.decide_consumer_analysis('00000000-0000-4000-8000-000000004303',
  (select id from public.consumer_analyses), 'disetujui');
select is(
  (select status::text from public.consumer_analyses),
  'disetujui', 'owner menyetujui analisa'
);
select is(
  (
    select count(*) filter (where (public.verify_approval(s.verify_code) ->> 'matches')::boolean)
    from public.approval_stamps s where s.doc_type = 'analisa_konsumen'
  ),
  2::bigint, 'dua cap persetujuan cocok dengan isi analisa'
);

select * from finish();
rollback;
