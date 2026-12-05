# Daftar tugas tersisa

Dibuat otomatis oleh `pnpm todos` dari checklist di [`docs/fitur/`](fitur/README.md). Jangan diedit langsung: centang atau tambah butir di file fiturnya, lalu jalankan `pnpm todos`. CI menolak PR kalau file ini tidak sama dengan checklist.

Total: 105 butir selesai, 291 butir tersisa (27% selesai). Urutan kerja ada di [katalog fitur](fitur/README.md#urutan-kerja).

## Ringkasan per fitur

| No  | Fitur                                                                                   | Selesai | Sisa | Progres |
| --- | --------------------------------------------------------------------------------------- | ------- | ---- | ------- |
| 1   | [Website publik](fitur/website.md)                                                      | 15      | 7    | 68%     |
| 2   | [Landing page iklan](fitur/landing-page.md)                                             | 0       | 8    | 0%      |
| 3   | [Integrasi Meta](fitur/meta.md)                                                         | 0       | 7    | 0%      |
| 4   | [Chat Jaka](fitur/chat-jaka.md)                                                         | 6       | 7    | 46%     |
| 5   | [Panel CMS](fitur/cms.md)                                                               | 6       | 13   | 32%     |
| 6   | [Akun, role, dan jabatan](fitur/akun-keamanan.md)                                       | 12      | 8    | 60%     |
| 7   | [Platform PWA (navigasi, realtime, notifikasi, offline, ekspor)](fitur/platform-pwa.md) | 9       | 10   | 47%     |
| 8   | [Persetujuan digital, stempel, e-Meterai](fitur/persetujuan-digital.md)                 | 11      | 8    | 58%     |
| 9   | [Absensi dan laporan harian](fitur/absensi.md)                                          | 12      | 7    | 63%     |
| 10  | [Dashboard Direktur Utama](fitur/dashboard-owner.md)                                    | 3       | 8    | 27%     |
| 11  | [HR dan karyawan](fitur/hr.md)                                                          | 1       | 16   | 6%      |
| 12  | [Izin, cuti, lembur](fitur/izin-cuti-lembur.md)                                         | 0       | 9    | 0%      |
| 13  | [Penggajian](fitur/penggajian.md)                                                       | 0       | 18   | 0%      |
| 14  | [Pra-proyek dan lahan](fitur/pra-proyek.md)                                             | 0       | 12   | 0%      |
| 15  | [Produk, kavling, price list](fitur/produk-kavling.md)                                  | 5       | 4    | 56%     |
| 16  | [CRM dan penjualan](fitur/crm-penjualan.md)                                             | 10      | 20   | 33%     |
| 17  | [Agen dan broker](fitur/agen-broker.md)                                                 | 7       | 1    | 88%     |
| 18  | [Marketing dan KPI](fitur/marketing-kpi.md)                                             | 0       | 7    | 0%      |
| 19  | [Konstruksi dan lapangan](fitur/konstruksi.md)                                          | 0       | 16   | 0%      |
| 20  | [Legal dan sertifikat](fitur/legal-sertifikat.md)                                       | 0       | 8    | 0%      |
| 21  | [Expense dan pembelian](fitur/expense-pembelian.md)                                     | 0       | 33   | 0%      |
| 22  | [Keuangan dan akuntansi](fitur/keuangan-akuntansi.md)                                   | 0       | 21   | 0%      |
| 23  | [Portal konsumen](fitur/portal-konsumen.md)                                             | 0       | 9    | 0%      |
| 24  | [After-sales dan estate](fitur/after-sales-estate.md)                                   | 0       | 10   | 0%      |
| 25  | [Administrasi kantor](fitur/administrasi.md)                                            | 0       | 9    | 0%      |
| 26  | [Integrasi eksternal](fitur/integrasi-eksternal.md)                                     | 3       | 5    | 38%     |
| 27  | [Infrastruktur dan rilis](fitur/infrastruktur.md)                                       | 5       | 10   | 33%     |

## Butir tersisa

### 1. Website publik

- [ ] Siteplan interaktif: klik kavling untuk melihat tipe, status, dan harga (data dari [produk-kavling.md](fitur/produk-kavling.md))
- [ ] Daftar unit tersedia per proyek dengan filter tipe dan harga
- [ ] Halaman testimoni konsumen asli (hanya data asli)
- [ ] Halaman cara beli dan dokumen KPR (penjelasan singkat istilah KPR, SHM, PBG)
- [ ] Turnstile aktif di production (kunci sudah ada di akun, cek pengaturan env)
- [ ] Jadwal survei langsung dari halaman proyek (masuk ke CRM sebagai janji survei)
- [ ] Lighthouse 95+ dan visual regression otomatis lewat `preview.yml` (preview Vercel otomatis sedang dimatikan, lihat [infrastruktur.md](fitur/infrastruktur.md))

### 2. Landing page iklan

- [ ] Builder blok di CMS: hero, keunggulan, galeri, tipe dan harga, simulasi KPR, FAQ, testimoni, form lead, CTA WhatsApp
- [ ] Urutan blok seret dan lepas, pratinjau HP dan desktop
- [ ] Status draf, terjadwal, terbit, arsip
- [ ] Varian A/B dengan bobot, pengunjung yang sama selalu melihat varian yang sama, varian tercatat di lead
- [ ] Form lead terhubung ke CRM dengan sumber `landing_page` dan kampanye
- [ ] Pixel dan CAPI (lihat [meta.md](fitur/meta.md))
- [ ] Laporan per landing page: kunjungan, lead, konversi, biaya per lead
- [ ] Visual regression dan Lighthouse 95+

### 3. Integrasi Meta

- [ ] Banner consent cookie dan penyimpanan pilihan pengunjung
- [ ] Pixel dengan lima event di atas
- [ ] CAPI dengan deduplikasi
- [ ] Webhook Lead Ads, lead masuk ke CRM dengan sumber `meta_lead_ads` dan nama form
- [ ] Outbox Conversion Leads dari perubahan tahap CRM, worker dengan retry
- [ ] Halaman status sinkron di admin: terkirim, gagal, coba ulang
- [ ] Biaya iklan per kampanye untuk CPL dan CAC (impor manual atau Marketing API)

### 4. Chat Jaka

- [ ] Tool `schedule_survey` yang membuat janji survei di CRM
- [ ] Knowledge base pgvector dengan embedding otomatis saat diubah (`cs_knowledge`, model dari `GEMINI_EMBEDDING_MODEL`)
- [ ] Inbox chat di portal CRM (Supabase Realtime): marketing mengambil alih dan membalas langsung di jam kerja
- [ ] Di luar jam kerja: lanjut WhatsApp dengan ringkasan percakapan di pesan pembuka, atau tinggalkan nomor
- [ ] Admin: kelola knowledge base, transkrip, tandai jawaban salah, pertanyaan tak terjawab, statistik (jumlah chat, lead, handoff, biaya)
- [ ] `cs_settings`: jam kerja, pesan sambutan, saran pertanyaan, batas biaya, masa simpan data
- [ ] Evaluasi `pnpm eval:cs` ke Gemini asli tiap malam: tanpa harga atau promo karangan, tanpa dash dan emoji, handoff terpicu, menolak di luar topik, tahan prompt injection

### 5. Panel CMS

- [ ] Banner beranda (desktop dan HP, jadwal tayang, urutan)
- [ ] Promo (periode, syarat, gambar)
- [ ] Proyek dan tipe unit: deskripsi, galeri, fasilitas, lokasi sekitar, spesifikasi, legalitas
- [ ] Progres pembangunan (bisa diisi dari laporan lapangan yang disetujui, lihat [konstruksi.md](fitur/konstruksi.md))
- [ ] FAQ per proyek dan umum
- [ ] Testimoni konsumen (hanya data asli, dengan izin)
- [ ] Pengaturan situs: kontak, email, WhatsApp, alamat, media sosial (`site_settings`, override `src/config/site.ts`)
- [ ] Media library dengan kompresi
- [ ] Landing page builder (lihat [landing-page.md](fitur/landing-page.md))
- [ ] Knowledge base Jaka (lihat [chat-jaka.md](fitur/chat-jaka.md))
- [ ] Lamaran kerja: daftar, status (baru, diproses, wawancara, diterima, ditolak), unduh CV, terhubung ke rekrutmen di [hr.md](fitur/hr.md)
- [ ] Riwayat perubahan dan pemulihan versi konten
- [ ] Penjadwalan terbit dan pratinjau sebelum terbit

### 6. Akun, role, dan jabatan

- [ ] Penonaktifan akun admin bootstrap (menunggu konfirmasi owner bahwa login owner sudah lancar)
- [ ] Role kustom: hak akses per menu dan aksi diatur owner (seperti Odoo), di atas role bawaan
- [ ] Undangan memilih role dan jabatan sekaligus
- [ ] Penanda tugas limpahan di Akun saya
- [ ] Antrean kerja ditujukan ke jabatan (bukan orang) di semua modul, berpindah otomatis saat jabatan terisi
- [ ] Riwayat login dan perangkat aktif di Akun saya, keluar dari semua perangkat
- [ ] Hapus dan ekspor data konsumen (UU PDP) di admin, tercatat di audit
- [ ] Halaman audit log untuk owner: siapa mengubah apa, kapan, dengan filter

### 7. Platform PWA (navigasi, realtime, notifikasi, offline, ekspor)

- [ ] Pencarian global (karyawan, lead, unit, dokumen) dari header
- [ ] Inbox persetujuan gabungan semua modul untuk setiap penyetuju
- [ ] Pengaturan notifikasi per jenis (lonceng, push, email) di Akun saya
- [ ] Pengingat terjadwal: rencana kerja belum diisi, uang muka belum dipertanggungjawabkan, tagihan jatuh tempo, izin kedaluwarsa, kontrak habis
- [ ] Antrean offline Dexie untuk form lapangan, aktivitas lead, dan pengeluaran. Foto dikompres sebelum masuk antrean
- [ ] Indikator offline dan status kirim per item
- [ ] Ekspor PDF dan Excel di semua daftar dan laporan sesuai aturan `CLAUDE.md` bagian 6 (library Excel diminta persetujuannya saat dibangun)
- [ ] Mesin penomoran dokumen otomatis (format per jenis dokumen, misal `SPR/KIS/2026/11/0001`)
- [ ] Template dokumen PDF berkop yang dipakai semua modul
- [ ] Mesin persetujuan generik (lihat [persetujuan-digital.md](fitur/persetujuan-digital.md))

### 8. Persetujuan digital, stempel, e-Meterai

- [ ] Riwayat langkah yang dilewati di halaman dokumen dan PDF
- [ ] Matriks per nominal, kategori, atau proyek di atas rantai jabatan (misal PR cukup sampai keuangan)
- [ ] QR lintas perangkat (setujui dari HP terdaftar saat bekerja di laptop)
- [ ] Stempel tinta basah di PDF resmi yang disetujui
- [ ] Snapshot versi per tanda tangan (JSON dan hash), PDF hanya versi final
- [ ] Jalur manual: PDF dibuat PWA, admin membubuhi meterai di portal distributor, unggah PDF bermeterai, PWA mencatat nomor seri, pembubuh, dan waktu
- [ ] Jalur API distributor: bubuhi meterai dengan satu tombol, saldo prabayar tampil, riwayat pemakaian, peringatan saldo menipis. Aktif dengan mengisi kredensial di env tanpa ubah kode
- [ ] Daftar jenis dokumen yang wajib meterai (UU 10/2020): surat perjanjian (SPR, PPJB, kontrak kerja, SPK kontraktor) dan dokumen yang menyebut uang di atas Rp 5 juta

### 9. Absensi dan laporan harian

- [ ] Pasang laporan lengkap berupa cincin persen dan petak per hari (`ReportTrendCard` sudah ada, belum dipasang di halaman mana pun)
- [ ] Laporan bulanan per karyawan dan per tim (hadir, alpa, terlambat, pulang awal, lembur, pindah lokasi), ekspor PDF dan Excel
- [ ] Kalender hari libur nasional dan cuti bersama yang memengaruhi hari kerja
- [ ] Jadwal shift (untuk satpam, tim lapangan, marketing pameran)
- [ ] Kunjungan lapangan marketing: check-in di lokasi konsumen atau pameran dengan foto dan GPS, terhubung ke aktivitas lead
- [ ] Integrasi izin, cuti, dan lembur (lihat [izin-cuti-lembur.md](fitur/izin-cuti-lembur.md))
- [ ] Data absensi ke penggajian (lihat [penggajian.md](fitur/penggajian.md))

### 10. Dashboard Direktur Utama

- [ ] Penjualan: unit terjual per bulan, kecepatan terjual, absorption rate, stok unit per status, nilai booking, funnel lead
- [ ] Marketing: lead per sumber, CPL, respons rata-rata, peringkat marketing
- [ ] Keuangan: saldo kas dan bank, piutang konsumen dan umurnya, hutang supplier, arus kas proyeksi, anggaran dibanding realisasi per proyek
- [ ] Konstruksi: progres per proyek dan per unit (kurva S), unit terlambat, kendala terbuka
- [ ] SDM: kehadiran, izin dan cuti hari ini, kontrak akan habis
- [ ] Inbox persetujuan semua modul
- [ ] Peringatan otomatis: anggaran lewat, SLA lead lewat, tagihan jatuh tempo, izin usaha kedaluwarsa
- [ ] Filter periode dan proyek, drill-down sampai data mentah, ekspor PDF dan Excel

### 11. HR dan karyawan

- [ ] Profil kerja: jabatan, departemen, status (tetap, kontrak, harian, magang), tanggal masuk, atasan langsung, lokasi kerja
- [ ] Data pribadi: tanggal lahir, alamat, kontak darurat, pendidikan, keluarga (untuk BPJS dan PPh)
- [ ] Data sensitif: rekening bank, NPWP, BPJS Kesehatan dan Ketenagakerjaan
- [ ] Dokumen karyawan di bucket privat (KTP, KK, ijazah, kontrak) dengan masa berlaku
- [ ] Struktur perusahaan dan bagan, tim, atasan (halaman /portal/owner/struktur sudah ada, tinggal tim per proyek)
- [ ] NIP otomatis, kartu pegawai digital dengan QR, PDF ukuran kartu CR80, kolom UID RFID
- [ ] Rekrutmen: lowongan dari CMS, lamaran dari website, tahap seleksi, jadwal wawancara, catatan penilaian, offering letter PDF, lalu jadi akun karyawan
- [ ] Onboarding: checklist (dokumen, akun, aset, pengenalan), offboarding: checklist, serah terima aset, exit interview
- [ ] Kontrak kerja PDF bermeterai, riwayat kontrak, pengingat kontrak habis 30 hari sebelumnya
- [ ] Mutasi, promosi, perubahan gaji dengan persetujuan dan riwayat
- [ ] Penilaian kinerja periodik (KPI dan kompetensi), dihubungkan ke [marketing-kpi.md](fitur/marketing-kpi.md)
- [ ] Surat peringatan (SP1 sampai SP3) dengan masa berlaku
- [ ] Pelatihan dan sertifikasi dengan masa berlaku
- [ ] Aset yang dipegang karyawan (laptop, HP, kendaraan), terhubung ke [administrasi.md](fitur/administrasi.md)
- [ ] Surat keterangan kerja dan surat lain dari template, bernomor
- [ ] Pengumuman perusahaan dengan tanda sudah dibaca

### 12. Izin, cuti, lembur

- [ ] Jenis izin dan cuti yang bisa diatur: cuti tahunan, sakit (lampiran surat dokter), izin, cuti melahirkan, cuti penting, dinas luar, tanpa upah
- [ ] Saldo cuti per karyawan: hak tahunan, prorata karyawan baru, sisa tahun lalu dan kedaluwarsanya
- [ ] Pengajuan dari PWA dengan lampiran, persetujuan atasan lalu HR atau owner sesuai aturan
- [ ] Kalender tim: siapa izin atau cuti hari ini dan minggu ini
- [ ] Lembur: pengajuan sebelum lembur, realisasi jam dari absensi, persetujuan, perhitungan upah lembur sesuai aturan ketenagakerjaan
- [ ] Batal dan ubah pengajuan sebelum disetujui
- [ ] Hari yang disetujui tidak dihitung alpa di absensi
- [ ] Laporan izin, cuti, lembur per periode, ekspor PDF dan Excel
- [ ] Notifikasi setiap langkah ke penyetuju dan pengaju

### 13. Penggajian

- [ ] Master komponen gaji (diatur owner/keuangan): nama, tambahan atau potongan, cara hitung (tetap, per hari hadir, rumus), kena pajak, ikut dasar BPJS, ikut dasar lembur
- [ ] Komponen gaji per karyawan dengan tanggal berlaku dan riwayat (naik gaji tanpa menimpa data lama): gaji pokok, tunjangan tetap (jabatan), tunjangan per hadir (uang makan, transport), potongan tetap, status PTKP, ikut BPJS, rekening
- [ ] Kebijakan potongan absensi di pengaturan: pembagi upah harian (hari kerja aktual sesuai jadwal karyawan), toleransi terlambat, potong per menit atau per kejadian, batas potongan per bulan, alpa = upah harian × hari alpa, pulang awal, lupa clock out yang belum dikoreksi dihitung hadir tanpa lembur
- [ ] Periode dengan tanggal cut-off (misal 21 sampai 20), data absensi dikunci saat draf dibuat, koreksi setelah kunci masuk ke periode berikutnya sebagai penyesuaian
- [ ] Izin, sakit, dan cuti dibayar atau tidak per jenis; hari libur nasional tidak dihitung alpa
- [ ] Prorata karyawan masuk atau keluar di tengah periode, dan kenaikan gaji di tengah periode
- [ ] Lembur dari pengajuan yang disetujui: upah per jam 1/173 × (gaji pokok + tunjangan tetap), pengali sesuai aturan ketenagakerjaan untuk hari kerja dan hari libur
- [ ] Batas total potongan dan syarat denda sesuai PP 36/2021 (dicek ulang ke sumber resmi saat dibangun), pembulatan rupiah konsisten
- [ ] Slip menampilkan rincian setiap baris beserta sumbernya (misal "Terlambat 3 kali, total 47 menit"), bruto, potongan, dan take home pay
- [ ] Pengaturan tarif BPJS (Kesehatan, JHT, JP, JKK, JKM) dan PPh 21 TER (PMK 168/2023) di tabel, bisa diubah tanpa deploy
- [ ] Draf periode bulanan terisi otomatis, edit per baris dengan catatan
- [ ] Persetujuan owner, periode terkunci, revisi dengan persetujuan ulang
- [ ] File transfer bank (Excel) dan unggah bukti bayar
- [ ] Slip gaji PDF berpassword, push, email, menu Slip gaji saya dengan QR verifikasi, status kirim dan kirim ulang
- [ ] THR (prorata), bonus, dan pesangon atau uang pisah sesuai aturan ketenagakerjaan
- [ ] Bukti potong PPh 21 tahunan (1721-A1)
- [ ] Rekap gaji per bulan, rekap BPJS dan PPh, laporan biaya gaji per proyek atau departemen, ekspor PDF dan Excel
- [ ] Jurnal otomatis ke akuntansi (lihat [keuangan-akuntansi.md](fitur/keuangan-akuntansi.md))

### 14. Pra-proyek dan lahan

- [ ] Database calon lahan: lokasi di peta, luas, pemilik, perantara, harga penawaran, foto, status (prospek, negosiasi, due diligence, dibeli, batal)
- [ ] Riwayat negosiasi dan kunjungan lahan
- [ ] Due diligence dengan checklist dan dokumen: sertifikat, PBB, tata ruang (KKPR), sengketa, akses jalan, banjir
- [ ] Pembelian lahan bertahap: perjanjian, DP, pelunasan, AJB, biaya notaris dan pajak, jadwal bayar ke pemilik
- [ ] Pecah sertifikat induk (terhubung ke [legal-sertifikat.md](fitur/legal-sertifikat.md))
- [ ] Rencana tapak awal: jumlah kavling per tipe, luas efektif dan fasum
- [ ] Proyeksi biaya (lahan, pematangan, konstruksi per tipe, perizinan, marketing, keuangan), harga jual per tipe, jadwal penjualan
- [ ] Proyeksi arus kas, margin, IRR, NPV, titik impas, dengan beberapa skenario
- [ ] Persetujuan proyek oleh owner dengan tanda tangan digital
- [ ] Daftar izin per proyek: PKKPR, pengesahan siteplan, PBG, SLF, UKL-UPL atau AMDAL, andalalin, peil banjir, izin lain
- [ ] Status, nomor izin, tanggal terbit dan berlaku, dokumen, biaya, penanggung jawab
- [ ] Pengingat tenggat dan masa berlaku

### 15. Produk, kavling, price list

- [ ] Spesifikasi teknis per tipe dan denah
- [ ] Price list berversi per tipe dan per kavling (tambahan hook, kelebihan tanah), kenaikan harga terjadwal dengan persetujuan owner, riwayat harga
- [ ] Siteplan interaktif SVG: warna per status, klik kavling untuk detail, dipakai di portal dan website
- [ ] Kelola dari portal (owner, manajer marketing) dan CMS (konten publik)

### 16. CRM dan penjualan

- [ ] Gabung lead duplikat dan riwayat penggabungan
- [ ] Kanban tahap: seret di desktop, menu di HP, riwayat tahap
- [ ] Lead dari sumber lain: input manual, walk-in (buku tamu show unit dengan QR), Instagram, WhatsApp, referral, Meta Lead Ads, agen
- [ ] Inbox chat Jaka di CRM (lihat [chat-jaka.md](fitur/chat-jaka.md))
- [ ] Form Analisa Konsumen: data diri, pekerjaan, penghasilan, cicilan berjalan, rasio cicilan, kemampuan DP, rekomendasi skema, PDF, persetujuan marketing lalu manajer lalu owner
- [ ] Simulasi pembayaran per unit (cash keras, cash bertahap, KPR, inhouse) dan penawaran PDF untuk konsumen
- [ ] Diskon dan promo dengan batas per role dan persetujuan
- [ ] Booking unit dari siteplan: hold, booking fee dengan bukti transfer, penguncian unit (lihat [produk-kavling.md](fitur/produk-kavling.md))
- [ ] SPR (Surat Pemesanan Rumah) PDF bermeterai dan bertanda tangan
- [ ] Jadwal pembayaran otomatis sesuai metode bayar, tagihan ke konsumen (lihat [keuangan-akuntansi.md](fitur/keuangan-akuntansi.md))
- [ ] PPJB PDF
- [ ] Proses KPR per bank: berkas, BI checking atau SLIK, appraisal, SP3K, akad kredit, pencairan bertahap dan retensi
- [ ] Berkas konsumen di bucket privat (KTP, KK, NPWP, slip gaji, rekening koran) dengan signed URL
- [ ] Akad jual beli, AJB, serah terima kunci dengan BAST PDF (lihat [legal-sertifikat.md](fitur/legal-sertifikat.md))
- [ ] Pembatalan: aturan refund dan penalti, persetujuan, unit kembali tersedia
- [ ] Pindah unit dan alih nama pembeli dengan persetujuan dan dokumen
- [ ] Skema komisi per proyek, tipe, dan peran (marketing internal, manajer, agen), cair bertahap sesuai pembayaran konsumen
- [ ] Laporan: funnel per tahap, sumber, konversi, waktu respons, CPL dan CAC, kecepatan terjual, laporan penjualan untuk keuangan
- [ ] Conversion Leads ke Meta (lihat [meta.md](fitur/meta.md))
- [ ] Ekspor PDF dan Excel

### 17. Agen dan broker

- [ ] Portal agen terpisah dari portal karyawan: daftar unit tersedia, harga, materi promosi, siteplan

### 18. Marketing dan KPI

- [ ] Aktivitas marketing harian otomatis dari CRM, absensi, kunjungan lapangan, dan laporan harian
- [ ] Target per marketing dan tim per periode (lead dihubungi, survei, booking, akad, nilai penjualan)
- [ ] Skor KPI dengan bobot yang diatur owner, peringkat tim
- [ ] Kampanye pemasaran: anggaran, biaya iklan, pameran, materi promosi, hasil lead dan penjualan per kampanye
- [ ] Event dan pameran: jadwal, petugas, buku tamu, lead yang didapat
- [ ] Laporan kinerja per marketing, tim, dan periode, ekspor PDF dan Excel
- [ ] Hasil KPI ke penilaian kinerja HR (lihat [hr.md](fitur/hr.md))

### 19. Konstruksi dan lapangan

- [ ] RAB per tipe (pekerjaan, volume, harga satuan, material), diturunkan ke RAB per unit
- [ ] WBS dan jadwal proyek: Gantt, kurva S rencana dan realisasi
- [ ] Prasarana dan fasum: jalan, drainase, listrik, air, taman, dengan RAB sendiri
- [ ] SPK mandor atau kontraktor per unit atau paket pekerjaan, PDF bermeterai
- [ ] Laporan harian lapangan: cuaca, tenaga kerja, alat, pekerjaan selesai, foto (dikompres), kendala
- [ ] Progres per unit per tahap pekerjaan dengan foto, disetujui site manager
- [ ] Opname progres, lalu termin pembayaran kontraktor dengan retensi (lihat [expense-pembelian.md](fitur/expense-pembelian.md))
- [ ] Permintaan material dari lapangan, penerimaan di lokasi dengan foto, pemakaian material per unit
- [ ] Checklist QC per tahap pekerjaan dengan foto bukti
- [ ] Kendala dan perubahan pekerjaan (addendum) dengan persetujuan dan dampak biaya
- [ ] K3: insiden, inspeksi, APD
- [ ] Daftar cacat (defect list) sebelum serah terima kunci, perbaikan dengan foto sebelum dan sesudah
- [ ] Siap serah terima ke konsumen (terhubung ke BAST di [crm-penjualan.md](fitur/crm-penjualan.md))
- [ ] Serah terima PSU (fasos dan fasum) ke pemda
- [ ] Laporan progres per proyek dan unit, unit terlambat, biaya RAB dibanding realisasi
- [ ] Progres yang disetujui bisa terbit ke website (`construction_updates`) dan portal konsumen

### 20. Legal dan sertifikat

- [ ] Sertifikat induk proyek: nomor, luas, jenis hak, lokasi penyimpanan asli
- [ ] Pecah sertifikat per kavling: status pengajuan di BPN, nomor sertifikat pecahan, tanggal
- [ ] PBG per unit dan SLF
- [ ] Per konsumen: PPJB, AJB, BPHTB, balik nama, penyerahan sertifikat, dengan status dan dokumen
- [ ] Berkas di notaris atau PPAT: nama notaris, tanggal kirim dan kembali, biaya
- [ ] Lokasi dokumen asli (brankas, nomor map) dan riwayat peminjaman dokumen
- [ ] Pengingat tenggat dan dokumen yang belum lengkap
- [ ] Laporan status legal per proyek

### 21. Expense dan pembelian

- [ ] PRA (Rp 1 juta ke atas) sesuai contoh dokumen owner, lanjut ke alur pembelian dan PO
- [ ] PR (di bawah Rp 1 juta) sesuai contoh dokumen owner
- [ ] RMBS sesuai contoh dokumen owner
- [ ] ADV sesuai rancangan di atas
- [ ] SETT sesuai rancangan di atas, termasuk pengembalian sisa dan pembayaran kekurangan
- [ ] Banyak baris per pengajuan di semua jenis dokumen
- [ ] Kasbon yang otomatis jadi potongan gaji (lihat [penggajian.md](fitur/penggajian.md))
- [ ] Dana operasional dan pembelian kecil
- [ ] Kategori dengan kebijakan per role: batas per transaksi dan per bulan, nota wajib di atas nominal tertentu, role yang boleh memakai
- [ ] Alokasi ke proyek, unit, atau kantor (pusat biaya)
- [ ] Lampiran nota dari kamera atau galeri (dikompres), cek duplikat (hash file, nominal, tanggal)
- [ ] Pindai nota dengan Gemini: nominal, tanggal, dan toko terisi otomatis, karyawan tetap memeriksa
- [ ] Alur persetujuan dengan matriks (mesin rantai, delegasi, dan eskalasi sudah ada di `persetujuan-digital.md`; tinggal jenis dokumen PRA, PR, RMBS, ADV, SETT)
- [ ] Pencairan per batch dengan rekening karyawan dan bukti transfer
- [ ] PDF arsip, notifikasi setiap langkah, pengingat uang muka belum dipertanggungjawabkan
- [ ] Draf offline di HP
- [ ] Buku kas dan bank: kas masuk dan keluar, tercatat otomatis saat pencairan
- [ ] Kas kecil per lokasi: pemegang, saldo tetap, pengeluaran dengan nota, isi ulang sebesar pemakaian, rekonsiliasi
- [ ] Anggaran atau RAB per proyek dan kategori (impor dari Excel), peringatan atau blokir saat melewati anggaran
- [ ] Pengeluaran rutin (listrik, internet, sewa ruko) dengan pengingat
- [ ] Data supplier: kontak, rekening, NPWP, termin pembayaran, riwayat harga
- [ ] Permintaan barang dari lapangan atau kantor dengan persetujuan
- [ ] Permintaan penawaran ke beberapa supplier dan perbandingan harga
- [ ] PO PDF ke supplier
- [ ] Penerimaan barang di lokasi dengan foto dan jumlah diterima, penerimaan sebagian
- [ ] Tagihan supplier dengan pencocokan tiga arah (PO, penerimaan, tagihan)
- [ ] PPN masukan dan PPh 23 atas jasa
- [ ] Pembayaran supplier dengan jadwal jatuh tempo dan bukti transfer
- [ ] Stok material per gudang atau lokasi: masuk, keluar ke unit, mutasi antar lokasi, opname stok
- [ ] Pengeluaran per proyek, kategori, karyawan, dan periode
- [ ] Umur uang muka, hutang supplier dan umurnya
- [ ] Anggaran dibanding realisasi, biaya per proyek dan per unit
- [ ] Ekspor PDF dan Excel

### 22. Keuangan dan akuntansi

- [ ] Tagihan dari jadwal pembayaran (booking fee, DP bertahap, cicilan inhouse, pelunasan, pencairan KPR)
- [ ] Unggah bukti transfer, verifikasi keuangan, kuitansi PDF bermeterai kalau di atas Rp 5 juta
- [ ] Umur piutang, denda keterlambatan sesuai perjanjian, pengingat jatuh tempo (email dan notifikasi, WhatsApp setelah WAHA)
- [ ] Pencairan KPR dari bank: bertahap dan retensi
- [ ] Pengembalian dana pembatalan dengan persetujuan
- [ ] Hutang supplier dan kontraktor (dari [expense-pembelian.md](fitur/expense-pembelian.md)), jadwal bayar dan umur hutang
- [ ] Bagan akun (chart of accounts) untuk developer properti
- [ ] Jurnal otomatis dari penjualan, penerimaan, pengeluaran, pembelian, gaji, dan aset. Jurnal manual dengan persetujuan
- [ ] Buku besar, neraca saldo, tutup buku per periode
- [ ] Rekonsiliasi bank (impor mutasi Excel)
- [ ] Persediaan unit dan HPP per unit (lahan, pematangan, konstruksi, perizinan, biaya pinjaman)
- [ ] Pengakuan pendapatan sesuai PSAK 72
- [ ] Aset tetap dan penyusutan (lihat [administrasi.md](fitur/administrasi.md))
- [ ] PPh final 2,5% atas pengalihan tanah dan bangunan
- [ ] PPN keluaran (termasuk PPN DTP sesuai aturan yang berlaku) dan PPN masukan
- [ ] PPh 21 (dari penggajian), PPh 23, PBB
- [ ] Rekap pajak per masa untuk pelaporan
- [ ] Laba rugi, neraca, arus kas: perusahaan dan per proyek
- [ ] Proyeksi arus kas per proyek
- [ ] Anggaran dibanding realisasi
- [ ] Ekspor PDF dan Excel

### 23. Portal konsumen

- [ ] Akun konsumen lewat undangan setelah booking (login OTP email atau nomor HP), terpisah dari akun karyawan
- [ ] Progres pembangunan rumahnya dengan foto (dari laporan lapangan yang disetujui)
- [ ] Jadwal pembayaran, tagihan, unggah bukti transfer, kuitansi
- [ ] Status KPR dan berkas yang masih kurang
- [ ] Dokumen: SPR, PPJB, BAST, sertifikat (status), garansi
- [ ] Komplain dan klaim garansi dengan foto, pantau statusnya (lihat [after-sales-estate.md](fitur/after-sales-estate.md))
- [ ] Tagihan IPL setelah serah terima
- [ ] Pengumuman perumahan dan notifikasi
- [ ] Program referral dengan kode milik konsumen (lihat [agen-broker.md](fitur/agen-broker.md))

### 24. After-sales dan estate

- [ ] Tiket komplain dan klaim garansi dari portal konsumen, website, atau input staf
- [ ] Kategori, prioritas, SLA penanganan, penugasan ke tim lapangan
- [ ] Foto sebelum dan sesudah perbaikan, konfirmasi selesai oleh konsumen, rating layanan
- [ ] Masa garansi dan retensi per unit
- [ ] Laporan komplain per proyek, jenis, dan waktu penyelesaian
- [ ] Data penghuni per unit (pemilik, penyewa, kontak darurat)
- [ ] Tagihan IPL bulanan, pembayaran transfer manual dengan bukti, umur tunggakan
- [ ] Keamanan dan kebersihan: jadwal petugas, laporan kejadian, buku tamu gerbang
- [ ] Pengumuman ke penghuni
- [ ] Serah terima PSU (fasos dan fasum) ke pemda dengan dokumen

### 25. Administrasi kantor

- [ ] Notulen rapat (MoM): agenda, peserta, keputusan, tindak lanjut yang otomatis menjadi tugas (PIC dan tenggat), PDF
- [ ] Tugas lintas divisi: penugasan, tenggat, status, komentar, lampiran, pengingat
- [ ] Surat masuk dan keluar bernomor otomatis dari template, disposisi, arsip
- [ ] Arsip dokumen perusahaan dengan folder, hak akses, dan pencarian
- [ ] Aset perusahaan: kendaraan, laptop, HP, peralatan, pemegang, lokasi, penyusutan (ke akuntansi)
- [ ] Peminjaman kendaraan dan ruang rapat dengan kalender
- [ ] Perawatan aset dan kendaraan terjadwal (servis, pajak kendaraan)
- [ ] Pengumuman perusahaan dengan tanda sudah dibaca
- [ ] Kalender perusahaan (rapat, event, libur)

### 26. Integrasi eksternal

- [ ] Template pesan WhatsApp per jenis (tagihan, jadwal survei, follow-up) lewat `wa.me`, aktivitas tercatat
- [ ] Adapter WhatsApp yang bisa ditukar: `wa.me` sekarang, WAHA saat VPS siap (kirim otomatis, terima balasan ke CRM), cukup isi env
- [ ] e-Meterai jalur manual dan adapter API distributor
- [ ] Google Maps atau OpenStreetMap untuk peta lahan dan lokasi (pilih yang gratis)
- [ ] Impor mutasi bank dari Excel untuk rekonsiliasi

### 27. Infrastruktur dan rilis

- [ ] Cari penyebab `e2e-weekly` yang gagal pada 22 November 2026 dan perbaiki
- [ ] `preview.yml` dengan Lighthouse dan smoke test (preview otomatis Vercel sedang dimatikan untuk hemat kuota)
- [ ] Sentry di production
- [ ] Hapus deployment staging lama di Vercel
- [ ] Pemantauan kuota database 500 MB dan storage 1 GB, masa simpan data yang bisa diatur
- [ ] Audit route dan server action: setiap route tercakup minimal satu skenario E2E
- [ ] Cek bundle client tidak berisi secret
- [ ] Seluruh suite lolos 3 kali berturut-turut tanpa retry
- [ ] Tutorial owner: Brevo, DNS Cloudflare, Turnstile, domain Vercel, email routing
- [ ] Kembalikan repo ke privat setelah semua fitur selesai

## Data yang ditunggu dari owner

### Website publik

- Denah, harga tipe 36 dan 73, daftar bank mitra, logo BSN, foto asli proyek lama, testimoni asli. Detail di [`../TODO-DATA.md`](TODO-DATA.md).

### Landing page iklan

- Daftar kampanye aktif dan materi iklan.

### Integrasi Meta

- Pixel ID, dataset ID, token akses, App Secret, status verifikasi Meta Business.

### Persetujuan digital, stempel, e-Meterai

- Distributor e-Meterai yang dipilih (Peruri Digital Security, Mitra Pajakku, Mitracomm, Finnet, Pos Indonesia, atau Mekari Sign) dan apakah mau API.
- Foto atau file stempel KIS asli untuk dibuat versi digitalnya.

### HR dan karyawan

- Struktur jabatan dan departemen, status kerja tiap karyawan, apakah memakai kartu RFID fisik.

### Penggajian

- Struktur gaji, apakah KIS memakai BPJS dan memotong PPh 21, tanggal gajian.
- Aturan potongan terlambat dan alpa yang berlaku sekarang, tanggal cut-off, uang makan dan transport per hadir atau tetap, jenis izin yang dibayar.

### Produk, kavling, price list

- Siteplan, daftar kavling dengan luas dan hadap, price list resmi.

### CRM dan penjualan

- Skema komisi, aturan pembatalan dan penalti, daftar bank KPR mitra, batas diskon per role, kuota atau bobot per marketing.

### Agen dan broker

- Daftar agen yang sudah bekerja sama, skema komisi agen, masa klaim konsumen.

Aturan komisi: skema per proyek dan tipe (persen dari harga jual atau nominal per unit), dibagi termin booking dan termin akad. Komisi dibuat otomatis saat klaim closing. Keuangan menetapkan harga jual, sistem menghitung termin dan PPh (tarif perorangan atau kantor agen, dengan atau tanpa NPWP, diatur owner; bawaan 2,5%, 3%, 2%, 4%, perlu dicek konsultan pajak). Termin booking langsung siap, termin akad siap saat lead mencapai akad. Owner menyetujui, keuangan mencatat transfer dengan bukti di bucket privat, agen menerima notifikasi dan bisa melihat buktinya. Konsumen batal: termin yang belum dibayar ikut batal. Saat modul jadwal pembayaran konsumen dibangun, termin dihubungkan ke pembayaran nyata. Ekspor PDF dan Excel laporan agen menunggu persetujuan library ekspor (Fase 8).
Aturan referral (keputusan teknis, menunggu nominal hadiah dari owner): program bawaan mati, owner menyalakan dan menentukan hadiah per pembeli yang akad. Marketing membuat kode untuk konsumen lama (satu nomor HP satu kode aktif, format KIS + 5 karakter) dan membagikan tautan `kisgroup.co.id/?ref=KODE`. Lead baru dari website yang membawa kode itu tertaut otomatis. Owner atau manajer marketing bisa menautkan kode manual dari detail lead (walk in). Lead agen, lead yang sudah akad atau batal, dan pemilik kode sendiri tidak bisa memakai kode. Hadiah siap saat lead akad, disetujui owner, dibayar keuangan dengan bukti di bucket privat `referral-proofs`, batal kalau lead batal.

### Marketing dan KPI

- Definisi KPI dan bobotnya, target per marketing.

### Konstruksi dan lapangan

- RAB per tipe (Excel), daftar mandor atau kontraktor, struktur tahap pekerjaan.

### Legal dan sertifikat

- Sertifikat induk tiap proyek, notaris atau PPAT yang dipakai.

### Expense dan pembelian

- Contoh dokumen PRA, PR, dan RMBS yang dipakai sekarang.
- Siapa penyetuju tiap jenis (misal PR cukup sampai keuangan atau tetap ke owner).
- Kategori pengeluaran yang dipakai, batas nominal per role, apakah ada kas kecil di lokasi proyek (pemegang dan saldo), RAB per proyek dalam Excel, daftar supplier.

### Keuangan dan akuntansi

- Bagan akun yang dipakai akuntan sekarang, saldo awal, rekening bank perusahaan, aturan denda keterlambatan.

### Integrasi eksternal

- Kapan VPS tersedia untuk WAHA, distributor e-Meterai yang dipilih.
