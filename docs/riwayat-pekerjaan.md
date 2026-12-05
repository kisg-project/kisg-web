# Riwayat pekerjaan

Catatan semua pekerjaan yang sudah masuk ke `main` (tayang di production), terbaru di atas. Diperbarui sekaligus setelah beberapa PR tayang (bukan di setiap PR, supaya PR yang berjalan bersamaan tidak saling konflik): tanggal merge, ringkasan dalam bahasa Indonesia, dan nomor PR. Sisa pekerjaan ada di [TODO.md](TODO.md). Catatan versi teknis dalam bahasa Inggris dibuat otomatis oleh release-please di `CHANGELOG.md` saat rilis.

## 5 Desember 2026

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
