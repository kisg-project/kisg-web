# Riwayat pekerjaan

Catatan semua pekerjaan yang sudah masuk ke `main` (tayang di production), terbaru di atas. Diperbarui sekaligus setelah beberapa PR tayang (bukan di setiap PR, supaya PR yang berjalan bersamaan tidak saling konflik): tanggal merge, ringkasan dalam bahasa Indonesia, dan nomor PR. Sisa pekerjaan ada di [TODO.md](TODO.md). Catatan versi teknis dalam bahasa Inggris dibuat otomatis oleh release-please di `CHANGELOG.md` saat rilis.

## 25 Desember 2026

- Landing page: varian A/B dengan bobot (maksimal 3 varian selain versi utama), pengunjung yang sama selalu melihat versi yang sama, lead dan kunjungan unik harian tercatat per varian, panel varian di CMS (tambah, atur, ubah blok, jadikan utama, hapus), laporan landing page di Laporan CRM dan ekspor Excel/PDF (#159)
- Landing page bawaan `/lp/sejahtera-green-village` untuk Sejahtera Green Village, terbit dengan judul SEO berkata kunci lokasi (#158)
- Galeri foto proyek: foto besar sejajar dengan dua baris foto di sampingnya; keputusan persetujuan dicoba ulang otomatis saat database sedang sibuk (#157)
- Galeri foto proyek: baris terakhir selalu penuh tanpa foto yang tertinggal sendiri (#156)
- Landing page gaya ecotown: hero foto layar penuh, judul serif, form penawaran di layar pertama, panel form terbelah (#155)
- Website gaya ecotown: halaman detail proyek, kontak, tentang, dan berita (#154)
- Website gaya ecotown: header logo di tengah dengan menu terbelah, hero foto selebar layar, judul serif Frank Ruhl Libre (#153)
- Panel CMS: builder landing page dengan 11 tipe blok, urutan seret dan lepas, pratinjau HP dan desktop, status draf, terjadwal, terbit, dan arsip (#152)
- PWA: grid shortcut dua baris per halaman yang digeser ke samping, header putih solid supaya tidak buram di iPad (#150)
- Website terang dan lapang tanpa motif garis atap dan strip angka (#149)
- Landing page iklan berorientasi closing: harga ringkas dan form singkat di layar pertama, bar aksi di HP, SEO lengkap, lead masuk CRM (#148)

## 24 Desember 2026

- Rombakan website menjadi corporate profesional (#147)

## 23 Desember 2026

- Pengumuman perusahaan: sasaran per role atau tim, lampiran, jadwal tayang, dan tanda sudah dibaca (#146)
- Permintaan surat HR: ditinjau HR, disetujui direktur, PDF bernomor (#143)

## 19 Desember 2026

- Pelatihan: program, peserta, hasil, dan pengajuan pelatihan dengan persetujuan (#142)
- Sertifikat: jenis sertifikat, sertifikat wajib per jabatan, dan pengingat kedaluwarsa (#141)

## 18 Desember 2026

- Surat peringatan dengan bukti, persetujuan owner, dan tanda terima karyawan (#140)
- Penilaian kinerja per semester: sasaran, kompetensi, dan penguncian oleh HR (#139)
- Mutasi, promosi, dan perubahan gaji dengan persetujuan (#138)
- Kontrak kerja dengan persetujuan, tanda tangan karyawan, dan unggahan bermeterai (#137)
- Checklist onboarding dan offboarding dengan wawancara keluar (#136)

## 17 Desember 2026

- Aset perusahaan: serah terima dan penyusutan (#135)
- Rekrutmen: tahap pelamar, wawancara, offering letter, dan penerimaan karyawan (#134)
- Kelola tim dan penugasan proyek dari portal (#133)
- Kartu karyawan digital dengan verifikasi QR, PDF ukuran CR80, dan UID RFID (#132)
- Dokumen karyawan di bucket privat dengan pengingat kedaluwarsa (#131)
- Profil karyawan: status kerja, data pribadi, keluarga, dan data sensitif (#130)
- Daftar harga berversi dengan persetujuan, jadwal berlaku, dan riwayat harga unit (#129)
- Kelola tipe unit beserta spesifikasi dan denah dari portal (#128)
- Siteplan proyek di daftar unit portal agen (#127)
- CI: E2E dibagi ke 8 runner dengan 3 worker (#126)
- Meta: Conversion Leads, halaman sinkron Meta, dan biaya iklan per kampanye (#125)

## 16 Desember 2026

- Meta: webhook Lead Ads ke CRM dengan cek tanda tangan dan antrean ulang (#124)
- Meta: persetujuan cookie, Pixel, dan Conversions API (#123)
- Ekspor PDF dan Excel untuk daftar lead dan laporan CRM (#122)
- Kotak masuk CRM untuk mengambil alih chat Jaka dengan balasan realtime (#121)
- Siteplan interaktif dari gambar yang diunggah, tampil di portal dan website (#120)
- Perbaikan izin baca tabel wajah dan agenda CRM di production (#113)

## 6 Desember 2026

- Laporan CRM: funnel, sumber lead, waktu respons, biaya per lead, dan biaya per pembeli (#112)
- QR buku tamu dan poster siap cetak (#110)
- Komisi tim yang cair mengikuti pembayaran konsumen (#109)
- Analisis konsumen dengan cek kemampuan bayar langsung, rantai persetujuan, dan PDF (#108)
- Simulasi pembayaran per unit dan PDF penawaran bernomor untuk lead (#107)
- Balik nama pembeli dengan bukti biaya, persetujuan, dan SPR serta PPJB pengganti (#106)
- Diskon sesuai batas role, persetujuan di atas batas, dan promo dari owner (#105)
- Pindah unit dengan persetujuan, uang yang sudah dibayar terbawa ke booking baru (#104)
- Pembatalan booking dengan aturan owner, persetujuan, dan pencatatan pengembalian dana (#103)
- Akad dengan AJB, serah terima kunci dengan nomor BAST, PDF, dan unggahan bertanda tangan (#102)

## 5 Desember 2026

- PPJB dengan persetujuan digital, PDF berkop, dan unggahan bercap (#101)
- Absensi: label jenis lokasi disembunyikan kalau nama tempat sudah menjelaskannya (#100)
- Proses KPR per bank: tahap, SP3K, akad, dan pencairan bertahap (#99)
- Portal: kartu ringkas dengan detail di dialog untuk CRM dan karyawan (#98)
- Absensi: kartu ringkas dengan detail di dialog dan rekap yang mengikuti jadwal kerja (#97)
- Dokumen konsumen di bucket privat dengan pemeriksaan (#96)
- Absensi: wajah didaftarkan otomatis saat clock in berikutnya (#95)
- Portal: kontrol seragam, tanpa tombol kembali di header, menu daftar wajah terlihat (#94)
- Jadwal pembayaran konsumen dengan verifikasi bukti dan pengingat (#93)
- SPR dengan persetujuan digital, PDF berkop, dan unggahan bercap (#92)
- Booking unit dengan bukti booking fee dan verifikasi keuangan (#91)
- CRM: buku tamu show unit di tablet, tamu yang mengisi masuk CRM sebagai lead walk in dan dibagikan ke marketing yang bertugas, tautan per proyek di menu CRM (#89)
- CRM: gabung lead duplikat dengan saran otomatis (email atau nama sama), aktivitas, janji temu, dan tugas pindah ke lead utama, riwayat penggabungan, alamat lead lama dialihkan (#88)
- Referral konsumen lama: program bisa dinyalakan owner (bawaan mati), kode KIS per konsumen lama, tautan `?ref=` di website tertaut otomatis ke lead, hadiah setelah akad dengan persetujuan owner dan bukti transfer (#87)
- CRM: papan kanban tahap lead, seret di desktop dan menu pindah tahap di HP (#86)
- Komisi agen: skema per proyek dan tipe, termin booking dan akad, PPh otomatis, persetujuan owner, transfer dengan bukti, peringkat agen (#85)
- PWA: kartu statistik bisa digeser ke samping di HP, efek hover tidak menempel setelah disentuh, jarak kartu maskot dirapikan, file tanpa BOM (#84)
- Klaim konsumen agen: agen mendaftarkan calon pembeli (nomor yang sudah ada di CRM ditolak), klaim terlindungi 30 hari, terkunci saat booking, kedaluwarsa otomatis, halaman unit tersedia, materi promosi, dan notifikasi di portal agen (#83)
- Portal agen di alamat terpisah (bawaan mati, dinyalakan owner): daftar agen perorangan atau kantor, rekening dan NPWP, perjanjian PDF di bucket privat, undangan email dan aktivasi, nonaktifkan agen (#82)
- Stok unit: hold dengan batas waktu dan pelepasan otomatis, posisi hook dan kelebihan tanah, aturan hold diatur owner (#81)
- Persetujuan dengan verifikasi wajah selain sidik jari, cap mencatat metode wajah, semua akun termasuk owner bisa mendaftarkan wajah dari Akun saya (#79)
- CRM: jadwal survei dan janji temu dengan pengingat dan hasil, tugas follow-up dengan tenggat, agenda 7 hari di halaman CRM (#74)
- Perbaikan unggah foto Daftar wajah di alamat company.kisgroup.co.id (#78)
- Pencocokan wajah wajib lagi setelah mesin wajah terbukti jalan di production (#77)
- Cek mesin wajah otomatis setelah setiap deploy, perbaikan paket sharp dan ONNX Runtime di build production (#75)

## 4 Desember 2026

- Pencocokan wajah sementara tidak wajib selama perbaikan mesin wajah di production; absen tetap dengan foto, cek keaslian, dan GPS (#76)
- Pengenal wajah absensi: daftar wajah sekali dengan persetujuan, pencocokan di server, sidik wajah terenkripsi, wajah unik per karyawan, absen ditolak kalau wajah tidak cocok lalu bisa diajukan ke atasan, owner bisa mereset (#73)
- Sapaan header "Selamat ..., Nama!" tanpa emoji (#72)
- Deploy aman: migrasi selalu diterapkan dulu, uji asap sebelum dan sesudah tayang dengan rollback otomatis, issue saat deploy gagal (#71)
- Desain dialog dan sistem tombol yang konsisten: Batal bergaris netral, aksi utama hijau solid, merah hanya untuk aksi berbahaya; klik area blur tidak menutup dialog (#70)
- Hapus data uji coba sebelum 1 Desember 2026 (tanggal efektif platform): absensi, laporan harian, notifikasi, lead, dan chat, beserta foto dan lampirannya (#69)
- Daftar tugas otomatis (`docs/TODO.md`) dan riwayat pekerjaan ini (#68)
- Rapikan file sisa (prompt setup dan file contoh env), aturan satu sumber kebenaran di `CLAUDE.md`, rincian checklist penggajian dan usulan aturan potongan absensi (#66)
- Absensi: pengingat belum clock out, tanda lupa clock out tanpa jam karangan, koreksi jam pulang lewat rantai persetujuan dengan tanda tangan digital, chip di laporan owner (#65)
- CRM: suhu lead (panas, hangat, dingin), tag, alasan batal terstandar, template WhatsApp dengan pencatatan aktivitas otomatis (#64)
- Absensi: kamera wajah layar penuh dengan cek warna, antrean offline saat sinyal putus (jam foto dipakai sampai 15 menit), lokasi fleksibel per akun, nama daerah dari GPS dan tautan peta di laporan (#63)
- CI: E2E setiap PR dibagi ke 5 mesin paralel, waktu tunggu turun dari sekitar 9 menit ke sekitar 5 menit (#67)
- Portal: tombol Keluar pindah ke rel kiri (desktop) dan menu Lainnya di bottom bar (HP), header hanya sapaan, lonceng, dan foto, tombol pasang aplikasi hanya di halaman login (#61)
- CRM: pengaturan distribusi lead per marketing (bobot, kuota harian, sakelar terima lead), perbaikan deadlock saat banyak akun dibuat bersamaan (#60)
- Struktur perusahaan: tampilan berjenjang per departemen (#59)
- CI: tambal celah keamanan dompurify, perbaikan test judul ganda setelah navigasi (#62)
- Persetujuan berjenjang: kotak masuk persetujuan, pengaturan alur per jenis dokumen, pelimpahan saat tidak di kantor (#58)
- Kode email 8 digit untuk lupa dan ganti password (#57)
- Beranda hanya menampilkan role sendiri, tugas limpahan diringkas (#55)

## 23 November 2026

- Katalog role lengkap, hierarki jabatan, pelimpahan tugas jabatan kosong (#52)
- Keadaan kosong di tengah dan kolom halaman lebih ramping (#51)
- Katalog fitur per file di `docs/fitur/` dan `CLAUDE.md` yang lebih ringkas (#49)
- Hapus kode, skrip, dan dependency yang tidak terpakai (#48)
- Fitur yang belum bisa dipakai disembunyikan (404), halaman error sendiri untuk setiap platform (#47)
- CRM: distribusi lead hybrid bergiliran, antrean manajer, batas waktu respons, halaman lead (#46)
- Notifikasi: lonceng, push ke HP, dan email (#45)
- CMS: tampilan aplikasi, font Work Sans, warna pastel sama dengan portal (#44)
- Jam kerja per role, shift Minggu untuk marketing (#43)
- Persetujuan wajib tanda tangan sidik jari (#42)
- Shortcut beranda bisa diatur per akun (#41)

## 22 November 2026

- Direktori karyawan dengan tab status, pencarian, dan filter role (#40)
- Widget dashboard owner sesuai referensi (#38)
- Rombak portal bergaya pastel, maskot, wilayah server Singapura, data realtime (#37)
- CI: ulangi start Supabase lokal saat registry sibuk (#35)
- Shell portal sesuai referensi, ikon Hugeicons, keadaan kosong baru (#34)
- Perbaikan deploy saat hanya ID organisasi Vercel yang diisi (#33)
- Portal bergaya aplikasi HR: rel ikon, grid shortcut, kartu KPI (#32)
- Website: unduh brosur lewat form lead, harga baru, spesifikasi, gratis BPHTB (#31)
- Dashboard kehadiran owner, persetujuan digital, grafik, dialog bergaya aplikasi (#30)
- Laporan rencana dan hasil kerja harian dengan lampiran (#29)
- Lupa dan ganti password dengan kode email (#28)
- Chat customer service Jaka dengan Gemini, tahap 1 (#27)

## 21 November 2026

- Website: halaman dalam, gambar share untuk setiap halaman, SEO lebih dalam (#26)
- Portal: tampilan aplikasi native, layar memuat, sapaan dua baris (#25)
- Website: desain corporate yang ramah, ikon brand, gambar share (#24)
- Absensi: clock in dan clock out dengan cek wajah, radius GPS, jam kerja (#21)
- Email publik di halaman Kontak, footer, dan data terstruktur (#23)
- Production pindah ke `kisgroup.co.id` (#22)
- Halaman masuk portal dan tampilan portal bergaya aplikasi (#20)
- Panel CMS terpisah dengan akun sendiri, editor berita dan lowongan (#19)
- Portal: shell PWA, multi role, undangan lewat email, aktivasi akun (#17)
- Website: foto banner KPR dan peta footer lebih kecil (#18)
- Website: artikel berita, jenjang karir, proyek sold out (#16)
- Website: hero, foto banner stok, efek hover, peta footer (#14)

## 20 November 2026

- Website corporate dari database (#13)
- Harga hero ringkas "Rp 500 jutaan" (#9)
- Template email khusus hanya dikirim lewat SMTP Brevo (#12)
- Login portal, reset password, dan penjaga role (#8)
- Alur tanpa staging, konten dipindah ke `main` (#11)

## 19 November 2026

- Fondasi Fase 1: Next.js, Supabase, token brand, CI (#5)
- Rencana Fase 0, palet brand, arsitektur, model data (#1)
- Setup proyek, pengaman akun, logo brand, akhir baris LF
