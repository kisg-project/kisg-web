begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000003001', 'manajer-gabung@kis.test'),
  ('00000000-0000-4000-8000-000000003002', 'marketing-gabung@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000003001', 'marketing_manager'),
  ('00000000-0000-4000-8000-000000003002', 'marketing');
insert into public.leads (id, full_name, phone, email, source_kind, tags) values
  ('00000000-0000-4000-8000-000000003011', 'Dewi Lestari', '081366660001', null, 'website', array['kpr']),
  ('00000000-0000-4000-8000-000000003012', 'Dewi  Lestari', '081366660002', 'dewi@contoh.test', 'instagram', array['survei']);
insert into public.lead_activities (lead_id, type, body)
values ('00000000-0000-4000-8000-000000003012', 'catatan', 'Minta brosur via Instagram.');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003002', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003002", "role": "authenticated"}', true);
select throws_ok(
  $$select public.merge_leads('00000000-0000-4000-8000-000000003011', '00000000-0000-4000-8000-000000003012')$$,
  '42501', null, 'marketing tidak bisa menggabungkan lead'
);
select is((select count(*)::int from public.lead_duplicates('00000000-0000-4000-8000-000000003011')), 0, 'marketing tidak melihat saran duplikat');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000003001', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000003001", "role": "authenticated"}', true);
select is(
  (select id from public.lead_duplicates('00000000-0000-4000-8000-000000003011')),
  '00000000-0000-4000-8000-000000003012'::uuid, 'nama yang sama disarankan sebagai duplikat'
);
select throws_ok(
  $$select public.merge_leads('00000000-0000-4000-8000-000000003011', '00000000-0000-4000-8000-000000003011')$$,
  '22023', 'Pilih lead lain untuk digabung.', 'lead tidak bisa digabung dengan dirinya sendiri'
);
select lives_ok(
  $$select public.merge_leads('00000000-0000-4000-8000-000000003011', '00000000-0000-4000-8000-000000003012')$$,
  'manajer menggabungkan lead'
);
reset role;

select results_eq(
  $$select email, tags from public.leads where id = '00000000-0000-4000-8000-000000003011'$$,
  $$values ('dewi@contoh.test'::text, array['kpr', 'survei']::text[])$$,
  'data yang kosong diisi dari lead duplikat dan tag digabung'
);
select is(
  (select count(*)::int from public.lead_activities
   where lead_id = '00000000-0000-4000-8000-000000003011' and type = 'catatan'),
  1, 'aktivitas lead duplikat pindah ke lead utama'
);
select is(
  (select merged_into_id from public.leads where id = '00000000-0000-4000-8000-000000003012'),
  '00000000-0000-4000-8000-000000003011'::uuid, 'lead duplikat ditandai digabung'
);
select is(
  (select snapshot ->> 'phone' from public.lead_merges where merged_id = '00000000-0000-4000-8000-000000003012'),
  '+6281366660002', 'riwayat penggabungan menyimpan data lead lama'
);

select * from finish();
rollback;
