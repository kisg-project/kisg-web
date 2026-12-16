# Integrasi Meta

Aturan dan keputusan owner ada di [fitur/meta.md](fitur/meta.md). File ini menjelaskan cara kerjanya.

## Persetujuan cookie
- `ConsentBanner` (strip bawah) tampil di website selama cookie `kis_consent` belum ada. Nilai `terima` atau `tolak`, berlaku 6 bulan, `SameSite=Lax`.
- Tautan "Pengaturan cookie" di footer membuka strip lagi (event browser `kis:atur-cookie`).
- Tanpa `terima`, Pixel tidak dimuat dan server tidak mengantrekan event website (Lead, PageView, ViewContent, Contact, Schedule).

## Event website
| Event | Pemicu | event_id |
|---|---|---|
| PageView | Setiap halaman website dibuka | UUID dari browser |
| ViewContent | Detail proyek `/proyek/[slug]`, `content_ids` berisi slug | UUID dari browser |
| Contact | Klik tautan `wa.me` di mana pun | UUID dari browser |
| Lead | Form minat, kontak, dan brosur berhasil dikirim (buku tamu tidak) | UUID dari form, dikirim ke server bersama isian |
| Schedule | Jaka menyerahkan percakapan dengan alasan survei | `jadwal-survei-<sesi chat>` |

Pixel (`fbq('track', nama, data, { eventID })`) dan Conversions API memakai event_id yang sama supaya Meta menghapus duplikat. PageView, ViewContent, dan Contact dikirim browser ke `POST /api/meta/event` (hanya URL website sendiri, rate limit 300 per jam per IP). Lead dan Schedule diantrekan langsung oleh server action form dan alat chat.

Data pengguna: `em` dan `ph` di-hash SHA-256 setelah dinormalisasi (email huruf kecil, nomor HP angka saja berawalan 62), `external_id` hash id lead, IP, user agent, `fbp` dari cookie `_fbp`, `fbc` dari cookie `_fbc` atau dibentuk dari `fbclid` di URL.

## Antrean dan worker
- Semua event masuk `meta_event_outbox` (unik per `event_id`, jadi aman diulang).
- Setelah respons, server langsung mengirim antrean (`after`). Cadangannya `pg_cron` `meta-outbox-kick` setiap menit memanggil `POST /api/cron/meta-outbox` lewat `pg_net` dengan header `x-worker-secret`. Kunci dibuat otomatis di Supabase Vault (`meta_worker_secret`), alamat worker dicatat aplikasi sendiri ke `private.app_config` saat mengirim.
- Worker mengambil maksimal 5 batch x 100 event (`meta_outbox_claim`, `for update skip locked`, sewa 5 menit), mengirim ke `{META_GRAPH_URL}/{META_GRAPH_VERSION}/{META_DATASET_ID}/events`, lalu menandai hasil (`meta_outbox_finish`).
- Gagal: dicoba lagi dengan jeda 2, 4, 8 menit dan seterusnya (maksimal 6 jam), berhenti setelah 8 kali. Event lebih dari 7 hari ditandai gagal karena Meta menolaknya. Owner dan manajer marketing bisa mengirim ulang (`retry_meta_event`).
- Baris terkirim dihapus setelah 30 hari, baris gagal setelah 90 hari.

## Lead Ads
- Webhook `GET /api/webhooks/meta/leadgen` menjawab `hub.challenge` hanya kalau `hub.mode=subscribe` dan `hub.verify_token` sama dengan `META_WEBHOOK_VERIFY_TOKEN`.
- `POST` yang sama memeriksa `X-Hub-Signature-256` (HMAC SHA-256 isi mentah dengan `META_APP_SECRET`), rate limit 600 per menit per IP, lalu menyimpan setiap perubahan `leadgen` ke `meta_leadgen_events` (unik per `leadgen_id`, jadi kiriman ulang Meta aman) dan langsung menjawab 200.
- Setelah respons, dan cadangannya worker `/api/cron/meta-outbox` tiap menit, lead diambil dari Graph (`GET /{leadgen_id}` dengan token halaman di header `Authorization`). Nama form diambil sekali lalu disimpan di `meta_lead_forms`.
- `ingest_meta_lead` memasukkan lead lewat `upsert_lead` dengan sumber `meta_lead_ads`, keterangan `Meta Lead Ads: <nama form>`, `meta_lead_id`, dan persetujuan `meta-lead-ads` (disclaimer form Meta). Nomor yang sudah ada menjadi "Lead masuk lagi", bukan lead baru. Pertanyaan tambahan form menjadi catatan lead. Jejak iklan masuk `utm_touchpoints`: `utm_source` instagram atau facebook, `utm_medium` `lead_ads`, `utm_campaign` id kampanye, `utm_content` id iklan, `utm_term` id ad set.
- Form bisa dihubungkan ke proyek (`set_meta_form_project`, owner dan manajer marketing), lead berikutnya dari form itu langsung berproyek dan ikut distribusi proyeknya.
- Gagal sementara (jaringan, token) dicoba lagi dengan jeda bertahap sampai 8 kali. Nomor HP tidak valid, form tanpa nomor, atau lead yang tidak ada di Meta langsung gagal. Lead lebih dari 90 hari tidak bisa diambil lagi dari Meta. Owner dan manajer marketing bisa mengambil ulang (`retry_meta_leadgen`).
- Baris selesai dihapus setelah 90 hari, baris gagal setelah 180 hari.

## Conversion Leads
- Trigger `meta_crm_stage_event` setelah `leads.stage` berubah (lead tidak terhapus dan tidak digabung) menulis event ke `meta_event_outbox`: `event_name` kunci tahap (`dihubungi`, `prospek`, ..., `akad`, `batal`), `action_source` `system_generated`, `custom_data` `{ event_source: "crm", lead_event_source: "KIS CRM" }`, `user_data` berisi `lead_id` dari Lead Ads kalau ada, `em` dan `ph` ter-hash, `external_id` hash id lead, `fbp`, `fbc`. `event_time` minimal 1 detik setelah lead dibuat.
- Semua jalur perubahan tahap (aksi CRM, booking, KPR, batal) ikut karena dicatat di database. Dikirim worker yang sama dalam satu menit.
- Trigger hanya mengantre selama `private.app_config.meta_capi_enabled` ada. Penanda diisi `meta_outbox_claim` saat worker berjalan dengan env Conversions API lengkap, dan dihapus `meta_capi_disable` saat worker berjalan tanpa env (antrean yang menunggu ditandai gagal).

## Halaman Sinkron Meta
`/portal/crm/meta` (menu CRM, owner dan manajer marketing, 404 selama integrasi Meta mati): jumlah menunggu, terkirim 7 hari, gagal, lead iklan 30 hari; daftar event gagal dan terbaru dengan detail dan tombol Kirim ulang; daftar lead iklan dengan alasan gagal dan tombol Ambil ulang; daftar form iklan dengan pilihan proyek. Tampilan ikut berubah langsung lewat LiveRefresh.

## Biaya iklan per kampanye
- Worker yang sama menjalankan `syncMetaSpend` paling sering sekali per 12 jam (`meta_spend_claim`; gagal dicoba lagi 1 jam kemudian lewat `meta_spend_failed`). `pg_cron` membangunkan worker saat jadwal ini jatuh tempo.
- Data diambil dari `GET act_{META_AD_ACCOUNT_ID}/insights` level kampanye (biaya, tayangan, klik, lead) untuk bulan berjalan sampai hari ini dan bulan lalu penuh, lalu disimpan `meta_spend_apply` ke `meta_campaigns` dan `meta_campaign_spends` (dibulatkan ke rupiah). Akun selain IDR ditolak.
- Total per proyek masuk `marketing_spends` sebagai baris otomatis (`is_auto`, sumber Iklan Meta, catatan "Biaya iklan Meta (otomatis)"). Kampanye tanpa proyek masuk biaya tanpa proyek. Kampanye dihubungkan ke proyek di halaman Sinkron Meta (`set_meta_campaign_project`), baris otomatis langsung dihitung ulang.
- `meta_campaign_report` (bagian Kampanye Meta di Laporan CRM dan lembar Kampanye di ekspor): biaya, tayangan, klik, lead menurut Meta, lead masuk CRM (sentuhan UTM pertama yang `utm_campaign`-nya sama dengan id atau nama kampanye), closing (SPR disetujui), biaya per lead, konversi, biaya iklan per pembeli.

## Env
| Nama | Isi |
|---|---|
| `NEXT_PUBLIC_META_PIXEL_ID` | ID Pixel. Kosong berarti Pixel tidak dimuat |
| `META_DATASET_ID` | ID dataset Conversions API. Bawaan sama dengan Pixel ID |
| `META_ACCESS_TOKEN` | Token Conversions API (server saja) |
| `META_GRAPH_VERSION` | Bawaan `v26.0` |
| `META_GRAPH_URL` | Bawaan `https://graph.facebook.com`. CI memakai tiruan `/dev/meta-graph` |
| `META_TEST_EVENT_CODE` | Opsional, untuk menguji di Events Manager |
| `META_APP_SECRET` | App Secret Meta App, untuk tanda tangan webhook |
| `META_WEBHOOK_VERIFY_TOKEN` | Token bebas (minimal 16 karakter) yang sama dengan isian di pengaturan webhook Meta App |
| `META_PAGE_ACCESS_TOKEN` | Token halaman dengan izin `leads_retrieval` |
| `META_AD_ACCOUNT_ID` | ID akun iklan (angka, boleh berawalan `act_`) |
| `META_ADS_ACCESS_TOKEN` | Opsional, token dengan izin `ads_read`. Kosong berarti memakai `META_ACCESS_TOKEN` |

Integrasi server mati selama `META_DATASET_ID` atau `META_ACCESS_TOKEN` kosong: antrean tidak diisi dan worker tidak mengirim apa pun. Webhook Lead Ads menjawab 404 selama salah satu dari `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, atau `META_PAGE_ACCESS_TOKEN` kosong.

## Uji
- Unit: `src/lib/meta/*.test.ts`, `submit-lead.test.ts`.
- Database: `supabase/tests/database/50_meta_outbox.test.sql`, `51_meta_lead_ads.test.sql`, `52_meta_crm_sync.test.sql`, `53_meta_ad_spend.test.sql`.
- E2E: `e2e/meta/meta.spec.ts`, `e2e/meta/sinkron.spec.ts`, `e2e/meta/biaya-iklan.spec.ts`, `e2e/meta/lead-ads.spec.ts` (webhook ditandatangani di test, Graph tiruan mengembalikan lead dari id-nya). Skrip Pixel diganti tiruan yang mencatat panggilan `fbq`, Graph API diganti route tiruan `/dev/meta-graph` (aktif hanya dengan `ENABLE_DEV_UI=1`). Semua konteks E2E lain memakai cookie `kis_consent=tolak` supaya strip tidak menutupi halaman.
