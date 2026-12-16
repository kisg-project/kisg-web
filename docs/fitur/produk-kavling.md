# Produk, kavling, dan price list

## Tujuan
Satu sumber data untuk setiap unit yang dijual: lokasi kavling, tipe, status, dan harga.

## Keputusan owner
- Status unit: tersedia, hold, booking, terjual (`src/config/units.ts`, enum `unit_status`).
- 22 November 2026: harga ringkas di website, harga lengkap di detail unit.
- 18 Desember 2026: harga kavling dihitung dari harga dasar per tipe ditambah tambahan hook atau depan taman dan kelebihan tanah per m2, boleh diberi harga khusus per kavling. Daftar harga baru hanya mengubah unit tersedia dan hold. Unit booking dan terjual tetap memakai harga transaksi, dan unit yang kembali tersedia memakai harga yang berlaku.

## Cakupan
- [x] Tabel `projects`, `unit_types`, `units` dan status unit
- [x] Sorotan tipe unit di halaman proyek website
- [x] Struktur proyek, cluster, blok, kavling: luas tanah dan bangunan, hadap, posisi (hook, standar, depan taman), kelebihan tanah
- [x] Spesifikasi teknis per tipe dan denah (halaman Tipe unit di CRM, denah tampil di website)
- [x] Price list berversi per tipe dan per kavling (tambahan hook, kelebihan tanah), kenaikan harga terjadwal dengan persetujuan owner, riwayat harga
- [x] Siteplan interaktif SVG: warna per status, klik kavling untuk detail, dipakai di portal dan website
- [x] Hold unit dengan batas waktu dan pelepasan otomatis (lama hold dan batas per orang diatur owner, penguncian baris di `hold_unit`, pg_cron `release_expired_holds` tiap 5 menit dengan notifikasi ke penahan)
- [x] Stok unit per proyek dan per tipe, laporan unit terjual, sisa, dan nilai persediaan (halaman Stok unit di CRM, ekspor PDF dan Excel menyusul bersama modul ekspor)
- [ ] Kelola dari portal (owner, manajer marketing) dan CMS (konten publik)

## Data
`projects`, `unit_types`, `units`, `price_lists`, `price_list_items`, `price_list_overrides`, `unit_price_history`. Tabel baru (rencana): `clusters`, `blocks`, `unit_holds`.

## Risiko teknis
- Siteplan tidak perlu digambar ulang (keputusan owner, 6 Desember 2026): owner atau manajer marketing mengunggah gambar siteplan per proyek di `/portal/crm/siteplan/atur`, lalu menandai sudut setiap kavling di atas gambar. Titik disimpan relatif terhadap gambar (`units.siteplan_points`), jadi tetap pas di semua ukuran layar. Warna kavling mengikuti status unit langsung dari stok.
- Booking bersamaan: penguncian baris di fungsi `book_unit()`, diuji dengan dua browser paralel.

## Data dari owner
- Siteplan, daftar kavling dengan luas dan hadap, price list resmi.
