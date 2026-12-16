begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000004901', 'ekspor-uji@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000004901', 'marketing');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004901', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004901", "role": "authenticated"}', true);
select lives_ok(
  $$select public.log_export('lead_crm', '{"format": "xlsx", "rows": 3}')$$,
  'ekspor tercatat oleh akun yang masuk'
);
select throws_ok(
  $$select public.log_export('', '{}')$$,
  '22023', 'Nama laporan tidak valid.', 'nama laporan wajib'
);
reset role;

select is(
  (select action::text || ':' || row_id || ':' || (new_data ->> 'rows') from public.audit_log
   where table_name = 'ekspor' and actor_id = '00000000-0000-4000-8000-000000004901'),
  'ekspor:lead_crm:3', 'audit menyimpan laporan, pengekspor, dan jumlah baris'
);

set local role anon;
select throws_ok(
  $$select public.log_export('lead_crm', '{}')$$,
  '42501', null, 'pengunjung tidak bisa mencatat ekspor'
);
reset role;

select * from finish();
rollback;