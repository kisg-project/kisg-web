# Cakupan E2E

Definisi selesai setiap fase: semua skenario fase itu berstatus **Lolos di CI**. Status diperbarui di akhir setiap fase. Semua E2E jalan di CI (production build, Supabase lokal di runner, layanan eksternal di-mock). Tidak ada E2E di laptop.

Status: `Belum` (belum ditulis), `Ditulis` (ada spec, belum hijau di CI), `Lolos` (hijau di CI).

Profil browser: Chromium desktop (D), Mobile Chrome Pixel (MC), Mobile Safari iPhone (MS). Kolom "Profil" menyebut profil wajib. Portal wajib lolos di MC dan MS.

Berlaku untuk setiap halaman, tidak ditulis ulang per baris:
- tanpa error console dan tanpa pelanggaran axe
- punya state loading, error, dan kosong
- responsif: tanpa scroll horizontal di lebar 320, 375, 768, 1024, dan 1440px, dan elemen utama terlihat (helper `expectResponsive()`, CLAUDE.md bagian 6)

## 1. Matriks akses per role

Setiap sel diuji dua arah: lewat URL langsung (halaman) dan lewat pemanggilan server action. "Tolak" berarti redirect ke halaman yang sesuai atau pesan "tidak punya akses", dan server action mengembalikan error tanpa mengubah data.

| Area | anon | owner | admin | marketing_manager | marketing | site_manager | site_supervisor | finance |
|---|---|---|---|---|---|---|---|---|
| Website `/` dan `/lp/*` | Boleh | Boleh | Boleh | Boleh | Boleh | Boleh | Boleh | Boleh |
| `/portal` (beranda) | Tolak, ke login | Boleh | Boleh | Boleh | Boleh | Boleh | Boleh | Boleh |
| `/portal/admin/*` | Tolak | Boleh | Boleh | Tolak | Tolak | Tolak | Tolak | Tolak |
| `/portal/owner/*` | Tolak | Boleh | Baca | Tolak | Tolak | Tolak | Tolak | Tolak |
| `/portal/crm/*` | Tolak | Semua lead | Semua lead | Lead tim | Lead sendiri | Tolak | Tolak | Booking saja |
| `/portal/crm/inbox` | Tolak | Boleh | Boleh | Boleh | Boleh | Tolak | Tolak | Tolak |
| `/portal/marketing/*` | Tolak | Boleh | Boleh | Tim | Sendiri | Tolak | Tolak | Tolak |
| `/portal/absensi` | Tolak | Rekap | Rekap | Absen + tinjau tim | Absen | Absen + tinjau proyek | Absen | Tolak |
| `/portal/lapangan/*` | Tolak | Boleh | Boleh | Tolak | Tolak | Proyek ditugaskan | Proyek ditugaskan | Tolak |
| `/portal/lapangan/persetujuan` | Tolak | Boleh | Boleh | Tolak | Tolak | Boleh | Tolak | Tolak |
| `/api/cron/*` tanpa `CRON_SECRET` | Tolak 401 | | | | | | | |
| `/api/webhooks/meta/leadgen` dengan signature salah | Tolak 401 | | | | | | | |

## 2. Skenario per area

### Fondasi dan beranda (`e2e/site/`, Fase 1)

Semua skenario jalan di ketiga profil (D, MC, MS) kecuali disebut lain.

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Hero Banner penuh satu layar tepat di bawah navbar, foto tampil, CTA WhatsApp menuju `wa.me/6288290957177` dengan pesan menyebut proyek | `home.spec.ts` | 1 | Lolos |
| Ringkasan Tipe 36/60: harga Rp 571.250.000, spesifikasi dengan ikon, fasilitas, tempat sekitar, rincian biaya termasuk dan belum termasuk | `home.spec.ts` | 1 | Lolos |
| Beranda tanpa pelanggaran axe dan tanpa scroll horizontal di lebar 320, 375, 768, 1024, 1440 px | `home.spec.ts` | 1 | Lolos |
| Menu HP (sheet) membuka navigasi dan menuju Simulasi KPR (MC, MS). Navigasi desktop tampil, tombol menu tersembunyi (D) | `home.spec.ts` | 1 | Lolos |
| Logo bank rekanan KPR (BTN, Mandiri, BSI) tampil dan termuat | `home.spec.ts` | 1 | Lolos |
| SEO: judul, `lang="id"`, canonical, meta description, Open Graph, satu `h1`, JSON-LD `RealEstateAgent` dan `RealEstateListing` dengan harga IDR | `home.spec.ts` | 1 | Lolos |
| `robots.txt` menutup `/portal` dan `/dev`, `sitemap.xml` tersedia | `home.spec.ts` | 1 | Lolos |
| Security headers (CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy), tanpa `x-powered-by` | `headers-and-errors.spec.ts` | 1 | Lolos |
| Halaman yang tidak ada: status 404, `h1`, tautan ke beranda | `headers-and-errors.spec.ts` | 1 | Lolos |
| `/dev/ui`: token dan komponen tampil, `noindex`, tanpa pelanggaran axe, responsif | `dev-ui.spec.ts` | 1 | Lolos |
| `/dev/ui`: dialog tertutup dengan Escape, toast tampil | `dev-ui.spec.ts` | 1 | Lolos |
| Kompresi gambar: foto JPEG besar (4000 x 3000) menjadi di bawah 500 KB, sisi terpanjang maksimal 2048 px, WebP (atau JPEG di browser tanpa encoder WebP) | `image-compress.spec.ts` | 1 | Lolos |
| Kompresi gambar: orientasi EXIF diterapkan, EXIF dan GPS dibuang | `image-compress.spec.ts` | 1 | Lolos |
| Kompresi gambar: file bukan gambar ditolak dengan pesan jelas | `image-compress.spec.ts` | 1 | Lolos |

### Simulasi KPR (`e2e/site/simulasi-kpr.spec.ts`)

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Beranda: ringkasan "angsuran mulai" dari produk termurah dan tautan ke halaman simulasi | `home.spec.ts` | 1 | Ditulis |
| Konvensional: produk pertama terpilih, harga dan uang muka terisi, angsuran sesuai nilai acuan | `simulasi-kpr.spec.ts` | 1 | Ditulis |
| Tombol kartu produk mengisi form dengan produk itu | `simulasi-kpr.spec.ts` | 1 | Ditulis |
| Input nominal bertitik otomatis, uang muka persen dan rupiah saling terhubung, persen memakai koma | `simulasi-kpr.spec.ts` | 1 | Ditulis |
| Periode tetap bisa ditambah dan dihapus, total periode melebihi jangka waktu ditolak | `simulasi-kpr.spec.ts` | 1 | Ditulis |
| Syariah: istilah syariah (margin, angsuran, pembiayaan, harga jual bank), tanpa kata bunga, cicilan, pinjaman | `simulasi-kpr.spec.ts` | 1 | Ditulis |
| Unduh PDF: nama file, kop PT, judul, nomor halaman, angka angsuran | `simulasi-kpr.spec.ts` | 1 | Ditulis |
| Halaman simulasi lolos axe, responsif, canonical, dan bagian akad tampil | `simulasi-kpr.spec.ts` | 1 | Ditulis |

### Auth (`e2e/auth/`, Fase 2)

Akun test dibuat lewat API admin Supabase lokal (`e2e/factories/users.ts`). Sesi per role disiapkan `e2e/global-setup.ts` tanpa lewat UI. Setiap test memakai IP tiruan sendiri (`x-forwarded-for`) supaya rate limit login per IP tidak saling mengganggu.

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Halaman masuk: `noindex`, axe, responsif | `login.spec.ts` | 2b-1 | Ditulis |
| Login berhasil per role (7 role), diarahkan ke beranda role, cookie sesi terbentuk | `login.spec.ts` | 2b-1 | Ditulis |
| Validasi di browser: email dan password kosong, format email salah | `login.spec.ts` | 2b-1 | Ditulis |
| Login gagal: password salah dan email tidak terdaftar memberi pesan yang sama | `login.spec.ts` | 2b-1 | Ditulis |
| Akun nonaktif dan akun tanpa role tidak bisa masuk | `login.spec.ts` | 2b-1 | Ditulis |
| Penguncian 15 menit setelah 5 kali gagal, walau password berikutnya benar | `login.spec.ts` | 2b-1 | Ditulis |
| Kembali ke halaman tujuan (`next`) setelah login. `next` ke situs lain diabaikan | `login.spec.ts` | 2b-1 | Ditulis |
| Akun dinonaktifkan saat sesi aktif: request berikutnya langsung keluar dengan pesan | `login.spec.ts` | 2b-1 | Ditulis |
| Logout menghapus sesi, tombol back tidak membuka halaman portal. Header tanpa tombol: Keluar di rel kiri (desktop) atau lembar Lainnya (HP) | `login.spec.ts` | 2b-1 | Ditulis |
| Lembar Lainnya di HP: fitur di luar bottom bar, Akun saya, mode gelap, Keluar, lolos axe | `auth/access.spec.ts` | PWA | Ditulis |
| Lupa password: email dibaca dari Mailpit, tautan dibuka, aturan password dicek, password lama ditolak, password baru diterima | `password.spec.ts` | 2b-1 | Ditulis |
| Lupa password untuk email tidak terdaftar: jawaban sama, tanpa email | `password.spec.ts` | 2b-1 | Ditulis |
| Tautan email rusak atau kedaluwarsa: kembali ke halaman masuk dengan pesan | `password.spec.ts` | 2b-1 | Ditulis |
| Halaman password baru tanpa sesi diarahkan ke login | `password.spec.ts` | 2b-1 | Ditulis |
| Matriks akses bagian 1 lewat URL: setiap area tanpa login, dan setiap role ke setiap area (boleh atau ditolak) | `access.spec.ts` | 2b-1 | Ditulis |
| Menu portal (sidebar desktop, navigasi bawah HP) hanya berisi area yang boleh dibuka | `access.spec.ts` | 2b-1 | Ditulis |
| `/portal` dan `/portal/login` mengarahkan user yang sudah login ke beranda role | `access.spec.ts` | 2b-1 | Ditulis |
| Halaman modul dan akses ditolak: axe, responsif, `noindex`. `robots.txt` memblokir `/portal` | `access.spec.ts` | 2b-1 | Ditulis |
| Matriks akses lewat server action (aksi dengan batas role pertama: undang user) | `admin/` | 2b-2 | Belum |
| Undangan user: tautan undangan, buat password, login dengan role benar | `admin/` | 2b-2 | Belum |
| Test RLS SQL: tabel inti dan rate limit | CI `db.yml` | 2a, 2b-1 | Lolos (2a), Ditulis (rate limit) |

### Karyawan, undangan, dan aktivasi (`e2e/owner/karyawan.spec.ts`, PWA)

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Halaman Karyawan dari beranda owner: axe dan responsif | `owner/karyawan.spec.ts` | PWA | Ditulis |
| Undangan rangkap jabatan: email berkop di Mailpit, tautan ke aktivasi, foto profil (unggah dan kompres di bawah 100 KB), nomor HP E.164, password dengan indikator kekuatan, masuk ke beranda role utama, menu gabungan | `owner/karyawan.spec.ts` | PWA | Ditulis |
| Email terdaftar ditolak, kirim ulang dan batalkan undangan (akun Auth terhapus) | `owner/karyawan.spec.ts` | PWA | Ditulis |
| Ubah role menjadi rangkap jabatan dengan role utama, nonaktifkan dan aktifkan (blokir Auth) | `owner/karyawan.spec.ts` | PWA | Ditulis |
| Owner tidak bisa mengubah akun sendiri, role admin tidak bisa dipilih | `owner/karyawan.spec.ts` | PWA | Ditulis |
| Akun tanpa foto profil diarahkan ke aktivasi sebelum memakai modul | `owner/karyawan.spec.ts` | PWA | Ditulis |
| Akun saya: ubah nama dan nomor HP, ganti password (password lama salah ditolak), masuk dengan password baru | `owner/karyawan.spec.ts` | PWA | Ditulis |
| Halaman masuk tanpa tombol daftar dan tanpa login Google | `owner/karyawan.spec.ts` | PWA | Ditulis |
| RLS multi role: hak gabungan, satu role utama, role owner hanya oleh owner, JWT `app_roles` | `supabase/tests/database/05_multi_role.test.sql` | PWA | Ditulis |

### Website (`e2e/site/`, Fase 3)

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Semua halaman publik tampil: satu h1, canonical, jejak halaman, axe, responsif 320 sampai 1440 px | `pages.spec.ts` | 3 | Ditulis |
| Tautan internal header dan footer tidak 404 | `pages.spec.ts` | 3 | Ditulis |
| Menu "Proyek" membuka daftar proyek karena ada lebih dari satu proyek terbit (desktop dan menu HP) | `pages.spec.ts` | 3 | Ditulis |
| Slug tidak ada, proyek draft, berita draft, promo kedaluwarsa, lowongan draft: halaman 404 di layout website dan `noindex` | `pages.spec.ts` | 3 | Ditulis |
| Keadaan kosong promo dan jenjang karir tanpa lowongan | `pages.spec.ts` | 3 | Ditulis |
| Hero banner dari database: autoplay, hanya indikator kecil, memilih slide menghentikan autoplay, keyboard, slide nonaktif inert, `prefers-reduced-motion` menghentikan autoplay | `home.spec.ts` | 3 | Ditulis |
| Cuplikan galeri beranda tidak mengulang foto banner | `home.spec.ts` | 3 | Ditulis |
| Berita: 10 artikel bersampul, terbaru di atas; detail dengan Article JSON-LD dan sumber sebagai tautan keluar | `pages.spec.ts` | 3 | Ditulis |
| Karir: 4 kartu jenjang bergambar, halaman jenjang dengan keadaan kosong dan tautan ke jenjang lain, sitemap | `pages.spec.ts` | 3 | Ditulis |
| Proyek sold out: badge di daftar, detail tanpa form dan mengarah ke proyek tersedia, axe dan responsif, sitemap | `pages.spec.ts` | 3 | Ditulis |
| Footer: logo terang tanpa kotak, peta kantor ke Google Maps | `pages.spec.ts` | 3 | Ditulis |
| Persetujuan PDP: tautan kebijakan privasi menyatu di kalimat dan dibuka di tab baru | `forms.spec.ts` | 3 | Ditulis |
| Ringkasan unit, harga, rincian biaya, dan "Mulai Rp 500 jutaan" dari database | `home.spec.ts`, `pages.spec.ts` | 3 | Ditulis |
| Detail proyek: galeri dengan tampilan penuh (tombol dan keyboard), tipe unit, FAQ | `pages.spec.ts` | 3 | Ditulis |
| Simulasi KPR: hasil sesuai nilai acuan, dropdown custom bisa dipilih dengan klik dan keyboard | `simulasi-kpr.spec.ts` | 3 | Ditulis |
| JSON-LD: RealEstateListing, FAQPage, BreadcrumbList, Article. Metadata dan Open Graph beranda | `home.spec.ts`, `pages.spec.ts` | 3 | Ditulis |
| `sitemap.xml` hanya konten terbit, `robots.txt` | `pages.spec.ts`, `auth/access.spec.ts` | 3 | Ditulis |
| Tombol WhatsApp melayang: `wa.me/6288290957177` dengan pesan yang menyebut halaman asal | `pages.spec.ts` | 3 | Ditulis |
| Footer: ikon dan label Instagram dan WhatsApp | `pages.spec.ts` | 3 | Ditulis |
| Siteplan interaktif dengan status kavling realtime | `e2e/site/siteplan.spec.ts` | 4 | Ya: kavling dibuka dari peta, harga dan WhatsApp hanya untuk unit tersedia, catatan hold tidak tampil, axe dan responsif |
| Form minat, kontak, brosur, lamaran: sukses sampai database, validasi, PDP, honeypot, rate limit, Turnstile | | 3c | Belum |
| Visual regression beranda dan detail proyek | | 3c | Belum |

### Panel CMS (`e2e/cms/cms.spec.ts`, akun khusus CMS)

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Halaman masuk CMS noindex, axe, responsif; belum masuk diarahkan ke masuk CMS | `cms/cms.spec.ts` | 4 | Ditulis |
| Akun CMS ditolak di login portal, akun owner ditolak di login CMS, sesi owner di CMS ke halaman ditolak | `cms/cms.spec.ts` | 4 | Ditulis |
| Berita: validasi, sampul diunggah dan dikompres, blok isi dan sumber, terbit, website langsung berubah, ubah judul, hapus (404 dan soft delete) | `cms/cms.spec.ts` | 4 | Ditulis |
| Slug bentrok ditolak dengan pesan jelas | `cms/cms.spec.ts` | 4 | Ditulis |
| Lowongan berjenjang tampil di halaman jenjang karir dan detailnya | `cms/cms.spec.ts` | 4 | Ditulis |
| RLS role cms: menulis konten, karyawan tidak; role cms tidak bisa digabung | `supabase/tests/database/06_cms_role.test.sql` | 4 | Ditulis |
| Builder landing page: buat draf dengan 8 blok bawaan, pratinjau HP dan desktop di iframe (form nonaktif, header SAMEORIGIN), menu dan ringkasan CMS, axe, responsif | `cms/landing-builder.spec.ts` | 4 | Ditulis |
| Builder: urutan lewat tombol dan keyboard, sembunyikan, tambah dan hapus blok, sampai ke database dan pratinjau | `cms/landing-builder.spec.ts` | 4 | Ditulis |
| Builder: terbit tampil di /lp dan sitemap, arsip kembali 404, hapus soft delete, slug kembar, pratinjau salah 404, tanpa sesi ke masuk CMS | `cms/landing-builder.spec.ts` | 4 | Ditulis |
| Database builder: satu hero, urutan blok lengkap tanpa ganda, hanya cms, perubahan blok memperbarui waktu ubah halaman | `supabase/tests/database/72_landing_builder.test.sql` | 4 | Ditulis |

### Absensi (`e2e/absensi/absensi.spec.ts`, PWA)

Kamera palsu dari canvas lewat `addInitScript` (semua browser), GPS lewat `context.setGeolocation`, build CI memakai `NEXT_PUBLIC_E2E_FACE_STUB=1` (deteksi wajah dan kedip diganti tombol uji). Setiap test membuat titik absensi di koordinat acak sendiri.

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Clock in dan clock out di dalam radius: baris `attendance_records`, jarak 0 m, foto di bucket privat di bawah 150 KB, clock in kedua dialihkan, axe dan responsif | `absensi/absensi.spec.ts` | PWA | Ditulis |
| Laporan harian: setelah clock in modul lain dialihkan ke rencana, isi kosong ditolak, file .txt ditolak di HP, foto kamera dikompres di bawah 300 KB di bucket `work-attachments`, rencana tersimpan lalu ke beranda role. Setelah clock out dialihkan ke hasil kerja, lampiran PDF tersimpan, lalu modul terbuka lagi | `absensi/absensi.spec.ts` | PWA | Ditulis |
| Di luar radius: absen tidak tercatat, alasan pendek ditolak, pengajuan di luar lokasi tersimpan berstatus menunggu dan tampil di halaman absensi | `absensi/absensi.spec.ts` | PWA | Ditulis |
| Izin lokasi ditolak: petunjuk tampil dan tombol kirim mati | `absensi/absensi.spec.ts` | PWA | Ditulis |
| Kamera layar penuh: dialog `Kamera clock in`/`clock out` dengan daftar cek warna, foto diambil lalu kamera tertutup | `absensi/absensi.spec.ts` | PWA | Ditulis |
| Sinyal putus: absen tersimpan di HP, terkirim otomatis saat online, satu baris dengan kode absen dan tanda `kedip` (mode uji), axe | `absensi/absensi.spec.ts` | PWA | Ditulis |
| Lokasi fleksibel: owner menyalakan sakelar (tersimpan di database), karyawan absen 55 km dari titik diterima tanpa titik, nama daerah tersimpan setelah respons, laporan owner menampilkan chip, daerah, dan tautan peta, lalu sakelar dimatikan | `absensi/absensi.spec.ts` | PWA | Ditulis |
| Lupa clock out: kartu pengingat di beranda, bagian Koreksi jam pulang dan chip di riwayat, jam pulang kosong dan alasan pendek ditolak, jam sebelum jam masuk ditolak dari database, koreksi tersimpan menunggu, penyetuju diberi tahu, owner menyetujui dengan password (jam pulang terisi, cap `koreksi_absen`, notifikasi ke karyawan), chip Jam pulang dikoreksi di riwayat dan laporan owner, axe dan responsif | `absensi/koreksi.spec.ts` | PWA | Ditulis |
| Karyawan lain tidak melihat koreksi orang lain di absensi maupun persetujuan | `absensi/koreksi.spec.ts` | PWA | Ditulis |
| Database koreksi: sweep menandai lupa clock out tanpa jam karangan dan memberi tahu, pengingat 30 menit setelah jam pulang, validasi jam dan alasan, hari ini memakai clock out biasa, pengajuan ganda ditolak, RLS, rantai persetujuan, pengaju tidak memutuskan sendiri, persetujuan mengisi jam pulang, verifikasi cap | `supabase/tests/database/21_attendance_corrections.test.sql` | PWA | Ditulis |
| Pengenal wajah: karyawan baru dialihkan ke Daftar wajah, tombol kamera mati sebelum persetujuan, pendaftaran tersimpan terenkripsi dan tercatat, lalu clock in berhasil; wajah yang sama dengan akun lain ditolak; wajah tidak cocok menolak absen, cek gagal tercatat, pengajuan ke atasan bertanda `wajah_tidak_cocok`; owner mereset wajah dari daftar karyawan | `absensi/absensi.spec.ts` | PWA | Ditulis |
| Database pengenal wajah: kunci hanya untuk server, sidik wajah tidak terbaca client, karyawan tidak bisa menulis hasil cek, absen ditolak tanpa daftar atau tanpa cek yang cocok, skor tersimpan, daftar terdaftar hanya untuk owner, terhapus saat nonaktif | `supabase/tests/database/23_face_recognition.test.sql` | PWA | Ditulis |
| Dialog dan sheet: klik area blur tidak menutup (dialog titik absensi, sheet Lainnya), Batal bervarian `outline` dan Simpan `default`, sheet Lainnya tertutup dengan swipe ke bawah di HP | `absensi/absensi.spec.ts`, `auth/access.spec.ts` | PWA | Ditulis |
| Owner tidak wajib absensi (akses ditolak), karyawan tidak bisa membuka pengaturan absensi | `absensi/absensi.spec.ts` | PWA | Ditulis |
| Owner menambah titik absensi dengan "Pakai lokasi saya sekarang", validasi nama, data tersimpan | `absensi/absensi.spec.ts` | PWA | Ditulis |
| Jam kerja: jam pulang sebelum jam masuk ditolak, jam khusus per titik disimpan lalu dihapus | `absensi/absensi.spec.ts` | PWA | Ditulis |
| Database: jarak, titik terdekat, jam berlapis (karyawan, titik, perusahaan), foto milik sendiri, radius, pengajuan ganda, owner dan CMS tanpa absensi, RLS keuangan | `supabase/tests/database/07_attendance.test.sql` | PWA | Ditulis |
| Dashboard owner: grafik kehadiran 14 hari dan laporan harian, tombol Lihat tabel menampilkan 14 baris, rekap kehadiran per tanggal dengan terlambat dan rencana kerja, axe dan responsif, kartu karyawan ringkas dengan detail rencana di dialog, hitungan libur mengikuti jadwal kerja | `owner/kehadiran.spec.ts` | PWA | Ditulis |
| Persetujuan absen di luar lokasi: password salah ditolak, password benar menyetujui (absen tercatat dari pengajuan, cap tersimpan), halaman verifikasi cocok lalu tidak cocok setelah isi diubah | `owner/kehadiran.spec.ts` | PWA | Ditulis |
| Penolakan wajib alasan dan tidak mencatat absen, kode verifikasi tidak dikenal 404, karyawan biasa ditolak dari rekap | `owner/kehadiran.spec.ts` | PWA | Ditulis |
| Rantai persetujuan: Direktur Utama menambah langkah jabatan (validasi jabatan kosong dan pengingat setelah batas), atasan menyetujui lalu diteruskan ke Manajer Keuangan (tugas, notifikasi, cap), keputusan final mencatat absen, pengaju melihat status di Pengajuan saya | `owner/persetujuan.spec.ts` | PWA | Ditulis |
| Tidak di kantor di Akun saya: validasi tanggal, pilih pengganti, tersimpan di database, hapus dengan konfirmasi; kotak masuk kosong; alur persetujuan 404 untuk non Direktur Utama | `owner/persetujuan.spec.ts` | PWA | Ditulis |
| Dialog tambah titik absensi (klik di luar tidak menutup, Batal, Simpan), tambah jam khusus lewat dialog, hapus lewat konfirmasi, undang karyawan lewat dialog, nonaktifkan dan batalkan undangan lewat konfirmasi | `absensi/absensi.spec.ts`, `owner/karyawan.spec.ts` | PWA | Ditulis |
| Database persetujuan digital: fungsi keputusan tertutup untuk client, cap tidak bisa ditulis, diubah, atau dihapus, pengaju tidak memutuskan sendiri, wewenang owner dan manajer tim, penolakan wajib alasan, verifikasi anon cocok lalu tidak cocok | `supabase/tests/database/10_approvals.test.sql` | PWA | Ditulis |
| Database laporan harian: rencana sebelum clock in dan hasil sebelum clock out ditolak, isi pendek, lampiran orang lain, tulis langsung ke tabel ditolak, satu baris per hari, RLS pemilik, karyawan lain, dan owner | `supabase/tests/database/09_work_reports.test.sql` | PWA | Ditulis |

### Admin CMS (`e2e/admin/`, Fase 4)

| Skenario | Profil | Fase | Status |
|---|---|---|---|
| Untuk setiap jenis konten (proyek, media, tipe unit, unit, fasilitas, tempat terdekat, banner, berita, promo, testimoni, FAQ, karir): buat, ubah, terbitkan, batal terbit, hapus | D | 4 | Belum |
| Setelah terbit, halaman publik langsung menampilkan perubahan tanpa redeploy | D | 4 | Belum |
| Draft tidak tampil di publik. Jadwal tayang bekerja (waktu dimajukan di test) | D | 4 | Belum |
| Unggah gambar: file valid dikompres dan diterima, tipe salah ditolak, file di atas batas server ditolak, alt text wajib | D, MC | 4 | Belum |
| Editor siteplan: unggah gambar, tandai sudut kavling, batalkan titik, hapus tanda, buka detail dan hold dari peta, marketing hanya melihat (atur 404, unggah 403), file bukan gambar ditolak | `e2e/crm/siteplan.spec.ts` | 4 | Ya |
| Tipe unit: manajer menambah tipe (validasi, spesifikasi bangunan, fasilitas, harga termasuk), mengunggah dan menghapus denah, denah dan spesifikasi tampil di website; tipe yang dipakai unit ditolak dihapus; marketing hanya melihat dan unggah denah ditolak 403 | `crm/tipe-unit.spec.ts` | PWA | Ditulis |
| Daftar harga: manajer membuat draf (validasi), mengajukan, owner menyetujui di Persetujuan dengan tanda tangan wajah, harga unit tersedia dan hold berubah (hook dan kelebihan tanah), unit booking tetap, harga mulai tipe ikut, riwayat harga tercatat, notifikasi ke pengaju; owner menjadwalkan harga yang berlaku saat tanggalnya tiba, draf dibatalkan; marketing hanya melihat | `crm/daftar-harga.spec.ts` | PWA | Ditulis |
| Data karyawan: owner membuka data karyawan dari daftar (NIP otomatis), status kontrak wajib tanggal berakhir, perubahan tersimpan tanpa mengubah NIP; karyawan melengkapi data pribadi (HP darurat jadi E.164), keluarga, rekening dan NIK (validasi 16 angka, tampil tersamar), tidak bisa mengubah profil kerja dan tidak bisa membuka halaman owner (404); alamat karyawan tidak ada menampilkan tidak ditemukan | `owner/karyawan-profil.spec.ts` | PWA | Ditulis |
| Dokumen karyawan: karyawan mengunggah foto dokumen (validasi jenis, tanggal berlaku, berkas wajib), foto dikompres di bawah 800 KB di bucket privat, tautan lihat memakai signed URL, unggah untuk orang lain ditolak 403, nomor dokumen diubah; owner melihat dan menghapus dokumen karyawan (hapus lunak) | `owner/karyawan-profil.spec.ts` | PWA | Ditulis |
| Kartu pegawai: kartu memuat jabatan utama saja (jabatan rangkap tidak tampil di kartu maupun PDF), PDF CR80 terunduh, UID RFID divalidasi dan dinormalkan, terbit ulang mengganti token sehingga QR lama 404 dan NIP tetap; halaman verifikasi menampilkan kartu asli atau tidak berlaku untuk karyawan nonaktif, token asing 404; karyawan mengunduh kartunya sendiri tanpa tombol HR | `owner/kartu-pegawai.spec.ts` | PWA | Ditulis |
| Tim dan proyek: owner membuat tim (validasi nama dan jenis, ketua otomatis anggota), menambah anggota tanpa giliran lead, mengeluarkan anggota (ketua tidak bisa dikeluarkan); owner menugaskan site manager sebagai manajer proyek (peran marketing tidak tersedia untuk non marketing) dan marketing ke proyek, lalu mengeluarkan penugasan; marketing membuka halaman tim mendapat 404 | `owner/tim.spec.ts` | PWA | Ditulis |
| Rekrutmen: lamaran pindah ke Seleksi berkas (validasi tahap), wawancara dijadwalkan (email undangan ke Mailpit, notifikasi pewawancara), pewawancara memberi nilai di Wawancara saya dan tidak bisa membuka rekrutmen, offering letter kontrak (wajib tanggal berakhir, email dan PDF terunduh), Jadikan karyawan membuat akun dengan status kerja dari offering letter; penolakan wajib alasan dan mengirim email; marketing mendapat 404 untuk rekrutmen dan CV | `owner/rekrutmen.spec.ts` | PWA | Ditulis |
| Aset: tambah aset (validasi nama, kategori, nomor polisi kendaraan), foto terkompres di bucket privat, jadwal penyusutan 48 bulan, serahkan ke karyawan (validasi penerima, notifikasi), pemegang mengonfirmasi terima di Akun saya dan tidak bisa membuka daftar aset, berita acara PDF terunduh, terima kembali dengan kondisi perlu perbaikan lalu selesai perbaikan, lepas aset dijual (wajib nilai jual); aset yang belum pernah diserahkan bisa dihapus; marketing mendapat 404 dan unggah foto ditolak | `owner/aset.spec.ts` | PWA | Ditulis |
| Onboarding dan offboarding: onboarding dibuat otomatis untuk akun baru dan tugasnya ditandai owner; template ditambah (validasi nama dan pihak, tenggat sebelum hari terakhir) lalu dihapus, tugas otomatis tidak bisa dihapus; offboarding dimulai (validasi, notifikasi ke karyawan), tugas aset tidak bisa dicentang dan selesai saat aset kembali, karyawan mengisi exit interview di Akun saya, semua tugas selesai, akun dinonaktifkan sweep setelah hari terakhir lewat dan sesi berakhir; marketing mendapat 404 | `owner/onboarding.spec.ts` | PWA | Ditulis |
| Kontrak kerja: manajer HR membuat kontrak (validasi karyawan wajib dan batas 5 tahun PKWT), mengajukan, owner menyetujui dengan wajah di Persetujuan, karyawan menandatangani di Akun saya, HR mengunggah PDF bermeterai (validasi nomor seri dan file) lalu kontrak berlaku dan profil kerja ikut berubah; karyawan minta perbaikan dengan catatan; manajer HR mengubah template harian (validasi judul dan isian tidak dikenal); staf HR tanpa tombol template, keuangan hanya melihat; marketing mendapat 404 | `owner/kontrak.spec.ts` | PWA | Ditulis |
| Mutasi dan promosi: manajer HR mengajukan promosi (validasi karyawan dan jabatan wajib, jabatan terkunci untuk promosi), owner menyetujui dengan wajah di Persetujuan, perubahan langsung berlaku: role menjadi supervisor marketing sebagai role utama, jabatan lama berakhir, gaji terbaru dari surat keputusan, notifikasi ke karyawan, karyawan mengunduh SK di Akun saya; penyesuaian gaji (validasi tanggal lampau dan alasan) dibatalkan dengan alasan; keuangan hanya melihat; marketing mendapat 404 | `owner/mutasi.spec.ts` | PWA | Ditulis |
| Penilaian kinerja: manajer HR membuka periode semester (nama dan tanggal terisi otomatis, validasi tenggat atasan) dan gagal menutup periode yang belum selesai; atasan menyusun sasaran (validasi total bobot 100 persen) lalu mengirimnya, karyawan mengisi penilaian diri (validasi semua butir dinilai), atasan memberi nilai dengan pratinjau nilai akhir dan catatan wajib, nilai tersembunyi dari karyawan sampai HR mengunci, HR mengunduh rekap Excel (format nilai dua desimal, tercatat di audit), karyawan mengunduh PDF hasil dan menyetujuinya dengan tanggapan, notifikasi di setiap tahap; owner mengubah bobot nilai dan template kompetensi per jabatan lalu kembali ke template bawaan; keuangan tanpa pengaturan; admin mendapat 404 | `owner/penilaian.spec.ts` | PWA | Ditulis |
| Rich text: input berisi script berbahaya tidak tereksekusi di halaman publik | D | 4 | Belum |
| Kelola user: undang, ubah role, nonaktifkan. User nonaktif tidak bisa login dan sesinya terputus | D | 4 | Belum |
| Setiap aksi admin tercatat di audit log dengan nilai sebelum dan sesudah. Filter audit log bekerja | D | 4 | Belum |
| PDP: ekspor data konsumen berhasil diunduh. Hapus data konsumen menghapus data pribadi dan file di storage | D | 4 | Belum |
| Testimoni tanpa persetujuan tidak bisa diterbitkan | D | 4 | Belum |

### Landing page dan Meta browser (`e2e/landing/`, `e2e/meta/`, Fase 5)

| Skenario | Profil | Fase | Status |
|---|---|---|---|
| LP terbit: satu h1 dari hero, tanpa menu utama, blok tersembunyi dan promo kedaluwarsa tidak tampil, judul tab, deskripsi maks 160, canonical, gambar share, JSON-LD listing, FAQ, perusahaan, axe, responsif | `landing/landing-page.spec.ts` | 5 | Ditulis |
| Bar aksi HP: WhatsApp ke nomor marketing, Minta penawaran menggulir ke form hero, tersembunyi di desktop | `landing/landing-page.spec.ts` | 5 | Ditulis |
| Form hero (tanpa email): validasi, lead bersumber `landing_page` dengan proyek dari halaman, `form_submissions` dan `utm_touchpoints` menyimpan id halaman dan UTM kampanye | `landing/landing-page.spec.ts` | 5 | Ditulis |
| Draf, terjadwal yang belum waktunya, dan arsip menampilkan halaman tidak aktif dengan ajakan ke proyek dan `noindex`; terjadwal yang sudah lewat tampil | `landing/landing-page.spec.ts` | 5 | Ditulis |
| Pengunjung tidak bisa membaca draf atau bloknya lewat API dan tidak bisa menulis | `landing/landing-page.spec.ts` | 5 | Ditulis |
| Buat LP di builder, terbitkan, buka `/lp/[slug]`, tampilan sesuai di desktop dan mobile | D, MC, MS | 5 | Belum |
| Kunjungan dengan UTM + `fbclid` sampai submit form: lead tersimpan dengan UTM, `fbc`, `fbp` benar | D, MC | 5 | Belum |
| Tanpa consent: Pixel tidak dimuat dan tidak ada request ke Meta. Dengan consent: event Pixel terkirim (request dicegat) | D | 5 | Belum |
| Event Pixel dan payload CAPI (mock) punya `event_id` sama, data pribadi ter-hash, tidak ada PII mentah | D | 5 | Belum |
| CAPI gagal (mock 500): submit tetap sukses, baris outbox `pending` | D | 5 | Belum |
| A/B variant: pembagian traffic sesuai bobot (sampel), pengunjung yang sama selalu melihat variant yang sama, variant tercatat di lead | D | 5 | Belum |
| Preview deployment mengirim `test_event_code` (unit/integration) | CI | 5 | Belum |
| Visual regression LP | D, MC | 5 | Belum |

### CRM (`e2e/crm/`, Fase 6)

| Skenario | Profil | Fase | Status |
|---|---|---|---|
| Lead baru dibagi ke marketing proyek yang sedang bertugas, notifikasi lonceng dan email terkirim (`crm/crm.spec.ts`) | D | 6 | Ditulis |
| Pembagian lead: manajer mengatur terima lead, bobot, kuota (validasi kuota, tersimpan di database), marketing menyalakan dan mematikan sakelar sendiri, marketing ditolak dari halaman pembagian | `crm/distribusi.spec.ts` | PWA | Ditulis |
| Kualitas lead: marketing mengisi suhu dan tag (validasi tag, tersimpan di database), saring daftar per suhu dan cari tag, batal wajib alasan terstandar (keterangan wajib untuk Lainnya) | `crm/kualitas-lead.spec.ts` | PWA | Ditulis |
| WhatsApp dari template: pesan terisi nama lead dan marketing, tautan wa.me berisi pesan, aktivitas WhatsApp tercatat otomatis | `crm/kualitas-lead.spec.ts` | PWA | Ditulis |
| Template WhatsApp: manajer menambah (validasi), mengubah, dan menghapus template; marketing ditolak dari halaman template | `crm/kualitas-lead.spec.ts` | PWA | Ditulis |
| Tanpa marketing bertugas: lead masuk antrean, tampil di tab Antrean, dibagikan owner, riwayat mencatat pemindahan | D | 6 | Ditulis |
| Marketing mencatat aktivitas dan mengubah tahap (validasi alasan batal), respons pertama tercatat dan batas respons berhenti | D | 6 | Ditulis |
| Owner mengatur batas respons (validasi minimal 5 menit) | D | 6 | Ditulis |
| Round-robin bergiliran, pembatasan per proyek, antrean tanpa marketing (pgTAP `15_crm_distribution`) | SQL | 6 | Ditulis |
| Nomor HP sama dengan format berbeda (`0896...`, `+62896...`, `62896...`) digabung jadi satu lead | D | 6 | Belum |
| Drag kartu kanban mengubah tahap, riwayat tahap tercatat, baris outbox Conversion Leads terbentuk | D | 6 | Belum |
| Kanban versi mobile (pindah tahap lewat menu, bukan drag) | MC, MS | 6 | Belum |
| Marketing A tidak bisa melihat atau membuka lead marketing B (URL langsung juga). Manager melihat lead timnya dan antrean (E2E dan pgTAP) | D | 6 | Ditulis |
| Dua user membooking unit yang sama bersamaan (dua context paralel): satu berhasil, satu mendapat pesan jelas | D | 6 | Belum |
| Hold unit kedaluwarsa kembali tersedia (fungsi expiry dipanggil di test) | D | 6 | Belum |
| Tombol Chat WA membuka `wa.me` yang benar dan aktivitas tercatat | D, MC | 6 | Belum |
| Dokumen konsumen: unggah ke bucket privat, dibuka lewat signed URL, marketing lain tidak bisa membuka | D | 6 | Belum |
| SLA: lead tanpa respons melewati batas kembali ke antrean dan manajer diberi tahu | D | 6 | Ditulis |
| Laporan CRM menampilkan angka sesuai data seed (funnel, sumber, konversi, CPL dari biaya iklan) | D | 6 | Belum |
| Finance melihat daftar booking dan laporan penjualan, tetapi tidak bisa mengubah lead, tahap, atau unit (UI dan server action) | D | 6 | Belum |

### Meta server (`e2e/meta/`, Fase 6)

| Skenario | Profil | Fase | Status |
|---|---|---|---|
| Webhook GET verifikasi: token benar mengembalikan challenge, token salah ditolak | API | 6 | Belum |
| Webhook POST signature valid: lead masuk CRM (Graph API di-mock). Signature salah: 401. Kiriman ganda: tetap satu lead | API | 6 | Belum |
| Worker outbox dengan `CRON_SECRET`: payload ke Meta (mock) sesuai spesifikasi Conversion Leads | API | 6 | Belum |
| Worker: gagal lalu retry dengan backoff, setelah batas menjadi `dead`. Event lebih dari 7 hari menjadi `expired` | API | 6 | Belum |
| Tanpa `CRON_SECRET`: 401 | API | 6 | Belum |
| Admin integrasi Meta menampilkan event gagal dan tombol kirim ulang bekerja | D | 6 | Belum |

### Widget chat (`e2e/site/chat`, Fase 7, mock provider)

| Skenario | Profil | Fase | Status |
|---|---|---|---|
| Widget tidak dimuat sebelum halaman siap (chunk tidak diminta sebelum interaksi atau idle) | D, MC | 7 | Belum |
| Tanya jawab streaming tampil benar. Panel di desktop, layar penuh di mobile. Bisa dipakai dengan keyboard, pengumuman screen reader benar | D, MC, MS | 7 | Ditulis (`site/chat.spec.ts`) |
| Pertanyaan harga tipe tanpa harga dijawab tanpa angka dan menawarkan sambung ke marketing | D | 7 | Belum |
| `create_lead`: lead masuk CRM sumber chat, ditugaskan, outbox Meta terbentuk. Tanpa persetujuan PDP ditolak | D | 7 | Belum |
| Handoff jam kerja: marketing menerima di inbox portal, balasannya muncul di widget secara realtime | D | 7 | Belum |
| Handoff di luar jam kerja: tombol WhatsApp berisi ringkasan percakapan | D, MC | 7 | Belum |
| Provider error atau timeout: widget menampilkan WhatsApp, tanpa pesan error teknis | D | 7 | Ditulis (`site/chat.spec.ts`) |
| Rate limit dan batas pesan bekerja. Pengunjung tidak bisa membaca sesi chat orang lain | D | 7 | Belum |
| Output model berisi dash panjang atau emoji tersaring sebelum tampil | D | 7 | Belum |
| Admin mengubah knowledge base lalu jawaban berikutnya memakai data baru | D | 7 | Belum |
| Satu tombol melayang (chat + WhatsApp), tidak ada dua tombol bertumpuk | D, MC | 7 | Ditulis (`site/chat.spec.ts`, `site/pages.spec.ts`) |
| Percakapan tersimpan di database, panel ditutup lalu dibuka tetap utuh, layar penuh di desktop | D, MC | 7 | Ditulis (`site/chat.spec.ts`) |
| RLS chat: anon tanpa akses, marketing membaca transkrip, pemakaian hanya dicatat server | DB | 7 | Ditulis (`08_chat.test.sql`) |
| Inbox chat: Jaka menyerahkan, manajer mengambil alih dan membalas, balasan sampai ke pengunjung lewat realtime, pesan pengunjung tidak dijawab Jaka selama dipegang, pindah ke marketing dengan notifikasi, dikembalikan ke Jaka | D | 7 | Ditulis (`crm/chat-inbox.spec.ts`) |
| Inbox chat: marketing yang belum clock in tidak bisa mengambil alih, role lain 404, sinkron balasan menolak sesi tidak valid | D | 7 | Ditulis (`crm/chat-inbox.spec.ts`) |
| RPC inbox chat: syarat bertugas, pemilik lead didahulukan, tidak bisa merebut, balasan idempoten, pindah hanya manajer, anon tanpa akses pesan | DB | 7 | Ditulis (`48_chat_inbox.test.sql`) |
| Ekspor lead CRM: Excel dan PDF mengikuti saringan (cari, tahap), judul, periode, header beku, filter otomatis, format angka dan tanggal Excel, header dan footer PDF, tercatat di audit | D | 7 | Ditulis (`crm/ekspor.spec.ts`) |
| Ekspor laporan CRM: owner mendapat 9 lembar (termasuk Kampanye), finance hanya lembar penjualan, format rupiah dan persen, PDF berkop, axe | D | 7 | Ditulis (`crm/ekspor.spec.ts`) |
| RPC `log_export`: wajib login, nama laporan divalidasi, baris audit `ekspor` atas nama pengguna | DB | 7 | Ditulis (`49_export_audit.test.sql`) |
| Strip cookie: muncul sekali, Tolak tidak memuat Pixel, pilihan tersimpan, dibuka lagi dari footer, axe | D | 9 | Ditulis (`meta/meta.spec.ts`) |
| Terima: PageView, ViewContent detail proyek, dan Contact klik WhatsApp terkirim lewat Pixel dan antrean server dengan event_id sama, sampai berstatus terkirim | D | 9 | Ditulis (`meta/meta.spec.ts`) |
| Form lead setelah Terima: event Lead dengan nomor dan email ter-hash, external_id, fbc dari fbclid, terhubung ke lead | D | 9 | Ditulis (`meta/meta.spec.ts`) |
| Jaka menyerahkan permintaan survei: Schedule sekali per percakapan | D | 9 | Ditulis (`meta/meta.spec.ts`) |
| Tanpa persetujuan tidak ada event, URL luar dan event tidak dikenal ditolak, worker menolak tanpa kunci | D | 9 | Ditulis (`meta/meta.spec.ts`) |
| Antrean Meta: event_id unik, klaim tidak ganda, event lebih dari 7 hari gagal, backoff, berhenti setelah 8 kali, hanya owner dan manajer membaca dan mengirim ulang, kunci worker tertutup | DB | 9 | Ditulis (`50_meta_outbox.test.sql`) |
| Webhook Lead Ads: verifikasi langganan dengan token, tanda tangan salah atau kosong ditolak 401 tanpa menyimpan, isi bukan halaman ditolak 400 | API | 9 | Ditulis (`meta/lead-ads.spec.ts`) |
| Lead Ads masuk CRM: sumber Iklan Meta dan nama form, nomor E.164, catatan pertanyaan tambahan, jejak iklan di `utm_touchpoints`, kiriman ulang tidak dobel, tampil di detail lead owner | D | 9 | Ditulis (`meta/lead-ads.spec.ts`) |
| Lead Ads dengan nomor HP tidak valid: gagal dengan alasan, tidak membuat lead | API | 9 | Ditulis (`meta/lead-ads.spec.ts`) |
| Antrean Lead Ads: unik per leadgen_id, klaim tidak ganda, ingest idempoten, gagal permanen, hanya owner dan manajer membaca, mengatur proyek form, dan mengambil ulang | DB | 9 | Ditulis (`51_meta_lead_ads.test.sql`) |
| Conversion Leads: tahap lead berubah, event `system_generated` dengan sumber CRM dan lead_id Meta terbentuk lalu terkirim | API | 9 | Ditulis (`meta/sinkron.spec.ts`) |
| Sinkron Meta: owner membuka dari menu CRM, axe, detail event gagal dengan alasan, Kirim ulang sampai terkirim, proyek form iklan tersimpan | D | 9 | Ditulis (`meta/sinkron.spec.ts`) |
| Manajer marketing mengambil ulang lead iklan gagal sampai masuk CRM, marketing 404 dan tanpa menu | D | 9 | Ditulis (`meta/sinkron.spec.ts`) |
| Biaya iklan: worker mengambil biaya per kampanye dari Marketing API (mock), biaya otomatis masuk biaya pemasaran, kampanye dihubungkan ke proyek dari Sinkron Meta, tampil di bagian Kampanye Meta Laporan CRM | D | 9 | Ditulis (`meta/biaya-iklan.spec.ts`) |
| Biaya iklan di database: klaim 12 jam, pembulatan rupiah, kampanye hilang dihapus dari bulannya, rollup ke biaya pemasaran per proyek, laporan kampanye per role, coba lagi 1 jam setelah gagal | DB | 9 | Ditulis (`53_meta_ad_spend.test.sql`) |
| Trigger Conversion Leads: mati sebelum Conversions API aktif, payload sesuai spesifikasi (sumber CRM, lead_id angka, email dan HP ter-hash), hanya saat tahap berubah, berhenti setelah dimatikan | DB | 9 | Ditulis (`52_meta_crm_sync.test.sql`) |

### Lapangan (`e2e/lapangan/`, Fase 8)

| Skenario | Profil | Fase | Status |
|---|---|---|---|
| Absensi tim lapangan di lokasi proyek: di dalam geofence diterima (geolocation Playwright), di luar geofence ditolak dengan opsi alasan, selfie wajib | MC, MS | 8 | Belum |
| Absensi marketing di kantor diterima. Canvassing di luar radius tersimpan dengan alasan, lalu disetujui atau ditolak marketing_manager | MC, MS | 8 | Belum |
| Laporan harian lengkap dengan foto (`setInputFiles` foto besar): tersimpan, foto terkompresi di bawah target ada di bucket privat | MC, MS | 8 | Belum |
| Site manager menyetujui dan mengembalikan laporan. Supervisor melihat catatannya dan bisa mengedit laporan yang dikembalikan | MC | 8 | Belum |
| Progres yang disetujui dan dipilih tampil di halaman progres website | D | 8 | Belum |
| Supervisor tidak bisa membuka laporan proyek lain atau dashboard owner | MC | 8 | Belum |
| Kendala: buat, ubah prioritas, selesaikan | MC | 8 | Belum |

### PWA offline (`e2e/pwa/`, Fase 8)

| Skenario | Profil | Fase | Status |
|---|---|---|---|
| Manifest valid (nama, start_url, scope, ikon maskable), ikon termuat, link manifest di halaman portal | D | 2 (PWA) | Ditulis (`pwa.spec.ts`) |
| Service worker disajikan dengan `Service-Worker-Allowed` dan tanpa cache | D | 2 (PWA) | Ditulis (`pwa.spec.ts`) |
| Halaman offline tanpa login: axe dan responsif | D | 2 (PWA) | Ditulis (`pwa.spec.ts`) |
| Halaman offline muncul saat tidak ada koneksi (`context.setOffline`) setelah service worker aktif, lalu pulih saat online | D (Chromium, satu-satunya yang didukung Playwright untuk service worker) | 2 (PWA) | Ditulis (`pwa.spec.ts`) |
| Subdomain portal: path bersih di host portal, `/portal` di website 404, alamat lama dialihkan | Unit (`portal-host.test.ts`) | 2 (PWA) | Ditulis |
| Isi 2 laporan saat offline, reload, data masih ada di antrian | MC | 8 | Belum |
| Kembali online: keduanya terkirim tepat satu kali, status sinkron berubah | MC | 8 | Belum |
| Koneksi putus di tengah upload foto: tidak ada data ganda, upload dilanjutkan | MC | 8 | Belum |
| Konflik: laporan disetujui di server saat perubahan offline masih antre, client menampilkan status konflik | MC | 8 | Belum |
| Absensi offline tersimpan dengan `captured_at` asli dan terkirim saat online | MC | 8 | Belum |

### Marketing dan owner (`e2e/marketing/`, `e2e/owner/`, Fase 8)

| Skenario | Profil | Fase | Status |
|---|---|---|---|
| Aktivitas marketing dari CRM otomatis muncul di laporan marketing tanpa input ulang | MC | 8 | Belum |
| Target vs realisasi dan peringkat tim sesuai data seed | MC | 8 | Belum |
| Dashboard owner: angka sesuai seed, filter periode, drill-down sampai data mentah | D, MC | 8 | Belum |
| Ekspor Excel dan PDF berhasil diunduh dan isinya sesuai filter | D | 8 | Belum |
| Skor KPI dihitung sesuai definisi dan bobot (fungsi dipanggil di test) | D | 8 | Belum |
| Lonceng: jumlah belum dibaca, buka notifikasi menandai dibaca dan menuju halaman tujuan, tandai semua dibaca (`pwa/notifikasi.spec.ts`) | C | 8 | Ditulis |
| Lonceng realtime: notifikasi baru muncul tanpa memuat ulang, notifikasi akun lain tidak terlihat, keadaan kosong | C | 8 | Ditulis |
| Pemicu: ajukan absen luar lokasi memberi tahu owner, keputusan memberi tahu karyawan (lonceng dan email Mailpit), reset sidik jari memberi tahu karyawan | C | 8 | Ditulis |
| Shortcut beranda: dua baris per halaman (8 di HP, 12 di tablet 820 px), geser ke halaman berikutnya, header portal tanpa blur (`pwa/shortcut.spec.ts`) | C | 8 | Ditulis |
| Akun saya: status notifikasi HP saat kunci VAPID belum diisi. Kirim push asli tidak diuji E2E (butuh layanan push browser), payload diuji unit | C | 8 | Ditulis |

### Rilis (Fase 9)

| Skenario | Profil | Fase | Status |
|---|---|---|---|
| Audit: setiap route dan server action di kode tercakup minimal satu skenario di dokumen ini | CI skrip | 9 | Belum |
| Seluruh suite lolos 3 kali berturut-turut tanpa retry | CI | 9 | Belum |
| Smoke test ke URL production setelah deploy | CI `preview.yml` | 9 | Belum |
| Bundle client tidak berisi secret (`GEMINI_API_KEY`, service role, token Meta) | CI skrip | 9 | Belum |

### Agenda CRM (`e2e/crm/agenda.spec.ts`)

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Jadwalkan survei (tersimpan di database dengan jam WIB benar), tampil di agenda 7 hari halaman CRM, hasil wajib ditulis lalu selesai dan tercatat di riwayat, tugas follow-up dibuat lalu ditandai selesai, axe dan responsif | `crm/agenda.spec.ts` | PWA | Ditulis |
| Pengingat survei 20 menit lagi masuk lonceng marketing pemilik lead | `crm/agenda.spec.ts` | PWA | Ditulis |
| Database agenda: pengingat survei dan tugas lewat tenggat sekali saja, akses mengikuti lead, client tidak bisa menulis langsung, pengingat tertutup untuk akun portal | `supabase/tests/database/24_crm_agenda.test.sql` | PWA | Ditulis |

### Cek mesin wajah (`e2e/site/face-health.spec.ts`)

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| `/api/health/face` menjalankan model YuNet dan SFace asli di build production dan mengenali foto contoh, tanpa cache. Workflow deploy memanggilnya setelah tayang dan mengembalikan versi sebelumnya kalau gagal | `site/face-health.spec.ts` | PWA | Ditulis |

### Persetujuan dengan wajah (`e2e/owner/persetujuan-wajah.spec.ts`)

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Owner tanpa sidik jari menyetujui dengan foto wajah: cap bermetode `wajah` dan cek wajah `tanda_tangan` tercatat, axe | `owner/persetujuan-wajah.spec.ts` | PWA | Ditulis |
| Owner tanpa sidik jari dan wajah diarahkan ke Akun saya, mendaftarkan wajah (akun yang tidak wajib absen), status Wajah terdaftar tampil | `owner/persetujuan-wajah.spec.ts` | PWA | Ditulis |

### Stok unit (`e2e/crm/unit.spec.ts`)

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Manajer menambah unit (validasi, tersimpan di database), marketing menahan unit dengan catatan, marketing lain tidak bisa menahan atau melepas, penahan melepas hold, axe dan responsif | `crm/unit.spec.ts` | PWA | Ditulis |
| Marketing tidak melihat tombol tambah unit dan aturan hold, owner mengubah aturan hold dengan validasi | `crm/unit.spec.ts` | PWA | Ditulis |
| Database stok unit: hold 24 jam, batas hold per orang, unit yang sudah di-hold tidak bisa di-hold lagi, hanya penahan atau manajer yang melepas, pelepasan otomatis dengan notifikasi, aturan hanya diubah owner | `supabase/tests/database/25_unit_stock.test.sql` | PWA | Ditulis |

### Portal agen (`e2e/owner/agen.spec.ts`)

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Portal agen nonaktif: alamat agen 404 | `owner/agen.spec.ts` | PWA | Ditulis |
| Owner mendaftarkan kantor agen (validasi, HP dan NPWP dinormalisasi, rekening), mengunggah PDF perjanjian ke bucket privat, mengundang lewat email, mengaktifkan portal, agen aktivasi dari tautan email lalu masuk, axe dan responsif | `owner/agen.spec.ts` | PWA | Ditulis |
| Akun agen ditolak di portal karyawan, karyawan ditolak di portal agen, halaman agen owner tersembunyi dari marketing | `owner/agen.spec.ts` | PWA | Ditulis |
| Owner menonaktifkan agen: akun dan profil nonaktif, agen tidak bisa masuk | `owner/agen.spec.ts` | PWA | Ditulis |
| Agen yang belum membuat password diarahkan ke aktivasi | `owner/agen.spec.ts` | PWA | Ditulis |
| Agen membuka siteplan proyek: kavling tersedia dengan harga, kavling terjual tanpa harga, tanpa tombol WhatsApp | `owner/agen.spec.ts` | PWA | Ditulis |
| Database agen: portal nonaktif bawaan, kode otomatis, role agen tidak bisa digabung, agen hanya melihat datanya sendiri, marketing tidak melihat agen, hanya owner yang mengaktifkan portal | `supabase/tests/database/26_agents.test.sql` | PWA | Ditulis |
| Agen mendaftarkan konsumen (validasi, lead sumber agen dan klaim 30 hari di database), nomor yang sudah ada di CRM ditolak, halaman unit, materi, dan notifikasi lolos axe | `owner/agen.spec.ts` | PWA | Ditulis |
| Manajer membuka klaim agen dari CRM, memperpanjang (validasi 90 hari) dan membatalkan dengan alasan, booking mengunci klaim dan memberi tahu agen lewat lonceng | `owner/agen.spec.ts` | PWA | Ditulis |
| Database klaim: nomor CRM ditolak, persetujuan wajib, agen lain tidak melihat dan tidak bisa mengklaim ulang, karyawan tidak bisa mendaftarkan, hanya manajer yang memperpanjang, booking mengunci dan memberi notifikasi, kedaluwarsa otomatis hanya oleh sistem | `supabase/tests/database/27_agent_claims.test.sql` | PWA | Ditulis |
| Owner menambah skema komisi per proyek (validasi persen) dan mengubah tarif PPh (validasi 50%) | `owner/agen.spec.ts` | PWA | Ditulis |
| Keuangan menetapkan harga jual, owner menyetujui termin booking, keuangan mencatat transfer dengan bukti PDF, agen melihat komisi dan bukti, axe dan responsif | `owner/agen.spec.ts` | PWA | Ditulis |
| Database komisi: komisi otomatis saat closing, skema dipilih otomatis, perhitungan termin dan PPh, hanya owner menyetujui, bukti di folder agen, notifikasi transfer, termin akad siap saat akad, batal membatalkan termin yang belum dibayar | `supabase/tests/database/28_agent_commissions.test.sql` | PWA | Ditulis |

### Papan tahap lead (`e2e/crm/kanban.spec.ts`)

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Marketing membuka tampilan papan, memindahkan lead lewat menu tahap dan lewat seret, riwayat perubahan tahap tercatat, axe dan responsif | `crm/kanban.spec.ts` | PWA | Ditulis |

### Buku tamu show unit (`e2e/crm/buku-tamu.spec.ts`)

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Tamu mengisi buku tamu (validasi), lead walk in masuk CRM dengan sumber buku tamu, form kosong lagi untuk tamu berikutnya, axe dan responsif | `crm/buku-tamu.spec.ts` | PWA | Ditulis |
| Manajer membuka daftar buku tamu dari CRM, QR tampil per proyek, poster QR terunduh sebagai PDF, slug yang tidak ada 404 | `crm/buku-tamu.spec.ts` | PWA | Ditulis |
### Referral konsumen (`e2e/crm/referral.spec.ts`)

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Program nonaktif tersembunyi dari marketing, owner mengaktifkan dengan validasi nominal, marketing membuat kode (validasi, tersimpan di database), axe dan responsif | `crm/referral.spec.ts` | PWA | Ditulis |
| Lead dari tautan `?ref=` di form website tertaut ke kode, akad membuat hadiah siap, owner menyetujui, keuangan mentransfer dengan bukti PDF | `crm/referral.spec.ts` | PWA | Ditulis |
| Owner menautkan kode referral ke lead walk in dari detail lead (validasi format) | `crm/referral.spec.ts` | PWA | Ditulis |
| Database referral: kode hanya saat program aktif, satu kode per nomor, marketing tidak melihat hadiah dan tidak bisa menautkan manual, tautan dari form, kode ganda dan kode salah diabaikan, akad memberi tahu owner, hanya owner menyetujui, bukti wajib | `supabase/tests/database/29_referrals.test.sql` | PWA | Ditulis |
### Gabung lead duplikat (`e2e/crm/merge.spec.ts`)

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Owner melihat saran duplikat, validasi pilihan, menggabungkan, aktivitas pindah, riwayat penggabungan tampil, alamat lead lama dialihkan ke lead utama | `crm/merge.spec.ts` | PWA | Ditulis |
| Database: hanya manajer yang menggabungkan dan melihat saran, data dan tag digabung, aktivitas pindah, snapshot tersimpan | `supabase/tests/database/30_lead_merge.test.sql` | PWA | Ditulis |

### Booking unit (`e2e/crm/booking.spec.ts`)

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Marketing booking unit dari stok (validasi pembeli), unit terkunci dan lead tahap booking fee, mengirim bukti PDF, keuangan menerima booking fee, axe dan responsif | `crm/booking.spec.ts` | PWA | Ditulis |
| Manajer membatalkan booking yang belum dibayar (validasi alasan), unit tersedia lagi | `crm/booking.spec.ts` | PWA | Ditulis |
| Database booking: hanya lead milik sendiri, unit terkunci, harga dan booking fee dari pengaturan, kode otomatis, unit tidak bisa dibooking dua kali, marketing lain tidak melihat, bukti wajib di folder booking, hanya keuangan memverifikasi, booking terverifikasi tidak bisa dibatalkan langsung, kedaluwarsa otomatis | `supabase/tests/database/31_bookings.test.sql` | PWA | Ditulis |

### SPR (`e2e/crm/spr.spec.ts`)

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Marketing mengajukan SPR dengan data pembeli (validasi NIK dan alamat), owner menyetujui dengan tanda tangan wajah, nomor SPR terbit, PDF berkop terunduh, SPR bertanda tangan dan bermeterai diunggah dengan nomor seri | `crm/spr.spec.ts` | PWA | Ditulis |
| Database SPR: menunggu booking fee diterima, butuh syarat dari owner, NIK 16 angka, tidak bisa diajukan dua kali, tugas persetujuan terbuat, pengaju tidak menyetujui sendiri, nomor SPR, cap terverifikasi, PDF bermeterai wajib di folder booking | `supabase/tests/database/32_spr.test.sql` | PWA | Ditulis |
### Jadwal bayar konsumen (`e2e/crm/jadwal-bayar.spec.ts`)

| Skenario | Spec | Fase | Status |
|---|---|---|---|
| Marketing membuka detail booking, membuat jadwal KPR (validasi DP minimal), mencatat bayar uang muka sebagian dengan bukti, keuangan menerima, status tagihan sebagian, axe dan responsif | `crm/jadwal-bayar.spec.ts` | PWA | Ditulis |
| Database jadwal: DP minimal KPR, nominal jadwal KPR, tenor cash bertahap dibatasi, total sama dengan harga, nominal tidak melebihi sisa, jadwal terkunci setelah ada pembayaran, hanya keuangan memverifikasi, pembayaran sebagian | `supabase/tests/database/33_payment_schedules.test.sql` | PWA | Ditulis |

### Berkas konsumen (`e2e/crm/berkas-konsumen.spec.ts`)

| Skenario | Spec | Area | Status |
|---|---|---|---|
| Marketing mengunggah KTP (foto dikompres di bawah 800 KB) dan NPWP (PDF) di detail lead, keuangan menolak KTP dengan alasan (notifikasi ke marketing), owner memvalidasi NPWP, hitungan berkas wajib KPR, axe dan responsif | `crm/berkas-konsumen.spec.ts` | PWA | Ditulis |
| Marketing lain mendapat 404 saat membuka atau mengunggah berkas lead orang lain, file selain foto atau PDF ditolak, pemilik lead dialihkan ke signed URL | `crm/berkas-konsumen.spec.ts` | PWA | Ditulis |
| Database jadwal: DP minimal KPR, nominal jadwal KPR, tenor cash bertahap dibatasi, total sama dengan harga, nominal tidak melebihi sisa, jadwal terkunci setelah ada pembayaran, hanya keuangan memverifikasi, pembayaran sebagian | `supabase/tests/database/33_payment_schedules.test.sql` | PWA | Ditulis |

### Proses KPR (`e2e/crm/kpr.spec.ts`)

| Skenario | Spec | Area | Status |
|---|---|---|---|
| Owner menambah bank mitra (validasi nama dan nomor HP, nomor tersimpan E.164), axe dan responsif | `crm/kpr.spec.ts` | PWA | Ditulis |
| Marketing mengajukan KPR dari detail booking, owner memajukan tahap sampai SP3K (validasi nomor SP3K) dan akad kredit, riwayat 5 tahap, keuangan mencatat pencairan (validasi plafon), tagihan pencairan berkurang, pembayaran diterima tanpa bukti, notifikasi tahap ke marketing | `crm/kpr.spec.ts` | PWA | Ditulis |
| Marketing tidak bisa mengubah tahap, booking non KPR tidak menampilkan proses KPR | `crm/kpr.spec.ts` | PWA | Ditulis |
| Database KPR: hanya booking KPR, pengajuan ganda ditolak, tahap tidak boleh dilompati, SP3K wajib nomor, akad membatalkan bank lain, notifikasi tahap, pencairan butuh jadwal dan tidak melebihi plafon, tagihan lunas dan pengajuan selesai | `supabase/tests/database/35_kpr.test.sql` | PWA | Ditulis |

### PPJB (`e2e/crm/ppjb.spec.ts`)

| Skenario | Spec | Area | Status |
|---|---|---|---|
| Owner mengisi pasal dan penandatangan PPJB (validasi panjang dan nama), axe | `crm/ppjb.spec.ts` | PWA | Ditulis |
| Marketing mengajukan PPJB dari dialog booking, owner menyetujui dengan wajah, booking pindah ke tahap PPJB dengan nomor resmi, PDF terunduh, PPJB bermeterai diunggah dan tersimpan | `crm/ppjb.spec.ts` | PWA | Ditulis |
| Tombol PPJB tidak tampil sebelum SPR bermeterai | `crm/ppjb.spec.ts` | PWA | Ditulis |
| Database PPJB: syarat SPR bermeterai, jadwal bayar, isi dari owner, tidak dobel, tugas persetujuan, pengaju tidak menyetujui sendiri, nomor PPJB, cap terverifikasi, file wajib PPJB | `supabase/tests/database/36_ppjb.test.sql` | PWA | Ditulis |

### Akad dan serah terima (`e2e/crm/akad.spec.ts`)

| Skenario | Spec | Area | Status |
|---|---|---|---|
| Owner mencatat akad dengan scan AJB (validasi nomor akta dan PPAT), booking akad, unit terjual, lead akad, serah terima kunci (validasi jumlah kunci) dengan nomor BAST, PDF BAST terunduh, BAST bertanda tangan diunggah, axe dan responsif | `crm/akad.spec.ts` | PWA | Ditulis |
| Akad ditolak selama tagihan belum lunas, status booking tetap PPJB | `crm/akad.spec.ts` | PWA | Ditulis |
| Database akad dan serah terima: syarat PPJB bermeterai, tagihan lunas, akad kredit KPR, peran, scan AJB di folder booking, dampak ke unit dan lead, tanggal dan jumlah kunci, nomor BAST, file BAST | `supabase/tests/database/37_akad_handover.test.sql` | PWA | Ditulis |

### Pembatalan booking (`e2e/crm/pembatalan.spec.ts`)

| Skenario | Spec | Area | Status |
|---|---|---|---|
| Owner mengisi aturan pembatalan (validasi penalti 0 sampai 100 persen), axe | `crm/pembatalan.spec.ts` | PWA | Ditulis |
| Marketing mengajukan pembatalan (validasi alasan), hitungan refund tampil, owner menyetujui dengan wajah, booking batal dan unit tersedia, keuangan mencatat refund dengan bukti | `crm/pembatalan.spec.ts` | PWA | Ditulis |
| Database pembatalan: syarat booking fee diterima, aturan owner, alasan, tidak dobel, hitungan refund, pengaju tidak menyetujui sendiri, dampak ke booking dan unit, refund oleh keuangan dengan bukti, notifikasi | `supabase/tests/database/38_cancellation.test.sql` | PWA | Ditulis |

### Pindah unit (`e2e/crm/pindah-unit.spec.ts`)

| Skenario | Spec | Area | Status |
|---|---|---|---|
| Marketing mengajukan pindah unit (validasi unit tujuan), owner menyetujui dengan wajah, booking lama batal, booking baru di unit tujuan membawa uang masuk, status unit berpindah, tautan ke booking baru, axe | `crm/pindah-unit.spec.ts` | PWA | Ditulis |
| Database pindah unit: unit tujuan tersedia, alasan, tidak dobel, uang terbawa dan diskon, pengaju tidak menyetujui sendiri, booking lama batal dan booking baru dengan data pembeli | `supabase/tests/database/39_unit_transfer.test.sql` | PWA | Ditulis |

### Diskon dan promo (`e2e/crm/diskon.spec.ts`)

| Skenario | Spec | Area | Status |
|---|---|---|---|
| Owner mengatur batas diskon per peran (validasi 0 sampai 100 persen), membuat promo persen (validasi nama), menonaktifkan promo dari dialog detail, axe dan responsif | `crm/diskon.spec.ts` | PWA | Ditulis |
| Marketing memberi diskon dalam batas (langsung berlaku), diskon di atas batas menunggu dan disetujui owner dengan wajah, lalu memakai promo proyek; harga jual dan riwayat diskon dicek di database | `crm/diskon.spec.ts` | PWA | Ditulis |
| Database diskon: alasan wajib, batas peran, satu pengajuan menunggu, pengaju tidak menyetujui sendiri, promo sekali per booking, terkunci setelah jadwal bayar | `supabase/tests/database/40_discounts.test.sql` | PWA | Ditulis |

### Simulasi pembayaran dan penawaran (`e2e/crm/penawaran.spec.ts`)

| Skenario | Spec | Area | Status |
|---|---|---|---|
| Marketing membuat penawaran KPR dari detail lead: unit wajib, uang muka minimal terisi otomatis dan mengikuti promo, rincian simulasi, uang muka di bawah batas ditolak, penawaran tersimpan dengan rincian dan lead naik ke negosiasi, PDF terunduh, axe dan responsif | `crm/penawaran.spec.ts` | PWA | Ditulis |
| Simulasi cash bertahap dari stok unit: lead wajib, bulan di atas batas ditolak, rincian 6 angsuran, penawaran tersimpan dengan total sama dengan harga | `crm/penawaran.spec.ts` | PWA | Ditulis |
| Database penawaran: hanya lead milik sendiri, uang muka minimal, rincian harus sama dengan harga, unit yang sudah dibooking ditolak, jumlah bulan hanya untuk cicilan, promo dan booking fee dari database, RLS per lead, riwayat lead | `supabase/tests/database/42_sales_offers.test.sql` | PWA | Ditulis |

### Analisa konsumen (`e2e/crm/analisa-konsumen.spec.ts`)

| Skenario | Spec | Area | Status |
|---|---|---|---|
| Marketing mengajukan analisa dari detail lead: penghasilan, harga atau unit, dan kesimpulan wajib, NIK 16 angka, hasil analisa (total penghasilan, angsuran KPR, rasio, rekomendasi) langsung terlihat, tersimpan dengan rasio dari database dan tugas persetujuan, tombol hilang selama menunggu, owner menyetujui dengan cap wajah, detail menampilkan cap, PDF terunduh, axe dan responsif | `crm/analisa-konsumen.spec.ts` | PWA | Ditulis |
| Analisa belum layak tanpa unit: alasan uang muka kurang dan pekerjaan tanpa bukti penghasilan tampil, owner menolak dengan alasan, notifikasi ke marketing, marketing bisa mengajukan ulang | `crm/analisa-konsumen.spec.ts` | PWA | Ditulis |
| Database analisa: hanya lead milik sendiri, kesimpulan wajib, harga dari unit, rasio dan batas cicilan dihitung database, tidak dobel selama menunggu, langkah pertama ke manajer marketing, pengaju tidak memutuskan sendiri, manajer lalu Direktur Utama, cap cocok dengan isi | `supabase/tests/database/43_consumer_analysis.test.sql` | PWA | Ditulis |
### Komisi tim (`e2e/crm/komisi-tim.spec.ts`)

| Skenario | Spec | Area | Status |
|---|---|---|---|
| Owner menambah skema komisi marketing per proyek (persen wajib), SPR disetujui membuat komisi marketing dan ketua tim (ketua tanpa skema berstatus belum ada skema), termin uang muka menunggu pembayaran konsumen lalu siap setelah 10% dibayar, owner menyetujui, keuangan wajib bukti lalu mentransfer, notifikasi ke marketing, marketing hanya melihat komisinya sendiri tanpa tombol skema, axe dan responsif | `crm/komisi-tim.spec.ts` | PWA | Ditulis |
| Booking batal membatalkan termin komisi yang belum dibayar dengan alasan pembatalan | `crm/komisi-tim.spec.ts` | PWA | Ditulis |
| Database komisi tim: hanya owner mengatur skema, komisi marketing dan ketua tim dari skema saat SPR, pembagian termin, batas pembayaran konsumen, notifikasi owner, RLS per pemilik dan tim, hanya owner menyetujui, transfer wajib bukti, booking batal | `supabase/tests/database/44_sales_commissions.test.sql` | PWA | Ditulis |
### Laporan CRM (`e2e/crm/laporan-crm.spec.ts`)

| Skenario | Spec | Area | Status |
|---|---|---|---|
| Owner membuka Laporan dari menu CRM, filter proyek, funnel memakai tahap terjauh, biaya per lead, sumber Iklan Meta dengan biaya dan biaya per lead, closing per marketing, alasan batal, penjualan dengan uang diterima dan sisa tagihan, axe dan responsif | `crm/laporan-crm.spec.ts` | PWA | Ditulis |
| Proyek tanpa data di periode bulan lalu menampilkan keadaan kosong funnel dan penjualan | `crm/laporan-crm.spec.ts` | PWA | Ditulis |
| Manajer marketing mencatat biaya (validasi jumlah), biaya ganda ditolak, mengubah, lalu menghapus biaya, dicek sampai baris `marketing_spends` | `crm/laporan-crm.spec.ts` | PWA | Ditulis |
| Keuangan hanya melihat bagian penjualan dan tidak bisa membuka biaya pemasaran, marketing tidak melihat menu Laporan dan mendapat 404 | `crm/laporan-crm.spec.ts` | PWA | Ditulis |
| Database laporan: hanya owner dan manajer mencatat atau menghapus biaya, biaya ganda ditolak, periode tidak valid ditolak, funnel tahap terjauh, sumber, komisi closing, waktu respons, alasan batal, cakupan per tim, laporan penjualan keuangan | `supabase/tests/database/45_crm_reports.test.sql` | PWA | Ditulis |
### Alih nama pembeli (`e2e/crm/alih-nama.spec.ts`)

| Skenario | Spec | Area | Status |
|---|---|---|---|
| Owner mengatur biaya alih nama (validasi isian kosong) dan nilainya tersimpan | `crm/alih-nama.spec.ts` | PWA | Ditulis |
| Marketing mengajukan alih nama (validasi NIK, alasan, bukti biaya wajib), owner menyetujui dengan wajah, data pembeli berganti, booking kembali ke tahap SPR, tautan SPR lama, form SPR baru terisi data pembeli baru, axe | `crm/alih-nama.spec.ts` | PWA | Ditulis |
| Database alih nama: biaya wajib diatur, bukti biaya, pembeli harus berbeda, tidak dobel, pengaju tidak menyetujui sendiri, booking kembali ke SPR, berkas lama perlu diganti, cap SPR lama tetap asli dan ditandai sudah diganti | `supabase/tests/database/41_buyer_transfer.test.sql` | PWA | Ditulis |
| Database pindah unit: unit tujuan tersedia, alasan, tidak dobel, uang terbawa dan diskon, pengaju tidak menyetujui sendiri, booking lama batal dan booking baru dengan data pembeli | `supabase/tests/database/39_unit_transfer.test.sql` | PWA | Ditulis |
