create type public.lead_temperature as enum ('panas', 'hangat', 'dingin');
create type public.lead_lost_reason as enum (
  'harga',
  'lokasi',
  'kpr_ditolak',
  'dana_belum_siap',
  'beli_di_tempat_lain',
  'tidak_bisa_dihubungi',
  'batal_rencana',
  'lainnya'
);

alter table public.leads
  add column temperature public.lead_temperature,
  add column lost_reason_code public.lead_lost_reason,
  add column tags text[] not null default '{}',
  add constraint leads_tags_limit check (cardinality(tags) <= 10),
  add constraint leads_lost_reason_stage check (lost_reason_code is null or stage = 'batal');

create index leads_tags_idx on public.leads using gin (tags) where deleted_at is null;
create index leads_temperature_idx on public.leads (temperature) where deleted_at is null;

grant update (temperature, lost_reason_code, tags) on public.leads to authenticated;

create table public.wa_templates (
  id uuid primary key default gen_random_uuid(),
  stage public.lead_stage,
  title text not null,
  body text not null,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  deleted_at timestamptz,
  constraint wa_templates_title_length check (char_length(title) between 3 and 60),
  constraint wa_templates_body_length check (char_length(body) between 10 and 1000)
);
create index wa_templates_stage_idx on public.wa_templates (stage, sort_order) where deleted_at is null;

alter table public.wa_templates enable row level security;
revoke all on public.wa_templates from anon, authenticated;
grant select, insert on public.wa_templates to authenticated;
grant update (stage, title, body, sort_order, deleted_at) on public.wa_templates to authenticated;
grant all on public.wa_templates to service_role;

create policy "template wa: dibaca tim marketing"
  on public.wa_templates for select to authenticated
  using (private.has_role('owner', 'admin', 'marketing_manager', 'marketing'));

create policy "template wa: dibuat manajer"
  on public.wa_templates for insert to authenticated
  with check (private.has_role('owner', 'admin', 'marketing_manager'));

create policy "template wa: diubah manajer"
  on public.wa_templates for update to authenticated
  using (private.has_role('owner', 'admin', 'marketing_manager'))
  with check (private.has_role('owner', 'admin', 'marketing_manager'));

create trigger set_updated_at before update on public.wa_templates
  for each row execute function private.set_updated_at();
create trigger audit after insert or update or delete on public.wa_templates
  for each row execute function private.audit_row();

insert into public.wa_templates (stage, title, body, sort_order) values
  (null, 'Sapaan umum',
   'Halo Bapak/Ibu {nama}, saya {marketing} dari KIS Group. Ada yang bisa saya bantu soal {proyek}?', 0),
  ('baru', 'Sapaan pertama',
   'Halo Bapak/Ibu {nama}, saya {marketing} dari KIS Group. Terima kasih sudah menghubungi kami soal {proyek}. Boleh saya kirim daftar harga dan denah unitnya di sini?', 1),
  ('dihubungi', 'Kirim info unit',
   'Bapak/Ibu {nama}, berikut info {proyek} yang tadi kita bahas. Kalau ada pertanyaan soal harga, cicilan, atau lokasi, silakan balas pesan ini.', 1),
  ('prospek', 'Ajak survei',
   'Bapak/Ibu {nama}, rumah contoh di {proyek} bisa dilihat langsung. Kapan waktu yang cocok untuk survei? Saya {marketing} akan menemani di lokasi.', 1),
  ('jadwal_survei', 'Pengingat survei',
   'Bapak/Ibu {nama}, saya {marketing} mengingatkan jadwal survei ke {proyek}. Kalau waktunya perlu diganti, balas pesan ini.', 1),
  ('sudah_survei', 'Terima kasih setelah survei',
   'Terima kasih sudah survei ke {proyek}, Bapak/Ibu {nama}. Kalau ingin hitung simulasi KPR atau cek unit yang masih tersedia, saya bantu.', 1),
  ('negosiasi', 'Tindak lanjut penawaran',
   'Bapak/Ibu {nama}, saya {marketing} menindaklanjuti penawaran unit di {proyek}. Apakah ada yang perlu kami jelaskan lagi soal harga atau cara bayar?', 1),
  ('booking_fee', 'Konfirmasi booking',
   'Bapak/Ibu {nama}, booking fee unit di {proyek} sudah kami terima. Langkah berikutnya melengkapi berkas. Daftar berkasnya saya kirim setelah ini.', 1),
  ('proses_berkas', 'Kelengkapan berkas',
   'Bapak/Ibu {nama}, berkas pengajuan KPR untuk {proyek} masih ada yang kurang. Berkasnya bisa dikirim lewat chat ini atau dibawa ke kantor pemasaran.', 1),
  ('akad', 'Persiapan akad',
   'Bapak/Ibu {nama}, jadwal akad unit {proyek} sedang kami siapkan. Saya {marketing} akan mengabari tanggal dan tempatnya.', 1);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'wa_templates'
  ) then
    alter publication supabase_realtime add table public.wa_templates;
  end if;
end
$$;
