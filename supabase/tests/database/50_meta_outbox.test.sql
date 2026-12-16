begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000005001', 'marketing-meta@kis.test'),
  ('00000000-0000-4000-8000-000000005002', 'manajer-meta@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000005001', 'marketing'),
  ('00000000-0000-4000-8000-000000005002', 'marketing_manager');

insert into public.meta_event_outbox (id, event_name, event_id, event_time, action_source, payload) values
  ('00000000-0000-4000-8000-000000005011', 'Lead', 'uji-meta-1', now(), 'website', '{"event_name":"Lead"}'),
  ('00000000-0000-4000-8000-000000005012', 'PageView', 'uji-meta-2', now(), 'website', '{"event_name":"PageView"}'),
  ('00000000-0000-4000-8000-000000005013', 'PageView', 'uji-meta-3', now() - interval '8 days', 'website', '{}');

select throws_ok(
  $$insert into public.meta_event_outbox (event_name, event_id, event_time, action_source, payload)
    values ('Lead', 'uji-meta-1', now(), 'website', '{}')$$,
  '23505', null, 'event_id yang sama tidak masuk dua kali'
);

select is(
  (select count(*)::int from public.meta_outbox_claim(10, 'http://127.0.0.1:3000/api/cron/meta-outbox')),
  2, 'worker mengambil event yang jatuh tempo saja'
);
select is(
  (select status from public.meta_event_outbox where event_id = 'uji-meta-3'),
  'gagal', 'event lebih dari 7 hari ditandai gagal'
);
select is(
  (select value from private.app_config where key = 'meta_worker_url'),
  'http://127.0.0.1:3000/api/cron/meta-outbox', 'alamat worker disimpan'
);
select is(
  (select count(*)::int from public.meta_outbox_claim(10)),
  0, 'event yang sedang diproses tidak diambil dua kali'
);

select public.meta_outbox_finish(array['00000000-0000-4000-8000-000000005011'::uuid], true, null, '{"events_received":1}');
select is(
  (select status || ':' || (sent_at is not null)::text from public.meta_event_outbox where event_id = 'uji-meta-1'),
  'terkirim:true', 'event terkirim dicatat'
);

select public.meta_outbox_finish(array['00000000-0000-4000-8000-000000005012'::uuid], false, 'Token tidak valid.', null);
select is(
  (select status || ':' || last_error from public.meta_event_outbox where event_id = 'uji-meta-2'),
  'menunggu:Token tidak valid.', 'event gagal dijadwalkan ulang dengan alasan'
);
select ok(
  (select next_attempt_at > now() + interval '90 seconds' from public.meta_event_outbox where event_id = 'uji-meta-2'),
  'percobaan berikutnya mundur bertahap'
);

update public.meta_event_outbox set attempts = 8, next_attempt_at = now() where event_id = 'uji-meta-2';
select public.meta_outbox_finish(array['00000000-0000-4000-8000-000000005012'::uuid], false, 'Masih gagal.', null);
select is(
  (select status from public.meta_event_outbox where event_id = 'uji-meta-2'),
  'gagal', 'event berhenti dicoba setelah 8 kali'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005001', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005001", "role": "authenticated"}', true);
select is((select count(*)::int from public.meta_event_outbox), 0, 'marketing tidak melihat antrean Meta');
select throws_ok(
  $$select public.retry_meta_event('00000000-0000-4000-8000-000000005012')$$,
  '42501', null, 'marketing tidak bisa mengirim ulang event'
);
select throws_ok($$select public.meta_worker_secret()$$, '42501', null, 'kunci worker tidak terbuka untuk pengguna');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000005002', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000005002", "role": "authenticated"}', true);
select is((select count(*)::int from public.meta_event_outbox), 3, 'manajer marketing melihat antrean Meta');
select public.retry_meta_event('00000000-0000-4000-8000-000000005012');
reset role;
select is(
  (select status || ':' || attempts::text from public.meta_event_outbox where event_id = 'uji-meta-2'),
  'menunggu:0', 'manajer mengirim ulang event yang gagal'
);

select * from finish();
rollback;
