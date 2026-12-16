begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000004801', 'marketing-libur-chat@kis.test'),
  ('00000000-0000-4000-8000-000000004802', 'marketing-tugas-chat@kis.test'),
  ('00000000-0000-4000-8000-000000004803', 'marketing-lain-chat@kis.test'),
  ('00000000-0000-4000-8000-000000004804', 'manajer-chat@kis.test');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000004801', 'marketing'),
  ('00000000-0000-4000-8000-000000004802', 'marketing'),
  ('00000000-0000-4000-8000-000000004803', 'marketing'),
  ('00000000-0000-4000-8000-000000004804', 'marketing_manager');
insert into public.work_schedules (scope, user_id, start_time, end_time, workdays) values
  ('karyawan', '00000000-0000-4000-8000-000000004802', '00:00', '23:59:59', '{1,2,3,4,5,6,7}'),
  ('karyawan', '00000000-0000-4000-8000-000000004803', '00:00', '23:59:59', '{1,2,3,4,5,6,7}');
insert into public.attendance_records (user_id, work_date, clock_in_at, clock_in_lat, clock_in_lng, clock_in_photo_path) values
  ('00000000-0000-4000-8000-000000004802', private.today_wib(), now(), -6.2, 107.0, '00000000-0000-4000-8000-000000004802/a.webp'),
  ('00000000-0000-4000-8000-000000004803', private.today_wib(), now(), -6.2, 107.0, '00000000-0000-4000-8000-000000004803/a.webp');
insert into public.leads (id, full_name, phone, source_kind, owner_id) values
  ('00000000-0000-4000-8000-000000004831', 'Lead Chat Uji', '+6281300004831', 'chat', '00000000-0000-4000-8000-000000004803');
insert into public.chat_sessions (id, ip_hash, status) values
  ('00000000-0000-4000-8000-000000004811', 'uji', 'diserahkan');
insert into public.chat_sessions (id, ip_hash, lead_id) values
  ('00000000-0000-4000-8000-000000004812', 'uji', '00000000-0000-4000-8000-000000004831');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004801', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004801", "role": "authenticated"}', true);
select is(public.chat_can_take(), false, 'marketing yang belum clock in tidak bertugas');
select throws_ok(
  $$select public.take_chat('00000000-0000-4000-8000-000000004811')$$,
  '42501', 'Clock in dulu untuk mengambil alih chat.', 'marketing yang belum clock in tidak bisa mengambil alih'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004802', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004802", "role": "authenticated"}', true);
select is(public.chat_can_take(), true, 'marketing yang clock in di jam kerja bertugas');
select lives_ok(
  $$select public.take_chat('00000000-0000-4000-8000-000000004811')$$,
  'marketing bertugas mengambil alih percakapan'
);
select throws_ok(
  $$select public.take_chat('00000000-0000-4000-8000-000000004812')$$,
  '22023', 'Percakapan ini untuk marketing pemilik lead.', 'pemilik lead yang bertugas didahulukan'
);
select is(
  (select count(*)::int from public.send_chat_reply('00000000-0000-4000-8000-000000004811', '  Halo, saya bantu cek unitnya.  ', '00000000-0000-4000-8000-000000004821')),
  1, 'pemegang percakapan membalas'
);
select is(
  (select count(*)::int from public.send_chat_reply('00000000-0000-4000-8000-000000004811', '  Halo, saya bantu cek unitnya.  ', '00000000-0000-4000-8000-000000004821')),
  1, 'balasan yang dikirim ulang tidak tersimpan dua kali'
);
select throws_ok(
  $$select * from public.send_chat_reply('00000000-0000-4000-8000-000000004811', '   ', '00000000-0000-4000-8000-000000004822')$$,
  '22023', 'Tulis balasan 1 sampai 2000 karakter.', 'balasan kosong ditolak'
);
select throws_ok(
  $$select public.transfer_chat('00000000-0000-4000-8000-000000004811', '00000000-0000-4000-8000-000000004803')$$,
  '42501', 'Hanya manajer marketing yang bisa memindahkan chat.', 'marketing tidak bisa memindahkan chat'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004803', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004803", "role": "authenticated"}', true);
select throws_ok(
  $$select public.take_chat('00000000-0000-4000-8000-000000004811')$$,
  '22023', 'Percakapan ini sudah dipegang marketing lain.', 'percakapan yang dipegang tidak bisa direbut'
);
select throws_ok(
  $$select * from public.send_chat_reply('00000000-0000-4000-8000-000000004811', 'Halo', '00000000-0000-4000-8000-000000004823')$$,
  '22023', 'Ambil alih percakapan dulu sebelum membalas.', 'yang tidak memegang tidak bisa membalas'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000004804', true);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000004804", "role": "authenticated"}', true);
select lives_ok(
  $$select public.transfer_chat('00000000-0000-4000-8000-000000004811', '00000000-0000-4000-8000-000000004803')$$,
  'manajer memindahkan chat ke marketing lain'
);
select lives_ok(
  $$select public.release_chat('00000000-0000-4000-8000-000000004811')$$,
  'manajer mengembalikan chat ke Jaka'
);
reset role;

select is(
  (select status || ':' || coalesce(agent_id::text, '-') from public.chat_sessions where id = '00000000-0000-4000-8000-000000004811'),
  'aktif:-', 'chat kembali dijawab Jaka'
);
select is(
  (select role || ':' || content || ':' || sender_id::text from public.chat_messages
   where session_id = '00000000-0000-4000-8000-000000004811'),
  'agent:Halo, saya bantu cek unitnya.:00000000-0000-4000-8000-000000004802',
  'balasan tersimpan sebagai pesan marketing'
);

set local role anon;
select throws_ok(
  $$select content from public.chat_messages$$,
  '42501', null, 'pengunjung tidak bisa membaca pesan chat'
);
reset role;

select * from finish();
rollback;