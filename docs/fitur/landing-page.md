# Landing page iklan (`/lp/[slug]`)

## Tujuan
Halaman konversi untuk kampanye Meta Ads, disusun dari blok di CMS tanpa coding.

## Keputusan owner
- Layout minimal tanpa navigasi utama. Aturan SEO dan responsif sama dengan website (`CLAUDE.md` bagian 6).
- 23 Desember 2026: landing page berorientasi closing dan SEO maksimal, dengan gaya corporate yang sama dengan website. Header hanya logo dan tombol WhatsApp. Hero berisi harga ringkas dan form singkat (nama dan WhatsApp) di layar pertama. Di HP ada bar bawah WhatsApp dan Minta penawaran. Data proyek (tipe, harga, galeri, lokasi, FAQ) dibaca dari proyek, bukan diketik ulang di blok.
- 25 Desember 2026: landing page bawaan `/lp/sejahtera-green-village` dibuat lewat migrasi (terbit, judul SEO berkata kunci lokasi, tombol "Minta daftar harga", urutan blok harga, galeri, simulasi KPR, lokasi, FAQ, form, WhatsApp). Landing page berikutnya dibuat sendiri oleh pengguna CMS. Biaya iklan dan biaya per lead dikerjakan sekalian integrasi Meta, tanpa input manual.
- Halaman tayang kalau statusnya terbit, atau terjadwal dan waktunya sudah lewat, dan proyeknya terbit serta belum sold out. Selain itu 404 dengan ajakan ke halaman proyek.

## Cakupan
- [x] Builder blok di CMS (`cms.kisgroup.co.id/landing-page`): 11 tipe blok (hero, keunggulan, tipe dan harga, galeri, lokasi, simulasi KPR, promo, testimoni, FAQ, form penawaran, ajakan WhatsApp), halaman baru langsung berisi 8 blok bawaan dari data proyek, satu hero per halaman, blok bisa disembunyikan tanpa dihapus
- [x] Urutan blok seret dan lepas (juga tombol naik turun dan panah keyboard), pratinjau HP dan desktop di iframe `/cms/pratinjau/[id]` yang ikut dimuat ulang setiap blok berubah, dengan form dan tombol dinonaktifkan
- [x] Status draf, terjadwal, terbit, arsip, dengan judul dan deskripsi SEO opsional serta sakelar chat Jaka
- [x] Varian A/B dengan bobot, pengunjung yang sama selalu melihat varian yang sama, varian tercatat di lead (maksimal 3 varian selain versi utama, cookie `kis_lpv` berisi kode acak, `proxy.ts` me-rewrite `/lp/[slug]` ke `/lp/[slug]/[bucket]`, varian bisa dijadikan versi utama)
- [x] Form lead terhubung ke CRM dengan sumber `landing_page` dan kampanye (sumber `landing_page`, `form_submissions.landing_page_id`, UTM kampanye dan `utm_touchpoints.landing_page_id`)
- [x] Pixel dan CAPI (lihat [meta.md](meta.md)): PageView, Lead dari form, dan Contact dari klik WhatsApp memakai jalur website yang sama
- [x] Laporan per landing page dan per varian di Laporan CRM dan ekspor Excel/PDF: pengunjung unik harian, kunjungan, lead, konversi, closing. Statistik 30 hari juga tampil di panel varian CMS
- [ ] Biaya iklan dan biaya per lead per landing page, diambil dari Meta saat integrasi Meta (tanpa input manual)
- [ ] Visual regression dan Lighthouse 95+

- [x] Halaman publik `/lp/[slug]`: 11 tipe blok, metadata, canonical, gambar share, JSON-LD (listing, FAQ, perusahaan), sitemap, 404 untuk halaman yang tidak tayang

## Data
`landing_pages` (varian memakai `variant_of`, `variant_key`, `traffic_weight`), `landing_page_blocks`, `landing_page_visits` (satu baris per pengunjung per hari, disimpan 2 tahun, ditulis lewat `/api/lp/kunjungan` dan `record_landing_visit`). Laporan dari fungsi `landing_page_report`.

## Risiko teknis
- Varian A/B lewat rewrite di `proxy.ts`: isi halaman tetap dari cache (`use cache`), cookie hanya dibaca di proxy, jadi halaman tidak menjadi dinamis.
- `landing_page_visits` sengaja tidak masuk publikasi realtime: setiap pengunjung iklan akan memicu muat ulang portal owner berkali-kali per menit. Angka kunjungan diperbarui saat halaman laporan dibuka.
- Seret dan lepas ditulis sendiri dengan Pointer Events, tanpa dependency baru.
- Pratinjau di iframe memakai header khusus (`frame-ancestors 'self'`, `X-Frame-Options: SAMEORIGIN`) hanya untuk `/cms/pratinjau/[id]`. Halaman lain tetap `DENY`.
- Setiap perubahan blok memperbarui `landing_pages.updated_at` (trigger `touch_landing_page`), jadi `lastmod` sitemap dan pratinjau selalu mengikuti isi terbaru.

## Data dari owner
- Daftar kampanye aktif dan materi iklan.
