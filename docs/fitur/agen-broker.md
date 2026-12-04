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
- [ ] Daftarkan calon pembeli dengan perlindungan klaim: nomor HP yang sudah ada di CRM ditolak, masa klaim berlaku sekian hari
- [ ] Pantau status konsumen yang didaftarkan (tanpa melihat data lead lain)
- [ ] Skema komisi agen per proyek dan tipe, cair sesuai pembayaran konsumen, potong PPh
- [ ] Riwayat dan bukti pembayaran komisi
- [ ] Program referral konsumen lama: kode referral, hadiah setelah akad
- [ ] Peringkat dan laporan per agen

## Data
Sudah ada: `agent_settings`, `agents`, `agent_finance` (lihat `docs/data-model.md`). Rencana: `agent_claims`, `referral_codes`, `commissions` (bersama CRM).

## Data dari owner
- Daftar agen yang sudah bekerja sama, skema komisi agen, masa klaim konsumen.
