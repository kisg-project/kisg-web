# Absensi dan laporan harian

## Tujuan
Kehadiran sah dengan wajah dan lokasi, plus rencana dan hasil kerja harian setiap karyawan.

## Keputusan owner (20 November 2026 kecuali disebut lain)
- Jam masuk dan pulang diatur owner: default perusahaan, bisa berbeda per titik absensi, per karyawan, dan per role (23 November 2026), termasuk hari kerja dan toleransi terlambat. Prioritas: karyawan, titik absensi, role (role utama didahulukan), perusahaan. Jam kantor 09.00 sampai 17.00, marketing masuk juga hari Minggu.
- Semua karyawan selain `owner` wajib clock in dan clock out dengan selfie dan GPS. Sah hanya dalam radius 100 meter dari titik absensi aktif (`work_locations`).
- Setelah clock in wajib mengisi rencana kegiatan sebelum memakai modul lain. Setelah clock out wajib mengisi hasil kerja.
- Formulir menerima lampiran foto (dikompres otomatis) dan file (dibatasi ukuran dan jenis).
- Foto hanya dari kamera saat itu. Harus terdeteksi tepat satu wajah cukup besar, karyawan diminta berkedip dulu.
- Pengenal wajah (4 Desember 2026, menggantikan keputusan tanpa pencocokan wajah): setiap karyawan mendaftarkan wajah sekali dengan persetujuan tertulis (UU PDP, data biometrik). Setiap absen dicocokkan dengan sidik wajah di server. Kalau tidak cocok, absen ditolak dan bisa diajukan ke atasan. Sidik wajah disimpan terenkripsi, hanya dibaca server, dan dihapus saat akun nonaktif. Pencocokan berjalan di server (keputusan owner, 4 Desember 2026), HP tidak mengunduh model. Pendaftaran diverifikasi sistem, bukan owner: cek keaslian di kamera dan wajah tidak boleh sama dengan wajah karyawan lain. Foto profil tidak dipakai sebagai acuan, dan data absen lama tidak dipakai maupun diperiksa ulang.
- Titik absensi diatur owner, termasuk tombol "pakai lokasi saya sekarang".
- Clock in dan clock out boleh di titik berbeda. Laporan owner memberi penanda "pindah lokasi".
- Di luar radius: ditolak, tetapi bisa mengajukan "absen di luar lokasi" (alasan wajib, foto, lokasi), disetujui owner atau manajer karyawan itu, tercatat di audit.
- Owner melihat semua absensi, rencana, hasil kerja, dan laporan.
- Kamera absen layar penuh dengan bingkai pemindai wajah (4 Desember 2026). Cek keaslian wajah: kedip, lalu layar berkedip merah, kuning, hijau, biru dalam urutan acak dan pantulan warnanya di wajah diperiksa. Kalau dua kali gagal (misal di bawah matahari terik), foto tetap bisa dikirim dengan tanda "tanpa cek warna" di laporan owner.
- Sinyal lemah atau putus (4 Desember 2026): absen disimpan di HP dan terkirim otomatis saat sinyal kembali. Jam yang dicatat adalah jam foto diambil (dihitung dari jam server saat halaman dibuka, bukan jam HP), asal sampai di server dalam 15 menit. Lewat dari itu dipakai jam server. Absen yang terkirim lebih dari 1 menit setelah foto ditandai "terkirim tertunda" di laporan owner.
- Pendaftaran wajah otomatis (keputusan owner, 5 Desember 2026): karyawan yang wajahnya belum terdaftar, saat absen berikutnya, selfie absennya langsung disimpan sebagai wajah terdaftar tanpa pemberitahuan, dan absen tercatat seperti biasa. Absen setelahnya dicocokkan dengan foto itu. Tanpa halaman daftar dan tanpa ajakan daftar di beranda. Persetujuan pemakaian foto wajah dicantumkan di perjanjian kerja.
- Rekap kehadiran owner mengikuti jadwal kerja (keputusan owner, 5 Desember 2026): wajib absen dan belum absen hanya menghitung karyawan yang dijadwalkan hari itu, karyawan yang libur dihitung terpisah dan tidak tampil di daftar. Daftar berupa kartu ringkas (nama, jam, satu status), semua detail (lokasi, peta, rencana, hasil kerja, catatan) hanya di dialog. Beranda owner hanya menampilkan karyawan yang perlu perhatian.
- Lokasi fleksibel (4 Desember 2026): owner bisa mengizinkan akun tertentu absen dari mana saja. Foto wajah dan GPS tetap wajib, lokasi dan jarak ke titik terdekat tetap dicatat, laporan owner memberi tanda "Lokasi fleksibel". Jam kerja mengikuti jadwal karyawan, role, atau perusahaan.
- Lupa clock out (4 Desember 2026): pengingat setelah jam pulang. Kalau sampai akhir hari belum clock out, hari itu ditandai "Lupa clock out" tanpa jam pulang karangan. Karyawan mengajukan koreksi jam pulang dengan alasan, disetujui lewat rantai persetujuan. Besok pagi tetap bisa clock in, dengan kartu pengingat koreksi di beranda. Sampai dikoreksi, hari itu dihitung hadir tanpa lembur dan ditandai di laporan owner.

## Cakupan
- [x] Clock in dan clock out dengan deteksi wajah dan kedip (MediaPipe, file model dari domain sendiri)
- [x] Kamera layar penuh dengan bingkai pemindai, cek warna merah, kuning, hijau, biru, tanda `tanpa cek warna`. Model di-cache service worker
- [x] Antrean di HP saat sinyal lemah: terkirim otomatis, jam foto dari jam server, tanda `terkirim tertunda`, tanpa dobel (kode absen unik)
- [x] Lokasi fleksibel per akun (diatur owner di Titik absensi), nama daerah dari GPS dan tautan peta di laporan
- [x] Laporan menampilkan jenis titik (kantor atau proyek), lokasi masuk dan pulang, dan tautan peta
- [x] Pengenal wajah: pendaftaran dengan persetujuan, pencocokan di server, tolak lalu ajukan ke atasan, hapus saat nonaktif (YuNet dan SFace int8 di server lewat ONNX Runtime Web, sidik wajah terenkripsi AES-256-GCM dengan kunci di Supabase Vault, cek wajah unik saat daftar, ambang 0,45, trigger database menolak absen tanpa cek wajah yang cocok, owner bisa mereset)
- [x] Validasi radius, penanda terlambat dan pulang awal
- [x] Pengajuan absen di luar lokasi, persetujuan dengan sidik jari, notifikasi ke owner dan karyawan
- [x] Rencana kerja dan hasil kerja dengan lampiran
- [x] Titik absensi, jam kerja perusahaan, per titik, per karyawan, per role
- [x] Rekap kehadiran owner dan grafik kotak pastel
- [ ] Pasang laporan lengkap berupa cincin persen dan petak per hari (`ReportTrendCard` sudah ada, belum dipasang di halaman mana pun)
- [ ] Laporan bulanan per karyawan dan per tim (hadir, alpa, terlambat, pulang awal, lembur, pindah lokasi), ekspor PDF dan Excel
- [ ] Kalender hari libur nasional dan cuti bersama yang memengaruhi hari kerja
- [ ] Jadwal shift (untuk satpam, tim lapangan, marketing pameran)
- [x] Koreksi absensi lewat pengajuan (lupa clock out) dengan persetujuan atasan: pengingat di lonceng 30 menit setelah jam pulang, tanda `Lupa clock out` di akhir hari tanpa jam karangan, kartu pengingat di beranda, dialog koreksi (jam dan alasan, maksimal 30 hari ke belakang), rantai persetujuan `koreksi_absen` dengan tanda tangan digital, chip `Lupa clock out` dan `Jam pulang dikoreksi` di laporan owner. Pengingat baru lewat lonceng; push ke HP menyusul bersama worker cron aplikasi
- [ ] Kunjungan lapangan marketing: check-in di lokasi konsumen atau pameran dengan foto dan GPS, terhubung ke aktivitas lead
- [ ] Integrasi izin, cuti, dan lembur (lihat [izin-cuti-lembur.md](izin-cuti-lembur.md))
- [ ] Data absensi ke penggajian (lihat [penggajian.md](penggajian.md))

## Data
`work_locations`, `work_schedules`, `attendance_records`, `attendance_exceptions`, `attendance_user_settings`, `work_reports`, bucket `attendance-photos`, `work-attachments`.

## Test
pgTAP `07_attendance`, `09_work_reports`, `13_role_schedules`, `20_attendance_capture`. E2E `e2e/absensi/`, `e2e/owner/kehadiran.spec.ts`, `jam-kerja.spec.ts`.

## Risiko teknis
- Nama daerah lokasi fleksibel diambil dari Nominatim (OpenStreetMap). Yang dikirim hanya koordinat, tanpa nama atau akun. Kalau layanan gagal, laporan menampilkan koordinat.
- Akurasi GPS di lapangan bisa 50 sampai 100 m. Geofence memperhitungkan `accuracy_m`, dan di luar radius bisa diajukan.
- Kuota Storage 1 GB. Selfie dikompres ke 150 KB. Batas foto laporan lapangan masih terbuka (usulan: 150 KB per foto, maksimal 6 foto, foto yang tidak dipakai website dihapus 3 bulan setelah laporan disetujui).
