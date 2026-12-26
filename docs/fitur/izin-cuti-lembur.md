# Izin, cuti, dan lembur

## Tujuan
Pengajuan ketidakhadiran dan lembur yang otomatis memengaruhi absensi dan gaji.

## Keputusan owner
- Persetujuan memakai tanda tangan digital (sidik jari). Hasilnya otomatis masuk ke absensi dan penggajian.

## Cakupan
- [x] Jenis izin dan cuti yang bisa diatur: cuti tahunan, sakit (lampiran surat dokter), izin, cuti melahirkan, cuti penting, dinas luar, tanpa upah
- [x] Saldo cuti per karyawan: hak tahunan, prorata karyawan baru, sisa tahun lalu dan kedaluwarsanya
- [x] Pengajuan dari PWA dengan lampiran, persetujuan atasan lalu HR atau owner sesuai aturan
- [x] Kalender tim: siapa izin atau cuti hari ini dan minggu ini
- [x] Lembur: pengajuan sebelum lembur, realisasi jam dari absensi, persetujuan, perhitungan upah lembur sesuai aturan ketenagakerjaan
- [x] Batal dan ubah pengajuan sebelum disetujui
- [x] Hari yang disetujui tidak dihitung alpa di absensi
- [x] Laporan izin, cuti, lembur per periode, ekspor PDF dan Excel
- [x] Notifikasi setiap langkah ke penyetuju dan pengaju

## Aturan yang berlaku
- Hak cuti tahunan bawaan 12 hari setelah 12 bulan bekerja (UU 13/2003 jo. PP 35/2021), tahun pertama sebanding sisa bulan. Owner dan manajer HR mengubahnya di menu Jenis dan aturan.
- Sisa cuti bawaan tidak dibawa. Kalau diatur, sisa dibawa sampai akhir bulan pilihan tahun berikutnya dan dipakai lebih dulu.
- Hari cuti dihitung dari hari kerja jadwal karyawan dikurangi hari libur. Cuti melahirkan dan keguguran dihitung hari kalender.
- Pengajuan yang menunggu menahan saldo. Saldo baru terpotong saat persetujuan terakhir dan kembali saat cuti dibatalkan.
- Alur persetujuan: atasan langsung lalu Manajer HR, bisa diubah di pengaturan persetujuan (dokumen Cuti dan izin).
- Hari cuti sehari penuh yang disetujui dan hari libur tidak dihitung belum absen. Cuti setengah hari tetap wajib absen.
- Lembur diajukan karyawan sebelum jam mulai. Atasan langsung atau HR bisa mengajukan untuk karyawan, termasuk lembur yang sudah lewat (paling lambat 30 hari).
- Batas bawaan (PP 35/2021): 4 jam sehari dan 18 jam seminggu di hari kerja, 11 jam di hari libur, minimal 30 menit, tidak boleh di dalam jam kerja jadwal dan tidak di hari cuti sehari penuh. Owner dan manajer HR mengubahnya di menu Aturan.
- Hari libur lembur: hari di luar hari kerja jadwal karyawan atau hari libur nasional dan perusahaan.
- Realisasi diambil dari absensi: irisan jam masuk dan pulang dengan jam lembur yang disetujui, dibulatkan ke bawah (bawaan per 30 menit), paling banyak sama dengan rencana. Lupa clock out tidak dihitung.
- Upah per jam 1/173 dari gaji pokok dan tunjangan tetap kontrak kerja. Pengali hari kerja: jam pertama 1,5 kali, berikutnya 2 kali. Hari libur 6 hari kerja: jam 1 sampai 7 2 kali, jam 8 3 kali, jam 9 dan seterusnya 4 kali. Hari libur 5 hari kerja: jam 1 sampai 8 2 kali, jam 9 3 kali, jam 10 dan seterusnya 4 kali.
- Upah lembur hanya terlihat oleh karyawan itu sendiri, HR, dan finance. Atasan melihat jam tanpa upah.
- Laporan per bulan (menu Laporan di Cuti dan Lembur): rekap per karyawan, daftar cuti dan izin yang disetujui, dan lembur yang disetujui, dengan ekspor Excel dan PDF. HR melihat semua karyawan, atasan melihat timnya, karyawan melihat dirinya sendiri. Hari cuti dihitung hanya yang jatuh di bulan itu.
- Alur persetujuan lembur: atasan langsung lalu Manajer HR (dokumen Lembur). Lembur yang disetujui dibatalkan karyawan sebelum mulai, atau oleh atasan dan HR dengan alasan.

## Data
`leave_settings`, `leave_types`, `public_holidays`, `leave_requests`, `leave_grants` (hak cuti), `leave_usages` (pemakaian saldo). Lembur: `overtime_settings` (batas dan pembulatan), `overtime_requests`. Realisasi, jam dibayar, dan upah dihitung langsung lewat `overtime_details` dari absensi dan kontrak kerja, tidak disalin. Laporan membaca `leave_period_report` (hari cuti di periode) dan `overtime_details`.
