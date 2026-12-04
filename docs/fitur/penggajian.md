# Penggajian dan slip gaji

## Tujuan
Gaji dihitung otomatis dari data absensi, kasbon, dan komisi, disetujui owner, dan slip terkirim ke setiap karyawan.

## Keputusan owner (20 November 2026)
- Hanya keuangan yang membuat draf gaji per periode. Karyawan tidak bisa mengajukan gaji. Jenis pengajuan dana diatur per role.
- Draf terisi otomatis: karyawan aktif, komponen gaji tetap, data absensi (hadir, alpa, terlambat, lembur disetujui), kasbon yang sudah dicairkan, komisi, BPJS dan PPh 21 metode TER. BPJS dan PPh 21 terisi secara default tapi bisa dikosongkan atau dikoreksi per baris dan dimatikan di pengaturan perusahaan atau per karyawan.
- Alur: keuangan mengajukan, owner menyetujui dengan persetujuan digital (periode terkunci, koreksi lewat revisi), keuangan menandai sudah dibayar dengan bukti, lalu klik "Kirim slip gaji".
- Slip terkirim sebagai notifikasi push, email berisi ringkasan dan lampiran PDF slip berkop (berpassword, default tanggal lahir), dan menu "Slip gaji saya". Status kirim per karyawan dan tombol kirim ulang.
- Data gaji hanya terlihat oleh keuangan, owner, dan karyawan pemilik slip. Semua aksi tercatat di `audit_log`.
- 23 November 2026: pembayaran lewat transfer manual dengan unggah bukti (tanpa payment gateway).

## Sinkron otomatis antarmodul
Tidak ada input ulang. Jam kerja dari pengaturan Jam kerja owner (`private.effective_schedule`: karyawan, lalu titik, lalu perusahaan). Hadir, terlambat, pulang awal, dan lupa clock out dari absensi. Izin, cuti, dan lembur dari pengajuan yang disetujui. Kasbon dari pengajuan dana yang dicairkan. Komisi dari closing di CRM. Gaji yang disetujui menjadi jurnal di keuangan.

## Usulan aturan absensi ke gaji (menunggu persetujuan owner)
KIS belum punya aturan tertulis. Usulan default berikut bisa diubah owner di pengaturan, dan wajib dituangkan di peraturan perusahaan atau perjanjian kerja supaya potongan sah.
- Toleransi terlambat 15 menit (sudah menjadi bawaan jam kerja). Di dalam toleransi tidak dipotong.
- Lewat toleransi: dipotong per menit dari jam masuk jadwal, upah per menit = upah harian ÷ menit kerja hari itu. Upah harian = (gaji pokok + tunjangan tetap) ÷ hari kerja periode itu sesuai jadwal karyawan.
- Terlambat atau pulang awal lebih dari 4 jam dihitung setengah hari.
- Pulang awal tanpa izin: dipotong per menit, sama dengan terlambat.
- Uang makan dan transport tetap dibayar selama hadir. Tidak dibayar saat alpa.
- Alpa (tanpa izin dan tanpa absen): dipotong satu upah harian per hari.
- Terlambat 3 kali dalam sebulan: pengingat otomatis ke karyawan dan atasan (bukan tambahan denda).
- Batas total potongan absensi per bulan mengikuti batas potongan upah di PP 36/2021 (dicek ulang saat dibangun).

## Cakupan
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
- [ ] Jurnal otomatis ke akuntansi (lihat [keuangan-akuntansi.md](keuangan-akuntansi.md))

## Test
Perhitungan BPJS, PPh 21, dan potongan absensi diuji unit test dengan contoh angka dari aturan resmi. pgTAP: slip hanya terlihat oleh pemiliknya, keuangan, dan owner.

## Data dari owner
- Struktur gaji, apakah KIS memakai BPJS dan memotong PPh 21, tanggal gajian.
- Aturan potongan terlambat dan alpa yang berlaku sekarang, tanggal cut-off, uang makan dan transport per hadir atau tetap, jenis izin yang dibayar.
