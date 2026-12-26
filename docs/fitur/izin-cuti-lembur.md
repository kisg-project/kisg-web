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
- [ ] Lembur: pengajuan sebelum lembur, realisasi jam dari absensi, persetujuan, perhitungan upah lembur sesuai aturan ketenagakerjaan
- [x] Batal dan ubah pengajuan sebelum disetujui
- [x] Hari yang disetujui tidak dihitung alpa di absensi
- [ ] Laporan izin, cuti, lembur per periode, ekspor PDF dan Excel
- [x] Notifikasi setiap langkah ke penyetuju dan pengaju

## Aturan yang berlaku
- Hak cuti tahunan bawaan 12 hari setelah 12 bulan bekerja (UU 13/2003 jo. PP 35/2021), tahun pertama sebanding sisa bulan. Owner dan manajer HR mengubahnya di menu Jenis dan aturan.
- Sisa cuti bawaan tidak dibawa. Kalau diatur, sisa dibawa sampai akhir bulan pilihan tahun berikutnya dan dipakai lebih dulu.
- Hari cuti dihitung dari hari kerja jadwal karyawan dikurangi hari libur. Cuti melahirkan dan keguguran dihitung hari kalender.
- Pengajuan yang menunggu menahan saldo. Saldo baru terpotong saat persetujuan terakhir dan kembali saat cuti dibatalkan.
- Alur persetujuan: atasan langsung lalu Manajer HR, bisa diubah di pengaturan persetujuan (dokumen Cuti dan izin).
- Hari cuti sehari penuh yang disetujui dan hari libur tidak dihitung belum absen. Cuti setengah hari tetap wajib absen.

## Data
`leave_settings`, `leave_types`, `public_holidays`, `leave_requests`, `leave_grants` (hak cuti), `leave_usages` (pemakaian saldo). Lembur (rencana): `overtime_requests`.
