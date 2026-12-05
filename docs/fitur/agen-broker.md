# Agen dan broker

## Tujuan
Agen properti dan freelance ikut menjual dengan aturan jelas, tanpa rebutan konsumen.

## Keputusan owner
- 23 November 2026: KIS bekerja sama dengan agen atau broker eksternal di luar marketing internal.
- 5 Desember 2026: portal agen di alamat terpisah `agen.kisgroup.co.id` dengan tampilan dan menu sendiri (pola seperti CMS). Akun agen tidak pernah bisa membuka portal karyawan.
- 5 Desember 2026: owner menyalakan dan mematikan portal agen dari halaman Agen dan broker. Bawaan mati karena KIS belum punya agen. Saat mati, alamat agen tampil 404 dan agen tidak bisa masuk.
- 5 Desember 2026: akun agen hanya dibuat owner lewat undangan email. Tidak ada pendaftaran mandiri.
- 5 Desember 2026: masa perlindungan klaim calon pembeli 30 hari, bisa diubah owner (1 sampai 180 hari).
- 5 Desember 2026: modul agen dibangun lengkap (tanpa MVP), dipecah menjadi PR berurutan: fondasi, klaim konsumen, komisi, referral.

## Cara menyalakan alamat agen (sekali, oleh owner)
1. Cloudflare, DNS `kisgroup.co.id`: tambah record `CNAME` nama `agen`, isi `d23406d690f9b87e.vercel-dns-017.com` (sama dengan `company` dan `cms`), proxy mati (awan abu-abu).
2. Vercel, project kisg-web, Settings, Domains: tambah `agen.kisgroup.co.id`.
3. Vercel, Settings, Environment Variables (Production): `AGENT_HOST` = `agen.kisgroup.co.id`, lalu deploy ulang.
4. Sebelum langkah ini selesai, portal agen tetap bisa dibuka di `kisgroup.co.id/agen`.

## Cakupan
- [x] Pendaftaran agen (kantor agen atau perorangan) dengan data, rekening, NPWP, perjanjian kerja sama PDF, persetujuan owner
- [ ] Portal agen terpisah dari portal karyawan: daftar unit tersedia, harga, materi promosi, siteplan
- [x] Daftarkan calon pembeli dengan perlindungan klaim: nomor HP yang sudah ada di CRM ditolak, masa klaim berlaku sekian hari
- [x] Pantau status konsumen yang didaftarkan (tanpa melihat data lead lain)
- [x] Skema komisi agen per proyek dan tipe, cair sesuai pembayaran konsumen, potong PPh
- [x] Riwayat dan bukti pembayaran komisi
- [x] Program referral konsumen lama: kode referral, hadiah setelah akad
- [x] Peringkat dan laporan per agen

## Data
Sudah ada: `agent_settings`, `agents`, `agent_finance`, `agent_claims` (lihat `docs/data-model.md`). Sudah ada juga: `agent_commission_schemes`, `agent_commissions`, `agent_commission_payouts`. Referral: `referral_settings`, `referral_codes`, `referral_rewards`.

Aturan klaim: nomor HP yang sudah ada di CRM ditolak, maksimal 30 konsumen per agen per hari, klaim terkunci (closing) saat lead masuk tahap booking fee, batal saat lead batal, kedaluwarsa otomatis lewat `expire_agent_claims` (pg_cron tiap jam, pengingat ke agen 3 hari sebelum berakhir). Owner dan manajer marketing bisa memperpanjang (1 sampai 90 hari) atau membatalkan klaim dengan alasan. Siteplan di portal agen menyusul fitur siteplan interaktif di `produk-kavling.md`.

## Data dari owner
- Daftar agen yang sudah bekerja sama, skema komisi agen, masa klaim konsumen.

Aturan komisi: skema per proyek dan tipe (persen dari harga jual atau nominal per unit), dibagi termin booking dan termin akad. Komisi dibuat otomatis saat klaim closing. Keuangan menetapkan harga jual, sistem menghitung termin dan PPh (tarif perorangan atau kantor agen, dengan atau tanpa NPWP, diatur owner; bawaan 2,5%, 3%, 2%, 4%, perlu dicek konsultan pajak). Termin booking langsung siap, termin akad siap saat lead mencapai akad. Owner menyetujui, keuangan mencatat transfer dengan bukti di bucket privat, agen menerima notifikasi dan bisa melihat buktinya. Konsumen batal: termin yang belum dibayar ikut batal. Saat modul jadwal pembayaran konsumen dibangun, termin dihubungkan ke pembayaran nyata. Ekspor PDF dan Excel laporan agen menunggu persetujuan library ekspor (Fase 8).
Aturan referral (keputusan teknis, menunggu nominal hadiah dari owner): program bawaan mati, owner menyalakan dan menentukan hadiah per pembeli yang akad. Marketing membuat kode untuk konsumen lama (satu nomor HP satu kode aktif, format KIS + 5 karakter) dan membagikan tautan `kisgroup.co.id/?ref=KODE`. Lead baru dari website yang membawa kode itu tertaut otomatis. Owner atau manajer marketing bisa menautkan kode manual dari detail lead (walk in). Lead agen, lead yang sudah akad atau batal, dan pemilik kode sendiri tidak bisa memakai kode. Hadiah siap saat lead akad, disetujui owner, dibayar keuangan dengan bukti di bucket privat `referral-proofs`, batal kalau lead batal.