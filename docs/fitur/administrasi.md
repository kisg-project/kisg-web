# Administrasi kantor

## Tujuan
Pekerjaan kantor yang selama ini memakai Word, Excel, dan kertas pindah ke aplikasi.

## Keputusan owner
- 17 Desember 2026: modul aset dibangun sebelum onboarding dan offboarding. Offboarding tidak bisa selesai selama karyawan masih memegang aset.
- 17 Desember 2026: aset dikelola owner, HR, dan keuangan. Karyawan melihat aset yang dipegangnya di Akun saya dan wajib mengonfirmasi terima. Aset dengan kondisi selain Baik saat dikembalikan otomatis masuk perbaikan. Aset yang sudah pernah diserahkan tidak bisa dihapus, hanya dilepas (dijual, hilang, rusak total, dihibahkan) dengan alasan.

## Cakupan
- [ ] Notulen rapat (MoM): agenda, peserta, keputusan, tindak lanjut yang otomatis menjadi tugas (PIC dan tenggat), PDF
- [ ] Tugas lintas divisi: penugasan, tenggat, status, komentar, lampiran, pengingat
- [ ] Surat masuk dan keluar bernomor otomatis dari template, disposisi, arsip
- [ ] Arsip dokumen perusahaan dengan folder, hak akses, dan pencarian
- [x] Aset perusahaan (`/portal/aset`): kendaraan, laptop, HP, peralatan, foto, pemegang dengan berita acara serah terima (BAST PDF, konfirmasi penerima), pengembalian, perbaikan, pelepasan, lokasi, penyusutan garis lurus dan jadwalnya. Jurnal penyusutan menyusul di [keuangan-akuntansi.md](keuangan-akuntansi.md)
- [ ] Peminjaman kendaraan dan ruang rapat dengan kalender
- [ ] Perawatan aset dan kendaraan terjadwal (servis, pajak kendaraan)
- [ ] Pengumuman perusahaan dengan tanda sudah dibaca
- [ ] Kalender perusahaan (rapat, event, libur)

## Data
Tabel baru (rencana): `meetings`, `meeting_actions`, `tasks`, `letters`, `document_folders`, `assets`, `asset_bookings`, `announcements`.
