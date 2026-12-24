# Landing page iklan (`/lp/[slug]`)

## Tujuan
Halaman konversi untuk kampanye Meta Ads, disusun dari blok di CMS tanpa coding.

## Keputusan owner
- Layout minimal tanpa navigasi utama. Aturan SEO dan responsif sama dengan website (`CLAUDE.md` bagian 6).
- 23 Desember 2026: landing page berorientasi closing dan SEO maksimal, dengan gaya corporate yang sama dengan website. Header hanya logo dan tombol WhatsApp. Hero berisi harga ringkas dan form singkat (nama dan WhatsApp) di layar pertama. Di HP ada bar bawah WhatsApp dan Minta penawaran. Data proyek (tipe, harga, galeri, lokasi, FAQ) dibaca dari proyek, bukan diketik ulang di blok.
- Halaman tayang kalau statusnya terbit, atau terjadwal dan waktunya sudah lewat, dan proyeknya terbit serta belum sold out. Selain itu 404 dengan ajakan ke halaman proyek.

## Cakupan
- [ ] Builder blok di CMS: hero, keunggulan, galeri, tipe dan harga, simulasi KPR, FAQ, testimoni, form lead, CTA WhatsApp
- [ ] Urutan blok seret dan lepas, pratinjau HP dan desktop
- [ ] Status draf, terjadwal, terbit, arsip
- [ ] Varian A/B dengan bobot, pengunjung yang sama selalu melihat varian yang sama, varian tercatat di lead
- [x] Form lead terhubung ke CRM dengan sumber `landing_page` dan kampanye (sumber `landing_page`, `form_submissions.landing_page_id`, UTM kampanye dan `utm_touchpoints.landing_page_id`)
- [x] Pixel dan CAPI (lihat [meta.md](meta.md)): PageView, Lead dari form, dan Contact dari klik WhatsApp memakai jalur website yang sama
- [ ] Laporan per landing page: kunjungan, lead, konversi, biaya per lead
- [ ] Visual regression dan Lighthouse 95+

- [x] Halaman publik `/lp/[slug]`: 11 tipe blok, metadata, canonical, gambar share, JSON-LD (listing, FAQ, perusahaan), sitemap, 404 untuk halaman yang tidak tayang

## Data
`landing_pages`, `landing_page_blocks`, `landing_page_variants` (rencana di [`../data-model.md`](../data-model.md)).

## Risiko teknis
- Varian A/B lewat rewrite di `proxy.ts` harus tetap menyajikan halaman statis supaya Lighthouse tidak turun.
- Dependency seret dan lepas (kandidat dnd-kit) diminta persetujuannya saat dibangun.

## Data dari owner
- Daftar kampanye aktif dan materi iklan.
