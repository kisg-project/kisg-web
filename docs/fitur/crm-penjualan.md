# CRM dan penjualan

## Tujuan
Setiap lead tercatat dan direspons cepat, sampai akad, serah terima, dan komisi.

## Keputusan owner
- Marketing hanya melihat lead miliknya. Manajer, supervisor, admin marketing, dan KPR officer melihat timnya dan antrean. Owner, Direktur, dan General Manager melihat semua (23 November 2026).
- 22 dan 23 November 2026: distribusi lead hybrid. Lead baru dibagi bergiliran ke marketing yang sedang clock in dan berada di jam kerjanya. Kalau proyek punya marketing terdaftar (`project_assignments`), hanya mereka yang ikut giliran. Tanpa marketing bertugas, lead masuk antrean manajer. Lead yang belum direspons sampai batas respons (`crm_settings.sla_minutes`, bawaan 30 menit, diatur owner) kembali ke antrean lewat `crm_sla_sweep` (pg_cron tiap menit). Respons pertama tercatat otomatis saat pemilik mencatat aktivitas atau mengubah tahap. Pemindahan hanya lewat `reassign_lead` oleh manajer marketing atau Direktur Utama, tercatat di `lead_assignments`. Kuota dan bobot per marketing diatur manajer di Pembagian lead (bawaan bobot 1 tanpa kuota, 4 Desember 2026).
- Konsumen dan pembayaran: 23 November 2026, tanpa payment gateway. Transfer manual, unggah bukti, dicek keuangan.
- 23 November 2026: pesan WhatsApp lewat tautan `wa.me` dengan template. WAHA dipasang setelah ada VPS (lihat [integrasi-eksternal.md](integrasi-eksternal.md)).
- 6 Desember 2026: biaya pemasaran dicatat bulanan per proyek dan sumber oleh owner atau manajer marketing, biaya Meta nanti terisi otomatis dari integrasi Meta ke tabel yang sama. Biaya per pembeli (CAC) adalah biaya pemasaran ditambah komisi tim, komisi agen, dan hadiah referral dari closing di periode itu, dibagi jumlah closing (SPR disetujui).

## Cakupan
Lead
- [x] Lead masuk dari website, brosur, dan chat Jaka (upsert per nomor HP)
- [x] Distribusi hybrid, antrean, batas respons, pindah dan bagikan, pengaturan batas respons
- [x] Halaman CRM: tab Antrean, Lead saya, Semua lead, cari, filter tahap, tambah lead
- [x] Detail lead: telepon, WhatsApp, ubah tahap, catat aktivitas, riwayat
- [x] Notifikasi lead baru ke marketing atau manajer
- [x] Kuota dan bobot per marketing, sakelar "menerima lead", libur atau cuti otomatis keluar dari giliran (`/portal/crm/distribusi`, sakelar di CRM marketing, jadwal tidak di kantor dan hari libur jadwal kerja ikut dicek di `pick_marketing`)
- [x] Gabung lead duplikat dan riwayat penggabungan
- [x] Kanban tahap: seret di desktop, menu di HP, riwayat tahap
- [x] Lead dari sumber lain: input manual, walk-in (buku tamu show unit dengan QR), Instagram, WhatsApp, referral, Meta Lead Ads, agen (QR dan poster A4 per proyek di `/portal/crm/buku-tamu`, agen lewat portal agen, webhook Meta Lead Ads mengikuti [meta.md](meta.md))
- [x] Tag, skor lead (panas, hangat, dingin), alasan batal terstandar (dialog Label lead, filter suhu dan cari tag di daftar, delapan alasan batal dengan keterangan wajib untuk Lainnya)
- [x] Template pesan WhatsApp per tahap (tautan `wa.me` berisi pesan), aktivitas tercatat otomatis saat diklik (`/portal/crm/template-wa` dikelola manajer, penanda `{nama}`, `{proyek}`, `{marketing}`)
- [x] Jadwal survei dan janji temu dengan pengingat, hasil survei (lonceng 1 jam sebelumnya, hasil selesai, tidak datang, atau batal, tercatat otomatis di riwayat lead, agenda 7 hari di halaman CRM)
- [x] Tugas follow-up dengan tenggat dan pengingat (lonceng saat jatuh tempo, tanda lewat tenggat di agenda, selesai tercatat di riwayat)
- [x] Inbox chat Jaka di CRM (lihat [chat-jaka.md](chat-jaka.md))

Analisa dan penawaran
- [x] Form Analisa Konsumen: data diri, pekerjaan, penghasilan, cicilan berjalan, rasio cicilan, kemampuan DP, rekomendasi skema, PDF, persetujuan marketing lalu manajer lalu owner (batas rasio cicilan diatur owner di aturan pembayaran, hasil analisa langsung terlihat saat mengisi, satu analisa menunggu per lead)
- [x] Simulasi pembayaran per unit (cash keras, cash bertahap, KPR, inhouse) dan penawaran PDF untuk konsumen (dialog Simulasi di stok unit dan detail lead, rincian bayar langsung terlihat, penawaran bernomor berlaku 14 hari atau sampai promo berakhir)
- [x] Diskon dan promo dengan batas per role dan persetujuan

Booking sampai akad
- [x] Booking unit dari siteplan: hold, booking fee dengan bukti transfer, penguncian unit (lihat [produk-kavling.md](produk-kavling.md))
- [x] SPR (Surat Pemesanan Rumah) PDF bermeterai dan bertanda tangan
- [x] Jadwal pembayaran otomatis sesuai metode bayar, tagihan ke konsumen (lihat [keuangan-akuntansi.md](keuangan-akuntansi.md))
- [x] PPJB PDF
- [x] Proses KPR per bank: berkas, BI checking atau SLIK, appraisal, SP3K, akad kredit, pencairan bertahap dan retensi
- [x] Berkas konsumen di bucket privat (KTP, KK, NPWP, slip gaji, rekening koran) dengan signed URL
- [x] Akad jual beli, AJB, serah terima kunci dengan BAST PDF (lihat [legal-sertifikat.md](legal-sertifikat.md))
- [x] Pembatalan: aturan refund dan penalti, persetujuan, unit kembali tersedia
- [x] Pindah unit dan alih nama pembeli dengan persetujuan dan dokumen

Komisi dan laporan
- [x] Skema komisi per proyek, tipe, dan peran (marketing internal, manajer, agen), cair bertahap sesuai pembayaran konsumen (komisi tim di menu Komisi tim: dibuat otomatis saat SPR disetujui untuk marketing dan ketua timnya, termin uang muka cair setelah pembayaran konsumen mencapai batas skema, termin akad cair saat akad, owner menyetujui, keuangan mentransfer dengan bukti; komisi agen di [agen-broker.md](agen-broker.md))
- [x] Laporan: funnel per tahap, sumber, konversi, waktu respons, CPL dan CAC, kecepatan terjual, laporan penjualan untuk keuangan (`/portal/crm/laporan` per periode dan proyek, biaya pemasaran bulanan di `/portal/crm/biaya-pemasaran`, keuangan hanya melihat penjualan)
- [ ] Conversion Leads ke Meta (lihat [meta.md](meta.md))
- [x] Ekspor PDF dan Excel (daftar lead mengikuti saringan, laporan CRM per periode dan proyek, finance hanya lembar penjualan, setiap ekspor tercatat di audit)

## Data
`leads`, `lead_activities`, `lead_assignments`, `lead_rotation`, `crm_settings`, `crm_marketing_settings` (terima lead, bobot 1 sampai 5, kuota harian), `wa_templates` (template pesan per tahap, kosong berarti semua tahap), `utm_touchpoints`, `marketing_spends` (biaya pemasaran bulanan). Kolom `leads.temperature`, `leads.tags` (maks 10), `leads.lost_reason_code` (hanya untuk lead batal, `lost_reason` menjadi keterangan). Giliran memilih marketing bertugas dengan beban hari ini dibagi bobot terkecil, lalu yang paling lama tidak menerima lead. Tabel baru (rencana): `appointments`, `tasks`, `deals`, `payment_schedules`, `lead_documents`, `kpr_applications`, `commissions`, `discount_rules`.

## Test
pgTAP `15_crm_distribution`, `18_crm_distribution_controls`, `19_crm_lead_quality`. E2E `e2e/crm/`. Skenario di [`../e2e-coverage.md`](../e2e-coverage.md) bagian CRM.

## Risiko teknis
- Booking bersamaan: diuji dengan dua browser paralel, penguncian baris di `book_unit()`.
- Realtime Supabase Free dibatasi jumlah koneksi.

## Data dari owner
- Skema komisi, aturan pembatalan dan penalti, daftar bank KPR mitra, batas diskon per role, kuota atau bobot per marketing.
