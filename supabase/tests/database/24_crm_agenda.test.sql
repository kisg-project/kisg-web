begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000002401', 'agenda-a@kis.test'),
  ('00000000-0000-4000-8000-000000002402', 'agenda-b@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000002401', 'marketing'),
  ('00000000-0000-4000-8000-000000002402', 'marketing');
insert into public.leads (id, full_name, phone, source_kind, consent_pdp_at, consent_text_version, owner_id)
values ('00000000-0000-4000-8000-000000002411', 'Lead Agenda Uji', '+6281200002411', 'website', now(), 'uji',
        '00000000-0000-4000-8000-000000002401');

insert into public.lead_appointments (id, lead_id, kind, starts_at, assigned_to) values
  ('00000000-0000-4000-8000-000000002421', '00000000-0000-4000-8000-000000002411', 'survei',
   now() + interval '30 minutes', '00000000-0000-4000-8000-000000002401'),
  ('00000000-0000-4000-8000-000000002422', '00000000-0000-4000-8000-000000002411', 'pertemuan',
   now() + interval '3 hours', '00000000-0000-4000-8000-000000002401');
insert into public.lead_tasks (id, lead_id, title, due_at, assigned_to) values
  ('00000000-0000-4000-8000-000000002431', '00000000-0000-4000-8000-000000002411', 'Kirim simulasi KPR',
   now() - interval '5 minutes', '00000000-0000-4000-8000-000000002401');

select ok(public.crm_agenda_sweep() >= 2, 'pengingat agenda dikirim');
select is(
  (select array_agg(dedupe_key order by dedupe_key) from public.notifications
   where user_id = '00000000-0000-4000-8000-000000002401'
     and (dedupe_key like 'janji-temu:%' or dedupe_key like 'tugas-lead:%')),
  array['janji-temu:00000000-0000-4000-8000-000000002421', 'tugas-lead:00000000-0000-4000-8000-000000002431'],
  'survei 30 menit lagi dan tugas lewat tenggat diingatkan, janji 3 jam lagi belum'
);
select is(public.crm_agenda_sweep(), 0, 'pengingat tidak dikirim dua kali');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002401', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002401", "role": "authenticated"}', true);
select is((select count(*)::integer from public.lead_appointments), 2, 'pemilik lead melihat jadwalnya');
select is((select count(*)::integer from public.lead_tasks), 1, 'pemilik lead melihat tugasnya');
select throws_ok(
  $$insert into public.lead_tasks (lead_id, title, due_at)
    values ('00000000-0000-4000-8000-000000002411', 'Tugas dari client', now())$$,
  '42501', null, 'client tidak bisa menulis tugas langsung'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000002402', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000002402", "role": "authenticated"}', true);
select is((select count(*)::integer from public.lead_appointments), 0, 'marketing lain tidak melihat jadwal lead orang lain');
select throws_ok($$select public.crm_agenda_sweep()$$, '42501', null, 'akun portal tidak bisa menjalankan pengingat');
reset role;

select * from finish();
rollback;