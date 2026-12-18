# HR dan karyawan

## Tujuan
Seluruh data dan siklus karyawan, dari lamaran sampai keluar, setara Mekari Talenta.

## Keputusan owner
- 22 November 2026: halaman karyawan mengikuti referensi "Employment" (tab status, cari, filter role, halaman).
- Data sensitif (rekening, NPWP, BPJS) hanya terlihat oleh keuangan, owner, dan karyawan itu sendiri.
- NIP otomatis (misal `KIS-2026-0001`) dan kartu pegawai digital.
- Kartu pegawai dan halaman verifikasinya hanya mencantumkan jabatan utama, jabatan rangkap tidak (keputusan owner, 17 Desember 2026). Jabatan utama adalah jabatan aktif yang role bawaannya sama dengan role utama akun, kalau tidak ada yang cocok dipilih jabatan tertinggi lalu yang paling lama dipegang (`private.primary_position`).
- 17 Desember 2026: karyawan mengisi sendiri data pribadi, keluarga, rekening, NPWP, dan BPJS di Akun saya. Owner dan HR bisa mengubah data pribadi, owner dan keuangan bisa mengubah data sensitif. Semua perubahan tercatat di audit.
- 17 Desember 2026: status kerja tetap, kontrak, masa percobaan, harian, dan magang. Kontrak, masa percobaan, dan magang wajib punya tanggal berakhir, dan owner serta manajer HR mendapat pengingat 30 hari sebelumnya.

- 17 Desember 2026: rekrutmen memakai enam tahap: Baru, Seleksi berkas, Wawancara, Penawaran, Diterima, Ditolak. Setiap pindah tahap tercatat (siapa, kapan, catatan). Wawancara bisa beberapa tahap, masing-masing dengan pewawancara, jadwal, nilai 1 sampai 5, hasil, dan catatan. Penawaran hanya lewat offering letter, Diterima hanya lewat tombol Jadikan karyawan (owner), yang membuat akun dan menyalin status kerja, tanggal mulai, dan tanggal berakhir dari offering letter ke profil kerja.
- 17 Desember 2026: pelamar menerima email undangan wawancara, pemberitahuan tidak lolos, dan offering letter PDF. HR bisa memilih tidak mengirim email di setiap aksi. Email dikirim dari `notifikasi@` dengan alamat balasan `corporate@`.

- 17 Desember 2026: checklist onboarding dan offboarding memakai template yang diatur owner dan HR: nama tugas, pihak yang mengerjakan (HR, keuangan, IT dan umum, atasan langsung, karyawan), dan tenggat dalam hari dari tanggal masuk atau hari kerja terakhir. Onboarding dibuat otomatis saat akun karyawan dibuat. Offboarding dimulai HR, wajib berisi tugas otomatis pengembalian aset (selesai saat tidak ada aset yang dipegang) dan exit interview (diisi karyawan atau HR, hanya dibaca owner dan HR). Akun dinonaktifkan otomatis setelah hari kerja terakhir lewat dan semua tugas selesai. Pihak yang tidak ada pemegangnya tidak dikirimi notifikasi; owner melihat semuanya di halaman Onboarding.
- 18 Desember 2026: kontrak kerja dibuat HR dari template pasal per status kerja (draf awal mengikuti PP 35/2021, bisa diubah owner dan manajer HR, wajib diperiksa owner atau konsultan hukum sebelum dipakai). Alurnya: HR mengajukan, owner menyetujui di Persetujuan dengan cap digital, karyawan membaca dan menandatangani di Akun saya (sidik jari atau wajah) atau meminta perbaikan, lalu HR mengunggah PDF yang sudah dicetak dan diberi meterai Rp10.000 beserta nomor seri meterainya. Kontrak baru berlaku setelah unggahan itu, pada tanggal mulainya. Gaji pokok dan tunjangan tetap di kontrak yang berlaku menjadi sumber gaji untuk penggajian. Satu karyawan hanya punya satu kontrak dalam proses dan satu kontrak berlaku; kontrak lama otomatis menjadi riwayat.
- 18 Desember 2026: mutasi, promosi, demosi, dan penyesuaian gaji diajukan HR dengan tanggal berlaku dan alasan, lalu disetujui owner di Persetujuan dengan cap digital (rantai bisa diatur di Alur persetujuan). Saat berlaku, jabatan lama dilepas dan jabatan baru dipasang, role akun mengikuti jabatan baru (role utama ikut pindah, role dari jabatan rangkap lain tetap), dan lokasi kerja serta atasan langsung diperbarui. Perubahan yang tanggalnya belum tiba berstatus terjadwal dan diterapkan otomatis setiap tengah malam WIB. Karyawan menerima surat keputusan PDF bernomor (`SK-TAHUN-NOMOR`) di Akun saya. Gaji pokok dan tunjangan tetap terbaru, dari kontrak atau dari surat keputusan, dibaca penggajian lewat `employee_compensation`.
- 18 Desember 2026: penilaian kinerja per semester (Januari sampai Juni, Juli sampai Desember). HR membuka periode, lalu semua karyawan aktif kecuali owner ikut dinilai. Atasan langsung menyusun sasaran kerja berbobot (total 100 persen), karyawan menilai diri sendiri, atasan memberi nilai dan catatan, lalu HR mengunci hasilnya atau mengembalikannya ke atasan. Karyawan melihat dan menyetujui hasil di menu Penilaian kinerja. Kompetensi diambil dari template per jabatan yang diatur owner dan manajer HR, dengan template bawaan untuk jabatan tanpa template sendiri. Skala 1 sampai 5. Nilai akhir = bobot sasaran x nilai sasaran + bobot kompetensi x nilai kompetensi (bawaan 60:40, diubah owner, berlaku untuk periode berikutnya), predikat A (4,50 ke atas), B (3,50), C (2,50), D (1,50), E. Karyawan tanpa atasan langsung dinilai HR. Nilai atasan tersembunyi dari karyawan sampai hasil dikunci. Sasaran marketing yang angkanya ada di CRM terisi otomatis setelah modul KPI marketing selesai.
- 18 Desember 2026: surat peringatan diajukan atasan langsung atau HR dengan pelanggaran, kronologi, tanggal kejadian (paling lama setahun lalu), dan bukti (foto atau PDF, paling banyak 5), lalu disetujui owner di Persetujuan dengan cap digital. Karyawan baru melihat surat setelah terbit, menerima PDF bernomor (`SP-TAHUN-NOMOR`) di Akun saya, dan menandatangani tanda terima (sidik jari atau wajah) dengan tanggapan opsional. Kalau karyawan menolak menandatangani, HR mencatat kejadian dan saksinya, dan surat tetap berlaku. Masa berlaku 6 bulan sejak terbit (PP 35/2021, `hr_settings.warning_valid_months`). Selama masih ada SP aktif, SP baru otomatis naik satu tingkat (SP1, SP2, lalu SP3), dan HR boleh langsung memilih tingkat lebih tinggi untuk pelanggaran berat. SP3 aktif ditandai sebagai dasar pemutusan hubungan kerja. SP yang lewat masa berlakunya otomatis menjadi riwayat dan karyawan serta pengaju diberi tahu. HR bisa mencabut SP yang sudah terbit dengan alasan.

## Cakupan
Direktori dan profil
- [x] Direktori karyawan: tab status, cari, filter role, halaman, undang, ubah role, nonaktifkan, reset sidik jari
- [x] Profil kerja: jabatan, departemen, status (tetap, kontrak, masa percobaan, harian, magang), tanggal masuk, atasan langsung, lokasi kerja
- [x] Data pribadi: tanggal lahir, alamat, kontak darurat, pendidikan, keluarga (untuk BPJS dan PPh)
- [x] Data sensitif: rekening bank, NPWP, BPJS Kesehatan dan Ketenagakerjaan
- [x] Dokumen karyawan di bucket privat (KTP, KK, ijazah, kontrak) dengan masa berlaku
- [x] Struktur perusahaan dan bagan (`/portal/owner/struktur`), atasan, tim dan penugasan per proyek (`/portal/owner/tim`)
- [x] NIP otomatis (`PREFIX-TAHUN-NOMOR`, prefix di `hr_settings`), kartu pegawai digital dengan QR verifikasi (`/verifikasi/karyawan/[token]`, token acak yang diganti saat terbit ulang), PDF ukuran kartu CR80, kolom UID RFID

Siklus karyawan
- [x] Rekrutmen (`/portal/rekrutmen`): lowongan dari CMS, lamaran dari website, tahap seleksi, jadwal wawancara, catatan penilaian (`/portal/wawancara`), offering letter PDF, lalu jadi akun karyawan
- [x] Onboarding: checklist (dokumen, akun, aset, pengenalan), offboarding: checklist, serah terima aset, exit interview (`/portal/onboarding`, template diatur owner dan HR, checklist saya di Akun saya, akun nonaktif otomatis setelah hari kerja terakhir)
- [x] Kontrak kerja PDF bermeterai, riwayat kontrak, pengingat kontrak habis 30 hari sebelumnya (`/portal/kontrak`, template pasal per status, persetujuan owner, tanda tangan karyawan di Akun saya, unggah PDF bermeterai, riwayat di profil karyawan)
- [x] Mutasi, promosi, perubahan gaji dengan persetujuan dan riwayat (`/portal/mutasi`, persetujuan owner, berlaku otomatis pada tanggalnya, role ikut jabatan, surat keputusan PDF di Akun saya, riwayat di profil karyawan)
- [x] Penilaian kinerja periodik (KPI dan kompetensi), dihubungkan ke [marketing-kpi.md](marketing-kpi.md)
- [x] Surat peringatan (SP1 sampai SP3) dengan masa berlaku (`/portal/surat-peringatan`, atasan atau HR mengajukan dengan bukti, persetujuan owner, naik tingkat otomatis, tanda terima di Akun saya, riwayat di profil karyawan)
- [ ] Pelatihan dan sertifikasi dengan masa berlaku
- [x] Aset yang dipegang karyawan (laptop, HP, kendaraan) di Akun saya dan profil karyawan, dengan konfirmasi terima dan berita acara, terhubung ke [administrasi.md](administrasi.md)
- [ ] Surat keterangan kerja dan surat lain dari template, bernomor
- [ ] Pengumuman perusahaan dengan tanda sudah dibaca

## Data
`profiles`, `user_roles`, `teams`, `team_members`, `employee_profiles` (NIP, status kerja, tanggal masuk dan berakhir, lokasi, atasan), `employee_personal`, `employee_family`, `employee_sensitive` (hanya pemilik, owner, keuangan), `employee_documents` (bucket privat `employee-documents`, masa berlaku dan pengingat), `hr_settings`, `employment_contracts` dan `employment_contract_templates` (kontrak dan template pasal), `employment_changes` (mutasi, promosi, perubahan gaji), view `employee_compensation` (gaji terbaru), `warning_letters` dan `warning_letter_evidence` (surat peringatan dan bukti di bucket privat `warning-evidence`). Tabel baru (rencana): `trainings`.

## Test
`e2e/owner/karyawan.spec.ts`, `e2e/owner/karyawan-profil.spec.ts`, `e2e/owner/kartu-pegawai.spec.ts`, `e2e/owner/tim.spec.ts`, `e2e/owner/kontrak.spec.ts`, `e2e/owner/mutasi.spec.ts`, `supabase/tests/database/56_employee_profiles.test.sql`, `57_employee_documents.test.sql`, `58_employee_cards.test.sql`, `59_teams_projects.test.sql`, `63_employment_contracts.test.sql`, `64_employment_changes.test.sql`, `e2e/owner/surat-peringatan.spec.ts`, `66_warning_letters.test.sql`.

## Data dari owner
- Struktur jabatan dan departemen, status kerja tiap karyawan, apakah memakai kartu RFID fisik.
