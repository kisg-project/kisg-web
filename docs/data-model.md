# Model data KIS Group Platform

Disusun di Fase 0, diimplementasikan sebagai migrasi di Fase 2 (dan fase fitur terkait). Nama tabel dan kolom bahasa Inggris snake_case. Nilai enum bahasa Indonesia supaya sama dengan istilah bisnis dan `src/config/`.

## 1. Konvensi

- Primary key `id uuid default gen_random_uuid()`, kecuali disebut lain.
- Kolom standar di setiap tabel bisnis (tidak ditulis ulang di daftar bawah): `created_at timestamptz default now()`, `updated_at timestamptz` (trigger), `created_by uuid references profiles`, `deleted_at timestamptz` (soft delete). Tabel log (`audit_log`, `*_history`, `rate_limits`, outbox, webhook) tidak memakai soft delete.
- Waktu: selalu `timestamptz` (UTC). Tanggal kalender lokal (misal tanggal laporan) memakai `date` yang dihitung di zona `Asia/Jakarta`.
- Uang: `bigint` rupiah. Luas: `numeric(8,2)` m2. Persen: `numeric(5,2)`.
- Nomor HP: `text` E.164 (`+62...`), dinormalisasi trigger `normalize_phone()` sebelum insert/update.
- Baris yang dibuat dari portal (bisa offline) punya `client_id uuid unique` sebagai idempotency key.
- Query aktif selalu menyaring `deleted_at is null`. Unique index bisnis dibuat parsial `where deleted_at is null`.
- RLS aktif di semua tabel `public`. Fungsi helper di schema `private` (lihat `docs/architecture.md` bagian 4).

## 2. Enum

| Enum | Nilai |
|---|---|
| `app_role` | owner, admin, marketing_manager, marketing, site_manager, site_supervisor, finance |
| `project_status` | segera, tersedia, sold_out |
| `unit_status` | tersedia, hold, booking, terjual |
| `content_status` | draft, terjadwal, terbit, arsip |
| `media_kind` | foto, video, siteplan, denah, brosur |
| `lead_stage` | baru, dihubungi, prospek, jadwal_survei, sudah_survei, negosiasi, booking_fee, proses_berkas, akad, batal |
| `lead_source_kind` | website, landing_page, meta_lead_ads, chat, manual, walk_in, instagram, whatsapp, referral |
| `lead_activity_type` | telepon, whatsapp, email, survei, pertemuan, catatan, perubahan_tahap, dokumen, sistem |
| `appointment_status` | dijadwalkan, selesai, batal, tidak_hadir |
| `task_status` | terbuka, selesai, batal |
| `deal_status` | booking_fee, proses_berkas, akad, batal |
| `payment_method` | tunai_keras, tunai_bertahap, kpr |
| `lead_document_kind` | ktp, kk, npwp, slip_gaji, rekening_koran, surat_nikah, lainnya |
| `form_kind` | minat, kontak, brosur, landing_page, karir, chat |
| `submission_status` | diterima, ditolak_validasi, ditolak_honeypot, ditolak_rate_limit, ditolak_turnstile |
| `lp_block_type` | hero, keunggulan, tipe_unit, galeri, lokasi, simulasi_kpr, promo, testimoni, faq, form_lead, cta_wa |
| `outbox_status` | pending, processing, sent, failed, dead, expired |
| `webhook_status` | diterima, diproses, gagal, duplikat |
| `report_status` | draft, diajukan, disetujui, dikembalikan |
| `weather` | cerah, berawan, hujan_ringan, hujan_lebat |
| `issue_priority` | rendah, sedang, tinggi, kritis |
| `issue_status` | terbuka, ditangani, selesai |
| `attendance_kind` | masuk, pulang |
| `work_report_kind` | rencana, hasil |
| `approval_decision` | disetujui, ditolak |
| `approval_doc_type` | absen_luar_lokasi (bertambah per modul: pengajuan dana, izin, gaji) |
| `attendance_status` | valid, di_luar_radius, disetujui, ditolak, perlu_tinjau |
| `attendance_liveness` | warna (kedip dan cek warna lolos), kedip (cek warna dua kali gagal, ditandai di laporan) |
| `marketing_activity_type` | follow_up, survei, canvassing, open_table, konten, lainnya |
| `kpi_period` | mingguan, bulanan |
| `application_status` | baru, diproses, wawancara, diterima, ditolak |
| `chat_session_status` | bot, menunggu_cs, ditangani_cs, selesai |
| `chat_role` | pengunjung, asisten, marketing, sistem, tool |
| `pdp_request_kind` | ekspor, hapus |
| `pdp_request_status` | diterima, diproses, selesai, ditolak |
| `audit_action` | insert, update, delete, soft_delete |

Enum yang sama ada di `src/config/` (`roles.ts`, `pipeline.ts`, `units.ts`). Test unit memastikan keduanya sama dengan `database.types.ts`.

## 3. Inti dan akses

```mermaid
erDiagram
  profiles ||--|{ user_roles : "punya role (multi role)"
  teams ||--o{ team_members : "berisi"
  profiles ||--o{ team_members : "anggota"
  profiles ||--o{ project_assignments : "ditugaskan"
  projects ||--o{ project_assignments : "punya petugas"
  profiles ||--o| teams : "memimpin"
```

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `profiles` | `id` (= `auth.users.id`), `full_name`, `phone`, `avatar_path`, `is_active bool`, `last_seen_at`, `invited_at`, `invited_by`, `activated_at`, `needs_password` | foto profil dan nomor HP wajib sebelum memakai portal; `activated_at` dan `needs_password` hanya diisi server |
| `user_roles` | PK (`user_id`, `role`), `is_primary` (unik per user) | multi role untuk rangkap jabatan (20 November 2026). Hak akses gabungan semua role, role utama untuk beranda. Diubah lewat `set_user_roles` (role owner hanya oleh owner) |
| `teams` | `name`, `kind` (marketing, lapangan), `leader_id`, `deleted_at` | nama unik (tanpa beda huruf besar), diatur owner di Tim dan proyek lewat `save_team` dan `delete_team` (hapus lunak, anggota ikut keluar); ketua otomatis menjadi anggota |
| `team_members` | `team_id`, `user_id`, `receives_leads bool`, `lead_project_ids uuid[]` (kosong = semua proyek) | PK (`team_id`, `user_id`), satu tim aktif per user; ditambah atau dipindah lewat `set_team_member`, dikeluarkan lewat `remove_team_member` (ketua tidak bisa dikeluarkan); dasar `private.in_same_team` untuk akses manajer |
| `project_assignments` | `project_id`, `user_id`, `role_on_project` (supervisor, manager, marketing) | unique (`project_id`, `user_id`); diatur owner lewat `assign_to_project` (peran marketing hanya untuk akun marketing); marketing proyek menjadi peserta giliran lead proyek itu |

## 4. Properti

```mermaid
erDiagram
  projects ||--o{ project_media : "punya"
  projects ||--o{ unit_types : "punya"
  projects ||--o{ units : "punya"
  unit_types ||--o{ units : "jenis"
  projects ||--o{ facilities : "punya"
  projects ||--o{ nearby_places : "dekat"
  projects ||--o{ construction_updates : "progres"
```

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `projects` | `slug`, `name`, `status project_status`, `content_status`, `tagline`, `description`, `address`, `village`, `district`, `city`, `province`, `lat`, `lng`, `geofence_radius_m int`, `siteplan_path` (gambar di `public-assets/siteplan/<proyek>/`), `siteplan_width`, `siteplan_height`, `legal_summary jsonb` (SHM/PBG per tahap), `launched_on`, `sold_out_on`, `is_featured`, `sort_order` | unique `slug`, index `status` |
| `project_media` | `project_id`, `kind media_kind`, `path`, `alt` (wajib), `caption`, `width`, `height`, `sort_order` | index (`project_id`, `sort_order`) |
| `unit_types` | `project_id`, `slug`, `name`, `land_area`, `building_area`, `bedrooms`, `bathrooms`, `floors`, `specs jsonb`, `price_from bigint null`, `show_price bool`, `floor_plan_path` + `floor_plan_width` + `floor_plan_height` (denah di bucket `public-assets` folder `denah/<tipe>/`, lewat `set_unit_type_floor_plan` dan `clear_unit_type_floor_plan`; `specs` berisi `features`, `materials`, `price_includes`, `price_excludes`, diisi dari halaman Tipe unit portal), `sort_order` | unique (`project_id`, `slug`) |
| `units` | `project_id`, `unit_type_id`, `block`, `number`, `code` (misal A-12), `land_area`, `building_area`, `price bigint null`, `status unit_status`, `hold_expires_at`, `held_by`, `siteplan_points jsonb` (3 sampai 16 titik `[x, y]` relatif 0 sampai 1 terhadap gambar siteplan; anon hanya membaca kolom publik, tanpa `held_by` dan `hold_note`), `is_corner bool`, `facing` | unique (`project_id`, `code`), index (`project_id`, `status`) |
| `facilities` | `project_id`, `name`, `icon` (nama ikon lucide yang diizinkan), `description`, `sort_order` | |
| `nearby_places` | `project_id`, `name`, `category`, `distance_km numeric(6,2)`, `travel_minutes int`, `travel_mode` | |
| `construction_updates` | `project_id`, `title`, `body`, `photo_ids uuid[]` (dari `site_report_photos`), `source_report_id`, `content_status`, `published_at` | index (`project_id`, `published_at desc`) |

Perubahan status unit hanya lewat fungsi `book_unit()`, `hold_unit()`, `release_unit()` (transaksi + `select ... for update`). Supaya satu unit tidak bisa dibooking dua orang, ada partial unique index di `deals (unit_id) where status <> 'batal'`.

## 5. CRM

```mermaid
erDiagram
  lead_sources ||--o{ leads : "sumber"
  projects ||--o{ leads : "diminati"
  profiles ||--o{ leads : "pemilik"
  leads ||--o{ lead_activities : "aktivitas"
  leads ||--o{ lead_stage_history : "riwayat tahap"
  pipeline_stages ||--o{ leads : "tahap"
  leads ||--o{ appointments : "survei"
  leads ||--o{ tasks : "follow-up"
  leads ||--o{ deals : "transaksi"
  units ||--o{ deals : "unit"
  leads ||--o{ lead_documents : "dokumen"
  leads ||--o{ utm_touchpoints : "jejak"
```

Distribusi lead hybrid (keputusan owner, 23 November 2026): trigger `assign_new_lead` memilih marketing yang clock in hari ini, belum clock out, dan berada di jam kerja jadwalnya (`private.pick_marketing`). Kalau proyek lead punya marketing di `project_assignments`, hanya mereka yang ikut giliran. Tanpa kandidat, lead masuk antrean manajer (`owner_id` null). `crm_sla_sweep` (pg_cron tiap menit) mengembalikan lead yang belum direspons sampai `sla_due_at` ke antrean dan memberi tahu manajer. Respons pertama (`first_response_at`) diisi trigger saat pemilik mencatat aktivitas atau mengubah tahap. `reassign_lead` dipakai manajer marketing (antrean dan timnya) dan owner (semua). Kolom `leads.assigned_at` mencatat waktu pembagian terakhir.

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `lead_sources` | `kind lead_source_kind`, `name` (misal "Meta Lead Ads: Form Promo Desember"), `is_active` | unique (`kind`, `name`) |
| `pipeline_stages` | `key lead_stage` PK, `label`, `sort_order`, `is_active`, `sla_hours int null`, `meta_event_name text null`, `is_won bool`, `is_lost bool` | label dan urutan bisa diatur admin, kunci tetap enum |
| `leads` | `full_name`, `phone`, `email`, `project_id`, `unit_type_id`, `source_id`, `source_kind`, `stage lead_stage`, `owner_id`, `team_id`, `meta_lead_id`, `chat_session_id`, `consent_pdp_at`, `consent_text_version`, `fbp`, `fbc`, `lp_variant_id`, `first_response_at`, `sla_due_at`, `last_activity_at`, `lost_reason`, `merged_into_id` | partial unique `phone where deleted_at is null and merged_into_id is null`, unique `meta_lead_id`, index (`owner_id`, `stage`), (`team_id`, `stage`), (`project_id`, `created_at`) |
| `lead_activities` | `lead_id`, `actor_id`, `type lead_activity_type`, `body`, `occurred_at`, `meta jsonb`, `client_id` | index (`lead_id`, `occurred_at desc`) |
| `lead_stage_history` | `lead_id`, `from_stage`, `to_stage`, `changed_by`, `changed_at` | index (`lead_id`, `changed_at`) |
| `appointments` | `lead_id`, `project_id`, `assigned_to`, `scheduled_at`, `status appointment_status`, `result_note` | index (`assigned_to`, `scheduled_at`) |
| `tasks` | `lead_id`, `assignee_id`, `title`, `due_at`, `status task_status`, `completed_at` | index (`assignee_id`, `status`, `due_at`) |
| `deals` | `lead_id`, `unit_id`, `status deal_status`, `agreed_price bigint`, `booking_fee bigint`, `payment_method`, `booked_at`, `akad_at`, `cancelled_at`, `cancel_reason` | partial unique (`unit_id`) `where status <> 'batal'` |
| `lead_documents` | `lead_id`, `kind lead_document_kind`, `path` (bucket `customer-docs`), `uploaded_by` | index `lead_id` |
| `lead_assignments` | `lead_id`, `from_user_id`, `to_user_id` (null = antrean manajer), `reason lead_assignment_reason` (giliran, manual, sla_lewat, tanpa_marketing, dibuat_sendiri), `actor_id`, `created_at` | index (`lead_id`, `created_at desc`). Ditulis trigger dan fungsi server saja, dibaca mengikuti akses lead |
| `wa_templates` | `stage lead_stage` (null = semua tahap), `title`, `body` (penanda `{nama}`, `{proyek}`, `{marketing}`), `sort_order`, `created_by`, `deleted_at` | Dibaca tim marketing, ditulis manajer marketing dan owner. Kolom baru di `leads`: `temperature lead_temperature` (panas, hangat, dingin), `tags text[]` (maks 10, index GIN), `lost_reason_code lead_lost_reason` (hanya saat tahap batal) |
| `lead_rotation` | `user_id` PK, `last_assigned_at` | urutan giliran (yang paling lama tidak mendapat lead lebih dulu). Tidak bisa diakses client |
| `crm_settings` | satu baris: `sla_minutes` (5 sampai 1440, bawaan 30), `updated_by` | diubah owner lewat server action, tercatat di audit |

Trigger:
- `leads` sebelum insert: normalisasi nomor. Kalau nomor sudah ada, data digabung ke lead lama (aktivitas "lead masuk lagi"), lalu insert dibatalkan lewat fungsi `upsert_lead()`. Insert langsung tidak dipakai.
- `leads` setelah update `stage`: tulis `lead_stage_history`.
- `lead_stage_history` setelah insert: tulis `meta_event_outbox` kalau `pipeline_stages.meta_event_name` terisi.

## 6. Marketing, kampanye, landing page

```mermaid
erDiagram
  campaigns ||--o{ campaign_spend : "biaya"
  campaigns ||--o{ landing_pages : "memakai"
  landing_pages ||--o{ landing_pages : "variant"
  landing_pages ||--o{ landing_page_blocks : "blok"
  landing_pages ||--o{ form_submissions : "kiriman"
  form_submissions }o--o| leads : "menjadi"
  utm_touchpoints }o--o| leads : "milik"
```

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `campaigns` | `name`, `platform` (meta, google, offline, lainnya), `project_id`, `meta_campaign_id`, `starts_on`, `ends_on`, `is_active` | |
| `campaign_spend` | `campaign_id`, `spend_date date`, `amount bigint` | unique (`campaign_id`, `spend_date`) |
| `landing_pages` | `slug`, `title`, `project_id`, `meta_campaign_id` (ke `meta_campaigns`), `content_status`, `publish_at` (wajib untuk terjadwal), `variant_of uuid null`, `variant_key`, `traffic_weight int`, `chat_enabled bool`, `seo_title`, `seo_description` | unique `slug` where `variant_of is null`, unique (`variant_of`, `variant_key`). Tayang lewat `private.landing_page_live` (terbit, atau terjadwal yang sudah lewat, dan proyek terbit) |
| `landing_page_blocks` | `landing_page_id`, `type lp_block_type`, `sort_order`, `is_visible`, `content jsonb` (divalidasi schema Zod per tipe) | index (`landing_page_id`, `sort_order`) |
| `form_submissions` | `form_kind`, `page_path`, `landing_page_id` (halaman atau varian yang dikirim), `lead_id`, `status submission_status`, `ip_hash`, `user_agent`, `payload jsonb` (tanpa data sensitif) | index (`form_kind`, `created_at`) |
| `utm_touchpoints` | `visitor_id` (cookie first-party), `lead_id`, `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `fbclid`, `fbp`, `fbc`, `referrer`, `landing_path`, `landing_page_id` (halaman atau varian), `occurred_at` | index `visitor_id`, `lead_id` |

## 7. Meta

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `meta_event_outbox` | `event_id uuid`, `event_name`, `origin` (website, crm, chat), `lead_id`, `event_time`, `payload jsonb` (sudah ter-hash), `status outbox_status`, `attempts`, `next_attempt_at`, `last_response jsonb`, `sent_at` | unique `event_id`, index (`status`, `next_attempt_at`) |
| `meta_webhook_events` | `leadgen_id`, `page_id`, `form_id`, `payload jsonb`, `status webhook_status`, `attempts`, `error`, `lead_id`, `received_at`, `processed_at` | unique `leadgen_id` |

## 8. Lapangan dan absensi

Absensi dipakai tim lapangan dan tim marketing (keputusan owner Fase 0). Marketing absen di kantor atau di lokasi proyek. Kegiatan di luar lokasi (canvassing, open table) dicatat sebagai absensi di luar radius dengan alasan, lalu ditinjau manager.

```mermaid
erDiagram
  projects ||--o{ work_items : "WBS"
  units ||--o{ work_items : "per unit"
  work_items ||--o{ work_items : "sub item"
  projects ||--o{ daily_site_reports : "laporan"
  daily_site_reports ||--o{ site_report_items : "progres"
  work_items ||--o{ site_report_items : "item"
  daily_site_reports ||--o{ site_report_photos : "foto"
  daily_site_reports ||--o{ material_logs : "material"
  projects ||--o{ site_issues : "kendala"
  profiles ||--o{ attendance_records : "absen"
  work_locations ||--o{ attendance_records : "lokasi"
  profiles ||--o{ attendance_exceptions : "di luar lokasi"
  attendance_records ||--o{ attendance_corrections : "koreksi jam pulang"
  profiles ||--o{ work_reports : "laporan harian"
  work_locations ||--o{ work_schedules : "jam titik"
  projects ||--o| work_locations : "lokasi proyek"
```

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `work_items` | `project_id`, `unit_id null`, `parent_id null`, `code`, `name`, `weight numeric(6,3)` (bobot terhadap unit), `planned_start`, `planned_end`, `sort_order` | unique (`project_id`, `unit_id`, `code`) |
| `daily_site_reports` | `project_id`, `author_id`, `report_date date`, `status report_status`, `weather`, `workers jsonb` (jumlah per keahlian), `notes`, `submitted_at`, `reviewed_by`, `reviewed_at`, `review_note`, `client_id` | unique (`project_id`, `author_id`, `report_date`), index (`project_id`, `status`) |
| `site_report_items` | `report_id`, `work_item_id`, `progress_percent` (kumulatif), `note` | unique (`report_id`, `work_item_id`) |
| `site_report_photos` | `report_id`, `report_item_id null`, `path` (bucket `site-reports`), `taken_at`, `lat`, `lng`, `caption`, `is_public_candidate bool` | index `report_id` |
| `material_logs` | `report_id`, `project_id`, `material_name`, `unit_label` (sak, m3, batang), `qty_in`, `qty_used`, `note` | index (`project_id`, `created_at`) |
| `site_issues` | `project_id`, `report_id null`, `title`, `description`, `priority`, `status`, `reported_by`, `assigned_to`, `photo_path`, `resolved_at` | index (`project_id`, `status`) |
| `work_locations` | `name`, `kind` (kantor, proyek), `project_id null`, `lat`, `lng`, `radius_m int`, `is_active` | titik geofence absensi: kantor pemasaran dan lokasi proyek |
| `work_schedules` | `scope schedule_scope` (perusahaan, lokasi, karyawan), `work_location_id null`, `user_id null`, `start_time`, `end_time`, `workdays smallint[]` (1 Senin sampai 7 Minggu), `late_tolerance_min` | satu baris per lingkup dan target. Urutan berlaku: karyawan, lalu titik, lalu perusahaan (`private.effective_schedule`) |
| `attendance_records` | `user_id`, `work_date` (tanggal WIB), `clock_in_at`, `clock_in_location_id`, `clock_in_lat/lng/accuracy_m/distance_m`, `clock_in_photo_path`, `late_minutes`, kolom `clock_out_*` yang sama, `early_minutes`, `clock_in_exception_id`, `clock_out_exception_id`, `clock_*_liveness`, `clock_*_delayed`, `clock_*_client_id` (unique, idempotensi antrean HP), `clock_*_flexible`, `clock_*_area` (nama daerah dari GPS untuk lokasi fleksibel), `forgot_clock_out` (ditandai `attendance_clock_out_sweep` di akhir hari), `clock_out_reminded_at`, `clock_out_correction_id` | unique (`user_id`, `work_date`). Ditulis lewat RPC `clock_attendance` (jarak dihitung server, jam foto dipakai kalau sampai dalam 15 menit, lewat dari itu jam server). `attendance_clock` lama tidak dipakai lagi |
| `attendance_user_settings` | `user_id` (pk), `flexible_location`, `updated_at`, `updated_by` | dibaca karyawan itu dan owner, ditulis owner. Lokasi fleksibel: absen di luar radius diterima tanpa titik |
| `attendance_exceptions` | `user_id`, `work_date`, `kind attendance_kind`, `lat`, `lng`, `accuracy_m`, `nearest_location_id`, `nearest_distance_m`, `reason` (10 sampai 500 karakter), `photo_path`, `status request_status`, `decided_by`, `decided_at`, `decision_note` | satu pengajuan terbuka per user, tanggal, dan jenis. Ditulis lewat RPC `request_attendance_exception` |
| `attendance_corrections` | `user_id`, `record_id`, `work_date`, `clock_out_at`, `reason` (10 sampai 500 karakter), `status request_status`, `decided_by`, `decided_at`, `decision_note` | satu koreksi menunggu per catatan absen. Ditulis lewat RPC `request_clock_out_correction` (hanya hari lalu tanpa jam pulang, maksimal 30 hari, jam pulang setelah jam masuk di tanggal yang sama). Masuk rantai persetujuan `koreksi_absen`; disetujui lewat `decide_attendance_correction` (service role) yang mengisi jam pulang dan `early_minutes`. Pengingat `absen_belum_pulang` 30 menit setelah jam pulang lewat pg_cron tiap 15 menit |
| `work_reports` | `user_id`, `work_date` (tanggal WIB), `kind work_report_kind`, `content` (10 sampai 4.000 karakter), `attachments jsonb` (maksimal 10: `path`, `name`, `type`, `size`) | unique (`user_id`, `work_date`, `kind`). Rencana butuh clock in hari itu, hasil butuh clock out. Hanya ditulis lewat RPC `submit_work_report` (lampiran harus milik user dan ada di bucket). Portal mengalihkan ke formulir yang belum diisi sebelum modul lain bisa dibuka |

### Persetujuan digital

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `approval_stamps` | `doc_type approval_doc_type`, `doc_id`, `subject_user_id`, `decision approval_decision`, `signer_id`, `signer_name`, `signer_role app_role`, `signed_at`, `user_agent`, `lat`, `lng`, `note`, `content_hash` (SHA-256 isi dokumen), `verify_code` (SHA-256 dari hash isi, penyetuju, dan waktu) | `verify_code` unique, index (`doc_type`, `doc_id`). Tanpa policy tulis untuk client. Trigger `immutable` menolak update dan delete (juga untuk superuser). Ditulis RPC `decide_attendance_exception` (khusus service role, dipanggil server setelah password diperiksa). Dibaca owner/admin, penyetuju, dan pemilik dokumen. Verifikasi publik lewat RPC `verify_approval(kode)` |

Isi dokumen yang di-hash dibentuk `private.document_content(doc_type, doc_id)` sebagai jsonb kanonik. Modul baru menambah cabang di fungsi itu.

Progres fisik unit = jumlah (`weight` x progres terakhir yang disetujui) per item. Dihitung lewat view `unit_progress` dan materialized view `project_progress`, disegarkan saat laporan disetujui.

## 9. Kinerja (marketing dan KPI)

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `marketing_activities` | `user_id`, `type marketing_activity_type`, `occurred_at`, `project_id`, `lead_id null`, `lead_activity_id null`, `location_note`, `photo_path`, `note`, `client_id` | unique `lead_activity_id` (aktivitas CRM otomatis tercermin, tidak diinput dua kali) |
| `kpi_definitions` | `key`, `name`, `role app_role`, `metric_key` (nama fungsi SQL penghitung), `weight numeric(5,2)`, `higher_is_better bool`, `is_active` | unique `key` |
| `kpi_targets` | `definition_id`, `user_id null`, `team_id null`, `period kpi_period`, `period_start`, `target_value numeric` | unique (`definition_id`, `user_id`, `team_id`, `period_start`) |
| `kpi_scores` | `definition_id`, `user_id`, `period_start`, `actual_value`, `score numeric(5,2)`, `computed_at` | unique (`definition_id`, `user_id`, `period_start`) |

## 10. Konten website (CMS)

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `posts` | `slug`, `title`, `excerpt`, `body jsonb` (dokumen rich text, disanitasi saat render), `cover_path`, `cover_alt`, `content_status`, `scheduled_at`, `published_at`, `author_id` | unique `slug`, index (`content_status`, `published_at desc`) |
| `promos` | `slug`, `title`, `summary`, `body jsonb`, `terms`, `project_id`, `cover_path`, `cover_alt`, `starts_at`, `ends_at`, `content_status` | unique `slug`, index (`ends_at`) |
| `banners` | `title`, `subtitle`, `image_path`, `mobile_image_path`, `alt`, `cta_label`, `cta_href`, `starts_at`, `ends_at`, `sort_order`, `content_status` | |
| `testimonials` | `name`, `project_id`, `quote`, `photo_path`, `consent_at` (wajib terisi untuk terbit), `content_status`, `sort_order` | check: terbit hanya kalau `consent_at` terisi |
| `faqs` | `question`, `answer`, `category`, `project_id null`, `sort_order`, `content_status` | |
| `careers` | `slug`, `title`, `department`, `location`, `employment_type`, `description jsonb`, `requirements jsonb`, `closes_on`, `content_status` | unique `slug` |
| `job_applications` | `career_id`, `full_name`, `phone`, `email`, `cv_path` (bucket `job-applications`), `cover_note`, `status application_status`, `consent_pdp_at` | index (`career_id`, `status`) |
| `job_application_events` | `application_id`, `from_status`, `to_status`, `note`, `emailed`, `created_by` | Riwayat tahap lamaran, ditulis `private.log_application_stage`. `job_applications` juga punya `hired_user_id` dan `stage_changed_at` |
| `job_interviews` | `application_id`, `round` (unik per lamaran), `scheduled_at`, `duration_minutes`, `mode interview_mode`, `location`, `interviewer_id`, `score` 1 sampai 5, `result interview_result`, `notes`, `cancelled_at` | Dibaca HR dan pewawancara. RPC `schedule_interview`, `cancel_interview`, `score_interview` |
| `job_offers` | `application_id` (unik), `number` (`OL-TAHUN-NOMOR`), `position_title`, `department`, `employment_status`, `start_on`, `ends_on`, `monthly_salary bigint`, `valid_until`, `notes`, `sent_at` | RPC `save_job_offer` (memindah ke Penawaran), `mark_offer_sent`, `hire_applicant` (owner, menyalin status kerja ke `employee_profiles`) |
| `assets` | `code` (`AST-TAHUN-NOMOR`), `name`, `category asset_category`, `brand`, `model`, `serial_number`, `plate_number`, `purchase_date`, `purchase_price bigint`, `useful_life_months`, `residual_value`, `location`, `condition asset_condition`, `status asset_status`, `photo_path` (bucket privat `asset-photos`), `disposal_kind`, `disposed_on`, `disposal_value`, `disposal_note`, `deleted_at` | Dikelola owner, HR, dan keuangan lewat `save_asset`, `set_asset_repair`, `dispose_asset`, `delete_asset` (hanya yang belum pernah diserahkan). Pemegang membaca aset yang pernah dipegangnya. View `asset_register` menambah nilai buku, penyusutan per bulan (garis lurus, `private.asset_book_value`), dan pemegang aktif. Jadwal lewat `asset_depreciation_schedule` |
| `asset_assignments` | `asset_id`, `number` (`BAST-TAHUN-NOMOR`), `user_id`, `handed_at`, `handed_by`, `condition_out`, `note_out`, `acknowledged_at`, `returned_at`, `received_by`, `condition_in`, `note_in` | Satu penyerahan terbuka per aset. `assign_asset` (notifikasi `aset_diserahkan`), `acknowledge_asset` (pemegang), `return_asset` (kondisi selain baik memindah aset ke perbaikan). Sumber data serah terima aset untuk offboarding |
| `hr_checklist_templates` | `kind hr_checklist_kind` (onboarding, offboarding), `title`, `description`, `party hr_checklist_party`, `due_days` (-90 sampai 90 dari tanggal masuk atau hari terakhir), `system_key` (`aset_kembali`, `exit_interview`), `deleted_at` | Diatur owner dan HR lewat `save_checklist_template` dan `delete_checklist_template`. Tugas otomatis tidak bisa dihapus |
| `hr_checklists` | `user_id`, `kind`, `status hr_checklist_status`, `last_day`, `reason offboarding_reason`, `note`, `completed_at`, `cancelled_at`, `cancel_note`, `deactivated_at` | Satu checklist berjalan per jenis per karyawan. Onboarding dibuat trigger `start_onboarding` saat `employee_profiles` dibuat (kecuali Direktur Utama), offboarding lewat `start_offboarding` (membatalkan onboarding yang berjalan). View `hr_checklist_overview` menambah tanggal dasar dan atasan. `offboarding_sweep` (pg_cron 00.05 WIB) menonaktifkan akun setelah hari terakhir lewat dan semua tugas selesai |
| `hr_checklist_tasks` | `checklist_id`, `template_id`, `title`, `party`, `due_days`, `system_key`, `done_at`, `done_by`, `note` | Salinan template saat checklist dibuat. Ditandai pihaknya lewat `set_checklist_task` (HR semua, keuangan, IT dan umum, atasan langsung, karyawan sendiri). Tugas aset selesai otomatis dari `asset_assignments`, exit interview dari `exit_interviews`. Tenggat di view `hr_checklist_task_list` |
| `exit_interviews` | `checklist_id` PK, `user_id`, `reason exit_reason`, `rating` 1 sampai 5, `would_return`, `liked`, `improve`, `notes`, `filled_by` | `save_exit_interview` oleh karyawan atau HR. Dibaca owner, HR, dan karyawan itu sendiri |
| `employment_contract_templates` | `employment_status` PK, `title`, `clauses jsonb` (judul dan isi pasal dengan isian `{nama}`, `{jabatan}`, `{lokasi}`, `{mulai}`, `{berakhir}`, `{gaji}`, `{tunjangan}`, `{nip}`, `{perusahaan}`) | Satu template per status kerja. Diubah owner dan manajer HR lewat `save_contract_template`. Draf awal mengikuti PP 35/2021 |
| `employment_contracts` | `number` (`PK-TAHUN-NOMOR`), `user_id`, `employment_status`, `position_name`, `work_location_name`, `starts_on`, `ends_on`, `base_salary bigint`, `fixed_allowance bigint`, `title`, `clauses` (salinan template), `extra_terms`, `note`, `status employment_contract_status`, `decided_by`, `employee_stamp_id`, `employee_signed_at`, `employee_note`, `meterai_serial`, `document_id` (PDF bermeterai di `employee_documents`), `sealed_at`, `started_at`, `cancel_note` | Dibuat HR (`save_employment_contract`, `submit_employment_contract`), diputuskan owner lewat Persetujuan (`decide_employment_contract`), ditandatangani karyawan (`sign_employment_contract`, atau `decline_employment_contract` untuk minta perbaikan), lalu diunggah bermeterai (`seal_employment_contract`). Satu kontrak dalam proses dan satu kontrak berlaku per karyawan. Saat berlaku, kontrak lama menjadi riwayat dan status kerja serta tanggal berakhir di `employee_profiles` ikut berubah (`apply_due_employment_contracts`, pg_cron 00.10 WIB). Gaji pokok dan tunjangan kontrak berlaku menjadi sumber penggajian. Dibaca HR, keuangan, pemberi persetujuan, dan karyawan itu sendiri setelah disetujui |
| `employment_changes` | `number` (`SK-TAHUN-NOMOR`), `user_id`, `kind employment_change_kind` (mutasi, promosi, demosi, penyesuaian gaji), `effective_on`, `reason`, `note`, `change_position`, `change_location`, `change_manager`, `change_salary`, `from_*` dan `to_*` untuk jabatan, lokasi, atasan, gaji pokok, dan tunjangan, `status employment_change_status`, `submitted_by`, `decided_by`, `decision_note`, `applied_at`, `cancel_note` | Dibuat HR (`save_employment_change` mencatat nilai semula, `submit_employment_change`), diputuskan owner lewat Persetujuan (`decide_employment_change`). Satu pengajuan terbuka per karyawan. Saat berlaku (`apply_due_employment_changes`, pg_cron 00.15 WIB, atau langsung kalau tanggalnya sudah tiba), jabatan lama di `position_holders` diakhiri, jabatan baru dipasang, role di `user_roles` mengikuti jabatan baru beserta role utama, dan lokasi serta atasan di `employee_profiles` diperbarui. Dibaca HR, keuangan, pemberi persetujuan, dan karyawan itu sendiri setelah disetujui |
| `performance_settings` | Satu baris: `goal_weight` (bobot sasaran, bawaan 60, kompetensi = 100 dikurangi bobot ini), `updated_by` | Diubah owner lewat `save_performance_settings`. Disalin ke periode saat periode dibuka |
| `competency_templates` | `position_id` (kosong untuk template bawaan, satu template per jabatan), `items` (daftar nama dan keterangan kompetensi, 1 sampai 15) | Diatur owner dan manajer HR (`save_competency_template`, `delete_competency_template`). Template bawaan berisi enam kompetensi dan tidak bisa dihapus. Dibaca HR |
| `performance_cycles` | `name`, `period_start`, `period_end`, `self_due`, `manager_due`, `goal_weight` (salinan bobot saat dibuka), `status performance_cycle_status` (berjalan, ditutup), `closed_at` | Dibuka HR (`open_performance_cycle`, hanya satu yang berjalan) dan langsung membuat penilaian untuk semua karyawan aktif kecuali owner, agen, dan CMS. Ditutup HR (`close_performance_cycle`) setelah semua penilaian selesai |
| `performance_reviews` | `cycle_id`, `user_id`, `appraiser_id` (atasan langsung saat periode dibuka, kosong berarti HR), `position_title`, `status performance_review_status` (sasaran, penilaian_diri, penilaian_atasan, peninjauan_hr, selesai), waktu setiap tahap, komentar karyawan, atasan, HR, dan tanggapan, `goal_score`, `competency_score`, `final_score`, `grade` (A sampai E) | Sasaran disusun penilai (`save_review_goals`, `submit_review_goals`), karyawan menilai diri (`submit_self_review`), penilai memberi nilai (`submit_manager_review` menghitung nilai), HR mengunci atau mengembalikan (`finalize_performance_review`, `return_performance_review`), karyawan menyetujui (`acknowledge_performance_review`). Dibaca HR, karyawan itu sendiri, dan penilainya lewat `performance_review_list`, yang menyembunyikan nilai atasan dari karyawan sampai hasil dikunci. Pengingat tenggat lewat `performance_reminders` (pg_cron 09.00 WIB) |
| `performance_items` | `review_id`, `kind performance_item_kind` (sasaran, kompetensi), `title`, `description` (target sasaran atau keterangan kompetensi), `weight` (hanya sasaran, total 100), `self_score`, `manager_score` (1 sampai 5), `self_note`, `manager_note` | Kompetensi disalin dari template jabatan utama (atau bawaan) saat periode dibuka. Dibaca lewat `performance_review_items`, yang menyembunyikan sasaran dari karyawan sebelum dikirim dan nilai diri dari penilai sebelum dikirim |
| `employee_compensation` (view) | `user_id`, `base_salary`, `fixed_allowance`, `source` (kontrak atau mutasi), `source_id`, `since` | Gaji pokok dan tunjangan tetap terbaru dari kontrak berlaku atau surat keputusan berlaku. Sumber gaji untuk penggajian. Mengikuti RLS tabel asalnya |
| `site_settings` | `key` PK, `value jsonb`, `is_public bool` | kontak, statistik beranda, jam operasional, alamat |
| `seo_meta` | `path` unique, `title`, `description`, `og_image_path`, `noindex bool` | |

## 11. Chat dan knowledge base

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `chat_sessions` | `id` (UUID dari widget), `ip_hash`, `page_path`, `user_agent`, `message_count`, `lead_id null`, `status` (aktif, diserahkan, dipegang, selesai), `agent_id` dan `taken_at` (marketing yang memegang, wajib saat dipegang), `handoff_summary`, `last_message_at` | index `last_message_at` dan (`agent_id`, `last_message_at`). Ditulis server dan RPC `take_chat`, `release_chat`, `transfer_chat` (migrasi `20261121001300_chat.sql`, `20261216000110_chat_inbox.sql`). Realtime |
| `chat_messages` | `session_id`, `role` (user, assistant, agent), `content` (1 sampai 4000 karakter), `sender_id` (marketing untuk role agent), `client_id` (kunci idempoten balasan), `input_tokens`, `output_tokens` | index (`session_id`, `created_at`), unik `client_id`. Dibaca owner, admin, dan tim marketing. Balasan marketing lewat `send_chat_reply` lalu disiarkan ke kanal `chat:<id>`. Realtime |
| `chat_usage_daily` | `usage_date` (WIB), `requests`, `input_tokens`, `output_tokens` | dicatat RPC `chat_record_usage` (service role saja) untuk batas biaya harian |
| `cs_knowledge` | `title`, `content`, `project_id null`, `embedding vector(N)`, `embedding_model`, `embedded_at`, `is_active` | index HNSW `embedding vector_cosine_ops`. Dimensi `N` ditetapkan di Fase 7 sesuai model embedding |
| `cs_settings` | `id` (satu baris), `working_hours jsonb` (per hari, WIB), `greeting`, `suggestions text[]`, `daily_cost_limit_micro_usd bigint`, `max_messages_per_session int`, `max_message_chars int`, `retention_days int` | check satu baris |

## 12. Sistem

Struktur perusahaan (23 November 2026)

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `departments` | `code`, `name`, `sort_order` | unique `code` |
| `positions` | `code`, `title`, `department_id`, `level` (1 Direktur Utama sampai 6 Staf), `parent_id` (atasan), `default_role`, `delegate_to_id` (pelimpahan khusus), `is_active` | unique `code`, root hanya `direktur_utama`, tanpa pelimpahan ke diri sendiri |
| `position_holders` | `position_id`, `user_id`, `started_at`, `ended_at` | unique aktif (`position_id`, `user_id`). Satu orang boleh rangkap, satu jabatan boleh kosong |
| `private.role_inheritance` | `user_id`, `role`, `position_id` | Hasil pelimpahan jabatan kosong ke atasan terdekat (atau pelimpahan khusus), dihitung ulang oleh trigger dan `pg_cron` harian. Dipakai `private.my_roles()`, JWT hook, dan menu |

Pemasangan otomatis: role baru di `user_roles` memasang jabatan dengan `default_role` yang sama, dan mencabut role melepas jabatannya.

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `notifications` | `user_id`, `kind notification_kind`, `title`, `body`, `href` (hanya `/portal...`), `dedupe_key`, `read_at` | unique (`user_id`, `dedupe_key`), index (`user_id`, `created_at desc`), partial index belum dibaca. Ditulis server (service role), pemilik hanya membaca dan mengisi `read_at`. Disiarkan realtime |
| `push_subscriptions` | `user_id`, `endpoint`, `p256dh`, `auth`, `user_agent`, `last_success_at` | unique `endpoint`. Disimpan lewat server action, pemilik membaca dan menghapus. Endpoint yang dibalas 404 atau 410 dihapus otomatis |
| `audit_log` | `id bigint identity`, `table_name`, `row_id`, `action audit_action`, `actor_id`, `old_data jsonb`, `new_data jsonb`, `at` | index (`table_name`, `row_id`), (`actor_id`, `at`). Hanya insert lewat trigger, kecuali ekspor: `public.log_export(laporan, detail)` menulis aksi `ekspor` (nama laporan sebagai `table_name` dan `row_id`, saringan, format, dan jumlah baris di `new_data`). Ekspor gagal kalau pencatatan gagal |
| `rate_limits` | `key` (misal `form:ip_hash`), `window_start`, `count` | PK (`key`, `window_start`), tabel unlogged, dibersihkan job retensi |
| `pdp_requests` | `subject_phone`, `subject_email`, `kind pdp_request_kind`, `status`, `requested_at`, `completed_at`, `handled_by`, `result_path` | |

Audit trigger terpasang di: `leads`, `deals`, `units`, `user_roles`, `profiles`, `projects`, `unit_types`, `posts`, `promos`, `banners`, `testimonials`, `faqs`, `careers`, `landing_pages`, `landing_page_blocks`, `site_settings`, `pipeline_stages`, `kpi_definitions`, `cs_knowledge`, `cs_settings`.

## 13. Ringkasan RLS per role

Keterangan:
- **S**: semua baris
- **M**: miliknya sendiri
- **T**: milik anggota timnya
- **P**: proyek yang ditugaskan
- **Pub**: hanya yang terbit atau aktif
- **R**: baca
- **W**: tulis (insert/update)
- **-**: ditolak

| Data | anon (publik) | owner | admin | marketing_manager | marketing | site_manager | site_supervisor | finance |
|---|---|---|---|---|---|---|---|---|
| Proyek, tipe unit, media, fasilitas, tempat terdekat | R Pub | RW S | RW S | R S | R S | R S | R P | R S |
| Units | R Pub (kolom publik, termasuk status) | RW S | RW S | R S, W status lewat fungsi booking | R S, W status lewat fungsi booking | R S | R P | R S |
| Konten CMS (posts, promos, banners, testimonials, faqs, careers, seo_meta) | R Pub | RW S | RW S | - | - | - | - | - |
| `site_settings` | R `is_public` | RW S | RW S | R | R | R | R | R |
| `job_applications` | W insert saja (lewat server action) | R S | RW S | - | - | - | - | - |
| Leads, aktivitas, riwayat tahap, appointments, tasks | - (insert hanya lewat server action/webhook dengan service role) | RW S | RW S | RW T | RW M | - | - | R S (lead tahap booking_fee ke atas) |
| Deals | - | RW S | RW S | RW T | RW M | - | - | R S |
| `lead_documents` | - | R S | RW S | R T | RW M | - | - | R S |
| Kampanye, biaya iklan, landing pages | R Pub (landing page terbit) | RW S | RW S | R S | R S | - | - | R S |
| `form_submissions`, `utm_touchpoints` | - | R S | R S | R T (lewat lead) | R M (lewat lead) | - | - | - |
| Meta outbox dan webhook | - | R S | RW S (kirim ulang) | - | - | - | - | - |
| `work_items` | - | R S | RW S | - | - | RW P | R P | - |
| Laporan harian, item, foto, material | - | R S | R S | - | - | R P, W review | RW M (status draft/dikembalikan) di P | - |
| `site_issues` | - | R S | R S | - | - | RW P | RW P | - |
| `construction_updates` | R Pub | RW S | RW S | - | - | RW P | - | - |
| `attendance_records` | - | R S | R S | R T | RW M (lewat RPC) | R T | RW M (lewat RPC) | R semua |
| `work_locations` | - | RW S | RW S | R | R | R | R | - |
| `marketing_activities` | - | R S | R S | R T | RW M | - | - | - |
| KPI definisi dan target | - | RW S | RW S | R S, W target timnya | R M | R S, W target timnya | R M | - |
| `kpi_scores` | - | R S | R S | R T | R M | R T | R M | - |
| `chat_sessions`, `chat_messages` | RW M (sesi anonim sendiri) | R S | R S | RW yang ditugaskan dan antrean | RW yang ditugaskan dan antrean | - | - | - |
| `cs_knowledge`, `cs_settings` | - | RW S | RW S | - | - | - | - | - |
| Profil, role, tim, penugasan | - | RW S | RW S | R timnya | R M | R P | R M | R M |
| `notifications`, `push_subscriptions` | - | RW M | RW M | RW M | RW M | RW M | RW M | RW M |
| `audit_log` | - | R S | R S | - | - | - | - | - |
| `pdp_requests` | - | RW S | RW S | - | - | - | - | - |

Semua role staf mensyaratkan `is_active = true`. Penulisan yang melibatkan beberapa tabel (booking unit, upsert lead, persetujuan laporan) lewat fungsi `security definer` yang memeriksa role di dalamnya, bukan lewat policy tulis langsung.

## 14. Storage

| Bucket | Publik | Isi | Batas | Policy |
|---|---|---|---|---|
| `public-assets` | Ya | Foto proyek, berita, promo, banner, logo | 2 MB, gambar | Tulis: owner, admin |
| `site-reports` | Tidak | Foto laporan lapangan | 1 MB, gambar | Tulis: pembuat laporan di folder `user_id`-nya. Baca: P dan owner/admin |
| `attendance-photos` | Tidak | Selfie absensi `<user>/<tanggal WIB>/<jenis>-<uuid>` | 200 KB, WebP dan JPEG | Tulis: karyawan wajib absen di foldernya sendiri. Baca: pemilik, owner/admin, manajer timnya |
| `work-attachments` | Tidak | Lampiran rencana dan hasil kerja `<user>/<tanggal WIB>/<uuid>.<ext>` | 2 MB, WebP, JPEG, PDF, DOCX, XLSX (foto dikompres ke 300 KB, server menolak foto di atas 400 KB) | Tulis: karyawan wajib absen di foldernya sendiri. Baca: pemilik, owner/admin, manajer timnya |
| `customer-docs` | Tidak | KTP, slip gaji, dsb | 2 MB, gambar dan PDF | Tulis dan baca mengikuti RLS `leads` |
| `job-applications` | Tidak | CV pelamar | 2 MB, PDF | Tulis: server action. Baca: owner, admin |
| `avatars` | Tidak | Foto profil staf | 256 KB, gambar | Tulis: user sendiri. Baca: staf |

Batas ukuran di atas adalah batas keras server. Target kompresi client lebih kecil (CLAUDE.md bagian 8).

## 15. Fungsi dan job database

| Nama | Jenis | Fungsi |
|---|---|---|
| `custom_access_token_hook` | Auth hook | Menyuntikkan `app_role`, `team_id`, `is_active` |
| `normalize_phone` | Trigger | Nomor HP ke E.164 |
| `set_updated_at` | Trigger | `updated_at` |
| `audit_row` | Trigger | Menulis `audit_log` |
| `upsert_lead` | RPC security definer | Dedup nomor, gabung riwayat, round-robin, outbox Lead |
| `assign_lead_round_robin` | Fungsi | Memilih marketing berikutnya per proyek atau global |
| `record_stage_change`, `enqueue_conversion_event` | Trigger | Riwayat tahap dan outbox Conversion Leads |
| `hold_unit`, `book_unit`, `release_unit` | RPC | Status unit dengan penguncian baris |
| `expire_unit_holds` | pg_cron 5 menit | Hold lewat batas kembali ke tersedia |
| `claim_outbox_batch` | RPC | Ambil batch outbox dengan `skip locked` |
| `compute_kpi_scores` | pg_cron harian | Hitung skor KPI periode berjalan |
| `rate_limit_hit` | RPC | Penghitung rate limit |
| `match_cs_knowledge` | RPC | Pencarian vektor knowledge base |

## Pengenal wajah

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `face_templates` | `user_id` (pk), `template` (AES-256-GCM, kunci `face_template_key` di Supabase Vault), `model`, `photo_path`, `consent_at` | tidak pernah dibaca client (policy `false`), ditulis server, terhapus saat akun nonaktif (trigger `forget_face_on_deactivate`). Owner melihat siapa yang terdaftar lewat `face_enrolled_users()` |
| `face_checks` | `user_id`, `photo_path`, `purpose` (daftar, absen), `score`, `matched`, `reason` | hanya ditulis server. Trigger `require_face_match` di `attendance_records` menolak clock in dan clock out dari akun karyawan tanpa cek `absen` yang cocok dalam 30 menit, dan menyimpan skornya di `clock_in_face_score`/`clock_out_face_score`. Dimatikan lewat `face_settings.required` |
| `attendance_exceptions.cause` | `di_luar_lokasi` atau `wajah_tidak_cocok` | ditandai server hanya kalau ada cek wajah gagal untuk foto itu |

## Penghapusan data uji coba

`private.purge_trial_data(batas timestamptz)` menghapus data operasional sebelum batas (absensi, pengajuan, koreksi, laporan harian, tugas dan cap persetujuan terkait, notifikasi, lead beserta aktivitas dan riwayat form, chat Jaka) beserta jejaknya di `audit_log`. Hanya bisa dijalankan pemilik database. Dipanggil sekali oleh migrasi `20261204000600` dengan batas 1 Desember 2026 00.00 WIB, tanggal efektif platform (keputusan owner, 4 Desember 2026). File foto absen dan lampiran sebelum batas dihapus lewat workflow manual `purge-trial-files.yml` (Storage API).

## Agenda CRM

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `lead_appointments` | `lead_id`, `kind lead_appointment_kind` (survei, pertemuan), `starts_at`, `location`, `note`, `status lead_appointment_status`, `outcome`, `assigned_to`, `client_id` (idempotensi), `completed_at`, `reminded_at` | dibaca mengikuti akses lead, ditulis server. `crm_agenda_sweep` (pg_cron tiap 5 menit) mengirim pengingat `janji_temu_pengingat` 60 menit sebelumnya |
| `lead_tasks` | `lead_id`, `title` (3 sampai 160 karakter), `due_at`, `done_at`, `assigned_to`, `client_id`, `reminded_at` | dibaca mengikuti akses lead, ditulis server. Pengingat `tugas_jatuh_tempo` saat tenggat lewat |

## Stok dan hold unit

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `units` (tambahan) | `cluster`, `position unit_position` (standar, hook, depan_taman), `excess_land_area`, `hold_lead_id`, `hold_note` | hold hanya lewat `hold_unit` (kunci baris, batas per orang) dan `release_unit_hold` (penahan atau manajer). `release_expired_holds` (pg_cron tiap 5 menit) mengembalikan unit ke tersedia dan memberi tahu penahan |
| `price_lists` | `project_id`, `version` (urut per proyek), `name`, `effective_at`, `hook_surcharge`, `garden_surcharge`, `excess_land_price` per m2, `status` (draf, menunggu, disetujui, ditolak, berlaku, diganti, dibatalkan), `submitted_by`, `decided_by`, `applied_at` | dibaca tim penjualan, finance, dan penyetuju; ditulis lewat `save_price_list`, `submit_price_list`, `cancel_price_list`, `decide_price_list` (persetujuan `daftar_harga`); terjadwal diterapkan `apply_due_price_lists` (pg_cron tiap 5 menit) |
| `price_list_items` | `price_list_id`, `unit_type_id`, `base_price` | harga dasar per tipe; menjadi `unit_types.price_from` saat berlaku |
| `price_list_overrides` | `price_list_id`, `unit_id`, `price` | harga khusus per kavling |
| `unit_price_history` | `unit_id`, `old_price`, `new_price`, `price_list_id` (kosong berarti diubah manual), `changed_by`, `changed_at` | diisi trigger setiap harga unit berubah |
| `unit_settings` | `hold_hours` (1 sampai 168), `max_holds_per_person` (1 sampai 20) | satu baris, dibaca staf, diubah owner |
### Data karyawan (HR)

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `employee_profiles` | `user_id` (PK), `nip` (otomatis `PREFIX-TAHUN-NOMOR`, tidak bisa diubah), `employment_status` (tetap, kontrak, percobaan, harian, magang), `joined_on`, `ends_on`, `work_location_id`, `manager_id`, `card_token` (token QR kartu, hanya diganti `reissue_employee_card` oleh HR), `card_issued_at`, `rfid_uid` (heksadesimal 8 sampai 20 karakter, unik), `updated_by` | dibuat trigger saat akun mendapat role karyawan (bukan CMS dan agen); `ends_on` wajib untuk kontrak, percobaan, magang dan kosong untuk tetap; dibaca pemilik, HR, dan keuangan, diubah HR; pengingat `employment_end_reminders` (pg_cron harian) ke owner dan manajer HR; kartu diverifikasi publik lewat `verify_employee_card` (nama, NIP, status aktif, jabatan utama dari `private.primary_position`), foto kartu hanya lewat `employee_card_avatar` (service role) |
| `employee_personal` | `user_id` (PK), tempat dan tanggal lahir, jenis kelamin, status perkawinan, alamat KTP dan domisili, kontak darurat (HP E.164), pendidikan terakhir | dibaca dan diubah pemilik atau HR |
| `employee_family` | `user_id`, `full_name`, `relation` (pasangan, anak, ayah, ibu, saudara), `birth_date`, `is_dependent` | dibaca dan diubah pemilik atau HR |
| `employee_sensitive` | `user_id` (PK), `nik` (16 angka), `npwp`, rekening bank, `bpjs_kesehatan`, `bpjs_ketenagakerjaan` | hanya pemilik, owner, dan keuangan (`private.sees_sensitive`) |
| `employee_documents` | `user_id`, `kind` (KTP, KK, NPWP, ijazah, kontrak kerja, kartu BPJS, SIM, sertifikat, dan lainnya), `note`, `document_number`, `issued_on`, `expires_on`, `path` (bucket privat `employee-documents`, folder per karyawan), `mime_type`, `size_bytes`, `deleted_at` | dibaca dan dikelola pemilik atau HR lewat `add_employee_document`, `update_employee_document`, `remove_employee_document` (hapus lunak); pengingat `employee_document_reminders` (pg_cron harian) ke karyawan, owner, dan manajer HR sebelum masa berlaku habis |
| `hr_settings` | `nip_prefix`, `contract_reminder_days` | satu baris, dibaca staf, diubah owner |

## Agen dan broker

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `agent_settings` | `enabled` (bawaan `false`), `claim_days` (1 sampai 180, bawaan 30) | satu baris, dibaca owner, manajer marketing, keuangan, diubah owner. `agent_portal_enabled()` dibaca proxy untuk menutup portal agen (404) saat nonaktif |
| `agents` | `code` (AGN-0001 otomatis), `kind agent_kind` (perorangan, kantor), `name`, `office_name`, `phone` (E.164), `email`, `address`, `user_id` (akun agen), `is_active`, `agreement_number`, `agreement_start`, `agreement_end`, `agreement_path` (bucket privat `agent-documents`), `note` | HP dan email unik selama belum dihapus. Dibaca owner, manajer marketing, keuangan, atau agen sendiri. Ditulis owner |
| `agent_finance` | `nik`, `npwp`, `bank_name`, `account_number`, `account_name` | satu baris per agen, dibaca owner, keuangan, atau agen sendiri |

Role `agen` adalah role luar seperti `cms` (`private.is_external_role`): tidak bisa digabung dengan role lain, tidak dihitung staf (`private.is_staff`), tidak bisa menjadi role jabatan, dan tidak tampil di daftar karyawan.
| `agent_claims` | `agent_id`, `lead_id`, `status agent_claim_status` (aktif, closing, kedaluwarsa, dibatalkan), `expires_at`, `reminded_at`, `closed_at`, `cancel_reason`, `note` | satu klaim terbuka per lead. Dibuat hanya lewat `agent_register_claim` (lead baru sumber `agen`, `leads.agent_id`). Dibaca owner, manajer marketing, keuangan, atau agen pemilik. Diubah lewat `extend_agent_claim`, `cancel_agent_claim`, trigger `sync_agent_claim` (tahap lead), dan `expire_agent_claims` (pg_cron) |

Agen membaca konsumennya lewat `my_agent_claims()` dan unit siap jual lewat `agent_available_units()`, tanpa akses langsung ke tabel `leads` dan `units`.
| `agent_commission_schemes` | `project_id` dan `unit_type_id` (kosong berarti semua), `basis commission_basis` (persen, nominal), `rate`, `amount`, `booking_share`, `is_active` | satu skema aktif per proyek dan tipe. Dibaca owner, keuangan, manajer marketing, dan agen. Diubah owner |
| `agent_commissions` | `claim_id` (unik), `agent_id`, `lead_id`, `scheme_id`, `status commission_status` (perlu_harga, berjalan, selesai, batal), `sale_price`, `unit_code`, `gross` | dibuat trigger `commission_from_claim` saat klaim closing. Dihitung lewat `price_agent_commission` (owner, keuangan) |
| `agent_commission_payouts` | `stage commission_stage` (booking, akad), `share`, `gross`, `pph_rate`, `pph`, `net`, `status payout_status` (menunggu, siap, disetujui, dibayar, batal), `paid_on`, `transfer_ref`, `proof_path` | satu per termin. Disetujui lewat `approve_commission_payout` (owner), dibayar lewat `pay_commission_payout` (owner, keuangan, bukti wajib di folder agen). Termin akad siap lewat trigger `commission_akad_ready` |

`agent_settings` juga menyimpan tarif PPh komisi: `pph_individual_rate`, `pph_individual_no_npwp_rate`, `pph_company_rate`, `pph_company_no_npwp_rate`.
## Referral konsumen

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `referral_settings` | `enabled` (bawaan `false`), `reward_amount`, `terms` | satu baris, dibaca staf, diubah owner |
| `referral_codes` | `code` (KIS + 5 karakter, unik), `holder_name`, `holder_phone`, `lead_id`, `is_active` | satu kode aktif per nomor HP. Dibuat lewat `create_referral_code` (owner, manajer marketing, marketing) |
| `referral_rewards` | `code_id`, `lead_id` (unik), `amount`, `status payout_status`, `paid_on`, `transfer_ref`, `proof_path` | dibuat saat kode ditautkan (`attach_referral_from_form` dari form website, `attach_referral_code` dari detail lead). Siap saat akad (trigger `referral_reward_stage`), disetujui lewat `approve_referral_reward`, dibayar lewat `pay_referral_reward` |

`leads.referral_code_id` menandai lead dari referral. `referral_lead_names()` memberi nama lead referral ke owner, manajer marketing, dan keuangan.

## Gabung lead

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `lead_merges` | `primary_id`, `merged_id` (unik), `merged_by`, `snapshot` (data lead lama) | dibuat lewat `merge_leads` (owner, manajer marketing): aktivitas, janji temu, tugas, jejak UTM, kiriman form, dan klaim agen pindah ke lead utama, data kosong diisi, tag digabung, lead lama ditandai `merged_into_id`. Saran duplikat lewat `lead_duplicates` (email atau nama sama) |

## Booking unit

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `deals` | `code` (BK-YYYYMM-0001), `lead_id`, `unit_id`, `project_id`, `marketing_id`, `list_price`, `discount`, `final_price`, `payment_method`, `booking_fee`, `booking_fee_status` (menunggu_bukti, menunggu_verifikasi, terverifikasi, ditolak), `booking_due_at`, `booking_proof_path` (bucket privat `sales-documents`), `status deal_status` (booking, spr, ppjb, akad, serah_terima, batal) | satu booking terbuka per unit. Dibuat lewat `book_unit` (kunci baris unit, unit jadi booking, lead jadi booking fee). Bukti lewat `submit_booking_proof`, verifikasi lewat `verify_booking_fee` (keuangan), batal lewat `cancel_booking` (manajer, sebelum terverifikasi) dan `expire_unpaid_bookings` (pg_cron tiap 15 menit). Daftar lewat `deal_list` sesuai peran |

`unit_settings` juga menyimpan `booking_fee` dan `booking_proof_hours` (diatur owner).

## SPR

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `deal_buyers` | `deal_id` (PK), `full_name`, `nik` (16 angka), `birth_place`, `birth_date`, `address`, `occupation`, `phone` (E.164 dari lead), `email` | satu baris per booking, mengikuti akses booking. Diisi lewat `request_spr` |
| `spr_requests` | `deal_id`, `requested_by`, `status request_status`, `decided_by`, `decided_at`, `decision_note` | satu pengajuan terbuka per booking. Dokumen persetujuan jenis `spr` (rantai bawaan: atasan marketing, Direktur Utama bisa memutuskan langsung). Diputuskan lewat `decide_spr` (server, setelah tanda tangan sidik jari, wajah, atau password) |
| `sales_settings` | `spr_terms` | satu baris, dibaca staf, diubah owner. SPR tidak bisa diajukan sebelum syarat diisi |

`deals` juga menyimpan `spr_status` (draf, menunggu_persetujuan, ditolak, disetujui, ditandatangani), `spr_number` (SPR/KIS/YYYY/MM/0001, dibuat saat disetujui), `spr_signed_path`, `spr_meterai_serial`, `spr_signed_at`, `spr_signed_by` (jalur e-Meterai manual lewat `record_spr_signed`).
## Jadwal bayar konsumen

| Tabel | Kolom utama | Index dan constraint |
|---|---|---|
| `payment_schedules` | `deal_id`, `seq`, `kind schedule_kind` (booking_fee, uang_muka, angsuran, pelunasan, pencairan_kpr), `label`, `amount`, `due_date` (kosong untuk pencairan KPR), `paid_amount`, `status installment_status` | dibuat lewat `create_payment_schedule` setelah SPR disetujui, sesuai cara bayar dan aturan owner (`sales_settings.dp_min_percent`, `cash_keras_days`, `max_cash_bertahap_months`, `max_inhouse_months`). Terkunci setelah ada pembayaran. Pengingat jatuh tempo lewat `payment_due_reminders` (pg_cron harian) |
| `customer_payments` | `schedule_id`, `deal_id`, `amount`, `paid_on`, `proof_path` (bucket `sales-documents`), `status customer_payment_status`, `reject_reason`, `verified_by` | dikirim lewat `submit_customer_payment` (tidak melebihi sisa tagihan), diverifikasi lewat `verify_customer_payment` (keuangan), yang menambah `paid_amount` dan status tagihan |
| `customer_documents` | `lead_id`, `kind customer_document_kind` (ktp, ktp_pasangan, kk, surat_nikah, npwp, slip_gaji, sk_kerja, rekening_koran, izin_usaha, lainnya), `note`, `path` (bucket privat `customer-documents`, folder per lead), `mime_type`, `size_bytes`, `status customer_document_status` (menunggu_cek, valid, ditolak), `review_note`, `reviewed_by`, `deleted_at` | diunggah lewat route `/portal/crm/berkas` lalu `add_customer_document` (pemilik lead atau manajer), diperiksa lewat `review_customer_document` (manajer marketing atau keuangan, penolakan memberi notifikasi), dihapus lunak lewat `remove_customer_document`. Dibuka lewat signed URL 60 detik. Ikut pindah saat lead digabung. Berkas wajib per cara bayar di `REQUIRED_CUSTOMER_DOCUMENTS` |
| `kpr_banks` | `name` (unik), `branch`, `contact_name`, `contact_phone` (E.164), `is_active` | bank mitra KPR, diisi owner dari menu KPR |
| `kpr_applications` | `deal_id`, `bank_id`, `officer_id`, `requested_amount`, `tenor_months`, `stage kpr_stage` (berkas, slik, appraisal, sp3k, akad_kredit, pencairan, selesai, ditolak, batal), `approved_amount`, `sp3k_number`, `sp3k_date`, `sp3k_valid_until`, `akad_date`, `reject_reason` | satu pengajuan aktif per booking dan bank. Dibuat lewat `kpr_create` (booking KPR dengan booking fee diterima), tahap maju satu per satu lewat `kpr_advance` (KPR officer atau manajer). Akad di satu bank membatalkan pengajuan bank lain. Setiap tahap memberi notifikasi `kpr_tahap` ke marketing dan officer |
| `kpr_events` | `application_id`, `stage`, `note`, `created_by` | riwayat tahap |
| `kpr_disbursements` | `application_id`, `deal_id`, `kind kpr_disbursement_kind` (termin, retensi), `label`, `amount`, `disbursed_on`, `payment_id` | dicatat keuangan lewat `kpr_disburse`: membuat `customer_payments` diterima (tanpa file bukti) pada tagihan `pencairan_kpr`, tidak melebihi plafon SP3K dan sisa tagihan. Pengajuan pindah ke pencairan, lalu selesai saat plafon atau tagihan lunas |
| `ppjb_requests` | `deal_id`, `requested_by`, `status request_status`, `decided_by`, `decision_note` | satu pengajuan menunggu per booking. Dibuat lewat `request_ppjb` (SPR bermeterai, jadwal bayar ada, isi PPJB dan penandatangan sudah diisi owner), diputuskan lewat `decide_ppjb` (rantai persetujuan `ppjb`, cap digital terverifikasi). Disetujui: `deals.ppjb_status` disetujui, `deals.status` ppjb, nomor `PPJB/KIS/YYYY/MM/NNNN`. Versi bertanda tangan lewat `record_ppjb_signed` (PDF `ppjb-` di bucket `sales-documents`, nomor seri e-Meterai). Isi PPJB di `sales_settings.ppjb_terms`, `ppjb_signer_name`, `ppjb_signer_title` |
| `deals` (akad dan serah terima) | `akad_date`, `ajb_number`, `ajb_date`, `ppat_name`, `ajb_path`, `handover_date`, `bast_number`, `bast_keys`, `bast_meter_electric`, `bast_meter_water`, `bast_note`, `bast_signed_path` | `record_akad` (owner, manajer marketing, keuangan): PPJB bermeterai, semua tagihan selain pencairan KPR lunas, KPR wajib sudah akad kredit. Booking menjadi akad, unit terjual, lead tahap akad (komisi agen dan hadiah referral ikut berjalan). `record_handover` (owner, manajer marketing) membuat nomor `BAST/KIS/YYYY/MM/NNNN` dan booking menjadi serah terima. `record_bast_signed` menyimpan PDF BAST bertanda tangan |
| `cancellation_requests` | `deal_id`, `reason`, `stage`, `paid_total`, `forfeit`, `penalty`, `refund_amount`, `status request_status`, `decided_by`, `refund_paid_on`, `refund_proof_path` | satu pengajuan menunggu per booking. `request_cancellation` (booking fee diterima, tahap booking, SPR, atau PPJB) menghitung refund dari booking fee ditambah pembayaran diterima, dikurangi booking fee hangus dan penalti per tahap dari `sales_settings.cancel_*` (diisi owner). Diputuskan lewat `decide_cancellation` (rantai persetujuan `pembatalan`): booking batal lewat `release_booking`, unit tersedia, pengajuan KPR terbuka dibatalkan. Refund dicatat keuangan lewat `record_refund` dengan bukti di `sales-documents` |
| `transfer_requests` | `deal_id`, `old_unit_id`, `new_unit_id`, `reason`, `credit_amount`, `new_list_price`, `discount`, `status`, `new_deal_id` | `request_unit_transfer` (booking fee diterima, belum akad, unit tujuan tersedia, uang masuk tidak melebihi harga tujuan). Diputuskan lewat `decide_unit_transfer` (rantai persetujuan `pindah_unit`): booking lama batal dengan alasan pindah unit, unit lama tersedia, booking baru dibuat di unit tujuan dengan booking fee diterima sebesar uang yang sudah masuk, data pembeli disalin. SPR dan PPJB dibuat ulang untuk booking baru, dokumen lama tetap sah sebagai riwayat booking lama |
| `sales_promos` | `name`, `kind` (nominal atau persen), `amount`, `percent`, `project_id` (kosong berarti semua proyek), `starts_on`, `ends_on`, `is_active` | Dibuat dan diubah owner di CRM, Promo. Dibaca tim penjualan dan keuangan. Promo yang aktif dan dalam periode bisa dipilih marketing saat mengajukan diskon, langsung berlaku tanpa persetujuan, sekali per booking |
| `discount_requests` | `deal_id`, `promo_id`, `amount`, `reason`, `status`, `auto_approved`, `decided_by`, `decision_note` | `request_discount` hanya selama booking belum punya SPR disetujui dan jadwal bayar. Diskon khusus wajib alasan, langsung berlaku kalau total diskon booking masih di dalam batas peran pengaju (`sales_settings.discount_max_marketing` dan `discount_max_manager` dalam persen, owner tanpa batas), selebihnya lewat rantai persetujuan `diskon` dan `decide_discount`. Diskon yang berlaku menambah `deals.discount` dan menurunkan `final_price`. Satu pengajuan menunggu per booking |
| `buyer_transfer_requests` | `deal_id`, `old_buyer` (salinan data pembeli lama), data pembeli baru (`full_name`, `nik`, `address`, `phone`, dan lainnya), `reason`, `fee_amount`, `fee_proof_path`, `old_documents`, `status` | `request_buyer_transfer` hanya setelah SPR disetujui dan sebelum akad, tanpa pengajuan PPJB, pembatalan, atau pindah unit yang menunggu. Biaya dari `sales_settings.name_transfer_fee` (diisi owner, boleh 0) wajib ada bukti transfernya. Diputuskan lewat `decide_buyer_transfer` (rantai `alih_nama`): `deal_buyers` diganti, booking kembali ke tahap SPR (nomor dan berkas SPR dan PPJB dikosongkan, disalin ke `old_documents`), berkas konsumen lama ditandai perlu diganti. Pengajuan SPR dan PPJB lama diberi `superseded_at`, `superseded_number`, dan `superseded_content` (isi dokumen saat diganti), sehingga halaman verifikasi tetap mencocokkan cap lama dan menandainya sudah diganti |
| `sales_offers` | `number` (PNW/KIS/tahun/bulan/urut), `lead_id`, `unit_id`, `payment_method`, `list_price`, `promo_id`, `promo_name`, `discount`, `final_price`, `booking_fee`, `down_payment`, `months`, `kpr_tenor_years`, `kpr_rate_percent`, `monthly_estimate`, `schedule` (rincian bayar), `note`, `valid_until` | Simulasi dihitung `src/features/sales/utils/offer.ts` dari harga unit, promo aktif, booking fee (`unit_settings`), dan aturan bayar (`sales_settings`), lalu disimpan lewat `create_sales_offer` yang memeriksa ulang akses lead, unit tersedia, harga, promo, uang muka minimal, batas bulan, dan jumlah rincian sama dengan harga akhir. Berlaku 14 hari atau sampai promo berakhir. Lead naik ke negosiasi dan penawaran tercatat di riwayat. Dibaca sesuai akses lead, PDF dibuat di browser |
| `consumer_analyses` | `number` (AK/KIS/tahun/bulan/urut), `lead_id`, `unit_id`, `price`, data diri (`full_name`, `nik`, `birth_date`, `marital_status`, `dependents`, `address`), pekerjaan (`employment_type`, `employer`, `job_title`, `work_years`), penghasilan dan pengeluaran per bulan, `dp_capacity`, `kpr_tenor_years`, `kpr_rate_percent`, `kpr_installment`, `total_income`, `current_ratio`, `kpr_ratio`, `max_ratio`, `max_installment`, `recommendation`, `reasons`, `conclusion`, `status` | Hasil analisa dihitung `src/features/sales/utils/analysis.ts` dan disimpan lewat `request_consumer_analysis`: harga diambil dari unit kalau dipilih, total penghasilan, rasio, dan batas cicilan dihitung ulang database dengan batas `sales_settings.analysis_max_ratio`. Satu analisa menunggu per lead. Persetujuan berantai lewat `approval_advance` (atasan pengaju, lalu Direktur Utama), diputuskan `decide_consumer_analysis` dengan cap yang bisa diverifikasi. Dibaca sesuai akses lead dan oleh penyetuju, PDF dibuat di browser |
| `sales_commission_schemes` | `role sales_commission_role` (marketing, manajer), `project_id`, `unit_type_id`, `basis` (persen, nominal), `rate`, `amount`, `first_share` (porsi termin uang muka), `first_trigger_percent` (batas pembayaran konsumen dari harga akhir), `is_active`, `note` | Satu skema aktif per penerima, proyek, dan tipe. Diatur owner. Skema paling spesifik (tipe, lalu proyek, lalu semua proyek) dipakai |
| `sales_commissions` | `deal_id`, `role`, `user_id`, `scheme_id`, `status commission_status`, `base_price`, `gross`, `first_trigger_percent`, `scheme_label` | Dibuat `private.create_sales_commissions` saat booking pindah dari tahap booking (SPR disetujui): marketing booking dan ketua timnya (`teams.leader_id`). Dihitung dari harga akhir. Tanpa skema berstatus perlu_harga dan dihitung otomatis saat skema ditambahkan. Booking batal membatalkan termin yang belum dibayar. Dibaca owner, direksi, keuangan, pemilik, dan manajer timnya. Nama penerima lewat `sales_commission_people` |
| `sales_commission_payouts` | `commission_id`, `stage sales_commission_stage` (uang_muka, akad), `share`, `amount`, `status payout_status`, `approved_by`, `paid_on`, `transfer_ref`, `proof_path` (bucket `sales-documents`, `<deal>/komisi-*`) | Termin uang muka siap saat jumlah `payment_schedules.paid_amount` mencapai batas skema, termin akad siap saat booking akad. Disetujui owner (`approve_sales_commission_payout`), ditransfer keuangan dengan bukti (`pay_sales_commission_payout`), notifikasi ke penerima di setiap langkah. Sumber komisi untuk modul penggajian |
| `marketing_spends` | `month` (tanggal 1), `project_id` (kosong: semua proyek), `source lead_source_kind` (kosong: biaya umum), `amount`, `note`, `is_auto` (diisi integrasi Meta), `deleted_at` | Biaya pemasaran per bulan, satu baris per bulan, proyek, dan sumber. Dicatat owner atau manajer marketing, dihapus lewat `delete_marketing_spend`. Dasar biaya per lead dan biaya per pembeli di `crm_report`. Fungsi `crm_report` (funnel, sumber, respons, kecepatan terjual, alasan batal) dan `crm_sales_report` (penjualan sejak SPR disetujui dengan uang diterima) mengikuti cakupan lead per role lewat `private.report_sees_lead` |
| `meta_event_outbox` | `event_name`, `event_id` (unik, sama dengan Pixel), `event_time`, `action_source` (website, chat, system_generated), `lead_id`, `payload jsonb` (event siap kirim, data pribadi ter-hash), `status` (menunggu, terkirim, gagal), `attempts`, `next_attempt_at`, `last_error`, `response`, `sent_at` | Dibaca owner dan manajer marketing. Ditulis server saja. Worker `meta_outbox_claim` dan `meta_outbox_finish` (service role), kirim ulang `retry_meta_event`. Terkirim dihapus setelah 30 hari, gagal setelah 90 hari. Alamat worker di `private.app_config`, kunci di Vault `meta_worker_secret`. Trigger `meta_crm_stage_event` di `leads` menambah event Conversion Leads setiap tahap berubah selama penanda `meta_capi_enabled` ada (diisi `meta_outbox_claim`, dihapus `meta_capi_disable`) |
| `meta_leadgen_events` | `leadgen_id` (unik), `form_id`, `page_id`, `ad_id`, `meta_created_at`, `status` (menunggu, selesai, gagal), `attempts`, `next_attempt_at`, `last_error`, `lead_id`, `processed_at` | Antrean webhook Lead Ads. Diisi `meta_leadgen_receive`, diproses `meta_leadgen_claim`, `ingest_meta_lead` (lewat `upsert_lead`, sumber `meta_lead_ads`), `meta_leadgen_fail` (service role). Dibaca owner dan manajer marketing, ambil ulang `retry_meta_leadgen`. Selesai dihapus setelah 90 hari, gagal setelah 180 hari |
| `meta_campaigns` | `campaign_id` PK, `name`, `project_id` | Kampanye iklan Meta dari sinkron biaya. Proyek diatur `set_meta_campaign_project` (owner dan manajer marketing). Dibaca owner, direksi, dan manajer marketing |
| `meta_campaign_spends` | `month`, `campaign_id` (PK bersama), `spend`, `impressions`, `clicks`, `meta_leads`, `synced_at` | Biaya per kampanye per bulan dari Marketing API (`meta_spend_apply`, service role). Totalnya per proyek masuk `marketing_spends` otomatis lewat `private.meta_spend_rollup`. Laporan `meta_campaign_report` |
| `meta_lead_forms` | `form_id` PK, `name`, `page_id`, `project_id` | Form Lead Ads yang pernah mengirim lead. Nama diambil sekali dari Graph. Proyek diatur lewat `set_meta_form_project` (owner dan manajer marketing) dan dipakai lead berikutnya dari form itu |
| `transfer_requests` | `deal_id`, `old_unit_id`, `new_unit_id`, `reason`, `credit_amount`, `new_list_price`, `discount`, `status`, `new_deal_id` | `request_unit_transfer` (booking fee diterima, belum akad, unit tujuan tersedia, uang masuk tidak melebihi harga tujuan). Diputuskan lewat `decide_unit_transfer` (rantai persetujuan `pindah_unit`): booking lama batal dengan alasan pindah unit, unit lama tersedia, booking baru dibuat di unit tujuan dengan booking fee diterima sebesar uang yang sudah masuk, data pembeli disalin. SPR dan PPJB dibuat ulang untuk booking baru, dokumen lama tetap sah sebagai riwayat booking lama |
