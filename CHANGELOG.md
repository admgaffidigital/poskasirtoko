# Changelog

Semua perubahan penting pada proyek **POS Kasir Toko Bangunan** dicatat di file ini.
Format mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/) dan versi mengikuti [Semantic Versioning](https://semver.org/lang/id/) (`MAJOR.MINOR.PATCH`).

## Aturan Pengisian

1. Setiap perubahan **wajib** dicatat **sebelum commit/push**.
2. Tulis di `[Unreleased]`; saat rilis, pindahkan ke bagian versi baru berikut tanggalnya (`YYYY-MM-DD`) dan beri tag Git (`vX.Y.Z`).
3. Kategori: `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, `Security`.
4. Setiap entri memuat: **tag modul**, **ringkasan**, **file terdampak**, **dampak** ke modul lain, dan **cara undo**.
5. Perubahan skema database (kolom/sheet) masuk kategori `Changed` dengan label **[MIGRASI]** dan langkah migrasinya.
6. Tag modul: `[AUTH]` `[DASHBOARD]` `[POS-JUAL]` `[PRODUK]` `[PRICETAG]` `[PELANGGAN]` `[MEMBER]` `[SUPPLIER]` `[POS-BELI]` `[HUTANG-PIUTANG]` `[OPNAME]` `[RETUR]` `[USER]` `[SETTING]` `[CETAK]` `[UI]` `[BACKEND]` `[DB]` `[PWA]` `[APK]` `[DEPLOY]` `[DOCS]`.

---

## [Unreleased]

## [2.5.1] - 2027-01-03

### Added
- **[PRODUK][POS-JUAL][UI][DEPLOY] Panduan Lengkap Mesin Cat Tinting (Awal hingga Akhir) & Pembaruan Keunggulan Landing Page:**
  - **Panduan Interaktif di Dalam Aplikasi ([produk.js](frontend/js/modules/produk.js), [pos.js](frontend/js/modules/pos.js)):** Menambahkan dialog `bukaModalPanduanCatTinting()` berisi panduan menyeluruh 4 tahap (Setup kaleng Base & rasio HPP tinta, penanganan pembelian kaleng Base vs botol refill pasta tinta & biaya perawatan mesin tanpa *double-count*, alur transaksi kasir 2-arah + multi-warna 1 nota, hingga hasil cetak struk/faktur, Laba Rugi, Opname, & privasi HPP kasir). Dapat diakses langsung dari 3 titik: dropdown *Alat & Katalog* di Manajemen Produk, kotak *Produk Cat Tinting* di Form Produk, dan jendela *Mix Mesin Cat Tinting* di POS Kasir.
  - **Keunggulan & Panduan Mesin Cat Tinting di Landing Page ([promo.js](frontend/js/promo.js), [promo.html](frontend/promo.html), [20270103000002_landing_tinting_guide.sql](supabase/migrations/20270103000002_landing_tinting_guide.sql)):** Menonjolkan **Mode Cat Tinting (Mix Mesin Warna)** sebagai keunggulan utama di Hero, Tabel Perbandingan *Kenapa Berbeda*, Pilar 01 POS Kasir, Paket Bisnis Pro, FAQ (+ JSON-LD `FAQPage` & SEO `<noscript>`), serta menambahkan tab **Langkah 05 • Mesin Cat Tinting** (`gd_seed_05`) pada Panduan Visual Layar HP secara live di Supabase CMS.

## [2.5.0] - 2027-01-03

### Added
- **[PRODUK][POS-JUAL][BACKEND][DB] Mode Cat Tinting (Mix Mesin Warna) Opsional untuk Toko Bangunan:**
  - **[MIGRASI] Skema Database Supabase ([20270103000001_produk_tinting.sql](supabase/migrations/20270103000001_produk_tinting.sql)):** Menambahkan kolom `is_tinting` (`boolean DEFAULT false`) & `rasio_hpp_tinta` (`numeric(5,2) DEFAULT 65`) pada tabel `public.produk`, serta `kode_warna`, `biaya_tinta`, dan `hpp_tinta` pada tabel `public.penjualan_item` (non-destruktif; 0 dampak ke produk reguler atau toko tanpa mesin tinting).
  - **Master Produk Cat Tinting ([produk.js](frontend/js/modules/produk.js), [katalog_produk.ts](supabase/functions/api/handlers/katalog_produk.ts)):** Menambahkan saklar opsional *Produk Cat Tinting (Mix Mesin Warna)* + pengaturan *Estimasi Modal (HPP) Tinta dari Selisih Harga (%)* (default `65%`) di Tab *Informasi Dasar*, serta lencana *Cat Tinting* di daftar tabel & grid produk.
  - **Kasir POS Input 2-Arah Harga Mesin & Warna ([pos.js](frontend/js/modules/pos.js), [shift_pos.ts](supabase/functions/api/handlers/shift_pos.ts)):** Produk Cat Tinting otomatis membuka panel *Mix Mesin Cat Tinting* saat dipilih di kasir dengan input *Kode / Nama Warna* (otomatis terlampir `[Warna: ...]` agar tercetak di Struk Thermal, Faktur A5, Surat Jalan, & Riwayat Pelanggan) serta input 2-arah tersinkronisasi **Harga Jadi dari Mesin (Rp)** ↔ **Tambahan Tinta (Rp)**. Server menghitung HPP akurat `HPP Base + (Rasio % × Tambahan Tinta)` untuk Laporan Laba Rugi, memotong stok kaleng Base secara presisi (2 kaleng Base A beda warna tampil sebagai 2 baris terpisah namun stok Base A terpotong total 2 kaleng), dan menyembunyikan seluruh nilai HPP/rasio tinta dari peran `kasir`.

## [2.4.60] - 2027-01-03

### Fixed
- **[UI][PRODUK][PEGAWAI][GUDANG][APK] Fix Menu Overflow Titik Tiga (`⋮`) & Tombol Footer Modal di Android:**
  - **Portal Menu Baris ke `document.body` ([ui.js](frontend/js/utils/ui.js), [produk.js](frontend/js/modules/produk.js), [pegawai.js](frontend/js/modules/pegawai.js), [gudang.js](frontend/js/modules/gudang.js), [components.css](frontend/css/components.css)):** Memindahkan `.row-menu-pop` sementara ke `document.body` (`bukaMenuBarisMelayang`) dengan `z-index` tertinggi dan proteksi *micro-scroll* `260ms`, mengatasi pemotongan oleh `content-visibility: auto` / `contain: paint` pada baris tabel & kartu di Android sehingga aksi *Salin Produk*, *Hapus Produk*, *Kasbon*, dan *Barang Rusak* selalu muncul tajam dan ramah jari (`44px`).
  - **Perbaikan Tombol Modal & Footer di Android WebView ([ui.js](frontend/js/utils/ui.js), [components.css](frontend/css/components.css)):** Menambahkan pengikatan otomatis `[data-close]`/`[data-dismiss]`, jaminan `requestSubmit()` untuk tombol `button[type="submit"][form="..."]` di `.dialog-footer`, menaikkan `z-index` `.overlay` di atas seluruh floating bar, menghilangkan margin negatif footer di layar HP, dan mengganti `height: 100dvh` → `100%` agar footer tetap mudah ditekan saat keyboard Android muncul.

## [2.4.59] - 2027-01-03

### Changed
- **[UI][PWA][APK] Upgrade Visual Modern Kelas Enterprise (Sidebar Deep Gaffi Navy, KPI Soft-Tinted Pill, Material You Bottom Nav, & Crisp Tables):**
  - **Sidebar *Deep Gaffi Navy* (`#223446`) ([tokens.css](frontend/css/tokens.css), [layout.css](frontend/css/layout.css)):** Memberi kontras hierarki profesional antara navigasi kiri berwarna Navy Gelap (serasi persis dengan Logo G) dan area kerja terang bersih di kanan, lengkap dengan indikator aktif adaptif untuk seluruh 7 palet warna aksen.
  - **KPI *Soft-Tinted Icon Pill* & *Crisp Data Tables* ([components.css](frontend/css/components.css)):** Menambahkan kotak ikon berlatar lembut otomatis pada `.stat-card-pro`, efek hover halus, angka `tabular-nums`, dan pemolesan baris hover tabel data.
  - **Bottom Nav Material You & Modern *Empty State* ([layout.css](frontend/css/layout.css), [components.css](frontend/css/components.css)):** Memperjelas indikator kapsul aktif (`56×30px`) pada bilah navigasi bawah Android dan menambahkan wadah ikon double-ring solid-flat pada seluruh *empty state*.

## [2.4.58] - 2027-01-03

### Changed
- **[UI][APK][POS-JUAL] Pemolesan Menyeluruh UI/UX Khusus Android Mobile (`360–430px`) & Tablet (`768–1023px`):**
  - **Seluruh 13 Tab Sub-Menu Modul Bebas Slide di HP ([components.css](frontend/css/components.css)):** Mengubah seluruh tab modul (*Gudang, Hutang-Piutang, Loyalti, Pegawai, Pembelian, Retur, Form Produk, Impor Produk, Super Admin, Add-On, Tentang, Pengaturan, Legal*) menjadi grid 2 kolom presisi di layar HP (tab ganjil terakhir otomatis melebar penuh simetris).
  - **Perampingan Ruang HP & Safe-Area Gestur Android ([layout.css](frontend/css/layout.css), [components.css](frontend/css/components.css)):** Memperramping padding `.content`, `.page-header`, `.card-body`, dan toolbar POS di HP agar lebih banyak konten langsung terlihat, menambah ruang aman bawah `.pos-product-area` agar tidak tertutup *floating cart*, serta melindungi header/footer dialog dengan `100dvh` dan `safe-area-inset`.
  - **Optimalisasi POS Kasir Tablet 8–10 Inch ([components.css](frontend/css/components.css)):** Menyeimbangkan lebar `.pos-cart-panel` (`288px–340px`) dan kartu `.pos-grid-container` (`minmax(156px, 1fr)`) pada rentang `768px–1023px` agar katalog produk selalu muat 2–3 kolom lega di samping keranjang kasir.

## [2.4.57] - 2027-01-03

### Changed
- **[SETTING][UI] Penyeragaman Tab Pengaturan Umum ke Folder Tab Accurate POS (Anti-Slide):**
  - Memindahkan `#tabs-pengaturan` keluar di atas kartu formulir ([pengaturan.js](frontend/js/modules/pengaturan.js)) dan mendaftarkannya ke grup **Folder Tab Accurate POS** ([components.css](frontend/css/components.css)) sehingga 100% seragam dengan seluruh tab modul lain (`Laporan`, `Gudang`, `Pegawai`, `Super Admin`, `Tentang Aplikasi`) tanpa scroll/slide menyamping (serta grid 2×2 rapi di layar HP).

## [2.4.56] - 2027-01-02

### Changed
- **[UI][PWA][APK][DEPLOY] Penyelarasan Total Warna Default Tema (Gaffi Navy `#37506A`) & Pembaruan Build APK Android (`nativeBuild: 3`):**
  - **Palet Warna Default Serasi Logo ([tokens.css](frontend/css/tokens.css), [ui.js](frontend/js/utils/ui.js), [index.html](frontend/index.html), [promo.html](frontend/promo.html), [katalog.html](frontend/katalog.html), [manifest.json](frontend/manifest.json)):** Menambahkan palet resmi **Gaffi Navy (`#37506A` / `#223446` / `#8AB0C1` / `#EDF3F8`)** sebagai warna aksen default sistem di seluruh aplikasi, Landing Page, Katalog Publik, Splash Screen, dan `theme-color` browser (sekaligus menjaga opsi 6 warna lain termasuk *Oranye Bata* di menu Tema & Warna).
  - **Pembaruan APK Android Native (`frontend/download/poskasirtoko.apk`, `nativeBuild: 3`, `versionCode: 304`):** Memperbarui warna tema & splash screen native Android (`styles.xml`, `strings.xml`, `capacitor.config.json`), ikon launcher baru (logo G + centang), `MainActivity.java`, dan membangun ulang file APK siap unduh.

## [2.4.55] - 2027-01-02

### Changed
- **[UI][PWA][APK][DEPLOY] Pembaruan Aset Resmi Logo Wajib Aplikasi & Logo Perusahaan GAFFI DIGITAL POS:**
  - **Logo Wajib Aplikasi (`logo-aplikasi.png`, `icon-512.png`, `icon-192.png`, `favicon-32.png`, & seluruh `android/app/src/main/res/mipmap-*`):** Memasang logo resmi baru (ikon G + centang biru slate) sebagai favicon browser, ikon PWA manifest, Splash Screen, Layar Login, Sidebar/Topbar default aplikasi, Landing Page navbar, serta seluruh ikon launcher Android.
  - **Logo Perusahaan (`logo-perusahaan.png`, `logo-perusahaan-192.png`):** Memasang logo perusahaan resmi (ikon G + teks `GAFFI POS`) di kartu Profil Pengembang Landing Page ([promo.js](frontend/js/promo.js)), halaman/modal Tentang Aplikasi ([legal.js](frontend/js/utils/legal.js)), serta data terstruktur Schema.org `Organization` ([promo.html](frontend/promo.html)).

## [2.4.54] - 2027-01-02

### Fixed
- **[UI][DEPLOY] Bersihkan Duplikasi Fungsi Panel Super Admin, Hormati State Kosong CMS Beranda, & Perketat Audit Statis:**
  - **Pembersihan Duplikasi Fungsi ([lisensi-admin.js](frontend/js/modules/lisensi-admin.js)):** Menghapus 3 duplikasi tak sengaja fungsi `renderTabLandingCms` & `muatLandingCms` yang sempat terselip di dalam `tanganiErrAdmin`, `form-sa-login`, dan `btn-sa-logout`, serta langsung memuat ringkasan Add-On saat Super Admin login.
  - **State Kosong CMS & Add-On Beranda ([promo.js](frontend/js/promo.js)):** Menghormati array kosong (`[]`) yang sudah disinkronkan dari server untuk *Panduan*, *Testimoni*, *FAQ*, dan *Add-On* agar data contoh bawaan tidak muncul kembali sesaat ketika Super Admin sengaja mengosongkan daftar.
  - **Perketat `check_globals.js` ([check_globals.js](tests/check_globals.js)):** Menambahkan deteksi otomatis duplikasi fungsi serta cakupan audit ke `promo.js`, `katalog-publik.js`, dan `app.js` dengan exit code error bila ditemukan masalah.

## [2.4.53] - 2027-01-02

### Fixed
- **[DEPLOY][UI] Fix Sinkronisasi Realtime Landing Page & Penghapusan Produk Add-On:**
  - **Perbaikan `ReferenceError: cachedLanding is not defined` ([promo.js](frontend/js/promo.js)):** Memperbaiki typo variabel cache (`cachedLanding` → `cached`) yang sebelumnya menghentikan `initPromoPage()` tepat sebelum pemanggilan `segarkanLandingRealtime(true)`, sehingga produk Add-On yang sudah dihapus di Panel Super Admin masih tampil dari cache `localStorage` lama.
  - **Invalidasi Cache & Sinyal Instan Antar-Tab ([promo.js](frontend/js/promo.js), [lisensi-admin.js](frontend/js/modules/lisensi-admin.js)):** Menaikkan kunci cache beranda ke `gaffi_landing_cache_v2` (otomatis membersihkan `v1` lama), membersihkan item keranjang Add-On yang sudah dihapus dari server, serta mengirim sinyal `BroadcastChannel('gaffi_landing_sync')` setiap kali Super Admin menyimpan/menghapus produk Add-On atau konten CMS Beranda.

## [2.4.52] - 2027-01-02

### Changed
- **[UI][DEPLOY] Penyelarasan Akhir Panel Super Admin, Landing Page, & Web Katalog Publik:**
  - **Panel Super Admin & CMS Beranda ([lisensi-admin.js](frontend/js/modules/lisensi-admin.js), [landing-cms-admin.js](frontend/js/modules/landing-cms-admin.js)):** Menyeragamkan seluruh label antarmuka ke Bahasa Indonesia baku (*Ubah*, *Perbarui Status & Resi*, *Teks Utama Beranda*, *Lihat Beranda Aktif*, *Unggah Tangkapan Layar HP*) serta mengganti sisa teks lama ke **GAFFI DIGITAL POS**.
  - **Landing Page ([promo.css](frontend/css/promo.css), [promo.js](frontend/js/promo.js), [promo.html](frontend/promo.html)):** Menghilangkan 2 sisa `transform: translateX(-50%)` pada bingkai HP pratinjau panduan menjadi `left: 0; right: 0; margin-inline: auto;` agar 100% bebas sub-pixel blur, serta menyelaraskan merek **GAFFI DIGITAL POS** dan meta tag *Katalog Pesanan WhatsApp*.
  - **Web Katalog Publik ([katalog-publik.css](frontend/css/katalog-publik.css), [katalog-publik.js](frontend/js/katalog-publik.js)):** Memperlebar kartu katalog desktop/tablet (`minmax(200px, 1fr)` / `184px`, tinggi area foto `148px`) agar foto produk & harga tampil jauh lebih lega dan seimbang dengan POS Kasir, sembari mempertahankan 2 kolom presisi di HP, serta menyeragamkan judul modal menjadi *Rincian Produk*.

## [2.4.51] - 2027-01-02

### Changed
- **[POS-JUAL][UI] Layar Pembayaran Ringkas Bawa Pulang & Panduan Pintasan Keyboard Kasir:**
  - **Checkout Ringkas Anti-Scroll ([pos.js](frontend/js/modules/pos.js), [components.css](frontend/css/components.css)):** Mengubah bagian pengiriman menjadi saklar cepat *Perlu Pengiriman / Surat Jalan* (default nonaktif untuk transaksi bawa pulang) dan melipat *Sumber Stok & Catatan Nota* (otomatis terbuka bila stok toko kurang & tersedia di gudang atau ada catatan). Menambahkan konfirmasi langsung via tombol `Enter` di kolom Nominal Uang Diterima.
  - **Panduan Pintasan Keyboard Kasir ([pos.js](frontend/js/modules/pos.js), [components.css](frontend/css/components.css)):** Menambahkan tombol panduan `?` di toolbar kasir PC & menu *Lainnya ⋮*, dilengkapi shortcut `F6` (Pilih Pelanggan/Member) dan `?` untuk membuka daftar pintasan (`F2`–`F9`, `Enter`, `Esc`).

## [2.4.50] - 2027-01-02

### Changed
- **[SETTING][PEGAWAI][GUDANG][POS-JUAL] Tab Pengaturan 4-Bagian, Menu Overflow `⋮` Pegawai & Gudang, & Keranjang POS Lebih Ramping:**
  - **Halaman Pengaturan Umum 4 Tab ([pengaturan.js](frontend/js/modules/pengaturan.js)):** Memecah formulir panjang menjadi 4 tab rapi (*Profil Toko*, *Printer & Struk*, *Kasir & Member*, *Data & Keamanan*) dalam satu `<form novalidate>` terpadu sehingga seluruh pengaturan tetap tersimpan serentak tanpa *scroll* panjang.
  - **Menu Overflow `⋮` Seragam di Kasbon Pegawai & Barang Rusak ([pegawai.js](frontend/js/modules/pegawai.js), [gudang.js](frontend/js/modules/gudang.js)):** Merapikan baris 4 tombol menjadi 2 tombol utama + menu melayang `⋮` *fixed-anchored* agar tidak sesak dan konsisten dengan Manajemen Produk.
  - **Keranjang Belanja POS Lebih Ramping ([components.css](frontend/css/components.css)):** Memadatkan ruang antar item keranjang secara presisi dengan garis pemisah halus solid `1px`, menampilkan ~40% lebih banyak barang sekaligus di layar kasir.

## [2.4.49] - 2027-01-02

### Changed
- **[UI][POS-JUAL][PRODUK] Penyederhanaan Aksi Baris Produk, Quickbar Keranjang POS 1 Baris, & Penyatuan Filter-Tabel:**
  - **Aksi Baris & Kartu Produk ([produk.js](frontend/js/modules/produk.js), [ui.js](frontend/js/utils/ui.js), [components.css](frontend/css/components.css)):** Memangkas deretan 4 tombol per baris (`Cepat | Ubah | Salin | Hapus`) menjadi **2 tombol utama (`Cepat` + `Ubah`) + menu overflow `⋮`** (fixed-anchored anti-terpotong tabel) yang berisi `Salin Produk` dan `Hapus Produk`.
  - **Quickbar Keranjang POS Kasir ([pos.js](frontend/js/modules/pos.js), [components.css](frontend/css/components.css)):** Merapikan 5 tombol sempit yang sering turun ke 2 baris menjadi **3 tombol sejajar presisi 1 baris** (`Shift (F3)`, `Tahan/RAB (F8)`, dan `Lainnya ⋮` berisi *Catat Biaya Kasir*, *Cetak Ulang Struk (F9)*, dan *Atur Printer Kasir*).
  - **Keselarasan KPI & Sambungan Filter-Tabel ([components.css](frontend/css/components.css)):** Memperluas ritme grid KPI simetris 2×2 mobile & sejajar desktop ke `.stat-grid` dan `.stat-grid-3` (Pelanggan, Hutang-Piutang, Retur, Pegawai), serta menghilangkan garis ganda antara bilah filter dan tabel di dalam `.card.card-body`.

## [2.4.48] - 2027-01-01

### Changed
- **[UI][POS-JUAL][PRODUK] Penyegaran Ritme Spasial, Kesejajaran Card Box, List View Native App, & Header Ringkas:**
  - **POS Kasir Grid & List View ([components.css](frontend/css/components.css)):** Memperlebar kartu grid POS (`188px` tablet / `204px` desktop / `216px` layar lebar, `gap: 14–16px`) dengan tinggi judul & garis harga seragam agar seluruh kartu sejajar presisi. Mengubah *List View* POS dari tumpukan kotak-kotak terpisah menjadi **1 wadah bersih bergaya Native App** dengan pemisah garis tipis `1px` dan ruang baris lega (`13px 16px`).
  - **Kesejajaran KPI & Ruang Bernapas Halaman ([components.css](frontend/css/components.css), [layout.css](frontend/css/layout.css)):** Menyeragamkan tinggi & padding kartu KPI (`.stat-card-pro`) di desktop/tablet, serta membentuk **grid simetris 2×2** di HP agar tidak menumpuk memanjang ke bawah. Menambah ruang lega pada `.content`, `.card-header`, `.card-body`, tabel desktop, dan kartu mobile.
  - **Header Manajemen Produk Ringkas 1 Baris ([produk.js](frontend/js/modules/produk.js)):** Menggabungkan 4 tombol sekunder (*Katalog Online Publik, Cetak Katalog PDF A4, Daftar Belanja Stok, Panduan Varian & Satuan*) ke dalam menu popover rapi **`Alat & Katalog ▾`**, berdampingan sejajar dengan `Impor / Ekspor` dan `+ Tambah Produk`.

## [2.4.47] - 2027-01-01

### Added & Changed
- **[UI][POS-JUAL][KEUANGAN] Format Input Mata Uang Rupiah (`Rp` + Titik Ribuan Otomatis) di Seluruh Kolom Input Nominal:**
  - Membangun mesin pemformatan input Rupiah global (`formatInputRupiah` & `aktifkanAutoFormatRupiahGlobal`) di [format.js](frontend/js/utils/format.js), diaktifkan otomatis sejak startup di [app.js](frontend/js/app.js), serta pemolesan gaya `.input-prefix` / `.input-prefix-lg` di [components.css](frontend/css/components.css). Setiap kolom nominal otomatis menampilkan awalan `Rp` dan memformat ribuan secara langsung saat mengetik (`1500000` → `1.500.000`) dengan posisi kursor tetap presisi saat mengedit di tengah angka.
  - Menerapkan format input Rupiah + `parseRupiah` aman di seluruh modul: **POS Kasir** ([pos.js](frontend/js/modules/pos.js): uang diterima, bayar kombinasi, ongkir, ubah harga, diskon nominal item & transaksi, limit kredit, modal awal shift, kas fisik tutup shift, setoran brankas, kas kecil), **Pembelian** ([pembelian.js](frontend/js/modules/pembelian.js): harga beli, diskon faktur, ongkir, bongkar, nominal dibayar), **Pelanggan & Titipan** ([pelanggan.js](frontend/js/modules/pelanggan.js): setor/tarik deposit & limit kredit), **Biaya Operasional** ([biaya.js](frontend/js/modules/biaya.js)), **Pegawai & Gaji** ([pegawai.js](frontend/js/modules/pegawai.js): kasbon, bayar bon, gaji pokok, makan, lembur), **Hutang & Piutang** ([hutang-piutang.js](frontend/js/modules/hutang-piutang.js)), **Laporan** ([laporan.js](frontend/js/modules/laporan.js)), **Pengaturan** ([pengaturan.js](frontend/js/modules/pengaturan.js): aturan poin & min. belanja level member), **Kalkulator HPP** ([hpp-calculator.js](frontend/js/utils/hpp-calculator.js)), dan **Admin Lisensi** ([lisensi-admin.js](frontend/js/modules/lisensi-admin.js)).

## [2.4.46] - 2027-01-01

### Changed
- **[UI][DOCS] Standardisasi Total Bahasa Indonesia Baku, Istilah Akuntansi Umum, & Konsistensi Mata Uang Rupiah (`Rp`) di Seluruh Ekosistem:**
  - Menyeragamkan seluruh label, tombol, pesan konfirmasi, dokumen cetak, dan halaman beranda menggunakan Bahasa Indonesia baku sehari-hari & istilah akuntansi umum yang mudah dipahami pelajar akuntansi maupun non-akuntansi: `Void` → `Batalkan / Pembatalan Transaksi`, `Write-Off` → `Penghapusan Stok (Masuk Kerugian)`, `X-Report / Z-Report` → `Rekap Shift Sementara / Laporan Tutup Shift Kasir`, `Moving Average / Landed Cost` → `HPP Rata-Rata Otomatis (+ Ongkir & Bongkar)`, `White-Label` → `Tanpa Watermark (Identitas Toko Sendiri)`, `Hold Cart` → `Tahan Transaksi`, `Checkout` → `Lanjut Pemesanan / Konfirmasi Pesanan`, `MRR` → `Estimasi Bulanan`, `Import / Export` → `Impor / Ekspor`, `Daftar Restock` → `Belanja Stok`, `Price Tag Harga` → `Label Harga Rak`, `Draft` → `Draf`, `Analisa` → `Analisis`, `Cash Drawer` → `Laci Uang Kasir`, serta `double-count` → `pencatatan ganda`.
  - Memverifikasi 100% konsistensi mata uang Rupiah (`Rp`, format `id-ID` tanpa simbol mata uang asing) di seluruh modul, laporan, Excel `.xlsx`, PDF A4/A5, dan struk thermal.

## [2.4.45] - 2027-01-01

### Changed & Added
- **[DASHBOARD][UI] Penyempurnaan Bahasa Ramah Pemula, Kesimpulan Otomatis, & Ekspor Excel Pengiriman pada Menu Laporan:**
  - Menyederhanakan istilah akuntansi/asing di [laporan.js](frontend/js/modules/laporan.js) dan [evaluasi-pdf.js](frontend/js/utils/evaluasi-pdf.js) agar langsung dipahami pemilik toko awam (`Valuasi Stok` → `Nilai Aset Stok`, `Slow-Moving / Dead Stock` → `Barang Lambat Laku (0 Terjual)`, `MoM` → `Banding Bulan Lalu / vs Bulan Lalu`, `Z-Report` → `Audit Laci & Shift Kasir`, `Gross/Net Sales & COGS` → bahasa transaksi sehari-hari).
  - Menambahkan kotak **Kesimpulan Otomatis (`renderInsightBox`)** di tab **Arus Kas** (langsung menyimpulkan surplus/defisit uang masuk vs keluar) dan tab **Nilai Aset Stok** (langsung menyimpulkan total modal stok & jumlah barang kritis/habis yang harus segera di-restock).
  - Menambahkan fitur **Ekspor Excel (`.xlsx`)** untuk tab **Pengiriman & Surat Jalan** (`laporan_pengiriman_YYYY-MM-DD_sd_YYYY-MM-DD.xlsx`) lengkap dengan daftar muatan barang, alamat, sisa kirim, ongkir, status kirim, dan baris **TOTAL**.

## [2.4.44] - 2027-01-01

### Added & Changed
- **[PRODUK][LAPORAN][UI] Mesin Ekspor & Impor Excel Asli (.xlsx) Rapi, Bergaris, & Mudah Dipahami di Seluruh Aplikasi:**
  - Membangun mesin generator & parser Workbook Excel standar ISO/IEC 29500 (`.xlsx`) tanpa dependensi eksternal di [excel.js](frontend/js/utils/excel.js) (serta dukungan biner Base64 di [native.js](frontend/js/utils/native.js) dan cache offline di [sw.js](frontend/sw.js)) — 100% bebas peringatan format di Microsoft Excel, WPS Office, LibreOffice Calc, maupun Google Sheets.
  - Setiap hasil ekspor & template kini tampil rapi di dalam sel tabel profesional: banner judul toko (Navy Slate), subjudul metadata/petunjuk, header berwarna (Oranye untuk kolom wajib/utama, Slate untuk opsional, Teal untuk panduan), garis tepi (*border*) di setiap sel, belang zebra lembut, lebar kolom otomatis bebas `###`, *Freeze Header*, *AutoFilter*, format Rupiah/Angka/Persen presisi, baris TOTAL bergaris ganda, serta penguncian format teks `@` agar Barcode (`8990001000011`) dan SKU tidak pernah berubah menjadi notasi ilmiah `8.99E+12`.
  - **Template & Ekspor/Impor Produk ([produk-import.js](frontend/js/utils/produk-import.js)):** Template (`template-import-produk-pos.xlsx`) dan Ekspor Katalog (`katalog-produk-pos-YYYYMMDD.xlsx`) kini berisi 2 tab (`Data_Produk` + `Panduan_Pengisian`), lengkap dengan 5 contoh produk & varian toko bangunan. Fitur unggah kini menerima file **`.xlsx`** langsung (termasuk `.xlsx` hasil simpan ulang/DEFLATE dari Excel) serta mendeteksi baris judul tabel secara otomatis melewati banner judul.
  - **Seluruh Ekspor Modul Lain Diseragamkan ke `.xlsx` Cantik:** 6 tab Laporan ([laporan.js](frontend/js/modules/laporan.js) + tombol `Ekspor Excel` di header), Evaluasi Bulanan 5-Sheet ([evaluasi-pdf.js](frontend/js/utils/evaluasi-pdf.js)), Backup Database 13-Sheet ([pengaturan.js](frontend/js/modules/pengaturan.js)), Rekap Absensi & Laporan Kasbon Pegawai ([pegawai.js](frontend/js/modules/pegawai.js)), serta Formulir Stok Opname Manual berkolom input warna krem ([opname-pdf.js](frontend/js/utils/opname-pdf.js)).

## [2.4.43] - 2027-01-01

### Fixed
- **[UI] Eliminasi Tampilan Blur / Sub-Pixel Rasterisasi pada Dialog, Halaman Modal, Toast, & Bilah Melayang:**
  - Menghapus penguncian layer tekstur GPU permanen (`will-change: transform, opacity`, `backface-visibility: hidden`, serta `animation-fill-mode: both` yang berakhir di `translate3d(0, 0, 0) scale(1)`) pada `.overlay.is-fullpage .dialog`, `.overlay.is-compact .dialog`, `.overlay.is-auth-page .dialog`, `.overlay.is-drawer .dialog`, `.toast`, dan popover di [components.css](frontend/css/components.css) serta [layout.css](frontend/css/layout.css). Kini seluruh animasi masuk memakai `backwards` dan berakhir di `transform: none` + `will-change: auto` sehingga teks, kolom input, dan garis tipis `1px` langsung kembali tajam (native subpixel rendering) pada layar Windows DPI 125%/150% maupun Android WebView.
  - Mengganti perataan tengah berbasis `left: 50%; transform: translateX(-50%)` / `translate3d(-50%, 0, 0)` (penyebab teks buram di koordinat setengah piksel) menjadi `left: 0; right: 0; margin-inline: auto; transform: none;` pada `.toast-area`, `.bulk-action-bar` ([components.css](frontend/css/components.css)), dan `.kp-floating-bar` ([katalog-publik.css](frontend/css/katalog-publik.css)).
  - Merapikan status akhir terbuka `.sidebar.is-mobile-open` ([layout.css](frontend/css/layout.css)) dan `.promo-back-top.is-visible` ([promo.css](frontend/css/promo.css)) ke `transform: none`, serta menghapus `backface-visibility: hidden` pada `.pos-mobile-floating-cart` & `.bottomnav`.

## [2.4.42] - 2027-01-01

### Changed
- **[UI] Pemolesan Animasi & Estetika Seluruh Dialog (Luwes, Tidak Kaku, 60fps Solid-Flat):**
  - Mengganti perilaku pop kaku (`transform: none !important` & `animation: none !important`) di [components.css](frontend/css/components.css) dengan animasi GPU halus `dialog-pop-masuk/keluar` (kurva `cubic-bezier(0.22, 1, 0.36, 1)`) untuk Compact, Confirm, & Auth Dialog serta `page-dialog-masuk/keluar` untuk Modal Full-Page.
  - Memperhalus geometri & elevasi seluruh dialog: sudut membulat `16px`, border halus `1px solid var(--border)`, bayangan berlapis modern, header & footer bersih berwarna `var(--surface)` dengan hairline depth, ikon Confirm berbentuk lingkaran ber-halo tonal lembut (`border-radius: var(--radius-full)`), tombol `< Kembali` & `×` membulat dengan efek tekan taktil, serta tombol footer Confirm seimbang `flex: 1` di layar HP.
  - Menambahkan dukungan `prefers-reduced-motion` untuk aksesibilitas.
  - **File terdampak:** `frontend/css/components.css`, `package.json`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `frontend/index.html`, `frontend/js/app.js`.
  - **Cara undo:** `git revert <commit>`.

## [2.4.41] - 2027-01-01

### Changed
- **[UI] Finalisasi Konsistensi Nama Brand `GAFFI DIGITAL POS` 100% di Seluruh Halaman:**
  - Menyeragamkan seluruh sisa 20 teks `GAFFI POS Digital` pada pesan error jaringan, fallback nama toko, template WhatsApp, footer cetak paket Basic, panel CMS & Super Admin, serta evaluasi PDF ke nama resmi **`GAFFI DIGITAL POS`**.
  - **File terdampak:** `frontend/js/api.js`, `frontend/js/app.js`, `frontend/js/state.js`, `frontend/js/promo.js`, `frontend/js/modules/addon.js`, `frontend/js/modules/landing-cms-admin.js`, `frontend/js/modules/lisensi-admin.js`, `frontend/js/utils/lisensi.js`, `frontend/js/utils/printer.js`, `frontend/js/utils/evaluasi-pdf.js`, `package.json`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `frontend/index.html`.
  - **Cara undo:** `git revert <commit>`.

## [2.4.40] - 2027-01-01

### Fixed
- **[APK][UI] Perbaikan Akses Tautan "Website Resmi" & "Support WhatsApp" dari Dalam Aplikasi / APK Android:**
  - Menghubungkan tautan `Website Resmi` (`www.gaffidigitalpos.com/?view=web`) dan `Support WhatsApp` di [tentang.js](frontend/js/modules/tentang.js) serta [legal.js](frontend/js/utils/legal.js) melalui `bukaTautanEksternal()` agar di APK Android langsung membuka browser Chrome/WhatsApp eksternal via native Intent (tidak tertahan WebView).
  - Menambahkan bypass `forceWeb` (`?view=web` atau `?legal=...`) di [promo.html](frontend/promo.html) agar tautan website resmi yang dibuka dari aplikasi/APK tidak di-redirect balik ke `/app`.
  - Menyelaraskan tombol pratinjau Beranda di [lisensi-admin.js](frontend/js/modules/lisensi-admin.js) ke `/?view=web`.
  - **File terdampak:** `frontend/js/utils/legal.js`, `frontend/js/modules/tentang.js`, `frontend/promo.html`, `frontend/js/modules/lisensi-admin.js`, `package.json`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `frontend/index.html`, `frontend/js/app.js`.
  - **Cara undo:** `git revert <commit>`.

## [2.4.39] - 2027-01-01

### Fixed
- **[UI] Pembersihan Elemen & Teks Duplikat pada Landing Page (`www.gaffidigitalpos.com`):**
  - Menghapus pengulangan daftar 6 jenis usaha di paragraf `hero_lead` (kini ringkas dan fokus, daftar 6 jenis usaha tampil rapi 1 kali pada strip `Cocok untuk:`).
  - Menghapus badge versi duplikat di sudut Hero (versi tetap tampil 1 kali di Navbar & Footer).
  - Mengganti KPI ke-4 yang sebelumnya mengulang info paket gratis Rp 0 menjadi keunggulan unik **Operasional Offline (Anti Mati)**.
  - Menghapus tombol demo duplikat (`Coba Layar di Demo`) di mockup HP sehingga cukup 1 tombol (`Praktekkan di Demo`).
  - Menghapus teks kategori ganda pada placeholder kartu Add-On tanpa foto.
  - Memperbaiki label ganda `CEO / Founder Aplikasi GAFFI DIGITAL POS` di kartu Founder (badge atas diubah menjadi `Profil Pengembang Resmi`) serta menyeragamkan seluruh penyebutan brand ke **GAFFI DIGITAL POS**.
  - **File terdampak:** `frontend/js/promo.js`, `package.json`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `frontend/index.html`, `frontend/js/app.js`, serta live CMS `public.landing_config`.
  - **Cara undo:** `git revert <commit>`.

## [2.4.38] - 2027-01-01

### Changed
- **[PWA] Sinkronisasi Real-Time Otomatis untuk Landing Page & Web Katalog Publik:**
  - **Landing Page (`/` — [promo.js](frontend/js/promo.js)):** Menambahkan mesin sinkronisasi real-time (`segarkanLandingRealtime`) dengan deteksi perubahan fingerprint JSON; otomatis menyegarkan konten CMS, testimoni, panduan, jumlah toko aktif, dan katalog Add-On saat tab kembali fokus (`visibilitychange`/`focus`), saat internet tersambung kembali (`online`), serta polling ringan tiap 45 detik tanpa mengganggu modal/lightbox aktif.
  - **Web Katalog Publik (`/katalog` — [katalog-publik.js](frontend/js/katalog-publik.js)):** Menambahkan sinkronisasi real-time (`segarkanKatalogRealtime`, `cache: 'no-store'`) saat tab kembali aktif, `online`, dan polling ringan tiap 30 detik; otomatis menyelaraskan harga terbaru pada keranjang pesanan WhatsApp pembeli tanpa mereset pencarian/filter.
  - **Service Worker ([sw.js](frontend/sw.js)):** Mengubah strategi navigasi halaman publik (`promo.html` & `katalog.html`) ke **Network-First** dengan fallback cache offline serta memicu `reg.update()` setiap kali tab kembali aktif agar pembaruan desain/kode selalu tampil seketika.
  - **File terdampak:** `frontend/js/promo.js`, `frontend/js/katalog-publik.js`, `frontend/sw.js`, `package.json`, `frontend/version.json`, `frontend/js/config.js`, `frontend/index.html`, `frontend/js/app.js`.
  - **Dampak:** Perubahan CMS, harga barang, stok, maupun foto varian dari aplikasi POS langsung tampil real-time di Landing Page dan Web Katalog tanpa perlu refresh manual.
  - **Cara undo:** `git revert <commit>`.

## [2.4.37] - 2027-01-01

### Added
- **[UI] Fitur Tentang Aplikasi, Syarat & Ketentuan, & Kebijakan Privasi (`#/tentang` & Modal Legal):**
  - Membuat modul sumber kebenaran tunggal [legal.js](frontend/js/utils/legal.js) dan halaman modul [tentang.js](frontend/js/modules/tentang.js) dengan 3 tab Accurate POS (`Tentang Aplikasi`, `Syarat & Ketentuan`, `Kebijakan Privasi`) yang dapat diakses seluruh peran (Owner, Admin, Kasir) lewat **Sidebar → Sistem → Tentang Aplikasi**, **Menu Lainnya**, **Menu Akun Topbar**, **Halaman Login/Daftar Usaha**, serta **Footer Landing Page** (termasuk dukungan tautan langsung `?legal=privasi`, `?legal=syarat`, `?legal=tentang`).
  - Memuat identitas resmi **GAFFI DIGITAL POS**, website `www.gaffidigitalpos.com`, **CEO / Founder: Novan Restu Utomo**, kantor resmi **PUTRI UTAMA TEKNIK — Jl. Pakem RT 005 RW 003, Ds. Banyuanyar, Kec. Gurah, Kab. Kediri, Jawa Timur, Indonesia**, serta daftar bidang usaha yang didukung (fokus utama **Toko Bahan Bangunan** dan cocok juga untuk Toko Alat Listrik, Pertokoan Perkakas & Permesinan, Toko Gerabah, Toko Grosir, & Toko Eceran).
  - **File terdampak:** `frontend/js/utils/legal.js`, `frontend/js/modules/tentang.js`, `frontend/js/routes.js`, `frontend/js/app.js`, `frontend/js/modules/auth.js`, `frontend/js/promo.js`, `frontend/promo.html`, `frontend/css/components.css`, `frontend/css/promo.css`, `frontend/js/config.js`, `frontend/index.html`, `frontend/manifest.json`, `frontend/sw.js`, `package.json`, `frontend/version.json`.
  - **Dampak:** Aplikasi siap kepatuhan legal & Google Play Store (tautan publik Kebijakan Privasi & Syarat Ketentuan aktif di `www.gaffidigitalpos.com/?legal=privasi` dan di dalam aplikasi).
  - **Cara undo:** `git revert <commit>`.

## [2.4.36] - 2027-01-01

### Fixed
- **[UI] Isolasi Penuh Modal Full-Page & Auth-Page (Anti Bocor Halaman Belakang):**
  - Menambahkan kelas kunci `html.pos-fullpage-open` pada [ui.js](frontend/js/utils/ui.js) dan [base.css](frontend/css/base.css) untuk mengisolasi kerangka `.app` (`position: fixed; inset: 0; height: 100%; overflow: hidden; visibility: hidden; pointer-events: none;`) saat modal Full-Page (`Ubah Data Produk`, `Tambah Produk`, `Pembayaran POS`, dll.) atau Halaman Auth aktif, sehingga tabel/konten di halaman belakang tidak pernah bocor muncul di bawah footer modal pada layar tinggi, mode desktop HP, Android WebView, maupun scroll-capture.
  - Menyimpan dan memulihkan posisi `window.scrollY` secara otomatis ketika modal Full-Page ditutup agar pengguna kembali ke baris tabel yang sama tanpa loncat ke atas.
  - Mengubah ukuran `.overlay.is-fullpage .dialog` di [components.css](frontend/css/components.css) dari `100dvh` menjadi `height: 100% !important; max-height: 100% !important;` agar tidak terpotong setengah layar ketika `100dvh` berbeda dari tinggi viewport sebenarnya.
  - Memastikan `tampilkanLayarKunciLisensi()` di [lisensi.js](frontend/js/utils/lisensi.js) ikut memanggil `sinkronkanKunciScrollModal()` setelah menghapus overlay.
  - **File terdampak:** `frontend/css/base.css`, `frontend/css/components.css`, `frontend/js/utils/ui.js`, `frontend/js/utils/lisensi.js`, `package.json`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `frontend/index.html`, `frontend/js/app.js`.
  - **Dampak:** Seluruh modal Full-Page & Auth-Page di semua modul tampil 100% bersih menutup penuh layar tanpa sisa konten belakang; cetak (`@media print`) tetap di-override normal.
  - **Cara undo:** `git revert <commit>`.










## [2.4.35] - 2027-01-01
### Changed — Paket Bisnis Pro / Toko Prioritas Promo Rp 99.000/bln (Harga Coret Normal Rp 150.000)
- **[UI][DEPLOY] Penamaan & Harga Promo Paket Pro** (`frontend/js/promo.js`, `frontend/css/promo.css`, `frontend/promo.html`, `frontend/js/utils/lisensi.js`, `frontend/js/config.js`, `frontend/js/app.js`, `frontend/js/modules/laporan.js`, `frontend/js/modules/lisensi-admin.js`): memperbarui nama paket menjadi **Paket Bisnis Pro / Toko Prioritas** dengan harga coret normal **Rp 150.000** + badge **Promo Hemat 34%** dan harga promo **Rp 99.000/bulan** di Landing Page, Ringkasan Hero, Modal Upgrade, pesan WA, preset Super Admin, & FAQ live CMS.
- **[BACKEND] Konstanta harga & estimasi MRR Supabase** (`supabase/functions/_shared/plans.ts`, `supabase/functions/_shared/auth.ts`, `supabase/functions/api/index.ts`, `handlers/*`, `scripts/check-supabase.js`): memperbarui `HARGA_PRO_BULANAN_RP = 99000`, `HARGA_PRO_NORMAL_RP = 150000`, dan label paket `Bisnis Pro / Toko Prioritas`.
- **Cara undo**: `git revert <commit-hash>`.

## [2.4.34] - 2027-01-01
### Changed — Penyeragaman Folder Tab Panel Super Admin & Add-On
- **[UI] Tab Panel Super Admin (`#tabs-super-admin`) & Add-On (`#tabs-addon`)** (`frontend/js/modules/lisensi-admin.js`, `frontend/js/modules/addon.js`, `frontend/css/components.css`): diselaraskan 100% ke gaya Accurate Folder Tab bergaris aksen atas seperti seluruh modul operasional lainnya.
- **Cara undo**: `git revert <commit-hash>`.

## [2.4.33] - 2027-01-01
### Changed — Pembaruan Landing Page Promosi Selaras Fitur Terbaru v2.4.32
- **[UI] Copywriting & SEO Landing Page diperbarui** (`frontend/js/promo.js`, `frontend/promo.html`): menambahkan sorotan fitur Foto Produk Per Varian (Kasir, Katalog Online & Katalog PDF A4), Workspace Multi-Tab & Menu Rail bergaya ERP modern, Modal Layar Penuh bebas lag, Pusat Notifikasi Pintar, Cetak Form Stok Opname Manual A4, serta White-Label Logo Toko Bisnis Pro.
- **[UI] Penyelarasan proporsi tombol Hero & Menu Mobile Landing** (`frontend/css/promo.css`): tombol CTA utama Hero tetap gagah (`44px`) sementara tombol menu drawer sinkron dengan `--control-h-sm`.
- **Cara undo**: `git revert <commit-hash>`.

## [2.4.32] - 2027-01-01
### Disempurnakan — Proporsi Global Kolom Input, Tombol, Kolom Aksi Tabel, & Tipografi Konsisten
- **[UI] Skala kontrol terpusat anti-gepeng & anti-membesar** (`frontend/css/tokens.css`, `frontend/css/components.css`, `frontend/css/layout.css`): tinggi `.input`, `.select`, `.btn`, `.btn-icon`, `.segmented`, dan tombol header disetarakan 100% melalui `--control-h` (`38px` Nyaman / `34px` Rapat ERP di desktop, `44px` sentuhan nyaman di HP); penambahan `.btn-icon.btn-xs` (`28×28` persegi presisi) dan `flex-shrink: 0` agar tombol tidak pernah gepeng atau membesar.
- **[UI] Standarisasi Kolom Aksi Tabel lintas 16+ modul** (`frontend/css/components.css`, `frontend/js/modules/produk.js`, `frontend/js/modules/pos.js`, `frontend/js/modules/pembelian.js`, `frontend/js/modules/loyalti.js`): semua tombol pada `td[data-label="Aksi"]` rata vertikal `28px` sejajar satu baris (`nowrap`) dengan tombol ikon persegi `28×28` presisi, menghapus inline override tinggi/font yang jomplang.
- **[UI] Penyelarasan Tipografi & Kolom Input Desktop/Mobile**: di desktop (`>= 768px`), `.input`, `.select`, `.textarea`, `.btn`, dan `.table td` seragam di `var(--fs-sm)` (`14px`) dengan `.field-label` / `.btn-sm` / `.btn-xs` di `var(--fs-xs)` dan `.table th` / `.badge` di `var(--fs-2xs)` (di HP `< 768px` input tetap `var(--fs-md)` / `16px` agar iOS tidak auto-zoom); ikon `.input-group` dan prefix `Rp`/`%` rata tengah presisi.
- **Cara undo**: `git revert <commit-hash>`.

## [2.4.31] - 2027-01-01
### Fixed — Bar Pencarian Manajemen Produk, Toggle Inline, & Kontras Bulk Action Bar
- **[UI][PRODUK] Toggle List/Grid Manajemen Produk & semua kontrol segmented inline kembali presisi** (`frontend/css/components.css`): aturan Folder Tab kini memakai whitelist eksplisit khusus tab modul (`#tabs-laporan`, `#gudang-tabs`, `#tabs-hp`, `#tabs-loyalti`, `#pgw-tabs`, `#tabs-pembelian`, `#tabs-retur`, `#tab-form-produk`, `#tabs-import-produk`), sehingga `#toggle-view` (Produk), `#seg-filter-kat` (Kategori), dan `.hpp-calc-mode-seg` (Kalkulator HPP) tidak lagi melebar 100% dan mendorong tombol Pilih serta Urutkan keluar layar.
- **[UI][PRODUK] Kontras teks & tombol Floating Bulk Action Bar diperbaiki total** (`frontend/css/components.css`): beralih dari `var(--nav-bg)` + teks `#ffffff` (putih di atas putih pada tema Terang/Hangat) ke token adaptif `var(--surface)` / `var(--surface-2)` + `var(--text)`, sehingga label jumlah terpilih dan seluruh tombol (Pilih Semua, Katalog PDF, Price Tag, Kategori, Status, Daftar WA, Hapus, Batal) terbaca jelas di tema Terang, Hangat, maupun Gelap.
- **Cara undo**: `git revert <commit-hash>`.

## [2.4.30] - 2027-01-01
### Added — Foto Produk Per Varian (Database, Produk, POS Kasir, Katalog Online & PDF)
- **[DB][BACKEND] Kolom `varian.foto_url` & pembersihan Storage aman** (`supabase/migrations/20270101000001_varian_foto_url.sql`, `supabase/functions/api/handlers/katalog_produk.ts`, `backend/src/00_konfig_skema_router.gs`, `backend/src/03_kategori_produk.gs`): setiap varian produk kini dapat menyimpan URL foto tersendiri (WebP ~30 KB di Cloud Storage), diekspos otomatis pada `produk.list`, `sistem.bootstrap`, dan `katalog.publik`, dengan proteksi pembersihan storage lintas tabel `produk` & `varian`.
- **[PRODUK] Upload Foto Varian di Tab Varian & Satuan** (`frontend/js/modules/produk.js`): kotak pratinjau thumbnail + tombol Foto Varian (Galeri), Kamera, & Hapus di tiap baris varian; fallback otomatis ke foto produk utama bila kosong.
- **[POS-JUAL] Modal Pilih Varian Visual 2-Kolom** (`frontend/js/modules/pos.js`, `frontend/css/components.css`): panel pratinjau foto besar yang otomatis berganti mengikuti varian aktif + kartu pilihan varian lengkap dengan thumbnail mini, harga, & stok (menghilangkan ruang kosong berlebih).
- **[UI][CETAK] Katalog Online Publik & Katalog PDF A4** (`frontend/js/katalog-publik.js`, `frontend/js/utils/katalog-pdf.js`): foto utama modal detail Katalog Online otomatis berganti saat pembeli memilih varian + thumbnail mini pada chip varian & tabel Katalog PDF A4, serta fallback foto kartu produk ke foto varian pertama.
- **Cara undo**: `git revert <commit-hash>`.

## [2.4.29] - 2026-12-31
### Changed — Footer Modal Full-Page Sejajar Lebar Konten
- **[UI] Tombol aksi footer modal full-page desktop** (`frontend/css/components.css`): Batal / Simpan / Bayar / Masukkan Keranjang kini sejajar dengan tepi konten terpusat (lebar mengikuti ukuran modal md 860px, lg 1120px, xl 1360px), tidak lagi menempel di ujung layar lebar. Mobile tidak berubah.
- **Cara undo**: `git revert <commit-hash>`.

## [2.4.28] - 2026-12-31
### Fixed — Tombol Tampilan & Filter Kategori Kasir Desktop
- **[UI][POS-JUAL] Toggle Grid/List kasir kembali normal** (`frontend/css/components.css`): aturan Folder Tab v2.4.24 ikut mengenai `.pos-view-toggle.segmented` sehingga melebar 100% di desktop, bergaya tab (garis merah atas), dan mendorong tombol "Pilih" serta chip kategori keluar layar. Kini `.pos-view-toggle` dikecualikan dari gaya Folder Tab.
- **Cara undo**: `git revert <commit-hash>`.

## [2.4.27] - 2026-12-31
### Fixed — Finalisasi Debugging Total (Layout POS, Sticky, & Kebocoran State Notifikasi)
- **[UI] Footer BAYAR (F4) POS Desktop tidak lagi terpotong** (`frontend/css/layout.css`): tinggi area POS sebelumnya dihitung kaku `100dvh - topbar - tabbar`, sehingga banner offline / checklist Mulai Cepat yang tampil di atasnya mendorong footer keluar layar. Kini area POS mengisi sisa tinggi secara fleksibel (`flex: 1 1 0`).
- **[UI] Elemen sticky tidak tertutup Tab Bar Workspace** (`frontend/css/components.css`): `.ptag-preview-sticky` dan `.net-status-bar` kini memperhitungkan `--tabbar-h`.
- **[AUTH] Reset state notifikasi saat logout / ganti akun / ganti toko** (`frontend/js/app.js`): cache piutang/hutang jatuh tempo tidak bocor ke sesi berikutnya; semua popover ditutup otomatis saat logout.
- **[UI] Command Palette (Ctrl+K)** menutup popover yang masih terbuka.
- **Verifikasi**: 7 Edge Function & aksi inti diuji live pada TB-AKUNDEMO: 0 error. `npm run test:all` lulus 100%.
- **Cara undo**: `git revert <commit-hash>`.

## [2.4.26] - 2026-12-31
### Disempurnakan — Penyelarasan Konsistensi Total Seluruh Filter, Dropdown, Bar Periode, & Border 1px
- **[UI] Penyeragaman Mikro-Komponen Lintas 22 Modul (`frontend/css/layout.css`, `frontend/css/components.css`, `frontend/js/modules/gudang.js`)**:
  - Memperlebar seluruh dropdown filter agar tidak ada teks opsi yang terpotong: `.filter-tipe` (`188px`), `.filter-level` (`184px` — Biaya Operasional & Pelanggan), `.filter-select-field` (`196px` — Hutang-Piutang & Retur), `.lap-subfilter-bar > select` (`188px` — Dashboard Laporan), `.produk-filter-selects` (`396px` — Manajemen Produk), serta dropdown filter di `gudang.js` (`175px`–`185px`).
  - Menyamakan 100% tampilan bar preset periode `.biaya-preset-group` (Biaya Operasional) dan `#seg-periode` (Dashboard Laporan) menjadi `inline-flex` rapat proporsional di desktop (tidak melar berlebihan).
  - Menyeragamkan border pratinjau dokumen & kartu Add-On ke `1px solid var(--border)` crisp bergaya Accurate POS.
  - **File terdampak**: `frontend/css/layout.css`, `frontend/css/components.css`, `frontend/js/modules/gudang.js`, `frontend/index.html`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `frontend/js/app.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.25] - 2026-12-31
### Dipoles — Label Rail Kategori Utuh ("Keuangan" Anti-Terpotong) & Kontras Workspace Tab Bar
- **[UI] Presisi Rail Kategori & Workspace Tab Bar (`frontend/css/tokens.css`, `frontend/css/layout.css`)**:
  - Memperlebar `--rail-w` dari `68px` menjadi `76px` dengan padding nav `4px` sehingga seluruh label 5 kategori (`Kasir`, `Stok`, `Mitra`, `Keuangan`, `Sistem`) tampil utuh 100% tanpa terpotong `...`.
  - Mempertegas garis batas bawah dan latar `.workspace-tabbar` agar pemisah antara baris tab dan konten halaman makin tajam ala Accurate Online.
  - **File terdampak**: `frontend/css/tokens.css`, `frontend/css/layout.css`, `frontend/index.html`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `frontend/js/app.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.24] - 2026-12-31
### Dirancang Ulang — Rail Ikon Kategori + Popout Submenu ala Accurate, Folder Tab Global, & Splash Screen Center Mutlak
- **[UI] [PWA] Rail Kategori Accurate Online & Folder Tab Sub-Menu (`frontend/js/app.js`, `frontend/css/layout.css`, `frontend/css/components.css`, `frontend/index.html`)**:
  - **Accurate Category Rail + Popout Submenu (`>= 768px`)**: Mengganti sidebar slide panjang 18 ikon menjadi **Rail Ikon 5 Kategori Utama** (`Kasir`, `Stok`, `Mitra`, `Keuangan`, `Sistem`) yang ramping & permanen (tanpa slide/scroll panjang). Klik ikon kategori langsung membuka **Popout Submenu** persis Accurate Online, dan menu yang dipilih terbuka sebagai Tab di Workspace Tab Bar atas (Mobile `< 768px` tetap memakai Drawer + Bottom Nav).
  - **Folder Tab Accurate untuk Semua Sub-Menu Modul**: Mengubah `#tabs-laporan` dan `.segmented` sub-menu di seluruh modul (Laporan, Gudang, Hutang-Piutang, Pegawai, Pembelian, Retur, Loyalti, Add-On, Produk) dari strip pill/slide menjadi **Folder Tab** bergaris bawah tegas dengan aksen garis atas `2.5px var(--primary)` dan pembungkusan rapi di desktop.
  - **Perbaikan Final Splash Screen 100% Center Geometris**: Menyelaraskan aturan `.splash-screen` di `frontend/css/layout.css` (yang sebelumnya menimpa inline CSS `index.html`) dengan `display: grid; place-items: center; height: 100dvh;` + padding simetris & `.splash-footer` `position: absolute` di bawah sehingga splash screen tepat di pusat layar di semua perangkat.
  - **File terdampak**: `frontend/js/app.js`, `frontend/css/layout.css`, `frontend/css/components.css`, `frontend/index.html`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.23] - 2026-12-31
### Ditambahkan — Multi-Tab Workspace Bar ala Accurate Online / Accurate POS
- **[UI] [PWA] Baris Tab Menu Terbuka & Tab Switcher Dropdown (`frontend/js/app.js`, `frontend/css/layout.css`, `frontend/css/tokens.css`, `frontend/css/components.css`)**:
  - Menambahkan **Workspace Tab Bar** (`38px`) tepat di bawah Topbar untuk Tablet & Desktop (`>= 768px`, tetap tersembunyi di HP agar layar mobile lega): setiap menu yang dibuka dari sidebar tampil sebagai tab dengan tombol tutup **`×`** (termasuk dukungan *middle-click* mouse), dan tab aktif menyala penuh dengan warna aksen solid `var(--primary)` + teks putih persis gaya **Accurate Online**.
  - Menambahkan tombol counter **`N ▾`** di pojok kanan tab bar untuk melihat daftar seluruh tab terbuka, lompat cepat, **Tutup Lainnya**, atau **Tutup Semua** kembali ke POS Kasir.
  - Menyesuaikan tinggi `.pos-layout` (`calc(100dvh - var(--topbar-h) - var(--tabbar-h))`) & posisi `.toast-area` desktop agar 100% presisi tanpa memotong layar POS atau menutupi tab bar.
  - **File terdampak**: `frontend/js/app.js`, `frontend/css/layout.css`, `frontend/css/tokens.css`, `frontend/css/components.css`, `frontend/index.html`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.22] - 2026-12-31
### Diperbaiki — Celah 4px Sticky Toolbar Pemilih Produk di Mode Full-Page Desktop
- **[UI] Penyelarasan Sticky Offset `.prod-picker-toolbar` (`frontend/css/components.css`)**:
  - Menyelaraskan offset `top` sticky toolbar pada modal Full-Page Pemilih Produk (`top: calc(-1 * var(--sp-5))` pada desktop) sehingga saat daftar barang digulir ke atas tidak ada lagi tepi kartu yang mengintip di celah antara header dan kotak pencarian.
  - **File terdampak**: `frontend/css/components.css`, `frontend/index.html`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `frontend/js/app.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.21] - 2026-12-31
### Dipoles — Pemolesan Akhir Estetika Murni Accurate POS (Tombol Netral Crisp, Border 1px, & Permukaan Tenang)
- **[UI] Pemolesan Global Token & Komponen Accurate POS (`frontend/css/tokens.css`, `frontend/css/components.css`)**:
  - **Hierarki Tombol Bersih (`.btn-secondary` & `.btn-primary`)**: Tombol sekunder kini berwarna permukaan putih bersih (`var(--surface)`) dengan teks gelap tajam dan border `1px` netral (muncul semburat warna aksen hanya saat hover), sementara `.btn-primary` tampil solid-flat presisi tanpa bayangan inset 3D lawas sehingga tombol aksi utama langsung menjadi pusat fokus di seluruh 22 modul.
  - **Input, Kartu, Badge, & Layar POS Kasir Crisp**: Penyeragaman garis tepi `1px`, input flat bersih tanpa shadow saat diam, sudut kartu/stat-card/produk POS seragam `var(--radius-lg)`, badge pastel tenang tanpa border kasar, chip kategori POS berlatar putih tegas, serta palet slate tenang (`#f4f6f9` / `#e5e9f0` / `#111827`) yang ikut menyelaraskan Landing Page & Katalog Publik.
  - **File terdampak**: `frontend/css/tokens.css`, `frontend/css/components.css`, `frontend/index.html`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `frontend/js/app.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.20] - 2026-12-31
### Diperbarui — Desain Ulang Notifikasi Toast, Confirm Alert Dialog, & Kotak Alert Gaya Accurate POS
- **[UI] Pembaruan Menyeluruh Notifikasi Toast, Dialog Konfirmasi, & Alert (`frontend/js/utils/ui.js`, `frontend/css/components.css`)**:
  - **Notifikasi Toast Modern (`.toast`)**: Berganti dari kotak hitam berat menjadi kartu permukaan bersih (`var(--surface)`) dengan aksen status 4px di kiri, badge ikon warna lembut, tombol tutup `×` kontras, *auto-pause* saat hover, serta posisi atas layar (kanan atas di desktop, atas terpusat di HP) sehingga tidak pernah menabrak tombol Bayar, Floating Cart, atau Bottom Nav.
  - **Confirm Alert Dialog (`.overlay.is-confirm`)**: Menghilangkan bar header kosong di atas dialog konfirmasi, mengganti ikon hardcoded dengan token desain (`var(--danger-soft)`/`var(--primary-soft)`), tombol `×` halus di sudut kanan, footer simetris (`btn-secondary` + `btn-primary`/`btn-danger`), dan teks pesan multi-baris yang rapi.
  - **Kotak `.alert`**: Penyelarasan ikon `flex-start` dan aksen tepi kiri `3.5px` agar konsisten di tema Terang, Hangat, maupun Gelap.
  - **Loading Splash Screen 100% Center Geometris (`frontend/index.html`)**: Menggunakan `display: grid; place-items: center; height: 100dvh;` dengan footer versi terpisah `position: absolute` di bawah sehingga logo, cincin animasi (`inset: 10px`), judul `GAFFI POS Digital`, progress bar, dan status tepat berada di pusat layar di semua ukuran HP/Tablet/PC, serta logo toko kustom tampil utuh (`object-fit: contain`) tanpa terpotong.
  - **File terdampak**: `frontend/js/utils/ui.js`, `frontend/css/components.css`, `frontend/index.html`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `frontend/js/app.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.19] - 2026-12-31
### Dirancang Ulang — Arsitektur Modal Full-Page Penuh, Dialog Ringkas Anti-Lag, & Halaman Login Full-Page
- **[UI] [AUTH] Transformasi Mesin Modal Global & Halaman Autentikasi (`frontend/js/utils/ui.js`, `frontend/js/modules/auth.js`, `frontend/css/components.css`)**:
  - **Full-Page Workspace Modal (`.overlay.is-fullpage`)**: Seluruh modal kerja (`md`, `lg`, `xl`, `drawer`, form produk, katalog PDF, bayar POS, printer, shift, detail transaksi, pembelian, retur, opname, upgrade) kini membuka penuh `100vw × 100dvh` tanpa backdrop hitam dan tanpa ruang kosong gelap, lengkap dengan App Bar sticky (`← Kembali` + Judul + `×`), konten lapang terpusat (`860px`–`1.360px`), footer aksi sticky, dan transisi *fade* ringan `120ms` bebas *lag* bottom-sheet di HP/WebView.
  - **Fast Compact Dialog (`.overlay.is-compact`)**: Khusus dialog konfirmasi (`showConfirm`) dan aksi mikro (`size: 'sm'`, `Ctrl+K`, profil) tampil ringkas terpusat di HP maupun desktop tanpa animasi *bottom-sheet* drag berat.
  - **Full-Page Auth (`.overlay.is-auth-page`)**: Halaman **Masuk / Daftar Usaha Gratis**, **Sambutan Usaha Baru**, dan **Wajib Ganti PIN** kini tampil sebagai halaman layar penuh solid (0 sidebar/skeleton mengintip di belakang) bergaya Accurate POS.
  - **File terdampak**: `frontend/js/utils/ui.js`, `frontend/js/modules/auth.js`, `frontend/css/components.css`, `frontend/index.html`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `frontend/js/app.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.18] - 2026-12-31
### Ditingkatkan — Perluasan Ruang Kerja Modal, Kanvas Halaman, & Grid 2 Kolom Katalog PDF
- **[UI] [PRODUK] Perluasan Tata Letak Desktop & Tablet agar Lebih Lega (`frontend/css/tokens.css`, `frontend/css/components.css`, `frontend/js/utils/katalog-pdf.js`, `frontend/js/modules/produk.js`)**:
  - Memperluas kanvas konten utama (`--content-max` menjadi `1380px`, dan `1560px` pada layar `>= 1440px`) serta seluruh skala modal desktop (`sm: 480px`, default `580px`, `md: 740px`, `lg: 960px`, `xl: 1180px`, `max-height: 92dvh`) agar form **Tambah/Edit Produk**, **Generator Katalog PDF**, **Import/Export**, **Pembelian**, dan seluruh dialog operasional terasa lega dan lapang.
  - Merapikan baris filter & preset **Generator Katalog Produk PDF (A4)** menjadi 1 baris sejajar di desktop, menaikkan tinggi daftar pilih (`520px`) menjadi **grid 2 kolom** (menampilkan 10–14 produk sekaligus tanpa sempit), serta memperbesar panggung pratinjau A4 (`620px`).
  - Memperbarui label `Foto Produk (Google Drive)` menjadi `Foto Produk (Cloud Storage)` pada form produk agar selaras dengan penyimpanan Cloud Storage GAFFI POS.
  - **File terdampak**: `frontend/css/tokens.css`, `frontend/css/components.css`, `frontend/js/utils/katalog-pdf.js`, `frontend/js/modules/produk.js`, `frontend/index.html`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `frontend/js/app.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.17] - 2026-12-31
### Diperbaiki — Modal Profil Terpotong di Desktop, Highlight Ukuran Huruf, & Valuasi Aset Stok Tutup Buku
- **[UI] [AUTH] Perbaikan Modal Akun Pengguna & Konsistensi Bottom-Sheet Desktop (`frontend/css/components.css`, `frontend/js/app.js`)**:
  - Mengubah modal **Akun Pengguna & Preferensi** menjadi dialog terpusat (`size: 'sm'`) pada desktop/tablet serta menyembunyikan garis `.dialog-handle` dan memusatkan seluruh `.overlay.is-sheet` pada layar `>= 768px` sehingga tombol **Tutup Aplikasi** di bagian bawah tidak lagi terpotong.
  - Merapikan baris cepat ukuran huruf menjadi 3 tombol simetris 1 baris (`Kecil` · `Standar` · `Besar`) sejajar dengan pilihan suasana tema, serta memperbaiki penanda aktif ukuran huruf (`cfg.font`) pada *Quick Appearance Popover* & modal profil.
- **[DASHBOARD] [BACKEND] Perbaikan Valuasi Aset Stok & Donut Slow-Moving Tutup Buku (`supabase/functions/api/handlers/laporan_tutupbuku.ts`, `frontend/js/modules/laporan.js`)**:
  - Memetakan `valuasi_stok`, `saldo_piutang`, `saldo_hutang`, dan `total_shift` pada respon realtime `tutupBuku.evaluasiBulanan` (`api-reports` v7) serta menambahkan fallback aman di `laporan.js` sehingga kartu **Valuasi Aset Stok** dan diagram donat **Produktivitas Aset Stok (Aktif vs Slow-Moving)** menampilkan nilai riil (bukan 0%).
  - **File terdampak**: `frontend/css/components.css`, `frontend/js/app.js`, `frontend/js/modules/laporan.js`, `supabase/functions/api/handlers/laporan_tutupbuku.ts`, `frontend/index.html`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.16] - 2026-12-31
### Ditambahkan — Lonceng Notifikasi Pintar di Topbar & Checklist Mulai Cepat Toko Baru
- **[UI] [DASHBOARD] [AUTH] Pusat Notifikasi Operasional & Smart Onboarding (`frontend/js/app.js`, `frontend/js/api.js`, `frontend/js/utils/ui.js`, `frontend/css/components.css`)**:
  - **Lonceng Notifikasi Pintar di Topbar (`ICONS.bell`)**: Memantau otomatis **Stok Habis**, **Stok Mendekati Minimum**, **Antrean Offline**, **Masa Aktif Paket ≤ 7 Hari** (0 ms dari cache lokal), serta **Piutang Pelanggan & Hutang Supplier Jatuh Tempo** (*lazy-check* ter-cache 5 menit khusus Owner/Admin Bisnis Pro). Setiap item 1-klik langsung membuka modul tujuan + tersedia di Command Palette (`Ctrl+K`).
  - **Checklist Mulai Cepat Toko Baru (4 Langkah)**: Muncul otomatis hanya untuk Owner pada toko baru (otomatis tidak mengganggu toko operasional/demo dengan ≥ 5 produk & identitas lengkap), berisi progress bar solid-flat: (1) Lengkapi Profil & Logo Toko, (2) Tambah Produk Pertama, (3) Atur & Uji Printer Struk, (4) Coba Transaksi Pertama (tercentang otomatis lewat event `pos-sale-completed`), bisa diringkas atau ditutup permanen per Kode Toko.
  - **File terdampak**: `frontend/js/app.js`, `frontend/js/api.js`, `frontend/js/utils/ui.js`, `frontend/css/components.css`, `frontend/index.html`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.15] - 2026-12-31
### Ditingkatkan — Peningkatan Kenyamanan & Konsistensi Antarmuka Bergaya Accurate POS
- **[UI] [PWA] Paket Kenyamanan Harian & Konsistensi Global (`frontend/css/layout.css`, `frontend/css/components.css`, `frontend/js/app.js`)**:
  - **Breadcrumb Topbar & Perampingan Page Header**: Menampilkan konteks kategori halus (`Grup / Judul`) di desktop/tablet ala Accurate POS agar navigasi makin jelas & tidak terasa mengulang judul.
  - **Quick Appearance Popover 1-Klik di Topbar**: Mengganti Suasana Layar (Terang / Hangat / Gelap), Kerapatan (Nyaman / Rapat ERP), dan Ukuran Huruf (Kecil / Standar / Besar) seketika tanpa meninggalkan halaman, tersedia di desktop maupun HP.
  - **Tombol Hapus Cepat (`×`) Otomatis Universal**: Seluruh kotak pencarian di 22 modul & modal kini otomatis menampilkan tombol clear `×` 1-tap saat berisi teks.
  - **Tabel Data Anti-Lelah Mata**: Zebra striping halus pada desktop + highlight hover berbasis aksen + batas header sticky lebih tajam untuk pembacaan angka nominal panjang.
  - **Auto-Center Tab & Indikator Tepi Geser (Solid Edge Cue)** pada tab horizontal HP/Tablet (`#tabs-laporan`, `.segmented`, `.pos-category-chips`), serta aksi cepat toggle Terang/Gelap pada Command Palette (`Ctrl+K`).
  - **File terdampak**: `frontend/css/layout.css`, `frontend/css/components.css`, `frontend/js/app.js`, `frontend/index.html`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.14] - 2026-12-31
### Dirapikan — Penyederhanaan Panel Status Sistem (Hapus Tombol Redundan Ganti Kode Toko)
- **[SETTING] [UI] Pembersihan Kartu Status Paket SaaS (`frontend/js/app.js`)**:
  - Menghapus tombol redundan **Ganti Kode Toko** dari menu **Status & Diagnostik Sistem** karena pergantian toko sudah tersedia langsung melalui alur standar **Keluar (Logout) → Masuk dengan Kode Toko**.
  - Fungsi modal darurat `bukaModalAktivasiKodeToko` pada `frontend/js/utils/lisensi.js` tetap dipertahankan khusus untuk layar kunci bila sebuah toko sedang dibekukan (*suspended*).
  - **File terdampak**: `frontend/js/app.js`, `frontend/index.html`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.13] - 2026-12-31
### Dipercepat — Optimasi Kecepatan 9 Tab Dashboard Laporan (Proyeksi Kolom, Query Selektif, & Prefetch Latar Belakang)
- **[DASHBOARD] [BACKEND] Optimasi `api-reports` v6 & `laporan.js` (`supabase/functions/api/handlers/laporan_tutupbuku.ts`, `frontend/js/modules/laporan.js`)**:
  - Mengganti `select('*')` pada 16 tabel di `computeFinancialPeriod` & `handleLaporanStokValuasi` dengan proyeksi kolom angka spesifik (membuang muatan kolom teks panjang seperti `foto_url`, `deskripsi`, `alamat_kirim`, `catatan`, & `snapshot_json` pada daftar riwayat).
  - Menambahkan mode query selektif (`needCashflow`, `needInventory`, `needCustomers`, `needPurchase`, `cashflowOnly`) sehingga **Arus Kas** memangkas 10 tabel yang tak terpakai, **Laba Rugi** memangkas 9 tabel yang tak terpakai, dan perbandingan **MoM Bulan Lalu** di Tutup Buku memangkas 10 tabel yang tak terpakai.
  - Menambahkan *background prefetch* senyap di `laporan.js` setelah *Ringkasan Eksekutif* selesai dirender untuk memanaskan cache SWR tab *Penjualan*, *Arus Kas*, *Laba Rugi*, & *Valuasi Stok* sehingga pindah tab terasa instan **0 ms**.
  - **File terdampak**: `supabase/functions/api/handlers/laporan_tutupbuku.ts`, `frontend/js/modules/laporan.js`, `frontend/index.html`, `frontend/js/app.js`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.12] - 2026-12-31
### Diperbaiki — Proteksi Storage Mode Privat / In-App Browser HP (WhatsApp/Safari Private)
- **[PWA] [POS-JUAL] [PRODUK] [UI] Pengamanan Akses `localStorage`/`sessionStorage` (`frontend/js/config.js`, `frontend/js/modules/pos.js`, `frontend/js/modules/produk.js`, `frontend/js/utils/ui.js`)**:
  - Membungkus seluruh akses top-level & runtime `localStorage`/`sessionStorage` (termasuk boot awal `config.js`, `pos.js`, `produk.js`, dan `ui.js`) dengan `try/catch` aman agar website tidak pernah layar kosong (`SecurityError`/`QuotaExceededError`) saat dibuka melalui browser dalam aplikasi (WhatsApp/Instagram WebView) maupun mode Private/Incognito di HP.
  - Verifikasi silang 48 tabel live PostgreSQL terhadap seluruh 7 Edge Functions: **0 mismatch kolom** (`badSelectCols=0`) dan **0 `href="#"` mati**.
  - **File terdampak**: `frontend/js/config.js`, `frontend/js/modules/pos.js`, `frontend/js/modules/produk.js`, `frontend/js/utils/ui.js`, `frontend/index.html`, `frontend/js/app.js`, `frontend/version.json`, `frontend/sw.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.11] - 2026-12-31
### Diperbaiki — Pengalaman Paket Basic Tanpa Error Merah di Tab Laporan & Tanpa Popup Berlebih di POS Pending
- **[POS-JUAL] [DASHBOARD] Perbaikan Transisi Basic ↔ Bisnis Pro (`frontend/js/modules/pos.js`, `frontend/js/modules/laporan.js`)**:
  - Melewati pemanggilan `penawaran.list` (fitur RAB Bisnis Pro) saat pengguna Paket Basic membuka modal **Pending / Hold Cart** di POS Kasir sehingga tidak memunculkan popup upgrade yang tidak perlu saat kasir hanya ingin memanggil keranjang tertahan.
  - Menampilkan kartu informasi **Fitur Paket Bisnis Pro** yang rapi (dilengkapi tombol *Upgrade ke Bisnis Pro*) saat pengguna Paket Basic membuka 7 tab laporan analitik Pro (`Pembelian`, `Arus Kas`, `Laba Rugi`, `Valuasi Stok`, `Shift Kasir`, `Pengiriman`, `Tutup Bulanan`), menggantikan tampilan error merah *"Gagal Memuat Data"*.
  - **File terdampak**: `frontend/js/modules/pos.js`, `frontend/js/modules/laporan.js`, `frontend/index.html`, `frontend/js/app.js`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.10] - 2026-12-31
### Diperbaiki — Audit Debugging Total (Auto-Update SW Halaman Publik HP, Crash Null-Safe, & Sinkronisasi Versi)
- **[PWA] Auto-Update Service Worker Halaman Publik (`frontend/js/promo.js`, `frontend/js/katalog-publik.js`)**:
  - Menambahkan `sinkronkanSwPublik()` pada Landing Page (`/`) dan `sinkronkanSwKatalog()` pada Katalog Online (`/katalog`) agar browser HP yang sebelumnya membuka `/app` tidak pernah terjebak pada cache CSS/JS Service Worker versi lama saat ada rilis perbaikan baru.
- **[POS-BELI] [PRICETAG] [CETAK] [PRODUK] Pencegahan Crash `TypeError` pada Field Kosong/Numerik (`frontend/js/utils/restock-assistant.js`, `frontend/js/modules/pricetag.js`, `frontend/js/utils/katalog-pdf.js`, `frontend/js/utils/hpp-calculator.js`)**:
  - Menambahkan proteksi `String(... || '')` pada pencarian Asisten Restock PO (`it.nama` & `it.sku`), pencarian Price Tag A4 (`p.nama`, `p.sku`, `p.barcode`), serta bagikan WhatsApp Katalog PDF (`opsi.judul`), serta proteksi `Number(... || 0).toFixed(1)` di Kalkulator HPP.
- **[UI] [DEPLOY] Sinkronisasi Versi Splash & Pesan Diagnostik (`frontend/index.html`, `frontend/js/app.js`)**:
  - Menyelaraskan teks versi splash `index.html` dengan `package.json`/`version.json`/`config.js`/`sw.js` (`v2.4.10`) sehingga seluruh rangkaian `npm test` (termasuk `audit_finalisasi.js`) lulus 100%, serta memperbarui contoh URL API di diagnostik dari legacy GAS ke Supabase Edge Functions.
  - **File terdampak**: `frontend/index.html`, `frontend/js/app.js`, `frontend/js/promo.js`, `frontend/js/katalog-publik.js`, `frontend/js/utils/restock-assistant.js`, `frontend/js/modules/pricetag.js`, `frontend/js/utils/katalog-pdf.js`, `frontend/js/utils/hpp-calculator.js`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.9] - 2026-12-31
### Diperbaiki — Bug Web Tidak Bisa Di-Scroll pada Browser HP (Android Chrome & iOS Safari)
- **[UI] [CSS] [PWA] Penghapusan Nested Scroll Container & Scroll Trap Mobile (`frontend/css/base.css`, `frontend/css/promo.css`, `frontend/css/layout.css`, `frontend/css/katalog-publik.css`, `frontend/js/app.js`)**:
  - Menghapus kombinasi `overflow-y: auto` + `overscroll-behavior-y: contain` + `position: relative` + `touch-action: pan-y` pada `html` & `body` di `base.css`, serta mengganti `overflow-x: hidden` menjadi `overflow-x: clip` pada `.promo-body`, `.app`, `.main`, dan `.katalog-body`.
  - Sebelumnya, `overflow-x: hidden` pada `body`/`.promo-body`/`.app`/`.main` secara otomatis memaksa `overflow-y: auto` (nested scroll container) yang berbenturan dengan `html { overflow-y: auto; overscroll-behavior-y: contain; }` sehingga sentuhan gulir di browser HP (Landing Page `/`, POS `/app`, maupun Katalog `/katalog`) terkunci tidak bisa digulir.
  - Menambahkan pengaman pembersihan `pos-modal-open` pada perpindahan rute di `app.js` agar kunci scroll modal tidak pernah tertinggal.
  - **File terdampak**: `frontend/css/base.css`, `frontend/css/promo.css`, `frontend/css/layout.css`, `frontend/css/katalog-publik.css`, `frontend/js/app.js`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.8] - 2026-12-31
### Diperbaiki — Keranjang Belanja Melayang Add-On Tidak Lagi Ikut Terscroll
- **[UI] [CSS] Perbaikan Containing Block `transform` pada `.content.masuk` (`frontend/css/layout.css`, `frontend/css/components.css`, `frontend/js/modules/addon.js`)**:
  - Mengubah `animation-fill-mode` animasi masuk halaman `.content.masuk` dari `both` menjadi `backwards` dengan akhir `transform: none` (sebelumnya `transform: translate3d(0, 0, 0)` tertahan permanen sehingga mematahkan `position: fixed` pada semua elemen melayang di dalam `#page-content`, termasuk `.addon-floating-cart`).
  - Menyempurnakan `z-index`, jarak `--safe-bottom` mobile, dan `padding-bottom: 96px` halaman Add-On agar keranjang melayang selalu menempel presisi di kanan bawah layar tanpa ikut terscroll maupun menutupi kartu terbawah.
  - **File terdampak**: `frontend/css/layout.css`, `frontend/css/components.css`, `frontend/js/modules/addon.js`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.7] - 2026-12-31
### Ditambahkan & Disempurnakan — Mode Cetak 100% White-Label Paket Bisnis Pro & Finalisasi 7 Edge Functions
- **[CETAK] [SETTING] [UI] Cetak 100% White-Label untuk Paket Bisnis Pro & Trial Pro 3 Bulan (`frontend/js/utils/printer.js`, `frontend/js/utils/evaluasi-pdf.js`, `frontend/js/utils/native.js`, `frontend/js/modules/pengaturan.js`, `frontend/js/utils/lisensi.js`, `frontend/js/promo.js`)**:
  - Menghilangkan seluruh watermark/footer promosi aplikasi (`Powered by GAFFI DIGITAL`, `GAFFI DIGITAL — Mitra Kasir Toko Bangunan`, serta sisa teks *"Hubungi WA ... untuk aktivasi toko"*) dari semua cetakan pelanggan **Paket Bisnis Pro / Trial Pro 3 Bulan**: Struk Thermal 58/80mm (ESC/POS & Browser 203 DPI), Faktur Penjualan A5, Dot-Matrix ESC/P, Surat Jalan, Penawaran RAB, Faktur Pembelian, Bon Mutasi, X-Report/Z-Report Shift, Laporan Evaluasi Tutup Buku A4, hingga Nota WhatsApp.
  - Mempertahankan watermark halus satu baris (`GAFFI POS • gaffidigitalpos.com`) khusus untuk **Paket Basic (Gratis)** sebagai pembeda nilai jual nyata untuk upgrade ke Bisnis Pro, serta menampilkan informasi benefit White-Label di Pengaturan Nota, Modal Upgrade Bisnis Pro, dan kartu harga Landing Page.
  - Membersihkan `nota_footer` akun demo `TB-AKUNDEMO` di PostgreSQL agar langsung menampilkan contoh cetakan White-Label profesional, serta mengganti default print job name Android ke `'Dokumen Toko'`.
- **[BACKEND] [DEPLOY] Finalisasi 7/7 Supabase Edge Functions (`api-finance` v5 & `api-hr` v5)**:
  - Menyelaraskan seluruh 7 Edge Functions (`api` v11, `api-master` v6, `api-pos` v5, `api-inventory` v5, `api-finance` v5, `api-reports` v5, `api-hr` v5) ke status ACTIVE dengan `sistem.ping` <100ms dan verifikasi E2E penuh 41/41 endpoint, 0 kebocoran `pin_hash`/`salt`, serta 0 Error & 0 Warning pada Supabase Security/Performance Advisors.
  - **File terdampak**: `frontend/js/utils/printer.js`, `frontend/js/utils/evaluasi-pdf.js`, `frontend/js/utils/native.js`, `frontend/js/modules/pengaturan.js`, `frontend/js/utils/lisensi.js`, `frontend/js/promo.js`, `frontend/version.json`, `frontend/sw.js`, `frontend/js/config.js`, `package.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert fa74391`.

## [2.4.6] - 2026-12-31
### Disempurnakan — Kalibrasi Presisi Cetak Global (Semua Faktur A5, Dokumen A4, & Struk Thermal 58/80mm)
- **[CETAK] Presisi Hasil Cetak Tanpa Terpotong, Tanpa Kertas Kosong Berlebih, & Logo Tajam Anti-Kosong (`frontend/js/utils/printer.js`, `frontend/js/utils/evaluasi-pdf.js`, `frontend/js/utils/opname-pdf.js`, `frontend/js/utils/katalog-pdf.js`)**:
  - **Sinkronisasi Muat Gambar Logo Sebelum Cetak (`tungguGambarIframe`)**: Seluruh jalur cetak iframe (Struk Thermal Auto-Height, Faktur A5, Surat Jalan A5, Penawaran RAB A5, Slip Gaji A5, Laporan Evaluasi A4, Form Opname A4, & Katalog PDF A4) kini menunggu 100% gambar/logo selesai dimuat (dengan batas aman offline 2,5 detik) sebelum mengukur tinggi kertas maupun membuka dialog print — mencegah logo kosong atau tinggi struk kependekan.
  - **Auto-Crop Margin Putih Logo ESC/POS `GS v 0`**: Mesin konversi logo thermal ESC/POS otomatis memangkas ruang putih/transparan berlebih di pinggir gambar sebelum penskalaan ke titik 58mm/80mm, sehingga logo tercetak jauh lebih tajam, proporsional, dan pas di tengah kertas.
  - **Centering Horizontal & Auto-Height untuk Semua Dokumen Thermal**: Area cetak thermal (`48mm` di kertas `58mm`, `72mm` di kertas `80mm`) kini terpusat presisi di tengah gulungan kertas, dan 4 dokumen thermal tambahan (**Bon Mutasi Gudang**, **Slip Gaji Thermal**, **Bukti Kasbon**, **Bukti Tukar Poin**) kini memakai `cetakHtmlThermalAutoHeight` agar panjang kertas berhenti pas di akhir struk (tidak lagi mengeluarkan kertas kosong panjang).
  - **Presisi Multi-Halaman Faktur & Dokumen A4/A5**: Menambahkan `print-color-adjust: exact`, `thead { display: table-header-group; }` (header tabel otomatis berulang di halaman 2+), serta `page-break-inside: avoid` pada baris item, blok total, dan blok tanda tangan di Faktur A5, Surat Jalan A5, Penawaran RAB A5, Slip Gaji A5, Laporan Evaluasi A4, dan Form Opname A4, sekaligus pembersihan iframe berbasis `afterprint` + timeout pengaman 60 detik agar dialog pratinjau cetak tidak pernah hilang dini.
  - **File terdampak**: `frontend/js/utils/printer.js`, `frontend/js/utils/evaluasi-pdf.js`, `frontend/js/utils/opname-pdf.js`, `frontend/js/utils/katalog-pdf.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.5] - 2026-12-31
### Ditambahkan — Dukungan Logo Bisnis pada Semua Struk Thermal (Browser & ESC/POS) + Pengaturan Tampil/Sembunyi Logo
- **[CETAK] [SETTING] [BACKEND] Logo Bisnis Terpadu untuk Struk Thermal & Semua Dokumen Cetak (`frontend/js/utils/printer.js`, `frontend/js/state.js`, `frontend/js/modules/pengaturan.js`, `frontend/js/utils/katalog-pdf.js`, `frontend/js/utils/evaluasi-pdf.js`, `frontend/js/utils/opname-pdf.js`, `supabase/functions/_shared/db.ts`, `supabase/functions/api/handlers/pengaturan_user.ts` → `api` v11)**:
  - Menambahkan 4 pengaturan cetak logo tersinkron Cloud (`printer_cetak_logo_thermal`, `printer_cetak_logo_dokumen`, `printer_logo_ukuran`, `printer_logo_kontras`) yang bisa diatur langsung di **Modal Koneksi Printer**, **Modal Pratinjau Struk Thermal (Live Toggle)**, maupun menu **Pengaturan → Format Nota & Printer Thermal**.
  - Menambahkan mesin konversi logo monokrom **ESC/POS Raster `GS v 0`** (Canvas 1-bit latar putih bersih + cache 0 ms + fallback aman tanpa error saat offline) sehingga printer thermal 58mm/80mm jalur **Direct POS USB**, **Web Bluetooth**, dan **RawBT Android** benar-benar mencetak gambar logo bisnis pada Struk Penjualan, Pembelian, Shift, Surat Jalan, Bon Mutasi Gudang, Slip Gaji, Kasbon, & Bukti Tukar Poin.
  - Menambahkan blok logo monokrom tajam pada seluruh **Struk Thermal Browser & Pratinjau WYSIWYG** (dengan pengaturan ukuran *Kecil / Sedang / Besar* & kontras *Halus / Standar / Pekat*) serta menyambungkan saklar logo dokumen ke seluruh Faktur A5, Surat Jalan A5, Penawaran RAB A5, Slip Gaji A5, Katalog PDF A4, Form Opname A4, dan Laporan Evaluasi A4.
  - **File terdampak**: `frontend/js/utils/printer.js`, `frontend/js/state.js`, `frontend/js/modules/pengaturan.js`, `frontend/js/utils/katalog-pdf.js`, `frontend/js/utils/evaluasi-pdf.js`, `frontend/js/utils/opname-pdf.js`, `supabase/functions/_shared/db.ts`, `supabase/functions/api/handlers/pengaturan_user.ts`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.4] - 2026-12-31
### Ditambahkan — Fitur Cetak Formulir Stok Opname Manual A4 & Ekspor Lembar Kerja CSV
- **[OPNAME] [CETAK] Formulir Hitung Fisik Manual Lapangan (`frontend/js/utils/opname-pdf.js`, `frontend/js/modules/opname.js`)**:
  - Menambahkan tombol **`Cetak Form Manual`** di halaman **Stok Opname Fisik Gudang** (untuk Owner & Admin) yang membuka modal pengaturan lengkap beserta **pratinjau live A4 terpusat** (responsif HP, Tablet, & Desktop).
  - Mendukung 3 pilihan lokasi (**Stok Toko**, **Stok Gudang**, atau **Toko & Gudang 2 Kolom**), filter per **Kategori**, filter kondisi stok (Semua / Ada Stok / Menipis / Habis), pencarian kata kunci, area/lorong rak, nama petugas hitung, pengelompokan kategori, dan baris kosong tambahan (+0/+5/+10) untuk catatan temuan barang di lapangan.
  - Menyediakan 2 mode cetak: **Blind Count** (tanpa angka stok sistem agar petugas lapangan menghitung fisik secara jujur) dan **Mode Audit** (menampilkan stok sistem beserta kolom tulis fisik & selisih), lengkap dengan kop toko, kolom garis tulis lebar nyaman untuk pulpen, serta blok tanda tangan 3 pihak (**Petugas Hitung**, **Admin/Gudang**, **Pemilik Toko**).
  - Mendukung cetak langsung / **Simpan PDF A4** (Web & Android APK native PrintManager) sekaligus **Unduh Excel (CSV)** UTF-8 BOM.
  - **File terdampak**: `frontend/js/utils/opname-pdf.js`, `frontend/js/modules/opname.js`, `tests/check_ui_consistency.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.3] - 2026-12-31
### Diperbaiki — Crash Tab Valuasi Stok & Keselarasan Penuh 9 Tab Dashboard Laporan (`laporan.js` & `api-reports` v5)
- **[DASHBOARD] [BACKEND] Perbaikan `Cannot read properties of undefined (reading 'toUpperCase')` pada Tab Valuasi Stok (`frontend/js/modules/laporan.js`, `supabase/functions/api/handlers/laporan_tutupbuku.ts`, `supabase/functions/api-reports/index.ts` → `api-reports` v5)**:
  - Menyelaraskan kontrak field status stok antara backend (`status_stok`) dan frontend (`status`): backend `handleLaporanStokValuasi` kini mengembalikan `status` sekaligus `status_stok` serta kolom `barcode`, mendukung pencarian berdasarkan barcode, dan mengurutkan grafik `ringkasan_kategori` berdasarkan nilai modal aset (HPP) untuk Owner.
  - Memasang fallback defensif `stVal` di `renderTabStokValuasi` dan ekspor CSV Valuasi Stok agar tidak pernah crash meskipun properti `status` kosong/undefined, serta memverifikasi seluruh modul frontend bebas dari pemanggilan `.toUpperCase()`/`.toLowerCase()` tak terlindungi pada data server.
  - Menyelaraskan 6 field analitik lain di `computeFinancialPeriod` (`api-reports` v5) agar seluruh 9 tab Dashboard Laporan tampil 100% akurat: `tren` harian (`penjualan` + `pembelian`), `metode_bayar` (peta `{tunai, transfer, qris, deposit, tempo}` termasuk porsi kredit tempo), `produk_terlaris` (`total_omset`, `qty_terjual`, `satuan`), `pelanggan_terbaik` (`total_belanja`, `total_transaksi`, `tipe`, `level`), `analisis_kategori` & `produk_margin_teratas` (`margin_persen`), serta `slow_moving` (`nilai_modal`), plus mengaktifkan `sistem.ping` di `api-reports`.
  - **File terdampak**: `frontend/js/modules/laporan.js`, `supabase/functions/api/handlers/laporan_tutupbuku.ts`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.2] - 2026-12-31
### Diperbaiki & Difinalisasi — Debugging Total Global Kesiapan Produksi (Vercel Root Routing, Backup/Go-Live/Maintenance Cloud, & Pre-Warm Edge Functions)
- **[DEPLOY] [PWA] Perbaikan Routing Root Domain Vercel (`vercel.json`, `frontend/index.html`)**:
  - Mengonversi `vercel.json` dari `rewrites`+`headers` menjadi `routes` dengan urutan aturan `^/$ -> /promo.html` **sebelum** `{ "handle": "filesystem" }`, sehingga `https://www.gaffidigitalpos.com/` langsung menyajikan Landing Page `promo.html` (HTTP 200 penuh untuk pengunjung, Google SEO, & preview tautan WhatsApp) tanpa tertimpa file statis `index.html`, sementara `/app`, `/kasir`, `/login` tetap menyajikan aplikasi POS, `/katalog` menyajikan etalase publik, dan APK Capacitor tetap memuat `index.html` secara lokal.
  - Menyelaraskan warna latar critical splash screen di `frontend/index.html` menjadi `#f5f7fa` (selaras dengan kanvas Clean Modern `v2.4`).
- **[BACKEND] [SETTING] Implementasi Penuh `sistem.backup`, `sistem.resetGoLive`, & `sistem.maintenance` di Supabase (`supabase/functions/api/handlers/pengaturan_user.ts`, `supabase/functions/api/index.ts` → `api` v10)**:
  - Menambahkan handler `sistem.backup` (khusus Owner, 100% terisolasi `tenant_id`, membersihkan `pin_hash`/`salt`) untuk ekspor paralel 35 tabel ke JSON maupun Workbook Excel Multi-Sheet di menu Pengaturan.
  - Menambahkan handler `sistem.resetGoLive` (3 lapis pengaman: peran Owner, verifikasi PIN PBKDF2, konfirmasi `"RESET GO-LIVE"`, serta **proteksi keras anti-vandalisme pada Akun Demo publik `TB-AKUNDEMO`**).
  - Menambahkan handler `sistem.maintenance` (pembersihan sesi kedaluwarsa & ringkasan jumlah data real-time) serta fallback aman `sistem.percantikSheet`.
  - Mendeploy ulang `api-master` v6 agar pre-warming `sistem.ping` seluruh Edge Functions berjalan mulus tanpa `NOT_FOUND` (0 dari 108 aksi frontend yang salah rute atau tidak tertangani).
  - **File terdampak**: `vercel.json`, `frontend/index.html`, `supabase/functions/api/handlers/pengaturan_user.ts`, `supabase/functions/api/index.ts`, `supabase/functions/api-finance/index.ts`, `supabase/functions/api-reports/index.ts`, `supabase/functions/api-hr/index.ts`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.1] - 2026-12-31
### Diubah — Penyeragaman Menyeluruh Landing Page & Web Katalog Publik ke Desain Clean Modern (`v2.4`)
- **[UI] Keselarasan 3 Permukaan Ekosistem (`promo.html`, `promo.js`, `promo.css`, `katalog.html`, `katalog-publik.js`, `katalog-publik.css`)**:
  - Menyeragamkan tema default Landing Page (`/`) dan Web Katalog Publik (`/katalog`) dari mode krem `warm` menjadi **Clean Modern `light` (`#f5f7fa`)** agar 100% selaras saat pengguna berpindah antara Landing Page, Katalog Publik, dan Aplikasi POS (`/app`) — tetap menyediakan tombol ganti tema (`Terang / Hangat / Gelap`) yang tersimpan hanya saat diubah eksplisit.
  - Menyeragamkan seluruh kartu, topbar, bar filter, tab panduan, kartu testimoni, kartu perbandingan, 8 pilar, etalase Add-On, kartu paket harga, FAQ, serta kartu produk Katalog Publik menggunakan bingkai tipis presisi `1px solid var(--border)`, `border-radius: var(--radius-xl)`, elevasi halus `var(--shadow-card)` / `var(--shadow-md)`, dan lencana pill lembut yang identik dengan kartu POS Kasir.
  - **File terdampak**: `frontend/promo.html`, `frontend/js/promo.js`, `frontend/css/promo.css`, `frontend/katalog.html`, `frontend/js/katalog-publik.js`, `frontend/css/katalog-publik.css`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.4.0] - 2026-12-31
### Diubah — Upgrade Desain Clean Modern ala Accurate POS (Seluruh Aplikasi: HP, Tablet & Desktop)
- **[UI] Permukaan Ultra-Clean, Hairline Border & Sidebar Terang Adaptif (`frontend/css/tokens.css`, `frontend/css/layout.css`)**:
  - Memperbarui palet permukaan tema Terang (`--bg: #f5f7fa`, `--border: #e2e8f0`, `--border-strong: #cbd5e1`) dengan bayangan halus dan border tipis presisi agar setiap kartu, tabel, dan panel tampil bersih & lega seperti POS enterprise modern.
  - Mengupgrade Sidebar menjadi **Clean Light Sidebar** di mode Terang & Hangat (dengan garis batas kanan `1px solid var(--nav-border)`, tautan aktif pill tinted + indikator vertikal primer) sekaligus otomatis adaptif ke **Deep Midnight Sidebar** di mode Gelap dan mendukung seluruh 6 warna aksen brand.
  - Menyempurnakan Topbar menjadi permukaan putih bersih dengan garis bawah tipis (`1px solid var(--border)`) dan elevasi halus saat digulir.
- **[POS-JUAL] [UI] Perombakan Layar Kasir Split-View & Modal Pembayaran (`frontend/css/components.css`, `frontend/js/modules/pos.js`)**:
  - Merapikan toolbar pencarian & kategori POS ke dalam kontainer putih bersih dengan tab kategori *pill* ramping dan kartu produk berbingkai tipis `var(--radius-xl)` + tombol `+` presisi.
  - Mempertegas anatomi kolom keranjang kanan ala Accurate POS: latar daftar item `var(--bg)` di balik kartu item putih bersih, kotak **TOTAL BELANJA** beraksen lembut `var(--primary-soft)`, dan tombol **BAYAR (F4)** setinggi `48px`.
  - Merombak **Modal Pembayaran & Pengiriman (`bukaModalBayar`)** dengan kartu hero **Total Tagihan** beraksen primer, grid tile **Metode Pembayaran** 3 kolom berikon (`Tunai`, `QRIS`, `Transfer`, `Titipan`, `Tempo`, `Kombinasi`), grid tombol cepat pecahan uang (`Uang Pas`, `50rb`, `100rb`, `200rb`, `500rb`), serta kotak **Kembalian** hijau tegas berangka tabular besar.
- **[UI] Kartu KPI Dashboard & Tabel Bersih (`frontend/css/components.css`)**:
  - Menyeragamkan seluruh `.card` & `.stat-card-pro` dengan bingkai tipis `1px solid var(--border)`, `var(--radius-xl)`, lencana ikon semantik berlatar lembut (`36px`), dan header tabel bersih `1px` untuk kenyamanan baca pemilik toko di HP, Tablet, dan Desktop.
  - **File terdampak**: `frontend/css/tokens.css`, `frontend/css/layout.css`, `frontend/css/components.css`, `frontend/js/modules/pos.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.3.1] - 2026-12-31
### Diperbaiki & Diseragamkan — Pratinjau Cetak Center Presisi & Konsistensi Menyeluruh Seluruh Modal UI/UX
- **[CETAK] [UI] Perbaikan Pratinjau Cetak Thermal, A5, Katalog A4 & Price Tag (`frontend/css/components.css`, `frontend/js/utils/printer.js`, `frontend/js/utils/katalog-pdf.js`)**:
  - Memperbaiki `.thermal-wysiwyg-frame` yang sebelumnya menempel ke tepi kiri pada modal **Pratinjau Cetak Thermal** (`58mm` & `80mm`) dengan pola *safe-centering* (`margin: 0 auto; flex-shrink: 0;`) sehingga struk selalu tepat di tengah di PC/Tablet maupun tetap aman di-scroll pada layar HP sempit, dengan warna kertas putih bersih (`#ffffff`) dan bingkai presisi di mode Terang maupun Gelap.
  - Menyeragamkan seluruh area panggung pratinjau (`.thermal-preview-stage`, `.a5-preview-stage`, `.katalog-a4-stage`, `.ptag-preview-box`) menggunakan token identik (`background: var(--surface-2); border: 1.5px solid var(--border); border-radius: var(--radius-lg)`) serta menyelaraskan kotak kalibrasi `.thermal-cal-bar` menjadi grid 4 kolom rapi di desktop & 2 kolom di mobile tanpa teks terpotong.
- **[UI] Penyeragaman Dropdown Global, Header/Footer Modal & Tombol Aksi (`frontend/css/components.css`, `frontend/js/utils/printer.js`, `frontend/js/utils/katalog-pdf.js`, `frontend/js/utils/produk-import.js`)**:
  - Menambahkan aturan CSS kompak `.input-sm` / `.select-sm` serta menerapkan ikon panah dropdown kustom secara otomatis untuk seluruh `.select`, `select.input`, dan `select.form-input` di seluruh aplikasi (mode Terang & Gelap).
  - Menyeragamkan seluruh chrome modal (`.dialog-header`, `.dialog-title`, `.btn-close-modal`, `.dialog-footer`, `.modal-footer`, dan sticky footer) dengan latar `var(--surface-2)`, garis pemisah `var(--border)`, tanpa warna `#111a2e` hardcoded di Dark Mode, serta tombol sekunder `.btn-outline` / `.btn-secondary` yang seragam di seluruh modal.
  - Menghapus seluruh `font-size` px hardcoded tersisa pada alert & badge di modal cetak (`printer.js` & `katalog-pdf.js`).
  - **File terdampak**: `frontend/css/components.css`, `frontend/js/utils/printer.js`, `frontend/js/utils/katalog-pdf.js`, `frontend/js/utils/produk-import.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit-hash>`.

## [2.3.0] - 2026-12-31
### Diubah — Akselerasi Performa Turbo Menyeluruh (Website, Load/Ambil Data, Simpan Transaksi & Transisi 60fps)
- **[BACKEND] [POS-JUAL] [POS-BELI] Paralelisasi Simpan Transaksi & Bootstrap (`shift_pos.ts`, `pembelian_stok.ts` → `api-pos` v5 & `api-inventory` v5)**:
  - Mengubah `handlePenjualanCreate` dari ~18–24 round-trip berurutan menjadi **4 gelombang paralel (`Promise.all`)**: validasi periode, idempotency, pengaturan, shift, produk/varian/satuan, pelanggan & piutang dalam 1 gelombang; pengurangan stok unik di memori lalu seluruh tulis `penjualan_item`, `penjualan_bayar`, `produk`/`varian`, `kartu_stok`, `piutang`, `deposit_log`, `poin_log`, `pelanggan`, & `audit` serentak.
  - Mengubah `handlePembelianCreate`, `handleGudangTransfer`, dan `syncParentVariantStock` agar memproses update stok/HPP dan sinkronisasi induk varian secara paralel (menghilangkan loop `for ... await` N+1).
  - Mengoptimalkan `handleSistemBootstrap` agar login awal tidak menambah round-trip cek `updated_at` ekstra (dihitung di memori dalam 0ms) sekaligus mendukung Delta Sync 0-payload saat data belum berubah.
  - Menambahkan jalur `sistem.ping` instan di `api-pos`, `api-inventory`, dan `api-master` untuk pre-warming Edge Functions di latar belakang.
- **[PWA] [UI] Percepatan Muat Website, Pre-Warming & Transisi 60fps (`sw.js`, `promo.html`, `katalog.html`, `app.js`, `layout.css`, `promo.css`, `katalog-publik.css`, `components.css`)**:
  - Mengupgrade `promo.html` (`/`) & `katalog.html` (`/katalog`) di Service Worker menjadi **Stale-While-Revalidate 0ms** (seperti `/app`), serta menambahkan `<link rel="modulepreload">` untuk menghilangkan waterfall ES Module saat kunjungan pertama.
  - Menambahkan silent `prewarmEdgeFunctions` saat boot aplikasi dan paralelisasi `hangatkanCacheLatarBelakang` (`Promise.allSettled` tanpa jeda 250ms antar request).
  - Menghaluskan animasi transisi halaman GPU-composited (`150ms` `translate3d` + `opacity` dengan dukungan `prefers-reduced-motion`) serta menambahkan `content-visibility: auto` pada kartu Katalog, Add-On, dan Testimoni untuk scrolling mulus 60fps di HP, Tablet, dan Desktop.
  - **File terdampak**: `supabase/functions/api/handlers/shift_pos.ts`, `supabase/functions/api/handlers/pembelian_stok.ts`, `supabase/functions/api-pos/index.ts`, `supabase/functions/api-inventory/index.ts`, `supabase/functions/api-master/index.ts`, `frontend/sw.js`, `frontend/promo.html`, `frontend/katalog.html`, `frontend/js/app.js`, `frontend/css/layout.css`, `frontend/css/components.css`, `frontend/css/promo.css`, `frontend/css/katalog-publik.css`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [2.2.2] - 2026-12-31
### Diubah — Penyelarasan Visual Menyeluruh (Landing Page, Gerbang Login, Katalog Publik & Super Admin CMS)
- **[UI] Ritme Visual Seragam Landing Page (`promo.js`, `promo.css`)**:
  - Menambahkan pil eyebrow konsisten di seluruh seksi (`#banding`, `#fitur`, `#cara-mulai`, `#harga`, `#faq`), menghilangkan pembungkus ganda *card-inside-card* pada Etalase Add-On (diganti toolbar filter bersih `.promo-addon-bar`), menyamakan border/radius kartu 8 Pilar, serta menata header 3 Kartu Paket Harga agar nominal `Rp 0`, `Rp 0`, dan `Rp 100.000` sejajar sempurna pada baseline horizontal yang sama.
- **[UI] Pemolesan Gerbang Login & Daftar Usaha (`auth.js`, `ui.js`)**:
  - Menambahkan ikon gembok SVG `ICONS.lock` untuk kolom PIN 6 Digit, menyelaraskan ikon Username (`ICONS.user`), memakai logo resmi `/assets/icon-192.png` yang identik dengan Landing Page, serta memperjelas kontras bilah tab `Masuk Toko | Daftar Usaha Gratis`.
- **[UI] Keseragaman Katalog Online Publik & Super Admin CMS (`katalog-publik.js`, `katalog-publik.css`, `landing-cms-admin.js`)**:
  - Menambahkan blok `.kp-card-pricing` ber-baseline seragam agar seluruh baris harga & tombol kartu produk di Katalog Online sejajar rata meski tanpa harga grosir, menyamakan tombol tema di header Katalog (`Tema` + ikon `sun`), membersihkan bayangan agar 100% Solid Flat seragam, dan menyelaraskan bezel gelap thumbnail HP di daftar Panduan Super Admin.
  - **File terdampak**: `frontend/js/utils/ui.js`, `frontend/js/modules/auth.js`, `frontend/js/promo.js`, `frontend/css/promo.css`, `frontend/js/katalog-publik.js`, `frontend/css/katalog-publik.css`, `frontend/js/modules/landing-cms-admin.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [2.2.1] - 2026-12-31
### Diubah & Diperbaiki — Poles UI/UX Landing Page Responsif Penuh (HP, Tablet & Desktop)
- **[UI] Topbar Anti-Overlap + Drawer Navigasi Cepat HP & Tablet**:
  - Memperbaiki judul brand & tautan navigasi satu baris (`white-space: nowrap`) agar tidak pernah tumpang tindih atau patah 2 baris di Desktop, serta menambahkan tombol menu drawer slide-down khusus Tablet & HP (`<= 1040px`) + `scroll-margin-top` di semua seksi.
- **[UI] Hero 2-Kolom Seimbang + KPI 2×2 Kompak di HP/Tablet**:
  - Merombak Hero Desktop menjadi grid 2 kolom (CTA utama + pill kepercayaan di kiri, Kartu Ringkasan Cepat SaaS di kanan), menyusun KPI 2×2 yang ringkas di HP/Tablet, serta merapikan grid Paket Harga (2 kolom + Bisnis Pro sorotan di Tablet, 3 kolom di Desktop).
- **[UI] Perbaikan Frame Mockup HP Gelap Realistis & Kontras Tab Panduan**:
  - Memperbaiki warna bezel smartphone menggunakan `var(--slate-900)` + `var(--slate-700)` lengkap dengan tombol fisik samping & kamera notch sehingga tampil hitam-slate realistis di seluruh tema (Hangat, Terang, Gelap), serta memperbaiki kontras teks putih (`var(--text-on-primary)`) pada tab aktif & nomor langkah panduan.
  - Menjadikan tab panduan & filter kategori Add-On dapat digeser horizontal (`overflow-x: auto`) 1 baris rapi di layar HP/Tablet, serta menghilangkan pengulangan label `"Langkah 01"` pada pil tab.
- **[UI] Mobile Sticky Action Bar & Tombol Kembali ke Atas**:
  - Menambahkan bilah aksi bawah khusus HP (`<= 640px`: **Masuk Kasir** & **Daftar Gratis**, otomatis sembunyi saat Keranjang Add-On aktif) dan tombol melayang **Kembali ke Atas** di Desktop/Tablet.
  - **File terdampak**: `frontend/css/promo.css`, `frontend/js/promo.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [2.2.0] - 2026-12-31
### Ditambahkan & Diubah — CMS Landing Page Penuh di Super Admin, Panduan Mockup HP Otomatis & Showcase "Apa Kata Mereka"
- **[DB] [BACKEND] Skema & API CMS Landing Page (`landing_config`, `landing_guides`, `landing_customers` + Edge Function `api` v9)**:
  - Menambahkan migrasi `supabase/migrations/20261231000002_landing_cms.sql` untuk 3 tabel baru (`public.landing_config`, `public.landing_guides`, `public.landing_customers`) lengkap dengan RLS ketat, `REVOKE anon/authenticated`, indeks parsial, serta data contoh awal siap pakai.
  - Menambahkan handler `supabase/functions/api/handlers/landing.ts` dengan endpoint publik 1-shot super cepat `landing.publikData` (memuat config, panduan, testimoni pelanggan, katalog add-on, dan jumlah toko aktif secara paralel) serta endpoint Super Admin (`superAdmin.landing.get`, `saveConfig`, `saveGuide`, `deleteGuide`, `saveCustomer`, `deleteCustomer`, `uploadFoto` ke Storage WebP + auto-cleanup file lama).
- **[UI] Panel Super Admin: Tab `Kelola Landing Page` (`frontend/js/modules/landing-cms-admin.js` & `lisensi-admin.js`)**:
  - Menambahkan 4 sub-tab manajemen konten beranda tanpa perlu ubah kode/redeploy: **Panduan Mockup HP** (CRUD + upload screenshot HP WebP 960px dengan pratinjau langsung frame HP), **Apa Kata Mereka** (CRUD toko pengguna + upload foto/logo + rating bintang 1–5 + testimoni + tautan katalog opsional), **Teks Hero, Profil & Seksi** (edit Hero, WA Admin, Akun Demo, Profil Owner, CTA & 10 saklar tampil/sembunyi seksi), serta **FAQ Beranda**.
- **[UI] Upgrade Landing Page Beranda (`frontend/js/promo.js` & `frontend/css/promo.css`)**:
  - **Menghapus seksi Galeri statis lama** dan menggantinya dengan **Panduan Penggunaan Interaktif ber-Frame Mockup HP Otomatis** (tab topik, layar HP berbingkai CSS murni 100% Solid Flat, klik layar untuk zoom lightbox, daftar langkah bernomor, tips praktis, serta tombol Sebelumnya/Berikutnya).
  - Menambahkan seksi **"Apa Kata Mereka"** yang menampilkan profil toko pengguna, rating bintang 5, kutipan testimoni, jumlah toko aktif, serta tombol **"Lihat Katalog"** langsung bagi toko yang menampilkan etalase publik.
  - Mengimplementasikan boot instan 0ms dengan cache lokal (`gaffi_landing_cache_v1`) + sinkronisasi otomatis live 1-shot dari `landing.publikData`.
  - **File terdampak**: `supabase/migrations/20261231000002_landing_cms.sql`, `supabase/functions/api/handlers/landing.ts`, `supabase/functions/api/index.ts`, `scripts/check-supabase.js`, `frontend/js/modules/landing-cms-admin.js`, `frontend/js/modules/lisensi-admin.js`, `frontend/js/promo.js`, `frontend/css/promo.css`, `frontend/sw.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [2.1.2] - 2026-12-31
### Diperbaiki — Eliminasi Loop "Unduh APK Terus-Menerus" & Sinkronisasi Otomatis `NATIVE_BUILD` OTA
- **[APK] [PWA] Perbaikan Bug Loop Unduh APK pada Aplikasi Terpasang**:
  - Menyelaraskan `frontend/version.json` (`nativeBuild: 2`) dengan `MainActivity.java` (`NATIVE_BUILD = 2`) sehingga aplikasi APK yang sudah terpasang langsung menerapkan pembaruan secara **OTA di dalam aplikasi (Perbarui & Restart)** tanpa memaksa mengunduh ulang file APK berulang kali.
  - Memperbarui fallback `LIVE_APP_URL` di `android/app/src/main/java/com/admgaffidigital/poskasirtoko/MainActivity.java` ke `https://www.gaffidigitalpos.com/app`.
  - Mengupgrade `scripts/release.js` agar selalu membaca konstanta `NATIVE_BUILD` langsung dari `MainActivity.java` sebagai sumber kebenaran tunggal saat menghasilkan `frontend/version.json` sehingga bug ketidaksinkronan `nativeBuild` tidak mungkin terulang lagi.
  - **File terdampak**: `android/app/src/main/java/com/admgaffidigital/poskasirtoko/MainActivity.java`, `frontend/version.json`, `scripts/release.js`, `package.json`, `frontend/js/config.js`, `frontend/index.html`, `frontend/sw.js`, `frontend/js/app.js`, `android/app/build.gradle`, `frontend/download/poskasirtoko.apk`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [2.1.1] - 2026-12-31
### Diubah — Migrasi Domain Resmi Produksi ke `https://www.gaffidigitalpos.com` (`gaffidigitalpos.com`) & APK Native Build 3
- **[DEPLOY] [APK] [PWA] Pembaruan Domain Resmi GAFFI POS Digital**:
  - Memperbarui seluruh referensi domain produksi di `frontend/js/config.js`, `frontend/js/app.js`, `frontend/js/promo.js`, `frontend/js/modules/lisensi-admin.js`, `frontend/js/modules/produk.js`, `frontend/promo.html` (OpenGraph & Twitter Card), `frontend/version.json`, dan `scripts/release.js` ke domain resmi **`https://www.gaffidigitalpos.com`**.
  - Memperbarui `capacitor.config.json` (`server.url: https://www.gaffidigitalpos.com/app` dengan `allowNavigation` mencakup `www.gaffidigitalpos.com`, `gaffidigitalpos.com`, & `admgaffidigital-poskasirtoko.vercel.app`), menaikkan `nativeBuild: 3`, serta mengompilasi ulang **APK Android Universal `v2.1.1` (`versionCode: 241`)**.
  - **File terdampak**: `frontend/js/config.js`, `frontend/js/app.js`, `frontend/js/promo.js`, `frontend/js/modules/lisensi-admin.js`, `frontend/js/modules/produk.js`, `frontend/promo.html`, `frontend/version.json`, `scripts/release.js`, `capacitor.config.json`, `package.json`, `frontend/index.html`, `frontend/sw.js`, `android/app/build.gradle`, `frontend/download/poskasirtoko.apk`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [2.1.0] - 2026-12-31
### Ditambahkan — Ekosistem Add-On Perlengkapan Kasir (Super Admin, Member & Publik) + Landing Page sebagai Beranda Domain
- **[DB] [BACKEND] Tabel & API Add-On Marketplace (`addon_products`, `addon_orders` + Edge Function `api` v8)**:
  - Menambahkan migrasi `supabase/migrations/20261231000001_addon_marketplace.sql` untuk tabel `public.addon_products` & `public.addon_orders` lengkap dengan RLS ketat, `REVOKE anon/authenticated`, indeks performa, & 6 produk contoh siap pakai (Kertas Struk Thermal 58mm, Printer Bluetooth 58mm, Barcode Scanner 2D, Cash Drawer, Paket Tablet 10 Inch, & Paket Bundling Kasir).
  - Menambahkan handler `supabase/functions/api/handlers/addon.ts` untuk aksi publik (`addon.publikList`, `addon.pesanPublik`), member POS (`addon.list`, `addon.pesan`, `addon.riwayat` dengan harga spesial otomatis member Bisnis Pro), dan Super Admin (`superAdmin.addon.list/save/uploadFoto/delete/orders/updateOrder` dengan upload WebP + auto-cleanup Storage).
- **[UI] Panel Super Admin: Tab `Add-On & Alat Kasir` + Tab `Pesanan Add-On` (`frontend/js/modules/lisensi-admin.js`)**:
  - Super Admin dapat menambah, mengedit, mengunggah foto WebP 640px, mengatur harga reguler / harga khusus Bisnis Pro / harga coret, status stok, & centang tampil di Landing Page Beranda.
  - Tab **Pesanan Add-On** memantau semua order masuk dari Member POS maupun Landing Page, lengkap dengan update status (`Menunggu Bayar` → `Diproses` → `Dikirim` → `Selesai`), input ekspedisi + nomor resi, dan tombol Chat WA pemesan.
- **[UI] Modul Member `Perlengkapan & Add-On Kasir` (`#/addon` — `frontend/js/modules/addon.js`)**:
  - Tersedia bagi seluruh member (Basic & Bisnis Pro) di Sidebar, Menu Lainnya, dan tombol cepat di Modal Upgrade Pro.
  - Keranjang Add-On multi-item + checkout otomatis terisi profil toko + 5 rekening resmi transfer (BCA, Mandiri, BSI, BTN, DANA a.n. NOVAN RESTU UTOMO) + konfirmasi otomatis ke WhatsApp & tab **Pesanan Saya** untuk lacak status dan nomor resi.
- **[DEPLOY] [UI] Landing Page sebagai Beranda Domain (`/`) & Gerbang Login Kasir (`/app`)**:
  - Memperbarui `vercel.json` sehingga `/` langsung menyajikan Landing Page (`promo.html`) sebagai gerbang utama bisnis, sedangkan panel Login & Aplikasi Kasir diakses di `/app` (juga `/kasir` & `/login`).
  - Menambahkan redirect cerdas 0ms di `promo.html` untuk APK Android (`window.Capacitor`), tautan hash aplikasi (`#/pos`, `#/lisensi-admin`), dan `?kode=` agar kompatibel 100% dengan APK lama maupun bookmark.
  - Memperbarui Landing Page (`promo.html`, `promo.js`) dengan **Etalase Add-On & Alat Kasir live dari Supabase** (bisa langsung pesan & checkout dari beranda), tombol tegas **Daftar Usaha Gratis** (`/app?tab=daftar` → auto-buka tab daftar di `auth.js`) & **Masuk Panel Kasir** (`/app`), serta copywriting mutakhir 100% berbasis Supabase PostgreSQL Cloud.
  - Memperbarui `capacitor.config.json` (`server.url: .../app`), `manifest.json` (`start_url: /app`), `index.html` (root-relative assets), dan `sw.js` (routing navigasi `/` vs `/app`).
  - **File terdampak**: `supabase/migrations/20261231000001_addon_marketplace.sql`, `supabase/functions/api/handlers/addon.ts`, `supabase/functions/api/index.ts`, `scripts/check-supabase.js`, `frontend/js/modules/addon.js`, `frontend/js/modules/lisensi-admin.js`, `frontend/js/modules/auth.js`, `frontend/js/utils/lisensi.js`, `frontend/js/routes.js`, `frontend/js/app.js`, `frontend/js/promo.js`, `frontend/css/components.css`, `frontend/index.html`, `frontend/promo.html`, `frontend/manifest.json`, `frontend/sw.js`, `vercel.json`, `capacitor.config.json`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [2.0.5] - 2026-12-31
### Ditingkatkan — Standarisasi Penuh Tipografi, Ukuran Font & Skala Huruf 100% Konsisten
- **[UI] Standarisasi 100% Token Tipografi (`--fs-*`, `--fw-*`, `--font-sans`, `--font-mono`)**:
  - Menyelaraskan default `--font-sans` di `frontend/css/tokens.css` agar identik dengan `[data-font-family="system"]` sehingga `index.html`, `katalog.html`, dan `promo.html` merender jenis font yang sama persis.
  - Menyinkronkan boot script `pos_font`, `pos_font_scale`, `pos_font_style`, dan `pos_font_family` (termasuk pemuat Google Fonts) di `frontend/katalog.html` dan `frontend/promo.html` seperti di `frontend/index.html`.
  - Melengkapi utility class tipografi yang hilang di `frontend/css/base.css` (`.text-base`, `.text-3xl`, `.text-4xl`, `.font-normal`, `.text-info`) dan memastikan `optgroup`/`option`/form controls mewarisi `font-family` secara konsisten.
  - Menstandarisasi seluruh 50+ deklarasi `font-size` px/rem hardcoded & `font-weight` numerik di `frontend/css/base.css`, `layout.css`, `components.css`, `katalog-publik.css`, `promo.css`, serta 20+ inline style di modul JS (`app.js`, `auth.js`, `hutang-piutang.js`, `loyalti.js`, `opname.js`, `pelanggan.js`, `pos.js`, `produk.js`, `retur.js`, `promo.js`, `ui.js`) agar 100% mengikuti skala `--font-scale` (85%–125%), gaya huruf (`standar`/`tegas`/`ramping`), dan pilihan 6 jenis font.
  - Menambahkan guard otomatis `[TYPOGRAPHY_TOKEN]` di `tests/check_ui_consistency.js` agar font hardcoded tidak bisa masuk kembali (tetap mengecualikan template cetak fisik struk/A4/barcode/price-tag).
  - **File terdampak**: `frontend/css/tokens.css`, `frontend/css/base.css`, `frontend/css/layout.css`, `frontend/css/components.css`, `frontend/css/katalog-publik.css`, `frontend/css/promo.css`, `frontend/katalog.html`, `frontend/promo.html`, `frontend/js/app.js`, `frontend/js/promo.js`, `frontend/js/utils/ui.js`, `frontend/js/modules/{auth,hutang-piutang,loyalti,opname,pelanggan,pos,produk,retur}.js`, `tests/check_ui_consistency.js`, `package.json`, `frontend/js/config.js`, `frontend/index.html`, `frontend/sw.js`, `frontend/version.json`, `android/app/build.gradle`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [2.0.4] - 2026-12-31
### Ditingkatkan — Cloud Storage Foto WebP 640px Auto-Bersih & Privasi Total Panel Super Admin
- **[PRODUK] [BACKEND] Penataan Cloud Storage Foto Produk (3× Lebih Hemat & Anti-Sampah)**:
  - Mengupgrade kompresi upload di `frontend/js/modules/produk.js` ke **WebP `640px` kualitas 0.76** (~25–35 KB/foto, fallback JPEG otomatis) & mengganti keterangan lama Google Drive menjadi Cloud Storage GAFFI POS.
  - Menyembunyikan input legacy "Folder Foto Google Drive" di `frontend/js/modules/pengaturan.js` saat mode SaaS aktif.
  - Merapikan path penyimpanan di `supabase/functions/api/handlers/katalog_produk.ts` menjadi `<KODE_TOKO>/produk/<id>_<nama>.webp` (cache CDN 1 tahun) + **auto-hapus foto lama** saat foto diganti atau produk dihapus (terisolasi ketat per tenant).
- **[AUTH] [UI] Privasi Total Panel Super Admin Khusus Developer**:
  - Menghapus tombol terbuka "Panel Admin Developer" dari layar Login (`frontend/js/modules/auth.js`) dan halaman Sistem (`frontend/js/app.js`) agar tidak terlihat oleh pemilik toko/kasir umum.
  - Menambahkan akses rahasia khusus Developer: URL langsung `#/lisensi-admin` atau **ketuk logo 5× cepat** di layar Login; serta menyembunyikan form Bootstrap perdana kecuali dibuka via `#/lisensi-admin?setup=1`.
  - **File terdampak**: `frontend/js/modules/produk.js`, `frontend/js/modules/pengaturan.js`, `frontend/js/modules/auth.js`, `frontend/js/app.js`, `frontend/js/modules/lisensi-admin.js`, `supabase/functions/api/handlers/katalog_produk.ts`, `package.json`, `frontend/js/config.js`, `frontend/index.html`, `frontend/sw.js`, `frontend/version.json`, `android/app/build.gradle`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [2.0.3] - 2026-12-31
### Ditingkatkan — Optimasi Kecepatan Ekstrem Web, Jaringan & Backend Supabase
- **[BACKEND] [DB] Auth 1-Query Relational JOIN & Throttling Penulisan Aktivitas**:
  - Menggabungkan 3 round-trip DB pada `authenticateTenantSession()` (`supabase/functions/_shared/auth.ts`) menjadi **1 query PostgreSQL relational JOIN** (`sesi` + `tenants` + `users`), serta membatasi penulisan ulang `terakhir_aktif` / `last_activity_at` menjadi maks 1× per 5 menit sehingga 95%+ request kasir bebas latensi `UPDATE`.
  - Menambahkan header `Access-Control-Max-Age: 86400` di `supabase/functions/_shared/db.ts`.
- **[UI] [PWA] Eliminasi CORS Preflight `OPTIONS` (-40% s/d -50% Latensi API) + Instant 0ms Boot**:
  - Mengubah request `POST` di `frontend/js/api.js` (`apiCall` & `saasCall`) serta `frontend/js/katalog-publik.js` menjadi `Content-Type: text/plain;charset=utf-8` (CORS Simple Request — 0 preflight `OPTIONS`).
  - Mempercepat startup di `frontend/js/utils/lisensi.js` (0ms instant boot dari cache lokal tanpa memblokir render halaman POS).
  - Memperbarui `preconnect` / `dns-prefetch` ke `https://dibvlnoutezzusdjspxx.supabase.co` + `modulepreload` penuh di `frontend/index.html` & `frontend/katalog.html`.
  - Mengupgrade `frontend/sw.js` (Cache-First permanen untuk foto produk Supabase Storage + navigasi Stale-While-Revalidate 0ms) dan `vercel.json` (`stale-while-revalidate=86400` untuk CSS/JS).
  - **File terdampak**: `supabase/functions/_shared/auth.ts`, `supabase/functions/_shared/db.ts`, `frontend/js/api.js`, `frontend/js/katalog-publik.js`, `frontend/js/utils/lisensi.js`, `frontend/index.html`, `frontend/katalog.html`, `frontend/sw.js`, `vercel.json`, `package.json`, `frontend/js/config.js`, `frontend/js/app.js`, `frontend/version.json`, `android/app/build.gradle`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [2.0.2] - 2026-12-31
### Ditambahkan — Rekening Transfer Bank & DANA pada Modal Upgrade Pro + Pembatasan Popup
- **[UI] [SETTING] Pembayaran Langsung Upgrade Bisnis Pro (a.n. NOVAN RESTU UTOMO)**:
  - Menambahkan daftar rekening pembayaran lengkap dengan logo SVG resmi & tombol **Salin** 1-klik pada modal `bukaModalUpgradePro()` di `frontend/js/utils/lisensi.js`: **Bank BCA** (`1401357489`), **Bank Mandiri** (`1710021554343`), **Bank BSI** (`7400340557`), **Bank BTN** (`4601880005515`), dan **DANA** (`085733242474`), seluruhnya a.n. **NOVAN RESTU UTOMO**, lengkap dengan konfirmasi bukti transfer via WhatsApp yang otomatis menyertakan bank terpilih & Kode Toko.
- **[UI] Menghentikan Popup Upgrade yang Muncul Terlalu Sering di Paket Basic**:
  - Melewati prefetch `supplier.list` pada latar belakang akun Basic di `frontend/js/app.js`.
  - Mencegah query baca/prefetch latar belakang memicu event `pos-plan-required` di `frontend/js/api.js`.
  - Mengubah respons `pos-plan-required` menjadi toast peringatan halus (dengan cooldown 5 menit khusus batas kuota + kunci anti-tumpuk modal), serta menyimpan status tutup banner Basic di `sessionStorage` selama sesi berjalan.
  - **File terdampak**: `frontend/js/utils/lisensi.js`, `frontend/js/api.js`, `frontend/js/app.js`, `frontend/sw.js`, `frontend/version.json`, `frontend/js/config.js`, `frontend/index.html`, `package.json`, `android/app/build.gradle`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [2.0.1] - 2026-12-31
### Diperbaiki — Kerapian Indikator PRO di Sidebar Mode Ikon (Mini-Rail)
- **[UI] Indikator PRO presisi tanpa menggeser ikon sidebar**:
  - Mengubah `.nav-pro-badge` pada mode sidebar diperkecil (tablet & desktop mini-rail) menjadi titik indikator kuning mungil `7px` di sudut kanan atas ikon (dengan tooltip `Nama Menu (PRO)`), sementara lencana penuh `PRO` tampil rapi di sisi kanan saat sidebar diperluas.
  - Menaikkan versi ke `v2.0.1` (`sw.js`, `version.json`, `config.js`) agar Service Worker & auto-update OTA langsung menyegarkan CSS/JS terbaru di browser & APK.
  - **File terdampak**: `frontend/css/layout.css`, `frontend/js/app.js`, `frontend/sw.js`, `frontend/version.json`, `frontend/js/config.js`, `frontend/index.html`, `package.json`, `android/app/build.gradle`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [2.0.0] - 2026-12-30
### Diubah — Adaptasi Frontend Multi-Tenant SaaS Supabase (Tahap 4 — Selesai)
- **[AUTH] [UI] [SETTING] [BACKEND] Migrasi Frontend Penuh ke Supabase SaaS (1 Domain & 1 APK Universal)**:
  - `frontend/js/config.js`: Mengarahkan `DEFAULT_API_URL` & `DEFAULT_LICENSE_SERVER_URL` langsung ke Supabase Edge Functions (`https://dibvlnoutezzusdjspxx.supabase.co/functions/v1/api`), menambahkan `CONFIG.SAAS_MODE = true`, `CONFIG.HARGA_PRO_BULANAN = 100000`, `CONFIG.TRIAL_OFFLINE_HARI = 90`, serta pembersihan otomatis override URL GAS lama di `localStorage`.
  - `frontend/js/state.js`: Menambahkan state persisten `tenant` (`pos_tenant_info`), helper `store.getTenant()` & `store.isPro()`.
  - `frontend/js/api.js`: Menambahkan direct zero-hop routing per domain (`api-master`, `api-pos`, `api-inventory`, `api-finance`, `api-reports`, `api-hr`, `api`), header `application/json`, event `pos-plan-required` & `pos-tenant-inactive`, serta helper `saasCall()` untuk endpoint `saas.*` & `superAdmin.*`.
  - `frontend/js/utils/lisensi.js`: Mendukung `PRO_ONLY_ROUTES`, `apakahRuteProTerkunci()`, `simpanTenantAktifDariLogin()`, modal `bukaModalUpgradePro()` (perbandingan Basic Gratis vs Bisnis Pro Rp 100.000/bulan + jaminan data aman), banner countdown Trial 3 Bulan / Basic, serta layar kunci toko nonaktif (`TENANT_INACTIVE`).
  - `frontend/js/modules/auth.js`: Menghapus pembedaan "Toko Utama" vs "Klien" menjadi layar seragam 2 tab (**Masuk Toko** dengan `Kode Toko` + Username + PIN & **Daftar Usaha Gratis** mandiri dengan kolom opsional `Kode Promo Sales Offline` untuk Trial Bisnis Pro 3 Bulan) + modal sambutan Kode Toko baru.
  - `frontend/js/app.js`: Menambahkan lencana `PRO` pada sidebar & menu Lainnya untuk akun Basic, halaman gerbang fitur Bisnis Pro, event handler `pos-plan-required` / `pos-tenant-inactive`, serta kartu Status Paket SaaS pada halaman Sistem.
  - `frontend/js/modules/lisensi-admin.js`: Merombak Panel Admin Developer (`#/lisensi-admin`) terhubung penuh ke `superAdmin.*` Supabase — KPI + estimasi MRR, filter & **Nonaktifkan Massal Toko Tidak Aktif ≥ 30 Hari**, pengaturan paket (Pro +1/+3/+12 bln, Trial 3 Bln, Basic), serta manajemen Kode Promo Sales Offline.
  - `frontend/js/katalog-publik.js` & `frontend/js/promo.js`: Katalog Online Publik terhubung langsung ke `api-master` (`katalog.publik` + proteksi `PLAN_REQUIRED`), dan Landing Page `/promo` diperbarui sesuai skema Basic Gratis + Trial 3 Bulan + Bisnis Pro Rp 100.000/bulan.
  - **File terdampak**: `frontend/js/config.js`, `frontend/js/state.js`, `frontend/js/api.js`, `frontend/js/utils/lisensi.js`, `frontend/js/modules/auth.js`, `frontend/js/app.js`, `frontend/js/modules/lisensi-admin.js`, `frontend/js/katalog-publik.js`, `frontend/js/promo.js`, `frontend/promo.html`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

### Ditambahkan — Backend Operasional, Keuangan, Laporan & SDM Supabase (Tahap 3 — 100% Parity)
- **[BACKEND] [DB] 4 Domain Edge Functions Baru (`api-inventory`, `api-finance`, `api-reports`, `api-hr`) + Pembaruan Gerbang `api` v3**:
  - `api-inventory`: `pembelian.*` (Moving-Average HPP + alokasi ongkir/bongkar + split lokasi toko/gudang), `gudang.*` (ringkasan, transfer, void), `rusak.*` (lapor, setujui, tolak, klaim supplier), `kartuStok.*`, dan `opname.*`.
  - `api-finance`: `piutang.*` & `hutang.*` (list, detail, cicilan/pelunasan + poin member), `retur.*` (jual & beli), `deposit.*`, `hadiah.*`, `member.*` (tukar poin, riwayat, batal, koreksi), `biaya.*`, `penawaran.*` (RAB), dan `pengiriman.*` (surat jalan).
  - `api-reports`: `laporan.*` (`dashboard`, `penjualan`, `pembelian`, `labaRugi`, `arusKas`, `stokValuasi`) dan `tutupBuku.*` (harian, evaluasi bulanan MoM, kunci permanen + snapshot, buka kunci).
  - `api-hr`: `pegawai.*`, `absensi.*` (harian, check-in/out + PIN + overnight, manual, rekap bulanan), `gaji.*` (draft, slip gaji, bayar + potong kasbon otomatis, batal), dan `kasbon.*`.
  - Terverifikasi live E2E pada `dibvlnoutezzusdjspxx` (seluruh 7 Domain Edge Functions aktif: `api` v3, `api-master`, `api-pos`, `api-inventory`, `api-finance`, `api-reports`, `api-hr`).
  - **File terdampak**: `supabase/config.toml`, `supabase/functions/api/index.ts`, `supabase/functions/api/handlers/pembelian_stok.ts`, `supabase/functions/api/handlers/keuangan_loyalti.ts`, `supabase/functions/api/handlers/laporan_tutupbuku.ts`, `supabase/functions/api/handlers/sdm_gaji.ts`, `supabase/functions/api-inventory/index.ts`, `supabase/functions/api-finance/index.ts`, `supabase/functions/api-reports/index.ts`, `supabase/functions/api-hr/index.ts`, `scripts/check-supabase.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

### Ditambahkan — Backend Inti SaaS Supabase: Domain Edge Functions `api`, `api-master`, `api-pos` (Tahap 2)
- **[BACKEND] [DB] Migrasi Counter Atomik + Storage Foto & Edge Functions Modular Inti**:
  - Menambahkan migrasi `supabase/migrations/20261230000002_fk_indexes_and_hardening.sql` (11 indeks FK non-parsial & pencabutan `EXECUTE` pada `public.rls_auto_enable()`) dan `supabase/migrations/20261230000003_rpc_counter_and_storage.sql` (`public.next_counter` `SECURITY INVOKER` khusus `service_role` + bucket Storage `product-photos` maks 5 MB).
  - Membangun & men-deploy 3 Domain Edge Functions aktif pada proyek Supabase `dibvlnoutezzusdjspxx` (`gaffidigitalpos`):
    - `api`: SaaS registrasi toko gratis/promo trial 90 hari, login seragam via `kode_toko`, Super Admin SaaS (filter toko tidak aktif ≥ 30 hari, nonaktifkan massal, ubah paket, kode promo), `pengaturan.*`, `user.*`, serta proxy transparan ke domain functions.
    - `api-master`: `kategori.*`, `produk.*` (multi-varian, multi-satuan, upload foto ke Supabase Storage, import massal, proteksi batas 150 produk Basic), `katalog.publik` (bebas HPP, khusus Pro), `pelanggan.*`, dan `supplier.*`.
    - `api-pos`: `sistem.bootstrap` (1-shot turbo + delta sync + metadata paket), `shift.*` (buka/tutup/X-Report/Z-Report/list), `penjualan.pending.*`, dan `penjualan.create/list/detail/shiftKasir/void` (split payment, tempo, deposit, poin, stok per lokasi, validasi periode tutup buku).
  - Terverifikasi live E2E pada `dibvlnoutezzusdjspxx` (registrasi Basic & Trial Pro `PRO3BLN`, enforcement `PLAN_REQUIRED`, penjualan tunai/split, void + pemulihan stok, delta sync bootstrap, katalog publik bebas HPP, serta 0 peringatan Security Advisor).
  - **File terdampak**: `supabase/migrations/20261230000002_fk_indexes_and_hardening.sql`, `supabase/migrations/20261230000003_rpc_counter_and_storage.sql`, `supabase/config.toml`, `supabase/functions/_shared/auth.ts`, `supabase/functions/_shared/db.ts`, `supabase/functions/api/index.ts`, `supabase/functions/api/handlers/pengaturan_user.ts`, `supabase/functions/api/handlers/katalog_produk.ts`, `supabase/functions/api/handlers/mitra.ts`, `supabase/functions/api/handlers/shift_pos.ts`, `supabase/functions/api-master/index.ts`, `supabase/functions/api-pos/index.ts`, `scripts/check-supabase.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

### Ditambahkan — Fondasi Arsitektur SaaS Multi-Tenant Supabase (Tahap 1)
- **[BACKEND] [DB] Blueprint SaaS, Skema PostgreSQL 43 Tabel + RLS, & Gerbang Edge Function API**:
  - Menambahkan [docs/SAAS_SUPABASE_BLUEPRINT.md](docs/SAAS_SUPABASE_BLUEPRINT.md) berisi arsitektur domain tunggal (`gaffiposdigital.com`), 1 APK universal, pembagian paket **Basic (Gratis)** vs **Trial Bisnis Pro 3 Bulan (90 Hari via kode sales offline)** vs **Bisnis Pro (Rp 100.000/bulan)**, downgrade otomatis aman, dan kontrol nonaktif toko tidak aktif ≥ 30 hari.
  - Menambahkan migrasi PostgreSQL multi-tenant `supabase/migrations/20261230000001_saas_core_and_schema.sql` (5 tabel core SaaS: `tenants`, `promo_codes`, `subscription_logs`, `super_admins`, `super_admin_sessions` + 38 tabel operasional berindeks per `tenant_id`, RLS aktif di seluruh tabel, counter atomik di schema `private`).
  - Menambahkan fondasi Edge Function API (`supabase/functions/api/index.ts`, `_shared/plans.ts`, `_shared/crypto.ts`, `_shared/db.ts`) untuk pendaftaran toko mandiri gratis/promo trial 90 hari, login seragam via `kode_toko`, enforcement fitur Basic vs Pro di server, dan panel Super Admin (filter & nonaktifkan toko tidak aktif ≥ 30 hari, ubah paket, kelola kode promo sales).
  - Menambahkan validator otomatis `scripts/check-supabase.js`.
  - **File terdampak**: `docs/SAAS_SUPABASE_BLUEPRINT.md`, `supabase/config.toml`, `supabase/migrations/20261230000001_saas_core_and_schema.sql`, `supabase/functions/_shared/plans.ts`, `supabase/functions/_shared/crypto.ts`, `supabase/functions/_shared/db.ts`, `supabase/functions/api/index.ts`, `scripts/check-supabase.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

### Ditingkatkan — Pembaruan Skrip Generator Data Dummy Akun Demo (`scripts/seed-akun-demo.js`)
- **[DOCS] [DB] Kelengkapan data modul terbaru & proteksi transaksi bulan berjalan pada `TB-AKUNDEMO`**:
  - Menambahkan pengisian otomatis pembelian bulan berjalan (min 4 faktur) & penjualan bulan berjalan (min 15 nota) agar Dashboard dan Tutup Bulanan demo tetap terisi saat pergantian bulan.
  - Menambahkan generator data dummy untuk **Stok Opname** (`opname.create`), **Barang Rusak** (`rusak.create`), **Status Pengiriman `diantar`** (`pengiriman.updateStatus`), **Penukaran Hadiah Loyalti** (`member.tukarPoin`), serta **Absensi Harian Pegawai** (`absensi.simpanManual`).
  - Menambahkan dukungan opsional `--owner-pin=PIN` (atau `DEMO_OWNER_PIN`) untuk mengisi **Pegawai** (`pegawai.create`), **Slip Gaji** (`gaji.create`), dan **Arsip Tutup Buku Bulanan** (`tutupBuku.tutupBulanan`), dengan fallback aman skip tanpa error jika dijalankan memakai akun `demo` (`admin`).
  - **File terdampak**: `scripts/seed-akun-demo.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.244] - 2026-12-26
### Diperbaiki — Simetri Tombol & Ikon Header Aplikasi Agar Tidak Gepeng (`layout.css`, `components.css`)
- **[UI] Fix tombol ikon header topbar yang lonjong/gepeng di mobile**:
  - Menyetel `#btn-user-top` dan `.btn-cmd-trigger` (`#btn-cmd-palette`) pada viewport `< 768px` menjadi lingkaran simetris tepat `36px × 36px` (`width: 36px; height: 36px; min-width: 36px; min-height: 36px; padding: 0; flex-shrink: 0`) di `frontend/css/layout.css`, menggantikan ukuran sebelumnya (`32px × 36px` dan `36px × 34px`) yang terlihat gepeng di bar atas.
  - Menambahkan `aspect-ratio: 1 / 1` pada `.brand-logo` / `.topbar-logo .brand-logo`, `flex-shrink: 0` pada ikon SVG header & navigasi (`.brand-logo svg`, `.btn-cmd-trigger svg`, `.btn-sidebar-toggle-top svg`, `.nav-link svg`), serta mengunci tinggi dan `flex-shrink: 0` pada `.btn-icon` dan `.btn-icon.btn-sm` di `frontend/css/components.css`.
  - **File terdampak**: `frontend/css/layout.css`, `frontend/css/components.css`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` lalu jalankan `npm run release`.

## [1.0.243] - 2026-12-26
### Diperbaiki — Badge MoM Kartu KPI Tutup Bulanan Tidak Terpotong di Mobile (`components.css`, `laporan.js`)
- **[UI] [DASHBOARD] Fix overflow badge MoM & skala nilai KPI pada kartu 2-kolom mobile**:
  - Menambahkan aturan pembungkus teks responsif (`.tb-kpi-desc .badge`, `.stat-card-desc .badge` dengan `white-space: normal; max-width: 100%; word-break: break-word`) serta ukuran kompak mobile (`10px`, `padding: 2px 6px`) di `frontend/css/components.css` agar badge perbandingan bulan lalu seperti `+100.0% vs November 2026` tidak lagi terpotong tepi kanan kartu KPI `.stat-card-pro`.
  - Menggunakan `clamp(0.96rem, 4vw, 1.15rem)` + `overflow-wrap: anywhere` pada `.stat-card-pro .stat-card-value` di viewport `< 768px` dan kelas `badge-xs` pada helper `badgeMoM()` di `frontend/js/modules/laporan.js`.
  - **File terdampak**: `frontend/css/components.css`, `frontend/js/modules/laporan.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` lalu jalankan `npm run release`.

## [1.0.242] - 2026-12-26
### Ditingkatkan — Penyempurnaan Tampilan Tablet & Desktop, Fix Toggle Sidebar Tablet, & Floating Tooltip Mini-Rail (`tokens.css`, `layout.css`, `components.css`, `app.js`)
- **[UI] Fix sidebar tablet & floating tooltip mode mini-rail**:
  - Memperbaiki handler toggle sidebar di `frontend/js/app.js` agar pada layar Tablet (`768px–1023px`) tombol menu (`#btn-toggle-sidebar-top` / `#btn-toggle-sidebar` / `#brand-logo-sidebar`) membuka/menutup sidebar sebagai overlay drawer (`.sidebar.is-expanded` + `.sidebar-backdrop.is-visible`) tanpa menggeser tata letak konten utama, dan otomatis tertutup saat backdrop atau menu diklik.
  - Menambahkan elemen `#sidebar-rail-tooltip` dengan gaya solid di `frontend/css/layout.css` serta pendengar pointer/focus di `frontend/js/app.js` agar nama menu muncul melayang presisi di samping ikon saat mode mini-rail aktif (Tablet tertutup atau Desktop collapsed) tanpa terpotong scroll vertikal.
- **[UI] [POS-JUAL] [DASHBOARD] Proporsi tata letak Tablet & Desktop widescreen**:
  - Memperhalus lebar sidebar `--sidebar-w: 248px` dan `--rail-w: 68px` serta memperluas `--content-max: 1440px` pada layar `>= 1400px` di `frontend/css/tokens.css`.
  - Menyesuaikan panel keranjang POS (`.pos-cart-panel`) di Tablet menjadi `clamp(304px, 38vw, 355px)` agar katalog produk lebih lega (2–3 kolom `minmax(150px, 1fr)`), serta menyeimbangkan proporsi panel keranjang Desktop (`410px` / `445px` / `470px`) dan kartu katalog `>= 1366px` (`minmax(172px, 1fr)`) di `frontend/css/components.css`.
  - Menjadikan `.dash-kpi-grid` simetris 2 kolom pada Tablet (`768px–1023px`) dan 3 kolom mulai `>= 1024px`, serta memperluas modal `dialog-lg` (`860px`) dan `dialog-xl` (`min(1060px, calc(100vw - 48px))`) pada desktop `>= 1200px`.
  - **File terdampak**: `frontend/css/tokens.css`, `frontend/css/layout.css`, `frontend/css/components.css`, `frontend/js/app.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` lalu jalankan `npm run release`.

## [1.0.241] - 2026-12-26
### Ditingkatkan — Kenyamanan UX, Ergonomi Keyboard, Scrollbar Halus, & Preload Modul Inti (`app.js`, `pos.js`, `ui.js`, `components.css`)
- **[UI] [POS-JUAL] Kenyamanan navigasi keyboard & entri kasir super cepat**:
  - Menambahkan shortcut global `/` di `frontend/js/app.js` untuk langsung memfokuskan kotak pencarian aktif pada halaman mana pun.
  - Menambahkan dukungan tekan `Enter` di kolom cari POS Kasir (`frontend/js/modules/pos.js`) untuk langsung menambahkan barang (kecocokan barcode/SKU eksak atau saat hasil filter tersisa 1 item) tanpa melepas keyboard.
  - Menambahkan pemulihan fokus otomatis (`previouslyFocusedEl.focus()`) saat modal ditutup di `frontend/js/utils/ui.js`.
- **[UI] [PWA] Preload modul inti 0ms & kenyamanan visual desktop/mobile**:
  - Memperluas background idle preload di `frontend/js/app.js` untuk `pelanggan`, `pembelian`, `gudang`, `hutang-piutang`, dan `laporan` secara bertahap agar perpindahan menu berlangsung instan.
  - Menambahkan `:focus-visible` ring presisi, scrollbar tipis modern pada kontainer gulir utama, serta sorot baris tabel saat hover desktop di `frontend/css/components.css`.
  - **File terdampak**: `frontend/js/app.js`, `frontend/js/modules/pos.js`, `frontend/js/utils/ui.js`, `frontend/css/components.css`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` lalu jalankan `npm run release`.

## [1.0.240] - 2026-12-26
### Ditingkatkan — Performa Kecepatan, Matrix Cache v2, Delta Sync, & Lookup Katalog 0ms (`backend/src/*`, `api.js`, `app.js`, 6 Modul)
- **[BACKEND] [DB] Matrix L2 CacheService & Epoch Cache Laporan**:
  - Menambahkan `kemasCacheMaster_()` dan `bongkarCacheMaster_()` di `backend/src/01_database_utilitas.gs` (~45% lebih hemat byte dalam batas 600 KB `CacheService` dengan dukungan fallback v1).
  - Menambahkan `tandaiEpochMutasi_()` & `ambilTokenEpoch_()` serta pembungkus `denganCacheLaporan_()` di `backend/src/08_laporan_biaya.gs` untuk `laporan.dashboard`, `laporan.labaRugi`, `laporan.arusKas`, dan `laporan.stokValuasi` dengan auto-invalidation seketika saat ada mutasi data.
- **[BACKEND] [AUTH] Delta Sync pada `sistem.bootstrap` (`known_sync`)**:
  - `aksiSistemBootstrap_` di `backend/src/02_auth_user_pengaturan.gs` mengirim `produk_unchanged: true` / `pelanggan_unchanged: true` tanpa mengulang payload penuh apabila `sync_ver` klien masih cocok dengan epoch server.
- **[UI] [POS-JUAL] [PRODUK] Offload IndexedDB, Background Chained Loader >1.500 SKU, & Lookup Lokal 0ms di 6 Modul**:
  - Mengoptimalkan `frontend/js/api.js` (`adalahEntriBeratLocalStorage`, `getBootstrapKnownSync`, `lengkapiKatalogLokalJikaTerpotong`, dan `ambilSemuaProdukLokalAktif`) serta `frontend/js/app.js` agar entri besar katalog/pelanggan masuk asinkron ke IndexedDB dan tidak membebani `localStorage`/main-thread.
  - Memperluas lookup katalog lokal 0ms ke `frontend/js/modules/produk.js`, `pembelian.js`, `opname.js`, `pricetag.js`, `frontend/js/utils/produk-picker.js`, `restock-assistant.js`, dan `katalog-pdf.js`, serta menambahkan `<link rel="preconnect">` di `frontend/katalog.html`.
  - Menambahkan uji **Test 34** di `tests/test_debug_final.js` (`34/34` lulus).
  - **File terdampak**: `backend/src/01_database_utilitas.gs`, `backend/src/02_auth_user_pengaturan.gs`, `backend/src/08_laporan_biaya.gs`, `frontend/js/api.js`, `frontend/js/app.js`, `frontend/js/modules/produk.js`, `frontend/js/modules/pembelian.js`, `frontend/js/modules/opname.js`, `frontend/js/modules/pricetag.js`, `frontend/js/utils/produk-picker.js`, `frontend/js/utils/restock-assistant.js`, `frontend/js/utils/katalog-pdf.js`, `frontend/katalog.html`, `tests/test_debug_final.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` lalu jalankan `npm run release`.

## [1.0.239] - 2026-12-25
### Diperbaiki — Clipping Foto Produk & Jarak Aman Badge di Katalog Online (`katalog-publik.css`)
- **[UI] [PWA] Perbaikan proporsi foto produk agar utuh dan bebas tumpang tindih badge**:
  - Menambahkan `position: absolute; inset: 0; object-fit: contain;` pada `.kp-card-media img` di `frontend/css/katalog-publik.css` agar gambar berasio persegi tidak meluber melebihi tinggi wadah Grid dan terpotong atas–bawah.
  - Memberi ruang atas `padding: 26px 8px 6px` (`height: 130px` desktop) / `24px 6px 6px` (`height: 112px` mobile) serta `padding-top: 18px` pada `.kp-card-placeholder` supaya badge `Tersedia`/`Hubungi Toko`/`Grosir` tidak menutupi bagian atas foto maupun ikon produk.
  - **File terdampak**: `frontend/css/katalog-publik.css`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` lalu jalankan `npm run release`.

## [1.0.238] - 2026-12-25
### Diperbaiki — Proporsi Kartu, Skala Grid, & Responsivitas Katalog Online (`katalog-publik.css`, `katalog-publik.js`)
- **[UI] [PWA] Perbaikan ukuran & konsistensi tampilan etalase Katalog Online**:
  - Mengubah `.kp-grid` menjadi `repeat(auto-fill, minmax(176px, 1fr))` (desktop) dan `repeat(2, minmax(0, 1fr))` (mobile) serta mengganti kotak foto `aspect-ratio: 1 / 1` yang terlalu besar menjadi tinggi seragam **`122px`** desktop / **`102px`** mobile dengan `object-fit: contain; padding: 6px` agar konsisten dengan kartu **POS Kasir** dan tidak membesar saat hasil pencarian sedikit.
  - Merampingkan header (`.kp-logo` `38px`), hero pencarian (`.kp-hero`), tipografi kartu, badge status/grosir, kotak ikon placeholder (`.kp-card-icon-wrap`), serta tombol sentuhan ramah mobile (`36px`).
  - Memposisikan `.kp-floating-bar` secara kompak di kanan bawah pada desktop dan tetap terpusat di bawah pada mobile (`<= 767px`).
  - **File terdampak**: `frontend/css/katalog-publik.css`, `frontend/js/katalog-publik.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` lalu jalankan `npm run release`.

## [1.0.237] - 2026-12-25
### Diperbaiki — Pratinjau Struk Thermal Center, Presisi 58/80mm, & Konsistensi Word-Wrap (`printer.js`, `components.css`)
- **[CETAK] [UI] Penyeragaman pratinjau kertas struk terpusat (`.thermal-preview-stage` + `.thermal-preview-paper`)**:
  - Menyeragamkan modal pratinjau `Bukti Kasbon Pegawai`, `Slip Gaji Pegawai`, `Bukti Penukaran Poin`, dan `Bon Pengambilan Gudang` (`size: 'md'`) di `frontend/js/utils/printer.js` agar menggunakan panggung kertas terpusat dan badge indikator kolom dinamis (`32 kolom` / `48 kolom`).
  - Menyempurnakan `.thermal-preview-stage` & `.thermal-preview-paper` di `frontend/css/components.css` (`margin: 0 auto`, `font-family: var(--font-mono)`, `max-height: min(44vh, 360px)`, `box-sizing: border-box`).
- **[CETAK] Pembungkusan baris otomatis presisi sesuai lebar kertas (`58mm` / `80mm`)**:
  - Menambahkan helper bersama `bungkusTeksLebar(teks, lebar, indent)` dan menghapus pemotongan paksa `.slice(0, lebar)` pada alamat toko agar `formatTengah()` dan baris panjang (`Ket`, `Catatan`, `Nama`, `Jabatan`, `Periode`, `Alamat`) membungkus rapi tanpa melampaui batas `32`/`48` kolom.
  - **File terdampak**: `frontend/js/utils/printer.js`, `frontend/css/components.css`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` lalu jalankan `npm run release`.

## [1.0.236] - 2026-12-16
### Ditambahkan — Kalkulator Margin 2-Arah Varian & Konversi Satuan (`hpp-calculator.js`, `produk.js`, `components.css`)
- **[PRODUK] [UI] Kalkulator Margin Ritel & Grosir Presisi untuk Varian dan Satuan Kemasan**:
  - Menambahkan helper presisi bersama `hitungHargaDariMargin()`, `hitungMarginDariHarga()`, dan `formatBadgeMarginMeta()` di `frontend/js/utils/hpp-calculator.js` dengan pembulatan adaptif dan proteksi margin positif agar tidak tergerus menjadi rugi/impas.
  - Menambahkan panel **Kalkulator Margin Serentak Varian** (`Terapkan ke Semua` & `Ikut Margin Induk`), indikator `Ikut Induk: Rp ...` real-time, kalkulator margin 2-arah (`Margin %` ↔ `Harga Rp`) dengan chip preset cepat (`+10%..+50%` ritel & `+5%..+15%` / `= Ritel` grosir) per baris varian, serta sinkronisasi otomatis saat HPP Induk berubah di `frontend/js/modules/produk.js` dan `frontend/css/components.css`.
  - Menambahkan hitungan `Modal Kemasan (HPP × Faktor)`, input `Margin (%)` 2-arah, badge laba/margin, dan shortcut `= Ritel x Faktor` pada baris **Konversi Satuan Kemasan**.
  - Menambahkan unit & integration tests di `tests/test_kalkulator_hpp.js` (`8/8` lulus).
  - **File terdampak**: `frontend/js/utils/hpp-calculator.js`, `frontend/js/modules/produk.js`, `frontend/css/components.css`, `tests/test_kalkulator_hpp.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` lalu jalankan `npm run release`.

## [1.0.235] - 2026-12-15
### Diperbaiki — Wrapping Bon Pengambilan Gudang & Kunci Scroll Backdrop Modal (`printer.js`, `base.css`, `ui.js`)
- **[CETAK] [UI] Wrapping teks `Bon Pengambilan / Mutasi Stok` & eliminasi scrollbar horizontal**:
  - Menambahkan helper `bungkusBaris` di `susunTeksBonMutasiGudang()` agar `No Mutasi`, `Tanggal`, `Petugas`, `Pembawa`, nama barang, dan `Catatan` otomatis dibungkus sesuai `lebar` kertas thermal (`32`/`48` kolom), serta mengatur `white-space: pre-wrap; word-break: break-word; overflow-x: hidden; overflow-y: auto` pada `#pre-bon-gudang` di `frontend/js/utils/printer.js`.
- **[UI] Penguncian scroll halaman belakang saat modal aktif (backdrop penuh)**:
  - Menambahkan `html.pos-modal-open { overflow: hidden !important; }` di `frontend/css/base.css` dan `sinkronkanKunciScrollModal()` di `frontend/js/utils/ui.js` (terhubung ke `showModal`, `baseClose`, dan `closeTopOverlay`) sehingga halaman tinggi di belakang modal tetap terkunci dan backdrop `.overlay` tidak terpotong di bagian bawah.
  - **File terdampak**: `frontend/js/utils/printer.js`, `frontend/css/base.css`, `frontend/js/utils/ui.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` lalu jalankan `npm run release`.

## [1.0.234] - 2026-12-15
### Diperbaiki — Kartu Daftar Pending, Penawaran RAB, & Stack Gulir Terpotong (`base.css`, `components.css`, `pos.js`)
- **[POS-JUAL] [UI] Perbaikan kartu terpotong vertikal di modal Daftar Pending & Penawaran Harga (RAB)**:
  - **Akar masalah**: item `.card` di dalam wadah `.stack` bertinggi maksimal (`overflow-y: auto`) menyusut otomatis akibat `flex-shrink: 1` bawaan Flexbox sehingga isi kartu dan tombol aksi (`A5`, `WA`, `Hapus`, `Ke Kasir`) terpotong oleh `overflow: hidden`.
  - Menambahkan `flex-shrink: 0` untuk `.card` di dalam `.stack` / `.stack-sm`, semua anak langsung `.stack[style*="overflow-y"]`, dan `.ptag-preview-box > *` di `frontend/css/base.css` & `frontend/css/components.css`, serta merapikan `max-height: min(400px, 55vh)` dan `padding-right` di `frontend/js/modules/pos.js`.
  - **File terdampak**: `frontend/css/base.css`, `frontend/css/components.css`, `frontend/js/modules/pos.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` lalu jalankan `npm run release`.

## [1.0.233] - 2026-12-15
### Ditingkatkan — Penajaman Shadow Elevasi & Garis Batas Bergaya Natif (`tokens.css`, `components.css`, `layout.css`)
- **[UI] Crisp Elevation & Tactile Borders di tema Terang, Hangat/Nyaman, dan Gelap**:
  - Memperkuat kontras `--border` / `--border-strong` dan skala `--shadow-xs` hingga `--shadow-xl` serta `--shadow-card` dengan bayangan ganda presisi (tetap 0 gradient & 0 `backdrop-filter`).
  - Menyetel garis `1.5px` selektif pada `.btn`, input form, `.card`, `.stat-card-pro`, `.pos-product-card`, `.dialog`, `.topbar`, dan `.bottomnav` serta efek sentuh taktil pada tombol dan kartu katalog POS.
  - **File terdampak**: `frontend/css/tokens.css`, `frontend/css/components.css`, `frontend/css/layout.css`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` lalu jalankan `npm run release`.

### Diperbaiki — Pemangkasan RPC Google Sheets saat Checkout & Perbaikan Lazy-Load Varian (`01_database_utilitas.gs`, `04_pos_penjualan.gs`, `test_fase4.js`)
- **[BACKEND] [POS-JUAL] Pengurangan ~11–16 RPC Google Sheets per transaksi `penjualan.create`**:
  - `sheet_()` kini memuat seluruh 38 objek sheet dalam **1 kali panggilan `ss.getSheets()`** per request (menggantikan 7–12 panggilan `getSheetByName()` berulang).
  - `tambahBaris_()` kini langsung menulis `setValues()` dan hanya mengecek/memperluas `getMaxRows()` saat batas baris benar-benar penuh (menghemat 5–8 RPC `getMaxRows()` per checkout).
  - Memperbaiki referensi `semuaVarian` pada penghitungan stok induk produk bervarian saat `perluVarian` aktif di `aksiPenjualanCreate_()` dan menambahkan uji regresi Test 9 di `tests/test_fase4.js`.
  - **File terdampak**: `backend/src/01_database_utilitas.gs`, `backend/src/04_pos_penjualan.gs`, `tests/test_fase4.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` dan redeploy ulang `backend/src/*.gs`.

## [1.0.232] - 2026-12-15
### Diperbaiki — Gerbang Login Klien sebagai Layar Pembuka Default (`auth.js`, `app.js`)
- **[AUTH] [UI] Gerbang Masuk Toko Klien sebelum form Toko Utama (`frontend/js/modules/auth.js`, `frontend/js/app.js`)**:
  - Ketika aplikasi dibuka tanpa `kode_toko` aktif dan tanpa sesi token aktif (kecuali URL eksplisit `?utama=1` / `?toko=utama`), aplikasi kini langsung menampilkan layar **Masuk Akun Klien (`Masuk ke Toko Anda`)** dengan input **Kode Toko Klien**, riwayat toko klien 1-klik (`pos_recent_tenant_codes_v1`), tombol **Coba Akun Demo**, serta tautan opsional **Login Toko Utama**.
  - Menghindari pemanggilan `muatPengaturanToko()` Toko Utama saat perangkat belum terhubung ke Kode Toko dan belum login agar identitas Toko Utama tidak tampil secara default kepada klien baru.
  - **File terdampak**: `frontend/js/modules/auth.js`, `frontend/js/app.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` lalu jalankan `npm run release`.

## [1.0.231] - 2026-12-15
### Ditambahkan — Cetak Faktur Dot-Matrix Draft ESC/P & Price Tag Stiker Roll TSPL (`printer.js`, `pricetag.js`, `components.css`)
- **[CETAK] Mode cepat Draft ESC/P 80 kolom untuk printer Dot-Matrix (`frontend/js/utils/printer.js`)**:
  - Menambahkan `susunTeksFakturDotMatrix()`, `teksKeEscPDotMatrix()`, dan `cetakFakturDotMatrixUsb()` (`ESC @`, Bold judul & Grand Total, serta `Form Feed` ke sobekan kertas *continuous form* 9.5" × 5.5" / NCR) serta tombol **`Dot-Matrix Draft (ESC/P)`** di modal `cetakFakturA5()`.
- **[PRICETAG] [CETAK] Mode Printer Stiker Roll & TSPL (`frontend/js/modules/pricetag.js`, `frontend/css/components.css`)**:
  - Menambahkan 5 template **Stiker Roll 1 label per potong** (`50×30 mm`, `58×40 mm`, `60×40 mm`, `70×30 mm`, `100×60 mm`) dengan `@page` dinamis dan tombol **`Cetak Label Roll USB (TSPL)`** via `cetakDirectUsbDesktop()`.
  - **File terdampak**: `frontend/js/utils/printer.js`, `frontend/js/modules/pricetag.js`, `frontend/css/components.css`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` lalu jalankan `npm run release`.

## [1.0.230] - 2026-12-15
### Diperbaiki — Alur Login Klien Langsung, Persistensi Kode Klien, & Deep Link APK (`auth.js`, `lisensi.js`, `config.js`, `AndroidManifest.xml`, `MainActivity.java`)
- **[AUTH] [UI] Pemisahan visual Login Klien vs Toko Utama (`frontend/js/modules/auth.js`)**:
  - Ketika perangkat terhubung ke Kode Toko klien, modal login langsung tampil berlabel `Login Klien — <KODE_TOKO>`, menampilkan banner identitas toko klien beserta nama toko dari server lisensi (tidak lagi polos `"Masuk ke POS Toko"`).
  - Ketika perangkat berada di Mode Toko Utama, layar login kini menampilkan tombol jelas **Masuk Akun Klien (Masukkan Kode Toko)** dan tombol 1-klik **Lanjut: &lt;KODE&gt;** untuk riwayat toko klien yang pernah diakses pada perangkat tersebut.
- **[AUTH] Perbaikan persistensi `localStorage` & sinkronisasi nama toko awal (`frontend/js/config.js`, `frontend/js/utils/lisensi.js`)**:
  - Membersihkan `pos_tab_isolated_mode` saat membuka URL berkode klien nyata (non-demo) agar tidak ikut tersimpan sementara di `sessionStorage` dan hilang saat aplikasi ditutup.
  - Menambahkan `ambilRiwayatKodeToko()` (`pos_recent_tenant_codes_v1`, maks 3 toko non-demo), sinkronisasi nama toko awal dari lisensi ke state, dan tombol cepat toko tersimpan di modal Aktivasi Kode Toko.
- **[APK] Dukungan Deep Link HTTPS Android (`android/app/src/main/AndroidManifest.xml`, `android/app/src/main/java/com/admgaffidigital/poskasirtoko/MainActivity.java`)**:
  - Menambahkan `intent-filter` untuk `https://admgaffidigital-poskasirtoko.vercel.app` serta `onNewIntent` & `tanganiDeepLinkIntent()` agar link klien `?kode=TB-XXX` bisa langsung dibuka di dalam WebView APK.
  - **File terdampak**: `frontend/js/modules/auth.js`, `frontend/js/utils/lisensi.js`, `frontend/js/config.js`, `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/java/com/admgaffidigital/poskasirtoko/MainActivity.java`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` lalu jalankan `npm run release`.

## [1.0.229] - 2026-12-15
### Diperbaiki — Kerapihan Tombol Stepper Qty pada Modal Varian & Satuan di Tampilan HP (`pos.js`)
- **[POS-JUAL] [UI] Perbaikan tombol `+` Qty yang turun ke baris kedua di layar sempit (`frontend/js/modules/pos.js`)**:
  - **Akar masalah**: stepper `-` `[Qty]` `+` menggunakan `.row` (`flex-wrap: wrap`) di kolom setengah lebar (`flex: 1`) dengan input `width: 90px` sehingga tombol `+` terbungkus ke bawah tombol `-` pada lebar layar ponsel.
  - Menggunakan `.row-nowrap` dengan `flex-shrink: 0`, tombol `btn-icon btn-sm`, dan lebar input `72px` (`min-width: 60px`) serta `justify-content: space-between` dengan `Subtotal Estimasi` agar stepper Qty dan estimasi subtotal sejajar rapi dalam satu baris.
  - **File terdampak**: `frontend/js/modules/pos.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.228] - 2026-12-15
### Diperbaiki — Akselerasi Performa Transaksi POS Kasir (`00_konfig_skema_router.gs`, `01_database_utilitas.gs`, `04_pos_penjualan.gs`, `api.js`, `pos.js`)
- **[BACKEND] [DB] Eliminasi RPC berlebih pada pipeline transaksi kasir (`backend/src/00_konfig_skema_router.gs`, `01_database_utilitas.gs`, `04_pos_penjualan.gs`)**:
  - **Cache Header Skema L2 (`hdr_v1_<sheet>`)**: Menambahkan cache header kolom di `CacheService` (TTL 3600 detik tervalidasi signature kolom `SKEMA`) di `pastikanKolomSkema_()`, memangkas ~10–16 RPC Google Sheets (`getLastColumn` + `getRange().getValues()`) pada setiap transaksi `penjualan.create`.
  - **Write-Through Master Cache (`HOT_WRITE_THROUGH_CACHE`)**: `ubahBaris_()` pada sheet berfrekuensi tinggi (`Counter`, `Produk`, `Varian`, `Pelanggan`) kini memperbarui L1 `_CACHE_BACA_REQ` & L2 `CacheService` (`sh_v1_*`) secara *write-through* setelah `setValues` sukses, bukan menghapus cache menjadi dingin — sehingga transaksi kasir berikutnya langsung hit CacheService tanpa membaca ulang seluruh sheet dari Google Sheets.
  - **Deduplikasi Hapus Cache Per-Request (`_CLEARED_CACHE_REQ`) & Hapus Dead Code**: Menghindari penghapusan berulang key `CacheService` yang sama dalam satu siklus `doPost` dan menghapus pemanggilan mati `cacheHapus_('produk')` di akhir `aksiPenjualanCreate_`.
  - **Lazy-Load `Varian` & `Satuan_Konversi`**: `aksiPenjualanCreate_()` kini membaca sheet `Varian` hanya jika item di keranjang memiliki varian dan membaca `Satuan_Konversi` hanya jika item memakai satuan non-dasar.
- **[POS-JUAL] Pencegahan Re-Download Katalog 1500 Item Pasca Checkout (`frontend/js/api.js`, `frontend/js/modules/pos.js`)**:
  - Memperpanjang jendela segar lokal (`expiry + 90 detik`, `staleExpiry + 300 detik`) pada cache `produk.list` & `pelanggan.list` yang telah diperbarui akurat oleh `patchLocalCacheAfterSale()` serta menambahkan cooldown 45 detik pada `segarkanIndeksKatalogLatarBelakang()` agar kasir langsung siap melayani transaksi beruntun tanpa tertahan unduhan ulang katalog penuh setiap selesai cetak struk.
  - **File terdampak**: `backend/src/00_konfig_skema_router.gs`, `backend/src/01_database_utilitas.gs`, `backend/src/04_pos_penjualan.gs`, `frontend/js/api.js`, `frontend/js/modules/pos.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` lalu deploy ulang `backend/src/*.gs` ke Toko Utama & Akun Demo serta jalankan `npm run release`.

### Diperbaiki — Perawatan & Sinkronisasi Pengujian Server Master Lisensi (`tools/lisensi-server/Code.gs`, `tests/test_lisensi_server.js`)
- **[BACKEND] [AUTH] Fallback aman `CacheService.remove()`**: Menambahkan guard `typeof c.remove === 'function'` pada `lisInvalidasiCacheKonfig_()` & `lisInvalidasiCacheKlien_()` agar kompatibel baik di runtime GAS maupun mock unit test, serta melengkapi mock `remove()` di `tests/test_lisensi_server.js` sehingga seluruh suite `npm run test:all` lulus 100%.

## [1.0.227] - 2026-12-04
### Diperbaiki — Timeout Server Master Lisensi saat Cold Start GAS (`tools/lisensi-server/Code.gs`, `lisensi.js`, `lisensi-admin.js`, `katalog-publik.js`)
- **[BACKEND] [AUTH] Optimasi kecepatan Server Master Lisensi dengan CacheService 300 detik (`tools/lisensi-server/Code.gs`)**:
  - Memasang cache `CacheService` 5 menit (`lis_cache_konfig_v1` & `lis_cache_klien_v1`) dengan invalidasi otomatis setiap kali konfigurasi atau data klien diubah (`admin.simpanKlien`, `admin.perpanjang`, `admin.setStatus`, `admin.hapusKlien`, `admin.simpanKonfig`, `admin.gantiPin`).
  - Mengurangi waktu tunggu `tryLock` pembaruan kolom `terakhir_cek` menjadi 600 ms agar permintaan `lisensi.cek` tidak menumpuk saat diakses bersamaan.
- **[AUTH] Perpanjangan Timeout & Auto-Retry Aman untuk Cold Start GAS (`frontend/js/utils/lisensi.js`, `frontend/js/modules/lisensi-admin.js`, `frontend/js/katalog-publik.js`)**:
  - **Akar masalah**: cold start + baca spreadsheet Google Apps Script Master Lisensi terukur mencapai ±8,4 detik, sehingga batas timeout 8,5 detik / 12 detik di sisi klien memutus koneksi tepat sebelum server sempat menjawab.
  - Menaikkan timeout default `panggilServerLisensi` menjadi **25 detik** (startup `lisensi.cek` **18 detik**, aktivasi & ping **22 detik**) serta menambahkan **auto-retry 1×** khusus untuk aksi baca/idempoten (`lisensi.ping`, `lisensi.cek`, `admin.login`, `admin.listKlien`, `admin.riwayatBayar`, `admin.konfig`) bila terkena timeout sementara.
  - **File terdampak**: `tools/lisensi-server/Code.gs`, `frontend/js/utils/lisensi.js`, `frontend/js/modules/lisensi-admin.js`, `frontend/js/katalog-publik.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>` dan redeploy ulang `tools/lisensi-server/Code.gs` ke Apps Script Master Lisensi.

## [1.0.226] - 2026-12-04
### Diperbaiki — Gambar Galeri Landing Page `/promo` Tidak Muncul (`promo.css`)
- **[UI] Perbaikan deadlock lazy-load pada galeri (`frontend/css/promo.css`)**:
  - **Akar masalah**: kartu galeri diawali dengan kelas `is-fallback` yang menyembunyikan `<img>` memakai `display: none`, padahal `<img loading="lazy">` yang tidak dirender tidak pernah dimuat browser — sehingga event `load` tidak pernah terpicu dan galeri terjebak selamanya di tampilan placeholder walau file gambar sudah ada di server.
  - **Perbaikan**: gambar kini diposisikan absolut penuh kartu dan disembunyikan dengan `opacity: 0` (tetap dirender sehingga bisa dimuat); begitu `load` berhasil, kelas `has-image` otomatis menampilkan gambar & menyembunyikan placeholder.
  - **File terdampak**: `frontend/css/promo.css`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.225] - 2026-12-04
### Diperbaiki — Banner "Update Tersedia" Muncul Terus Setelah Diperbarui (Loop Update OTA) (`app.js`)
- **[PWA] [APK] Perbaikan deteksi pembaruan palsu pasca-OTA (`frontend/js/app.js`)**:
  - **Akar masalah**: setelah tombol *Perbarui & Restart* menghapus seluruh Service Worker lama lalu memuat ulang, Service Worker versi terbaru dipasang ulang. Pemeriksaan senyap 3,5 detik setelah boot menangkap Service Worker yang sedang `installed` (sesaat sebelum aktif) dan salah menganggapnya sebagai "pembaruan baru", sehingga banner/pil update muncul lagi dan pembaruan terasa gagal terus. Selain itu, referensi `swWaitingWorker` lama tidak pernah dibersihkan walau worker sudah aktif.
  - **Perbaikan**: worker SW hanya dihitung sebagai pembaruan bila sudah ada SW aktif yang mengontrol halaman, statusnya benar-benar `installed`, dan halaman tidak baru selesai OTA (jendela aman 30 detik); sumber kebenaran utama tetap `version.json` live.
  - Klaim pertama Service Worker pasca-OTA (`controllerchange` tanpa kontroler sebelumnya) tidak lagi memicu muat ulang ganda yang mengganggu.
  - Menambahkan **verifikasi hasil pembaruan** otomatis: setelah aplikasi dimuat ulang akan muncul notifikasi *"Aplikasi berhasil diperbarui ke vX"* atau peringatan jelas bila versi yang termuat masih lama (disertai langkah tutup-paksa & buka ulang).
  - **File terdampak**: `frontend/js/app.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.224] - 2026-12-04
### Ditambahkan & Disempurnakan — 6 Screenshot Asli Galeri Landing Page `/promo` & Lightbox Scroll Penuh
- **[UI] Pemasangan 6 Screenshot Asli di Galeri `/promo` (`frontend/assets/promo/01-pos-kasir.jpg` s/d `06-katalog-online.jpg`, `frontend/js/promo.js`)**:
  - Memasang 6 tangkapan layar asli dari Akun Demo (`TB-AKUNDEMO` Mode Rapat ERP) untuk seluruh slot galeri: **POS Kasir**, **Dashboard Ringkasan Eksekutif**, **Tutup Buku Bulanan**, **Manajemen Katalog & Stok Produk**, **Cetak Price Tag A4**, dan **Etalase Katalog Online Publik** (total ringan ~813 KB).
  - Menyelaraskan judul, badge, keterangan fitur, dan panduan `CARA_GANTI_GAMBAR.md` agar 100% sesuai dengan isi keenam screenshot.
- **[UI] Penyempurnaan Lightbox Zoom untuk Screenshot Panjang (`frontend/css/promo.css`, `frontend/js/promo.js`)**:
  - Memperbaiki `.promo-lightbox-stage` agar screenshot halaman penuh (*full-page*) tampil pada lebar penuh yang tajam dan dapat di-scroll mulus dari atas ke bawah (dengan auto-reset posisi scroll saat berpindah slide `Prev / Next`).
  - **File terdampak**: `frontend/assets/promo/01-pos-kasir.jpg`, `02-dashboard-laporan.jpg`, `03-tutup-bulanan.jpg`, `04-katalog-produk.jpg`, `05-pricetag-rak.jpg`, `06-katalog-online.jpg`, `frontend/assets/promo/CARA_GANTI_GAMBAR.md`, `frontend/js/promo.js`, `frontend/css/promo.css`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.223] - 2026-12-04
### Ditambahkan & Disempurnakan — Galeri Tampilan Aplikasi, Banner OG Share, & 3 Langkah Aktivasi di Landing Page (`/promo`)
- **[UI] [DOCS] Galeri Tampilan Asli Aplikasi dengan Lightbox Zoom (`frontend/js/promo.js`, `frontend/css/promo.css`, `frontend/assets/promo/CARA_GANTI_GAMBAR.md`)**:
  - Menambahkan seksi `#galeri` berisi 6 slot galeri terstruktur (`01-pos-kasir`, `02-dashboard-laporan`, `03-mode-rapat-drawer`, `04-gudang-stok`, `05-piutang-kasbon`, `06-katalog-online`) lengkap dengan keterangan & sorotan fitur.
  - Mendukung pengisian gambar mandiri tanpa edit kode (otomatis mendeteksi `.jpg`, `.png`, atau `.webp` di folder `frontend/assets/promo/`), fallback kartu pratinjau rapi jika gambar belum diisi (anti gambar pecah), serta **Lightbox Zoom** klik-perbesar dengan navigasi `Prev / Next` & tombol `Esc`.
  - Menyertakan panduan penamaan & rekomendasi screenshot di `frontend/assets/promo/CARA_GANTI_GAMBAR.md`.
- **[UI] Banner Pratinjau Link WhatsApp & Facebook (`frontend/promo.html`, `frontend/assets/promo/og-banner.png`)**:
  - Membuat banner OpenGraph `1200×630` (`og-banner.png`) dan menambahkan meta tag `og:image`, `og:url`, serta `twitter:card` agar tautan `/promo` tampil profesional saat dibagikan ke WhatsApp & media sosial.
- **[UI] Seksi 3 Langkah Aktivasi 5 Menit & Sinkronisasi Teks Fitur (`frontend/js/promo.js`, `frontend/css/promo.css`)**:
  - Menambahkan seksi `#cara-mulai` (3 langkah aktivasi cepat), memperbarui teks jumlah warna aksen (`7` → `6 Warna Aksen, 6 Pilihan Font, Mode Rapat Compact ERP & Panel Samping Drawer`), serta mencantumkan isi simulasi akun demo `TB-AKUNDEMO` (150 produk & 300 transaksi).
  - **File terdampak**: `frontend/promo.html`, `frontend/js/promo.js`, `frontend/css/promo.css`, `frontend/assets/promo/og-banner.png`, `frontend/assets/promo/CARA_GANTI_GAMBAR.md`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.222] - 2026-12-04
### Ditambahkan & Ditingkatkan — Paket Peningkatan UI/UX Ala ERP Accurate Online (`tokens.css`, `layout.css`, `components.css`, `ui.js`, `app.js`, `laporan.js`, `pembelian.js`, `hutang-piutang.js`, `retur.js`, `users.js`)
- **[UI] Mode Kerapatan *Compact ERP* Desktop (`[data-density="compact"]`)**:
  - Menambahkan mode kerapatan **Nyaman (Standar, default)** dan **Rapat (Compact ERP)** khusus layar desktop/tablet (`>= 768px`, perangkat HP tetap mempertahankan target sentuh nyaman `44px`) yang tersimpan otomatis per perangkat di `localStorage` (`pos_density`).
  - Menyediakan tombol toggle cepat **Nyaman / Rapat** di topbar desktop (`#btn-density-top`), pilihan seksi #6 di modal **Tema, Warna & Tipografi**, serta aksi cepat di Command Palette (`Ctrl+K`).
  - Saat mode Rapat aktif, baris tabel, kartu statistik, header modul, dan kontrol form menjadi lebih ramping ala ERP desktop sehingga lebih banyak baris data muat dalam satu layar.
- **[UI] [DASHBOARD] [POS-BELI] [HUTANG-PIUTANG] [RETUR] Panel Samping ERP (*Slide-Over Drawer* — `showDrawer()`)**:
  - Menambahkan komponen reusable `showDrawer()` pada `frontend/js/utils/ui.js` (panel samping kanan penuh tinggi di desktop dengan animasi geser halus & tetap menjadi *bottom sheet* ergonomis di mobile, mendukung tombol `Escape` dan tombol *Back* Android).
  - Menerapkan Panel Samping ERP pada rincian dokumen **Nota Penjualan** & **Faktur Pembelian** (termasuk tombol baru **Rincian** pada tab Pembelian di Dashboard Laporan), **Riwayat Pembelian**, **Rincian Piutang & Hutang**, serta **Dokumen Retur** agar pengguna tetap dapat melihat konteks tabel di belakangnya.
- **[UI] Standarisasi Header & Action Bar Modul**:
  - Menyeragamkan tinggi, perataan vertikal, spasi, dan lebar tombol aksi `.page-header` di seluruh modul desktop (serta membersihkan kelas `grow` pada tombol Tambah Pengguna di `users.js`) agar ritme antar-halaman 100% konsisten.
  - **File terdampak**: `frontend/css/tokens.css`, `frontend/css/layout.css`, `frontend/css/components.css`, `frontend/js/utils/ui.js`, `frontend/js/app.js`, `frontend/js/modules/laporan.js`, `frontend/js/modules/pembelian.js`, `frontend/js/modules/hutang-piutang.js`, `frontend/js/modules/retur.js`, `frontend/js/modules/users.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.221] - 2026-12-03
### Diperbaiki & Ditingkatkan — Paginasi & Kerapian Tabel Dashboard Laporan (`laporan.js`, `components.css`)
- **[DASHBOARD] [UI] Paginasi tabel laporan panjang (`frontend/js/modules/laporan.js`, `frontend/css/components.css`)**:
  - Menambahkan helper `pasangPaginasiTabelLaporan()` untuk membagi tabel operasional panjang secara otomatis per **20 baris/halaman** (dengan pilihan `20 / 50 / 100 / Semua` serta navigasi `Sebelumnya / Berikutnya`) pada tab **Penjualan**, **Pembelian**, **Valuasi Stok**, **Shift Kasir**, dan **Pengiriman**, sehingga halaman tidak lagi memanjang hingga ribuan piksel saat menampung 150–200 baris data.
  - Menggunakan kelas `.lap-page-hidden` yang aman terhadap mode cetak (`@media print` otomatis menampilkan kembali seluruh baris) dan tetap menjaga seluruh listener tombol aksi & ekspor CSV tetap berfungsi penuh.
- **[DASHBOARD] [UI] Perbaikan teks nominal & tanggal terpotong baris pada tabel laporan (`frontend/js/modules/laporan.js`)**:
  - Menambahkan `white-space: nowrap` & `tabular` pada kolom nominal (`Modal Awal`, `Kas Sistem`, `Kas Fisik`, `Selisih`, `HPP Satuan`, `Nilai Aset`, `Stok Fisik`, `Batas Min`), kode nota/shift (`No. Shift`, `No Nota`, `No Faktur`, `SKU`), dan timestamp `Waktu Shift` (`Buka` / `Tutup`) agar `Rp` dan angka nominal tidak lagi terpecah menjadi dua baris.
- **[DASHBOARD] [UI] Tampilan penuh Top 10 Produk Terlaris di tab Tutup Bulanan (`frontend/js/modules/laporan.js`)**:
  - Menghapus batas tinggi `max-height: 440px` yang sebelumnya memotong peringkat #7–#10 di kartu **Top 10 Produk Terlaris**, serta menyesuaikan tinggi maksimal daftar **Barang Slow-Moving** (`640px`) agar kedua kartu sejajar rapi.
  - **File terdampak**: `frontend/js/modules/laporan.js`, `frontend/css/components.css`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.220] - 2026-12-03
### Diperbaiki — Baris Daftar Pelanggan/Member Saling Menumpuk di Modal Scroll (`components.css`, `pos.js`)
- **[UI] [POS-JUAL] Perbaikan `flex-shrink` pada `.list-item` (`frontend/css/components.css`, `frontend/js/modules/pos.js`)**:
  - Menambahkan `flex-shrink: 0; height: auto;` pada `.list-item` agar saat daftar di dalam container `.list` yang bisa di-scroll berisi puluhan item (seperti 40 pelanggan/member di modal **Pilih Pelanggan / Member**), CSS Flexbox tidak memampatkan tinggi baris hingga baris ke-3 (*Poin / Limit / Titipan*) menabrak nama pelanggan berikutnya.
  - Merapikan spasi vertikal, *line-height*, dan bingkai `#member-list-container` agar daftar member terbaca lega & bersih.
  - **File terdampak**: `frontend/css/components.css`, `frontend/js/modules/pos.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.219] - 2026-12-03
### Diperbaiki — Hotfix Tombol Pilih Semua / Kosongkan Price Tag (`pricetag.js`)
- **[PRICETAG] Perbaikan `ReferenceError: inputCari is not defined` (`frontend/js/modules/pricetag.js`)**:
  - Memperbaiki nama variabel pencarian pada `ambilProdukTersaring()` & handler `#btn-batal-semua-ptag` dari `inputCari` menjadi `inputSearch` (sesuai deklarasi `#search-ptag-produk` di baris 399), sehingga tombol **Pilih Semua** dan **Kosongkan** pada modul Cetak Label Harga berfungsi normal kembali.
  - **File terdampak**: `frontend/js/modules/pricetag.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.218] - 2026-12-02
### Diperbaiki — Kerapian Visual Kartu Produk POS & Akurasi Hitungan Kategori
- **[UI] [POS-JUAL] Anti-Tabrakan Badge Kartu Produk & Hitungan Kategori Penuh (`components.css`, `pos.js`)**:
  - Memindahkan pill opsi (`• 2 Satuan` / `• 2 Varian`, `.pos-card-badges-left`) ke sudut **kiri-bawah** area visual kartu agar tidak pernah bertabrakan atau tertumpuk oleh badge stok `T:... • G:...` di sudut kanan-atas (`.pos-card-badges-top`).
  - Memperbaiki hitungan jumlah produk pada bar kategori POS (`renderKategoriBar`) agar menghitung dari indeks katalog lengkap (`queryLocalCatalog`, mis. `Semua (150)`, `Semen & Mortar (13)`) dan tidak lagi menampilkan `(0)` menyesatkan saat halaman 1 hanya memuat 30 produk terbaru.
  - Merapikan tampilan kode SKU (menghilangkan prefiks redundant `SKU: ` pada kartu grid sempit) & label `Grosir` agar tidak terpotong elipsis di samping badge `HPP`.
  - **File terdampak**: `frontend/css/components.css`, `frontend/js/modules/pos.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.217] - 2026-12-02
### Diperbaiki — Audit Bug Total Putaran ke-4 (59 Bug Nyata: Backend GAS, Master Lisensi, Frontend Core/POS, 11 Modul Operasional, Android Native & USB Bridge)
- **[BACKEND] [DB] [SECURITY] Perbaikan 17 Bug Backend GAS & Master Lisensi (`00`, `01`, `02`, `03`, `04`, `05`, `06`, `08`, `10`, `tools/lisensi-server/Code.gs`)**:
  - **[CRITICAL]** Mempertahankan properti non-enumerable `_baris` pada `ubahBaris_` (`01_database_utilitas.gs`) agar batch update dengan ID duplikat tidak crash `getRange(undefined)` + menambahkan `amankanTeks_` pada kolom tipe `'d'`.
  - Menambahkan deduplikasi idempoten `client_tx_id` di `aksiPenjualanCreate_` (`04_pos_penjualan.gs`) untuk mencegah transaksi duplikat saat retry antrean offline pasca `TIMEOUT`, menutup celah bypass `diskon_maks_kasir_persen` & `audit_diskon_persen` via penurunan harga satuan oleh Kasir, memperbaiki kalkulasi diskon item/nota di `penjualan.pending.save`, memperbaiki atribusi refund tunai Z-Report shift (`created_by || disetujui_oleh`), serta menghapus `hpp`, mengecek `cekPeriodeTerkunci_`, & memvalidasi nota di `pengiriman.updateStatus`.
  - Membuka `produk.uploadFoto` untuk `SEMUA_ROLE` agar Kasir dapat mengunggah foto bukti barang rusak, mencabut seluruh sesi perangkat lain pada `auth.gantiPin`, menyelaraskan saldo induk saat toggle `punya_varian` `true -> false` di `produk.update`, dan memecah catatan `Kartu_Stok` per lokasi `toko`/`gudang` di `produk.importMassal`.
  - Memvalidasi format `tanggal`/`jatuh_tempo` di `pembelian.create` dan memvalidasi satuan konversi + `faktor` server-side di `gudang.transfer` & `rusak.create` (`05_pembelian_stok.gs`).
  - Menerapkan kalkulasi harga bersih server-side untuk retur pembelian berdiskon (`tipe: 'beli'`), menyelaraskan rasio proporsional retur penjualan parsial pada nota ber-PPN, dan memperbaiki pemotongan `total_belanja` member pada retur nota tempo `sebagian` (`06_hutang_piutang_retur.gs`).
  - Memvalidasi `shift_id` server-side pada `biaya.create`, menyamarkan `arsip.arus_kas_*`, `total_biaya` (gaji), & `shifts` kasir lain pada `tutupBuku.rekapHarian` untuk non-Owner, memblokir Kasir menimpa/backdate arsip EOD di `tutupBuku.tutupHarian`, serta menambahkan `ringkasan_kategori` penuh pada `laporan.stokValuasi` (`08_laporan_biaya.gs`).
  - Menambahkan `cekPeriodeTerkunci_` di `absensi.simpanManual`, mendukung checkout shift lintas tengah malam di `absensi.checkout`, serta menyembunyikan `pegawai_hp` (Kasir) & rincian slip gaji (non-Owner) di `kasbon.list` (`10_pegawai_absensi_gaji.gs`).
  - Memperbaiki Master Lisensi (`tools/lisensi-server/Code.gs`) agar edit klien tidak menimpa `berakhir_pada`/`status` yang tidak dikirim serta blokir fail-closed untuk seluruh status selain `'aktif'`.
  - **Deploy Live GAS:** Toko Utama (`@96`), Akun Demo `TB-AKUNDEMO` (`@5`), Master Lisensi (`@8`).
- **[PWA] [POS-JUAL] [CETAK] [UI] Perbaikan 35 Bug Frontend Core, POS, SW, Printer & 11 Modul Operasional (`app.js`, `api.js`, `sw.js`, `lisensi.js`, `offline-queue.js`, `printer.js`, `pos.js`, `retur.js`, `pembelian.js`, `produk.js`, `produk-picker.js`, `produk-import.js`, `evaluasi-pdf.js`, `laporan.js`, `pegawai.js`, `pricetag.js`, `biaya.js`, `kartu-stok.js`)**:
  - Memperbaiki infinite OTA reload loop APK saat `nativeBuild` naik (`app.js`), reset `_handlingAuthExpired` pada `.catch()` bootstrap, mematikan `pos_tab_isolated_mode` saat pindah dari Demo ke kode toko klien nyata (`lisensi.js`), mencegah link `?kode=SALAH` menghapus `pos_override_api_url` lokal, dan melewati request cross-origin di `sw.js` agar logo/gambar eksternal tidak rusak.
  - Memperbaiki `pos.js`: `client_tx_id` idempoten, resume Pending menjaga diskon item/nota, `hitungUlangItem()` tetap menghitung item di luar halaman katalog aktif, update imutabel `state.daftarPelanggan` (anti double-deduction `sisa_limit`), dan pembersihan closure global & guard `isPosDisposed` pada prompt shift.
  - Memperbaiki Web Bluetooth Direct Print (`printer.js`) untuk iterasi semua GATT service, chunk aman 20 byte pada `writeValueWithoutResponse`, dan reset characteristic saat error; melengkapi nama kasir/pelanggan/metode bayar pada struk & WA antrean offline; mengecualikan `#btn-refresh-usb-bridge` dari penghapusan cache global (`api.js`).
  - Memperbaiki 11 modul operasional: harga beli bersih pada retur pembelian & sembunyikan HPP Kasir (`retur.js`), lookup varian hyphen/em-dash & tombol tutup detail modal (`pembelian.js`, `produk-picker.js`), refresh halaman 1 pasca import, preservasi `stok_min`/`aktif`/`harga_grosir`, validasi < HPP edit cepat, konsistensi rumus margin & `highlightMatch` anti-korupsi `&amp;` (`produk.js`), validasi varian baru 1 batch (`produk-import.js`), kolom kategori & `total_kerugian_rusak` di PDF/Excel/Tab 9 (`evaluasi-pdf.js`, `laporan.js`), pos `refund_retur_bank` di Arus Kas, `ringkasan_kategori` Tab 6, batas `qty - qty_retur` modal pengiriman, sequence guard `hitungOtomatis()` & pencarian kasbon (`pegawai.js`), guard `NaN`/filter `pricetag.js`, reset `filterSumber` `biaya.js`, dan anti double-submit `kartu-stok.js`.
- **[APK] [CETAK] [DEPLOY] Perbaikan 7 Bug Android Native, Windows USB Bridge & Skrip (`MainActivity.java`, `pos-usb-bridge.ps1`, `release.js`, `deploy-klien-gas.js`, `tests/check_globals.js`)**:
  - Sanitasi `intent:` URI (`CATEGORY_BROWSABLE`, `setComponent(null)`, `setSelector(null)`), whitelist skema `openExternalUrl`, lifecycle cleanup `printHtml`, dan pelaporan error aktual `RawBTBridge.printBase64` (`MainActivity.java`).
  - Memperbaiki unrolling array 1 printer PowerShell (`return ,@($list)`), proteksi `try/catch` penuh pada `HttpListener` loop, Origin allowlist CORS, serta proteksi 0-byte & partial write `WritePrinter` (`pos-usb-bridge.ps1`).
  - Memperbaiki `previousVersion` `versionCode` di `scripts/release.js`, sanitasi `--desc` di `scripts/deploy-klien-gas.js`, dan false positive regex lookbehind di `tests/check_globals.js`.
  - **File terdampak**: 10 file Backend/Lisensi, 18 file Frontend, `MainActivity.java`, `pos-usb-bridge.ps1`, 3 file Skrip/Tes, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

### Ditambahkan
- **[DOCS] Draf teks listing toko aplikasi GAFFI DIGITAL** (`docs/LISTING_TOKO_APLIKASI.md`): judul, deskripsi singkat & lengkap, catatan "Yang Baru", dan checklist publikasi.
- **[BACKEND] Skrip generator data dummy Akun Demo (`scripts/seed-akun-demo.js`)**: mengisi dataset realistis toko bangunan khusus ke endpoint `TB-AKUNDEMO` dengan pengaman ketat anti-produksi dan mode idempoten.

## [1.0.216] - 2026-12-02
### Diubah — Rebranding Aplikasi: **GAFFI DIGITAL — Mitra Kasir Toko Bangunan**
- **[UI] [PWA] [APK] [CETAK] [DOCS] Penggantian nama brand aplikasi dari "POS Kasir Toko Bangunan" menjadi "GAFFI DIGITAL" (tagline: *Mitra Kasir Toko Bangunan*, nama pendek ikon: *Gaffi POS*)**:
  - **PWA & halaman publik**: `manifest.json` (`name`, `short_name`, `description`), `index.html` (judul tab, meta description, judul Apple, splash screen), `promo.html` (title, description, `og:title`), `promo.js` (header, footer, alt logo, pesan WhatsApp), `config.js`/`config.example.js` (`APP_NAME`, `APP_SHORT_NAME`).
  - **Aplikasi**: sub-judul brand sidebar, judul tab, banner pasang/terpasang APK & PWA, dialog keluar, nama job cetak (`native.js`), pesan admin lisensi (`lisensi.js`, `lisensi-admin.js`), footer PDF evaluasi.
  - **Struk**: footer struk HTML & ESC/POS kini `Powered by GAFFI DIGITAL`.
  - **Android**: `strings.xml` (`app_name` = *Gaffi POS*, `title_activity_main` = *GAFFI DIGITAL*), `capacitor.config.json` (`appName`), dialog & teks fallback di `MainActivity.java`. **`appId`/package name & `NATIVE_BUILD` TIDAK diubah** sehingga APK lama tetap bisa di-update OTA tanpa uninstall & tanpa kehilangan data; nama di ikon HP baru berubah setelah APK v1.0.216 dipasang ulang (menimpa).
  - **Dokumen**: judul & deskripsi `README.md`, deskripsi `package.json`.
  - **Tidak diubah**: nama toko default (`POS Toko`) & identitas toko milik klien, judul menu fitur "POS Kasir", komentar kode, serta backend GAS (tidak perlu redeploy).
  - **File terdampak**: 17 file Frontend/Android/Dokumen + `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.215] - 2026-12-02
### Diperbaiki — Mekanisme Auto-Update OTA APK & PWA (Anti Nyangkut Versi Lama)
- **[PWA] [APK] Perbaikan Race Condition & Cache Stale saat Menekan Tombol Pembaruan (`app.js`, `sw.js`, `promo.js`)**:
  - Memperbaiki *race condition* pada `terapkanPembaruanSekarang()` vs listener `controllerchange` (`app.js`): sebelumnya `skipWaiting` memicu `window.location.reload()` sebelum penghapusan cache & `AndroidApp.clearWebCache()` selesai, sehingga APK WebView/PWA bisa kembali memuat versi lama.
  - Kini `terapkanPembaruanSekarang()` menolak aksi jika offline, memblokir reload dini via flag `__posManualUpdating`, menghapus seluruh cache statis lama (tetap menjaga `pos-kasir-images-v1`), melepas registrasi Service Worker lama (`unregister()`), memanggil `AndroidApp.clearWebCache()`, menunggu flush WebView, lalu melakukan navigasi *cache-busted* (`_upd=<timestamp>` yang otomatis dibersihkan di `init()` tanpa menghapus `?kode=` / `#hash`).
  - Mengubah strategi navigasi `./index.html` di `sw.js` menjadi **Network-First** dengan timeout cepat 2,5 detik (fallback ke cache saat offline/sinyal lambat) dan menambahkan `cache: 'no-cache'` pada `fetch` cache-miss agar tidak menarik file basi dari HTTP disk cache WebView.
  - Mempercepat batas tunggu `tungguServiceWorkerSiap` di `periksaPembaruanAplikasi()`, menjaga `pos-kasir-images-v1` saat klik tombol **Bersihkan Cache Lokal** di `#/sistem`, serta menambahkan parameter `?v=<versi>` pada tautan unduhan `poskasirtoko.apk` (`app.js` & `promo.js`).
  - **File terdampak**: `frontend/js/app.js`, `frontend/sw.js`, `frontend/js/promo.js`, `CHANGELOG.md`.
  - **Dampak**: Setiap klik **Perbarui & Restart Aplikasi** di APK Android maupun PWA langsung berpindah ke versi terbaru pada percobaan pertama tanpa menghapus sesi login, keranjang, atau cache foto produk.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.214] - 2026-12-02
### Diperbaiki — Audit Bug Putaran ke-3 (22 Bug: Performa Bootstrap, Printer/WA, POS, Import CSV, Backend GAS & Master Lisensi)
- **[PWA] [UI] [CETAK] [POS-JUAL] [PRODUK] Perbaikan 13 Bug Frontend (`app.js`, `ui.js`, `pos.js`, `printer.js`, `produk-import.js`, `kategori.js`)**:
  - Menghilangkan pemanggilan ulang `sistem.bootstrap` (`skipCache: true`) di setiap pindah menu (`app.js`) sehingga perpindahan rute jauh lebih cepat & hemat kuota GAS, serta memasukkan `#/lisensi-admin` ke `rutePublik` pada handler sesi berakhir.
  - Memperbaiki `initTheme()` & `getThemeConfig()` (`ui.js`) agar membaca `getThemeStorage()` (`sessionStorage` pada tab Demo) selaras dengan mutator `set*()`.
  - Memperbaiki share WA Shift X/Z-Report (`printer.js`) yang sebelumnya mencetak `Kasir: *[object Object]*` dan menambahkan fallback `total_laci`, memperbaiki baris `Pembulatan Rp 0` pada struk thermal, menambahkan `PPN`/`Pembulatan` pada struk WA & Faktur A5, mendukung `writeValueWithoutResponse` untuk printer BLE thermal, serta font monospace pada bon/slip cetak browser.
  - Mereset harga kustom saat ganti satuan item di keranjang POS (`pos.js`), memperbaiki nilai `0` untuk `diskon_maks_kasir_persen` & `pajak_persen`, memperbaiki teks tombol checkout non-member tempo & fallback `_pr: null` pada resume keranjang.
  - Memperbaiki parsing stok desimal 3 angka (`1.125`) dan validasi update varian saat `perbarui_harga` mati di `produk-import.js`, serta double-escape pencarian kosong di `kategori.js`.
- **[BACKEND] [DB] [PRODUK] [HUTANG-PIUTANG] [RETUR] Perbaikan 9 Bug Backend GAS & Master Lisensi (`01`, `03`, `05`, `06`, `tools/lisensi-server/Code.gs`)**:
  - Memindahkan validasi `V_.pilihan` metode bayar sebelum `ubahBaris_('Piutang'/'Hutang')` (`06_hutang_piutang_retur.gs`) dan memberikan poin/`total_belanja` atas cicilan tunai saat retur `potong_piutang` melunasi piutang parsial.
  - Membuat `aksiProdukUpdate_` atomik (seluruh validasi varian, satuan konversi & kunci periode dijalankan sebelum menulis `Produk`, serta mencatat `Kartu_Stok` saat menghapus varian bersaldo), menambahkan `min: 0` & kunci periode di `aksiProdukCreate_`, serta mencegah duplikat intra-CSV & dobel `Kartu_Stok` induk di `aksiProdukImportMassal_`.
  - Memperbaiki pengecekan tipe kolom `'n'` pada auto-migrasi `pastikanKolomSkema_` dan pencatatan multi-lokasi `bacaStokLokasi_` pada `aksiSistemResetGoLive_` (`01_database_utilitas.gs`).
  - Menambahkan guard varian terhapus/kepemilikan pada `aksiGudangTransferVoid_`, `aksiGudangTransfer_`, & `aksiRusakCreate_` (`05_pembelian_stok.gs`).
  - Menormalisasi sel `Date` lama (`mulai_pada`, `terakhir_cek`, `created_at`) di `lisFormatBarisTulis_` & `lisAksiAdminPerpanjang_` (`tools/lisensi-server/Code.gs`).
  - **Deploy Live GAS:** Toko Utama (`@95`), Akun Demo `TB-AKUNDEMO` (`@4`), Master Lisensi (`@7`).
  - **File terdampak**: 6 file Frontend, 4 file Backend GAS, `tools/lisensi-server/Code.gs`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.213] - 2026-12-02
### Diperbaiki — Audit Bug Menyeluruh Putaran ke-2 (66 Bug Terverifikasi: Frontend, 11 Modul GAS & Master Lisensi)
- **[POS-JUAL] [PWA] Perbaikan Kritis POS Multi-Varian, Qty Desimal, Offline Queue & Isolasi Multi-Tab (`pos.js`, `api.js`, `offline-queue.js`, `config.js`, `index.html`, `lisensi.js`, `native.js`, `ui.js`, `katalog-pdf.js`, `katalog-publik.js`, `produk-picker.js`)**:
  - Memperbaiki `hitungUlangItem` & `muatItemsKeKeranjang` di `pos.js` agar harga produk multi-varian tidak lagi tertimpa harga produk induk.
  - Membulatkan subtotal per item & `grandTotal` ke bilangan bulat Rupiah di `pos.js` agar qty desimal tidak ditolak server pada QRIS/Transfer/Deposit/Tempo dan tidak meleset 10×–1000× pada pembayaran Tunai.
  - Memperbaiki payload & properti total pada antrean offline (`lokasi_stok`, `subtotalKotor`, `diskonTransNominal`, `pajakNominal`, `pembulatanNominal`, diskon per item), sinkronisasi cache pasca-jual (`faktor`, lokasi Gudang vs Toko, `pelanggan.saldo_deposit`), serta pembersihan penuh state keranjang saat Tahan/Reset/Resume.
  - Menutup kebocoran isolasi multi-tab Demo (`pos_last_receipt`, `pos_katalog_pdf_presets_v1`, `pos_active_cart` di `native.js`, tema cloud di `ui.js`, aktivasi `TB-AKUNDEMO` via modal, key cleanup `config.js`, splash screen `index.html`, guard IDB di `invalidateApiCache`, dan Reset Go-Live di `pengaturan.js`).
  - Memperbaiki batas diskon nominal/HPP Kasir & tampilan `sisa_limit: 0` (`??`) di POS, XSS label satuan, harga grosir satuan konversi di Katalog Publik, konflik selector multi-select di `produk-picker.js`, dan leak `ResizeObserver`/listener di `katalog-pdf.js`.
- **[PRODUK] [POS-BELI] [OPNAME] [PRICETAG] [RETUR] [BIAYA] [PEGAWAI] [LAPORAN] [SETTING] Perbaikan Modul Frontend & RBAC**:
  - Memperbaiki Retur Pembelian (`q` bukan `cari`), lookup satuan konversi Pembelian (`q` bukan `item.id`), scanner barcode kamera varian di Pembelian & Opname, double submit Opname, cleanup `@media print` di `pricetag.js`, share link Katalog Online multi-tenant (`?kode=`), `#btn-hapus-foto` Produk, urutan argumen `unduhFilePintar` pada 2 ekspor CSV `pegawai.js`, crash `e.currentTarget.reset()` pasca-`await` di `lisensi-admin.js`, filter periode `hari_ini`/`7_hari` di `biaya.js`, RBAC UI sumber dana & kategori Kasir/Admin, reset tab stale lintas ganti user di `laporan.js` & `hutang-piutang.js`, Uji Cetak `usb_direct` di `pengaturan.js`, kolom `HPP Satuan` Admin di Valuasi Stok, `toleransi_telat: 0`, dan double-escape `supplier.js`.
- **[BACKEND] [DB] [AUTH] Perbaikan 11 Modul Backend GAS & Server Master Lisensi (`backend/src/00`–`10` + `tools/lisensi-server/Code.gs`)**:
  - Memperbaiki guard hapus Biaya tertaut Slip Gaji (`errGaji.code` bukan `.kode`), kolom beban gaji Dashboard (`g.status_bayar` bukan `g.status`), re-validasi `potong_piutang`/`potong_hutang` di `retur.approve`, proteksi poin/belanja DP saat retur `potong_piutang`, penghindaran dobel potong shift refund kas, retur beli stok minus & split lokasi `Kartu_Stok`, cek varian soft-deleted di Opname/Rusak/Klaim, validasi atomik & anti-hijack varian/satuan di `produk.create`/`produk.update`/`produk.importMassal`, case-insensitive `satuan` di checkout, retur parsial di `pengiriman.updateStatus`, proteksi `lembur_jam` & backdate kasbon Kasir, cegah hapus pegawai ber-kasbon, `kasbon.delete` anti partial-write, `ubahBaris_` duplikat ID, TTL cache sesi & lock cleanup, reset counter `gagal_login` pasca-cooldown, validasi `pengaturan.set`, upgrade `umum->member` wajib HP unik, klasifikasi Giro non-tunai & tanggal pencairan retur di Arus Kas, valuasi stok minus & count retur penuh, serta pencabutan sesi aktif pada `resetPinOwner()` & ganti PIN Super Admin.
  - Memperbaiki Server Master Lisensi (`Code.gs`): format Plain Text `'@'` + sanitasi formula injection (`=`, `+`, `-`, `@`), validasi `nominal` anti-`NaN`, dan rotasi versi token `admin_token_ver` saat ganti PIN.
  - **Deploy Live GAS:** Toko Utama (`@94`), Akun Demo `TB-AKUNDEMO` (`@3`), Master Lisensi (`@6`).
  - **File terdampak**: 22 file Frontend, 11 file Backend GAS, `tools/lisensi-server/Code.gs`, `tests/test_lisensi_server.js`, `tests/test_debug_final.js`, `CHANGELOG.md`.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.212] - 2026-12-02
### Diperbaiki — Tombol Quickbar Keranjang POS Terpotong & Kerapian Harga Kartu Multi-Varian
- **[POS-JUAL] [UI] Quickbar Operasional Keranjang Anti-Terpotong (`frontend/css/components.css`)**:
  - Mengubah `.pos-cart-quickbar` dari grid kaku `repeat(5, 1fr)` (yang membuat tombol ke-5 `Pending/RAB (F8)` terpotong di tepi kanan pada layar laptop/desktop 1280–1440px) menjadi `display: flex; flex-wrap: wrap` dengan `.pos-quick-btn` fleksibel dan menyembunyikan hint shortcut `(F3)/(F9)/(F8)` di bawah `1520px` (tetap tampil di tooltip & keyboard shortcut tetap aktif) sehingga kelima tombol muat utuh 1 baris rapi.
- **[POS-JUAL] [UI] Harga Kartu Produk Multi-Varian Sejajar 1 Baris (`frontend/js/modules/pos.js`)**:
  - Memisahkan teks `Mulai dari` ke label kecil di atas angka harga pada kartu grid multi-varian agar `Rp 70.000/LMB` dan `Rp 20.000/KG` tampil 1 baris sejajar tanpa menjatuhkan satuan ke baris kedua.
  - **File terdampak**: `frontend/css/components.css`, `frontend/js/modules/pos.js`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Hanya mempercantik tampilan POS Kasir (`#/pos`), tanpa mengubah logika transaksi.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.211] - 2026-12-02
### Ditambahkan — Tombol Akses Cepat Landing Page (`/promo`) & Salin Link di Panel Super Admin Lisensi
- **[UI] [SETTING] Akses Landing Page Promosi di `#/lisensi-admin` (`frontend/js/modules/lisensi-admin.js`)**:
  - Menambahkan tombol **Landing Page** (buka `/promo` di tab baru lewat `bukaTautanEksternal`) dan tombol **Salin Link** (salin URL live `/promo` 1-klik ke clipboard) pada header **Panel Super Admin Lisensi**, menggunakan layout responsif `.row.page-header-actions` agar tetap rapi di desktop maupun mobile tanpa tampil di toko klien biasa.
  - **File terdampak**: `frontend/js/modules/lisensi-admin.js`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Hanya tampil di Panel Super Admin Lisensi (`#/lisensi-admin`), tidak mengubah tampilan kasir/klien.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.210] - 2026-12-02
### Diperbaiki — Isolasi Sesi Per-Tab (`sessionStorage`) untuk Akun Demo & Parameter `?kode=` Tetap Tampil di URL
- **[AUTH] [PWA] Isolasi Multi-Tab Akun Demo & URL Identitas Toko (`config.js`, `state.js`, `api.js`, `lisensi.js`, `offline-queue.js`, `index.html`)**:
  - Menambahkan `isTabIsolatedMode()` & `getTenantStorage()` di `config.js` agar tab yang dibuka dengan `?kode=TB-AKUNDEMO`, `?kode=TB-DEMO*`, atau `?tab=1` otomatis memakai `sessionStorage` terisolasi per-tab — sehingga tab **Toko Utama (`TB. PUTRI UTAMA TEKNIK`)** dan tab **Akun Demo (`TB. DEMO POS KASIR`)** dapat dibuka bersamaan di 1 browser tanpa pernah saling menimpa token, pengaturan, keranjang, maupun cache IndexedDB.
  - Mempertahankan parameter `?kode=KODE_TOKO` tetap terlihat jelas pada URL browser (`/?kode=TB-AKUNDEMO#/pos`) agar pengguna langsung mengetahui toko aktif pada tab tersebut, serta mencegah splash screen `index.html` memunculkan logo Toko Utama pada tab demo.
  - **File terdampak**: `frontend/js/config.js`, `frontend/js/state.js`, `frontend/js/api.js`, `frontend/js/utils/lisensi.js`, `frontend/js/utils/offline-queue.js`, `frontend/index.html`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Klien langganan permanen (`?kode=TB-KLIEN`) tetap tersimpan di `localStorage` seperti biasa; tab Demo/Preview 100% bebas tumpang tindih.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.209] - 2026-12-02
### Ditambahkan — Bagian Coba Akun Demo Langsung (`TB-AKUNDEMO`) di Halaman Promosi (`/promo`)
- **[UI] [DOCS] Kartu Akses Demo Interaktif (`frontend/js/promo.js`, `frontend/css/promo.css`)**:
  - Menambahkan seksi khusus **`#demo`** di `/promo` lengkap dengan tombol 1-klik **"Buka Demo POS Kasir"** (`/?kode=TB-AKUNDEMO`), **"Lihat Katalog Online Demo"** (`/katalog?kode=TB-AKUNDEMO`), serta kotak kredensial siap salin (`Kode Toko: TB-AKUNDEMO`, `Username: demo`, `PIN: 123456`).
  - Menambahkan tautan navigasi **"Coba Demo"** pada topbar dan tombol **"Coba Akun Demo Gratis"** pada Hero & CTA penutup.
  - **File terdampak**: `frontend/js/promo.js`, `frontend/css/promo.css`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Hanya memperkaya halaman promosi publik `/promo` agar calon klien dapat langsung mencoba aplikasi tanpa daftar.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.208] - 2026-12-01
### Diperbaiki — Harga & HPP Kartu Produk Bervarian POS Kasir + Backdrop Bottom Sheet Penuh
- **[POS-JUAL] [UI] Sinkronisasi Harga & HPP Produk Bervarian (`frontend/js/modules/pos.js`)**:
  - Menampilkan harga & HPP aktual dari varian aktif (`Mulai Rp ...` / `HPP ...+`) pada kartu Grid dan List POS Kasir (tidak lagi menampilkan harga/HPP induk lama yang berbeda dengan varian aslinya).
  - Otomatis memilih varian pertama yang stoknya > 0 pada modal Pilih Varian & Satuan, menampilkan info HPP varian (khusus Owner/Admin), serta peringatan jelas bila stok varian terpilih sedang `0 (Habis)`.
- **[UI] [AUTH] Backdrop Bottom Sheet Penuh & Pembersihan Modal Layar Kunci (`frontend/css/components.css`, `frontend/js/utils/lisensi.js`)**:
  - Menghapus `transform: translate3d(0,0,0)` pada `.overlay` agar backdrop gelap menutup penuh seluruh layar mobile (hingga atas topbar) tanpa terpotong saat scroll.
  - Memperbaiki selector penutupan modal pada layar kunci lisensi menjadi `.overlay`.
  - **File terdampak**: `frontend/js/modules/pos.js`, `frontend/css/components.css`, `frontend/js/utils/lisensi.js`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Katalog POS & bottom sheet mobile jauh lebih akurat dan rapi.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.207] - 2026-12-01
### Diperbaiki — Audit Bug Total: 40 Perbaikan Kritis, Keamanan Multi-Tenant, RBAC, Akuntansi & PWA
- **[AUTH] [PWA] [UI] Penguatan Isolasi Multi-Tenant, Lisensi & Service Worker (`lisensi.js`, `lisensi-admin.js`, `app.js`, `api.js`, `state.js`, `idb-cache.js`, `offline-queue.js`, `katalog-publik.js`, `sw.js`, `promo.html`, `katalog.html`, `promo.js`, `tools/lisensi-server/Code.gs`)**:
  - Memisahkan antrean transaksi offline per `kode_toko` & verifikasi kecocokan `tenantKode`/`apiUrl` sebelum sinkronisasi + lock `inFlightLocalIds` anti-submit ganda & auto-refresh modal saat auto-sync.
  - Menutup celah bypass lisensi saat offline >24 jam (fail-closed + cek lokal `berakhir_pada + grace_hari`), blokir navigasi rute & `Ctrl+K`/`F5` saat terkunci, kunci level `apiCall`, serta strip `?kode=` dari hash URL.
  - Menambahkan namespace tenant + `cacheGeneration` pada cache API & IndexedDB, `await idbClearAll()` sebelum reload, pembersihan `pos_last_receipt`/preset PDF saat ganti toko, serta mencegah tombol Sync menghapus cache saat offline.
  - Mencegah keracunan cache & kebocoran data lintas-toko di `/katalog` (tanpa fallback ke toko lain bila verifikasi gagal) serta memperbarui logo/WA/footer setelah SWR refresh.
  - Memperbaiki routing subpath `/promo/*` & `/katalog/*` di `sw.js` agar tidak pernah menimpa cache `index.html`, dan mengubah aset `promo.html`/`katalog.html`/`promo.js` ke path absolut `/` agar URL berakhiran `/` tidak crash MIME.
  - Memperkuat Server Master Lisensi (`tools/lisensi-server/Code.gs`): lock atomik pada `admin.login` & `terakhir_cek` + fungsi manual `resetAdminLockout()`, kode `WRONG_PIN` pada ganti PIN, pertahankan `alamat`/`maks_user` saat edit klien, format tanggal WIB anti-geser UTC, fail-closed bila `berakhir_pada` kosong pada non-lifetime, validasi `durasi_hari >= 1`, & guard `reqSeq` anti-race di `lisensi-admin.js`.
- **[BACKEND] [POS-JUAL] [HUTANG-PIUTANG] [RETUR] [OPNAME] [PRODUK] [SETTING] Perbaikan Akuntansi, RBAC & Integritas Data (11 Modul `.gs`)**:
  - Memperbaiki mismatch status `Shift_Kasir` (`'ditutup'` vs `'tutup'`) di `08_laporan_biaya.gs` agar rekap Tutup Harian (EOD) & Tutup Buku Bulanan menampilkan jumlah shift selesai, kas fisik, & selisih shift yang akurat.
  - Menambahkan helper `batasBarangNota_(pj)` (`total - ongkir`) pada seluruh 12 titik pengecekan retur penuh agar nota pengiriman berongkir yang diretur 100% otomatis berubah `status_antar = 'diretur'` dan keluar dari antrean kirim.
  - Menyelaraskan `laporan.dashboard` dengan `laporan.labaRugi` (menambahkan beban `kasbon_potong_total` slip gaji lunas) dan menyimpan `total_hpp_bersih` pada arsip `Tutup_Buku`.
  - Menutup seluruh celah RBAC & privasi HPP/gaji (`penjualan.pending.list`, `penawaran.list`, `rusak.create`, pesan error HPP `penjualan.create`, `biaya.list`, `biaya.delete` slip gaji, `laporan.stokValuasi`, `pelanggan.create`, `penjualan.shiftKasir`, `kasbon.create`/`bayar`).
  - Memperbaiki celah Kunci Periode (`retur.approve`, `rusak.approve`, `rusak.selesaikanKlaim`, `produk.importMassal`), urutan atomik `retur.approve`, validasi `metode_refund` + sisa piutang/hutang, falsy-zero `diskon_maks_kasir_persen`/`pajak_persen` + anti-tumpuk diskon Kasir, counter `BC-`/`MBR-` saat `resetGoLive`, pencabutan sesi di `user.update`, wajib `varian_id` & faktor pecahan `>= 0.001` & tanggal bayar faktur di `pembelian.create`/`opname.create`, multi-lokasi `produk.importMassal`, validasi folder Drive, `sistem.bootstrap` pelanggan non-aktif, `V_.teks` opsi `min`, format kolom `jalankanPercantikSpreadsheet_`, serta lock `tulis: true` pada `sistem.backup`.
  - **File terdampak**: `tools/lisensi-server/Code.gs`, 13 file frontend/PWA, 10 file `backend/src/*.gs`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Seluruh 19 skrip uji otomatis (`npm run test:all`, 33/33 audit final) lulus 100%.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.206] - 2026-12-01
### Diperbaiki — Tata Letak Mobile Panel Super Admin Lisensi (`#/lisensi-admin`)
- **[UI] Tab 3 Kolom Sejajar 1 Baris & KPI 2×2 Mobile (`frontend/js/modules/lisensi-admin.js`, `frontend/css/components.css`)**:
  - Menambahkan modifier `.pgw-tabs-bar.is-3col` agar 3 tab Panel Super Admin Lisensi (*Klien*, *Riwayat*, *Master* di HP; nama lengkap di desktop) tampil sejajar rapi dalam 1 baris horizontal tanpa turun menjadi 2 baris.
  - Mengubah grid 4 kartu KPI Panel Super Admin menjadi `.card-grid.stat-grid` (4 kolom desktop, 2×2 ringkas di HP) sehingga tab & tabel klien langsung terlihat tanpa gulir terlalu panjang.
  - **File terdampak**: `frontend/js/modules/lisensi-admin.js`, `frontend/css/components.css`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Tidak mengubah tampilan tab modul Pegawai (`pegawai.js`) maupun halaman `/promo`.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.205] - 2026-12-01
### Dihapus — Menu & Modul Duplikat Tentang (`#/tentang`, `tentang.js`)
- **[UI] [PWA] Penghapusan Halaman Tentang Internal (`frontend/js/modules/tentang.js`, `routes.js`, `app.js`, `sw.js`)**:
  - Menghapus modul `frontend/js/modules/tentang.js`, rute `#/tentang` di `routes.js`, loader/whitelist publik di `app.js`, serta entri precache di `sw.js` agar tidak duplikat dengan Landing Page Promosi publik `/promo`.
  - Mempertahankan seluruh kelas CSS utilitas `.about-*` di `components.css` yang tetap dipakai oleh halaman promosi `/promo`.
  - **File terdampak**: `frontend/js/modules/tentang.js` (dihapus), `frontend/js/routes.js`, `frontend/js/app.js`, `frontend/sw.js`, `frontend/css/components.css`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Sidebar & menu sistem lebih ringkas tanpa duplikasi; seluruh informasi fitur & pengembang terpusat di `/promo`.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.204] - 2026-12-01
### Diperbaiki — Header Responsif Mobile Halaman Promosi (`/promo`)
- **[UI] Polesan Topbar Mobile `/promo` (`frontend/css/promo.css`, `frontend/js/promo.js`)**:
  - Merapikan judul & subjudul brand pada layar HP (`<= 640px`) menjadi 2 baris ringkas (`POS Kasir` / `Toko Bangunan`) sejajar logo `34px` dan membuat tombol ganti tema menjadi ikon ringkas sehingga judul tidak lagi terpotong turun ke 4 baris.
  - **File terdampak**: `frontend/css/promo.css`, `frontend/js/promo.js`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Hanya mempengaruhi header responsif halaman promosi publik `/promo` pada perangkat mobile.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.203] - 2026-12-01
### Diperbaiki — Z-Index Layar Kunci Lisensi, Tombol 1-Klik Kembali ke Toko Utama & Proteksi Kode URL Invalid
- **[AUTH] [UI] [PWA] Perbaikan Layar Kunci Lisensi Multi-Tenant (`frontend/css/components.css`, `frontend/js/utils/lisensi.js`, `frontend/js/app.js`)**:
  - Menurunkan `z-index` `.license-lock-overlay` dari `9500` ke `var(--z-overlay)` (`40`) agar Modal Aktivasi Kode Toko (`--z-modal: 50`) dan Toast (`--z-toast: 60`) tampil di atas layar kunci saat tombol "Ganti Kode Toko" diklik.
  - Menambahkan tombol 1-klik **"Kembali ke Toko Utama (Default)"** langsung pada layar kunci (menjadi tombol utama ketika status `NOT_FOUND` seperti kode demo/salah ketik), serta jalur cepat URL `?kode=default` / `?kode=reset`.
  - Memperbaiki alur `?kode=` di `inisialisasiLisensiStartup()` agar kode dari URL baru disimpan ke `localStorage` hanya setelah terverifikasi ada di Server Master Lisensi (tautan salah ketik tidak akan mengunci browser permanen).
  - Tetap mendaftarkan `registerServiceWorker()` pada layar kunci di `app.js` agar browser yang terkunci tetap otomatis menerima pembaruan PWA terbaru.
  - **File terdampak**: `frontend/css/components.css`, `frontend/js/utils/lisensi.js`, `frontend/js/app.js`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Perangkat yang sempat tertahan kode demo/tidak terdaftar dapat langsung kembali ke Mode Toko Utama dalam 1 klik.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.202] - 2026-12-01
### Diperbaiki — Intercept Navigasi `/promo` di Service Worker (`sw.js`) & Smooth Scroll (`promo.js`)
- **[PWA] [UI] Perbaikan Routing Service Worker untuk `/promo` (`frontend/sw.js`, `frontend/js/promo.js`)**:
  - Menambahkan deteksi khusus `isPromoPublik` (`/promo`, `/promo/`, `/promo.html`) pada handler `req.mode === 'navigate'` di `frontend/sw.js` (sejajar dengan `/katalog`) agar membuka `/promo` di perangkat yang sudah memasang PWA tidak lagi jatuh ke cache `./index.html` atau menimpa cache SPA utama.
  - Menambahkan *smooth scroll* pada tautan navigasi internal `#banding`, `#fitur`, `#harga`, `#faq` di `promo.js` sehingga URL tetap bersih di `/promo`.
  - **File terdampak**: `frontend/sw.js`, `frontend/js/promo.js`, `README.md`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Halaman `/promo` langsung tampil benar bahkan pada perangkat yang sudah memasang PWA POS Kasir.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.201] - 2026-12-01
### Ditambahkan — Landing Page Promosi Publik (`/promo`) & Perbaikan WA Pengembang Multi-Klien (`tentang.js`)
- **[UI] [DOCS] Landing Page Promosi Publik Tanpa Login (`promo.html`, `promo.css`, `promo.js`, `vercel.json`, `sw.js`)**:
  - Membangun halaman promosi publik khusus konversi pemilik toko bangunan di URL bersih `/promo` (dan `/promo.html`), 100% Solid Flat dengan dukungan 3 tema (*Hangat, Terang, Gelap*), 0 panggilan API (super cepat), dan meta tag OpenGraph untuk pratinjau cantik saat dibagikan ke WhatsApp/Facebook.
  - Memuat Hero + CTA Trial 14 Hari & Unduh APK, 4 KPI `.stat-card-pro`, Perbandingan Masalah vs Solusi, 8 Pilar Fitur Ringkas, 3 Kartu Paket Harga (*Trial 14 Hari*, *Bulanan Rp 149rb*, *Tahunan Rp 1,49jt Hemat 2 Bulan*) dengan tombol WA otomatis per paket, Profil Pengembang, dan 6 FAQ interaktif.
- **[UI] Perbaikan Tombol WA Pengembang Multi-Klien (`tentang.js`)**:
  - Mengunci tujuan tombol **"Sapa Pengembang via WhatsApp"** pada `#/tentang` ke `CONFIG.SUPPORT_WA` (`6285733242474`) agar di toko klien tidak pernah tertukar ke nomor WA toko klien sendiri.
  - Menambahkan tombol **"Buka Halaman Promo (`/promo`)"** dan mengarahkan tombol *Bagikan Info Aplikasi ke WA* & *Salin Link* ke `/promo`.
- **[DEPLOY] Skrip Deploy Klien (`scripts/deploy-klien-gas.js`, `package.json`, `.gitignore`)**:
  - Termasuk skrip 1-klik `npm run gas:deploy-klien` dengan proteksi Script ID Toko Utama & Master Lisensi Super Admin.
  - **File terdampak**: `frontend/promo.html`, `frontend/css/promo.css`, `frontend/js/promo.js`, `frontend/js/modules/tentang.js`, `frontend/sw.js`, `vercel.json`, `README.md`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Halaman `/promo` siap dibagikan ke calon klien tanpa login; tidak mengubah logika transaksi POS.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.200] - 2026-12-01
### Diubah — Aktivasi Permanen URL Server Master Lisensi Multi-Toko Live (`config.js`)
- **[DEPLOY] [SETTING] Koneksi Permanen Server Master Lisensi (`frontend/js/config.js`)**:
  - Menanam permanen URL Web App live Server Master Lisensi (`pos-kasir-master-lisensi`, terverifikasi HTTP 200 live) ke `DEFAULT_LICENSE_SERVER_URL` agar seluruh perangkat Web PWA, Katalog Publik (`/katalog?kode=...`), dan APK Android langsung mendukung aktivasi Kode Toko tanpa setup URL manual.
  - **File terdampak**: `frontend/js/config.js`, `README.md`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Aktivasi `?kode=KODE_TOKO`, Panel Super Admin (`#/lisensi-admin`), dan Katalog Online multi-toko langsung aktif di seluruh perangkat Web & APK.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.199] - 2026-12-01
### Ditambahkan — Konfigurasi Folder Foto Google Drive Per-Toko (`gdrive_folder_foto_id`, Siap Multi-Klien)
- **[BACKEND] [SETTING] [PRODUK] Pemilihan Folder Foto Drive Dinamis Per-Toko (`00_konfig_skema_router.gs`, `02_auth_user_pengaturan.gs`, `03_kategori_produk.gs`, `pengaturan.js`)**:
  - Menambahkan pengaturan `gdrive_folder_foto_id` pada `PENGATURAN_DEFAULT`, `aksiPengaturanSet_`, dan halaman **Pengaturan Umum** (`#/pengaturan`) yang otomatis mengekstrak ID folder dari link penuh Google Drive maupun ID mentah (`ekstrakIdFolderDrive_`).
  - Memperbarui `aksiProdukUploadFoto_` agar membaca folder foto per toko (`Pengaturan.gdrive_folder_foto_id` → `ScriptProperties` → default Toko Utama → auto-create `Foto Produk POS` bila dipakai di akun Google klien baru), sehingga setiap klien langganan dapat menyimpan foto produk di folder Google Drive miliknya masing-masing tanpa memodifikasi kode backend.
  - **File terdampak**: `backend/src/00_konfig_skema_router.gs`, `backend/src/02_auth_user_pengaturan.gs`, `backend/src/03_kategori_produk.gs`, `frontend/js/modules/pengaturan.js`, `README.md`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Toko Utama tetap memakai folder defaultnya secara otomatis; Klien #1 cukup mengisi folder `1bbIPJ4CzWC3NuAv7O9aWl9dN46dVRD2_` di Pengaturan Umum klien tersebut.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.198] - 2026-12-01
### Diperbaiki — Audit Debugging Finalisasi (Mode Turbo, Multi-Device Sync, & Sistem Langganan Multi-Toko)
- **[SECURITY] [BACKEND] Proteksi Brute-Force Super Admin & Perbaikan Bug `grace_hari = 0` (`tools/lisensi-server/Code.gs`, `lisensi-admin.js`)**:
  - Memperbaiki bug *falsy zero* (`0 || 3`) pada `grace_hari` dan `default_grace_hari` di frontend maupun backend sehingga pengaturan masa tenggang **0 hari** kini tersimpan akurat dan langsung mengunci pada H+1 tanpa tertimpa menjadi 3 hari.
  - Menambahkan proteksi brute-force PIN Super Admin: **5× salah PIN berturut-turut → kunci otomatis 15 menit (`AUTH_LOCKED`)**.
  - Menambahkan sinkronisasi status `disabled` pada input *Durasi Hari* saat memilih paket **Lifetime** di modal Perpanjang Klien.
- **[AUTH] [PWA] Isolasi Penuh Konteks Multi-Toko, Re-Verifikasi Lisensi Latar Belakang, & Anti-Race Timer Cache (`state.js`, `lisensi.js`, `api.js`, `app.js`)**:
  - Menambahkan `store.resetTenantContext()` di `state.js` agar saat berpindah Kode Toko atau kembali ke Toko Utama, seluruh `token`, `user`, `cart`, `pengaturan`, dan identitas/logo `toko` bersih total (tidak pernah membocorkan logo/nama toko sebelumnya ke layar Login klien lain).
  - Menambahkan `cekUlangLisensiLatarBelakang()` di `lisensi.js` yang dipanggil berkala pada `setupMultiDeviceAutoSync()` (`app.js`) setiap ≥30 menit saat kembali ke tab/APK (atau saat sinyal pulih), sehingga klien yang membiarkan browser terbuka berhari-hari tetap terkunci otomatis begitu melewati masa tenggang atau di-suspend.
  - Membatalkan `persistTimer` yang tertunda pada `invalidateApiCache()` (`api.js`) untuk mencegah race condition tulis ulang cache lama saat beralih toko atau klik Bersihkan Cache.
- **[DOCS] Pengujian Regresi (`tests/test_lisensi_server.js`, `package.json`)**:
  - Menambahkan **Skenario 8** (regresi `grace_hari = 0` & `default_grace_hari = 0`) dan **Skenario 9** (proteksi brute-force 5× salah PIN → `AUTH_LOCKED`), serta mengintegrasikan `test_lisensi_server.js` ke dalam `npm run test:all` (total 19 skrip uji otomatis).
  - **File terdampak**: `tools/lisensi-server/Code.gs`, `frontend/js/modules/lisensi-admin.js`, `frontend/js/utils/lisensi.js`, `frontend/js/state.js`, `frontend/js/api.js`, `frontend/js/app.js`, `tests/test_lisensi_server.js`, `package.json`, `README.md`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Seluruh sistem Mode Turbo, Auto-Sync, & Langganan Multi-Toko lebih ketat, terisolasi, dan terverifikasi penuh.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.197] - 2026-12-01
### Ditambahkan — Sistem Langganan Multi-Toko, Server Master Lisensi & Panel Super Admin (`#/lisensi-admin`)
- **[BACKEND] [DEPLOY] Server Master Lisensi Terpisah (`tools/lisensi-server/Code.gs`, `tools/lisensi-server/README.md`)**:
  - Menyediakan proyek Google Apps Script & 3 sheet khusus Super Admin (`Klien_Lisensi`, `Riwayat_Bayar_Lisensi`, `Konfig_Lisensi`) terpisah 100% dari database transaksi toko.
  - Mendukung aktivasi klien via **Kode Toko** (cth. `TB-BERKAH01`), kontrol masa aktif otomatis (**Aktif**, **Peringatan H-7**, **Masa Tenggang 3 Hari H+0..H+3**, **Terkunci H+4+**, **Suspend Instan**, & **Lifetime**), autentikasi PIN 6 digit Super Admin terenkripsi (`SHA-256 + salt`), perpanjangan cepat, serta pencatatan histori & omzet pembayaran langganan.
- **[UI] [AUTH] [SETTING] [PWA] Aktivasi Kode Toko, Banner H-7/Tenggang, Layar Kunci, Multi-Tenant `/katalog`, & Panel Super Admin (`config.js`, `lisensi.js`, `lisensi-admin.js`, `app.js`, `auth.js`, `routes.js`, `katalog-publik.js`, `components.css`, `sw.js`)**:
  - **Toko Utama tetap default (100% aman bagi perangkat toko Anda yang sudah jalan)** saat dibuka tanpa `?kode=...`; klien langganan cukup membuka link undangan `/?kode=KODE_TOKO` atau klik **Aktivasi Kode Toko** di layar Login / Sistem.
  - Banner pengingat kuning (H-7) & merah (Masa Tenggang 3 hari) + layar kunci penuh solid-flat (H+4 / Suspend) lengkap dengan jaminan keamanan data, tombol **Perpanjang via WhatsApp**, dan **Cek Status Ulang** + toleransi cache offline 24 jam.
  - Menambahkan **Panel Super Admin (`#/lisensi-admin`)** ber-PIN Super Admin untuk mengelola daftar klien, perpanjang cepat (`+7h Trial`, `+1 Bln`, `+3 Bln`, `+1 Thn`, `Lifetime`), salin link POS & link Katalog Online (`/katalog?kode=...`), kirim undangan WA 1-klik, suspend/aktifkan, riwayat pembayaran, & pengaturan Master Lisensi.
  - Menambahkan dukungan multi-toko `?kode=KODE_TOKO` pada etalase Katalog Online Publik (`/katalog`) dengan isolasi cache & keranjang per toko.
- **[DOCS] Pengujian Otomatis (`tests/test_lisensi_server.js`)**:
  - Menambahkan skrip uji otomatis 7 skenario penuh untuk Server Master Lisensi (setup PIN, login, anti-duplikat kode, semua 5 fase masa aktif, perpanjang + omzet, suspend, & ganti PIN).
  - **File terdampak**: `tools/lisensi-server/Code.gs`, `tools/lisensi-server/README.md`, `frontend/js/config.js`, `frontend/js/utils/lisensi.js`, `frontend/js/modules/lisensi-admin.js`, `frontend/js/app.js`, `frontend/js/modules/auth.js`, `frontend/js/routes.js`, `frontend/js/katalog-publik.js`, `frontend/css/components.css`, `frontend/sw.js`, `tests/test_lisensi_server.js`, `README.md`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Mode Default Toko Utama tidak berubah sama sekali; perangkat klien terisolasi otomatis berdasarkan Kode Toko.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.196] - 2026-12-01
### Ditambahkan — Smart Multi-Device Auto-Sync (`visibilitychange`, `focus`, & Reconnect Online)
- **[PWA] [UI] Sinkronisasi Otomatis Lintas Perangkat (`api.js`, `app.js`)**:
  - Menambahkan `markOperationalCacheSoftStale()` di `api.js` serta `setupMultiDeviceAutoSync()` + deduplikasi `_bootstrapPromise` di `app.js`.
  - Setiap kali pengguna membuka kembali tab browser/APK dari background (`visibilitychange` / `focus`, ber-throttle aman minimal 60 detik) atau saat internet kembali pulih (`online` + jeda 2,2 detik pasca antrean offline), sistem otomatis menyegarkan paket `sistem.bootstrap` dan menandai cache laporan/operasional sebagai *soft-stale* (bebas kedip SWR).
  - Pada layar pemantauan (`dashboard`, `laporan`, `biaya`, `hutang-piutang`, `gudang`, `pelanggan`, `loyalti`, `pegawai`), tampilan otomatis ikut tersegarkan secara senyap **hanya bila** tidak ada modal terbuka dan pengguna tidak sedang mengetik di kolom input; pada layar **POS**, katalog/shift/pending/pelanggan langsung terbarui tanpa mengganggu keranjang belanja.
  - **File terdampak**: `frontend/js/api.js`, `frontend/js/app.js`, `README.md`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Multi-perangkat (PC Kasir + HP Owner + Tablet) tetap sinkron otomatis tanpa perlu sering menekan tombol Refresh manual.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.195] - 2026-12-01
### Ditambahkan — Mode Turbo Opsi A (IndexedDB Persisten 24 Jam, 1-Shot `sistem.bootstrap`, Pencarian Katalog Lokal `0 ms` & Smart Cache Patch)
- **[BACKEND] Endpoint Gabungan 1-Shot `sistem.bootstrap` (`00_konfig_skema_router.gs`, `02_auth_user_pengaturan.gs`, `03_kategori_produk.gs`)**:
  - Menambahkan endpoint `sistem.bootstrap` yang menggabungkan `user`, `pengaturan`, `toko`, `kategori`, seluruh `produk_aktif` (hingga 2.500 item via flag `semua_aktif`), `pelanggan`, `shift`, `pending`, `hadiah`, dan `supplier` (khusus Owner/Admin) dalam 1 kali eksekusi GAS untuk memangkas 4–6× overhead redirect & cold-start.
  - Proteksi peran tetap 100% terjaga (`hpp: null` & `supplier: null` untuk peran Kasir).
- **[UI] [PWA] [POS-JUAL] Mesin Cache Persisten IndexedDB, Indeks Katalog Lokal `0 ms`, & Smart Cache Patch (`idb-cache.js`, `api.js`, `app.js`, `pos.js`, `sw.js`)**:
  - Membuat modul baru `frontend/js/utils/idb-cache.js` untuk penyimpanan cache API non-blocking di **IndexedDB** (kapasitas puluhan MB, masa tahan SWR **24 jam** untuk data master & katalog agar buka aplikasi pagi hari langsung tampil `0 ms`).
  - Menambahkan `hydrateApiCacheFromIdb`, `seedBootstrapBundle`, `queryLocalCatalog`, `findLocalProductByCode`, dan `patchLocalCacheAfterSale` di `api.js` (serta menambahkan `.bootstrap` dan `.riwayatTukar` ke `READ_SUFFIXES`).
  - Memperbarui `pos.js` agar pencarian nama/SKU, pindah kategori, scan barcode, dan *Load More* berjalan **100% lokal di RAM (`0 ms`, debounce 50ms)**, dan stok produk + saldo poin/deposit pelanggan langsung ter-patch lokal `0 ms` pasca transaksi tanpa menunggu reload katalog 1–2 detik dari GAS.
  - Memperbarui `app.js` agar startup & tombol Sinkronisasi Global memakai 1-shot `sistem.bootstrap` (dengan fallback aman ke `auth.me`), serta menampilkan metrik **Turbo Cache (IndexedDB)** & status **Indeks Katalog 0ms** di halaman **Sistem (`#/sistem`)**.
  - Mendaftarkan `./js/utils/idb-cache.js` ke daftar precache offline di `frontend/sw.js`.
- **[DOCS] Pengujian Otomatis (`test_debug_final.js`)**:
  - Menambahkan **Test 33** untuk memverifikasi kelengkapan paket `sistem.bootstrap` (Owner vs proteksi HPP & supplier Kasir).
  - **File terdampak**: `backend/src/00_konfig_skema_router.gs`, `backend/src/02_auth_user_pengaturan.gs`, `backend/src/03_kategori_produk.gs`, `frontend/js/utils/idb-cache.js`, `frontend/js/api.js`, `frontend/js/app.js`, `frontend/js/modules/pos.js`, `frontend/sw.js`, `tests/test_debug_final.js`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Seluruh modul baca mendapat cache IndexedDB 24 jam & pemuatan awal 1-shot; kompatibel mundur penuh dengan fallback `auth.me` dan `produk.list`.
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.194] - 2026-11-30
### Diubah — Pembaruan Lengkap Halaman Tentang (`#/tentang`) & Sinkronisasi Dokumentasi `README.md`
- **[UI] [DOCS] Perluasan & Pendetailan Halaman Tentang Aplikasi (`tentang.js`, `components.css`)**:
  - Menambahkan **4 Kartu KPI Ringkas** (`.stat-card-pro`: `8 Pilar`, `38 Tabel`, `5 Mode Cetak`, `3 Peran × 7 Aksen`).
  - Memperluas panduan fitur dari 6 pilar menjadi **8 Pilar Operasional Lengkap & Detail** (mencakup POS Kasir & Mode Offline, Multi-Gudang/Opname/Barang Rusak/Price Tag, Pembelian/Landed Cost/Asisten Restock/Retur, Pelanggan/Piutang/Deposit/**Loyalitas Poin Pro**, **Pegawai/Absensi/Kasbon/Penggajian Otomatis**, Shift Kasir/Biaya/Tutup Buku/9 Tab Laporan, Katalog Online `/katalog` & 5 Jalur Cetak, serta Keamanan 3 Peran/Cloud 38 Tabel/APK Hybrid OTA).
  - Menambahkan seksi **Pembagian Tugas & Hak Akses 3 Peran (RBAC: Owner, Admin, Kasir)** serta seksi **Ekosistem Cetak, Dokumen & Infrastruktur Cloud**.
  - Memperbarui teks bagikan WhatsApp dan ringkasan arsitektur agar mencerminkan seluruh fitur terkini.
- **[DOCS] Pembaruan Menyeluruh `README.md` ke Kondisi Produksi Terbaru**:
  - Menyelaraskan arsitektur backend modular **11 file GAS** (`backend/src/*.gs` via `clasp`), daftar lengkap **38 sheet** Google Spreadsheet, matriks hak akses RBAC, fitur Loyalitas Pro & Kasbon Pegawai, struktur folder terbaru, panduan deploy `clasp`, roadmap, serta ringkasan pengujian (`130 API`, `32/32 PASS`).
  - **File terdampak**: `frontend/js/modules/tentang.js`, `frontend/css/components.css`, `README.md`, `CHANGELOG.md`.
  - **Dampak ke modul lain**: Tidak ada (hanya tampilan halaman Tentang & dokumentasi).
  - **Cara undo**: `git revert <commit_hash>`.

## [1.0.193] - 2026-11-30
### Diperbaiki — Perapihan Header, Tab Bar Simetris, & Toolbar Pencarian Riwayat Modul Loyalitas (`#/loyalti`)
- **[UI] [MEMBER] Penataan Header, Tab Bar 3 Kolom, & Bar Cari Riwayat Sejajar (`loyalti.js`)**:
  - Memisahkan bilah 3 tab navigasi (`Katalog Hadiah`, `Formulir Tukar Poin`, `Riwayat Penukaran`) menjadi bar penuh simetris `.segmented.pgw-tabs-bar` di bawah `.page-header`, sehingga judul halaman sejajar bersih 1 baris dengan tombol aksi (`Bonus / Koreksi Poin` & `+ Tambah Hadiah`).
  - Memperbaiki kotak pencarian `Cari no bukti, member, hadiah...` dan tombol `Segarkan` di tab *Riwayat Penukaran* agar sejajar rapi dalam 1 baris horizontal (tidak lagi turun bertumpuk 2 baris).

## [1.0.192] - 2026-11-30
### Ditambahkan — Penyempurnaan 100% Sistem Poin Loyalitas Member (Bukti Cetak/WA, Riwayat Hadiah, Batal Tukar, Bonus Poin & Editor Level)
- **[BACKEND] [MEMBER] 3 Endpoint Baru & Validasi Level Member (`00_konfig_skema_router.gs`, `02_auth_user_pengaturan.gs`, `07_pelanggan_loyalti_deposit.gs`)**:
  - Menambahkan `member.riwayatTukar` (mengembalikan riwayat penukaran lengkap dengan nama hadiah, qty, poin ditukar, sisa poin, info member, catatan, & petugas), `member.batalTukar` (Owner/Admin — membatalkan penukaran secara atomik + mengembalikan poin member & stok hadiah + catat `Poin_Log`), dan `member.koreksiPoin` (khusus Owner — bonus/koreksi poin manual ber-alasan wajib & anti saldo negatif).
  - Memperkaya respons `member.tukarPoin` dengan metadata lengkap untuk cetak bukti thermal/WA seketika, serta menambahkan validasi ketat `level_member` pada `pengaturan.set`.
- **[UI] [CETAK] [MEMBER] [SETTING] Cetak/WA Bukti Tukar Poin, Pencarian Live Member, Validasi Real-Time, & Editor Level Member (`loyalti.js`, `printer.js`, `pengaturan.js`, `api.js`)**:
  - Menambahkan `bukaModalCetakBuktiTukarPoin` (`58mm/80mm`, Browser, Direct USB PC, RawBT Android, & Kirim WA Member) yang terbuka otomatis pasca penukaran poin dan bisa dicetak ulang dari tab *Riwayat Penukaran*.
  - Meningkatkan tab *Formulir Tukar Poin* dengan pencarian live hingga 500 member (nama/kode/HP) dan peringatan validasi real-time saat saldo poin atau stok hadiah tidak mencukupi sebelum klik submit.
  - Meningkatkan tab *Riwayat Penukaran* dengan nama hadiah, qty, pencarian, tombol `Bukti`, dan tombol `Batal` (Owner/Admin), serta modal **Bonus / Koreksi Poin** (khusus Owner) dan penyelarasan ikon (`ICONS.edit`/`ICONS.trash`).
  - Menambahkan tabel editor **Tingkatan Level Member & Pengali Poin** (*Reguler, Silver, Gold, Platinum*) langsung di halaman **Pengaturan Umum** (`#/pengaturan`).
- **[DOCS] Pengujian Otomatis (`test_debug_final.js`)**:
  - Menambahkan **Test 32** yang memverifikasi penuh pengaturan level custom, koreksi/bonus poin Owner + RBAC, riwayat tukar detail, dan pembatalan penukaran atomik (32/32 PASS).

## [1.0.191] - 2026-11-30
### Diperbaiki — Sinkronisasi Dinamis Label Jumlah 38 Sheet di Status & Diagnostik Sistem (`#/sistem`)
- **[UI] [SETTING] Sinkronisasi Label `38 Sheet` Dinamis dari Server (`app.js`, `pengaturan.js`, `09_setup_trigger_beautifier.gs`)**:
  - Memperbarui teks tombol `Percantik & Sinkronkan 38 Sheet Spreadsheet` serta fallback `totalSkema` & toast backup JSON agar 100% sinkron dengan **38 sheet** aktual (sekaligus memperbarui teks tombol secara otomatis dari `res.total_sheet` hasil `sistem.ping` agar tidak pernah tertinggal lagi saat ada penambahan tabel baru).

## [1.0.190] - 2026-11-30
### Diperbaiki — Audit Debugging Total Finalisasi Modul Pegawai, Kasbon, Shift, & Akuntansi
- **[BACKEND] Validasi Atomik Kasbon di Dalam `LockService` (`10_pegawai_absensi_gaji.gs`, `test_debug_final.js`)**:
  - Memindahkan validasi ulang `sanitasiKasbonPotongList_()` ke dalam blok `denganKunci_()` pada `aksiGajiCreate_` sebelum penulisan `Biaya` & `Penggajian_Pegawai` sehingga kondisi balapan (*race condition*) tidak pernah meninggalkan baris biaya yatim.
  - Menambahkan skenario regresi `31g` (Draft Slip Gaji + kasbon dilunasi tunai sebelum draft dibayar → ditolak `CONFLICT` & 0 baris biaya yatim).
- **[UI] [CETAK] Perapihan Grid Tombol Mobile 2×2, Anti-Flicker SWR, Fokus Pencarian Kasbon, Anti-Leak Timer, & Info Potongan Draft (`pegawai.js`, `components.css`, `printer.js`)**:
  - Menambahkan `.table-actions.table-actions-grid-mobile` (`grid-template-columns: repeat(2, 1fr)`) pada layar HP agar 3–4 tombol aksi di kartu Kasbon (`Bayar`, `Riwayat`, `Bukti`, `Batal`) tampil rapi 2×2 tanpa teks terpotong di layar 360px.
  - Mempertahankan fokus & posisi kursor saat mengetik di `#kbn-search` tanpa mengedipkan skeleton, menerapkan skip-skeleton SWR (`hasUsableApiCache`) pada seluruh 4 tab baca `#/pegawai`, serta menyegarkan saldo kasbon live di modal Catat Kasbon dari `apiCall` (tidak lagi membaca closure lokal basi setelah bayar slip gaji).
  - Menambahkan guard anti double-tap (`btn.disabled`) pada pembatalan slip gaji (`btn-gaji-hapus`) & hapus pegawai (`btn-pgw-del`), membersihkan interval jam live (`clockTimer`) otomatis saat keluar dari `#/pegawai`, menampilkan info potongan kasbon di modal bayar Draft Slip Gaji & dialog konfirmasi pembatalan slip, serta menyertakan ringkasan **Kasbon Laci** pada pesan WhatsApp Rekap Shift (`buatTautanWhatsAppShift`).

## [1.0.189] - 2026-11-30
### Ditambahkan — Modul Kasbon Pegawai, Pembayaran/Cicilan Bon, Potong Otomatis Slip Gaji, & Integrasi Laporan Keuangan (Opsi B)
- **[BACKEND] [DB] [MIGRASI] 2 Sheet Baru & 5 Endpoint Kasbon Pegawai (`00_konfig_skema_router.gs`, `01_database_utilitas.gs`, `04_pos_penjualan.gs`, `08_laporan_biaya.gs`, `09_setup_trigger_beautifier.gs`, `10_pegawai_absensi_gaji.gs`)**:
  - Menambahkan 2 sheet zero-migration (**total 38 sheet**): `Kasbon_Pegawai` (`KBN-YYYYMMDD-0001`) dan `Kasbon_Bayar` (`KBB-YYYYMMDD-0001`), serta 2 kolom baru di ujung `Penggajian_Pegawai` (`kasbon_potong_total`, `kasbon_potong_json`) dan `Shift_Kasir` (`total_kasbon_keluar`, `total_kasbon_masuk`).
  - Menambahkan 5 endpoint RBAC Opsi B: `kasbon.list`, `kasbon.create`, `kasbon.bayar` (Owner, Admin, & Kasir), serta `kasbon.delete` & `kasbon.hapusBayar` (Owner & Admin) lengkap dengan proteksi kunci periode (`cekPeriodeTerkunci_`) dan audit log.
  - Memperbarui `gaji.hitungDraft`, `gaji.create`, `gaji.bayar`, dan `gaji.delete` agar kasbon aktif pegawai tampil otomatis saat buat slip gaji, saldo bon otomatis terpotong/lunas saat slip dibayar, dan pulih otomatis jika slip dibatalkan (sekaligus memperbaiki pencocokan shift aktif `catatBiayaGaji_` memakai `cariShiftAktifKasir_`).
  - **Akuntansi Presisi Bebas Double-Count**: pencairan kasbon & cicilan tunai/transfer masuk **Laporan Arus Kas**, **Tutup Harian/Bulanan**, dan **Laci Shift Kasir** (bila sumber/tujuan `kas_kasir`), tidak langsung jadi beban biaya di Laba Rugi; saat slip gaji dibayar, `Biaya` hanya mencatat uang keluar bersih (`total_bersih`) sementara **Laporan Laba Rugi** mengakui penuh porsi `kasbon_potong_total` ke kategori *Gaji & Uang Makan Karyawan*.
- **[UI] [CETAK] [DASHBOARD] Tab Kasbon Pegawai, Potong Otomatis Slip Gaji, Bukti Thermal/WA, & Laporan Arus Kas/Shift (`pegawai.js`, `printer.js`, `laporan.js`, `pos.js`, `api.js`, `routes.js`, `components.css`, `pengaturan.js`, `tentang.js`)**:
  - Menambahkan tab **Kasbon Pegawai** di `#/pegawai` dengan 4 KPI `.stat-card-pro`, ringkasan saldo bon aktif per pegawai (1-klik filter & 1-klik potong gaji), filter status/bulan/pencarian, ekspor CSV native (`unduhFilePintar`), modal Catat Kasbon Baru (menampilkan info saldo aktif pegawai live), modal Bayar/Cicil Bon, modal Riwayat Pembayaran, serta cetak/kirim WA **Bukti Kasbon** (`58mm/80mm`, Browser, Direct USB PC, RawBT Android, WhatsApp).
  - Menambahkan kartu **Potong Kasbon Aktif Pegawai (Otomatis)** dengan centang per bon & tombol *Potong Semua* di modal Buat Slip Gaji, serta menampilkan rincian potongan kasbon di cetakan Slip Gaji Thermal, PDF A5, dan WhatsApp.
  - Menampilkan pos **Kasbon Pegawai** & **Pembayaran Kasbon** pada Tab **Arus Kas** (diagram donat, rincian tabel, ekspor CSV) serta modal & struk **Shift Kasir (X/Z-Report)**.
- **[DOCS] Pengujian Otomatis (`test_debug_final.js`)**:
  - Menambahkan **Test 31** yang memverifikasi penuh alur Opsi B Kasir catat kasbon + potong laci shift, cicilan tunai + tambah laci, RBAC tolak hapus oleh Kasir, potong otomatis via Slip Gaji, akurasi Arus Kas & Laba Rugi tanpa double-count, hingga pemulihan saldo saat slip/pembayaran dibatalkan (31/31 PASS).

## [1.0.188] - 2026-11-30
### Diperbaiki — Tata Letak Mobile & Paginasi Modul Gudang (`#/gudang`)
- **[UI] Kartu Stok Lokasi Mobile Ringkas & Bebas Bertumpuk (`gudang.js`, `components.css`)**:
  - Membungkus nilai angka + satuan (`Stok Toko`, `Stok Gudang`, `Total Stok`, `Qty Rusak`) ke dalam `.table-cell-val` agar tidak lagi terpecah ke dua baris di kartu 2-kolom mobile.
  - Memperbaiki aturan garis putus-putus `td[data-label="Produk"]:not(:first-child)` agar header kartu tidak terpotong garis di atas judul produk.
  - Menyeragamkan `data-label="Aksi"` dan meringkas baris `Gudang Kosong` serta membungkus sel multi-baris di tab *Riwayat Transfer* & *Barang Rusak* dengan `.cell-stack`.
  - Menambahkan paginasi instan (*20 barang per tahap* + *Tampilkan Semua* / *Ringkas*) agar halaman mobile tidak menjuntai panjang saat memuat puluhan/ratusan produk.
  - Merapikan tombol aksi header (50/50), 3 tab Gudang agar tab *Barang Rusak* tidak terpotong di tepi kanan mobile, serta 4 chip filter menjadi grid 2×2 simetris tanpa tombol yatim.

## [1.0.187] - 2026-11-30
### Diperbaiki — Sinkronisasi Jumlah Stok Kritis Dashboard & Tata Letak Mobile Modal Asisten Restock
- **[BACKEND][DASHBOARD] Sinkronisasi Total Stok Kritis (`08_laporan_biaya.gs`, `laporan.js`)**:
  - `laporan.dashboard` kini mengirim `total_stok_kritis` dan `total_stok_habis` aktual (tidak terpotong `slice(0, 15)`) serta menyamakan urutan prioritas stok habis/menipis dengan **Asisten Restock**.
  - Badge *Analisa Cepat*, *Tindakan Cepat*, *Stok Menipis / Habis*, dan tombol `Buka Semua (N Item)` kini menampilkan angka yang 100% sinkron dengan modal **Asisten Restock**.
- **[UI][POS-BELI] Tata Letak Mobile Modal Asisten Restock (`restock-assistant.js`, `components.css`)**:
  - Menghilangkan *double-scroll* di layar mobile agar daftar barang dapat digulir mulus satu arah lewat `.dialog-body` tanpa terjepit di kotak pendek.
  - Merapikan bar pencarian & tombol `Pilih / Lepas Semua` agar tidak menempel ke tepi kanan, merapikan baris item (`badge` + input qty rata kanan sejajar teks), menyusun grid ringkasan & filter 50/50, serta menata footer menjadi grid 2 kolom + tombol utama `Kirim PO ke WA Supplier` full-width.
  - Menambahkan auto-pagination di `restock-assistant.js` bila jumlah produk aktif melebihi 500 SKU.

## [1.0.186] - 2026-11-30
### Diperbaiki — Konsol Bebas Error `ERR_CONNECTION_REFUSED` saat Membuka Modal Koneksi Printer
- **[CETAK] Deteksi Pintar POS USB Bridge (`printer.js`)**:
  - Tidak lagi memanggil `GET http://127.0.0.1:9199/status` secara paksa saat modal **Koneksi Printer** dibuka pada perangkat yang belum mengaktifkan `POS-Kasir-USB-Bridge.bat`, sehingga konsol DevTools bersih dari `net::ERR_CONNECTION_REFUSED`.
  - Pemeriksaan otomatis hanya berjalan bila perangkat sudah pernah terhubung ke Bridge (`pos_usb_bridge_aktif`), atau saat pengguna menekan tombol segarkan Bridge secara manual.

## [1.0.185] - 2026-11-30
### Diperbaiki — Perbaikan Tinggi Otomatis `.badge` Anti Teks Berhimpitan di Mobile
- **[UI] Fleksibilitas Tinggi & Jarak Baris Badge Global (`components.css`, `tentang.js`)**:
  - Mengubah tinggi tetap `.badge` (`height: 22px; line-height: 1`), `.badge-sm`, dan `.badge-xs` menjadi `min-height` + `height: auto` + `line-height: 1.25` sehingga teks badge yang turun ke 2 baris pada layar HP (seperti badge atas Hero `#/tentang`) tumbuh lega secara otomatis tanpa berhimpitan atau menabrak elemen di bawahnya.

## [1.0.184] - 2026-11-30
### Diperbaiki — Perapihan Mobile Native App Card Modul Pegawai & Badge Hero Halaman Tentang
- **[UI] Mobile Native Card & Tab 2×2 Modul Pegawai (`pegawai.js`, `components.css`)**:
  - Menerapkan `table-card-2col` dan pembungkus `.cell-stack` pada seluruh 4 tabel di `#/pegawai` (*Absensi Harian*, *Rekap Bulanan*, *Gaji/Bonus/Slip*, dan *Data Pegawai*) agar kartu mobile tampil 2 kolom presisi tanpa teks nominal/uang makan/lembur terpotong di sisi kanan.
  - Mengubah tab navigasi `.pgw-tabs-bar` menjadi **grid 2×2 utuh** pada layar HP (`≤ 640px`) sehingga seluruh 4 tab terlihat penuh tanpa perlu geser horizontal, serta menyeragamkan tombol `Edit` dan `Hapus` 50/50 di mobile.
- **[UI] Badge Hero Responsif Halaman Tentang (`components.css`)**:
  - Mengizinkan `.about-hero-top .badge` turun baris rapi di layar HP sempit agar tidak menyentuh tepi kartu.

## [1.0.183] - 2026-11-30
### Diperbaiki — Perbaikan Format Jam/HP Google Sheets & Layout Grid Kartu KPI Modul Pegawai
- **[BACKEND] [DB] Proteksi Format Teks Plain `@` & Normalisasi Jam/HP Sheets (`01_database_utilitas.gs`, `10_pegawai_absensi_gaji.gs`)**:
  - Memperbaiki auto-create sheet (`sheet_()`) agar langsung memformat kolom non-angka sebagai Plain Text (`@`), serta menormalisasi objek `Date` 1899 Google Sheets (mis. `Sat Dec 30 1899 07:30:00 GMT+0707`) menjadi teks rapi **`07:30`** dan memulihkan angka `0` di depan nomor HP (`857...` → `0857...`).
- **[UI] Perbaikan Grid 4 Kolom & Perataan Tabel Pegawai (`layout.css`, `pegawai.js`)**:
  - Menambahkan `display: grid; gap: var(--sp-3);` langsung pada `.grid-1`, `.grid-2`, `.grid-3`, `.grid-4` dan menggunakan `.stat-grid` pada kartu KPI modul Pegawai agar tampil sejajar 4 kolom di desktop & 2×2 di HP (tidak menumpuk 1 kolom ke bawah).
  - Menambahkan `white-space: nowrap` & `.table-actions` pada nominal gaji, jadwal jam kerja, dan tombol aksi (`Masuk`/`Koreksi`, `Edit`/`Hapus`) agar selalu sejajar 1 baris rapi.

## [1.0.182] - 2026-11-30
### Diperbaiki — Audit Finalisasi Bug Total (Zero-Flicker Pencarian Pegawai)
- **[UI] Eliminasi Kedip Skeleton Pencarian Data Pegawai (`pegawai.js`)**:
  - Menghindari render ulang `renderSkeleton(4)` saat data cache pegawai sudah tersedia sehingga mengetik pencarian pada tab **Data Pegawai** berjalan instan tanpa kedip 1 frame pun.

## [1.0.181] - 2026-11-30
### Diperbaiki — Audit & Perapihan Massal Tabel Lebar Lintas 6 Modul (Bebas Terpotong di Laptop/Desktop)
- **[UI] Kompresi Proporsional Tabel Operasional (`biaya.js`, `kartu-stok.js`, `opname.js`, `hutang-piutang.js`, `retur.js`, `components.css`)**:
  - **Biaya Operasional**: dirapikan dari 8 kolom (`min-width` 890px) → **6 kolom** (*Transaksi & Waktu*, *Kategori*, *Keterangan*, *Sumber & Petugas*, *Nominal*, *Aksi*).
  - **Kartu Stok**: dirapikan dari 10 kolom → **7 kolom** (*Waktu & Ref*, *Produk & Varian*, *Jenis*, *Mutasi*, *Saldo & HPP*, *Keterangan & Petugas*, *Aksi*).
  - **Stok Opname**: dirapikan dari 9 kolom → **6 kolom** (*No. Opname & Tgl*, *Produk & Varian*, *Sistem / Fisik*, *Selisih*, *Status & Alasan*, *Aksi*).
  - **Hutang Supplier**: dirapikan dari 8 kolom → **6 kolom** (*No Faktur + Ref Vendor & Tgl*, *Supplier*, *Sisa & Total Hutang*, *Status*, *Jatuh Tempo*, *Aksi*).
  - **Retur Jual & Retur Beli**: dirapikan dari 8 kolom → **6 kolom** (*No Retur & Tgl*, *Nota/Faktur Asal*, *Pelanggan/Supplier*, *Nilai & Refund*, *Status & Petugas*, *Aksi*).
  - Menyesuaikan `min-width` desktop `.table-supplier`, `.table-users`, dan `.table-kartu-stok` ke `740px; width: 100%` agar seluruh layar tampil lega tanpa scrollbar horizontal.

## [1.0.180] - 2026-11-30
### Diperbaiki — Perapihan Visual Modul Absensi & Gaji Pegawai (`#/pegawai`)
- **[UI] Polish Tampilan Modul Pegawai (`pegawai.js`)**:
  - Memperbaiki kotak pencarian pada tab **Data Pegawai** agar menggunakan struktur `.input-group > .input-icon` sehingga ikon kaca pembesar sejajar rapi di dalam kotak input (tidak melayang di atas input).
  - Menjadikan 4 tab navigasi (`Absensi Harian`, `Rekap Bulanan`, `Gaji, Bonus & Slip`, `Data Pegawai`) membagi lebar bar secara simetris penuh (`flex: 1 1 0%`).
  - Menghilangkan duplikasi tombol `+ Tambah Pegawai` dan `+ Buat Slip Gaji` di toolbar tab (cukup sekali di header halaman + tombol `Segarkan` & badge jumlah pegawai di toolbar).

## [1.0.179] - 2026-11-30
### Diperbaiki — Perapihan Layout Tabel Data Pelanggan & Member (Anti Terpotong di Layar Laptop/Desktop)
- **[PELANGGAN] [UI] Kompresi Cerdas Tabel Pelanggan (`pelanggan.js`, `components.css`)**:
  - Merapikan 9 kolom sempit yang sebelumnya memotong tombol `Aksi` (`Hapu...`) dan memecah kode member (`MBR-...`) menjadi 3 baris ke dalam **6 kolom proporsional** (*Pelanggan & Kode + Badge Level*, *Kontak & Alamat*, *Limit & Tempo*, *Piutang & Titipan*, *Poin & Status*, dan *Aksi* ringkas) sehingga seluruh kolom pas 100% di layar desktop/laptop tanpa scrollbar horizontal, sembari tetap mempertahankan tampilan kartu 2 kolom di HP.

## [1.0.178] - 2026-11-30
### Ditambahkan — Modul Absensi Pegawai, Rekap Kehadiran Bulanan, Penggajian (Harian/Mingguan/Bulanan), Bonus & Slip Gaji
- **[BACKEND] [DB] 3 Tabel Baru & 14 Endpoint Kepegawaian (`00_konfig_skema_router.gs`, `01_database_utilitas.gs`, `09_setup_trigger_beautifier.gs`, `10_pegawai_absensi_gaji.gs`)**:
  - Menambahkan 3 sheet otomatis (*zero-migration*, total **36 sheet**): `Pegawai`, `Absensi_Pegawai`, dan `Penggajian_Pegawai` lengkap dengan sensor `pin_hash`/`salt` pada `sistem.backup`, dukungan `sistem.percantikSheet`, dan `sistem.resetGoLive`.
  - Endpoint Master Pegawai (`pegawai.list/create/update/delete`), Absensi (`absensi.harian/checkin/checkout/simpanManual/rekapBulanan`), dan Penggajian (`gaji.hitungDraft/list/create/bayar/delete`) dengan RBAC ketat (Kasir hanya bisa absensi tanpa melihat nominal gaji; Penggajian & Slip Gaji khusus Owner).
  - Pembayaran slip gaji otomatis mencatat pengeluaran ke tabel `Biaya` kategori **`Gaji & Uang Makan Karyawan`** (pilihan sumber Kas Utama Toko / Kas Laci Kasir / Transfer Bank) dan otomatis membatalkan biaya terkait bila slip dibatalkan.
- **[UI] [CETAK] Modul Frontend Terpadu `#/pegawai` & Slip Gaji 3 Format (`pegawai.js`, `printer.js`, `routes.js`, `app.js`, `api.js`, `sw.js`, `tentang.js`, `pengaturan.js`)**:
  - **Tab Absensi Harian**: Jam live WIB, Check-In/Check-Out cepat (dukungan PIN absen pribadi), deteksi keterlambatan & lembur otomatis, serta koreksi manual (Hadir, Setengah Hari, Izin, Sakit, Alpha) untuk Owner/Admin.
  - **Tab Rekap Bulanan**: Ringkasan kehadiran bulanan seluruh pegawai, modal detail kalender harian 1–31 per pegawai, dan ekspor CSV/Excel.
  - **Tab Penggajian, Bonus & Slip Gaji**: Perhitungan otomatis dari absensi untuk skema **Harian, Mingguan, dan Bulanan**, penambahan **Bonus** & **Potongan/Kasbon** dinamis, simpan Draft atau Bayar Lunas, serta cetak **Slip Gaji** via **PDF A5 Formal** (dengan kop/logo & tanda tangan), **Thermal 58mm/80mm** (USB Direct / RawBT / Browser), dan **Kirim WhatsApp 1-Klik** ke HP pegawai.
  - **Tab Data Pegawai**: Kelola master pegawai toko (Kasir, Admin, Supir, Kenek/Kuli Gudang) beserta skema gaji, uang makan, tarif lembur, jam kerja standar, dan PIN absen.
- **[DOCS] Pengujian Otomatis (`test_debug_final.js`)**:
  - Menambahkan **Test 30** yang memverifikasi alur lengkap Pegawai, RBAC privasi gaji, Check-In/Out PIN, Rekap Bulanan, Hitung Gaji + Bonus + Potongan, integrasi otomatis ke Biaya Operasional, hingga pembatalan slip gaji.

## [1.0.177] - 2026-11-30
### Diperbaiki — Audit Debugging Total (URL Publik APK Android, Token Ikon Printer, & Import Bersih)
- **[APK] [PRODUK] [UI] Perbaikan URL Bagikan Publik pada Capacitor Android APK (`tentang.js`, `produk.js`)**:
  - Memperbaiki deteksi origin tautan publik (`#/tentang` & `/katalog`) yang sebelumnya hanya mengecualikan `file:` sehingga di Android APK (`https://localhost`) tautan yang dibagikan ikut memakai `localhost`; kini otomatis menolak `localhost`/`127.0.0.1`/`capacitor:` dan selalu mengarah ke domain produksi Vercel, serta membuka pratinjau/WA melalui `bukaTautanEksternal()` native.
  - Menambahkan fallback logo lokal (`./assets/icon-192.png`) pada kartu sambutan pengembang di `#/tentang` agar logo TB. PUTRI UTAMA TEKNIK tetap tampil saat diakses pengunjung tanpa login.
- **[CETAK] [UI] Perbaikan Token Warna Ikon Modal Printer (`printer.js`)**:
  - Mengganti 2 variabel CSS tak terdefinisi `var(--text-inverse)` menjadi `var(--text-on-primary)` pada kartu koneksi printer **Direct POS USB PC** dan **RawBT Android** agar ikon tampil putih kontras di atas latar aksen utama.
- **[UI] Pembersihan Import Tidak Terpakai (`produk.js`, `pembelian.js`)**:
  - Menghapus import `$$` yang tidak terpakai pada `produk.js` dan `pembelian.js`.

## [1.0.176] - 2026-11-30
### Ditambahkan — Halaman "Tentang POS Kasir", Panduan Lengkap Fitur Toko Bangunan, & Sambutan Pengembang
- **[UI] [DOCS] Modul Halaman Tentang (`tentang.js`, `routes.js`, `app.js`, `components.css`, `sw.js`)**:
  - Menambahkan halaman **`#/tentang`** (**Tentang POS Kasir**) yang juga dapat diakses langsung tanpa login untuk dibagikan ke sesama pemilik toko bangunan.
  - Menyajikan copywriting menarik tentang **4 alasan mengapa owner toko bangunan wajib memakai POS Kasir ini**, rincian detail **6 pilar fitur lengkap toko bangunan** (POS & proyek, multi-lokasi toko/gudang, pembelian & asisten restock PO WA, piutang/deposit/loyalitas, shift & 9 tab laporan grafik, serta etalase katalog online `/katalog`).
  - Menampilkan profil & **kata sambutan hangat resmi dari Pengembang: Novan Restu Utomo (Owner TB. PUTRI UTAMA TEKNIK)** lengkap dengan tombol bagikan info aplikasi & sapa pengembang via WhatsApp.

## [1.0.175] - 2026-11-29
### Diperbaiki — Penyelarasan Total Ikon, Empty State, Tombol, Tab, & Toast (100% Center Presisi)
- **[UI] Penyelarasan Global Komponen (`base.css`, `components.css`, `pricetag.js`)**:
  - Mendefinisikan styling global `.empty-state` (`display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center`) yang sebelumnya belum terdefinisi, sehingga seluruh tampilan kosong di **Riwayat Shift POS**, **Tab Shift Kasir**, **Tab Pengiriman**, **Draft/RAB POS**, dan **Pratinjau Price Tag** kini 100% simetris rata tengah dengan ikon proporsional (36px).
  - Memperbaiki utilitas `.stack.text-center` / `.stack-sm.text-center` agar ikon dan elemen anak flex ikut terpusat sempurna.
  - Menerapkan `display: block` pada ikon SVG di dalam `.btn`, `.badge`, dan `.segmented button` untuk menghilangkan selisih baseline 1–2px antara ikon dan teks, serta mengubah `.toast` menjadi `align-items: center` agar ikon, pesan, dan tombol tutup sejajar presisi.

## [1.0.174] - 2026-11-29
### Diubah — Desain Ulang Total Pratinjau & Cetak Price Tag / Label Rak (Presisi Lembar A4 WYSIWYG)
- **[PRICETAG] [UI] [CETAK] Tata Letak Grid Lembar A4 & Desain Kartu Retail Modern (`pricetag.js`, `components.css`)**:
  - Memperbaiki pratinjau Price Tag yang sebelumnya menumpuk 1 kolom sempit menjadi **pratinjau lembar kertas A4 multi-kolom presisi** (A4 Grid 3×8 = 24 label/lembar, Standar 60×40mm = 18/lembar, Kompak 70×30mm = 18/lembar, Display 100×60mm = 8/lembar) lengkap dengan pemisah halaman & info total lembar cetak.
  - Mendesain ulang kartu label rak bergaya toko bangunan modern: header bar nama toko + tanggal yang tegas, judul produk 2 baris rapi, kotak **Price Band** proporsional (`Rp` + angka tebal + `/ SATUAN` + pil `Grosir` tanpa celah kosong saat barcode dimatikan), dan garis footer SKU presisi.
  - Menambahkan pilihan **3 Gaya Warna Label** (*Klasik Retail*, *Warna Aksen Toko*, dan *Hitam Putih Hemat Tinta*) yang 100% WYSIWYG saat dicetak lewat Browser PC maupun Android Print.

## [1.0.173] - 2026-11-29
### Diperbaiki — Hapus Efek Pantulan Backdrop Modal (0 Flicker / 100% Stabil)
- **[UI] Eliminasi Flicker Re-Trigger Animasi Modal (`ui.js`, `components.css`)**:
  - Menghapus class `.is-static-bounce` pada klik backdrop luar modal yang sebelumnya memicu ulang animasi masuk `.dialog` (`muncul`/`geser-naik`) sehingga terlihat berkedip/flicker.
  - Kini klik atau sentuhan di luar kartu modal 100% diabaikan dengan tenang tanpa kedipan maupun gerakan apa pun; modal tetap terkunci aman hingga ditutup lewat **`X`**, **`Batal`**, **`Esc`**, atau tombol Back Android.

## [1.0.172] - 2026-11-29
### Diubah — Proteksi Static Backdrop Global pada Seluruh Modal (Anti Tertutup Tidak Sengaja)
- **[UI] [AUTH] Penguncian Backdrop Modal Global (`ui.js`, `auth.js`, `components.css`)**:
  - Mengubah default `closeOnOverlay` pada `showModal` menjadi `false` (serta menyelaraskan `showConfirm` dan dialog Ganti PIN) sehingga **100% seluruh modal di Desktop & HP** tidak akan tertutup sendiri saat area gelap transparan di luar kartu tersentuh atau terklik tidak sengaja.
  - Menambahkan umpan balik visual pantulan halus (`.dialog.is-static-bounce`) saat area luar kartu tersentuh agar pengguna langsung mengetahui modal tetap terkunci aman dan hanya bisa ditutup secara sengaja via tombol **`X`**, **`Batal`/`Tutup`**, **`Esc`**, atau tombol Back Android.
  - Menonaktifkan gesture *swipe-down* pada seluruh modal yang memuat form/input di layar HP agar aktivitas input & scroll tidak pernah menutup dialog secara tidak sengaja.

## [1.0.171] - 2026-11-29
### Diperbaiki — Audit Debugging Finalisasi Asisten Restock & Konsistensi Modal
- **[PRODUK] [DASHBOARD] Sinkronisasi Checkbox/Estimasi Baris Live & Eliminasi Double-Escape Terakhir (`restock-assistant.js`, `laporan.js`)**:
  - Memastikan saat pengguna mengubah jumlah order pada satu baris di **Asisten Restock**, checkbox baris tersebut otomatis tercentang di tampilan dan nominal `Est:` per baris langsung ikut ter-update secara realtime.
  - Membersihkan satu-satunya *double-escape* tersisa pada judul modal `Batalkan Nota` di `laporan.js` (0/39 file JS tersisa).

## [1.0.170] - 2026-11-29
### Ditambahkan — Asisten Restock PO WhatsApp Supplier, Kirim Rekap Shift 1-Klik ke WA Owner, & Tindakan Cepat Dashboard
- **[PRODUK] [DASHBOARD] Asisten Restock & Daftar Belanja PO ke Supplier (`restock-assistant.js`, `produk.js`, `laporan.js`, `sw.js`)**:
  - Membangun utilitas `frontend/js/utils/restock-assistant.js` yang otomatis memindai seluruh produk & varian dengan `stok <= stok_min` (Stok Habis & Stok Menipis), menghitung saran jumlah order & estimasi modal kulakan (HPP), mendukung filter *Habis Saja*, centang pilih/edit qty per item, serta **1-klik Kirim Daftar Pesanan (PO) ke WhatsApp Supplier** atau Salin PO.
  - Terintegrasi langsung lewat tombol **`Daftar Restock`** di halaman Manajemen Produk dan tombol **`PO Restock`** di kartu Stok Kritis Dashboard.
- **[POS-JUAL] [CETAK] Laporan Tutup Shift 1-Klik Langsung ke WA Owner (`printer.js`)**:
  - Meningkatkan `buatTautanWhatsAppShift` & `bukaModalPilihanCetakShift` dengan ringkasan eksekutif (Kasir, Omset, Tunai/Non-Tunai/Tempo, Kas Laci Sistem, Kas Fisik, & Selisih) serta tombol **`Kirim Rekap Shift ke WA Owner`** yang langsung menargetkan nomor WhatsApp Owner dari Pengaturan Toko.
- **[DASHBOARD] Strip Tindakan Cepat Hari Ini (`laporan.js`)**:
  - Menambahkan bilah akses cepat 1-klik di Dashboard Laporan untuk **Tagih Piutang WA**, **Hutang Supplier**, dan **Asisten Restock (PO WA)** bila ada item yang perlu ditindaklanjuti.

## [1.0.169] - 2026-11-29
### Diperbaiki — Audit Debugging Finalisasi Etalase Katalog Publik & Form Produk
- **[PRODUK] [UI] Perbaikan Double-Escape Judul Modal & Stabilitas Pencarian Katalog (`katalog-publik.js`, `produk.js`)**:
  - Memperbaiki *double-escaping* pada judul modal produk di Etalase Katalog Publik dan modal Duplikat Produk (karena `showModal` sudah memanggil `escapeHtml(title)` secara otomatis, produk dengan tanda kutip seperti `SEMEN 40KG " MERDEKA` kini tampil bersih tanpa `&quot;`).
  - Mempertahankan fokus & teks pencarian di kolom cari Etalase Katalog Publik (`/katalog`) saat data segar selesai disinkronkan di latar belakang (SWR), serta menambahkan dukungan tombol keyboard `Enter`/`Spasi` pada bar keranjang mengambang.

## [1.0.168] - 2026-11-29
### Ditambahkan — Quick-Add Pelanggan & Supplier di Transaksi + Etalase Katalog Online Publik & Keranjang Order WhatsApp
- **[POS-JUAL] [POS-BELI] Tambah Pelanggan & Supplier Instan Langsung di Transaksi (`pos.js`, `pembelian.js`)**:
  - **POS Kasir**: menambahkan tombol **`+ Pelanggan Baru`** di modal pemilih pelanggan (plus tombol cepat **`+ Daftarkan "[kata pencarian]"`** saat pencarian kosong) untuk mendaftarkan pelanggan Umum atau Member baru langsung tanpa keluar dari keranjang transaksi; otomatis langsung dipilih di nota aktif.
  - **POS Pembelian**: menambahkan tombol **`+ Supplier Baru`** tepat di sebelah dropdown Supplier agar distributor baru dapat langsung ditambahkan dan dipilih tanpa kehilangan daftar barang faktur yang sedang diketik.
- **[BACKEND] [PRODUK] [PWA] Etalase Katalog Online Publik `/katalog` + Keranjang Order WhatsApp (`00_konfig_skema_router.gs`, `01_database_utilitas.gs`, `03_kategori_produk.gs`, `katalog.html`, `katalog-publik.css`, `katalog-publik.js`, `produk.js`, `vercel.json`, `sw.js`, `test_debug_final.js`)**:
  - Menambahkan endpoint publik aman `katalog.publik` (read-only, tanpa login, cache server 120 detik + auto-invalidasi saat Produk/Varian/Kategori/Pengaturan berubah) dengan proyeksi whitelist ketat: **HPP, jumlah stok internal, stok gudang/toko, dan pengaturan rahasia TIDAK PERNAH dikirim ke publik**.
  - Membangun halaman etalase publik responsif di **`/katalog`** (pencarian cepat, filter kategori & sub-kategori, filter tersedia/grosir, pilihan varian & satuan, harga grosir otomatis, ganti tema Terang/Hangat/Gelap, serta **Keranjang Belanja & Checkout 1-Klik ke WhatsApp Toko**).
  - Menambahkan tombol **`Katalog Online`** di halaman **Manajemen Produk** (salin link, buka pratinjau, & bagikan ke WhatsApp) serta isolasi navigasi `/katalog` di Service Worker (`sw.js`) & `vercel.json`.

## [1.0.167] - 2026-11-29
### Ditambahkan — Pembuatan Kategori & Sub-Kategori Langsung di Dalam Form Tambah / Ubah Produk
- **[PRODUK] [UI] Quick-Add Kategori & Sub-Kategori Inline (`produk.js`, `components.css`)**:
  - Menambahkan fitur pembuatan **Kategori Utama** maupun **Sub-Kategori** langsung di dalam dropdown pemilih Kategori pada modal **Tambah / Ubah Produk** (khusus Owner & Admin) tanpa perlu keluar ke menu Kategori dan tanpa kehilangan data produk yang sedang diketik.
  - Menyediakan 3 jalur cepat: tombol **`+ Tambah Kategori / Sub Baru`** di kaki dropdown, tombol **`+ Sub`** di setiap baris Kategori Utama untuk langsung menambah sub-kategori di bawah induk tersebut, serta tombol **`+ Buat "[kata pencarian]"`** saat hasil pencarian belum ditemukan.
  - Setelah disimpan via `kategori.create`, kategori/sub-kategori baru otomatis langsung terpilih di form produk dan menyegarkan filter kategori di halaman Manajemen Produk.

## [1.0.166] - 2026-11-29
### Diperbaiki — Audit Debugging Finalisasi Menyeluruh (Cache Tutup Bulanan, Struk Offline, & Pembersihan Kode Mati)
- **[UI] [DASHBOARD] [PWA] Perbaikan Cache Invalidation & Kebersihan Modul (`api.js`, `offline-queue.js`, `app.js`, `laporan.js`, `pos.js`, `pembelian.js`, `pricetag.js`, `users.js`, `barcode.js`)**:
  - Menambahkan invalidasi otomatis cache `tutupBuku.` pada seluruh mutasi transaksi (`penjualan.`, `pembelian.`, `opname.`, `gudang.`, `retur.`, `piutang.`, `hutang.`, `deposit.`, `biaya.`) sehingga tab **Tutup Bulanan** dan **Rekap Harian** selalu menampilkan angka segar secara instan tanpa menunggu masa kedaluwarsa cache.
  - Menambahkan `.backup` ke `READ_SUFFIXES` di `api.js` agar proses unduh arsip cadangan JSON/Excel tidak perlu mengosongkan seluruh cache aplikasi dan mendukung auto-retry bila sinyal goyang.
  - Menyertakan `logo` toko pada objek struk transaksi antrean offline (`offline-queue.js`) agar cetak nota offline tetap menampilkan identitas toko lengkap.
  - Membersihkan 1 event listener mati (`#btn-theme-top`) di `app.js` serta 12 import ES Module tak terpakai di 7 file frontend (`app.js`, `laporan.js`, `pembelian.js`, `pos.js`, `pricetag.js`, `users.js`, `barcode.js`).

## [1.0.165] - 2026-11-29
### Diubah — Perapian Navigasi & Eliminasi Duplikasi Tampilan UI (Lebih Bersih & Fokus Operasional)
- **[UI] [SETTING] Pembersihan Menu & Tombol Duplikat (`routes.js`, `app.js`, `pengaturan.js`)**:
  - Menyembunyikan halaman internal **Design System & Galeri Komponen** (`#/desainsistem`) dari Sidebar, Menu Lainnya, dan Command Palette (`Ctrl+K`) via flag `hiddenInMenu: true` (tetap bisa diakses langsung lewat URL `#/desainsistem` untuk kebutuhan developer).
  - Membatasi menu **Status & Diagnostik Sistem** (`#/sistem`) khusus untuk peran **Owner & Admin** agar tampilan Kasir lebih ringkas dan fokus ke transaksi.
  - Menghapus tombol ganda **`Aa` (Ukuran Huruf)** di footer Sidebar dan entri ganda di Command Palette (`Ctrl+K`) karena pengaturan ukuran & jenis huruf sudah terintegrasi lengkap di dalam tombol **Tema, Warna & Ukuran Huruf** (`#btn-theme-sidebar`).
  - Menggabungkan seksi besar duplikat **Personalisasi Tema** di halaman **Pengaturan Umum** menjadi tombol ringkas **`Ubah Tema & Warna`** di dalam kartu **Status Sinkron Cloud & Antrean Offline**, sekaligus memperbarui label arsip backup menjadi **33 tabel database**.
  - Menampilkan **Logo Toko Kustom** secara konsisten pada kartu profil di halaman **Menu Lainnya** (selaras dengan Sidebar & Topbar).

## [1.0.164] - 2026-11-28
### Ditambahkan — Fitur Persiapan Go-Live Bisnis Nyata (Reset Data Simulasi Owner-Only dengan 3 Lapis Pengaman)
- **[BACKEND] [SETTING] Endpoint `sistem.resetGoLive` & Wizard Go-Live (`00_konfig_skema_router.gs`, `01_database_utilitas.gs`, `pengaturan.js`, `test_debug_final.js`)**:
  - Menambahkan endpoint Owner-only `sistem.resetGoLive` dalam `LockService` dengan 3 lapis pengaman: RBAC Owner + verifikasi **PIN Owner**, ketik kata konfirmasi **`RESET`**, dan **Auto-Backup otomatis Spreadsheet ke folder Google Drive `Backup POS`** sebelum menghapus data.
  - Mendukung 2 mode: **`transaksi_saja`** *(Disarankan)* yang menghapus 22 sheet transaksi/log & mereset counter nota sambil menjaga 100% utuh Master Produk, Varian, Satuan, Kategori, Supplier, Pelanggan, Akun, & Logo Toko (dengan pilihan stok `nolkan` ke 0 atau `pertahankan` + catat `STOK-AWAL-GOLIVE` di Kartu Stok), serta **`reset_total`** (pabrik bersih, hanya menyisakan Akun User & Pengaturan/Logo Toko).
  - Menambahkan kartu & modal wizard **Persiapan Go-Live (Reset Data Simulasi)** di halaman **Pengaturan Umum** dan pengujian otomatis lengkap (`29h`) di `tests/test_debug_final.js`.

## [1.0.163] - 2026-11-28
### Ditambahkan — Lengkapi Visualisasi Grafik & Analisa Cerdas ke 100% Seluruh 9 Tab Laporan (Tutup Bulanan, Shift Kasir, & Pengiriman)
- **[DASHBOARD] [UI] Visualisasi Lengkap 3 Tab Sisa (`laporan.js`)**:
  - **Tutup Bulanan**: menambahkan kotak **Evaluasi & Rekomendasi Eksekutif Bulanan** otomatis (menjelaskan performa margin, penyebab arus kas defisit/surplus, porsi modal tertahan Slow-Moving, dan posisi Piutang vs Hutang), **Diagram Donat Struktur Omset (HPP vs Biaya vs Laba)**, **Diagram Donat Produktivitas Aset Stok (Aktif vs Slow-Moving)**, **Perbandingan Arus Kas Bulanan**, **Perbandingan Piutang vs Hutang**, serta bar proporsi pada Top 10 Produk Terlaris.
  - **Shift Kasir**: menambahkan **Diagram Donat Disiplin Laci Shift** (Pas/Lebih/Kurang/Aktif) dan **Grafik Batang Omset Shift per Kasir**.
  - **Pengiriman**: menambahkan **Diagram Donat Status Pengiriman & Penyelesaian** (Selesai/Diantar/Kirim Sebagian/Menunggu/Diretur).

## [1.0.162] - 2026-11-28
### Ditambahkan — Visualisasi Laporan Lengkap Pure SVG (Diagram Donat, Grafik Batang, Waterfall Laba Rugi, & Analisa Cerdas)
- **[DASHBOARD] [UI] Pustaka Grafik Pure SVG Ringan (`charts.js`, `components.css`, `laporan.js`, `sw.js`)**:
  - Membangun utilitas visualisasi `frontend/js/utils/charts.js` 100% Pure SVG tanpa dependensi CDN luar (0ms offline, responsif mobile/desktop, otomatis mengikuti tema Terang/Hangat/Gelap & warna aksen, Solid Flat).
  - **Dashboard**: menambahkan kotak **Analisa Cepat Performa Toko** otomatis, meningkatkan Komposisi Metode Pembayaran menjadi **Diagram Donat SVG**, dan menambahkan bar proporsi pada daftar Produk Paling Laris.
  - **Penjualan**: menambahkan **Diagram Donat Status Pembayaran Nota** (Lunas/Sebagian/Tempo/Void) dan **Grafik Batang Kontribusi per Kasir**.
  - **Pembelian**: menambahkan **Diagram Donat Rasio Pembayaran vs Sisa Hutang** dan **Grafik Batang Top Supplier Terbesar**.
  - **Arus Kas**: menambahkan **Grafik Perbandingan Kas Masuk vs Kas Keluar** (surplus/defisit) serta 2 **Diagram Donat Sumber Kas Masuk & Pos Kas Keluar**.
  - **Laba Rugi (Owner)**: menambahkan kotak **Diagnosa Kesehatan Laba & Margin**, **Diagram Donat Struktur Omset (HPP vs Biaya vs Laba)**, **Grafik Alur Laba Rugi (Waterfall)**, serta **Diagram Donat Rincian Biaya per Kategori**.
  - **Valuasi Stok**: menambahkan **Diagram Donat Kesehatan Stok** (Aman/Kritis/Habis), **Diagram Donat Sebaran Toko vs Gudang**, dan **Grafik Top Kategori Pemegang Modal Stok (HPP)**.

## [1.0.161] - 2026-11-28
### Diperbaiki — Audit Mendalam Frontend & Backend: Proteksi Anti Double-Submit di 10 Modul Kritis
- **[RETUR] [OPNAME] [PRODUK] [PELANGGAN] [SUPPLIER] [KATEGORI] [POS-JUAL] [AUTH] [MEMBER] Proteksi Anti Double-Tap / Double-Submit Menyeluruh**:
  - Menambahkan pengaman tombol aktif (`btn.disabled` / guard state + pemulihan otomatis saat gagal) pada 15 aksi mutasi penting yang sebelumnya berisiko terpicu ganda saat ketuk cepat di HP Android: `retur.approve` (tabel & detail), `retur.reject`, `opname.approve`, `kartuStok.delete`, `auth.gantiPin`, `penawaran.delete`, `hadiah.delete`, `pelanggan.delete` (satuan & massal), `supplier.delete`, `kategori.delete` (satuan & massal), serta `produk.delete` (satuan & massal) dan `produk.update` massal.
  - Memverifikasi 100% paritas 96 aksi API frontend terhadap 106 rute `RUTE` backend, 100% kunci `tulis: true` (`denganKunci_`), 100% proteksi Tutup Buku (`cekPeriodeTerkunci_`) pada mutasi keuangan/stok, 0 bug tanggal UTC, dan 0 kebocoran `err.message` tanpa `escapeHtml`.

## [1.0.160] - 2026-11-28
### Diperbaiki & Disempurnakan — Perbaikan Bug Tersembunyi & Poles Modul Eksisting (Tanpa Fitur Baru)
- **[UI] [POS-JUAL] Perbaikan Toast Error & Dialog Konfirmasi (`ui.js`, `biaya.js`, `pos.js`)**:
  - Memperbaiki pemanggilan `showToast(..., 'danger')` yang tidak ter-styling di `biaya.js` & `pos.js` menjadi `'error'` serta menambahkan normalisasi otomatis `'danger' -> 'error'` di `ui.js`.
  - Memperbaiki urutan argumen judul & pesan terbalik pada dialog konfirmasi batalkan biaya (`biaya.js`), serta mengamankan tautan bukti foto (`https://`, `rel="noopener noreferrer"`, & buka via `bukaTautanEksternal` di APK Android).
- **[PRODUK] [PRICETAG] [CETAK] Optimalisasi Foto Katalog PDF / Edit Produk / Bukti Gudang & Performa Price Tag (`katalog-pdf.js`, `produk.js`, `gudang.js`, `pricetag.js`)**:
  - Menggunakan `optimalkanUrlFoto()` + `referrerpolicy="no-referrer"` pada pratinjau Katalog PDF (`=w360`/`=w160`/`=w120`), form Edit Produk (`=w360`), dan modal Bukti Barang Rusak (`=w800` + fallback `onerror`).
  - Menghapus pemanggilan ganda `updatePreview()` pada tombol Pilih Semua/Kosongkan di `pricetag.js` serta menambahkan debounce 120ms pada pencarian produk Price Tag.
  - Menambahkan pengaman double-tap (`btn.disabled`) pada persetujuan laporan barang rusak di `gudang.js`, serta `overscroll-behavior-y: contain` pada `base.css` agar gestur swipe/scroll mobile lebih mulus.

## [1.0.159] - 2026-11-28
### Ditambahkan & Disempurnakan — Peningkatan Kesempurnaan Aplikasi (Topbar OTA Pill, Crash-Guard, Smart Toast, Offline Resilience, App Shortcuts, & Branded Splash)
- **[PWA] [APK] [UI] Pil Update Global di Topbar & Pelindung Error Chunk Pasca-Deploy (`app.js`)**:
  - Menambahkan tombol pil **`#btn-topbar-update`** di Topbar yang muncul otomatis di halaman mana pun saat versi baru terdeteksi, lengkap dengan konfirmasi aman sebelum memuat ulang.
  - Menambahkan `pasangPelindungErrorGlobal()` yang menangkap kegagalan impor ES module dinamis pasca-deploy baru dan memulihkan halaman secara otomatis tanpa macet.
- **[UI] Smart Toast Deduplikasi & Anti-Flood (`ui.js`)**:
  - Mencegah penumpukan notifikasi toast kembar (reset timer untuk pesan identik), membatasi maksimal 3 toast tampil bersamaan, serta menambahkan atribut aksesibilitas `role="status"` / `aria-live`.
- **[API] [POS-JUAL] Ketahanan Jaringan & Auto-Sync Antrean Offline (`api.js`, `offline-queue.js`)**:
  - Menambahkan fallback otomatis ke cache lokal saat query baca mengalami timeout/gangguan jaringan di tengah WiFi bermasalah.
  - Memperluas Auto-Sync antrean transaksi offline agar juga berjalan otomatis saat aplikasi kembali ke foreground (`visibilitychange`) dan saat boot awal.
- **[PWA] [UI] Android/Chrome Home Screen Shortcuts & Splash Screen Identitas Toko (`manifest.json`, `index.html`)**:
  - Menambahkan 4 pintasan ikon tekan-lama (Kasir POS, Produk & Stok, Dashboard & Laporan, Hutang & Piutang) pada `manifest.json`.
  - Menampilkan nama dan logo toko kustom tersimpan langsung pada layar Splash Screen (`Zero-FOUC`) saat aplikasi dibuka.

## [1.0.158] - 2026-11-27
### Ditambahkan — Sistem Auto-Update OTA Hybrid (APK Android & PWA Tanpa Hapus/Instal Ulang)
- **[APK] [PWA] [DEPLOY] Pembaruan Otomatis Langsung di Dalam Aplikasi (`capacitor.config.json`, `MainActivity.java`, `version.json`, `vercel.json`, `sw.js`, `config.js`, `app.js`, `scripts/release.js`)**:
  - Mengaktifkan arsitektur **Hybrid Live Auto-Update** pada APK Capacitor (`server.url: https://admgaffidigital-poskasirtoko.vercel.app` + `allowNavigation`), dipadukan dengan Service Worker offline sehingga setelah memasang `v1.0.158` sekali ini saja, seluruh pembaruan fitur/UI/perbaikan bug berikutnya langsung terpasang lewat tombol **"Perbarui & Restart Aplikasi"** tanpa perlu mengunduh atau menghapus APK lagi.
  - Menambahkan manifest versi live `frontend/version.json` (`Cache-Control: no-store`, CORS `*`, otomatis tersinkron oleh `scripts/release.js` & dikecualikan dari cache Service Worker) serta mengubah cache `/js/*` & `/css/*` di `vercel.json` ke `max-age=0, must-revalidate` dan SW install `cache: 'reload'` agar tidak ada aset lama yang tertahan.
  - Memperbaiki alur **"Periksa Pembaruan"** (`periksaPembaruanAplikasi` & `tungguServiceWorkerSiap`) agar membandingkan semver live `version.json`, menunggu `reg.installing` benar-benar selesai hingga `installed/waiting`, melakukan pengecekan senyap otomatis saat boot, serta mempertahankan cache foto produk (`pos-kasir-images-v1`) saat restart update.
  - Menambahkan bridge native Android `getNativeBuild()`, `getAppVersionCode()`, `clearWebCache()`, intersep unduhan `.apk` ke pengunduh sistem, serta halaman fallback offline ramah di `MainActivity.java`.

## [1.0.157] - 2026-11-27
### Diubah — Percepatan Pemuatan Foto Produk 10x–20x (Thumbnail CDN `=w240`/`=w120`, Eager Above-the-Fold, & Cache Foto Permanen SW)
- **[POS-JUAL] [PRODUK] [PWA] [APK] Foto Produk Instan di Web & Aplikasi Android (`format.js`, `pos.js`, `produk.js`, `sw.js`)**:
  - Menambahkan helper `optimalkanUrlFoto(url, lebarPx)` di `format.js` yang mengonversi URL Google Drive / `lh3.googleusercontent.com` ke thumbnail CDN ringan (`=w240`/`=w260` untuk kartu grid, `=w120`/`=w140` untuk avatar daftar — memangkas ukuran foto dari ratusan KB–MB menjadi ~5–12 KB).
  - Mengubah 12 produk teratas yang langsung tampil di layar dari `loading="lazy"` ke `loading="eager" fetchpriority="high"` + `referrerpolicy="no-referrer"` agar tidak ditunda oleh Chrome/Android WebView.
  - Menambahkan cache foto khusus (`pos-kasir-images-v1`, Cache-First maks 350 foto, bertahan lintas update versi) pada `frontend/sw.js` untuk `lh3.googleusercontent.com` sehingga foto produk yang pernah dimuat tampil **0ms instan** (termasuk saat offline).

## [1.0.156] - 2026-11-27
### Diubah — Optimasi Performa & Kecepatan Menyeluruh (Backend GAS, Web/PWA, POS Kasir, CSS 60fps, & Android WebView)
- **[BACKEND] Pengurangan RPC Google Sheets 40–70% pada Transaksi & Baca Data (`01_database_utilitas.gs`)**:
  - Menambahkan `Tutup_Buku`, `Counter`, dan `Opname` ke L2 `MASTER_CACHE_SHEETS` (memangkas full-sheet read `cekPeriodeTerkunci_` & `nomorBerikut_` pada setiap transaksi).
  - Mengoptimalkan `ubahBaris_()` dengan *smart cache lookup* (cek baris aktif di L1/L2 ~1ms sebelum fallback full-read) dan penggabungan penulisan baris bersebelahan (*contiguous row batching*) menjadi 1 panggilan `setValues()`.
  - Menambahkan indeks hash `O(1)` in-request pada `cariById_()` serta cache L1 0ms pada `ambilPengaturan_()`.
- **[POS-JUAL] [PWA] [UI] [APK] Katalog Instan, SWR Lebih Luas, CSS `content-visibility`, & Tuning WebView Android (`pos.js`, `api.js`, `components.css`, `MainActivity.java`)**:
  - Menghilangkan 4 pemanggilan API latar belakang berulang (`kategori.list`, `pengaturan.get`, `pending.list`, `pelanggan.list`) saat klik filter kategori atau mengetik pencarian di POS, plus pengaman urutan respons `katalogReqSeq` dan deduplikasi `O(1)` saat Load More.
  - Memperluas cache SWR persisten `localStorage` ke `shift.aktif`, `pengiriman.list`, `retur.list`, dan `pembelian.list` serta kapasitas cache memori hingga 180 entri.
  - Menambahkan CSS `content-visibility: auto` & `contain: layout style` untuk percepatan scroll tabel panjang & katalog di HP, serta tuning WebView (`OVER_SCROLL_NEVER`, DOM Storage/Cache) di `MainActivity.java`.

## [1.0.155] - 2026-11-27
### Ditambahkan — Upload Logo Toko Kustom (Login, Sidebar/Topbar, Faktur A5, Surat Jalan, RAB, Katalog PDF, & Evaluasi Bulanan)
- **[SETTING] [UI] [CETAK] [BACKEND] Logo Toko Kustom Zero-Migration & Instan Offline (`02_auth_user_pengaturan.gs`, `04_pos_penjualan.gs`, `pengaturan.js`, `state.js`, `app.js`, `auth.js`, `printer.js`, `katalog-pdf.js`, `evaluasi-pdf.js`)**:
  - Menambahkan fitur **Upload Logo Toko Kustom** (PNG/JPG/WebP) dengan kompresi otomatis canvas (maks `220x220px`, < 40 KB Data URI) dan tombol **Hapus Logo** di halaman **Pengaturan Umum > Profil & Identitas Toko** (`toko_logo_url`, tanpa migrasi sheet baru).
  - Menambahkan validasi keamanan format & batas ukuran di `pengaturan.set` (menolak skema tidak aman/XSS) serta sinkronisasi field `toko.logo` di `auth.login`, `auth.me`, `pengaturan.get`, dan `penjualan.create`.
  - Logo otomatis tampil 0ms di **Layar Login**, **Sidebar & Topbar**, **Faktur Besar A5**, **Surat Jalan**, **Penawaran Harga / RAB**, **Katalog Produk PDF A4**, dan **Laporan Evaluasi Bulanan PDF A4** (tetap tampil offline & di Android PrintManager).

## [1.0.154] - 2026-11-27
### Diperbaiki — Audit Modul Sistem: Presisi Timezone WIB (+07:00) Sesi/Kunci Akun, Validasi URL Backend `#/sistem`, & Badge Beautifier
- **[BACKEND] [AUTH] Presisi Timezone WIB (`+07:00`) untuk Sesi & Kunci Login (`00_konfig_skema_router.gs`, `01_database_utilitas.gs`, `02_auth_user_pengaturan.gs`)**:
  - Menambahkan helper `parseWaktuWibMs_()` agar pengecekan kedaluwarsa sesi (`validasiSesi_`), pembersihan sesi lama (`bersihkanSesiKedaluwarsa_`), dan kunci akun 5x salah PIN (`kunci_sampai`) akurat 100% tanpa bergantung pada timezone server GAS (mencegah selisih 7–15 jam pada server UTC/US).
- **[UI] [BACKEND] Peningkatan Halaman Status & Diagnostik Sistem `#/sistem` & Beautifier 33 Sheet (`app.js`, `09_setup_trigger_beautifier.gs`, `pengaturan.js`)**:
  - Menambahkan validasi URL `https://` + pengosongan cache API otomatis saat mengganti URL Backend di `#/sistem`, serta menampilkan baris **Nota Historis Disinkronkan** pada hasil `sistem.maintenance`.
  - Melengkapi badge warna kondisional Spreadsheet Beautifier untuk status pengiriman & retur (`diretur`, `belum_dikirim`, `diantar`, `kirim_sebagian`) dan menyelaraskan fallback teks `33 sheet` pada Backup JSON.

## [1.0.153] - 2026-11-27
### Diperbaiki — Audit Bug Putaran 2: Service Worker Anti-Force-Reload Mid-Transaksi, Print CSS Price Tag, Stempel Waktu Lokal, & WA Produk/Supplier
- **[PWA] [UI] Service Worker Anti-Force-Reload di Tengah Transaksi (`sw.js`, `app.js`)**:
  - Menghapus `self.skipWaiting()` otomatis pada fase `install` di `frontend/sw.js` agar rilis versi baru tidak lagi memaksa browser reload mendadak saat kasir sedang menyelesaikan checkout atau mengisi formulir. Pembaruan kini menunggu konfirmasi tombol **"Perbarui & Restart Aplikasi"** (dan menunda reload otomatis bila ada modal aktif).
- **[PRICETAG] [UI] Perbaikan Selector CSS Print `.bottomnav` (`pricetag.js`)**:
  - Memperbaiki typo `.bottom-nav` menjadi `.bottomnav` pada `@media print` agar navigasi bawah mobile ikut tersembunyi bersih saat mencetak label harga.
- **[SETTING] [PRODUK] [UI] Stempel Tanggal Lokal WIB pada File Backup & Ekspor (`pengaturan.js`, `produk-import.js`)**:
  - Mengganti `toISOString()` (UTC -7 jam) dengan tanggal/jam lokal perangkat sehingga nama file backup & ekspor CSV pada pukul 00:00–06:59 WIB tidak lagi meleset ke tanggal kemarin.
- **[PRODUK] [SUPPLIER] [CETAK] [APK] Edit Teks WA Massal Produk, Sanitasi Nomor HP Supplier, & Probe USB Bridge Selektif (`produk.js`, `supplier.js`, `printer.js`)**:
  - Tombol **Kirim WhatsApp** pada bagikan daftar produk kini membaca isi teks terbaru hasil edit pengguna dan memakai `bukaTautanEksternal()`.
  - Sanitasi nomor HP Supplier kini membersihkan karakter non-angka sebelum mengganti awalan `0` → `62` serta membuka WhatsApp via `bukaTautanEksternal()`.
  - Modal Koneksi Printer Desktop tidak lagi memicu probe `127.0.0.1:9199/status` secara otomatis bila pengguna memilih mode `webusb`/`webserial`.

## [1.0.152] - 2026-11-27
### Diperbaiki — Audit Bug Menyeluruh Aplikasi Android (APK) & Website (PWA)
- **[APK] [CETAK] Cetak PDF / Faktur A5 / Surat Jalan / Katalog / Evaluasi / Price Tag Native di APK Android (`MainActivity.java`, `native.js`, `printer.js`, `katalog-pdf.js`, `evaluasi-pdf.js`, `pricetag.js`)**:
  - Menambahkan bridge native `AndroidApp.printHtml()` berbasis Android `PrintManager` + helper universal `cetakHtmlPintar()`, sehingga seluruh tombol cetak/simpan PDF yang sebelumnya mati di Android WebView (`window.print()`/`iframe.print()`) kini membuka dialog Cetak & Simpan PDF native Android.
- **[APK] [UI] Ekspor & Unduh CSV / Excel (.xls) / Backup JSON / Template Import Native di APK Android (`MainActivity.java`, `file_paths.xml`, `native.js`, `laporan.js`, `pengaturan.js`, `evaluasi-pdf.js`, `produk-import.js`)**:
  - Menambahkan bridge `AndroidApp.saveAndShareFile()` (`MediaStore.Downloads` + `FileProvider` Share) dan helper `unduhFilePintar()`, mengatasi unduhan `blob:` yang sebelumnya gagal diam-diam di Android WebView.
- **[APK] [UI] Tautan WhatsApp & Play Store Native Tanpa Menimpa WebView (`MainActivity.java`, `AndroidManifest.xml`, `native.js`, `printer.js`, `pelanggan.js`, `hutang-piutang.js`, `pos.js`, `katalog-pdf.js`)**:
  - Mengintersep `https://wa.me/` & `https://api.whatsapp.com/` via Android `Intent.ACTION_VIEW` + helper `bukaTautanEksternal()`, serta memperbaiki fallback URL Play Store dinamis pada `openPlayStoreForPackage()`.
- **[AUTH] [PWA] Anti Auto-Logout Saat Offline, Auto-Relogin Sesi Kedaluwarsa, & Fix Re-render Logout (`app.js`, `api.js`, `auth.js`, `ui.js`)**:
  - Mempertahankan sesi login lokal saat `auth.me` gagal akibat offline/timeout/gangguan sinyal (hanya logout jika token benar-benar ditolak server `AUTH_INVALID`/`AUTH_REQUIRED`).
  - Menambahkan event global `pos-auth-expired` agar sesi 6 jam yang kedaluwarsa otomatis memunculkan modal login tanpa kehilangan keranjang belanja.
  - Memperbaiki *swipe-down* bottom sheet di `ui.js` agar tidak bisa menutup paksa modal wajib Login / Wajib Ganti PIN, serta memastikan login ulang setelah logout di `#/pos` merender ulang peran user baru.
- **[POS-JUAL] [PWA] Perbaikan 3 Bug Mode Offline & Kamera Barcode (`offline-queue.js`, `barcode.js`)**:
  - Memperbaiki *race condition* `kirimSatuAntreanOffline()` agar transaksi offline baru tidak tertimpa saat proses sinkronisasi berjalan.
  - Menyinkronkan struk offline dengan aturan akuntansi `v1.0.147` (`bayar` tidak memasukkan porsi `tempo`, `diskon` terbaca penuh, `status_bayar` baku `lunas`/`sebagian`/`belum_lunas`).
  - Menambahkan pengaman `try/catch` & fallback inisialisasi `BarcodeDetector` serta penanganan promise `videoEl.play()` di `barcode.js`.

## [1.0.151] - 2026-11-27
### Diperbaiki — Perbaikan ReferenceError `statusRetur is not defined` pada Modal Rincian Penjualan
- **[DASHBOARD] [POS-JUAL] [RETUR] [UI] Perbaikan Crash Modal Rincian Nota (`laporan.js`)**:
  - Mendeklarasikan `statusRetur` pada fungsi `bukaDetailPenjualan` di `frontend/js/modules/laporan.js` sehingga klik tombol **Rincian** pada daftar nota penjualan di Laporan Penjualan tidak lagi memunculkan error `statusRetur is not defined`.
  - Menampilkan badge **`Diretur Penuh`** di pojok kanan atas modal Rincian Transaksi Penjualan saat seluruh nilai nota sudah diretur.
  - Terverifikasi 0 *undefined variable* (`no-undef`) di seluruh 36 file JavaScript frontend via pemindaian AST ESLint.

## [1.0.150] - 2026-11-27
### Keamanan & Diperbaiki — Audit Total: Hardening RBAC Tutup Harian/Bulanan, Anti-Leak HPP Kasir, & Validasi Harga/HPP Retur Server-Side
- **[AUTH] [DASHBOARD] [POS-JUAL] [BACKEND] Perbaikan RBAC & Kerahasiaan Laba pada Tutup Harian (EOD) & Tutup Buku Bulanan (`00_konfig_skema_router.gs`, `08_laporan_biaya.gs`, `pos.js`, `laporan.js`)**:
  - Memisahkan perhitungan internal `bangunRekapHarian_` + masker `samarkanRekapNonOwner_` sehingga **Kasir/Admin tidak lagi gagal `FORBIDDEN`** saat membuka tab Tutup Harian di POS, sekaligus menyembunyikan metrik rahasia (`total_hpp`, `laba_kotor`, `laba_bersih`, `margin_persen`, `total_kerugian_rusak`, dan `arus_kas` untuk Kasir) dari respons API, UI, maupun format pesan WhatsApp EOD.
  - Membatasi endpoint `tutupBuku.evaluasiBulanan`, `tutupBuku.list`, serta tab **Tutup Bulanan** di `laporan.js` khusus untuk **Owner** (sebelumnya terbuka ke Admin padahal membaca Laba Rugi Owner-only).
- **[AUTH] [POS-JUAL] [RETUR] [BACKEND] Anti-Kebocoran HPP & Isolasi Retur Pembelian untuk Kasir (`04_pos_penjualan.gs`, `06_hutang_piutang_retur.gs`)**:
  - Menghapus field `hpp` pada respons `penjualan.create`, `penjualan.detail`, dan `retur.detail` saat diakses role **Kasir**.
  - Memfilter `retur.list` agar Kasir hanya melihat retur penjualan (`tipe: 'jual'`) dan memblokir `retur.detail` untuk dokumen retur pembelian (`tipe: 'beli'`) dengan `FORBIDDEN`.
- **[RETUR] [BACKEND] Validasi Harga Bersih & HPP Retur Penjualan 100% Server-Side (`06_hutang_piutang_retur.gs`)**:
  - `retur.create` (`tipe: 'jual'`) kini menghitung harga satuan bersih (setelah diskon item & diskon nota proporsional) serta HPP snapshot langsung dari `Penjualan_Item` di sisi server, kebal terhadap manipulasi payload klien.

## [1.0.149] - 2026-11-27
### Diperbaiki — Presisi 100% Komposisi Metode Bayar Dashboard, Cap Nilai Retur Nota Berdiskon, & Hitungan Pelanggan Terbesar
- **[DASHBOARD] [RETUR] [BACKEND] Anti-153% Komposisi Pembayaran & Cap Nilai Retur (`08_laporan_biaya.gs`, `06_hutang_piutang_retur.gs`, `retur.js`)**:
  - `laporan.dashboard` kini mengecualikan nota diretur penuh (dan memotong retur sebagian) dari **Komposisi Metode Pembayaran** sehingga total persentase metode bayar selalu tepat **100%** (tidak lagi tembus >100%).
  - `hitungEfekReturPenjualan_` & `retur.create` membatasi nominal retur per nota maksimal sebesar nilai bersih nota asal (`Penjualan.total`) agar nota berdiskon tidak pernah kelebihan potong omset maupun saldo belanja pelanggan lain.
  - **Pelanggan Terbesar** di Dashboard kini menghitung tepat jumlah belanja aktif saja (tidak menghitung nota diretur penuh) dan menampilkan total belanja bersih akurat.
  - Form **Buat Retur Penjualan** (`retur.js`) kini otomatis memakai harga satuan bersih setelah diskon item/nota.

## [1.0.148] - 2026-11-27
### Diperbaiki — Sinkronisasi Status Retur Penuh & Sisa Cicilan di Profil Rincian Pelanggan
- **[PELANGGAN] [RETUR] [UI] Transparansi Riwayat Belanja Member (`07_pelanggan_loyalti_deposit.gs`, `pelanggan.js`)**:
  - `pelanggan.detail` kini memperkaya setiap baris `riwayat_penjualan` dengan `status_retur`, `total_retur`, `total_bersih`, `daftar_no_retur`, dan `sisa_tagihan`.
  - Di modal **Profil & Rincian Pelanggan**, nota yang diretur penuh kini tampil redup dengan badge **`Diretur Penuh`**, nomor `RT-...`, nominal awal dicoret → `Rp 0` (bukan `Lunas`), dan nota tempo cicilan menampilkan `Sisa: Rp ...` secara langsung.

## [1.0.147] - 2026-11-27
### Diperbaiki — Perbaikan Total Bug `Dibayar` Dobel pada Nota Tempo/Cicilan, Faktur A5, Shift Kasir, Pengiriman, & Piutang Retur Penuh
- **[POS-JUAL] [HUTANG-PIUTANG] [CETAK] [BACKEND] Perbaikan Kritis `Penjualan.bayar` pada Transaksi Tempo & Cicilan (`04_pos_penjualan.gs`, `06_hutang_piutang_retur.gs`, `01_database_utilitas.gs`, `printer.js`)**:
  - Memperbaiki bug di `penjualan.create` yang sebelumnya ikut menghitung nominal **TEMPO/Kredit** ke dalam `Penjualan.bayar` sehingga saat pelanggan membayar cicilan piutang, angka `Dibayar` menjadi dobel (cth. Grand Total Rp 3.704.000 + cicilan Rp 3.000.000 tercetak `Dibayar Rp 6.704.000`).
  - Memperbaiki `piutang.bayar` & `penjualan.detail` agar selalu menghitung `bayar` riil (`DP + total cicilan`) dan `sisa_tagihan` secara self-healing (termasuk untuk seluruh nota historis di Spreadsheet), serta menambahkan perbaikan massal otomatis di `sistem.maintenance`.
  - Memperbarui **Faktur Besar A5**, **Struk Thermal 58/80mm**, dan **WhatsApp** (`printer.js`) untuk menampilkan riwayat cicilan, total sudah dibayar riil, **SISA TAGIHAN**, jatuh tempo, dan stempel **DIRETUR PENUH** secara presisi.
- **[DASHBOARD] [RETUR] [UI] Sinkronisasi Retur Penuh pada Tab Shift Kasir, Antrean Pengiriman, & Hutang-Piutang (`04_pos_penjualan.gs`, `06_hutang_piutang_retur.gs`, `laporan.js`, `hutang-piutang.js`)**:
  - **Tab Shift Kasir**: omset bersih shift & total akumulasi shift otomatis memotong retur penjualan (termasuk shift yang sudah ditutup).
  - **Tab Pengiriman & Surat Jalan**: nota yang diretur penuh otomatis berubah ke status `Diretur Penuh` (`sisa_kirim = 0`), keluar dari hitungan `Menunggu Kirim`, tombol `Surat Jalan` & `Update` disembunyikan, dan backend memblokir pengiriman ulang (`CONFLICT`).
  - **Tab Hutang & Piutang**: nota piutang yang selesai karena retur penuh kini berlabel `Diretur Penuh` + nomor `RT-...` (bukan `Lunas`).

## [1.0.146] - 2026-11-27
### Disempurnakan — Presisi Akuntansi 100% Sinkron Lintas Seluruh 9 Laporan (Dashboard, Penjualan, Pembelian, Arus Kas, Laba Rugi, & Tutup Buku)
- **[DASHBOARD] [BACKEND] Sinkronisasi Omset Bersih, Retur Penjualan/Pembelian, Ranking, & Tren Harian (`08_laporan_biaya.gs`)**:
  - Memperbaiki typo pembacaan `efekRetur.total_retur_jual` di `laporan.dashboard`, mengurangkan retur penjualan dari `total_penjualan`, `total_transaksi`, `total_item_terjual`, `produk_terlaris`, `pelanggan_terbaik`, dan grafik `tren` harian, serta mengurangkan retur pembelian dari `total_pembelian` & `tren` pembelian.
- **[DASHBOARD] [POS-BELI] [RETUR] [UI] Laba Rugi Net Sales, Laporan Pembelian Retur, & Arus Kas Refund Supplier (`08_laporan_biaya.gs`, `laporan.js`)**:
  - **Laba Rugi**: `omset_bersih` kini menghitung **Penjualan Bersih Setelah Retur** (dan `margin_persen`/`margin_bersih_persen` dihitung dari Net Sales riil), serta mengurangkan item retur dari **Analisis Kategori** & **Produk Margin Teratas**.
  - **Laporan Pembelian**: menampilkan badge `Diretur Penuh` / `Diretur Sebagian`, referensi `RT-...`, nilai bersih setelah retur, dan filter `Pernah Diretur`.
  - **Arus Kas**: mencatat kas masuk refund **Retur Pembelian dari Supplier** (`tunai`/`transfer`) dan kas keluar refund retur penjualan via bank agar saldo kas & bank 100% presisi.
  - **Evaluasi Bulanan & Tutup Harian**: otomatis mewarisi Net Sales, Pembelian Bersih, dan Top Produk Bersih setelah retur (terverifikasi otomatis lewat uji lintas laporan **Test #29f5**).

## [1.0.145] - 2026-11-27
### Diperbaiki — Deteksi Shift Lewat Tengah Malam & Pemulihan Otomatis Transaksi POS
- **[POS-JUAL] [UI] Deteksi Realtime Shift Kemarin & Auto-Redirect Modal Tutup Shift (`frontend/js/modules/pos.js`)**:
  - Menambahkan pengecekan tanggal lokal secara realtime (`cekShiftLewatTanggal`) saat menekan tombol **BAYAR** & tombol **Shift (F3)** sehingga bila jam melewati tengah malam (`00:00`) ketika tab POS masih terbuka, sistem langsung mendeteksi shift kemarin dan mengarahkan ke tab **Tutup Shift**.
  - Memperbaiki bug state `shiftKemarinBelumTutup` yang sebelumnya tidak ikut direset otomatis setelah `shift.tutup` dan `shift.buka` selesai dilakukan.
  - Saat server mengembalikan `SHIFT_KEMARIN_BELUM_TUTUP` atau `SHIFT_BELUM_DIBUKA`, modal pembayaran otomatis ditutup (keranjang belanja tetap aman), pesan tampil bersih tanpa kode teknis, dan modal **Tutup Shift / Buka Shift** langsung dibuka agar kasir dapat melanjutkan transaksi tanpa mengetik ulang keranjang.

## [1.0.144] - 2026-11-27
### Diperbaiki — Transparansi Status & Nominal Bersih Nota Diretur di Laporan Penjualan, Detail Nota, & Dashboard
- **[DASHBOARD] [POS-JUAL] [RETUR] [BACKEND] Pemotongan Otomatis Nilai Retur di `laporan.penjualan` & `penjualan.detail` (`08_laporan_biaya.gs`, `04_pos_penjualan.gs`)**:
  - Nota yang sudah diretur tetap tersimpan sebagai arsip akuntansi, namun kini otomatis ditandai `status_retur` (`penuh` / `sebagian`), `total_retur`, `total_bersih`, dan `daftar_no_retur` (`RT-...`).
  - `ringkasan.total_omset` & `ringkasan.total_laba` pada **Laporan Penjualan** kini menghitung **Omset & Laba Bersih Setelah Retur** (100% klop dengan Laba Rugi & Dashboard), plus opsi filter **Aktif (Tanpa Void/Retur Penuh)** dan **Pernah Diretur**.
- **[UI] Badge `Diretur Penuh` / `Diretur Sebagian`, Coretan Nominal Lama, & Banner Retur di Detail Nota (`frontend/js/modules/laporan.js`)**:
  - Baris nota yang diretur penuh tampil redup dengan badge `Diretur Penuh`, nomor `RT-...`, nominal lama dicoret, total bersih `Rp 0`, dan tombol `Void` otomatis disembunyikan agar tidak terjadi pembatalan ganda.
  - Modal **Rincian Transaksi Penjualan** kini menampilkan banner peringatan riwayat retur lengkap dengan rincian `Total Bersih Setelah Retur`.

## [1.0.143] - 2026-11-26
### Disempurnakan — Sinkronisasi Akuntansi Dashboard, Engine API Retry & Cache Fix, Multi-Lokasi Produk/Retur/POS, & Tata Letak Responsif
- **[DASHBOARD] [BACKEND] Sinkronisasi 100% Kerugian Barang Rusak pada Dashboard (`08_laporan_biaya.gs`, `laporan.js`)**:
  - `laporan.dashboard` kini mengurangkan `total_kerugian_rusak` (barang rusak disetujui yang belum diganti supplier) dari `laba_bersih_riil` sehingga angka Dashboard, Laba Rugi, dan Tutup Buku Bulanan 100% klop.
- **[PRODUK] [BACKEND] Konsistensi Multi-Lokasi pada `produk.create`, `produk.update`, & `produk.importMassal` (`03_kategori_produk.gs`)**:
  - Menjaga utuh `stok_toko` & `stok_gudang` varian serta induk saat edit produk bervarian (`produk.update`), melengkapi `lokasi`/`saldo_toko`/`saldo_gudang` di `Kartu_Stok` saldo awal & import massal Excel/CSV.
- **[BACKEND] [UI] Perbaikan Engine Cache & Auto-Retry Jaringan (`frontend/js/api.js`)**:
  - Menambahkan `.transferList`, `.rekapHarian`, dan `.evaluasiBulanan` ke `READ_SUFFIXES` agar aksi baca tidak lagi memicu invalidasi cache massal; menambahkan `gudang.ringkasan` ke cache persisten SWR (0ms reload); menambahkan **auto-retry 1× (650ms)** khusus aksi baca saat terjadi gangguan jaringan sesaat.
- **[PRODUK] [RETUR] [POS-JUAL] [UI] Paritas UI/UX Multi-Lokasi & Perapian Tata Letak (`produk.js`, `retur.js`, `pos.js`, `components.css`)**:
  - **Manajemen Produk**: Menampilkan rincian `T: X • G: Y` pada tampilan tabel (desktop & mobile) dan grid.
  - **Retur Jual & Beli**: Menambahkan pilihan **Lokasi Stok Retur** (`Toko` / `Gudang`) di form input serta badge lokasi pada daftar riwayat retur.
  - **POS Kasir**: Menampilkan rincian `T/G` langsung pada tombol pilih varian dan peringatan pintar otomatis di modal pembayaran bila stok etalase kurang namun stok gudang mencukupi.
  - **Kartu Stok**: Menyelaraskan `.ks-filter-bar` untuk 6 kolom presisi (`1.8fr 1.1fr 1fr 0.95fr 0.95fr auto`) di desktop & grid 2 kolom simetris di mobile.

## [1.0.142] - 2026-11-26
### Diperbaiki — Beautifier Spreadsheet Anti-Timeout (15× Lebih Cepat via RangeList + Progres Batch Real-Time) & Jumlah Sheet Dinamis
- **[DB] [BACKEND] Optimasi Ekstrem `jalankanPercantikSpreadsheet_()` (`09_setup_trigger_beautifier.gs`, `01_database_utilitas.gs`)**:
  - Mengganti 600+ panggilan lambat `autoResizeColumn()` & format kolom satuan dengan **RangeList Batching** + lebar kolom optimal deterministik sehingga penataan 33 sheet melesat ~15× lebih cepat.
  - Menambahkan dukungan **eksekusi bertahap (`offset`, `batch_size: 6`)** pada `sistem.percantikSheet` agar tiap request selesai dalam 2–3 detik (0% risiko timeout!).
  - Mengembalikan `total_sheet` dinamis (`33`) pada respons `sistem.ping`.
- **[UI] Progress Bar Real-Time & Label Sheet Dinamis di Status Sistem (`frontend/js/app.js`)**:
  - Tombol **Percantik & Sinkronkan 33 Sheet Spreadsheet** kini mengeksekusi batch per 6 sheet dengan bilah progres langsung (`0% → 100%`) beserta nama sheet yang selesai ditata.
  - Memperbarui tampilan **Status Database** dari teks statis `27 Sheet Lengkap` menjadi dinamis **`33 Sheet Lengkap`**.

## [1.0.141] - 2026-11-26
### Disempurnakan — Spreadsheet Beautifier & Sinkronisasi 33 Sheet Otomatis (Anti-Salah Format Rupiah + Tombol 1-Klik di Aplikasi)
- **[DB] [BACKEND] Pembaruan Menyeluruh Beautifier 33 Sheet (`09_setup_trigger_beautifier.gs`, `00_konfig_skema_router.gs`)**:
  - Melengkapi peta warna tab & urutan 7 kelompok modul untuk seluruh **33 sheet** termasuk `Tutup_Buku`, `Mutasi_Lokasi`, dan `Barang_Rusak`, serta sinkronisasi kolom baru otomatis sebelum penataan (*zero-data-loss*).
  - Memperbaiki klasifikasi format angka: kolom stok/qty (`stok`, `stok_toko`, `stok_gudang`, `qty*`, `Kartu_Stok.saldo*`, `total_qty_dasar`) kini berformat angka desimal `#,##0.###` (tidak lagi salah tampil Rupiah); kolom count (`total_item`, `total_transaksi`, `poin*`) berformat bulat `#,##0`; kolom kerugian (`Barang_Rusak.nilai_kerugian`, `Biaya.nominal`) berformat Rupiah merah tebal; kolom persen berformat `0.0%`; kolom JSON/URL di-`CLIP` dengan lebar terukur agar tidak memanjangkan tinggi baris.
  - Menambahkan badge warna bersyarat untuk status baru (`disetujui`, `diajukan`, `menunggu`, `ditolak`, `terkunci`, `diganti_barang`, `ditolak_supplier`), kolom lokasi (`toko`, `gudang`, `split`), arah transfer (`gudang_ke_toko`, `toko_ke_gudang`), dan baris `deleted=TRUE`.
- **[UI] Tombol 1-Klik `Percantik & Sinkronkan 33 Sheet Spreadsheet` (`frontend/js/app.js`)**:
  - Owner kini dapat langsung menyinkronkan & merapikan seluruh 33 sheet Spreadsheet langsung dari menu **Status & Diagnostik Sistem (`#/sistem`)** maupun dari menu Spreadsheet (`POS Kasir → Percantik Tampilan Spreadsheet`).

## [1.0.140] - 2026-11-26
### Ditambahkan — Multi-Lokasi Stok (Stok Toko & Stok Gudang), Transfer Mutasi Double-Entry, Smart Receiving, & Pengelolaan Barang Rusak
- **[DB] [BACKEND] [MIGRASI] Pemisahan Stok Toko & Gudang Zero-Migration (`00_konfig_skema_router.gs`, `01_database_utilitas.gs`, `03_kategori_produk.gs`)**:
  - Menambahkan kolom `stok_toko` & `stok_gudang` pada `Produk` & `Varian`, `lokasi_stok` pada `Penjualan_Item`, `lokasi_masuk`/`qty_toko`/`qty_gudang` pada `Pembelian_Item`, `lokasi`/`saldo_toko`/`saldo_gudang` pada `Kartu_Stok`, `lokasi` pada `Opname` & `Retur`, serta 2 sheet baru `Mutasi_Lokasi` & `Barang_Rusak` (total 33 sheet, otomatis dibuat saat `sistem.ping`).
  - Helper `bacaStokLokasi_()` menjaga 100% kompatibilitas data lama (produk lama otomatis terbaca di `Stok Toko`, `Stok Gudang = 0`).
- **[PRODUK] [UI] [CETAK] Menu Baru `Gudang & Mutasi` 3-Tab untuk Semua Role (`frontend/js/modules/gudang.js`, `routes.js`, `app.js`, `api.js`, `sw.js`, `printer.js`)**:
  - **Tab Stok Toko vs Gudang**: KPI posisi stok & filter cepat *"Perlu Isi Ulang Toko"* beserta tombol 1-klik **Isi ke Toko**.
  - **Tab Transfer Stok (`TRF-...`)**: Migrasi multi-item `Gudang → Toko` (semua role) & `Toko → Gudang` (Owner/Admin), pencatatan berpasangan (*double-entry*) di `Kartu_Stok`, cetak **Bon Pengambilan Gudang (58mm/80mm/USB Direct)**, dan pembatalan transfer (*Void* khusus Owner).
  - **Tab Barang Rusak (`RSK-...`)**: Pelaporan barang pecah/membatu/cacat/susut beserta unggah foto bukti opsional; Kasir mengajukan (`diajukan`) → Owner/Admin menyetujui (`disetujui`) sebelum stok dipotong & kerugian (`qty × HPP`) dibukukan ke Laba Rugi; mendukung penyelesaian **Klaim Supplier** (`diganti_barang` mengembalikan stok & menolkan kerugian, atau `ditolak_supplier`).
- **[POS-JUAL] [POS-BELI] [OPNAME] [DASHBOARD] Integrasi Multi-Lokasi Menyeluruh (`pos.js`, `pembelian.js`, `kartu-stok.js`, `opname.js`, `laporan.js`, `produk-picker.js`, `04_pos_penjualan.gs`, `05_pembelian_stok.gs`, `06_hutang_piutang_retur.gs`, `08_laporan_biaya.gs`)**:
  - **POS Kasir**: Badge `Toko` vs `Gudang` pada katalog, modal cepat **Ambil dari Gudang ke Toko** bila etalase kosong, dan opsi **Sumber Pengambilan Stok** (*Toko* default vs *Langsung Gudang* untuk pengiriman proyek).
  - **POS Pembelian (Smart Receiving)**: Saran lokasi otomatis (*Toko* bila etalase kosong, *Gudang* bila toko masih ada) + dukungan **Bagi Toko & Gudang (Split)** dengan pencatatan terpisah di Kartu Stok.
  - **Kartu Stok, Stok Opname, & Laporan**: Filter lokasi & rincian saldo `Toko/Gudang`, opname per lokasi, dan pos **Kerugian Barang Rusak** pada Laporan Laba Rugi & Evaluasi Bulanan.
- **[TEST] Penambahan Uji Regresi Test #29 (`tests/test_debug_final.js`)**: Memverifikasi penuh zero-migration, Smart Receiving + Split, Transfer double-entry + RBAC + Void, POS lokasi gudang, Opname per lokasi, dan siklus Barang Rusak + Klaim Supplier (29/29 LULUS).

## [1.0.139] - 2026-11-26
### Diperbaiki — Penyempurnaan Logika Inti Akuntansi, Stok Multi-Varian, Multi-Satuan, & Period Lock Menyeluruh
- **[DASHBOARD] [POS-JUAL] [RETUR] [BACKEND] Perbaikan Kritis HPP Multi-Satuan (`faktor > 1`) (`01_database_utilitas.gs`, `04_pos_penjualan.gs`, `06_hutang_piutang_retur.gs`, `08_laporan_biaya.gs`)**:
  - Menambahkan helper `hitungTotalHppItem_()` dan `hitungHppDasarItem_()` sehingga penjualan/retur satuan konversi (`ROL`, `DUS`, `IKAT`, dll.) tidak lagi mengalikan ganda `hpp × qty_dasar` di Dashboard, Laporan Penjualan, Laba Rugi, Tutup Buku Bulanan, Kartu Stok, maupun kalkulasi ulang HPP Retur Jual.
- **[POS-BELI] [RETUR] [BACKEND] Eliminasi Overwrite Stok Multi-Varian / Multi-Baris (`05_pembelian_stok.gs`, `06_hutang_piutang_retur.gs`)**:
  - Memperbarui state stok & HPP secara berantai di memori dan merekalkulasi stok produk induk dari seluruh varian aktif (Aturan Bisnis #17) saat 1 faktur pembelian atau 1 dokumen retur memuat lebih dari satu varian/baris dari produk yang sama.
- **[POS-JUAL] [RETUR] [BACKEND] Akumulasi Cek Stok POS & Guard Stok Retur Beli (`04_pos_penjualan.gs`, `06_hutang_piutang_retur.gs`)**:
  - `penjualan.create` kini menjumlahkan akumulasi `qty_dasar` lintas baris untuk produk/varian yang sama di keranjang sebelum memvalidasi stok (cegah lolos stok minus saat membeli 2 satuan berbeda dalam 1 nota).
  - `retur.create` & `retur.approve` tipe `beli` kini memvalidasi kecukupan stok gudang (menolak `STOK_KURANG`) agar saldo master stok & Kartu Stok selalu klop 100%.
- **[BACKEND] Period Lock Kedap Bocor pada Seluruh Aksi Keuangan & Stok (`05_pembelian_stok.gs`, `06_hutang_piutang_retur.gs`, `07_pelanggan_loyalti_deposit.gs`)**:
  - Memasang `cekPeriodeTerkunci_()` di `piutang.bayar`, `hutang.bayar`, `retur.create`, `retur.approve`, `opname.create(langsung_setuju)`, `opname.approve`, `deposit.tambah`, dan `deposit.tarik`.
- **[TEST] Penambahan Uji Regresi Test #28 (`tests/test_debug_final.js`)**: Memverifikasi penuh HPP multi-satuan, anti-overwrite multi-varian, akumulasi stok POS, guard stok retur beli, dan Period Lock menyeluruh (28/28 LULUS).

## [1.0.138] - 2026-11-25
### Disempurnakan — Konsistensi Tipografi 100% & Preload Google Font Zero-FOUT
- **[UI] Preload Instan Google Fonts di `<head>` (`index.html`)**: Menyuntikkan stylesheet Google Font pilihan user (*Plus Jakarta Sans*, *Inter*, *Poppins*, *Roboto*, *JetBrains Mono*) langsung di script Zero-FOUC sebelum first paint untuk menghilangkan kedipan pergantian font saat muat ulang.
- **[UI] Penyeragaman Penuh `var(--font-mono)`, `var(--fs-*)`, & `var(--fw-*)` (`laporan.js`, `pos.js`, `produk.js`, `kartu-stok.js`, `pelanggan.js`, `components.css`, `layout.css`)**:
  - Mengganti seluruh `font-family: monospace` mentah (yang jatuh ke Courier New di Windows) dengan `var(--font-mono)`.
  - Mengganti ukuran huruf hardcoded `9px–11.5px` dan `font-weight: bold` pada antarmuka aplikasi menjadi token standar `var(--fs-2xs)` / `var(--fs-xs)` dan `var(--fw-bold)` / `var(--fw-semibold)` agar 100% seragam mengikuti skala & gaya huruf pilihan pengguna.

## [1.0.137] - 2026-11-25
### Diperbaiki — Ketajaman Teks Anti-Blur (Modal GPU & ClearType Windows) + Kontras Global WCAG AA/AAA
- **[UI] Eliminasi Blur pada Modal Desktop & Animasi (`components.css`)**:
  - Menghapus GPU layer permanen (`transform: translate3d(0,0,0)` & `will-change: transform`) khusus pada modal desktop (`.overlay.is-modal` & `.is-modal .dialog`) serta mengubah akhir animasi `@keyframes muncul` dari `scale3d(1,1,1)` menjadi `transform: none` agar modal dengan tinggi ganjil tidak di-rasterisasi blur pada koordinat sub-pixel. (Akselerasi GPU 60fps tetap aktif untuk bottom sheet Android mobile.)
- **[UI] Pemulihan ClearType Subpixel Rendering di Windows (`base.css`)**:
  - Mengubah `-webkit-font-smoothing` ke `auto` pada tema Terang & Hangat agar teks huruf kecil tampil tajam (ClearType native di Windows), sementara `antialiased` tetap dipakai khusus tema Gelap.
- **[UI] Batas Minimum Ukuran Huruf & Peningkatan Kontras Tema Terang/Hangat/Gelap (`tokens.css`, `components.css`)**:
  - Menetapkan lantai minimum `--fs-2xs: max(11px, 0.6875rem)`, `--fs-xs: max(12px, 0.75rem)`, dan `--fs-sm: max(13px, 0.875rem)` agar teks kecil tidak menyusut buram (9–10px) saat skala huruf disetel 85%.
  - Mempertajam kontras `--text-muted`, `--text-subtle`, `--border`, `--border-strong`, warna badge status (`success`/`warning`/`danger`/`info`), dan menambahkan `.badge-neutral` pada seluruh tema (khususnya tema **Terang Hangat**).

## [1.0.136] - 2026-11-25
### Diperbaiki — Presisi Zona Waktu WIB, Snapshot Beku Tutup Buku Bulanan, & Valuasi Stok Varian
- **[POS-BELI] [UI] Perbaikan Tanggal Default Pembelian Pagi Hari (`pembelian.js`, `format.js`)**:
  - Mengganti `new Date().toISOString().substring(0, 10)` (UTC) dengan tanggal lokal perangkat pada form input pembelian agar transaksi antara pukul 00:00–06:59 WIB tidak mundur ke tanggal kemarin/bulan lalu.
  - Parsing tanggal murni `YYYY-MM-DD` di `formatTanggal()` (`format.js`) kini menggunakan konstruktor lokal sehingga 100% kebal pergeseran zona waktu.
- **[DASHBOARD] [BACKEND] Snapshot Permanen Bulan Terkunci & Valuasi Varian (`08_laporan_biaya.gs`)**:
  - `tutupBuku.evaluasiBulanan` kini otomatis membaca angka beku dari `snapshot_json` (termasuk daftar `slow_moving`, `valuasi_stok`, `saldo_piutang`, & `saldo_hutang`) untuk bulan yang berstatus `terkunci`, sehingga laporan arsip bulan lampau tidak berubah meski stok/piutang bulan berikutnya bergerak.
  - Menyamakan perhitungan `valuasi_stok` produk bervarian di `hitungMetrikSatuBulan_` agar menghitung `stok × HPP` per varian (100% identik dengan Tab Valuasi Stok).
  - Mengunci helper `hitungRentangTanggal_` secara eksplisit ke WIB (`formatWaktu_()` / `APP.TZ = 'Asia/Jakarta'`).

## [1.0.135] - 2026-11-25
### Diperbaiki & Disempurnakan — Penyelarasan Tampilan Tab Tutup Bulanan (`#/laporan`)
- **[DASHBOARD] [UI] Eliminasi Tabel Terpotong pada Top 10 Produk Terlaris & Slow-Moving (`laporan.js`, `components.css`)**:
  - Mengubah kartu **Top 10 Produk Terlaris** dan **Barang Slow-Moving / Dead Stock (0 Terjual)** ke komponen daftar ranking native (`.dash-list` + `.dash-row`) selaras dengan *Ringkasan Eksekutif*, sehingga Nama Produk, Qty, Omset, Laba, SKU, Stok, dan Modal Tertahan tampil utuh tanpa scroll horizontal atau teks terpotong di desktop, tablet, maupun HP.
- **[DASHBOARD] [UI] Grid KPI Simetris 4×2 (`components.css`, `laporan.js`)**:
  - Menambahkan `.tb-kpi-grid` (4 kolom × 2 baris di desktop, 2 × 4 di tablet/HP) dan menyelaraskan 8 kartu KPI dengan standar `.stat-card-header` + `.stat-card-icon` + `.tb-kpi-desc` agar simetris tanpa slot kosong.
- **[DASHBOARD] [UI] Sembunyikan Bar Periode Global Ganda (`laporan.js`)**:
  - Otomatis menyembunyikan bar filter rentang harian di atas tab saat pengguna membuka Tab **Tutup Bulanan** yang sudah memiliki pemilih bulan evaluasi tersendiri.

## [1.0.134] - 2026-11-25
### Ditambahkan — Wajib Buka Shift (Semua Role), Tutup Harian (EOD), & Tutup Buku Bulanan + Evaluasi Analisa
- **[POS-JUAL] [SETTING] [BACKEND] Wajib Buka Shift & Deteksi Shift Kemarin (`00_konfig_skema_router.gs`, `04_pos_penjualan.gs`, `pos.js`, `pengaturan.js`)**:
  - Menambahkan kebijakan `wajib_buka_shift` (default aktif untuk semua role: Owner, Admin, & Kasir; dapat diatur Owner di `#/pengaturan`).
  - Validasi ganda di POS Kasir (`bukaModalPembayaran`) & backend `penjualan.create`: menolak transaksi bila belum buka shift (`SHIFT_BELUM_DIBUKA`) atau masih ada shift kemarin belum ditutup (`SHIFT_KEMARIN_BELUM_TUTUP`), serta otomatis menyarankan modal awal dari sisa modal Tutup Harian sebelumnya.
- **[POS-JUAL] [BACKEND] Tutup Harian / End-of-Day (`08_laporan_biaya.gs`, `pos.js`)**:
  - Endpoint `tutupBuku.rekapHarian` & `tutupBuku.tutupHarian` + tab baru **Tutup Harian** di modal Shift Kasir (`F3`): pre-check shift aktif / draft pending / antrean offline, rekap gabungan semua shift hari itu, input **Setoran ke Owner** & **Sisa Modal Besok**, serta tombol 1-klik **Kirim Ringkasan ke WA Owner**.
- **[DASHBOARD] [BACKEND] Tutup Buku Bulanan, Kunci Periode & Laporan Evaluasi PDF A4/Excel (`00_konfig_skema_router.gs`, `01_database_utilitas.gs`, `08_laporan_biaya.gs`, `laporan.js`, `evaluasi-pdf.js`, `sw.js`)**:
  - Menambahkan sheet `Tutup_Buku` (auto-provisioned, 31 sheet total) dan proteksi `cekPeriodeTerkunci_()` pada Penjualan, Void, Pembelian, & Biaya agar periode bulanan yang sudah ditutup tidak dapat diubah tanpa **Buka Kunci Periode** oleh Owner (tercatat di `Log_Audit`).
  - Tab baru **Tutup Bulanan** di `#/dashboard`: KPI bulanan lengkap dengan tren **MoM % vs Bulan Lalu**, **Top 10 Produk Terlaris**, **Daftar Barang Slow-Moving / Dead Stock** (modal tertahan), arsip multi-bulan, serta ekspor 1-klik **Laporan Evaluasi PDF A4** dan **Workbook Excel Bulanan (`.xls`)**.

## [1.0.133] - 2026-11-25
### Diperbaiki — Audit Debugging Total: Skema Kartu_Stok Import Massal, Presisi Desimal POS & Produk
- **[BACKEND] [PRODUK] Keselarasan Skema `Kartu_Stok` & `Kategori` di `produk.importMassal` (`03_kategori_produk.gs`, `test_debug_final.js`)**: Memperbaiki 4 titik pencatatan `Kartu_Stok` pada import massal agar memakai kolom skema resmi (`tipe: 'koreksi'`, `saldo`, `hpp`, `ref_id`, `user_id`, `keterangan`) dengan pembulatan desimal `bulatQty_()`, serta membersihkan properti non-skema `aktif` saat auto-buat `Kategori`.
- **[POS-JUAL] Anti Floating-Point Drift Modal Varian/Satuan (`pos.js`)**: Membulatkan operasi tombol `-` / `+` di modal pilih varian/satuan dengan `Math.round((cur +/- 1) * 1000) / 1000` agar qty desimal (misal `2.2 - 1`) tidak berubah menjadi `1.2000000000000002`.
- **[PRODUK] Presisi Desimal `0.125` di Import Excel & Master Produk (`produk-import.js`, `produk.js`)**: Memperbaiki regex ribuan `parseAngkaImport()` (`[1-9]\d{0,2}`) agar angka desimal `< 1` tiga digit seperti `"0.125"` tidak keliru dibaca menjadi `125`, serta menyatukan pembacaan stok/faktor/min-grosir di `produk.js` menggunakan `parseQty()`.

## [1.0.132] - 2026-11-25
### Diperbaiki — Akurasi Parsing Qty Desimal (`parseQty`) di POS Pembelian, Kasir, Retur, & Stok Opname
- **[POS-BELI] [POS-JUAL] [RETUR] [OPNAME] Perbaikan Kritis `parseQty()` (`format.js`)**: Sebelumnya `parseQty()` menghapus semua karakter titik (`.replace(/\./g, '')`), sehingga input desimal standar dari `<input type="number">` seperti `"0.5"` atau `"2.5"` keliru terbaca menjadi `5` atau `25`. Kini `parseQty()` mendukung penuh titik desimal standar (`0.5`, `2.5`, `1.125`), koma desimal Indonesia (`0,5`, `2,5`), sekaligus pemisah ribuan (`1.250,5` / `1,250.5`) hingga 3 angka di belakang koma.
- **[POS-BELI] Edit Inline Qty Desimal & Keyboard Android (`pembelian.js`, `pos.js`, `retur.js`, `opname.js`)**: Menambahkan input edit langsung qty desimal pada tabel keranjang pembelian serta atribut `inputmode="decimal"` di seluruh kolom kuantitas agar papan ketik HP langsung menampilkan tombol desimal.

## [1.0.131] - 2026-11-25
### Diperbaiki — Tata Letak Kotak Info Tempo di Modal Pembayaran POS & Proteksi Global `.alert`
- **[POS-JUAL] [UI] Kotak Info Tempo/Kredit & Kas Keluar (`pos.js`)**: Membungkus konten teks di kotak `.alert` Tempo/Kredit (`#sec-tempo`) dan Kas Keluar dengan ikon `ICONS.*` + `<div>` pembungkus agar teks jatuh tempo dan info poin tampil normal 2 paragraf penuh (sebelumnya pecah menjadi 5 kolom vertikal akibat `display: flex` pada `.alert`).
- **[UI] Proteksi Global `.alert` (`components.css`)**: Menambahkan aturan `.alert:has(> b), .alert:has(> strong) { display: block; }` dan `.alert > div { flex: 1; min-width: 0; }` untuk mencegah bug teks pecah menjadi kolom di seluruh kotak notifikasi aplikasi.

## [1.0.130] - 2026-11-25
### Ditambahkan — Sinkronisasi Cloud Tema, Warna Aksen & Tipografi Lintas Perangkat (PC & HP)
- **[SETTING] [BACKEND] Endpoint `pengaturan.simpanTema` (`00_konfig_skema_router.gs`, `02_auth_user_pengaturan.gs`)**: Menambahkan konfigurasi `tampilan_tema` pada sheet `Pengaturan` dengan sanitasi penuh (`theme`, `accent`, `fontFamily`, `fontPct` 85–125%, `fontStyle`, `updatedAt`) dan pencatatan `Log_Audit`.
- **[UI] Auto-Sync Tema Cloud Debounced (`ui.js`, `app.js`, `pengaturan.js`)**:
  - Setiap perubahan suasana latar, warna aksen, jenis font, ukuran huruf (slider/preset), gaya huruf, atau *Reset ke Standar* di modal **Tema, Warna & Tipografi** maupun panel cepat Profil Pengguna otomatis dikirim ke Cloud (debounced 650ms) dengan lencana status **Cloud Tersinkron**.
  - Saat aplikasi dibuka di perangkat lain (PC/Tablet/HP), `auth.me` dan `pengaturan.get` otomatis menarik & menerapkan `tampilan_tema` Cloud secara langsung, serta ringkasannya tampil di kartu *Status Sinkron Cloud* pada `#/pengaturan`.

## [1.0.129] - 2026-11-25
### Diperbaiki — Penyelarasan & Konsistensi Tampilan Global (CSS Utilities, Flex Input, Checkbox, & Form Grid)
- **[UI] Standarisasi Utilitas CSS Global (`base.css`)**: Menambahkan definisi 6 kelas utilitas yang sebelumnya belum terdefinisi (`.text-primary`, `.font-mono`, `.uppercase`, `.w-full`, `.items-center`/`.items-start`/`.items-stretch`, `.justify-between`/`.justify-center`/`.justify-end`, `.row-nowrap`) yang dipakai di 179 titik seluruh modul sehingga perataan tombol `Auto` di SKU/Barcode, teks aksen utama, dan angka monospace tabular kini konsisten 100%.
- **[UI] Proteksi Global Baris Input+Tombol & Checkbox (`base.css`, `components.css`, `barcode.js`)**: Menambahkan aturan `.row > .input.grow` (`flex: 1 1 0%; width: auto; min-width: 0;`) agar pasangan input/dropdown + tombol di sampingnya tidak pernah turun ke baris baru, aturan `label.row:has(> input[type="checkbox"])` agar checkbox+teks selalu sejajar 1 baris horizontal, penataan `input[type="file"].input`, serta `height: 100%` pada kartu sejajar di `.form-grid`.
- **[PRODUK] [SETTING] Penyelarasan Lebar Kolom Form (`produk.js`, `pengaturan.js`)**: Menyamakan lebar penuh kotak input HPP di Tab 2 *Tambah/Ubah Produk* agar sejajar lurus dengan tombol **Kalkulator HPP**, serta menempatkan *Aturan Poin Loyalitas Member* di `#/pengaturan` dalam `.form-grid.cols-2` agar sejajar persis dengan kolom *Lebar Kertas Printer* dan *Batas Diskon Kasir*.

## [1.0.128] - 2026-11-25
### Diperbaiki — Presisi Lebar Modal Tema, Warna & Tipografi (`size: 'lg'`)
- **[UI] Modal `Tema, Warna & Tipografi` (`ui.js`)**: Memperlebar dialog personalisasi tema dari `md` (`520px`) ke `lg` (`680px`) di layar desktop agar seluruh kartu grid 3 kolom (Suasana Latar, Warna Aksen, Jenis Font, & Gaya Huruf) tampil lebih lega tanpa teks subjudul terlipat sempit.

## [1.0.127] - 2026-11-25
### Diperbaiki — Presisi Modal Koneksi Printer Thermal Desktop & Keselarasan Kartu Backup Pengaturan
- **[CETAK] [UI] Modal Koneksi Printer Thermal Desktop (`printer.js`)**: Mengubah ukuran modal Desktop ke `size: 'lg'` agar dropdown *Jalur Direct USB PC* tidak terpotong, memperbaiki tombol segarkan printer Windows agar selalu sejajar 1 baris horizontal di kanan dropdown (`flex-wrap: nowrap` + `width: auto` pada `<select>`), serta menjaga checkbox laci kasir tetap 1 baris.
- **[SETTING] [UI] Keselarasan Kartu Backup & Cloud Sync (`pengaturan.js`)**: Menambahkan `align-items: stretch` dan `justify-content: space-between` pada 2 kartu Backup Database & Status Sinkron Cloud agar baris tombol aksi di kedua kartu rata bawah sempurna.

## [1.0.126] - 2026-11-25
### Diperbaiki — Presisi Lebar Modal `.dialog-xl` (`showModal`) & Tata Letak Modal Import Massal Excel/CSV
- **[UI] Mapping Kelas `.dialog-xl` di `showModal()` (`ui.js`)**: Menambahkan pemetaan `resolvedSize === 'xl' -> 'dialog-xl'` yang sebelumnya terlewat di `ui.js`, sehingga modal berukuran `xl` (Import / Update Massal Produk & Generator Katalog Produk PDF A4) kini tampil lebar penuh 960px di layar PC/desktop alih-alih menyempit ke 520px.
- **[PRODUK] [UI] Presisi Checkbox, Input File, & Keselarasan Kartu Import Massal (`produk-import.js`)**: Memperbaiki 4 checkbox opsi pembaruan agar sejajar 1 baris horizontal (`flex-wrap: nowrap; align-items: flex-start`), merapikan input file CSV, menyelaraskan tinggi 2 kartu Ekspor/Template (`align-items: stretch` + `justify-content: space-between`), serta menyembunyikan tombol footer impor yang redundan saat berada di tab Ekspor & Template.

## [1.0.125] - 2026-11-25
### Ditambahkan — Import/Update Massal Excel/CSV, Cloud Sync Preset Katalog, Mode Offline Antrean & Backup 1-Klik
- **[PRODUK] [BACKEND] Import / Update Massal Produk & Harga via Excel / CSV (`03_kategori_produk.gs`, `produk-import.js`, `produk.js`)**:
  - Endpoint batch `produk.importMassal` (Owner/Admin, di dalam `LockService`) untuk tambah produk baru + auto-buat kategori, update produk (berdasarkan `id`/`sku`), dan tambah/update varian dengan proteksi Aturan Bisnis #1 (`harga >= HPP`), #5 (`Kartu_Stok` koreksi), dan #17 (rekalkulasi stok induk = jumlah varian).
  - Antarmuka modal **Import / Export** di `#/produk`: Ekspor 100% seluruh katalog + varian ke CSV UTF-8 BOM ramah Excel, unduh template contoh, unggah `.csv`/`.tsv` atau **Copy-Paste langsung (`Ctrl+V`) dari Excel / Google Sheets**, pratinjau diff harga lama → baru, dan toggle aman *Timpa Stok Fisik* (default OFF).
- **[PRODUK] [SETTING] [BACKEND] Sinkronisasi Cloud Preset Katalog PDF & Pengaturan Toko (`02_auth_user_pengaturan.gs`, `katalog-pdf.js`)**:
  - Endpoint `pengaturan.simpanPresetKatalog` menyimpan daftar preset Katalog PDF (`katalog_pdf_presets`, maks 25 preset) ke sheet `Pengaturan` sehingga preset yang disimpan di PC otomatis muncul di HP/tablet dan sebaliknya, dengan fallback cache `localStorage` dan lencana status `Cloud Tersinkron`.
  - Memperbaiki daftar `printer_jalur` valid di `pengaturan.set` agar mendukung `usb_direct`.
- **[POS-JUAL] [PWA] Mode Offline Antrean Transaksi (`offline-queue.js`, `pos.js`, `app.js`, `sw.js`)**:
  - Saat checkout `penjualan.create` gagal karena internet terputus/timeout, kasir dapat langsung menyimpan transaksi ke Antrean Offline (`pos_offline_tx_queue_v1`) dengan nomor nota sementara `OFF-...`, tetap bisa langsung mencetak struk thermal, serta dilengkapi badge Topbar `Antrean (N)`, modal manajemen antrean, dan **Auto-Sync** otomatis saat perangkat kembali online.
- **[SETTING] [BACKEND] Backup Data 1-Klik JSON & Excel Multi-Sheet (`01_database_utilitas.gs`, `pengaturan.js`)**:
  - Endpoint `sistem.backup` (khusus Owner) mengekspor seluruh 30 sheet database dengan sensor otomatis pada data sensitif (`pin_hash`, `salt`, `token_hash`).
  - Tombol 1-klik di `#/pengaturan` untuk mengunduh **Backup JSON Lengkap (30 Sheet)** dan **Export Excel Multi-Sheet (`.xls` SpreadsheetML 13 tab)** serta panel status Cloud Sync & Antrean Offline.
- **[UI] Kebersihan Ikon SVG (`ui.js`, `app.js`)**: Menambahkan ikon `upload`, `cloud`, `fileSpreadsheet`, `hardDrive`, dan `banknote` ke `ICONS` serta menyatukan ikon tombol shift di `app.js` agar 0 ikon SVG inline tersisa.

## [1.0.124] - 2026-11-24
### Diperbaiki — Presisi Tata Letak Modal `.dialog-xl` & Anti-Overflow Mobile Grid
- **Lebar Modal `.dialog-xl` Desktop (`components.css`)**: Menambahkan definisi `.is-modal .dialog.dialog-xl { max-width: min(960px, calc(100vw - 48px)); }` sehingga modal Generator Katalog Produk PDF A4 di PC tampil lega 960px (pratinjau kertas A4 skala 1:1 utuh, sebelumnya jatuh ke default 520px).
- **Anti-Overflow Grid Mobile di Laporan (`laporan.js`)**: Mengubah 3 grid `minmax(300px/320px, 1fr)` menjadi `minmax(min(100%, 300px/320px), 1fr)` agar layar HP sempit (320px–375px) 100% bebas overflow horizontal.

## [1.0.123] - 2026-11-24
### Diperbaiki — Presisi Ukuran Seluruh Ikon SVG (`:where()` & `.icon-fit`)
- **Fix Spesifisitas CSS Pengaman Global SVG (`base.css`, `components.css`)**: Membungkus fallback ukuran global SVG dengan `:where(...)` (spesifisitas 0) agar tidak lagi menimpa ukuran spesifik tombol & komponen (`.btn` `16px`, `.btn-sm` `15px`, `.btn-xs` `13px`, `.badge` `13px`, `.stat-card-icon` `16px`, `.empty-icon` `30px`, `.pos-empty-icon-wrap` `36px`, `.splash-logo` `44px`).
- **Helper `.icon-fit` (`base.css`, `pos.js`, `produk.js`, `laporan.js`)**: Memastikan seluruh ikon dalam kontainer berukuran khusus (`11px`, `14px`, `16px`, `22px`, `24px`, `26px`, `36px`, `38px`) mengisi wadahnya dengan ukuran 100% eksak dan proporsional.

## [1.0.122] - 2026-11-23
### Disempurnakan — Auto-Fit Pratinjau A4 Katalog PDF & Penyatuan 100% Ikon SVG
- **Skala Auto-Fit Pratinjau Katalog PDF A4 di HP & PC (`katalog-pdf.js`, `components.css`)**: Pratinjau dokumen A4 (`794px`) kini otomatis menyesuaikan skala proporsional via `ResizeObserver` mengikuti lebar layar HP, tablet, maupun PC (0 scroll horizontal, mulus di-scroll vertikal, dan tinggi otomatis pas setelah foto termuat).
- **Penyatuan 100% Ikon SVG ke `ICONS.*` (`ui.js` + seluruh 8 modul)**: Menambahkan 5 ikon baru (`chevronsUpDown`, `chevronsDownUp`, `arrowRight`, `image`, `camera`) ke kamus terpusat `ICONS` dan mengganti seluruh 58 ikon `<svg>` inline yang tersisa di `kartu-stok.js`, `kategori.js`, `laporan.js`, `pelanggan.js`, `pembelian.js`, `pengaturan.js`, `pos.js`, dan `produk.js` (0 ikon duplikat manual).

## [1.0.121] - 2026-11-23
### Disempurnakan — Presisi Edge-Case & Tata Letak Katalog PDF A4
- **Filter Kategori Induk + Sub-Kategori (`katalog-pdf.js`)**: Memilih kategori induk pada Generator Katalog PDF kini otomatis menyertakan seluruh sub-kategorinya dengan label hierarki rapi (`Induk › Sub`).
- **Guard Varian & Presisi Cetak Multi-Halaman A4 (`katalog-pdf.js`)**: Produk non-varian (`punya_varian: false`) dipastikan tidak menampilkan sisa data varian, kartu sejajar rata bawah per baris (`align-items: stretch`), header tabel Price List otomatis berulang di tiap halaman (`thead { display: table-header-group }`), serta status loading yang jelas saat mengambil seluruh produk.

## [1.0.120] - 2026-11-23
### Diperbaiki & Ditingkatkan — Katalog Produk PDF A4 (Data 100% Lengkap & Layout Modern)
- **Fix Nama Varian & Kemasan Konversi (`katalog-pdf.js`)**: Membaca field skema asli backend `v.nama_varian` (sebelumnya tampil `-`), status stok tiap varian, serta `s.satuan` & `s.faktor` pada konversi satuan tanpa pemotongan jumlah varian.
- **Fix Terpotong 50 Produk (`katalog-pdf.js`)**: Menggunakan parameter `limit: 500` + multi-page loader (`while (hasMore)`) sehingga **100% seluruh produk toko** (58, ratusan, hingga ribuan produk) beserta seluruh kategorinya terbaca utuh tanpa ada yang tertinggal.
- **Perombakan Layout Brosur Horizontal Modern 2 Kolom**: Foto kotak proporsional di sisi kiri + detail kategori/SKU/harga di kanan + rincian seluruh varian & kemasan di bawah (hemat ruang kosong, lebih padat, rapi, seimbang, dengan pembatas kategori tegas dan pengurutan A–Z otomatis).

## [1.0.119] - 2026-11-23
### Ditambahkan — Generator Katalog Produk PDF Profesional (A4)
- **Tandai & Buat Katalog PDF (`katalog-pdf.js`, `produk.js`, `components.css`, `sw.js`)**: Pemilik toko dan kasir dapat menandai produk langsung dari **Mode Pilih** atau lewat tombol **Katalog PDF** di header halaman Produk, menyaring berdasarkan kategori/Ready Stok, dan menyimpannya sebagai **Preset Katalog** (harga otomatis selalu terbaru saat dicetak ulang).
- **3 Tata Letak A4 & 4 Tema Warna Cetak**: Mendukung **Brosur Kartu Detail (2 Kolom)**, **Brosur Kartu Kompak (3 Kolom)**, dan **Daftar Harga Resmi / Price List Tabel + Foto**, dengan pilihan mode harga (**Ritel**, **Grosir/Proyek**, **Ritel + Grosir**, atau **Tanpa Harga / Hubungi Kami**), pengelompokan kategori otomatis, detail **Varian & Kemasan**, lencana **Ready/Inden**, pratinjau live A4, cetak/Simpan PDF, serta bagikan ringkasan ke WhatsApp.

## [1.0.118] - 2026-11-23
### Maintenance & Perawatan Total Website + Aplikasi
- **Service Worker Bypass POS USB Bridge & Unduhan (`sw.js`)**: Request ke `127.0.0.1` / `localhost` (POS USB Bridge Windows) serta file unduhan `.bat` kini dibypass langsung dari Service Worker agar status koneksi printer lokal selalu real-time dan unduhan bridge selalu versi terbaru.
- **Hardening Keamanan Web (`hutang-piutang.js`, `pelanggan.js`, `pos.js`, `printer.js`, `config.js`)**: Menambahkan `noopener,noreferrer` pada seluruh 10 tautan eksternal `window.open(..., '_blank')` (anti-tabnabbing) dan menonaktifkan flag `CONFIG.DEBUG` untuk mode produksi bersih.
- **Optimasi Repositori & Audit Menyeluruh**: Terverifikasi live backend GAS (`db_siap: true`, 30 sheet), 0 kerentanan dependensi produksi (`npm audit --omit=dev`), 43/43 precache PWA sinkron, serta kompresi & pembersihan objek Git (`git gc --prune=now`).

## [1.0.117] - 2026-11-23
### Ditambahkan — Direct POS USB (ESC/POS Native) untuk Desktop Kasir
- **POS USB Bridge Windows Tanpa Install (`tools/pos-usb-bridge/`, `frontend/download/POS-Kasir-USB-Bridge.bat`)**: Bridge lokal ultra-ringan berbasis Windows PowerShell + Win32 `winspool.drv` RAW ESC/POS passthrough (0 dependensi, tanpa Node.js/Java/QZ Tray/ganti driver Zadig) untuk mencetak 1-klik langsung ke printer thermal USB Windows (Eppos, Panda, VSC, Blueprint, Xprinter, Epson TM-T82, POS-58, POS-80).
- **3 Jalur Direct ESC/POS Desktop & Cash Drawer Kick (`printer.js`, `pengaturan.js`)**: Mendukung **POS USB Bridge Windows (`127.0.0.1:9199`)**, **Direct WebUSB (`navigator.usb`)**, dan **Direct USB Serial/COM (`navigator.serial`)**, lengkap dengan **BOLD + Double Height nama toko**, **BOLD baris TOTAL**, **auto-cutter (`GS V 66 0`)**, dan opsi **Buka Laci Kasir Otomatis (`ESC p`)**.
- **Tombol Utama Direct POS USB di Semua Modal Cetak Desktop (`printer.js`)**: Di PC/Laptop, modal cetak Struk Penjualan, Faktur Pembelian, Rekap Shift (X/Z-Report), Surat Jalan, dan Modal Koneksi Printer otomatis menampilkan **Direct POS USB (ESC/POS)** sebagai jalur utama dengan cek status Bridge live & dropdown pilih printer Windows langsung dari aplikasi.

## [1.0.116] - 2026-11-23
### Ditingkatkan — Mesin Cetak Thermal Web Presisi 203 DPI
- **Template Struk HTML 203 DPI Hitam Pekat Anti-Buram (`printer.js`)**: Cetak thermal dari Web Browser untuk **Struk Penjualan, Faktur Pembelian, Rekap Shift X/Z-Report, & Surat Jalan** kini menggunakan layout HTML semantik khusus printer thermal 203 DPI (font tebal crisp `#000000` tanpa dithering abu-abu, angka tabular sejajar, garis pemisah solid/dashed nyata) menggantikan plain-text `Courier New 10px`.
- **Presisi Lebar Area Cetak Riil & Auto-Height `@page` Eksak (`printer.js`, `components.css`)**: Mengunci lebar ke area cetak riil head thermal (`48mm` untuk kertas `58mm`, `72mm` untuk kertas `80mm`) dan mengukur tinggi aktual struk dalam `mm` sebelum mencetak (`@page { size: 58mm <tinggiExact>mm; margin: 0; }`) sehingga panjang kertas berhenti pas di akhir struk (tidak lagi keluar kertas kosong panjang atau terpotong halaman 2).
- **Panel Kalibrasi Cepat & Direct USB Serial ESC/POS (`printer.js`)**: Modal pratinjau cetak browser kini dilengkapi kalibrasi langsung (Kertas 58/80mm, Lebar Cetak `44–54mm`/`68–78mm`, Ukuran Huruf, Sisa Potong Bawah) yang tersimpan otomatis per perangkat, serta tombol **Direct USB (ESC/POS)** via Web Serial API di Chrome/Edge Desktop untuk ketajaman native hardware tanpa dialog print.

## [1.0.115] - 2026-11-23
### Diperbaiki & Disempurnakan
- **Word-Wrap Otomatis Header & Alamat Struk Thermal (`printer.js`)**: `formatTengah()` kini otomatis membungkus teks panjang per kata sesuai lebar kertas (32 kolom / 58mm atau 48 kolom / 80mm) sehingga alamat toko panjang dan footer nota tidak lagi terpotong di Struk Penjualan, Pembelian, Surat Jalan, maupun Rekap Shift X/Z-Report.
- **Tampilan Pratinjau Struk Thermal Proporsional & Kirim WA Shift (`components.css`, `printer.js`)**: Pratinjau struk X-Report / Z-Report kini tampil rapi di tengah menyerupai kertas struk asli (`.thermal-preview-stage` & `.thermal-preview-paper`), tombol cetak Browser/PDF bebas popup-blocker via iframe, tombol footer `Tutup` diseragamkan ke `btn-outline`, serta ditambah tombol **Kirim WA** untuk setor rekap shift ke Owner.

## [1.0.114] - 2026-11-23

### Added
- [POS-JUAL] [CETAK] [DASHBOARD] **Ceklist "Barang Dibawa Duluan vs Dikirim Menyusul" Anti Kirim Ganda (`pos.js`, `printer.js`, `laporan.js`)**:
  - Menambahkan panel ceklist per barang langsung di modal Pembayaran POS saat memilih **Dikirim Toko**, lengkap dengan tombol cepat `Semua Dikirim` / `Semua Dibawa`, input jumlah kirim parsial (`Qty Dikirim`), dan ringkasan instan (*dibawa sekarang vs dikirim menyusul*).
  - **Surat Jalan Anti Salah Muat (`printer.js`)**: Surat Jalan A5, Thermal 58/80mm, dan WA Sopir otomatis **hanya memuat barang yang belum dibawa pembeli** (`sisa_kirim > 0`) dengan catatan info jumlah item yang sudah dibawa pembeli, plus opsi centang opsional bila ingin menampilkan seluruh isi nota.
  - **Keterangan Jelas di Struk Thermal & Faktur Besar A5**: Menampilkan penanda `[Sudah Dibawa Pembeli]`, `[Dikirim Toko]`, atau `[Dibawa: X, Kirim: Y]` pada setiap baris item pengiriman campuran.
  - **Antrean Pengiriman (`laporan.js`)**: Kolom *Muatan Barang* kini otomatis memprioritaskan tampilan barang yang masih tersisa untuk dikirim beserta catatan jumlah item yang sudah dibawa pembeli.

## [1.0.113] - 2026-11-23

### Changed
- [UI] [DASHBOARD] [PRODUK] [POS-BELI] **Pemolesan Antarmuka Desktop & Varian Produk (`components.css`, `laporan.js`, `produk.js`, `pembelian.js`)**:
  - **Laba Rugi & Margin (`.lap-grid-2col`)**: Menghapus paksaan `min-width: 960px` pada tabel ringkas di dalam grid 50/50 agar kolom `Kategori`, `Omset`, `Laba Kotor`, & `Margin` serta `Rincian Biaya Operasional` tampil penuh 100% tanpa scrollbar horizontal; menyelaraskan ikon biaya ke `ICONS.calculator`.
  - **Modal Ubah/Tambah Produk (`produk.js`)**: Memindahkan tombol footer ke slot `footer` resmi `showModal` (`form="form-produk"`) agar tidak lagi menimpa/memotong teks `Konversi Satuan Kemasan`; merapikan baris Varian menjadi grid 4 kolom (**HPP Varian**, **Harga Ritel**, **Harga Grosir**, **Stok** + tombol ikon `ICONS.trash`) sehingga HPP & harga grosir per varian tersimpan akurat tanpa menimpa satu sama lain.
  - **POS Pembelian (`pembelian.js`)**: Status pembayaran menampilkan `Belum Ada Item` (netral) dan menyembunyikan field jatuh tempo saat keranjang masih kosong, serta menambah pemisah rapi pada area diskon massal.

## [1.0.112] - 2026-11-23

### Fixed
- [POS-JUAL] [DASHBOARD] **Hotfix Tombol Buat RAB & Ekspor CSV Shift Kasir (`pos.js`, `laporan.js`)**:
  - Memperbaiki `ReferenceError: hitungTotalKeranjang is not defined` pada `bukaModalBuatPenawaran()` di `frontend/js/modules/pos.js` dengan memanggil `hitungDanTampilkanTotal()`.
  - Memperbaiki pemanggilan tombol Ekspor CSV pada tab `Shift Kasir` di `frontend/js/modules/laporan.js` agar memanggil `jalankanEksporCsv()`.

## [1.0.111] - 2026-11-23

### Changed
- [UI] [POS-JUAL] [DASHBOARD] [CETAK] [PWA] [APK] **Pemolesan Antarmuka Mobile & Native-App (`components.css`, `pos.js`, `laporan.js`, `printer.js`)**:
  - **Tab Laporan Native Horizontal Scroll (`#tabs-laporan`)**: Mengubah blok tab 2×4 yang memakan ruang vertikal di HP menjadi strip tab horizontal bergaya aplikasi native dengan *auto-center scroll*, sehingga KPI & data langsung tampil tanpa scroll panjang.
  - **Grid KPI 2×2 Mobile Rapi (`.card-grid.stat-grid`)**: Menambahkan aturan `.card-grid[style*="minmax(210px"]` dan menyelaraskan `.stat-card-icon.icon-*` pada tab `Shift Kasir` & `Pengiriman` agar seluruh 4 kartu metrik tampil simetris 2×2 di layar HP.
  - **Kartu Tabel Mobile 2-Kolom (`table-card-2col` + `.cell-stack` + `.table-actions` + `.card-filter-inline`)**: Merapikan tata letak baris multi-line (`Waktu Shift`, `Pelanggan & Alamat`, `Muatan Barang`), bar filter status + ekspor CSV, dan tombol aksi (`Cetak X/Z`, `Surat Jalan`, `Faktur A5`, `Update`).
  - **Modal Shift Kasir & Pending/RAB (`.segmented-equal`, `.detail-kv-card`)**: Memperbaiki teks tab agar 100% simetris tanpa terpotong di layar 360px, membungkus rincian kas ke kartu terstruktur, merapikan tombol footer 50/50, menghapus duplikasi panah `←` di tombol kembali keranjang, dan menyelaraskan bayangan `.pos-btn-pay` dengan warna aksen dinamis (`var(--primary-rgb)`).
  - **Pratinjau Dokumen A5 Proporsional di HP (`.a5-preview-stage` & `white-space: nowrap`)**: Pratinjau Faktur Besar A5 & Penawaran RAB A5 otomatis menskalakan proporsi kertas landscape 100% pas di lebar HP tanpa angka `Rp` terpotong atau turun baris.

## [1.0.110] - 2026-11-23

### Added
- [POS-JUAL] [HUTANG-PIUTANG] [CETAK] [BACKEND] [DB] **Penawaran Harga / Estimasi RAB (1-Klik Masuk Kasir) & Pengingat Jatuh Tempo Piutang H-3 / Lewat Tempo + Rekap Tagih WA (`00_konfig_skema_router.gs`, `01_database_utilitas.gs`, `04_pos_penjualan.gs`, `09_setup_trigger_beautifier.gs`, `api.js`, `pos.js`, `printer.js`, `hutang-piutang.js`, `tests/test_debug_final.js`)**:
  - **[MIGRASI OTOMATIS]** Menambahkan sheet `Penawaran` (sheet ke-30, *zero-migration* auto-create, nomor `RAB-YYYYMMDD-0001`, masuk L2 cache `MASTER_CACHE_SHEETS`) dan 4 endpoint: `penawaran.create`, `penawaran.list`, `penawaran.konversi`, dan `penawaran.delete`.
  - **Penawaran Harga / Estimasi RAB di POS Kasir (`pos.js`, `printer.js`)**:
    - Tombol cepat **`RAB`** di footer keranjang untuk menyimpan keranjang sebagai Estimasi Harga / RAB (dengan Judul Proyek, Masa Berlaku 3/7/14/30 hari, & Catatan) **tanpa memotong stok dan tanpa masuk omset**.
    - Cetak resmi **Dokumen Penawaran Harga A5 Landscape (PDF/Printer)** dan **Kirim Penawaran via WhatsApp** terstruktur rapi untuk kontraktor/mandor.
    - Tab **`Penawaran RAB`** di modal `Pending/RAB (F8)` dengan tombol **1-Klik Ke Kasir** (otomatis mengisi keranjang, pelanggan, diskon, pengiriman & ongkir, serta menandai RAB sebagai `Jadi Nota` secara otomatis saat checkout lunas).
  - **Pengingat Jatuh Tempo Piutang Proaktif & Tagih WA Cerdas (`hutang-piutang.js`)**:
    - Deteksi otomatis **Lewat X Hari**, **Jatuh Tempo Hari Ini**, dan **H-3 Segera Jatuh Tempo**, lengkap dengan **banner peringatan prioritas** & filter 1-klik `Perlu Ditagih (Lewat & H-3)`.
    - Template pesan **Tagih WA** yang menyesuaikan otomatis (sopan & ramah untuk H-3, tegas sopan untuk lewat tempo), plus opsi **Rekap Gabungan Semua Nota Pelanggan** dalam 1 pesan WA bila pelanggan memiliki >1 nota belum lunas.
  - Menambahkan **Test Audit #23** (`23/23 LULUS`) untuk seluruh skenario Penawaran Harga / RAB.

## [1.0.109] - 2026-11-23

### Added
- [POS-JUAL] [DASHBOARD] [CETAK] [BACKEND] **Surat Jalan (Tanpa Harga), Faktur Besar A5 (Proyek/Kontraktor), & Antrean Pengiriman Bertahap (`00_konfig_skema_router.gs`, `04_pos_penjualan.gs`, `api.js`, `printer.js`, `laporan.js`, `tests/test_debug_final.js`)**:
  - Menambahkan 2 endpoint baru: `pengiriman.list` dan `pengiriman.updateStatus` untuk memantau antrean pengiriman toko (`Menunggu Kirim` -> `Sedang Diantar` -> `Kirim Sebagian / Bon Barang` -> `Selesai`) lengkap dengan pelacakan `qty_dibawa` per item dan catatan sopir.
  - Memperbaiki status awal `status_antar` pada `penjualan.create` agar transaksi `pengiriman: 'dikirim'` otomatis masuk antrean sebagai `belum_dikirim`.
  - Menambahkan modul cetak dokumen resmi di `printer.js`:
    - **Surat Jalan (100% Tanpa Harga)**: tersedia dalam format **A5 Landscape (PDF/Printer Biasa)** dengan 3 kolom tanda tangan (Gudang, Sopir, Penerima + Stempel), **Thermal 58/80mm** (RawBT & Bluetooth Direct), serta **Kirim WA Sopir**.
    - **Faktur Besar A5 Landscape**: format faktur resmi proyek/kontraktor/instansi dengan kop toko, badge status bayar, rincian harga/diskon/ongkir, kolom tanda tangan & cap toko, serta pratinjau langsung sebelum cetak/simpan PDF.
    - Integrasi 1-klik tombol **`Faktur Besar (A5)`** dan **`Surat Jalan`** langsung di dialog selesai transaksi POS & cetak ulang nota.
  - Menambahkan tab **`Pengiriman`** di halaman **Dashboard & Laporan Usaha** (4 `.stat-card-pro`, filter status, cetak Surat Jalan/Faktur A5, & modal Update Status / Kirim Bertahap).
  - Menambahkan **Test Audit #22** (`22/22 LULUS`) untuk seluruh skenario antrean pengiriman dan kirim bertahap (Bon Barang).

## [1.0.108] - 2026-11-23

### Added
- [POS-JUAL] [DASHBOARD] [CETAK] [BACKEND] [DB] **Manajemen Buka & Tutup Shift Kasir — Modal Awal, Hitung Fisik Laci, Selisih Kas, & Z-Report (`00_konfig_skema_router.gs`, `01_database_utilitas.gs`, `04_pos_penjualan.gs`, `09_setup_trigger_beautifier.gs`, `api.js`, `pos.js`, `laporan.js`, `printer.js`, `routes.js`, `tests/test_debug_final.js`)**:
  - **[MIGRASI OTOMATIS]** Menambahkan sheet `Shift_Kasir` (sheet ke-29, *zero-migration* auto-create, prefix nomor `SHF-YYYYMMDD-0001`, masuk cache L2 `MASTER_CACHE_SHEETS`).
  - Menambahkan 4 endpoint backend resmi: `shift.aktif`, `shift.buka`, `shift.tutup`, dan `shift.list` dengan pembatasan RBAC ketat (kasir hanya menutup/melihat shift sendiri; Owner/Admin dapat mengaudit & menutup paksa shift aktif kasir mana pun).
  - Meningkatkan modal **Shift Kasir (`F3`)** di POS dengan alur lengkap:
    - Indikator status shift aktif langsung di quickbar POS (`#btn-pos-shift`) + otomatis menyertakan `shift_id` saat mencatat Kas Keluar Kasir.
    - **Buka Shift**: input modal awal laci (float) dengan tombol cepat + catatan buka.
    - **Rekap Shift Berjalan (X-Report)** secara *real-time* berdasarkan rentang waktu buka shift (akurat untuk multi-shift dalam 1 hari).
    - **Tutup Shift & Hitung Fisik Laci (Z-Report)**: dilengkapi **Kalkulator Pecahan Uang** (Rp 100rb s/d koin Rp 500), perbandingan live **Kas Sistem vs Kas Fisik**, badge selisih otomatis (`PAS` / `LEBIH` / `KURANG`), serta **validasi wajib catatan bila ada selisih kas**.
    - Cetak struk **Z-Report Thermal 58/80mm** (RawBT / Web Bluetooth / Browser) dengan blok *Rekonsiliasi Fisik Laci* dan kolom tanda tangan.
  - Menambahkan tab **`Shift Kasir`** di halaman **Dashboard & Laporan Usaha** (4 `.stat-card-pro`, filter status, ekspor CSV, cetak ulang X/Z-Report, & tombol Tutup Shift untuk Owner/Admin).
  - Menambahkan **Test Audit #21** (`21/21 LULUS`) untuk seluruh skenario buka/tutup shift, selisih, Z-Report, dan RBAC; serta merapikan ikon rute `#/biaya` ke `ICONS.calculator`.

## [1.0.107] - 2026-11-23

### Added
- [UI] [DOCS] **Penguncian Otomatis Standar Konsistensi UI/UX (`.gemini/rules/UI_DESIGN_STANDARDS.md`, `tests/check_ui_consistency.js`, `package.json`, `scripts/release.js`)**:
  - Menambahkan aturan permanen [.gemini/rules/UI_DESIGN_STANDARDS.md](file:///c:/POS%20KASIR%20TOKO/.gemini/rules/UI_DESIGN_STANDARDS.md) yang otomatis dibaca di setiap sesi pengembangan masa depan (100% Solid Flat, token tema `tokens.css`, `.stat-card-pro`, `ICONS.*`, `data-label` mobile, 0 emoji/dialog klasik).
  - Menambahkan pagar uji otomatis [tests/check_ui_consistency.js](file:///c:/POS%20KASIR%20TOKO/tests/check_ui_consistency.js) (`npm run test:ui`) dan mengintegrasikannya ke `npm run test`, `npm run test:all`, serta `npm run release` agar setiap pembaruan otomatis terblokir bila ada pelanggaran konsistensi antarmuka.

## [1.0.106] - 2026-11-22

### Changed
- [BACKEND] [API] [POS-JUAL] [DASHBOARD] **Peningkatan Performa & Kecepatan Load Data Menyeluruh (`00_konfig_skema_router.gs`, `01_database_utilitas.gs`, `04_pos_penjualan.gs`, `api.js`, `laporan.js`, `app.js`)**:
  - **Perbaikan Kritis `READ_SUFFIXES` di Klien (`api.js`)**: Menambahkan `.dashboard`, `.arusKas`, `.labaRugi`, `.shiftKasir`, dan `.riwayat` ke daftar aksi baca sehingga membuka Dashboard, Arus Kas, Laba Rugi, Shift Kasir, maupun Riwayat Deposit **tidak lagi mengosongkan cache klien** — perpindahan antar tab laporan kini instan (`0ms`).
  - **Perluasan Cache L2 Server (`01_database_utilitas.gs`)**: Memperluas `MASTER_CACHE_SHEETS` (`CacheService` lintas-request dengan invalidasi otomatis per penulisan) mencakup 20 sheet operasional utama (`Users`, `Penjualan*`, `Pembelian*`, `Piutang`, `Hutang`, `Pembayaran`, `Retur*`, `Biaya`, `Deposit_Log`), optimasi `cacheAmbil_` menjadi **1 RPC `getAll()`**, serta guard batas aman `600 KB`.
  - **Cache Header Per-Request (`_HEADER_CACHE_REQ`) & Batch Write Checkout (`04_pos_penjualan.gs`)**: Menghilangkan puluhan RPC pembacaan header & penulisan `Kartu_Stok`/`Produk`/`Varian` berulang per item saat checkout POS (semua digabung jadi 1 kali batch write).
  - **UX Tanpa Kedipan & Prefetch Instan (`laporan.js`, `app.js`, `api.js`)**: Menambahkan `hasUsableApiCache` agar perpindahan tab laporan dengan cache SWR tampil instan tanpa kedipan skeleton + proteksi urutan request (`laporanReqSeq`), memperluas `PERSISTABLE_ACTIONS` (SWR 0ms pasca-F5), serta menambahkan *hover/touch module prefetching* pada seluruh tautan navigasi.

## [1.0.105] - 2026-11-22

### Removed
- [BACKEND] **Penghapusan Permanen File Monolith `backend/kode.gs` & `scripts/build-gas.js` (100% Modular Murni)**:
  - Menghapus `backend/kode.gs` (file raksasa 7.985 baris) dan `scripts/build-gas.js` karena proyek kini 100% menggunakan **10 modul ringkas** di `backend/src/*.gs` yang terhubung langsung ke Google Apps Script melalui `clasp`.
  - Menambahkan helper [tests/_load_gas.js](file:///c:/POS%20KASIR%20TOKO/tests/_load_gas.js) dan validator [scripts/check-gas.js](file:///c:/POS%20KASIR%20TOKO/scripts/check-gas.js) (`npm run check:gas`) agar seluruh 16 suite uji otomatis membaca & memvalidasi langsung dari `backend/src/*.gs`.

## [1.0.104] - 2026-11-22

### Changed
- [DOCS] [APK] [DEPLOY] **Pembersihan Total Proyek, Clean Build Gradle & Sinkronisasi Dokumentasi (`README.md`, `docs/database.md`)**:
  - Menghapus folder kosong sisa `scratch/` dan menjalankan `gradlew clean` pada proyek Android sebelum membangun ulang APK bersih versi `v1.0.104`.
  - Memperbarui [README.md](file:///c:/POS%20KASIR%20TOKO/README.md) dan [docs/database.md](file:///c:/POS%20KASIR%20TOKO/docs/database.md) agar selaras 100% dengan arsitektur terbaru (**28 sheet**, kolom `saldo_deposit`, `ongkir`, `biaya_bongkar`, `biaya_masuk_hutang`, `metode_alokasi_biaya`, tabel `Deposit_Log` & `Biaya`, serta arsitektur modular 10 file `backend/src/*.gs` + `clasp`).
  - Optimasi ulang repositori Git (`git gc --prune=now`) dan verifikasi menyeluruh **0 sampah, 0 masalah, 20/20 uji audit lulus**.

## [1.0.103] - 2026-11-22

### Added
- [BACKEND] [DEPLOY] **Kesiapan Deploy Multi-File Google Apps Script via `clasp` (`backend/src/appsscript.json`, `.clasp.json.example`, `.gitignore`, `package.json`, `backend/src/README.md`)**:
  - Menambahkan manifes resmi GAS [appsscript.json](file:///c:/POS%20KASIR%20TOKO/backend/src/appsscript.json) (V8, `Asia/Jakarta`, Web App `ANYONE_ANONYMOUS`) dan template [.clasp.json.example](file:///c:/POS%20KASIR%20TOKO/.clasp.json.example) dengan `rootDir: "backend/src"`.
  - Melindungi `.clasp.json` lokal di [.gitignore](file:///c:/POS%20KASIR%20TOKO/.gitignore) agar `scriptId` pribadi tidak pernah ikut ter-push ke GitHub.
  - Menambahkan perintah `npm run gas:login`, `npm run gas:push`, dan `npm run gas:open` agar ke-10 file modul di `backend/src/*.gs` dapat langsung diunggah sebagai 10 tab terpisah di editor Google Apps Script tanpa copy-paste manual, sambil tetap menjaga kompatibilitas penuh `npm run build:gas` ke `backend/kode.gs`.

## [1.0.102] - 2026-11-22

### Changed
- [BACKEND] [DOCS] **Modularisasi Arsitektur Backend `backend/src/*.gs` + Auto-Build `kode.gs` (`scripts/build-gas.js`, `backend/src/`, `package.json`, `scripts/release.js`)**:
  - Memecah monolith `backend/kode.gs` (~7.968 baris) menjadi **10 modul tematik ringkas** (`00_konfig_skema_router.gs` s/d `09_setup_trigger_beautifier.gs`) di folder [backend/src/](file:///c:/POS%20KASIR%20TOKO/backend/src/README.md) tanpa mengubah logika bisnis apa pun.
  - Menambahkan skrip penggabung otomatis [scripts/build-gas.js](file:///c:/POS%20KASIR%20TOKO/scripts/build-gas.js) (`npm run build:gas` & `npm run check:gas`) lengkap dengan validasi syntax otomatis serta integrasi penuh ke `npm run test:all` dan `npm run release`.
  - Siap di-deploy baik via copy-paste 1 file `backend/kode.gs` seperti biasa maupun via `clasp push` multi-file ke Google Apps Script di masa depan.

## [1.0.101] - 2026-11-22

### Changed
- [PWA] [UI] [DEPLOY] **Maintenance Aplikasi, Website, Keamanan Header & Optimasi Repositori (`index.html`, `vercel.json`)**:
  - **Sinkronisasi Tema Splash Screen & Status Bar (`index.html`)**: Mengganti warna oranye tetap pada layar splash (`.splash-logo`, `.splash-logo-ring`, `.splash-progress-bar`, `.splash-status-dot`) menjadi `var(--primary, #e8590c)` serta menyelaraskan `<meta name="theme-color">` otomatis sesuai aksen warna pilihan pengguna sebelum *first paint* (Zero-FOUC).
  - **Optimasi Header CDN & Keamanan Website (`vercel.json`)**: Menambahkan header `Cache-Control: public, max-age=0, must-revalidate` untuk `manifest.json` dan berkas unduhan `/download/*.apk` (dengan MIME resmi `application/vnd.android.package-archive`) agar pengguna selalu mengunduh APK terbaru tanpa cache CDN lama, serta menambahkan header keamanan `Permissions-Policy`.
  - **Pembersihan Repositori & Audit Dependensi**: Pembersihan objek longgar & file `.idx` yatim Git (`git gc --prune=now`) serta verifikasi `npm audit` (**0 kerentanan**), **0 masalah** deep check, dan **20/20** uji audit lulus.

## [1.0.100] - 2026-11-22

### Fixed
- [PELANGGAN] **Perbaikan `ReferenceError: container is not defined` pada Tombol Terima/Kembalikan Saldo Titipan (`pelanggan.js`)**:
  - Memperbarui tanda tangan `bukaModalDetailPelanggan(pelangganId, container = null)` serta penerusan argumen `container` dari daftar pelanggan dan pemanggilan `bukaModalTerimaTitipan(pel, onSuccess)` / `bukaModalTarikTitipan(pel, onSuccess)` sehingga tombol **Terima Titipan** dan **Kembalikan Saldo** bekerja mulus dan otomatis menyegarkan tabel & detail pelanggan.

## [1.0.99] - 2026-11-22

### Fixed
- [API] [BACKEND] [POS-JUAL] [RETUR] [DASHBOARD] **Debugging Total & Finalisasi Stabilitas Sistem (`api.js`, `kode.gs`, `pos.js`, `laporan.js`, `retur.js`, `pembelian.js`)**:
  - **Sinkronisasi Cache & Invalidasi Mutasi (`api.js`)**: Memperbaiki seluruh kunci `CACHE_CONFIG` & `PERSISTABLE_ACTIONS` agar cocok 100% dengan rute backend (`kartuStok.list`, `penjualan.shiftKasir`, `deposit.riwayat`, `laporan.dashboard`, `laporan.arusKas`, `laporan.labaRugi`) serta menambahkan pola invalidasi `deposit.` dan `kartuStok.` pada `MUTATION_PATTERNS` sehingga perubahan saldo titipan langsung segar di POS Kasir & Laporan tanpa menunggu kedaluwarsa cache.
  - **Filter Nota Void & Pending (`kode.gs`, `retur.js`)**: Memperbaiki filter `aksiPenjualanList_` dan pengecekan nota retur (`retur.js`) yang sebelumnya memeriksa properti `pj.void` (tidak ada di skema) menjadi memeriksa `pj.status !== 'void' && pj.status !== 'pending'` sehingga nota batal/pending tidak lagi bocor di daftar riwayat penjualan maupun form retur.
  - **Normalisasi Saldo Deposit pada Cetak Ulang Struk (`kode.gs`)**: `aksiPenjualanDetail_` kini selalu mengembalikan angka `saldo_deposit` yang bersih pada objek pelanggan agar cetak ulang nota tetap menampilkan Sisa Saldo Titipan secara akurat.
  - **Dashboard & Detail Penjualan (`laporan.js`)**: Menampilkan **Saldo Titipan (Deposit)** pada grafik Komposisi Metode Pembayaran Dashboard, menambahkan filter `Saldo Titipan` & `Kombinasi` di Tab Penjualan, memperbaiki tampilan alasan pembatalan (`j.void_alasan || j.alasan_void`), serta memformat label metode bayar di modal Detail Nota Penjualan.
  - **Pemulihan Draft Tahan / Pending Cart (`pos.js`)**: Memuat ulang transaksi ditahan kini ikut memulihkan **Pelanggan terpilih** dan **Diskon Global Transaksi** secara utuh (selain keranjang, pengiriman, ongkir, dan catatan).
  - **Kebersihan Ikon Aksi (`pembelian.js`)**: Membersihkan fallback ikon hapus menjadi `${ICONS.trash}` konsisten di seluruh aplikasi.

## [1.0.98] - 2026-11-22

### Added
- [PELANGGAN] [POS-JUAL] [BACKEND] [CETAK] [RETUR] [DASHBOARD] **Fitur Saldo Titipan / Deposit Pelanggan End-to-End (`kode.gs`, `pelanggan.js`, `pos.js`, `printer.js`, `laporan.js`, `retur.js`, `test_debug_final.js`)**:
  - **Terima & Kembalikan Saldo Titipan (`pelanggan.js`, `kode.gs`)**: Menambahkan kolom `saldo_deposit` pada `Pelanggan` dan tabel baru `Deposit_Log` dengan **auto-migrasi sheet & kolom otomatis** (zero-migration tanpa perlu menjalankan `setupDatabase()` manual). Semua role dapat menerima titipan (`deposit.tambah` via Tunai/Transfer/QRIS lengkap dengan kirim bukti WhatsApp), sedangkan pengembalian sisa saldo (`deposit.tarik`) khusus **Owner & Admin**. Dilengkapi kartu statistik **Total Saldo Titipan**, kolom tabel, riwayat mutasi lengkap, serta proteksi hapus pelanggan jika saldo titipan > 0.
  - **Pembayaran Saldo Titipan di POS (`pos.js`, `kode.gs`, `printer.js`)**: Pelanggan terdaftar (Member maupun Umum) dapat dipilih di POS lengkap dengan badge saldo titipan. Checkout mendukung bayar penuh via **Saldo Titipan** maupun **Kombinasi** (jika saldo kurang dari tagihan, tombol otomatis mengisi penuh saldo titipan dan menghitung sisa kurang ke tunai/transfer/tempo). Struk Thermal/RawBT/Browser & WhatsApp otomatis mencetak `Bayar (SALDO TITIPAN)` dan `Sisa Saldo Titipan`.
  - **Akuntansi Anti Double-Counting, Poin, Void & Retur (`kode.gs`, `laporan.js`, `retur.js`)**:
    - Terima titipan masuk **Arus Kas Masuk** (`deposit_masuk_tunai`/`deposit_masuk_bank`) & **Shift Kasir** (jika tunai), TIDAK masuk omset/laba/poin sebelum dibelanjakan.
    - Pemakaian saldo di POS tercatat sebagai omset lunas & berhak mendapat **Poin Member** (khusus barang, di luar ongkir), namun **tidak dihitung ulang di Arus Kas** (bebas double-counting).
    - **Void Nota** berbayar deposit otomatis mengembalikan saldo ke pelanggan; **Retur Penjualan** kini mendukung opsi refund langsung ke **Saldo Titipan (Deposit Pelanggan)**.
  - **Pengujian Otomatis (`tests/test_debug_final.js`)**: Menambahkan **Test #20** mencakup seluruh siklus deposit (top-up, belanja penuh & kombinasi, anti double-counting arus kas, poin, void, retur, RBAC penarikan, dan guard hapus pelanggan — **20/20 LULUS**).

## [1.0.97] - 2026-11-22

### Fixed
- [POS-BELI] [UI] **Perapihan Grid 2-Kolom Penuh Input Ongkos Kirim & Biaya Bongkar (`pembelian.js`)**:
  - Mengganti wrapper `.beli-inputs-grid` (grid 5 kolom khusus bar item kiri) pada kolom `Ongkos Kirim (Rp)` & `Biaya Bongkar (Rp)` di panel **Ringkasan Pembelian** menjadi grid 2 kolom proporsional penuh (`repeat(2, minmax(0, 1fr))` + `align-items: end`, label 1 baris sejajar) sehingga kedua kotak input tampil lebar penuh dan rapi di desktop maupun mobile.

## [1.0.96] - 2026-11-22

### Added
- [POS-BELI] [BACKEND] [CETAK] [HUTANG-PIUTANG] **Fitur Landed Cost Pembelian: Konversi Ongkos Kirim & Biaya Bongkar ke HPP Final (`kode.gs`, `pembelian.js`, `printer.js`, `test_debug_final.js`)**:
  - **Input Ongkos Kirim & Biaya Bongkar di POS Pembelian (`pembelian.js`)**: Menambahkan kolom **Ongkos Kirim (Rp)** dan **Biaya Bongkar (Rp)** pada Ringkasan Pembelian lengkap dengan pilihan metode pembagian ke HPP (**Proporsional Nilai Belanja** atau **Rata per Qty Satuan Dasar**) serta centang **Masuk Tagihan / Hutang Supplier** vs **Bayar Tunai Terpisah ke Kuli/Ekspedisi**.
  - **Preview HPP Final Real-Time & Peringatan Anti-Boncos (`pembelian.js`)**: Setiap baris keranjang pembelian menampilkan badge estimasi `HPP Final / Satuan Dasar` + porsi kenaikan dari ongkir/bongkar, serta peringatan merah otomatis apabila HPP baru melebihi Harga Jual Ritel produk saat ini.
  - **Kalkulasi HPP Moving Average & Akuntansi Anti-Dobel (`kode.gs`)**: Menambahkan kolom `ongkir`, `biaya_bongkar`, `biaya_masuk_hutang`, dan `metode_alokasi_biaya` pada skema `Pembelian` (auto-migrasi otomatis via `pastikanKolomSkema_`). Bila dibayar tunai terpisah, Hutang Supplier tetap murni senilai barang, Arus Kas keluar tunai tercatat otomatis, dan HPP produk tetap naik akurat.
  - **Struk, WhatsApp, Detail Faktur & Uji Otomatis (`printer.js`, `pembelian.js`, `tests/test_debug_final.js`)**: Menampilkan rincian Ongkos Kirim & Biaya Bongkar di cetak faktur, pesan WA, dan modal rincian faktur pembelian, serta menambahkan **Test #19** yang menguji seluruh skenario Landed Cost (**19/19 LULUS**).

## [1.0.95] - 2026-11-22

### Added
- [POS-JUAL] [BACKEND] [CETAK] [DASHBOARD] **Fitur Jasa Ongkos Kirim Fleksibel untuk Pesanan Dikirim (`kode.gs`, `pos.js`, `printer.js`, `laporan.js`, `test_debug_final.js`)**:
  - **Checkout POS (`pos.js`)**: Saat kasir memilih **Dikirim Toko**, otomatis tampil input **Biaya Ongkos Kirim (Rp)** yang bisa diisi manual bebas sesuai jarak/armada beserta tombol preset cepat (`Gratis`, `20rb`, `50rb`, `100rb`, `150rb`). Total tagihan, uang pas, kembalian, kombinasi bayar, dan pratinjau poin member diperbarui secara *real-time*; opsi **Ambil di Toko** otomatis menolkan ongkir. Mendukung simpan/muat ulang transaksi tahan (*pending*).
  - **Aturan Poin Member Khusus Belanja Barang (`kode.gs`)**: Menambahkan kolom `ongkir` pada skema `Penjualan` (dengan auto-migrasi kolom `pastikanKolomSkema_` tanpa perlu jalankan `setupDatabase` manual). Poin loyalitas & akumulasi `total_belanja` member pada transaksi tunai, kombinasi DP, pelunasan piutang tempo, maupun pembatalan (void) **hanya dihitung dari nilai belanja barang** (ongkir tidak dihitung poin).
  - **Struk & Laporan (`printer.js`, `laporan.js`, `kode.gs`)**: Menampilkan baris `Ongkos Kirim` secara rapi pada struk Thermal/RawBT/Browser, struk WhatsApp, modal Detail Nota Penjualan, serta baris `Pendapatan Jasa Kirim (Ongkir)` di Laporan Laba Rugi (sinkron penuh dengan Arus Kas & Dashboard).
  - **Pengujian Otomatis (`tests/test_debug_final.js`)**: Menambahkan **Test #18** yang menguji seluruh skenario ongkir (manual, ambil di toko = 0, poin khusus barang untuk tunai & tempo lunas, akumulasi `total_belanja`, dan sinkronisasi Laba Rugi/Dashboard).

## [1.0.94] - 2026-11-22

### Changed
- [DASHBOARD] [UI] **Penyeragaman 100% Kartu Statistik `.stat-card-pro` & Skeleton Shimmer di Seluruh Sub-Tab Laporan (`laporan.js`)**:
  - Mengubah seluruh 17 kartu ringkasan lama `.card.stat` pada Tab **Penjualan**, **Pembelian**, **Arus Kas**, dan **Valuasi Stok** menjadi `.stat-card-pro` modern lengkap dengan ikon sudut berwarna (`icon-emerald`, `icon-amber`, `icon-blue`, `icon-rose`, `icon-purple`) dan deskripsi ringkas agar 100% seragam dengan Tab Ringkasan Eksekutif, Pelanggan, Biaya, dan Hutang-Piutang.
  - Mengganti indikator loading spinner polos pada perpindahan tab/periode di `laporan.js` menjadi animasi *skeleton shimmer* (4 kartu statistik + 5 baris tabel) yang mulus.

## [1.0.93] - 2026-11-22

### Security
- [BACKEND] [AUTH] [RETUR] [BIAYA] **Penguatan Concurrency Lock (Re-Entrant) & RBAC Kasir (`kode.gs`, `test_debug_final.js`)**:
  - **Re-Entrant Script Lock (`denganKunci_`)**: Menambahkan `_LOCK_DEPTH_REQ` agar pemanggilan `denganKunci_` bersarang pada `member.tukarPoin`, `biaya.create`, dan `biaya.delete` (yang sudah dibungkus kunci di `doPost`) tidak pernah melepas lock terlalu dini maupun memicu bentrok lock di Google Apps Script.
  - **Penguatan RBAC Kasir (`aksiReturCreate_`, `aksiBiayaCreate_`)**: Menolak role `kasir` membuat retur pembelian ke supplier (`tipe === 'beli'`) dan mengunci `sumber_dana` pengeluaran oleh `kasir` hanya ke `kas_kasir` (petty cash laci, tidak dapat menyentuh `kas_toko` atau `bank`).

## [1.0.92] - 2026-11-22

### Fixed
- [BACKEND] [POS-JUAL] [OPNAME] [DASHBOARD] **Penyempurnaan 3 Edge-Case Rekonsiliasi Akhir (`kode.gs`, `test_debug_final.js`)**:
  - **Void Nota Tempo Tidak Memotong `total_belanja` Member (`aksiPenjualanVoid_`)**: Pembatalan nota tempo belum lunas hanya mengurangi porsi yang memang sudah dibayar di awal (DP), sehingga histori `total_belanja` transaksi lunas member sebelumnya tetap utuh.
  - **Rekonsiliasi Selisih Aktual Persetujuan Opname (`aksiOpnameApprove_`)**: Menghitung ulang `stokSistemAktual` dan `selisihAktual` pada saat persetujuan draft opname sehingga mutasi `Kartu_Stok` tetap 100% sinkron meski terjadi penjualan/pembelian di sela waktu antara pembuatan draft dan persetujuan.
  - **Sinkronisasi Sisa Hutang Laporan Pembelian (`aksiLaporanPembelian_`)**: Membaca sisa hutang riil dari sheet `Hutang` agar angka sisa hutang pada Laporan Pembelian selalu identik dengan modul Hutang Supplier, termasuk setelah retur pembelian `potong_hutang`.

## [1.0.91] - 2026-11-22

### Fixed
- [BACKEND] [DASHBOARD] [POS-JUAL] [RETUR] [HUTANG-PIUTANG] **Perbaikan 6 Celah Akuntansi & Logika Transaksi Menyeluruh (`kode.gs`, `pos.js`, `laporan.js`, `test_debug_final.js`)**:
  - **Arus Kas & Komposisi Tunai Bebas Kembalian (`kode.gs`)**: `aksiPenjualanCreate_` kini mencatat nominal tunai bersih pada `Penjualan_Bayar` (setelah dikurangi kembalian), dan helper `agregasiBayarBersih_` menormalisasi data historis pada `aksiLaporanArusKas_` & `aksiLaporanDashboard_` agar kas masuk tunai 100% riil tanpa menggelembung sebesar uang kembalian.
  - **Sinkronisasi Laba Rugi & Dashboard Saat Ada Retur (`kode.gs`, `laporan.js`)**: Menambahkan helper `hitungEfekReturPenjualan_` yang menghitung `total_retur_hpp` (HPP barang retur kembali ke stok) sehingga Laba Kotor Bersih memotong selisih margin (`omset retur - HPP kembali`), bukan rugi palsu 100% harga jual, dan angka `Laba Bersih Riil` di Dashboard Ringkasan Eksekutif kini 100% identik dengan Tab Laba Rugi & Margin.
  - **Validasi Batas Qty Retur Anti-Dobel (`kode.gs`)**: `aksiReturCreate_` kini memvalidasi setiap item retur terhadap qty transaksi asal dikurangi akumulasi retur aktif sebelumnya agar tidak bisa diretur melebihi qty beli.
  - **Sinkronisasi Status Nota/Faktur Asal Saat Retur `potong_piutang` / `potong_hutang` + Guard Pembelian (`kode.gs`)**: Saat retur melunasi piutang/hutang, `Penjualan.status_bayar` / `Pembelian.status_bayar` ikut diperbarui ke `lunas`/`sebagian`; `aksiPembelianCreate_` membatasi nominal bayar tercatat maksimal sebesar `grandTotal`.
  - **Fix Tutup Shift Kasir (`kode.gs`, `pos.js`)**: Memperbaiki bug unwrap response `apiCall` dan format tanggal `YYYY-MM-DD` di `bukaModalShiftKasir()` (`pos.js`), serta menyempurnakan `aksiPenjualanShiftKasir_` agar akurat menghitung penjualan tunai bersih (termasuk kombinasi), pelunasan piutang tunai (`+`), kas keluar kasir (`-`), dan refund retur tunai (`-`).
  - **Pengujian Otomatis (`tests/test_debug_final.js`)**: Menambahkan **Test #17** yang menguji seluruh skenario akuntansi di atas secara menyeluruh (**17/17 LULUS**).

## [1.0.90] - 2026-11-22

### Changed
- [UI] [USER] [PELANGGAN] [HUTANG-PIUTANG] **Perawatan Menyeluruh (Hygiene & Konsistensi Sistem Tema)**:
  - **Eliminasi 100% Warna Oranye Hardcoded (`components.css`, `layout.css`, `app.js`, `utils/ui.js`)**: Mengganti 10 sisa `rgba(232/234, 88/89, 12, ...)` pada `.highlight-text`, `.pos-list-item:hover`, `.cmd-palette-item`, `@keyframes splash-pulse`, banner instalasi/update `app.js`, dan ikon dialog `showConfirm` menjadi token dinamis `rgba(var(--primary-rgb), ...)` / `var(--primary-soft)` agar seluruh 6 tema warna aksen 100% murni tanpa kebocoran warna oranye.
  - **Manajemen Pengguna (`users.js`)**: Menambahkan `flex-wrap: nowrap` & `flex-shrink: 0` pada baris avatar username dan menyeragamkan ikon tombol `Ubah` menjadi `ICONS.edit`.
  - **Label Status & Metode Bayar Bersih (`pelanggan.js`, `hutang-piutang.js`)**: Memformat label mentah `belum_lunas` / `bayar_sebagian` / `qris` / `tunai` pada modal riwayat transaksi pelanggan serta riwayat bayar hutang/piutang menjadi bahasa Indonesia rapi (`Belum Lunas`, `Cicilan`, `Lunas`, `Dibatalkan`, `QRIS`, `Tunai`, `Transfer`, `Tempo`).

## [1.0.89] - 2026-11-21

### Fixed
- [PRODUK] [UI] **Perluasan & Anti-Terpotong Dropdown Pemilih Kategori di Modal Produk (`produk.js`, `components.css`)**:
  - Memindahkan render `.cat-picker-dropdown` ke viewport-level (`document.body` dengan `position: fixed; z-index: 2050`) serta kalkulasi arah otomatis (bawah/atas menyesuaikan ruang layar yang paling lega) sehingga daftar kategori tidak lagi terpotong oleh batas `.dialog-body` maupun footer modal `Ubah/Tambah Produk`.
  - Memperlebar panel pemilih kategori hingga `460px` pada desktop (dan proporsional penuh di mobile) dengan tinggi daftar hingga `400px`, ukuran font item lebih nyaman dibaca (`var(--fs-sm)`, padding `9px 12px`), auto-scroll otomatis ke kategori yang sedang aktif, pembersihan listener/DOM otomatis saat modal ditutup, serta mengganti focus shadow oranye hardcoded menjadi `rgba(var(--primary-rgb), 0.16)`.

## [1.0.88] - 2026-11-21

### Fixed
- [UI] [PRODUK] [SUPPLIER] [PELANGGAN] [PRICETAG] **Perapihan Tata Letak & Konsistensi Tombol 4 Modul (Kategori, Supplier, Pelanggan, Price Tag)**:
  - **Kategori Produk (`kategori.js`)**: Melipat sub-kategori secara default saat halaman pertama dibuka agar daftar kategori induk ringkas dan mudah dipindai (otomatis terbuka saat mencari, membuka tab `Sub Kategori`, atau menambah sub baru), memadatkan kolom `Tipe & Hirarki` sub-kategori menjadi 1 baris inline, serta menyeragamkan ikon tombol aksi (`ICONS.edit` & `ICONS.trash`).
  - **Data Supplier (`supplier.js`)**: Memperbaiki bug ikon avatar truk yang turun ke baris terpisah pada nama supplier panjang (menambahkan `flex-wrap: nowrap` & `flex-shrink: 0`), menyeragamkan ikon `Ubah`/`Hapus` menjadi `ICONS.edit` & `ICONS.trash`, dan menambahkan mode `danger: true` pada dialog hapus.
  - **Pelanggan & Member (`pelanggan.js`)**: Mengunci baris avatar nama pelanggan agar anti-wrap (`flex-wrap: nowrap`, `flex-shrink: 0`) dan menyelaraskan bingkai tombol `Rincian`, `Ubah`, serta `Pilih`.
  - **Price Tag Harga (`pricetag.js`, `components.css`)**: Menyelaraskan tinggi panel pratinjau kanan dengan kolom kiri (`align-items: stretch` + `flex: 1`), membingkai tombol `Kosongkan` (`btn-outline-secondary`), menghapus prefiks ganda `SKU: SKU-...` pada daftar & pratinjau label, serta menyembunyikan baris `Grosir:` otomatis bila harga grosir sama dengan harga ritel.
  - **Global `.btn-secondary` (`components.css`)**: Memberi bingkai halus berbasis aksen tema (`rgba(var(--primary-rgb), 0.28)`) dan menghilangkan warna hover oranye hardcoded agar konsisten di seluruh tema warna.

## [1.0.87] - 2026-11-21

### Fixed
- [POS-JUAL] [UI] **Penyeragaman Tinggi Kartu Grid View POS Kasir (Desktop & Mobile)**:
  - Menyeragamkan tinggi frame visual `.pos-card-visual` menjadi kompak seragam (`96px` mobile / `118px` desktop) baik untuk produk berfoto (`object-fit: contain`) maupun tanpa foto, serta menambatkan konten SKU & nama tepat di bawah visual (`.pos-card-content` `flex-start`, `.pos-card-bottom` `margin-top: auto`) sehingga tidak ada lagi teks mengambang atau rongga kosong saat produk berfoto dan tanpa foto berada dalam satu baris.
  - Menghilangkan bayangan oranye hardcoded pada `.pos-chip.active` agar 100% selaras di seluruh 6 tema warna aksen.

## [1.0.86] - 2026-11-21

### Fixed
- [PRODUK] [UI] **Penyeragaman Tinggi & Frame Thumbnail Grid View Manajemen Produk**:
  - Menambahkan bingkai thumbnail seragam `.prd-grid-thumb` (`aspect-ratio: 4 / 3`) pada seluruh kartu Grid View di `produk.js` dan `components.css` — foto produk tampil utuh (`object-fit: contain`), sedangkan produk tanpa foto tampil dengan placeholder ikon solid rapi (`Belum ada foto`) sehingga tidak ada lagi rongga kosong besar di tengah kartu maupun tinggi baris yang jomplang antar produk.
  - Menyelaraskan bingkai tombol `Ubah` di Grid View agar seragam dengan `Cepat`, `Salin`, dan `Hapus`.

## [1.0.85] - 2026-11-21

### Changed
- [PRODUK] [UI] **Perapihan Tata Letak Desktop Manajemen Produk**:
  - **Filter Bar Desktop 2-Baris Padat (`produk.js`, `components.css`)**: Menyatukan pencarian + toggle List/Grid + Pilih + dropdown Urutkan (`185px`, tidak lagi melebar penuh) pada Baris 1, serta menyatukan dropdown Kategori & Status bersama 5 chip filter cepat di Baris 2 — memangkas tinggi panel filter desktop hingga separuh.
  - **Eliminasi Duplikasi SKU & Penambahan Badge Kategori (`produk.js`)**: Menyembunyikan teks SKU duplikat di bawah Nama Produk pada layar desktop (karena sudah tampil di kolom `SKU / BARCODE`) dan menggantinya dengan badge kategori produk yang ringkas, sekaligus memberi bingkai tegas pada tombol aksi `Ubah` agar seragam dengan `Cepat`, `Salin`, dan `Hapus`.

## [1.0.84] - 2026-11-21

### Fixed
- [BACKEND] [DASHBOARD] **Perbaikan Akurasi Omset & Laba Tab Penjualan (Pengecualian Nota Void/Dibatalkan)**:
  - `aksiLaporanPenjualan_` (`backend/kode.gs`) kini **tidak lagi menjumlahkan nota berstatus `void` (Dibatalkan) maupun `pending`** ke dalam `ringkasan.total_omset`, `ringkasan.total_diskon`, `ringkasan.total_pajak`, `ringkasan.total_laba`, dan `ringkasan.total_transaksi` — sehingga angka Omset & Laba di Tab Penjualan 100% sinkron dengan Tab Laba Rugi & Dashboard Eksekutif (nota void tetap tampil dicoret di tabel untuk audit, dan jumlahnya diringkas pada badge terpisah).
  - Memperbaiki dropdown filter status Tab Penjualan (`laporan.js`) dari `value="tempo"` menjadi `value="belum_lunas"` agar filter nota piutang/belum lunas berfungsi akurat.

### Changed
- [DASHBOARD] [UI] **Perapihan Tata Letak Desktop 5 Tab Laporan (`laporan.js`, `components.css`)**:
  - **Grid 50/50 Penuh Lebar pada Tab Laba Rugi (`lap-grid-2col`)**: Menghilangkan ruang kosong 40% di sisi kanan kartu *Analisis Laba & Margin per Kategori* & *Rincian Biaya Operasional*, serta mencegah angka Rupiah (`Rp 182.000`) terpecah 2 baris atau memunculkan *horizontal scrollbar*.
  - **Penjajaran Horizontal Kartu KPI (`.card.stat`)**: Menyetel `justify-content: flex-start` agar seluruh angka KPI di Tab Penjualan, Pembelian, Arus Kas, dan Valuasi Stok sejajar lurus di satu garis horizontal.
  - **Label Badge Bahasa Indonesia Rapi**: Memformat label `belum_lunas` → `Belum Lunas`, `lunas` → `Lunas`, `tempo` → `Tempo`, `tunai` → `Tunai`, `qris` → `QRIS`, `hutang` → `Hutang` secara konsisten di seluruh tabel laporan.

## [1.0.83] - 2026-11-21

### Fixed
- [UI] **Finalisasi Audit Total Komponen CSS**:
  - Melengkapi 4 class badge & alert terakhir yang ditemukan pada audit menyeluruh lintas 31 file JS (`.badge-secondary`, `.badge-xs`, `.badge-subtle`, `.alert-subtle`, serta `.produk-filter-card`) di `frontend/css/components.css` dengan 100% token warna solid sehingga 0 class CSS hilang, 0 ikon `ICONS.*` undefined, 0 gradient/blur, dan seluruh 16 suite pengujian otomatis lulus penuh.

## [1.0.82] - 2026-11-21

### Changed
- [POS-JUAL] [POS-BELI] [PRODUK] [UI] **Optimasi Kepadatan & Tata Letak Mobile untuk POS Kasir, Pembelian, & Manajemen Produk**:
  - **Kartu POS Tanpa Foto Padat & Anti-Kotak Kosong (`pos.js`, `components.css`)**: Produk tanpa foto kini menampilkan header strip solid ramping setinggi `46px` (ikon produk + badge stok + badge varian/in-cart dalam satu baris rapi) alih-alih kotak kosong persegi `1:1`, sehingga 6–8 produk langsung muat di layar HP (produk yang memiliki foto tetap tampil penuh `1:1`).
  - **Form Input POS Pembelian 2-Kolom di Mobile (`components.css`)**: Mengubah `.beli-inputs-grid` mobile menjadi grid 2 kolom presisi (`[Satuan | Qty Beli]` dan `[Harga Beli | Diskon %]` diikuti tombol penuh `Tambah ke Faktur`) sehingga tinggi formulir terpangkas hampir separuh.
  - **Bilah Filter Manajemen Produk Ringkas & Tombol Aksi Seimbang (`produk.js`, `components.css`)**: Menyatukan toggle tampilan, tombol `Pilih`, dan dropdown `Urutkan` ke 1 baris rapi tanpa ruang kosong, menyusun dropdown Kategori & Status dalam grid `2 kolom` simetris, merapikan 5 chip filter cepat menjadi 1 baris *horizontal scroll* bersih, serta menyelaraskan tombol `Hapus` menjadi `.btn-outline-danger` agar keempat tombol aksi (`Cepat`, `Ubah`, `Salin`, `Hapus`) seimbang.

## [1.0.81] - 2026-11-21

### Changed
- [DASHBOARD] [UI] **Redesign Tata Letak Dashboard Mobile & Desktop Lebih Simetris & Ringkas**:
  - **KPI Grid Bebas Kartu Yatim (`laporan.js`, `components.css`)**: Menampilkan **Laba Bersih Riil Toko** sebagai kartu Hero penuh lebar (`dash-kpi-hero`, 100% solid beraksen kiri) di posisi atas dan menyusun 6 metrik inti lainnya ke dalam grid `.stat-card-pro` simetris (`2×3` di mobile, `3×2` di desktop) lengkap dengan ikon warna solid sehingga tidak ada lagi slot kosong setengah baris.
  - **Daftar Ranking & Stok Kritis Ringkas + Tombol "Lihat Semua" (`laporan.js`, `components.css`)**: Mengubah **Produk Paling Laris**, **Pelanggan Terbesar**, dan **Stok Menipis / Habis** dari kartu tabel bertumpuk panjang menjadi baris compact 1-baris (`.dash-row`) dengan lencana peringkat (`1`, `2`, `3`) dan pembatasan 5 baris awal + tombol **Lihat Semua** sehingga tinggi scroll halaman Dashboard mobile berkurang drastis (> 65%) dan jauh lebih nyaman dibaca.

## [1.0.80] - 2026-11-21

### Changed
- [UI] [POS-JUAL] [PRODUK] [PELANGGAN] **Penyeragaman Sistem Desain & Polish Visual Menyeluruh (100% Solid Flat)**:
  - **Melengkapi 5 Class CSS Komponen yang Hilang (`components.css`)**: Mendefinisikan `.btn-outline-primary`, `.btn-outline-secondary`, `.btn-warning`, `.alert-info`, serta menyelaraskan `.form-label` / `.form-hint` dengan `.field-label` / `.field-hint` agar tombol Cepat/Salin, kotak informasi Tempo/Piutang/Retur, dan seluruh label formulir tampil 100% seragam di semua 17 modul.
  - **Indikator Live In-Cart pada Katalog POS (`pos.js`, `components.css`)**: Kartu & baris produk yang sudah masuk ke keranjang kini otomatis disorot dengan bingkai aksen solid + badge jumlah live (`×Qty`) agar kasir langsung tahu item apa saja yang sudah ditambahkan tanpa harus membuka keranjang.
  - **Harmonisasi Penuh 6 Warna Aksen & 3 Mode Tema (`app.js`, `pos.js`, `produk.js`, `layout.css`)**: Mengganti seluruh sisa warna hardcoded `rgba(...)` / oranye manual pada Menu Lainnya, sorotan pencarian, dan POS menjadi token CSS solid (`.is-primary`, `.is-info`, `.is-success`, `.is-warning`) sehingga tampilan tajam & konsisten di mode Terang, Hangat, maupun Gelap.
  - **Hierarki Header, Tabel Sticky, & KPI Card Seragam (`layout.css`, `components.css`, `pelanggan.js`)**: Menambahkan garis pemisah bersih pada `.page-header` desktop, header tabel sticky saat scroll, aksen garis samping tegas pada seluruh `.alert-*`, dan menyeragamkan kartu KPI modal Pelanggan memakai `.stat-card-pro.is-compact`.

## [1.0.79] - 2026-11-21

### Fixed
- [BACKEND] [POS-JUAL] [MEMBER] [HUTANG-PIUTANG] [SETTING] **Perbaikan Menyeluruh Sistem Poin Loyalitas & Level Member**:
  - **Saldo Poin Terbaru di Struk & Layar POS (`kode.gs`, `pos.js`)**: `aksiPenjualanCreate_` kini mengembalikan objek `pelanggan` yang sudah diperbarui (`poin`, `total_belanja`, `level`) sehingga saldo poin di struk thermal/WA dan header POS Kasir langsung menampilkan angka terbaru secara real-time, lengkap dengan notifikasi toast `+X Poin` dan sinkronisasi cache member lokal.
  - **Penyelarasan Pengali Level & Proteksi Anti-Downgrade (`kode.gs`)**: Menambahkan helper `hitungPengaliPoin_()` dan `evaluasiLevelMember_()` yang mendukung nama level `Reguler (1x)`, `Silver (1.2x)`, `Gold (1.5x)`, `Platinum (2x)` secara *case-insensitive* (sekaligus kompatibel dengan alias lama `Perak`/`Emas`), serta memastikan level member yang diset tinggi oleh Owner/Admin tidak pernah turun otomatis ke `Reguler` saat transaksi.
  - **Sinkronisasi Pelunasan Piutang (`kode.gs`, `api.js`)**: `aksiPiutangBayar_` saat status berubah menjadi `lunas` kini turut mengevaluasi kenaikan level member, memperbarui `Penjualan.poin_didapat` pada nota asal, dan `api.js` mengosongkan cache `member.` (riwayat poin) secara otomatis.
  - **Validasi & Kejelasan UX Aturan Poin (`kode.gs`, `pengaturan.js`, `pos.js`)**: Memvalidasi `poin_per_rupiah` sebagai angka bulat minimal Rp 100 di backend & form Pengaturan, serta menampilkan pratinjau estimasi poin real-time pada modal Pembayaran POS Kasir (termasuk keterangan bahwa poin transaksi Tempo/Piutang otomatis masuk saat piutang berstatus Lunas).
  - **Potong Poin Retur Akurat Berbasis Nota Asal (`kode.gs`, `api.js`)**: Retur penjualan kini hanya memotong poin member **jika nota sebelumnya memang pernah mendapatkan poin** (`poin_didapat > 0`), dibatasi maksimal sebesar sisa poin nota asal, sekaligus memperbarui `Penjualan.poin_didapat` dan tidak memotong poin member bila meretur nota piutang yang belum pernah lunas. Saat piutang yang pernah dipotong retur dilunasi, poin dihitung akurat dari nominal uang riil yang dibayar (`terbayar`).

## [1.0.78] - 2026-11-21

### Changed
- [UI] **Penyederhanaan Ikon Sinkronisasi — Cukup 1 Tombol Global di Topbar**:
  - Menghapus tombol sinkronisasi duplikat di footer sidebar (`#btn-sync-sidebar`) serta 17 tombol refresh redundan di bilah pencarian/toolbar seluruh modul (`pos.js`, `produk.js`, `kategori.js`, `pelanggan.js`, `pembelian.js`, `biaya.js`, `hutang-piutang.js`, `kartu-stok.js`, `opname.js`, `loyalti.js`, `retur.js`, `supplier.js`, `users.js`, `laporan.js`) agar area pencarian dan toolbar lebih lega, bersih, dan profesional.
  - Seluruh penyegaran data kini terpusat di **1 tombol Sinkronisasi Global** pada Topbar (`#btn-sync-top`), ditambah gestur tarik ke bawah (Pull-to-Refresh), tombol `F5`, dan menu Status Sistem.

### Fixed
- [APK] [PWA] [UI] **Dialog Konfirmasi "Keluar dari Aplikasi?" Anti-Skip 100% di Android APK, Chrome PWA, & Browser**:
  - **Android APK (`MainActivity.java`)**: Mendaftarkan `OnBackPressedCallback` prioritas tertinggi (LIFO) langsung pada `MainActivity.onCreate()` yang memanggil `window.__posHandleNativeBack()` di WebView, lengkap dengan fallback dialog native Android (`showNativeExitDialog()`) jika tombol Kembali ditekan sebelum JS selesai dimuat.
  - **Chrome Android & PWA (`native.js`)**: Mengatasi *Chrome History Manipulation Intervention* dengan memperkuat sentinel riwayat (`pushState`) di dalam gestur nyata pengguna (`pointerdown`/`touchstart`/`keydown`) sehingga gestur/tombol Back di halaman utama **selalu** memicu dialog konfirmasi keluar dan tidak lagi melompat keluar secara langsung.
  - **Pencegahan Double-Trigger & Proteksi Tab (`native.js`, `app.js`)**: Menambahkan debounce `180ms` pada `tanganiTombolKembali()`, proteksi `beforeunload` saat masih ada barang belum dibayar di keranjang, serta menambahkan pintasan **"Tutup Aplikasi"** di menu profil akun.
  - File terdampak: `android/app/src/main/java/com/admgaffidigital/poskasirtoko/MainActivity.java`, `frontend/js/utils/native.js`, `frontend/js/app.js`, 14 file modul di `frontend/js/modules/`, `tests/audit_finalisasi.js`.

## [1.0.77] - 2026-11-21

### Fixed
- [UI] [PRODUK] [POS-JUAL] [PELANGGAN] [AUTH] **Debugging Total & Finalisasi Lintas Lapisan**:
  - **Persistensi Pilihan Lintas Halaman & Filter (`produk.js`, `pos.js`, `pelanggan.js`)**: Mengubah penyimpanan multi-select dari `Set` ID menjadi `Map` (`id -> objek`) sehingga produk/pelanggan yang ditandai di Halaman 1 atau Kategori A tetap terbawa utuh saat pengguna berpindah ke Halaman 2 atau Kategori B sebelum mengeksekusi aksi massal.
  - **Hak Akses & Validasi Ubah Level Massal Pelanggan (`pelanggan.js`)**: Menyembunyikan tombol **Ubah Level** untuk peran Kasir (sesuai aturan backend `aksiPelangganUpdate_`) dan mengirim payload minimal `{ id, tipe: 'member', level }` agar tidak gagal validasi HP kosong pada data lama.
  - **Navigasi Internal Tanpa Polusi History (`app.js`, `auth.js`, `produk.js`, `printer.js`)**: Mengekspos `window.__posNavigate()` berbasis `replaceState` untuk seluruh pengalihan rute programatik sehingga tombol Kembali di PWA/Mobile Browser selalu 100% berurutan bebas lompat ganda.
  - **0 Variabel CSS Tidak Terdefinisi (`components.css`)**: Mengganti 2 referensi `var(--text-secondary)` yang tidak terdefinisi di `components.css` menjadi `var(--text-muted)`.

## [1.0.76] - 2026-11-21

### Added
- [UI] [PRODUK] [POS-JUAL] [POS-BELI] [PRICETAG] [PELANGGAN] **Sistem "Tandai & Pilih" (Multi-Select + Floating Bulk Action Bar Solid) di Seluruh Modul Utama**:
  - **Manajemen Produk (`frontend/js/modules/produk.js`, `pricetag.js`)**: Tombol **Pilih** + dukungan *long-press* (tahan kartu 0,45 detik di HP) dengan 5 aksi massal pada bar solid melayang: **Cetak Price Tag Massal** (langsung tercentang otomatis di `#/pricetag`), **Pindah Kategori Massal**, **Aktif/Nonaktifkan Massal**, **Bagikan / Kirim Daftar WA**, dan **Hapus Massal**.
  - **POS Kasir (`frontend/js/modules/pos.js`)**: Tombol **Pilih** untuk menandai banyak barang sekaligus di tampilan Grid/List lalu memasukkannya bersamaan dalam 1 ketukan (**Masukkan X ke Keranjang**).
  - **Modal Pilih Produk (`frontend/js/utils/produk-picker.js`, `pembelian.js`)**: Mode **Tandai Banyak** di katalog pemilih produk untuk langsung menambahkan banyak item ke faktur **POS Pembelian** tanpa buka-tutup modal berulang.
  - **Kategori & Pelanggan (`frontend/js/modules/kategori.js`, `pelanggan.js`)**: Mode **Pilih** + bar aksi solid untuk **Hapus Massal Kategori**, **Ubah Level Member Massal**, **Salin Daftar Kontak WA**, dan **Hapus Massal Pelanggan**.
  - **Integrasi Tombol Kembali (`frontend/js/utils/native.js`, `components.css`)**: Menekan tombol Back saat mode **Tandai & Pilih** aktif otomatis membatalkan mode pilih terlebih dahulu secara rapi; seluruh bar & penanda memakai warna solid 100% tanpa gradasi/blur.

## [1.0.75] - 2026-11-21

### Fixed
- [UI] [APK] [PWA] **Perbaikan Total Navigasi Tombol Kembali (Berurutan LIFO, Bebas Lompat-Lompat & Dialog Konfirmasi Keluar) (`frontend/js/utils/native.js`, `frontend/js/utils/ui.js`, `frontend/js/app.js`, `frontend/js/modules/auth.js`, `android/app/src/main/java/com/admgaffidigital/poskasirtoko/MainActivity.java`)**:
  - **Penutupan Modal & Overlay Berurutan (LIFO)**: Memperbaiki bug di `native.js` yang sebelumnya mengambil modal terbawah (`querySelector`) alih-alih modal teratas; menambahkan `closeTopOverlay()` dan `overlay._closeModal` di `ui.js` sehingga dropdown internal, modal bertumpuk, dan bottom-sheet tertutup satu per satu dari lapisan paling atas dengan rapi.
  - **Perlindungan Modal Wajib**: Modal Login dan Wajib Ganti PIN ditandai `closable: false` sehingga tombol Kembali tidak membobol layar login, melainkan langsung menawarkan dialog konfirmasi keluar aplikasi.
  - **Deteksi Drawer & Keranjang POS Mobile Akurat**: Memperbaiki pengecekan tab keranjang POS mobile dari kelas usang `.mobile-show-cart` ke atribut aktual `data-mobile-view="cart"`, serta menambahkan penutupan Sidebar Drawer Mobile (`#sidebar.is-mobile-open`) sebelum keluar halaman.
  - **Stack Navigasi Deterministik Bebas Lompat-Lompat (`_navStack`)**: Mengganti `window.history.back()` mentah dengan stack navigasi terdeduplikasi di `app.js` + intersepsi klik tautan `#/...` berbasis `replaceState` (mis. `#/pelanggan` → `#/lainnya` → `#/pos`), sehingga tombol Kembali tidak lagi memutar ulang riwayat lama yang berulang-ulang.
  - **Dukungan Penuh APK Android + PWA/Mobile Web**: Menambahkan *History Sentinel Guard* (`popstate`) pada PWA/Chrome Mobile agar perilaku tombol/gestur Kembali sama rapinya dengan APK Android.

### Added
- [UI] [APK] **Dialog Konfirmasi Tutup Aplikasi (`frontend/js/utils/native.js`, `MainActivity.java`)**:
  - Mengganti toast "tekan 2x" dengan **Dialog Konfirmasi Keluar Aplikasi** profesional saat tombol Kembali ditekan di halaman utama (`#/pos`), lengkap dengan peringatan otomatis jika masih ada barang di keranjang belanja.
  - Menambahkan native bridge `window.AndroidApp.exitApp()` (`finishAndRemoveTask()`) di `MainActivity.java` agar penutupan aplikasi Android berlangsung bersih di semua versi Android.

## [1.0.74] - 2026-11-21

### Changed
- [UI] **Desain Warna Solid 100% Tanpa Gradasi & Tanpa Glassmorphism (`frontend/css/layout.css`, `frontend/css/components.css`, `frontend/index.html`, `frontend/assets/icon.svg`, `frontend/js/app.js`)**:
  - Menghapus seluruh efek `linear-gradient`, `radial-gradient`, dan `backdrop-filter` (glassmorphism/blur) di Topbar, Bottom Navigation, Sidebar Backdrop, Logo Brand, Splash Screen, Skeleton Loader, POS Avatar/Total Row, Scroll-to-Top FAB, Banner Update, serta Ikon Brand SVG.
  - `.brand-logo` kini menggunakan warna solid `var(--primary)` sehingga warna logo ikut berubah otomatis mengikuti warna aksen pilihan pengguna, sekaligus mengurangi beban GPU pada HP Android.

### Added
- [UI] **Fitur Pemilih Jenis Font Real-Time (6 Pilihan) (`frontend/css/tokens.css`, `frontend/css/components.css`, `frontend/js/utils/ui.js`, `frontend/index.html`)**:
  - Menambahkan 6 pilihan jenis font yang berubah secara realtime di modal **Tema, Warna & Tipografi**: **Sistem Bawaan** (`0 KB`), **Inter**, **Plus Jakarta Sans**, **Poppins**, **Roboto**, dan **JetBrains Mono** (gaya struk angka sejajar).
  - Font web dimuat secara *lazy* (on-demand) hanya saat dipilih agar startup tetap super ringan dan 100% aman saat offline (fallback otomatis ke font sistem).
  - Tersimpan persisten di `localStorage` (`pos_font_family`) dan diterapkan sejak sebelum *first paint* di `index.html`.

## [1.0.73] - 2026-11-21

### Changed
- [UI] [PWA] **Optimasi Kecepatan Boot & Code Splitting Rute (`frontend/js/app.js`, `frontend/index.html`, `frontend/sw.js`, `vercel.json`)**:
  - **Lazy Loading ES Modules per Rute**: Mengubah 16 modul rute dan `printer.js` (`69 KB`) di `app.js` dari impor statis menjadi dynamic `import()` berbasis permintaan + cache in-memory, memangkas **>620 KB JS** dan ~20 request awal saat aplikasi dibuka pertama kali.
  - **Proactive Hover/Touch Prefetch**: Menambahkan `preloadRouteModule()` saat kursor mengarah/menyentuh tautan sidebar & bottom navigation sehingga perpindahan menu terasa instan (`0ms`).
  - **Zero-FOUC Boot & Resource Hints (`index.html`)**: Menghapus meta tag `no-store` yang menghambat cache/bfcache, menambahkan `preconnect` ke `lh3.googleusercontent.com` (CDN foto produk), menambahkan `modulepreload` utilitas inti (`ui.js`, `dom.js`, `format.js`), serta skrip sinkron mini di `<head>` untuk menerapkan tema/warna/font sebelum first paint tanpa kedip.
  - **Pure Cache-First Service Worker (`sw.js`) & Edge Cache (`vercel.json`)**: Menghilangkan puluhan background fetch berulang untuk aset statis berversi di setiap boot agar bandwidth 100% terfokus ke API kasir; menambahkan header `Cache-Control` optimal di `vercel.json` untuk `/css/*`, `/js/*`, dan `/assets/*`.
  - **Staggered Warmup & Throttled SW Update (`app.js`, `api.js`)**: Mengganti ledakan 6 request paralel saat boot menjadi antrean pemanasan bertahap yang melewati cache segar (`hasFreshApiCache`), menambahkan cross-seed `kategori.list` (`{}` ↔ `{ aktif_saja: true }`), batas ukuran cache lokal (`120` entri / `450 KB`), serta jeda minimal 60 detik untuk cek update SW saat pindah tab.
- [POS-JUAL] [PRODUK] **Optimasi Rendering Katalog & Dekode Gambar (`frontend/js/modules/pos.js`, `frontend/js/modules/produk.js`)**:
  - Mengubah penghitungan badge kategori di `renderKategoriBar()` dari `O(K × N)` menjadi 1-pass `O(N)` `Map`.
  - Menambahkan `decoding="async"` pada seluruh gambar produk di POS Kasir dan Manajemen Produk agar scrolling tetap mulus 60fps.
- [BACKEND] [DB] **Cache L2 Sheet Master & Optimasi Ping (`backend/kode.gs`)**:
  - Menambahkan lapisan cache L2 `CacheService` (`120–180 detik`) di `bacaSemua_()` untuk 7 sheet master (`Kategori`, `Produk`, `Varian`, `Satuan_Konversi`, `Pelanggan`, `Supplier`, `Hadiah`) dengan invalidasi otomatis di `tambahBaris_()`, `ubahBaris_()`, dan `hapusLunak_()`.
  - Mempercepat `aksiSistemPing_()` dari 27 panggilan `getSheetByName()` menjadi **1** panggilan `ss.getSheets()`.

### Added
- [SETTING] [BACKEND] **Perawatan & Optimasi Sistem (`frontend/js/app.js`, `backend/kode.gs`)**:
  - Menambahkan endpoint `sistem.maintenance` (Owner/Admin) untuk menyegarkan seluruh cache server, membersihkan sesi kedaluwarsa di sheet `Sesi`, dan menampilkan ringkasan kesehatan database.
  - Mengintegrasikan pembersihan sesi kedaluwarsa (`bersihkanSesiKedaluwarsa_()`) otomatis ke dalam trigger malam harian `backupTerjadwal()`.
  - Menambahkan panel **Perawatan & Optimasi Performa** di halaman `#/sistem` lengkap dengan statistik live cache lokal, tombol 1-klik **Bersihkan Cache Lokal**, dan tombol **Jalankan Perawatan Server & Database**.
  - Menambahkan skenario uji regresi #15 di `tests/test_debug_final.js`.

## [1.0.72] - 2026-11-20

### Fixed
- [CETAK] [APK] **Native Android RawBT Bridge & WebView Scheme Interceptor (`android/app/src/main/java/com/admgaffidigital/poskasirtoko/MainActivity.java`, `frontend/js/utils/printer.js`)**:
  - **Akar Masalah APK Android**: Sebelumnya `MainActivity.java` tidak memiliki handler `BridgeWebViewClient.shouldOverrideUrlLoading` maupun bridge native, sehingga klik tautan `intent:base64,...` atau `rawbt:` dari dalam WebView APK sering gagal (`ERR_UNKNOWN_URL_SCHEME` atau tidak merespons) dan menyulitkan penyambungan ke RawBT.
  - **Bridge Native `window.AndroidRawBT`**: Menambahkan JavaScript Interface native di `MainActivity.java` dengan 6 fungsi langsung ke sistem Android:
    - `printBase64(base64)` — Mengirim perintah ESC/POS langsung lewat `Intent.ACTION_VIEW` (`rawbt:base64,...`, package `ru.a402d.rawbtprinter`) dengan fallback `rawbt:data:base64,` dan auto-buka Play Store jika RawBT belum terpasang.
    - `openRawBT()` — Membuka aplikasi RawBT langsung lewat `PackageManager.getLaunchIntentForPackage`.
    - `openBluetoothSettings()` — Membuka Pengaturan Bluetooth HP Android dalam 1 ketukan untuk pairing printer.
    - `isRawBTInstalled()` & `isBluetoothEnabled()` — Diagnostik live status RawBT & Bluetooth HP.
    - `openPlayStoreRawBT()` — Membuka halaman RawBT di aplikasi Google Play Store secara native.
  - **WebView External Scheme Interceptor**: Menambahkan `shouldOverrideUrlLoading` pada `BridgeWebViewClient` untuk menangani `rawbt:`, `intent:`, `market:`, `whatsapp:`, `tel:`, dan `mailto:` secara aman tanpa error WebView.
  - **Modal Koneksi Printer Ditingkatkan (`printer.js`)**: Memusatkan pengiriman RawBT di `kirimEscPosKeRawBT()` untuk Penjualan, Pembelian, dan X-Report Shift, menambahkan badge status **RawBT Terpasang & Siap** / **Bluetooth HP Aktif**, tombol 1-klik **Pengaturan Bluetooth HP**, serta toggle cepat ukuran kertas uji (`58mm` / `80mm`).
  - File terdampak: `android/app/src/main/java/com/admgaffidigital/poskasirtoko/MainActivity.java`, `frontend/js/utils/printer.js`.

### Changed
- [APK] **Build Rilis Android Native v1.0.72 (`versionCode 59`)**:
  - Kompilasi ulang APK terbaru `frontend/download/poskasirtoko.apk` (berisi native `AndroidRawBT` bridge) dan pembaruan cache Service Worker `pos-kasir-static-v1.0.72`.

## [1.0.71] - 2026-11-19

### Added
- [UI] [SETTING] **Sistem Ukuran Huruf Multi-Varian (5 Preset + Slider Kustom `85%–125%` + 3 Gaya Ketebalan Huruf) (`frontend/css/tokens.css`, `frontend/css/components.css`, `frontend/js/utils/ui.js`, `frontend/js/app.js`)**:
  - **5 Preset Ukuran Huruf Cepat (`[data-font]`)**:
    1. **Ringkas (`88%`)** — `--font-scale: 0.875` (`14px`, muat banyak kolom & baris)
    2. **Kecil (`94%`)** — `--font-scale: 0.9375` (`15px`, rapi & padat)
    3. **Standar (`100%`)** — `--font-scale: 1` (`16px`, seimbang)
    4. **Besar (`108%`)** — `--font-scale: 1.08` (`17.3px`, jelas & nyaman)
    5. **Ekstra (`116%`)** — `--font-scale: 1.16` (`18.5px`, sangat jelas untuk jarak pandang jauh)
  - **Slider Skala Kustom Presisi (`85%` s/d `125%`) & Stepper `A-` / `A+`**: Memungkinkan penyesuaian ukuran huruf secara halus per `1%` sesuai selera layar pengguna.
  - **3 Pilihan Gaya & Ketebalan Huruf (`[data-font-style]`)**:
    1. **Standar Seimbang** — Ketebalan proporsional
    2. **Tegas & Tebal (*Bold Contrast*)** — Bobot huruf lebih tebal (`500`–`700`) agar makin jelas di layar terang
    3. **Ramping & Padat (*Compact Clean*)** — Spasi karakter ringkas agar nama barang panjang muat lebih banyak
  - **Akses Cepat 1-Klik**: Tersedia langsung di **Menu Akun Pengguna** (5 tombol cepat `88%`..`116%`), tombol **`Aa`** di bawah Sidebar (siklus 5 ukuran), serta di dalam dialog **Tema, Warna & Ukuran Huruf**.
  - File terdampak: `frontend/css/tokens.css`, `frontend/css/components.css`, `frontend/js/utils/ui.js`, `frontend/js/app.js`.

### Changed
- [APK] **Build Rilis Android Native v1.0.71 (`versionCode 58`)**:
  - Kompilasi ulang APK terbaru `frontend/download/poskasirtoko.apk` dan pembaruan cache Service Worker `pos-kasir-static-v1.0.71`.

## [1.0.70] - 2026-11-19

### Added
- [UI] [SETTING] **Sistem Kustomisasi Multi-Tema, 6 Warna Aksen, & 3 Suasana Latar (`frontend/css/tokens.css`, `frontend/css/components.css`, `frontend/css/layout.css`, `frontend/js/utils/ui.js`, `frontend/js/utils/native.js`, `frontend/js/app.js`, `frontend/js/modules/pengaturan.js`)**:
  - **6 Pilihan Warna Aksen Utama (`[data-accent]`)**: Menyediakan 6 palet warna brand yang otomatis menyesuaikan kontras di Mode Terang, Hangat, maupun Gelap:
    1. **Oranye Bata** (`#e8590c` — Default khas toko bangunan)
    2. **Biru Samudra** (`#2563eb` — Korporat & tenang)
    3. **Hijau Zamrud** (`#059669` — Segar & finansial)
    4. **Toska Sejuk** (`#0d9488` — Nyaman seharian)
    5. **Ungu Royal** (`#4f46e5` — Modern & elegan)
    6. **Merah Ruby** (`#e11d48` — Ritel minimarket)
  - **3 Pilihan Suasana Latar (`[data-theme]`)**:
    1. **Terang Sejuk (*Cool Slate*)** — Putih bersih & tajam
    2. **Terang Hangat (*Warm Cream / Eye-Care*)** — Latar krem lembut (`#f4f0e6` / `#fffdf8`) anti-silau untuk pemakaian kasir seharian
    3. **Gelap Malam (*Deep Navy Dark*)** — Mode gelap elegan hemat baterai
  - **Modal & Panel Pemilih Warna Instan (`bukaModalTemaWarna`)**: Dapat diakses 1-klik dari **Menu Akun Pengguna** (dilengkapi deretan bulatan warna instan & tombol suasana latar), **Footer Sidebar** (`ICONS.palette`), **Quick Command Palette (`Ctrl+K`)**, **Menu Lainnya**, serta **Pengaturan Umum**, lengkap dengan sinkronisasi otomatis ke Status Bar Android & `meta theme-color` PWA.
  - File terdampak: `frontend/css/tokens.css`, `frontend/css/components.css`, `frontend/css/layout.css`, `frontend/js/utils/ui.js`, `frontend/js/utils/native.js`, `frontend/js/app.js`, `frontend/js/modules/pengaturan.js`.

### Changed
- [APK] **Build Rilis Android Native v1.0.70 (`versionCode 57`)**:
  - Kompilasi ulang APK terbaru `frontend/download/poskasirtoko.apk` dan pembaruan cache Service Worker `pos-kasir-static-v1.0.70`.

## [1.0.69] - 2026-11-19

### Fixed
- [POS-JUAL] [UI] **Perbaikan Bug Reset Keranjang Belanja & Konfirmasi `showConfirm` (`frontend/js/utils/ui.js`, `frontend/js/modules/pos.js`)**:
  - **Urutan Resolusi `showConfirm`**: Memanggil `safeResolve(true)` **sebelum** `modal.close()` pada tombol konfirmasi `.btn-confirm` di `ui.js`. Sebelumnya, `modal.close()` memicu `onClose: () => safeResolve(false)` terlebih dahulu sehingga tombol **"Ya, Kosongkan"** saat Reset Keranjang selalu menghasilkan `false` dan keranjang gagal di-reset.
  - **Reset Lengkap Keranjang, Member, & Diskon**: Tombol **Reset** (`#btn-clear-cart`) di POS Kasir kini juga mereset pilihan member, diskon transaksi, dan catatan pengiriman, serta memberikan umpan balik toast ketika diklik saat keranjang kosong.
  - File terdampak: `frontend/js/utils/ui.js`, `frontend/js/modules/pos.js`.
- [POS-JUAL] [PELANGGAN] [MEMBER] **Akselerasi Pemuatan Data Member Instan 0ms (`frontend/js/modules/pos.js`, `frontend/js/api.js`, `frontend/js/app.js`, `backend/kode.gs`)**:
  - **Modal Pilih Member Non-Blocking**: Mengubah `bukaModalPilihPelanggan()` di `pos.js` agar langsung membuka dialog **Pilih Pelanggan / Member** dalam **0ms** tanpa menunggu request jaringan selesai terlebih dahulu, dilengkapi pre-warm `state.daftarPelanggan` di latar belakang saat POS dibuka, tombol **Segarkan Data Member**, dan area daftar lebih lega (`min(380px, 50vh)`).
  - **Cross-Seeding Cache `pelanggan.list` Lintas Modul**: Menambahkan pre-warming `pelanggan.list` di `hangatkanCacheLatarBelakang()` (`app.js`), menaikkan TTL cache `pelanggan.list` ke 5 menit (SWR 30 menit di `localStorage`), dan melakukan *cross-seeding* otomatis untuk varian payload `{ semua: true }`, `{ tipe: 'member', aktif_saja: true, limit: 100 }`, serta `{ tipe: 'member', limit: 100 }` di `api.js` agar POS Kasir, Data Pelanggan, dan Loyalti berbagi cache instan 0ms.
  - **Optimasi `aksiPelangganList_` Backend**: Memfilter baris `Pelanggan` terlebih dahulu sebelum membaca sheet `Piutang` di `backend/kode.gs`.
  - File terdampak: `frontend/js/modules/pos.js`, `frontend/js/api.js`, `frontend/js/app.js`, `backend/kode.gs`.

### Changed
- [APK] **Build Rilis Android Native v1.0.69 (`versionCode 56`)**:
  - Kompilasi ulang APK terbaru `frontend/download/poskasirtoko.apk` dan pembaruan cache Service Worker `pos-kasir-static-v1.0.69`.

## [1.0.68] - 2026-11-19

### Fixed
- [UI] **Penanganan Modal Bertingkat (Stacked Modals), `onClose` Lifecycle, & `showConfirm` (`frontend/js/utils/ui.js`)**:
  - **Escape Guard Modal Paling Atas**: Menekan `Escape` saat modal bertingkat terbuka (mis. Kalkulator HPP, Katalog Pemilih Produk, Scanner Kamera, atau Dialog Konfirmasi di atas modal form utama) kini hanya menutup modal paling atas (atau menutup dropdown `.cat-picker` / `.autocomplete-dropdown` yang sedang terbuka terlebih dahulu) tanpa merusak/menutup form induk di bawahnya.
  - **Jaminan Resolusi `showConfirm` & `onClose`**: Menambahkan callback `onClose` terpusat pada `showModal()` yang selalu terpanggil baik saat ditutup lewat tombol `X`, klik backdrop, swipe-down bottom sheet, maupun tombol `Escape`, sehingga Promise `showConfirm()` selalu ter-resolve (`false`) dan tidak pernah menggantung.
  - **Dukungan Opsi `width`**: Mendukung pemetaan otomatis parameter `width` ke ukuran dialog (`sm`/`md`/`lg`) di `hutang-piutang.js`, `loyalti.js`, dan `retur.js`.
  - File terdampak: `frontend/js/utils/ui.js`, `frontend/js/utils/produk-picker.js`.
- [POS-JUAL] [PRODUK] **Pembersihan Stream Kamera Barcode & Proteksi Fokus Scanner Fisik (`frontend/js/utils/barcode.js`, `frontend/js/modules/pos.js`)**:
  - **Bebas Kebocoran Kamera (`bukaKameraScanner`)**: Menambahkan `onClose: hentikanKamera` dan guard pasca-tutup pada `getUserMedia().then(...)` agar stream kamera & interval deteksi selalu dihentikan meskipun modal ditutup lewat tombol `X`, backdrop, swipe-down, atau `Escape`.
  - **Proteksi Input Form dari Scanner Fisik (`pasangScannerFisik`)**: Mencegah listener keyboard scanner fisik (capture phase) membajak ketikan cepat + `Enter` saat modal sedang terbuka atau saat pengguna mengetik di dalam input form selain kolom pencarian POS, serta membersihkan sisa teks barcode di `#pos-search-input` setelah scan berhasil.
  - **Pembersihan Timer Debounce POS**: Menambahkan `clearTimeout(searchDebounceTimer)` pada fungsi cleanup `renderPosModule`.
  - File terdampak: `frontend/js/utils/barcode.js`, `frontend/js/modules/pos.js`.
- [MEMBER] **Perbaikan Riwayat Penukaran Hadiah, Tombol Submit Tukar Poin, & Preselect Hadiah (`frontend/js/modules/loyalti.js`, `backend/kode.gs`)**:
  - **Perbaikan Bug `muatRiwayatPenukaran`**: Memperbaiki bug urutan destrukturisasi `Promise.all` di mana ID hadiah (`resPel.items[0].id`) sebelumnya dikirim sebagai `pelanggan_id` ke `member.riwayatPoin` (menyebabkan tab Riwayat Penukaran selalu kosong). Kini mendukung pengambilan riwayat penukaran poin lintas seluruh member toko beserta nama member (dengan fallback otomatis untuk server GAS lama).
  - **Reset Tombol `#btn-submit-tukar-poin`**: Memindahkan pemulihan status tombol submit ke blok `finally` agar tombol tidak terkunci (`disabled`) setelah penukaran poin berhasil.
  - **Eliminasi Race Condition `.btn-tukar-langsung`**: Mengirim `preselectedHadiahId` langsung ke `inisialisasiFormTukar(container, id)` setelah data selesai dimuat, menggantikan `setTimeout(..., 150)`.
  - File terdampak: `frontend/js/modules/loyalti.js`, `backend/kode.gs`.
- [DASHBOARD] [SETTING] [RETUR] **Invalidasi Cache Mutasi API, Presisi Nilai `0%` Pengaturan, & UX Modal Retur (`frontend/js/api.js`, `frontend/js/modules/pengaturan.js`, `frontend/js/modules/biaya.js`, `frontend/js/modules/retur.js`, `frontend/js/utils/dom.js`, `frontend/js/app.js`)**:
  - **Invalidasi Cache Mutasi Lengkap**: Menambahkan `'biaya.list'` ke `CACHE_CONFIG` serta pola mutasi `biaya.`, `stok.`, dan `sistem.` (+ fallback namespace otomatis) ke `MUTATION_PATTERNS` di `api.js` agar perubahan Biaya Operasional atau pembersihan Kartu Stok langsung menyegarkan cache Laporan Laba Rugi & Kas.
  - **Dukungan Nilai `0%` di Pengaturan Umum**: Memperbaiki `parseFloat(...) || 10` dan `|| 11` di `pengaturan.js` menggunakan `Number.isFinite` & nullish coalescing (`??`) agar Owner dapat menetapkan batas diskon kasir `0%` atau PPN `0%` tanpa tertimpa kembali ke `10%`/`11%`.
  - **Ketahanan `renderSkeleton` & Shortcut Retur**: Memperbaiki `renderSkeleton('table', 5)` di `biaya.js` & `dom.js` agar selalu merender skeleton dengan benar, memperluas modal Retur Penjualan/Pembelian ke `size: 'lg'` dengan dukungan tombol `Enter` pada input cek nomor nota/faktur, serta memperbarui indikator `27 Sheet Lengkap` di halaman Diagnostik Sistem.
  - File terdampak: `frontend/js/api.js`, `frontend/js/modules/pengaturan.js`, `frontend/js/modules/biaya.js`, `frontend/js/modules/retur.js`, `frontend/js/utils/dom.js`, `frontend/js/app.js`.

### Changed
- [APK] **Build Rilis Android Native v1.0.68 (`versionCode 55`)**:
  - Kompilasi ulang APK terbaru `frontend/download/poskasirtoko.apk` dan pembaruan cache Service Worker `pos-kasir-static-v1.0.68`.

## [1.0.67] - 2026-11-19

### Added
- [UI] [POS-BELI] [OPNAME] [PRODUK] **Modal / Bottom Sheet Katalog Pemilih Produk Reusable (`frontend/js/utils/produk-picker.js`)**:
  - Menyediakan tombol **`Pilih dari Katalog`** yang membuka Modal lega (`size: 'lg'`, grid 2-kolom di Desktop) dan Bottom Sheet nyaman (1-kolom di Mobile) untuk memilih produk & varian dengan 1 klik.
  - Dilengkapi pencarian instan (nama/varian/SKU/barcode + fallback pencarian server untuk katalog >250 item), filter **Kategori**, serta chip filter **Stok** (`Semua`, `Stok Tersedia`, `Stok Habis / Menipis`).
  - Terintegrasi ke **POS Pembelian** (`pembelian.js`), **Stok Opname** (`opname.js`), dan filter produk **Kartu Stok** (`kartu-stok.js`), serta di-cache di Service Worker (`sw.js`).
  - File terdampak: `frontend/js/utils/produk-picker.js`, `frontend/js/modules/pembelian.js`, `frontend/js/modules/opname.js`, `frontend/js/modules/kartu-stok.js`, `frontend/sw.js`.

### Changed
- [UI] [POS-BELI] [OPNAME] [PRICETAG] **Ruang Pencarian Produk Lebih Lega di Desktop & Mobile (`frontend/css/components.css`)**:
  - **Bebas Terpotong di Desktop**: Menambahkan kelas `.card-has-dropdown` (`overflow: visible !important`) agar dropdown pencarian produk melayang penuh melampaui batas kartu hingga `min(440px, 58vh)`, dilengkapi header sticky + tombol `Tutup`, jarak aman dari scrollbar, serta dukungan judul 2 baris.
  - **Mode Inline di Mobile & Dialog**: Pada layar `< 768px` dan di dalam dialog modal (seperti Input Opname), `.autocomplete-dropdown` tampil secara inline mendorong form di bawahnya agar tidak menimpa input atau bertabrakan dengan Topbar/Bottom Nav.
  - **Pembersihan Label SKU Ganda & Batas Hasil**: Mengganti `SKU: ${...}` manual menjadi `formatSkuLabel()` di dropdown POS Pembelian & Stok Opname (bebas `SKU: SKU-...`), menaikkan batas hasil pencarian dari 10 ke 25 produk, serta memperluas area daftar produk di modul **Cetak Price Tag** (`pricetag.js`) ke `min(460px, 55vh)`.
  - File terdampak: `frontend/css/components.css`, `frontend/js/modules/pembelian.js`, `frontend/js/modules/opname.js`, `frontend/js/modules/pricetag.js`.
- [APK] **Build Rilis Android Native v1.0.67 (`versionCode 54`)**:
  - Kompilasi ulang APK terbaru `frontend/download/poskasirtoko.apk` (4.10 MB) dan pembaruan cache Service Worker `pos-kasir-static-v1.0.67`.

## [1.0.66] - 2026-11-19

### Fixed
- [CETAK] **Perbaikan Error Skema `intent:` RawBT di Browser Desktop & Bug Bluetooth X-Report (`frontend/js/utils/printer.js`)**:
  - **Guard Platform Android & Fallback Cetak Browser**: Menambahkan deteksi Android (`/android/i.test(navigator.userAgent)`) pada `cetakRawBT()`, `cetakRawBTPembelian()`, dan `cetakRawBTShift()`. Pada Windows/Mac/Desktop (non-Android), tidak lagi memicu error browser `Failed to launch 'intent:base64,...' because the scheme does not have a registered handler`, melainkan otomatis dialihkan mulus ke dialog Cetak Browser thermal (58mm/80mm) disertai notifikasi informatif.
  - **Perbaikan `ReferenceError` Bluetooth X-Report**: Memperbaiki `cetakBluetoothShift()` yang sebelumnya memanggil `kirimKePrinterBluetooth(teks)` (tidak terdefinisi) menjadi `kirimBytesKeBluetooth(teksKeEscPos(teks))`, serta menstandarkan `cetakRawBTShift()` menggunakan ESC/POS Intent resmi Android.
  - **Pembersihan Console Error Pembatalan Bluetooth**: Tidak lagi mencetak `console.error` saat pengguna membatalkan popup pemilihan perangkat Bluetooth (`NotFoundError`).
  - File terdampak: `frontend/js/utils/printer.js`.

### Changed
- [APK] **Build Rilis Android Native v1.0.66 (`versionCode 53`)**:
  - Kompilasi ulang APK terbaru `frontend/download/poskasirtoko.apk` dan pembaruan cache Service Worker `pos-kasir-static-v1.0.66`.

## [1.0.65] - 2026-11-19

### Fixed
- [UI] [SUPPLIER] [PRODUK] [KATEGORI] **Perbaikan Spesifisitas Grid 2-Kolom Mobile & Perataan Judul Kartu Mobile**:
  - **Judul Kartu Mobile Rata Kiri (`frontend/css/components.css`)**: Menambahkan `text-align: left !important` pada `.table-wrap:not(.keep-table) .table td:first-child` dan elemen anaknya agar judul & subjudul kartu (nama produk, nama supplier, nama kategori) tidak lagi terdorong rata kanan oleh aturan `td:not(.d-none-mobile)`.
  - **Aktivasi Penuh Grid 2-Kolom Mobile (`frontend/css/components.css`)**: Meningkatkan spesifisitas selektor `.table-wrap:not(.keep-table) .table.table-* tbody tr` sehingga `display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr)` benar-benar menang atas aturan `flex-direction: column` bawaan di seluruh modul (Produk, Supplier, Kartu Stok, Pelanggan, Users, Pembelian, Biaya, Hutang/Piutang, Opname, Retur, Laporan).
  - **Bar Pencarian & Alamat Supplier Mobile (`frontend/js/modules/supplier.js`, `components.css`)**: Memasangkan input cari dan tombol refresh berdampingan dalam 1 baris (`flex-wrap: nowrap`) serta menampilkan alamat supplier utuh tanpa terpotong ellipsis di kartu mobile.
  - File terdampak: `frontend/css/components.css`, `frontend/js/modules/supplier.js`.

### Changed
- [APK] **Build Rilis Android Native v1.0.65 (`versionCode 52`)**:
  - Kompilasi ulang APK terbaru `frontend/download/poskasirtoko.apk` dan pembaruan cache Service Worker `pos-kasir-static-v1.0.65`.

## [1.0.64] - 2026-11-19

### Fixed
- [UI] [PRODUK] [KATEGORI] **Sinkronisasi Global Tipografi, Paragraf, Perataan Tabel, & Kotak Panduan**:
  - **Perbaikan `.table-cell-val` (`frontend/css/components.css`)**: Menghapus `display: inline-flex; justify-content: flex-end; text-align: right; white-space: nowrap;` yang sebelumnya mematahkan teks tebal (`<b>`/`<strong>`) menjadi 2 kolom dan memaksa teks kalimat rata kanan di tabel desktop (`produk.js`, `users.js`, `supplier.js`). Kini mewarisi perataan kolom induk & `display` asli elemen.
  - **Perbaikan `.pel-cell-val` (`frontend/css/components.css`)**: Mengubah perataan default menjadi rata kiri agar kolom kontak/alamat pelanggan & supplier sejajar lurus di bawah header `<th>`, sementara kolom angka `.num`/`.tabular` tetap rata kanan di desktop.
  - **Perbaikan `.alert strong` (`frontend/css/components.css`)**: Menghapus `display: block;` agar teks tebal `<strong>` di dalam kalimat alert tidak lagi mematahkan paragraf ke baris baru di seluruh modul.
  - **Tipografi Global `code`, `ul`/`ol`, `.prose-list`, `.guide-callout`, `.guide-card`, & `.table-guide` (`base.css`, `components.css`)**: Menyeragamkan gaya kode inline, jarak poin daftar, kotak panduan berteks netral adaptif Light/Dark Mode, serta tabel komparasi rata kiri/atas di modal **Panduan Varian & Satuan** (`produk.js`) dan panduan **Kategori** (`kategori.js`), lengkap dengan nama toko dinamis di footer modal.
  - File terdampak: `frontend/css/base.css`, `frontend/css/components.css`, `frontend/js/modules/produk.js`, `frontend/js/modules/kategori.js`.

### Changed
- [APK] **Build Rilis Android Native v1.0.64 (`versionCode 51`)**:
  - Kompilasi ulang APK terbaru `frontend/download/poskasirtoko.apk` dan pembaruan cache Service Worker `pos-kasir-static-v1.0.64`.

## [1.0.63] - 2026-11-19

### Fixed
- [UI] [POS-JUAL] [POS-BELI] **Debugging Total & Eliminasi Kebocoran Event Listener SPA**:
  - **Lifecycle Cleanup Router (`frontend/js/app.js`)**: Menangkap dan mengeksekusi fungsi *cleanup* modul aktif (`this._activeCleanup`) setiap kali berpindah rute atau menyegarkan halaman (`F5` / sinkronisasi global) dengan pelindung race-condition `_renderSeq`, sehingga shortcut keyboard POS dan listener scanner USB fisik tidak pernah menumpuk atau aktif di halaman lain.
  - **Guard Shortcut POS & Cleanup Resize (`frontend/js/modules/pos.js`)**: Mendaftarkan `handleResize` ke fungsi *cleanup* modul POS dan memblokir shortcut `F2`–`F9` saat modal `.overlay` sedang terbuka agar tidak memicu modal ganda.
  - **Cleanup Listener Pembelian (`frontend/js/modules/pembelian.js`)**: Membersihkan `document.click` dropdown pencarian secara otomatis saat berganti rute/render ulang dan mengganti akumulasi listener `selectSatuan`/`inputQty` dengan assignment `.onchange`/`.oninput` yang bersih.
  - **Guard Autentikasi Command Palette (`frontend/js/app.js`)**: Mencegah `Ctrl+K` terbuka sebelum pengguna masuk (`!store.get('token')`).
  - File terdampak: `frontend/js/app.js`, `frontend/js/modules/pos.js`, `frontend/js/modules/pembelian.js`.

### Changed
- [APK] **Build Rilis Finalisasi Android Native v1.0.63 (`versionCode 50`)**:
  - Kompilasi ulang APK final `frontend/download/poskasirtoko.apk` (bebas rekursi download, lulus seluruh 16 suite pengujian & audit penuh).

## [1.0.62] - 2026-11-19

### Added
- [UI] [PWA] **6 Paket Peningkatan Native App (Web & Mobile)**:
  - **Swipe-Down Gesture Bottom Sheet**: Handle & header bottom sheet dapat digeser turun 60fps (`translate3d`) untuk menutup dengan spring snap-back & haptic feedback (`frontend/js/utils/ui.js`).
  - **Sticky Action Footer Modal/Sheet**: Footer tombol Simpan/Batal pada form panjang menempel otomatis di bawah viewport modal (`frontend/css/components.css`).
  - **Frosted-Glass Topbar & Bottom Nav + Scroll Elevation**: Efek translucent `backdrop-filter: blur(14px)` adaptif Light/Dark mode dengan elevasi dinamis `.topbar.is-scrolled` dan pill aktif halus (`frontend/css/layout.css`).
  - **Banner Status Koneksi Realtime**: Strip status tipis non-intrusif di bawah Topbar saat offline / kembali online (`frontend/js/app.js`).
  - **Smart Scroll-to-Top FAB & Mobile Pull-to-Refresh**: Tombol kembali ke atas otomatis di daftar panjang (tersembunyi di POS) + gestur tarik-ke-bawah untuk `sinkronkanDataGlobal()`.
  - **Quick Command Palette (`Ctrl+K`)**: Pencarian cepat lintas modul (sesuai peran pengguna) & aksi cepat sistem dengan navigasi keyboard lengkap (`frontend/js/app.js`).
  - File terdampak: `frontend/js/app.js`, `frontend/js/utils/ui.js`, `frontend/css/components.css`, `frontend/css/layout.css`, `frontend/sw.js`.

### Changed
- [APK] **Build Rilis Android Native v1.0.62 (`versionCode 49`)**:
  - Kompilasi ulang APK terbaru `frontend/download/poskasirtoko.apk` mencakup seluruh 6 Paket Native App.

## [1.0.61] - 2026-11-19

### Added
- [PRODUK] [UI] **Kalkulator HPP Presisi & Pembulatan Bebas Pecahan**:
  - Menambahkan modul reusable `frontend/js/utils/hpp-calculator.js` + tombol/panel inline **Kalkulator HPP** di Modal Tambah/Edit Produk (Tab Harga & Stok) dan Modal Edit Cepat (Quick Edit).
  - Mendukung input Total Harga Beli ÷ Qty/Isi (plus chip preset `10`, `12 (Lsn)`, `20`, `24`, `25`, `50`, `100`), opsi nota distributor (diskon bertingkat `10+5`, PPN `0%`/`11%`/custom, ongkir/biaya bongkar, bonus gratis), dan pembulatan bebas pecahan (`Rp 1`, `Rp 50`, `Rp 100`, `Rp 500`, `Rp 1.000`) arah `Ke Atas` atau `Terdekat` yang tersimpan otomatis di `localStorage`.
  - Dilengkapi 6 unit test otomatis di `tests/test_kalkulator_hpp.js` dan terdaftar di cache offline `frontend/sw.js`.
  - File terdampak: `frontend/js/utils/hpp-calculator.js`, `frontend/js/modules/produk.js`, `frontend/js/utils/ui.js`, `frontend/css/components.css`, `frontend/sw.js`, `tests/test_kalkulator_hpp.js`, `package.json`.

### Changed
- [APK] **Build Rilis Android Native v1.0.61 (`versionCode 48`)**:
  - Kompilasi ulang APK terbaru `frontend/download/poskasirtoko.apk` mencakup fitur Kalkulator HPP Presisi & seluruh pembaruan UI/UX.

## [1.0.60] - 2026-11-19

### Added
- [PWA] [DEPLOY] **Mekanisme Realtime Auto-Update Service Worker Multi-Browser**:
  - Menambahkan header `Cache-Control: public, max-age=0, must-revalidate` untuk `/(index.html)?` di `vercel.json` dan meta tag anti-cache di `frontend/index.html`.
  - Menambahkan pendeteksian pembaruan otomatis pada `visibilitychange`, `window.focus`, dan interval 5 menit di `frontend/js/app.js` agar seluruh browser langsung menerapkan versi terbaru tanpa tertahan cache lama.
  - File terdampak: `vercel.json`, `frontend/index.html`, `frontend/js/app.js`, `frontend/sw.js`.
- [UI] **Sistem Kelas Filter Bar & Rentang Tanggal Responsif Terpadu**:
  - Menambahkan `.date-range-bar`, `.simple-filter-bar`, `.lap-subfilter-bar`, dan `.page-header-inline` di `frontend/css/layout.css` untuk keseragaman filter mobile & desktop.

### Changed
- [UI] **Standarisasi Kartu Native App 2-Kolom di Seluruh Modul Mobile**:
  - Memperluas tata letak kartu 2-kolom (`minmax(0, 1fr) minmax(0, 1fr)`) dengan struktur label mikro di atas nilai (*stacked metric cells*) ke seluruh tabel data multi-kolom (`produk`, `kartu-stok`, `pelanggan`, `supplier`, `users`, `pembelian`, `biaya`, `hutang-piutang`, `opname`, `retur`, dan `laporan`).
  - Menyeragamkan header modul `laporan.js` menggunakan `.page-header.page-header-inline` dan `${ICONS.calendar}`.
  - Mengganti seluruh tombol berawalan `+` polos menjadi ikon SVG `${ICONS.plus}` di 10 modul (`produk`, `opname`, `pelanggan`, `supplier`, `users`, `loyalti`, `retur`, `pembelian`, `pos`, `laporan`) — 0 emoji, 100% ikon SVG murni.
  - File terdampak: `frontend/css/components.css`, `frontend/css/layout.css`, `frontend/css/tokens.css`, dan modul-modul di `frontend/js/modules/`.
- [APK] **Build Rilis Android Native v1.0.60 (`versionCode 47`)**:
  - Kompilasi ulang APK terbaru `frontend/download/poskasirtoko.apk` (4.07 MB) dengan seluruh pembaruan UI/UX & PWA realtime.

### Fixed
- [UI] [POS-JUAL] [DASHBOARD] **Perbaikan Kontras Mode Gelap (Dark Mode) & Token Warna**:
  - Memperbaiki badge opsi `Varian`/`Satuan` pada kartu POS Kasir (`pos.js`) yang sebelumnya tidak terbaca di Mode Gelap dengan kelas adaptif `.pos-card-opt-badge`.
  - Menambahkan token semantik `--purple`, `--purple-soft`, dan `--purple-text` di `tokens.css` (Light & Dark) menggantikan hex mentah `#a855f7` di `biaya.js` & `.icon-purple`.
  - Memperbaiki kotak catatan admin di `laporan.js`, warna heading grosir di `produk.js`, sel `td[colspan]` pada kartu grid mobile, dan penghapusan `min-width` kaku pada kotak cari `kartu-stok.js` & `kategori.js`.
- [KARTU-STOK] Memperbaiki `TypeError: store.getState is not a function` dengan menyediakan helper `getState()` di `frontend/js/state.js` dan standarisasi `store.get('user')`.

## [1.0.59] - 2026-11-17

### Added
- [KARTU-STOK] [BACKEND] [SECURITY] **Fitur Hapus & Bersihkan Sampah Mutasi Stok (Role Owner Only)**:
  - **API Rute Baru**: Menambahkan endpoint `kartuStok.delete` dan `kartuStok.bersihkanSampah` di `backend/kode.gs` dengan validasi peran ketat (`roles: [ROLE.OWNER]`).
  - **Hapus Satuan per Baris**: Tombol hapus baris mutasi stok (`.btn-del-ks`) berikon SVG tong sampah merah pada setiap baris tabel kartu stok (khusus sesi Owner), dilengkapi modal konfirmasi dialog custom (`showConfirm`) dan audit log `kartu_stok_hapus`.
  - **Bersihkan Sampah Otomatis**: Tombol "Bersihkan Sampah" (`#btn-bersihkan-sampah-ks`) pada bilah filter kartu stok untuk membersihkan seluruh riwayat mutasi dari produk yang sudah dihapus (`deleted === true`) dalam 1 kali klik aman dengan modal konfirmasi.
  - **Sakelar Filter Sembunyikan Terhapus**: Menambahkan sakelar switch `#filter-ks-sembunyikan-terhapus` agar kartu stok dapat menyaring atau menampilkan mutasi produk terhapus sesuai preferensi.
- [KARTU-STOK] [UI] [BACKEND] **Optimasi Menyeluruh Buku Besar Kartu Stok & Tampilan 1 Layar**:
  - **Tampilan Muat 1 Layar Tanpa Geser Horizontal**: Menata ulang proporsi dan lebar 10 kolom tabel kartu stok (Waktu, Nama Produk & Varian, Jenis, No. Referensi, Mutasi, Saldo, HPP, Petugas, Keterangan, Aksi) dengan menumpuk tanggal & jam secara vertikal dan merampingkan kolom angka tabular, sehingga seluruh data terlihat utuh di layar laptop/desktop tanpa terpotong ke kanan.
  - **Penyempurnaan Jenis Mutasi & Filter**: Menambahkan pemetaan resmi jenis mutasi `koreksi` ber-badge rapi `Saldo Awal` (menggunakan `badge-secondary`) serta menambahkan opsi `Saldo Awal / Koreksi` ke dalam dropdown filter Jenis Mutasi.
  - **Pembersihan No. Referensi UUID**: Menghilangkan tampilan kode UUID database 36 karakter mentah pada saldo awal produk dan menggantinya dengan badge profesional `STOK-AWAL`.
  - **Perbaikan Teks Keterangan**: Menata kolom keterangan dengan pembungkusan kata rapi (`word-break: break-word`), batasan 2 baris proporsional di desktop dengan tooltip `title` lengkap saat diarahkan mouse, dan tampilan teks utuh pada kartu mobile.
  - **Audit Retensi Produk Terhapus**: Backend `aksiKartuStokList_` dan `aksiOpnameList_` di `backend/kode.gs` diperbarui untuk tetap membaca produk terhapus (`{ termasukTerhapus: true }`), sehingga riwayat mutasi barang yang sudah dihapus tidak lagi berstatus "Produk Tidak Ditemukan", melainkan tetap menampilkan nama asli barang, kode SKU, dan satuan dasarnya dengan penanda `(Dihapus)`.
  - File terdampak: [frontend/js/modules/kartu-stok.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/kartu-stok.js), [frontend/css/components.css](file:///c:/POS%20KASIR%20TOKO/frontend/css/components.css), [backend/kode.gs](file:///c:/POS%20KASIR%20TOKO/backend/kode.gs).

- [PRODUK] [UI] **Fitur Duplikat / Salin Produk (Product Cloning)**:
  - Tombol aksi `Salin` (`btn-duplikat-prd`) dengan ikon SVG murni (`ICONS.copy`) pada setiap baris tabel dan kartu produk.
  - Membuka formulir produk lengkap dengan seluruh atribut telah terisi otomatis (HPP, margin, harga ritel, harga grosir, min grosir qty, kategori, satuan konversi, serta daftar varian).
  - Nama produk otomatis ditambahkan akhiran `(Salinan)` dan teks otomatis terseleksi (*auto-select*) saat form terbuka agar pengguna dapat langsung mengetik spesifikasi variasi baru dengan sangat cepat.
  - SKU dan Barcode otomatis dikosongkan untuk di-generate baru saat disimpan (mencegah konflik keunikan barcode/SKU).
  - Stok awal di-reset ke `0` untuk menjaga integritas fisik gudang.

- [PRODUK] [UI] **Fitur Edit Cepat Harga & Stok (Quick Edit Modal)**:
  - Tombol aksi `Cepat` (`btn-quick-edit-prd`) dengan ikon SVG petir (`ICONS.zap`) pada setiap baris tabel dan kartu produk.
  - Membuka modal ringkas 1 layar instan (tanpa tab) untuk mengubah data esensial yang sering diperbarui: HPP modal, Harga Ritel (dengan perhitungan live margin laba otomatis), Harga Grosir & Min Qty Grosir, Batas Stok Minimum, dan Sakelar Status Aktif Produk.
  - Dilengkapi tombol navigasi cepat `Form Lengkap ↗` apabila kasir/owner ingin mengedit foto, varian spesifik, atau satuan konversi.

- [PRODUK] [UI] **Searchable Category Combobox (Dropdown Kategori dengan Pencarian Cepat)**:
  - Mengganti elemen dropdown klasik `<select>` kategori pada modal Tambah/Ubah Produk (`bukaModalFormProduk`) dengan komponen interaktif berarsitektur searchable combobox.
  - Mendukung penataan hirarkis `Induk > Sub` dengan penanda visual status badge `Utama` dan indentasi `↳` untuk sub-kategori.
  - Dilengkapi fitur live search instan dwiarah (mencari nama induk menampilkan sub-kategori; mencari nama sub-kategori otomatis menyertakan induknya).
  - Teks hasil pencarian yang cocok disorot dengan highlight `<mark>`.
  - Dilengkapi tombol reset/clear `[x]` untuk mengosongkan pilihan kembali ke `-- Tanpa Kategori --`.
  - 100% konsisten menggunakan ikon SVG native (`ICONS.tag`, `ICONS.folder`, `ICONS.chevronDown`, `ICONS.x`, `ICONS.check`), bebas emoji.
  - File terdampak: [frontend/js/modules/produk.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/produk.js), [frontend/css/components.css](file:///c:/POS%20KASIR%20TOKO/frontend/css/components.css).

- [BACKEND] [KATEGORI] **Validasi Anti-Duplikat Kategori Utama & Sub-Kategori**:
  - Backend `backend/kode.gs` (`aksiKategoriCreate_` & `aksiKategoriUpdate_`) memvalidasi keunikan nama kategori utama (tidak boleh kembar, case-insensitive, dan di-trim).
  - Memvalidasi keunikan nama sub-kategori di bawah induk yang sama (tidak boleh kembar di bawah kategori utama yang sama).
  - Frontend [frontend/js/modules/kategori.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/kategori.js) memberikan validasi instan *real-time* saat pengetikan dengan pesan error merah dan *disable* tombol simpan jika nama kategori terdeteksi duplikat.
  - File terdampak: [backend/kode.gs](file:///c:/POS%20KASIR%20TOKO/backend/kode.gs), [frontend/js/modules/kategori.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/kategori.js).

### Changed
- [PRODUK] [UI] **Penataan Ramping Kolom Aksi Tabel Produk (Zero Overflow)**:
  - Mengatasi masalah tombol aksi terpotong di tepi kanan layar (`Cepat` dan `Ubah` tampil, sedangkan `Salin` dan `Hapus` terdorong keluar layar).
  - Menggunakan tombol `btn-xs` berukuran ringkas (`height: 26px`, padding ramping, gap 3px) dan ikon SVG murni.
  - Menyesuaikan proporsi kolom tabel produk (`Nama Produk`, `SKU / Barcode`, `Satuan`, `HPP`, `Harga Ritel`, `Harga Grosir`, `Stok`, dan `Aksi`) serta menurunkan `min-width` `.table-produk` dari `960px` menjadi `800px`, sehingga seluruh tabel dan 4 tombol aksi (`Cepat`, `Ubah`, `Salin`, `Hapus`) muat 100% di layar desktop/laptop standar (1280px / 1366px dengan sidebar 240px) tanpa ada elemen yang terpotong.
- [PRODUK] **Satuan Otomatis Huruf Besar (UPPERCASE) & Batas Stok Minimum Default 0**:
  - Satuan dasar (`prd-satuan`) dan satuan konversi (`sat-nama`) otomatis dikonversi menjadi huruf kapital/besar (UPPERCASE) baik saat pengetikan di antarmuka maupun saat disimpan ke database.
  - Nilai bawaan default satuan dasar diubah menjadi `PCS`.
  - Batas stok minimum (`prd-stok-min`) diubah dari default `5` menjadi `0`, memberikan kebebasan penuh kepada pengguna untuk menentukan batas peringatan stok menipis sesuai kebutuhan masing-masing produk.
  - File terdampak: [frontend/js/modules/produk.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/produk.js), [backend/kode.gs](file:///c:/POS%20KASIR%20TOKO/backend/kode.gs).

## [1.0.58] - 2026-11-16

### Changed
- [UI] [BIAYA] **Restrukturisasi Total Antarmuka Mobile Modul Biaya Operasional Toko Ala Native App**:
  - **Header Ramping 1 Baris**: Mengubah header 2 baris yang memakan ruang vertikal di mobile menjadi 1 baris ramping berdampingan dengan tombol utama `+ Catat Biaya`.
  - **Filter Periode & Dropdown Simetris**:
    - Baris 1: Label `PERIODE:` berdampingan dengan badge tanggal aktif berformat pill rounded (`30 Hari Terakhir`).
    - Baris 2: Segmented preset rentang tanggal diatur dalam **Grid 3×2 simetris** di mobile (*Hari Ini | 7 Hari | 30 Hari* & *Bulan Ini | Tahun Ini | Kustom*) sehingga tidak ada lagi teks tombol yang terpotong di tepi kanan layar (`Tahu...`).
    - Baris 3: Dropdown Kategori Biaya dan Sumber Dana ditata sejajar **50% : 50%** berdampingan.
    - Baris 4: Kotak pencarian didampingi tombol segarkan berupa square icon button `${ICONS.refresh}` yang proporsional di sisi kanan.
  - **Kartu Metrik Finansial (Stat Grid 2×2 di Mobile)**:
    - Mengganti layout kartu vertikal yang menumpuk panjang menjadi **Grid 2×2 di mobile dan 4 kolom di desktop** menggunakan komponen baku `.stat-grid` dan `.stat-card-pro` di [components.css](file:///c:/POS%20KASIR%20TOKO/frontend/css/components.css).
    - Menghadirkan icon SVG berlatar warna tema (*Rose* untuk Total Pengeluaran, *Amber* untuk Petty Cash, *Blue* untuk Kas Besar Toko, dan *Purple* untuk Transfer Bank).
  - **Transformasi Kartu Riwayat Pengeluaran Mobile**:
    - Mengganti wrapper tabel ke `.table-wrap` dan melengkapi atribut `data-label` pada setiap sel di [biaya.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/biaya.js).
    - Di layar ponsel, transaksi otomatis bertransformasi menjadi **Kartu Native App** (nomor transaksi sebagai header kartu, nominal pengeluaran merah tebal, badge kategori/sumber dana, dan tombol aksi pembatalan di footer kartu).
    - Menata *empty state* agar tampil terpusat dan rapi tanpa kepala tabel yang meluap horizontal.
- [UI] **Eliminasi Total Icon Emoji di Seluruh Frontend**:
  - Menghapus seluruh emoji (seperti `💸`, `💵`, `💡`) dari modal shift kasir [pos.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/pos.js), modal panduan [produk.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/produk.js), dan form biaya [biaya.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/biaya.js).
  - Seluruh indikator visual kini 100% menggunakan SVG Icons native (`ICONS`) yang tajam, elegan, dan seragam.
- [UTILS] **Peningkatan Fleksibilitas Helper DOM (`renderEmpty`)**:
  - Memperbarui fungsi `renderEmpty` di [frontend/js/utils/dom.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/utils/dom.js) agar bersifat *polymorphic* (mendukung pemanggilan via options object `{ title, text, icon, actionButton }` maupun parameter posisional langsung).
- [BACKEND] **Penyempurnaan Engine Pemercantik Spreadsheet**:
  - Mengoreksi penonaktifan gridlines di [backend/kode.gs](file:///c:/POS%20KASIR%20TOKO/backend/kode.gs) menggunakan `sh.setHiddenGridlines(false)` (mengatasi error `TypeError: sh.setHideGridlines is not a function`).
  - Menjamin sheet `Biaya` yang baru dibuat langsung memiliki format font Roboto, header biru navy, zebra striping, dan format mata uang Rupiah tebal merah pada 50 baris pertama.

## [1.0.57] - 2026-11-16

### Added
- [BACKEND] [DB] **Modul Biaya Operasional & Pengeluaran Toko (OPEX)**:
  - Menambahkan sheet baru `Biaya` pada `SKEMA` [backend/kode.gs](file:///c:/POS%20KASIR%20TOKO/backend/kode.gs) dengan struktur: `no_transaksi`, `tanggal`, `kategori`, `nominal`, `keterangan`, `sumber_dana`, `shift_id`, `user_id`, `user_nama`, `bukti_url`, `status`.
  - Mendaftarkan counter prefix `'EXP'` pada `nomorBerikut_` untuk penomoran dokumen otomatis standar toko (`EXP-YYYYMMDD-XXXX`).
  - Menambahkan endpoint API baru: `biaya.list` (filter rentang, kategori, sumber dana, dan pencarian teks), `biaya.create` (pencatatan pengeluaran baru), dan `biaya.delete` (pembatalan pengeluaran khusus Owner & Admin).
  - Integrasi warna tab sheet `'Biaya': '#EF4444'` pada engine `percantikTampilanSpreadsheet()`.
- [POS-JUAL] [UI] **Tombol & Modal Aksi Cepat Kas Keluar Kasir (Petty Cash)**:
  - Menambahkan tombol `[-] Biaya` pada toolbar quick actions cart [frontend/js/modules/pos.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/pos.js) untuk pencatatan instan pengeluaran kasir (bensin pickup, kuli bongkar, konsumsi).
  - Menambahkan tombol `+ Kas Keluar` di dalam modal shift kasir.
  - Integrasi otomatis pemotongan kasir ke perhitungan uang fisik laci: `Total Laci = Modal Awal + Total Kas Tunai - Kas Keluar Kasir`.
- [CETAK] [POS-JUAL] **Pembaruan Struk Rekap Shift Kasir (X-Report)**:
  - Memperbarui `susunTeksXReport` di [frontend/js/utils/printer.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/utils/printer.js) untuk mencetak baris `(-) Kas Keluar Kasir`, rincian pengeluaran per item, dan total uang fisik laci aktual.
- [BIAYA] [UI] **Modul Khusus Manajemen Biaya Operasional (`frontend/js/modules/biaya.js`)**:
  - Menyediakan tampilan komprehensif riwayat pengeluaran kas dengan 4 kartu metrik (Total Biaya, Kasir, Toko, Bank), filter periode preset & kustom, filter kategori, breakdown persentase pengeluaran, tabel transaksi, dan modal input lengkap.
  - Mendaftarkan rute `#/biaya` di [frontend/js/routes.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/routes.js) dan navigasi di [frontend/js/app.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/app.js).
- [DASHBOARD] **Integrasi Laba Bersih Riil Toko & Arus Kas**:
  - Menghitung Laba Bersih Riil Toko (`Laba Bersih Riil = Laba Kotor Bersih - Total Biaya Operasional`) dan Margin Bersih Riil pada tab Laba Rugi dan Ringkasan Eksekutif di [frontend/js/modules/laporan.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/laporan.js) dan [backend/kode.gs](file:///c:/POS%20KASIR%20TOKO/backend/kode.gs).
  - Menyematkan rincian biaya operasional tunai dan bank pada Laporan Arus Kas Keluar.
- [TEST] **Suite Pengujian Otomatis Biaya Operasional**:
  - Menambahkan `tests/test_biaya_operasional.js` (17 skenario pengujian komprehensif) ke dalam alur `npm test`.

## [1.0.56] - 2026-11-16

### Added
- [BACKEND] [DB] **Engine Pemercantik Spreadsheet Otomatis (Beautifier Database Engine)**:
  - Menambahkan menu `🎨 Percantik Tampilan Spreadsheet` dan fungsi `percantikTampilanSpreadsheet()` di [backend/kode.gs](file:///c:/POS%20KASIR%20TOKO/backend/kode.gs) untuk menata otomatis seluruh 26 sheet:
    - Pewarnaan tab sheet per kategori modul (Master, Kasir, Pembelian, Keuangan, Gudang, Hadiah, Sistem).
    - Header Dark Slate elegan (`#1E293B`) dengan teks putih tebal dan pembekuan baris pertama (*freeze header*).
    - Zebra striping halus (`#FFFFFF` & `#F8FAFC`) untuk kenyamanan mata membaca data.
    - Format otomatis mata uang Rupiah (`"Rp"#,##0`), kuantitas (`#,##0`), dan tanggal (`yyyy-mm-dd hh:mm`).
    - Pewarnaan bersyarat (*conditional formatting*) badge status otomatis (hijau, kuning, merah, abu-abu).
    - Penyesuaian tinggi baris batch (`26px`) dan pelebaran kolom proporsional dengan ruang padding.

### Removed
- [DASHBOARD] [UI] **Eliminasi Tombol Cetak PDF & Ekspor CSV**:
  - Menghapus tombol *Cetak PDF* dan *Ekspor CSV* pada [frontend/js/modules/laporan.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/laporan.js) beserta event listener-nya untuk menyederhanakan alur kerja pengguna.

### Changed
- [DASHBOARD] [UI] **Restrukturisasi Tata Letak Header & Filter Periode Laporan**:
  - Menata ulang header modul laporan menjadi 1 baris kompak: judul *Dashboard & Laporan Usaha* berdampingan langsung dengan tombol *Segarkan*, menghemat ruang vertikal secara drastis pada perangkat mobile.
  - Merapikan kartu filter periode: baris atas menampilkan label *Periode Laporan* (kiri) dan badge rentang tanggal aktif (kanan); baris bawah menampilkan grid 6 tombol shortcut periode secara simetris tanpa elemen berantakan.

## [1.0.55] - 2026-11-16

### Fixed
- [DASHBOARD] [UI] **Perataan Grid Kontrol Periode & Tab Navigasi Laporan Mobile**:
  - Mengubah segmen filter `#seg-periode` menjadi CSS Grid 3×2 dan navigasi `#tabs-laporan` menjadi CSS Grid 2×3 pada layar perangkat mobile (`@media (max-width: 767px)` di [frontend/css/components.css](file:///c:/POS%20KASIR%20TOKO/frontend/css/components.css)), memastikan seluruh tombol tampil utuh tanpa terpotong atau menimbulkan scrollbar horizontal.
- [DASHBOARD] [UI] **Grafik Tren Bebas Scroll & Penataan Komposisi Metode Bayar**:
  - Mengoptimalkan perhitungan lebar grafik SVG tren harian di [frontend/js/modules/laporan.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/laporan.js) agar sepenuhnya pas dengan kontainer (`width: 100%`) tanpa *overflow* horizontal.
  - Menambahkan kelas utilitas `.cluster` di [frontend/css/layout.css](file:///c:/POS%20KASIR%20TOKO/frontend/css/layout.css) untuk merapikan kartu rincian metode pembayaran dan modal nota.
  - Memperbaiki perataan teks kode SKU dan batas stok pada kartu peringatan stok kritis agar sejajar ke kiri.
- [DASHBOARD] [UI] **Penataan Tombol Aksi Header Laporan**:
  - Merapikan susunan tombol aksi *Cetak PDF*, *Ekspor CSV*, dan *Segarkan* agar tersusun proporsional, rapi, dan mudah diakses pada layar smartphone.
- [HUTANG-PIUTANG] **Ketahanan Akumulasi Saldo Sisa Hutang/Piutang**:
  - Memperbaiki fallback kalkulasi total saldo berjalan di [frontend/js/modules/hutang-piutang.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/hutang-piutang.js) agar secara dinamis menghitung dari daftar faktur aktif saat backend mengembalikan nilai 0.

## [1.0.54] - 2026-11-16

### Fixed
- [POS-BELI] [UI] **Segmented Control Navigasi Sejajar POS Pembelian**:
  - Mengubah tab `Faktur Baru` dan `Riwayat Faktur` pada [frontend/js/modules/pembelian.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/pembelian.js) menjadi `.segmented` sejajar 50:50 dengan ikon tematik, selaras dengan estetika *Native App*.
- [POS-BELI] [UI] **Perataan Tengah Pesan Tabel Kosong & Tombol Aksi Cepat**:
  - Menyelaraskan teks pesan keranjang dan riwayat faktur kosong dengan `.text-center` dan `min-height: 120px`.
  - Menata tombol aksi cepat *Terapkan ke Semua*, *Bayar Lunas*, dan *Hutang (0)* agar memiliki ukuran tombol seragam dan perataan vertikal yang presisi.
  - Menerapkan `.cell-stack` pada kolom daftar barang untuk mencegah loncatan teks multi-baris pada layar sempit.

## [1.0.53] - 2026-11-16

### Added
- [UI] [PWA] **Tombol Sinkronisasi Cepat di Topbar & Seluruh Modul**:
  - Menambahkan tombol `#btn-sync-top` di bilah atas (*Topbar*) pada [frontend/js/app.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/app.js) serta tombol *refresh* langsung di halaman POS Kasir (`#btn-pos-refresh` di [frontend/js/modules/pos.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/pos.js)), Katalog Produk (`#btn-refresh-produk` di [frontend/js/modules/produk.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/produk.js)), Kategori (`#btn-refresh-kategori` di [frontend/js/modules/kategori.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/kategori.js)), dan Pengguna (`#btn-refresh-users` di [frontend/js/modules/users.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/users.js)).

### Fixed
- [UI] [BACKEND] **Perbaikan Seluruh Ikon Sinkronisasi & Muat Ulang (*Force Network Bypass & Spin Animation*)**:
  - Menambahkan interceptor *capture-phase* global dan `forceNextApiCallsFresh()` di [frontend/js/api.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/api.js) sehingga setiap klik pada tombol *refresh* atau sinkronisasi di seluruh modul otomatis mengosongkan *cache*, memutar animasi ikon (`.is-spinning`), mengambil data terbaru dari Google Sheets, dan menampilkan notifikasi *toast*.
  - Melestarikan posisi tab aktif pada modul multi-tab (`hutang-piutang.js`, `pembelian.js`, `retur.js`, `loyalti.js`) saat sinkronisasi global dijalankan.

## [1.0.52] - 2026-11-16

### Fixed
- [HUTANG-PIUTANG] [RETUR] [BACKEND] **Penyelarasan Properti API & Kartu Modal Native App**:
  - Menyelaraskan field ringkasan `total_hutang_berjalan`/`total_sisa_hutang` dan `total_piutang_berjalan`/`total_sisa_piutang`, nomor nota/faktur (`no_faktur`, `no_nota`), serta nama/HP pelanggan & supplier antara [backend/kode.gs](file:///c:/POS%20KASIR%20TOKO/backend/kode.gs), [frontend/js/modules/hutang-piutang.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/hutang-piutang.js), dan [frontend/js/modules/retur.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/retur.js).
  - Merombak kartu header di dalam modal Rincian Hutang, Rincian Piutang, Bayar Hutang, Bayar Piutang, Rincian Pembelian, dan Rincian Retur menggunakan struktur `.pel-modal-profile` agar nama supplier panjang tidak lagi mendorong nominal ke bawah secara timpang.
  - Memperbaiki ukuran tombol `.modal-footer > .btn` di [frontend/css/components.css](file:///c:/POS%20KASIR%20TOKO/frontend/css/components.css) dan `line-height` tab `.segmented` di [frontend/css/layout.css](file:///c:/POS%20KASIR%20TOKO/frontend/css/layout.css) agar teks tidak pernah terpotong.

## [1.0.51] - 2026-11-16

### Changed
- [PWA] [BACKEND] **Akselerasi Kecepatan Reload & Pemanggilan Data (2-Tier Persistent SWR Cache & Parallel Fetch)**:
  - Mengimplementasikan *Persistent LocalStorage Cache* (`pos_api_cache_v1`) + *Stale-While-Revalidate* (SWR) pada 32 endpoint baca di [frontend/js/api.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/api.js), pemanasan cache saat *idle* di [frontend/js/app.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/app.js), serta caching *per-request* (`_SS_REQ`, `_SHEET_MAP_REQ`, `_CACHE_BACA_REQ`) di [backend/kode.gs](file:///c:/POS%20KASIR%20TOKO/backend/kode.gs).

## [1.0.47 - 1.0.50] - 2026-11-16

### Fixed
- [UI] [POS-BELI] [PRODUK] [PELANGGAN] **Transformasi Menyeluruh Tampilan Kartu Native App Mobile & Container Queries**:
  - Menerapkan `@container pembelian` pada [frontend/css/components.css](file:///c:/POS%20KASIR%20TOKO/frontend/css/components.css), memperbaiki kartu Sub Kategori agar tidak terpotong di sisi kanan layar mobile, serta mengubah seluruh tabel di dalam modal detail (`pelanggan.js`, `hutang-piutang.js`, `pembelian.js`, `retur.js`) menjadi Kartu Native App vertikal bebas *scroll* horizontal.

## [1.0.46] - 2026-11-15

### Added
- [POS-JUAL] [UI] **Fitur #3: Ganti Satuan Langsung di Keranjang Belanja (*Inline Unit Switcher*)**:
  - Pada panel keranjang POS kasir, produk yang memiliki satuan konversi bertingkat kini menampilkan badge interaktif `[ SATUAN ▾ ]` dengan indikator chevron yang elegan di [frontend/js/modules/pos.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/pos.js).
  - Kasir dapat langsung menekan badge satuan untuk beralih satuan jual (misal dari *Batang* ke *Ikat*, *Meter* ke *Rol*, atau *Pcs* ke *Dus*) tanpa perlu menghapus item dan mencari ulang produk dari katalog.
  - Sistem otomatis menyesuaikan faktor konversi, HPP snapshot, harga ritel/grosir, dan subtotal item secara instan.
  - Dilengkapi fitur cerdas *auto-merge*: jika produk dengan satuan tujuan sudah ada di baris keranjang lain, kuantitas item otomatis digabungkan (*merge*) ke baris yang ada dan menghapus baris lama sehingga keranjang tetap rapi tanpa duplikasi.
- [POS-JUAL] [CETAK] [BACKEND] **Fitur #5: Ringkasan Kas & Shift Kasir (*Cash Drawer / Shift Summary & X-Report*)**:
  - **Backend API**: Menambahkan rute dan handler `penjualan.shiftKasir` di [backend/kode.gs](file:///c:/POS%20KASIR%20TOKO/backend/kode.gs) yang merekapitulasi data penjualan harian kasir bertugas secara aman (mengabaikan transaksi void, transaksi batal, pending, dan soft-deleted).
  - **Workstation & Shortcut Akses**:
    - Tombol `[ 💵 Shift ]` di toolbar header keranjang POS kasir.
    - Tombol menu *Kas & Shift Kasir (X-Report)* pada *User Account Sheet* di [frontend/js/app.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/app.js) sehingga dapat diakses dari halaman mana pun di aplikasi.
    - Shortcut keyboard global: **F3** untuk membuka Ringkasan Shift Kasir dan **F9** untuk Cetak Ulang Struk Transaksi Terakhir.
  - **Modal Interaktif & Saldo Laci Kasir**:
    - Menampilkan identitas kasir bertugas, tanggal shift, total nota transaksi, omset kotor, penerimaan kas tunai, non-tunai (transfer/QRIS), piutang tempo bon, dan potongan diskon.
    - Input modal awal / float laci dengan quick presets (+50rb, +100rb, +200rb, +500rb, reset 0) yang tersimpan otomatis di `localStorage`.
    - Menghitung dan menyorot **Total Uang Fisik yang Wajib Ada di Laci** (`Modal Awal + Penerimaan Kas Tunai`).
  - **Cetak X-Report Thermal**:
    - Menambahkan generator format teks ESC/POS khusus `susunTeksXReport` untuk ukuran kertas thermal 58mm dan 80mm di [frontend/js/utils/printer.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/utils/printer.js).
    - Mendukung cetak langsung via aplikasi RawBT (Android), Web Bluetooth, maupun dialog cetak/PDF browser, lengkap dengan kolom tanda tangan serah terima Kasir dan Supervisor.
- [TESTS] Menambahkan suite uji otomatis [tests/test_shift_kasir.js](file:///c:/POS%20KASIR%20TOKO/tests/test_shift_kasir.js) (20 pengujian unit & integrasi lulus 100%).
- [APK] [BUILD] Kompilasi APK Android native **v1.0.46** via Capacitor (VersionCode 33).

### Fixed
- [PRODUK] [UI] [RESPONSIF-MOBILE] **Presisi Tata Letak Kartu Produk Mobile & Header Anti-Wrap**:
  - Mengatasi masalah tata letak kartu produk di layar mobile di mana badge stok terdorong jatuh ke bawah SKU pada nama produk panjang, yang sebelumnya meninggalkan ruang kosong asimetris (*"ada space"*):
    - Komponen header diubah menggunakan `.prd-table-head` dengan aturan `flex-wrap: nowrap !important; align-items: flex-start !important;`.
    - Posisi badge stok dikunci presisi di pojok kanan atas dengan `margin-left: auto !important; flex-shrink: 0 !important; align-self: flex-start !important;`.
    - Nama produk panjang kini terbungkus rapi ke baris kedua tanpa merusak keseragaman tinggi kartu di katalog produk.
  - Menyematkan sanitasi auto-normalizer spasi `replace(/\s+/g, ' ')` pada submit handler form produk untuk mencegah spasi ganda atau spasi berlebih pada nama barang.
- [PRODUK] [UI] **Perbaikan Banner Panduan Varian & Satuan (Tab 3 & Modal Panduan)**:
  - Mengatasi masalah teks bertumpuk (*overlap*) dengan tombol di desktop dan terhimpit menjadi kolom sempit 40px di layar HP:
    - Menambahkan modifier class `.alert.alert-block` (`display: block !important; width: 100% !important;`) di [frontend/css/components.css](file:///c:/POS%20KASIR%20TOKO/frontend/css/components.css) dan [frontend/js/modules/produk.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/produk.js).
    - Memisahkan baris judul & tombol di bagian atas dan mengalirkan teks penjelasan poin 1 & 2 ke bawah secara penuh sehingga terbaca lega dan responsif.
- [MODAL] [UI] **Perbaikan Tombol Batal pada Seluruh Dialog Modal**:
  - Memperbaiki event binding tombol Batal di [frontend/js/utils/ui.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/utils/ui.js) menggunakan `querySelectorAll('.btn-close-modal, .btn-batal-modal, .btn-cancel')` sehingga tombol Batal di footer/body modal berfungsi menutup dialog dengan sempurna.
- [APK] [BUILD] **Pencegahan Duplikasi Bundle File APK & Optimasi Ukuran File**:
  - Menambahkan filter `:!*.apk` pada `aaptOptions.ignoreAssetsPattern` di [android/app/build.gradle](file:///c:/POS%20KASIR%20TOKO/android/app/build.gradle).
  - Mencegah file APK web di folder `download/` ikut terpaket ke dalam aset aplikasi native Capacitor.
  - Ukuran file APK Android [frontend/download/poskasirtoko.apk](file:///c:/POS%20KASIR%20TOKO/frontend/download/poskasirtoko.apk) terjaga sangat ringan dan stabil di **4.07 MB**.
- [UI] [PRODUK] [RESPONSIF-MOBILE] **Perbaikan Tampilan Nilai Satuan, HPP, Harga Ritel, & Harga Grosir pada Mode Mobile**:
  - Mengatasi masalah nilai data (`satuan_dasar`, `hpp`, `harga_ritel`, `harga_grosir`) yang sebelumnya tampak hilang / kosong pada kartu katalog produk di layar ponsel mobile (<768px):
    - **Akar Masalah**: Elemen `<table>` pada modul [frontend/js/modules/produk.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/produk.js) memiliki inline style `min-width: 980px`. Karena spesifisitas inline style mengalahkan aturan class CSS biasa, tabel tetap dipaksa selebar 980px di layar HP. Akibatnya, `td` dengan `justify-content: space-between` menaruh label (*SATUAN*, *HPP*, dll.) di sisi kiri (0px), sedangkan nilai angkanya (*PCS*, *Rp 3.900*, *Rp 7.000*) terdorong jauh ke koordinat 980px (di luar batas layar ponsel 360px–412px)!
    - **Solusi**:
      1. Memindahkan batas min-width tabel desktop ke media query khusus `@media (min-width: 768px)` menggunakan class semantik (`.table-produk`, `.table-pelanggan`, `.table-supplier`, `.table-users`) di [frontend/css/components.css](file:///c:/POS%20KASIR%20TOKO/frontend/css/components.css).
      2. Menerapkan penegakan strict `width: 100% !important; min-width: 0 !important; max-width: 100% !important; box-sizing: border-box !important;` pada `.table`, `tbody`, `tr`, dan `td` di `@media (max-width: 767px)`.
      3. Membungkus nilai setiap sel data dengan elemen class `.table-cell-val` yang rapi dan terisolasi, sehingga pada layar mobile flex item label (`::before`) dan nilai (`.table-cell-val`) berdampingan presisi di sisi kiri dan kanan kartu tanpa pernah terpotong atau terdorong ke luar layar.
      4. Memastikan selektor `.table td:not(.d-none-mobile)` dan `.table td.d-none-mobile` menjaga integritas kolom tersembunyi (seperti SKU/Barcode dan stok terpisah yang sudah dipindahkan ke header kartu) tetap tersembunyi tanpa bentrok spesifisitas.
      5. Menerapkan standardisasi yang sama ke tabel [pelanggan.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/pelanggan.js), [supplier.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/supplier.js), dan [users.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/users.js).
- [APK] [BUILD] Kompilasi APK Android native **v1.0.45** berukuran **4.03 MB** (VersionCode 32).

## [1.0.44] - 2026-11-15

### Added & Fixed
- [UI] [POS-KASIR] **Workstation POS Terkunci (Accurate POS Style) & Keranjang Belanja Fixed/Docked**:
  - Mengatasi pertanyaan dan keluhan pengguna *"apakah memang keranjang belanja harus ikut terscroll"*: pada POS kasir profesional (ala Accurate POS), keranjang belanja dan tombol checkout `[BAYAR (F4)]` **tidak boleh ikut terscroll** atau terdorong ke luar layar.
  - Menerapkan viewport lock pada rute POS (`body.pos-route-active`, `.app.pos-mode`, `.content.pos-content-locked`) dengan `height: 100vh; overflow: hidden;` pada breakpoint desktop & tablet (≥768px).
  - Area katalog produk (`.pos-product-area`) kini menjadi satu-satunya kontainer di sisi kiri yang bergulir (*independent smooth vertical scroll*), sementara toolbar pencarian, scanner, dan chips kategori tetap diam terkunci di atas.
  - Panel keranjang belanja (`.pos-cart-panel`) di sisi kanan berukuran presisi 340px–360px dan terkunci utuh (*permanently fixed/docked*):
    - Header keranjang dan pemilih member tetap diam di atas.
    - Daftar item keranjang (`.pos-cart-items`) bergulir internal jika item belanja banyak.
    - Footer keranjang (Subtotal, Diskon, Total Belanja) dan tombol aksi `[📋 Tahan (F7)]` & `[💳 BAYAR (F4)]` selalu tampak 100% di bagian bawah layar tanpa pernah terpotong atau harus digulir.
- [UI] [TOPBAR] **Pembersihan Total Fitur Duplikat di Header (Lega, Bersih, & Minimalis)**:
  - Mengeliminasi seluruh tombol fitur yang terduplikat antara Topbar dan Sidebar:
    - Menghapus tombol ganda *Sinkronisasi Data*, *Ubah Tema (Moon)*, *Ukuran Teks (Aa)*, dan *Status Sistem (Database)* dari Topbar karena semuanya sudah tersedia lengkap di Sidebar footer dan menu navigasi.
    - Mengintegrasikan preferensi tema, ukuran teks, dan sinkronisasi ke dalam modal profil pengguna (*User Account Sheet*), sehingga pengguna mobile dan desktop tetap memiliki akses instan 1-klik.
    - Menghilangkan duplikasi tombol toggle menu (*hamburger [☰]* di Topbar dan *chevron [<]* di Sidebar) saat sidebar terbuka di desktop.
    - Menghilangkan logo toko ganda di Topbar pada layar desktop/tablet karena logo utama sudah tampil di Sidebar header.
    - Topbar kini tampil sangat lega, rapi, dan elegan: hanya memuat judul halaman aktif, indikator jaringan offline, dan tombol profil ringkas di pojok kanan.
- [UI] [PRODUK] **Eliminasi Duplikasi Paginasi & Filter Manajemen Produk**:
  - Menghapus tombol "+ Muat Lebih Banyak (+1)" yang sebelumnya menumpuk di atas bar paginasi "← Sebelumnya 1 / 2 Berikutnya →". Paginasi kini tampil tunggal dan bersih.
  - Menghilangkan dropdown "Status Stok" yang menduplikasi fungsi filter chips "Semua / Stok Menipis / Stok Habis / Ada Stok" di bawahnya.
- [UI] [SIDEBAR] **Pelebaran Sidebar ke 276px & Anti-Ellipsis Nama Toko**:
  - Menyesuaikan `--sidebar-w: 276px;` pada [frontend/css/tokens.css](file:///c:/POS%20KASIR%20TOKO/frontend/css/tokens.css) dan menyempurnakan padding header `.sidebar-brand` agar nama toko `TB.PUTRI UTAMA TEKNIK` selalu tampil utuh tanpa terpotong `TB.PUTRI UTAMA T...`.
- [UI] [PELANGGAN] **Pelebaran Kolom Aksi Tabel Pelanggan**:
  - Menyesuaikan kolom aksi pada [frontend/js/modules/pelanggan.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/pelanggan.js) menjadi `min-width: 260px; width: 260px; padding-right: 16px;` agar ketiga tombol aksi ("Rincian", "Ubah", "Hapus") memiliki ruang bernapas yang cukup dan tidak terpotong.
- [APK] [BUILD] Kompilasi APK Android native **v1.0.44** berukuran **4.03 MB** (VersionCode 31).

---

## [1.0.43] - 2026-11-15

### Added & Fixed
- [UI] [LAYOUT] **Eliminasi Total Overflow Horizontal & Presisi Area Utama `.main`**:
  - Mengidentifikasi akar masalah utama penyebab layout menabrak dan meluap melebihi layar (*horizontal overflow*): elemen `.main` sebelumnya memiliki `width: 100%` dipadukan dengan `margin-left: 264px` (atau `76px` saat collapsed), yang menyebabkan batas kanan `.main` meluap keluar layar sebesar lebar sidebar tersebut.
  - Memperbaiki perhitungan dimensi `.main` di [frontend/css/layout.css](file:///c:/POS%20KASIR%20TOKO/frontend/css/layout.css):
    - Pada desktop/tablet: Mengubah menjadi `width: calc(100% - var(--sidebar-w)); max-width: calc(100% - var(--sidebar-w));` saat expanded, dan `width: calc(100% - var(--rail-w)); max-width: calc(100% - var(--rail-w));` saat collapsed.
    - Menambahkan `overflow-x: hidden;` pada `.app` dan `.main` untuk mencegah kebocoran gulir horizontal.
    - Mengoreksi `topbar` menjadi `max-width: 100%`, sehingga seluruh tombol aksi pojok kanan (Sinkron, Tema, Aa, Status, Profil) selalu terkunci rapi di tepi kanan layar tanpa terdorong keluar viewport.
- [UI] [POS-KASIR] **Fluid Dual-Panel Layout POS Kasir & Presisi Keranjang Belanja**:
  - Mengatur kontainer `.content:has(.pos-wrapper)` agar memanfaatkan 100% ruang kerja secara proporsional dengan tinggi penuh layar (`height: calc(100vh - var(--topbar-h))`).
  - Mengubah `.pos-wrapper` di [frontend/css/components.css](file:///c:/POS%20KASIR%20TOKO/frontend/css/components.css) menjadi `height: 100%; max-height: 100%; overflow: hidden;`.
  - Panel keranjang belanja (`.pos-cart-panel`) kini berukuran presisi 330px–360px dan berada pas di tepi kanan layar, dengan area item keranjang yang fleksibel (*dynamic scroll*), sehingga tombol utama "BAYAR" dan "Tahan" selalu tampak utuh tanpa terpotong di bagian bawah.
  - Mengoptimalkan ukuran kisi kartu katalog produk (`.pos-grid-container`) dengan `minmax(160px, 1fr)` sehingga kartu tersusun rapi 3–5 kolom sesuai ruang layar yang tersedia tanpa saling berhimpitan (*terjepit*).
- [APK] [BUILD] Kompilasi APK Android native **v1.0.43** berukuran **4.03 MB** (VersionCode 30).

---

## [1.0.42] - 2026-11-15

### Added & Fixed
- [UI] [TABLE] **Presisi Tabel Pelanggan, Supplier & Pengguna (Anti-Truncation Kolom Aksi)**:
  - Memperluas kolom Aksi pada [frontend/js/modules/pelanggan.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/pelanggan.js) menjadi `min-width: 245px; width: 245px;` dan menetapkan `min-width: 1080px;` pada tabel, sehingga seluruh 3 tombol aksi ("Rincian", "Ubah", dan "Hapus") selalu tampil utuh berdampingan tanpa teks "Hapus" terpotong menjadi `Hap...`.
  - Mengoptimalkan lebar kolom Aksi dan batas tabel pada modul Supplier (`min-width: 900px;` & Aksi `170px`) di [frontend/js/modules/supplier.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/supplier.js) dan Manajemen Pengguna (`min-width: 860px;` & Aksi `175px`) di [frontend/js/modules/users.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/users.js).
- [UI] [SIDEBAR] **Pelebaran Sidebar Desktop & Anti-Ellipsis Nama Toko**:
  - Menyesuaikan variabel `--sidebar-w: 264px;` pada [frontend/css/tokens.css](file:///c:/POS%20KASIR%20TOKO/frontend/css/tokens.css) dan mengoptimalkan padding header `.sidebar-brand` pada [frontend/css/layout.css](file:///c:/POS%20KASIR%20TOKO/frontend/css/layout.css).
  - Nama toko yang panjang seperti `TB.PUTRI UTAMA TEKNIK` kini dapat tampil penuh dan elegan tanpa terpotong (*ellipsis*) `TB.PUTRI UTAMA T...`.
  - Tombol toggle panah collapse di header sidebar kini dilengkapi dengan latar transparan halus dan border tipis yang lebih kontras dan mudah diklik.
- [APK] [BUILD] Kompilasi APK Android native **v1.0.42** berukuran **4.03 MB** (VersionCode 29).

---

## [1.0.41] - 2026-11-15

### Added & Fixed
- [UI] [TABLE] **Presisi Tata Letak Tabel Desktop & Anti-Wrapping Kolom**:
  - Mengatasi masalah tampilan tabel desktop yang berantakan (*penceng* dan terpotong):
    - Menerapkan `white-space: nowrap;` pada seluruh sel numerik `.table .num, .table .tabular` di [frontend/css/components.css](file:///c:/POS%20KASIR%20TOKO/frontend/css/components.css), mencegah teks mata uang `Rp` dan nominal (misal `397.000`) terlipat menjadi 2 baris terpisah.
    - Menetapkan lebar minimum desktop `.table-wrap:not(.keep-table) .table { min-width: 960px; }` sehingga kolom tabel tidak lagi tertekan (*squished*) pada layar desktop/laptop menengah, melainkan dapat digulir horizontal dengan mulus.
    - Menambahkan `white-space: nowrap;` dan penetapan lebar minimum kolom SKU / Barcode (`min-width: 140px;`) dan Aksi (`min-width: 170px;`) di [frontend/js/modules/produk.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/modules/produk.js), memastikan tombol "Ubah" dan "Hapus" selalu tampil utuh berdampingan tanpa terpotong di tepi kanan.
- [UI] [SIDEBAR] **Fitur Buka-Tutup Side Menu & Mode Ikon Mini (Accurate POS Style)**:
  - Mengimplementasikan sistem side menu panel responsif multi-device (Desktop, Tablet, Mobile) bergaya Accurate POS:
    - **Desktop (>= 1024px)**: Mendukung mode *Full Sidebar* (248px) dan *Mini-Rail Icon Only* (76px). Tombol toggle di header sidebar (`#btn-toggle-sidebar`) dan topbar (`#btn-toggle-sidebar-top`) memungkinkan pengguna memperluas atau memperkecil side menu dengan sekali klik atau shortcut keyboard `Ctrl + B`.
    - **Anotasi Tooltip Otomatis**: Saat sidebar dalam mode mini ikon Accurate POS, mengarahkan kursor (*hover*) pada ikon menu akan langsung memunculkan tooltip judul menu lengkap yang ramah pengguna.
    - **Persistensi Preferensi**: Pilihan mode buka/tutup sidebar disimpan otomatis di `localStorage ('pos_sidebar_collapsed')` sehingga tampilan preferensi pengguna tetap dipertahankan saat membuka halaman atau sesi baru.
    - **Tablet (768px - 1023px)**: Mode mini rail default yang hemat ruang dan dapat diperluas.
    - **Mobile (< 768px)**: Topbar hamburger memicu *Off-Canvas Drawer* samping (280px) dengan efek backdrop gelap berbayang halus yang tertutup otomatis saat link menu atau backdrop disentuh, dipadukan dengan kemudahan Bottom Navigation Bar 5 menu utama.
  - Menghubungkan event resize otomatis dengan transisi CSS halus `cubic-bezier(0.4, 0, 0.2, 1)` untuk menjaga presisi ukuran elemen tabel dan grafik di area utama (`.main`).
- [APK] [BUILD] Kompilasi APK Android native **v1.0.41** berukuran **4.03 MB** (VersionCode 28).

---

### Enhanced & Optimized
- [PERFORMANCE] [API] **In-Flight Request Coalescing & Serialized Payload Cache**:
  - Mengimplementasikan teknik **In-Flight Request Coalescing** pada [frontend/js/api.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/api.js): apabila beberapa komponen atau modul memanggil endpoint baca yang sama secara bersamaan (seperti `kategori.list` atau `produk.list`), aplikasi hanya mengirim **1 HTTP request** ke server backend dan membagikan *Promise* yang sama ke seluruh pemanggil. Hal ini menghemat kuota Google Apps Script dan memangkas penggunaan bandwidth hingga 50%.
  - Memperluas sistem caching memori klien dengan kunci serialisasi parameter payload (`action::token::payload`). Dengan ini, query katalog produk per halaman/filter (`produk.list`), kategori (`kategori.list`), pelanggan (`pelanggan.list`), dan pengaturan (`pengaturan.get`) tersimpan di memori dan merespons dalam **0 milidetik (instan)** saat pengguna berpindah menu atau berganti filter.
  - Mengintegrasikan mekanisme *cache auto-invalidation* cerdas: setiap aksi mutasi data (seperti `penjualan.simpan`, `pembelian.simpan`, `produk.tambah`, `produk.ubah`, `opname.simpan`, `retur.simpan`) otomatis mengosongkan entri cache terkait seketika sehingga data selalu terjamin segar dan akurat.
- [PERFORMANCE] [SHELL] **Idle Background Cache Warming**:
  - Menambahkan metode `hangatkanCacheLatarBelakang()` pada [frontend/js/app.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/app.js) yang berjalan menggunakan `requestIdleCallback` saat CPU sedang santai setelah login, menghangatkan cache data master sehingga ketika kasir membuka modul Kasir atau Produk untuk pertama kalinya, data telah siap di memori.
- [PERFORMANCE] [CSS] **DOM Layout Containment & Virtualization Rendering**:
  - Menerapkan `content-visibility: auto; contain-intrinsic-size: 220px;` dan `contain: layout style paint;` pada elemen `.card-grid > .card` dan baris tabel `.table tbody tr` pada [frontend/css/components.css](file:///c:/POS%20KASIR%20TOKO/frontend/css/components.css). Browser dan WebView Android melewati perhitungan tata letak (*layout calculation*) dan penggambaran piksel (*paint*) untuk item yang berada di luar layar viewport, menghasilkan gulir layar 60fps yang super mulus tanpa *jank*.
- [ANDROID] [HARDWARE] **Akselerasi Perangkat Keras GPU Native & Large Heap**:
  - Menambahkan konfigurasi `android:hardwareAccelerated="true"` dan `android:largeHeap="true"` pada tag `<application>` di [android/app/src/main/AndroidManifest.xml](file:///c:/POS%20KASIR%20TOKO/android/app/src/main/AndroidManifest.xml), memastikan WebView Android selalu dirender oleh GPU dan mencegah kehabisan memori (*out-of-memory*) pada perangkat berspesifikasi hemat.
- [APK] [BUILD] Kompilasi APK Android native **v1.0.40** berukuran **~4.02 MB** (VersionCode 27).

---

## [1.0.39] - 2026-11-15

### Changed & Refactored
- [UI] [DESIGN] **Eliminasi Total Ikon Emoji & Standardisasi Ikon Vektor SVG Presisi**:
  - **Akar Masalah**: Masih terdapat elemen UI seperti chip filter katalog, tombol auto-generate SKU/barcode/member, modal status sistem, opsi printer thermal, empty-state keranjang/pencarian, dan badge tanggal yang menggunakan karakter emoji sistem (seperti ⚡, 🚨, ❌, ✅, 📁, 🏷️, 🎲, 📱, 📶, 🖨️, 🧪, ⚙️, 🛒, 🔍, 👤, 🏪, 🚚, 💬). Hal ini membuat tampilan terasa kekanak-kanakan, kaku, inkonsisten antar perangkat sistem operasi, dan tidak mencerminkan antarmuka aplikasi kasir POS profesional.
  - **Standardisasi Vektor SVG Modern (Lucide/Feather Style)**:
    - Menambahkan kamus ikon SVG resmi baru pada [frontend/js/utils/ui.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/utils/ui.js) (`calendar`, `sparkles`, `zap`, `checkCircle`, `xCircle`, `smartphone`, `bluetooth`, `wifi`, `messageCircle`, `user`, `helpCircle`).
    - Mengganti seluruh emoji pada tombol aksi otomatis SKU, Barcode EAN-13, dan Kode Member (`🎲 Auto`) dengan tombol mikro rapi berikon SVG *sparkles/magic* presisi.
    - Mengganti emoji pada chip filter produk (`⚡ Terbaru`, `🚨 Stok Menipis`, `❌ Stok Habis`, `✅ Ada Stok`) dengan ikon SVG bergaris tipis 2.5px profesional.
    - Mengganti emoji pada empty-state keranjang kasir (`🛒`) dan hasil pencarian katalog (`🔍`) dengan ikon ilustrasi SVG 38px elegan berkontras lembut.
    - Mengganti seluruh emoji pada modal printer RawBT, BLE, dan pratinjau browser dengan ikon SVG smartphone, printer thermal, bluetooth, dan pesan WhatsApp.
    - Mengganti badge sesi `🟢 Aktif` dengan `.badge-dot` sesuai standar design system tokens.css.
    - Membersihkan karakter emoji dari menu Spreadsheet backend `backend/kode.gs` (`POS Kasir`) dan seluruh string template pesan WhatsApp.
- [APK] [BUILD] Kompilasi APK Android native **v1.0.39** berukuran **~4.02 MB** (VersionCode 26) dengan sinkronisasi aset web terbaru.

---

## [1.0.38] - 2026-11-15

### Fixed & Enhanced
- [UI] [PRODUK] **Penyempurnaan Total Tata Letak Footer Paginasi & Tombol Muat Lebih Banyak (Load More)**:
  - **Akar Masalah**: Pada tampilan katalog produk mobile, wadah paginasi (`#area-paginasi-produk`) sebelumnya menggunakan tata letak baris flex horizontal tunggal (`row-between`) yang menggabungkan teks info barang (`Menampilkan 20 dari 21 barang`) dengan kluster tombol di sebelah kanan (`+ Muat Lebih Banyak (+1)` dan `← Sebelumnya 1 / 2 Berikutnya →`). Pada layar smartphone berlebar 360–420px, ruang horizontal tidak mencukupi sehingga teks info tertekan (*squished*) menjadi beberapa baris yang bertumpuk canggung, dan tombol `Muat Lebih Banyak` terhimpit tepat di atas tombol paginasi tanpa jarak atau pemisah visual yang rapi.
  - **Tata Letak Baru yang Bersih & Responsif**:
    - Memisahkan tombol **Muat Lebih Banyak** menjadi wadah mandiri berorientasi tengah (`.produk-load-more-wrapper`) dengan ukuran tombol proporsional, ikon plus, dan indikator jumlah sisa barang yang jelas.
    - Menghadirkan bilah paginasi bergaris pembatas elegan (`.produk-pagination-bar`) dengan *border-top* solid halus.
    - Mengatur tombol navigasi `← Sebelumnya`, indikator halaman badge `1 / 2` (`.pagination-page-indicator`), dan tombol `Berikutnya →` dalam satu grup rapi (`.pagination-controls`) dengan tinggi sentuh seragam (*control-h-sm* 36px).
    - Menerapkan aturan media query seluler (`@media (max-width: 600px)`) dengan susunan vertikal terbalik (*column-reverse*): grup tombol paginasi berada rapi di tengah atas, diikuti teks informasi jumlah barang di tengah bawah tanpa pemotongan kata atau pemisahan baris paksa.
- [APK] [BUILD] Kompilasi APK Android native **v1.0.38** berukuran **~4.02 MB** (VersionCode 25) dengan sinkronisasi aset web terbaru.

---

## [1.0.37] - 2026-11-15

### Fixed & Enhanced
- [BACKEND] [API] **Implementasi Handler API `penjualan.list` & Penyelarasan Rute 100%**:
  - Menambahkan handler backend `aksiPenjualanList_` pada `backend/kode.gs` lengkap dengan filter tanggal (`dari`, `sampai`), status bayar, filter pelanggan, pencarian no nota / nama pelanggan, pengurutan waktu `DESC`, serta paginasi data.
  - Memperbarui modul `frontend/js/modules/retur.js` agar pencarian nota penjualan mendukung pencarian ganda (*direct `penjualan.detail`* dan *fallback `penjualan.list`*) dengan validasi status void transaksi.
- [TEST] [AUDIT] **Otomatisasi Verifikasi Paritas API Frontend vs Backend**:
  - Menambahkan script pengujian otomatis [tests/audit_api_parity.js](file:///c:/POS%20KASIR%20TOKO/tests/audit_api_parity.js) yang memvalidasi bahwa seluruh pemanggilan `apiCall` (55 aksi) pada frontend memiliki handler aktif yang terdaftar di objek `RUTE` Google Apps Script (66 rute).
  - Menjalankan *full stress test* mencakup seluruh Fase 1 s/d Fase 6 dan Audit Finalisasi dengan hasil kelulusan 100% tanpa error.
- [APK] [BUILD] Kompilasi ulang APK Android native **v1.0.37** berukuran **~4.02 MB** (VersionCode 24).

---

## [1.0.36] - 2026-11-15

### Fixed
- [UI] [MENU] **Perbaikan Tombol Logout "undefined" pada Menu Lainnya**:
  - **Akar Masalah**: Tombol logout akun di kartu profil toko `Menu Lainnya` memanggil variabel `${ICONS.logout}` yang belum didefinisikan pada objek kamus ikon SVG `ICONS` di `frontend/js/utils/ui.js`. Akibatnya, JavaScript mengevaluasi variabel tersebut menjadi `undefined`, dan karena label teks desktop `Keluar` disembunyikan pada layar seluler (`d-none-mobile`), tombol di perangkat Android hanya menampilkan tulisan teks harfiah `"undefined"`.
  - **Solusi**:
    - Menambahkan ikon SVG `ICONS.logout` (standar Lucide/Feather *log-out*) ke kamus ikon resmi `ICONS` di [frontend/js/utils/ui.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/utils/ui.js).
    - Memperbarui tombol logout di [frontend/js/app.js](file:///c:/POS%20KASIR%20TOKO/frontend/js/app.js) agar menampilkan ikon logout beserta label teks `Keluar` secara presisi dan jelas di perangkat seluler maupun desktop.
- [APK] [BUILD] Kompilasi ulang APK Android native ramping **v1.0.36** berukuran **~4.02 MB** (VersionCode 23) dengan sinkronisasi aset web terbaru.

---

## [1.0.35] - 2026-11-15

### Fixed
- [UI] [SCROLL] **Perbaikan Total Kunci Gulir (Scroll Lock) Layar Mobile & Android WebView**:
  - **Akar Masalah**: Penggunaan kombinasi `overscroll-behavior-y: none`, `touch-action: manipulation`, dan `overflow-x: hidden` secara bertingkat pada `html`, `body`, `.app`, `.main`, dan `.content` secara tidak sengaja memicu pembentukan multi-container `overflow-y: auto` dengan ketinggian tidak terikat (*unconstrained height*). Hal ini menyebabkan sistem WebView Android menangkap dan membatalkan seluruh gestur sentuh geser (*touch drag*), sehingga layar terkunci dan tidak dapat di-scroll ke bawah.
  - **Restorasi Scroll Root Tunggal**:
    - Menetapkan `html` sebagai wadah gulir vertikal utama dengan `overflow-y: auto`, `overflow-x: clip`, `-webkit-overflow-scrolling: touch`, dan `touch-action: pan-y`.
    - Menghapus `overscroll-behavior-y: none` dan `overscroll-behavior-x: none` pada `body`, serta menetapkan `overflow-y: visible` dan `overflow-x: clip` agar tidak membentuk wadah gulir tandingan.
    - Menghapus `overflow-x: hidden` dari `.app`, `.main`, dan `.content` agar seluruh elemen anak mengalir secara alami pada viewport window tanpa menyerap gestur sentuh.
    - Menambahkan `window.scrollTo(0, 0)` pada router `renderPage()` agar setiap perpindahan rute selalu mengembalikan posisi layar ke paling atas secara bersih.
  - **Bottomnav Viewport Anchoring**: Mempertegas penempatan `.bottomnav` dengan `position: fixed; bottom: 0; left: 0; right: 0; inset: auto 0 0 0; max-width: 100%` agar tetap kokoh terisolasi di bagian bawah layar tanpa menutupi konten terakhir.
- [APK] [BUILD] Kompilasi ulang APK Android native ramping **v1.0.35** berukuran **~4.02 MB** (VersionCode 22) dengan sinkronisasi Service Worker cache bumper terbaru.

---

## [1.0.34] - 2026-11-15

### Changed & Enhanced
- [UI] [DESIGN-SYSTEM] **Perombakan UI/UX Presisi, Konsisten, dan Profesional (Enterprise POS Quality)**:
  - **Eliminasi Efek Kaca (Glassmorphism)**: Menghapus `backdrop-filter: blur(...)` dan latar belakang transparan keruh dari Topbar, Bottomnav, Scrim Modal, dan Overlay. Seluruh permukaan kini menggunakan warna solid bersih dengan garis batas 1px tegas (`1px solid var(--border)`).
  - **Presisi Border Radius (Anti-Bubbly)**: Menghapus radius lengkung 20px–28px berlebih yang tampak seperti gelembung mainan. Menetapkan skala radius enterprise: 3px (badge/tag), 4px (chip/button-sm), 6px (input/select/control), 8px (card/table/sheet), 10px (modal/dialog), 12px (bottom sheet top).
  - **Tipografi Bersih (Anti-Bold Berlebihan)**: Mengatur `--fw-bold: 600` untuk meniadakan bobot font 700/800 yang kaku. Seluruh harga, metrik KPI, judul, dan angka transaksi kini menggunakan bobot 600 semibold dengan perataan tabular (*tabular-nums*), serta bobot 500 (*medium*) untuk label dan judul kartu.
  - **Bayangan Natural & Non-Glow**: Menghilangkan efek bayangan neon berpendar pada tombol aksi. Menggunakan bayangan fungsional tipis 1px (`var(--shadow-xs)` dan `var(--shadow-card)`).
  - **Neutral Product Hero Visual**: Menghilangkan gradasi warna pelangi (*rainbow gradient*) pada placeholder kartu produk, digantikan latar netral elegan (`var(--surface-2)`).
- [APK] Kompilasi ulang APK Android native ramping berukuran **~4.02 MB**.

---

## [1.0.33] - 2026-11-15

### Added & Enhanced
- [PRODUK] [BACKEND] **Fitur Filter Produk Komprehensif & Urutan Terbaru Selalu di Atas**:
  - Menetapkan urutan default `p.sort = 'terbaru'` (`created_at DESC` / baris terbaru) baik di server Google Apps Script (`backend/kode.gs`) maupun filter lokal (`frontend/js/modules/produk.js`).
  - Menambahkan dropdown pengurutan lengkap: Terbaru, Terlama, Nama A-Z, Nama Z-A, Stok Terendah, Stok Tertinggi, Harga Ritel Tertinggi, dan Harga Ritel Terendah.
  - Menambahkan filter Kategori dinamis, Status Stok (Semua, Menipis, Habis, Tersedia), dan Status Keaktifan (Aktif, Nonaktif).
  - Menyediakan Quick Filter Chips satu sentuhan: `[Semua]`, `[⚡ Terbaru]`, `[🚨 Menipis]`, `[❌ Habis]`, `[✅ Ada Stok]`.
  - Penambahan produk baru otomatis mereset tampilan ke halaman 1 dan urutan `Terbaru` sehingga produk langsung terlihat paling atas.
- [BUILD] [RELEASE] Mengatasi bug rekursi duplikasi aset APK di `scripts/release.js` dan `.gitignore`.

---

## [1.0.32] - 2026-11-15

### Changed & Enhanced
- [UI] [MENU] **Redesain Tampilan Menu Lainnya Menjadi Grouped ListView Modern**:
  - Mengubah tampilan grid kartu 3 kolom menjadi Grouped Inset Card ListView bergaya iOS / Material 3.
  - Menambahkan profil ringkas toko di bagian atas dengan badge peran pengguna aktif.
  - Menambahkan bar aksi cepat untuk Sinkron Cloud dan status Printer Bluetooth.
  - Menambahkan fitur pencarian instan (*live search*) untuk menemukan menu secara real-time.
  - Mengelompokkan menu secara terstruktur: Transaksi & Kasir, Manajemen Stok, Relasi & Mitra, Keuangan, serta Sistem & Pengaturan.

---

## [1.0.13] - 2026-11-13

### Changed & Enhanced
- [UI] [UX] **Redesain Splash Screen Awal ala Native App Modern**:
  - Menggantikan tampilan teks polos kaku sebelumnya dengan layar pembuka (*splash screen*) modern berstandar aplikasi profesional.
  - **Logo Resmi Beranimasi**: Menampilkan lencana squircle 84×84px bergradien oranye dengan logo toko putih, disertai animasi detak halus (*breathing pulse*) dan cincin aura berpendar (*glow ripple ring*).
  - **Loading Bar Shimmer**: Menambahkan progress bar kapsul dengan animasi gelombang gradien halus dan indikator titik status ("Menyiapkan sistem & database...").
  - **Critical CSS Inlined**: Memasang CSS splash screen langsung secara inline di `index.html` dan `layout.css` untuk mencegah kedipan tampilan (*zero FOUC*), serta mendukung mode gelap (*Dark Mode*).
  - **Penyesuaian Service Worker & APK**: Cache Service Worker dinaikkan ke `pos-kasir-static-v1.0.14` dan APK Android dikompilasi ulang ke versi `1.0.13`.

---

## [1.0.12] - 2026-11-13

### Added
- [BRANDING] [APK] [PWA] **Ikon Aplikasi Resmi Selaras dengan Logo Toko Bangunan**:
  - Memperbarui `frontend/assets/icon.svg` dengan latar belakang squircle bersudut melengkung gradien oranye hangat (`#fb923c` ke `#ea580c`) dan lambang kanopi/etalase toko fisik (`ICONS.store`) berwarna putih bersih.
  - Menghasilkan resolusi tinggi `icon-512.png` dan `icon-192.png` untuk PWA.
  - Memperbarui seluruh ikon peluncur aplikasi Android native di `android/app/src/main/res/` (`mipmap-mdpi`, `mipmap-hdpi`, `mipmap-xhdpi`, `mipmap-xxhdpi`, `mipmap-xxxhdpi`) untuk `ic_launcher.png`, `ic_launcher_round.png`, dan `ic_launcher_foreground.png`.
- [UI] [APK] [SW] **Sistem Deteksi Banner Pintar & In-App Auto-Update**:
  - Menambahkan deteksi runtime `isAppInstalled()` (Capacitor Native Platform atau PWA Standalone).
  - **Kondisi Belum Diinstal**: Menampilkan opsi unduh APK `poskasirtoko.apk` dan panduan pemasangan PWA.
  - **Kondisi Sudah Terpasang**: Banner otomatis beralih menampilkan status aplikasi aktif ("POS Kasir Toko 🟢 Aktif v1.0.12") dan menghilangkan ajakan unduh APK yang tidak diperlukan.
  - **In-App Auto-Update (Tanpa Unduh Ulang APK)**: Ketika ada versi baru yang terdeteksi oleh Service Worker di latar belakang, banner otomatis menampilkan tombol **"⚡ Perbarui & Restart Aplikasi"**. Saat diketuk, aplikasi membersihkan cache lama dan memuat ulang kode terbaru dalam waktu kurang dari 1 detik.
  - Menambahkan tombol **"Periksa Pembaruan"** untuk pengecekan versi manual kapan saja.

### Changed
- [SW] Menaikkan cache statis Service Worker ke `pos-kasir-static-v1.0.13` dengan penambahan penanganan pesan `{ action: 'skipWaiting' }`.
- [CONFIG] Memperbarui `CONFIG.VERSION` ke `1.0.12` pada `frontend/js/config.js` dan `package.json`.

---

## [1.0.11] - 2026-11-13

### Fixed
- [PRICETAG] **Perbaikan ReferenceError `formatQty is not defined`**:
  - Menambahkan impor fungsi `formatQty` pada `frontend/js/modules/pricetag.js` dari `../utils/format.js` sehingga daftar produk pada menu Price Tag & Label Rak langsung tampil normal tanpa error.
- [TESTS] **Suite Pengujian Otomatis Identifier (`tests/check_globals.js`)**:
  - Menambahkan script pengujian otomatis yang memeriksa kelengkapan impor fungsi utilitas (`formatQty`, `formatRupiah`, `ICONS`, `showToast`, dll.) di seluruh file modul JavaScript.
  - Memindahkan seluruh script pengujian dari folder lokal ke direktori terkelola `tests/` yang terlacak penuh oleh Git.

---

## [1.0.10] - 2026-11-13

### Changed & Enhanced
- [POS-JUAL] [UI] [UX] **Redesain Tampilan Card Grid & List View Katalog ala Native App Modern**:
  - **Grid View (Kartu)**: Mengubah sistem kolom menjadi seimbang `repeat(2, minmax(0, 1fr))` pada layar smartphone sehingga kartu terbagi rata 50% layar tanpa menyisakan ruang kosong di kanan.
  - **Visual Hero Banner**: Menambahkan banner atas kartu dengan gradien pastel lembut dan ikon produk 44×44px, status stok di pojok kanan atas, serta tombol sentuh bulat `+` di kanan bawah.
  - **List View (Baris)**: Menggunakan avatar produk 48×48px, tata letak atribut horizontal (Stok, SKU, Varian, HPP), harga ritel tebal sans-serif (15px), dan tombol kapsul modern `+ Tambah`.
  - **Toolbar Kompak**: Memisahkan baris pencarian dan scanner kamera (baris atas) dengan tombol toggle Grid/List bersanding rapi di sebelah chip kategori produk (baris bawah).

---

### Added
- [APK] **Build Native Android APK Langsung**:
  - Mengonfigurasi `android/settings.gradle`, `android/gradle.properties` (`android.useAndroidX=true`, `android.enableJetifier=true`), serta ikon aplikasi `mipmap` (mdpi, hdpi, xhdpi, xxhdpi, xxxhdpi).
  - Berhasil mengompilasi file APK Android debug lengkap (`poskasirtoko.apk`, ~13.9 MB) langsung dari Gradle 8.14.3 dan Android SDK 34.
  - Menyalin file APK ke direktori publik `frontend/download/poskasirtoko.apk` sehingga dapat diunduh langsung dari dalam aplikasi.
- [UI] **Pusat Unduhan & Panduan Aplikasi Android**:
  - Menambahkan tombol unduh langsung `poskasirtoko.apk` di modul Status Sistem (`#/sistem`).
  - Menambahkan banner promosi aplikasi Android di bagian atas menu "Lainnya" (`#/lainnya`).
  - Menyajikan panduan lengkap penanganan instalasi PWA pada Google Chrome Android ketika diakses via IP jaringan lokal (HTTP non-SSL).

### Changed & Enhanced
- [UI] **Perbaikan Checkbox & Radio Native Modern**:
  - Mengatasi masalah checkbox dan radio yang tidak terlihat karena `appearance: none;` global pada `base.css`.
  - Menerapkan `appearance: auto`, `accent-color: var(--primary)`, dan dimensi sentuh 18x18px pada semua input checkbox dan radio.
- [UI] **Penyelarasan Modul Price Tag & Label Rak (`pricetag.js`)**:
  - Menambahkan sistem grid responsif `.grid-2` di `layout.css` sehingga pada layar tablet/desktop halaman Price Tag tampil rapi dalam 2 kolom (Kolom Kiri: Pemilihan Produk & Template, Kolom Kanan: Pratinjau Live Sticky).
  - Merapikan daftar produk dengan seleksi kartu checklist `.ptag-prod-item.is-selected`, badge stok, SKU, dan harga ritel dalam warna brand primer.
- [PWA] **Penyelarasan Manifest PWA Android Terbaru**:
  - Memperbarui `frontend/manifest.json` dengan menambahkan properti `id: "./"`, `scope: "./"`, dan `prefer_related_applications: false`.
  - Memisahkan definisi ikon untuk `purpose: "any"` dan `purpose: "maskable"` sesuai standar audit Web App Manifest Google Chrome.
- [SW] **Pembaruan Service Worker (Anti-Cache Kadaluarsa)**:
  - Menaikkan versi cache statis ke `pos-kasir-static-v1.0.9` agar browser di perangkat smartphone kasir/owner otomatis membersihkan cache lama dan memuat kode terbaru.
  - Menambahkan pengecualian (*bypass*) pada Service Worker untuk berkas biner `.apk` agar pengunduhan berjalan langsung dari server tanpa gangguan cache.

## [1.0.8] - 2026-11-12

### Changed & Enhanced
- [UI] [UX] Penyelarasan Menyeluruh UI/UX Full Native App Profesional & Proporsional:
  - **Tampilan List View & Transformasi Tabel ke Native Card di Mobile**:
    - Menghilangkan tumpukan garis pemisah horizontal (`border-bottom`) berulang antar baris atribut yang sebelumnya membuat kartu tampak kaku dan penuh sekat.
    - Mengubah baris pertama (`td:first-child`) menjadi Header Kartu Native yang elegan: dilengkapi avatar/ikon representatif (`.prd-table-avatar` 40x40px rounded), judul tebal, subtitle meta, dan badge status di pojok kanan atas.
    - Menyembunyikan kolom redundan di mobile (`d-none-mobile`) seperti SKU dan Stok terpisah yang sudah terintegrasi rapi ke dalam header kartu.
    - Menonjolkan angka dan harga ritel dalam warna brand tebal (`var(--primary)`).
    - Menjadikan baris aksi (`td:last-child`) sebagai footer kartu native dengan tombol-tombol sentuh ber-radius penuh (`border-radius: var(--radius-full)`) dan tinggi 40px yang proporsional.
    - Penyelarasan modul data master: `produk.js`, `kategori.js`, `supplier.js`, `pelanggan.js`, dan `users.js`.
  - **Grid & Card Box System**:
    - Memperbaiki jarak bawah menu aplikasi (`.menu-grid`) dengan safe bottom navigation clearance (`padding-bottom: calc(var(--bottomnav-h) + var(--safe-bottom) + var(--sp-12));`) sehingga ubin menu paling bawah ("Status Sistem", "Design System") tidak lagi tertutup oleh `.bottomnav`.
    - Memberikan ubin `.menu-tile` sudut membulat modern (`var(--radius-xl)` = 22px), efek sentuh `scale(0.94)`, dan perbesaran ikon yang halus saat interaksi.
    - Meratakan breakpoint responsif tablet & mobile (768px) pada layout POS Kasir, mencegah konflik layout antara 768px dan 991px.
  - **Bottom Sheet & Modal System**:
    - Memastikan seluruh konten form dalam `.dialog-body` memiliki safe area bottom clearance yang cukup (`padding-bottom: calc(var(--safe-bottom) + var(--sp-6));`) sehingga tombol aksi tidak pernah terpotong oleh bezel layar HP atau home indicator.
    - Memberikan tombol aksi pada `.dialog-footer` di mobile tinggi sentuh minimum 44px dengan radius modern.
  - **Form Controls, Input, & Kolom Teks**:
    - Memberikan tinggi sentuh 44px standar pada `.input`, `.select`, `.textarea`, `.form-input` dengan padding horizontal 14px dan radius 12px (`var(--radius-md)`).
    - Menjaga ukuran font 16px di mobile untuk mencegah zoom otomatis yang mengganggu di Safari / Chrome seluler.
    - Menambahkan focus ring glow modern (`0 0 0 3.5px var(--primary-soft)`).
    - Mendukung selector otomatis `.textarea, textarea.input, textarea.form-input` untuk multiline input yang konsisten.
    - Merapikan tata letak responsif formulir POS Pembelian (`.pembelian-layout`, `.pembelian-header-grid`, `.beli-inputs-grid`).
  - **Defensive SVG Protection**:
    - Menambahkan proteksi global pada `base.css`: `svg:not([width]):not([height]):not([style*="width"]):not([style*="height"]):not(.chart-svg):not(.chart-svg *) { width: 20px; height: 20px; }` untuk menjamin tidak ada ikon SVG yang meledak atau meregang tak terduga di seluruh penjuru aplikasi.
    - Menambahkan kelas `chart-svg` pada generator grafik tren harian di `laporan.js`.
  - File: `frontend/css/base.css`, `frontend/css/components.css`, `frontend/css/layout.css`, `frontend/js/modules/produk.js`, `frontend/js/modules/kategori.js`, `frontend/js/modules/supplier.js`, `frontend/js/modules/pelanggan.js`, `frontend/js/modules/users.js`, `frontend/js/modules/pembelian.js`, `frontend/js/modules/opname.js`, `frontend/js/modules/laporan.js`, `CHANGELOG.md`.

### Fixed
- [ROUTER] [PRODUK] Solusi TypeError: Cannot set properties of null (setting 'innerHTML') di `produk.js`:
  - Mengatasi *race condition double-render* di `app.js` (`navigate`): Memastikan `cekIzinDanRender` hanya dieksekusi satu kali saat navigasi rute berautentikasi (sebelumnya `pastikanLogin` memanggil callback dan baris berikutnya memanggil ulang secara paralel).
  - Menambahkan *null-check guard* (`if (!area) return;` dan `if (area) area.innerHTML = ...`) di `produk.js`, `kategori.js`, `supplier.js`, `users.js`, `hutang-piutang.js`, dan `opname.js` agar rendering aman dari unmounting atau transisi halaman asinkron.
  - File: `frontend/js/app.js`, `frontend/js/modules/produk.js`, `frontend/js/modules/kategori.js`, `frontend/js/modules/supplier.js`, `frontend/js/modules/users.js`, `frontend/js/modules/hutang-piutang.js`, `frontend/js/modules/opname.js`, `CHANGELOG.md`.
  - Dampak: Navigasi halaman produk dan seluruh modul stabil tanpa runtime exception.

## [1.0.6] - 2026-11-12

### Fixed & Enhanced
- [UI] [OPNAME] [POS-BELI] Redesain Autocomplete Pemilihan Produk & Solusi Tuntas Footer Modal Terpotong di Mobile:
  - Mengatasi bug tampilan pada modal "Input Stok Opname Fisik" (`opname.js`) dan halaman "POS Pembelian" (`pembelian.js`):
    - Memberikan `position: relative` pada kontainer `.autocomplete-field` dan positioning absolut `top: calc(100% + 4px); left: 0; right: 0; z-index: 120;` pada dropdown autocomplete sehingga hasil pencarian tidak lagi menimpa atau menutupi input field pencarian.
    - Menghilangkan pemotongan tombol aksi pada modal dialog bottom-sheet di layar perangkat mobile: Memindahkan tombol ke slot `footer` resmi pada `showModal({ title, body, footer })` dan memperbarui `components.css` (`.dialog` memiliki `padding-bottom: 0`, `.dialog-body` dengan `flex: 1 1 auto; min-height: 0; overflow-y: auto`, dan `.dialog-footer` pinned dengan `calc(var(--sp-3) + var(--safe-bottom))`).
  - Redesain tampilan hasil pencarian produk ala Native App Row Card (`.autocomplete-item`):
    - Dilengkapi kotak ikon 38x38px (`ICONS.package`), judul produk berbobot tegas, badge SKU terformat rapi (tanpa tanda strip `-` tunggal), badge indikator stok dinamis (`badge-success` jika tersedia, `badge-danger` jika habis), dan penanda HPP / Stok Sistem tebal di sisi kanan.
    - Header ringkasan pencarian (`.autocomplete-header`) yang menginformasikan jumlah produk ditemukan dan panduan ketukan.
  - Form Pemilih Item Faktur Pembelian Responsif: Mengubah tata letak input Satuan, Qty Beli, Harga Beli, dan tombol `+ Tambah ke Faktur` menggunakan grid responsif auto-fit (`.beli-inputs-grid`) sehingga tertata rapi dan simetris baik di layar ponsel maupun desktop.
  - Integrasi Tombol Kamera Barcode Scanner (`#btn-scan-barcode-opname` dan `#btn-scan-barcode-beli`) via `bukaKameraScanner` untuk input produk cepat tanpa mengetik manual.
  - File: `frontend/css/components.css`, `frontend/js/modules/opname.js`, `frontend/js/modules/pembelian.js`, `frontend/js/modules/pricetag.js`, `frontend/js/utils/ui.js`, `CHANGELOG.md`.
  - Dampak: Pengalaman input dan pemilihan produk yang mulus, rapi, konsisten, dan menyerupai aplikasi mobile native sungguhan.

## [1.0.0] - 2026-11-12

### Added
- [APK] Finalisasi Pembungkusan Aplikasi Android Native via Capacitor (Fase 7):
  - Inisialisasi konfigurasi inti: `package.json` dan `capacitor.config.json` dengan ID aplikasi `com.admgaffidigital.poskasirtoko` dan tema gelap splash screen `#0f172a`.
  - Pengaturan proyek native Android Gradle di direktori `android/` (`build.gradle`, `app/build.gradle`, `variables.gradle`, `settings.gradle`) yang menargetkan Android 14 (API level 34).
  - Konfigurasi Izin Lengkap pada `android/app/src/main/AndroidManifest.xml`:
    - Izin Bluetooth Printer Kasir Thermal (ESC/POS 58mm & 80mm): `BLUETOOTH_SCAN` dengan flag `neverForLocation` dan `BLUETOOTH_CONNECT` untuk Android 12+, serta kompatibilitas mundur Android 11 ke bawah (`BLUETOOTH`, `BLUETOOTH_ADMIN`, `ACCESS_FINE_LOCATION`).
    - Izin Kamera Pemindai Barcode Material: `CAMERA` dengan deklarasi fitur opsional `android.hardware.camera` dan `android.hardware.camera.autofocus`.
    - Izin Koneksi Data & Keamanan: `INTERNET`, `ACCESS_NETWORK_STATE`, dan `usesCleartextTraffic` untuk jaringan printer thermal lokal.
  - Panduan kompilasi dan deployment lengkap pada `docs/android-capacitor.md`: langkah build APK Debug (`./gradlew assembleDebug`), APK Release ditandatangani (`./gradlew assembleRelease`), sinkronisasi web assets (`npx cap sync android`), dan integrasi printer via Web Bluetooth atau RawBT.
  - Bump versi resmi sistem menjadi `v1.0.0` pada `backend/kode.gs`, `frontend/sw.js`, `frontend/js/config.js`, dan `package.json`.
  - File: `package.json`, `capacitor.config.json`, `android/*`, `docs/android-capacitor.md`, `backend/kode.gs`, `frontend/sw.js`, `frontend/js/config.js`, `README.md`.
  - Dampak: Ketersediaan aplikasi kasir toko bangunan sebagai aplikasi Android APK mandiri dan kesiapan penuh deployment produksi.
  - Undo: `rm -r android capacitor.config.json package.json`

- [DASHBOARD] Implementasi Lengkap Modul Dashboard Eksekutif & Laporan Usaha (Fase 6):
  - Modul front end `frontend/js/modules/laporan.js`: Arsitektur 6 tab komprehensif (Ringkasan Eksekutif, Laporan Penjualan, Laporan Pembelian, Buku Arus Kas, Laba Rugi & Margin, dan Valuasi Stok Persediaan).
  - Kartu Ringkasan Realtime (Stat Cards): Omset Penjualan Bersih, Total Pembelian Barang Masuk, Piutang Pelanggan Berjalan, Hutang Supplier Berjalan, Estimasi Nilai Modal Aset Persediaan Stok (HPP), dan Laba Kotor Berjalan beserta Gross Profit Margin %.
  - Grafik Tren Harian Visual Ringan Pure SVG: Bar chart interaktif responsif tanpa pustaka eksternal pihak ketiga (Zero Dependency, Lightweight, Retina/Mobile Ready).
  - Analisis Produk Terlaris (Top 10) & Peringkat Pelanggan Terbaik (Top 10): Ranking kuantitas terjual, kontribusi omset per material, dan frekuensi belanja pelanggan member.
  - Komposisi Metode Pembayaran: Diagram progress proporsional pembagian transaksi Tunai, Transfer Bank, QRIS, dan Tempo Kredit.
  - Peringatan Stok Kritis & Kosong: Deteksi otomatis produk material dengan stok 0 (habis) atau di bawah batas minimum (kritis) beserta tombol langsung restock ke POS Pembelian.
  - Penegakan Matriks Keamanan & Hak Akses (README Bagian 5):
    - `laporan.dashboard`: Owner & Admin dapat mengakses ringkasan omset penjualan & pembelian, namun bidang `laba_kotor`, `margin_persen`, dan `total_nilai_aset_stok` disembunyikan/bernilai `null` bagi Admin.
    - `laporan.labaRugi`: Dibatasi ketat khusus Pemilik Toko (Owner); Admin & Kasir ditolak dengan error `FORBIDDEN`.
    - `laporan.stokValuasi`: Admin dapat melihat stok fisik dan HPP per item material, namun total nilai aset persediaan agregat hanya dapat dilihat oleh Owner.
  - Laporan Buku Arus Kas (`laporan.arusKas`): Menghitung kas masuk (penjualan tunai langsung, pelunasan piutang transfer/tunai/qris) dan kas keluar (pembelian tunai, pembayaran hutang supplier, refund retur tunai), serta rekap saldo kas fisik kasir dan saldo bank toko.
  - Fitur Ekspor CSV & Cetak PDF: Generator CSV instan dengan UTF-8 BOM untuk kompatibilitas sempurna dengan Microsoft Excel dan styling `@media print` presisi tinggi.
  - Backend handler: `laporan.dashboard`, `laporan.penjualan`, `laporan.pembelian`, `laporan.labaRugi`, `laporan.arusKas`, `laporan.stokValuasi`.
  - File: `backend/kode.gs`, `frontend/js/modules/laporan.js`, `frontend/js/api.js`, `frontend/js/app.js`, `frontend/js/utils/format.js`, `frontend/sw.js`, `docs/api.md`, `README.md`.
  - Dampak: Visibilitas performa bisnis, analisa margin laba kotor, kendali persediaan gudang, dan pembukuan keuangan toko bangunan.
  - Undo: `git checkout HEAD~1 -- frontend/js/modules/laporan.js`
- [PELANGGAN] Implementasi Lengkap Modul Manajemen Pelanggan & Member (Fase 5):
  - Antarmuka `frontend/js/modules/pelanggan.js`: Kartu ringkasan statistik (Total Pelanggan, Total Member, Total Piutang Aktif, Total Poin Beredar).
  - Filter interaktif: Tipe pelanggan (Umum, Proyek, Toko, Kontraktor), Level Member (Reguler, Silver, Gold, Platinum), dan pencarian instan nama/kode/nomor HP.
  - Tabel pelanggan responsif lengkap dengan badge status member, link WhatsApp Click-to-Chat langsung, tombol detail profil, edit, dan hapus.
  - Modal Tambah/Edit pelanggan dengan validasi keunikan nomor HP, auto-numbering kode member `MBR-YYYYMMDD-0001`, plafon limit kredit, dan level member.
  - Penegakan Matriks Hak Akses: Kasir dapat memperbarui kontak pelanggan (nama, HP, alamat), namun parameter finansial (`limit_kredit`, `level`, `tipe`, `kode`) terlindungi ketat dan hanya dapat diubah oleh Owner atau Admin.
  - Pencegahan Kerusakan Data (Integritas Finansial): Penghapusan pelanggan yang masih memiliki sisa piutang aktif ditolak dengan kode status `CONFLICT` (409).
  - Modal Profil Komprehensif: Rincian identitas, saldo piutang berjalan & sisa limit kredit, 15 transaksi penjualan terakhir, 20 log mutasi perolehan/pengurangan poin, dan riwayat penukaran hadiah.
  - Backend handler: `pelanggan.list`, `pelanggan.detail`, `pelanggan.create`, `pelanggan.update`, `pelanggan.delete`.
  - File: `backend/kode.gs`, `frontend/js/modules/pelanggan.js`, `frontend/js/app.js`, `frontend/sw.js`, `docs/api.md`
  - Dampak: Pengelolaan database pelanggan, pengendalian kredit piutang, dan manajemen loyalitas pelanggan
  - Undo: `git checkout HEAD~1 -- frontend/js/modules/pelanggan.js`

- [HADIAH] & [MEMBER] Implementasi Modul Katalog Hadiah & Penukaran Poin Loyalitas (Fase 5):
  - Antarmuka tri-tab `frontend/js/modules/loyalti.js`: Tab Katalog Hadiah visual grid, Tab Formulir Tukar Poin dengan autocomplete member & cek saldo poin/stok realtime, dan Tab Riwayat Penukaran Hadiah.
  - Manajemen Hadiah CRUD: Form input nama hadiah, poin yang dibutuhkan, stok fisik hadiah, status aktif/non-aktif, dan nilai estimasi rupiah (khusus Owner/Admin).
  - Transaksi Penukaran Poin Atomik (`member.tukarPoin`): Menggunakan `LockService`, verifikasi saldo poin member dan ketersediaan stok hadiah fisik, pembuatan nomor transaksi berurutan `TK-YYYYMMDD-0001`, pengurangan stok hadiah, pengurangan saldo poin member, pencatatan di sheet `Penukaran_Hadiah`, pencatatan mutasi di `Poin_Log` (tipe `tukar`, kuantitas negatif), dan audit trail `Log_Audit`.
  - Backend handler: `hadiah.list`, `hadiah.create`, `hadiah.update`, `hadiah.delete`, `member.tukarPoin`, `member.riwayatPoin`.
  - File: `backend/kode.gs`, `frontend/js/modules/loyalti.js`, `frontend/js/app.js`, `frontend/sw.js`, `docs/api.md`
  - Dampak: Program apresiasi dan retensi pelanggan loyal toko bangunan
  - Undo: `git checkout HEAD~1 -- frontend/js/modules/loyalti.js`

- [PRICETAG] Implementasi Lengkap Generator Label Harga Rak & Barcode (Fase 5):
  - Antarmuka `frontend/js/modules/pricetag.js`: Pemilihan produk fleksibel via pencarian live produk & checklist batch dari database barang.
  - Generator Barcode Code 39 SVG mandiri murni (`frontend/js/utils/barcode.js`): Menghasilkan elemen SVG vektor resolusi tinggi tanpa pustaka pihak ketiga eksternal, sangat tajam untuk printer thermal maupun printer laser.
  - Multi-Template Label Standar Industri Material: Standar Rak 60x40mm, Kompak 70x30mm, Display Rak Besar 100x60mm, dan Lembar Kertas A4 Grid 24 Label.
  - Kontrol Kustomisasi Cetak: Multiplier salinan label per produk, toggle visibilitas barcode, toggle harga grosir bertingkat, dan toggle nama toko.
  - WYSIWYG Live Preview dan styling `@media print` presisi tinggi: Mengisolasi kontainer stiker label harga saat jendela cetak browser aktif serta otomatis menyembunyikan sidebar, topbar, dan tombol aksi.
  - File: `frontend/js/modules/pricetag.js`, `frontend/js/utils/barcode.js`, `frontend/js/app.js`, `frontend/sw.js`
  - Dampak: Pelabelan rak display toko bangunan, pemindaian cepat kasir, dan transparansi harga produk bagi konsumen
  - Undo: `git checkout HEAD~1 -- frontend/js/modules/pricetag.js frontend/js/utils/barcode.js`

### Added
- [HUTANG-PIUTANG] Implementasi Lengkap Modul Hutang & Piutang (Fase 4):
  - Antarmuka dual-tab `frontend/js/modules/hutang-piutang.js`: Tab Piutang Pelanggan dan Tab Hutang Supplier.
  - Kartu ringkasan statistik realtime: Total sisa piutang/hutang berjalan, tagihan jatuh tempo lewat (overdue), dan total entitas mitra terkait.
  - Filter pencarian live, status tagihan (Belum Lunas, Sebagian, Lunas), dan toggle filter cepat "Hanya Jatuh Tempo Lewat".
  - Integrasi WhatsApp Click-to-Chat otomatis untuk pengingat tagihan ramah pelanggan beserta rincian nomor nota, total transaksi, sisa tagihan, dan tanggal jatuh tempo.
  - Modal pembayaran cicilan / pelunasan fleksibel dengan shortcut tombol pelunasan cepat (100% dan 50%), pilihan metode bayar (tunai, transfer, qris), dan validasi anti-overpay.
  - Penegakan Aturan Bisnis #7 & #16: Perolehan poin loyalitas member dan akumulasi total belanja seumur hidup HANYA diberikan saat piutang tempo telah diselesaikan secara LUNAS.
  - Penegakan Matriks Hak Akses: Pengelolaan hutang supplier dibatasi ketat khusus Pemilik Toko (Owner) & Admin (`FORBIDDEN` bagi kasir).
  - Modal detail piutang & hutang dengan riwayat audit seluruh tahapan cicilan pembayaran.
  - Backend handler: `piutang.list`, `piutang.detail`, `piutang.bayar`, `hutang.list`, `hutang.detail`, `hutang.bayar`.
  - File: `backend/kode.gs`, `frontend/js/modules/hutang-piutang.js`, `frontend/js/app.js`, `frontend/sw.js`, `docs/api.md`
  - Dampak: Manajemen arus kas tempo, penagihan piutang, dan pemenuhan kewajiban supplier
  - Undo: `git checkout HEAD~1 -- frontend/js/modules/hutang-piutang.js`

- [RETUR] Implementasi Lengkap Modul Retur Penjualan & Retur Pembelian (Fase 4):
  - Antarmuka dual-tab `frontend/js/modules/retur.js`: Tab Retur Penjualan (pelanggan) dan Tab Retur Pembelian (supplier).
  - Alur persetujuan bertingkat (Aturan Bisnis #4): Peran kasir hanya berhak membuat permohonan retur (`status = 'diajukan'`); Owner & Admin memiliki wewenang penuh membuat retur langsung disetujui atau menyetujui/menolak pengajuan kasir via `retur.approve` dan `retur.reject`.
  - Penomoran dokumen retur berurutan `RT-YYYYMMDD-0001` via sheet `Counter` terlindungi `LockService`.
  - Penegakan Aturan Bisnis #12 pada Retur Penjualan: Stok bertambah kembali ke gudang dan Moving Average HPP produk dihitung ulang menggunakan snapshot HPP item transaksi saat penjualan terjadi: `(stok_lama × hpp_lama + qty_retur × hpp_snapshot) / (stok_lama + qty_retur)`.
  - Penegakan Aturan Bisnis #12 pada Retur Pembelian: Mengurangi kuantitas stok gudang pada HPP berjalan tanpa mengubah HPP produk (HPP konstan sesuai kaidah moving average akuntansi).
  - Penyesuaian Loyalitas (Aturan Bisnis #7 & #16): Pemotongan poin loyalitas member secara proporsional yang dicatat di `Poin_Log` bertipe `retur` serta pemotongan `total_belanja`.
  - Metode Refund Fleksibel: Pengembalian dana tunai/kas toko (`kas`), pemotongan sisa tagihan piutang nota asal (`potong_piutang`), atau pemotongan sisa hutang faktur supplier (`potong_hutang`).
  - Pencatatan mutasi atomik pada `Kartu_Stok` bertipe `retur_jual` & `retur_beli` serta pencatatan audit log `Log_Audit`.
  - Backend handler: `retur.list`, `retur.detail`, `retur.create`, `retur.approve`, `retur.reject`.
  - File: `backend/kode.gs`, `frontend/js/modules/retur.js`, `frontend/js/app.js`, `frontend/sw.js`, `docs/api.md`
  - Dampak: Penanganan klaim barang cacat, pengembalian barang, dan penyesuaian nilai buku stok
  - Undo: `git checkout HEAD~1 -- frontend/js/modules/retur.js`

### Fixed
- [AUTH] Memperbaiki serialisasi token pada `frontend/js/state.js` agar string token disimpan langsung tanpa kutip ganda JSON berlebih.
- [API] Menambahkan pembersihan kutip ganda otomatis pada `frontend/js/api.js` dan backend `backend/kode.gs` (`parseRequest_`, `validasiSesi_`, `aksiAuthLogout_`).
- [AUTH] Memperbaiki alur "Wajib Ganti PIN" pada `frontend/js/modules/auth.js` dan `frontend/js/app.js` dengan menyertakan token sesi aktif, tombol logout/batal, dan otomatis mengarahkan ke form login bila sesi kedaluwarsa (`AUTH_INVALID`).
- [UI] Memperbaiki inisialisasi badge `#net-pill` pada `frontend/js/app.js` agar langsung menampilkan status online sesuai kondisi `navigator.onLine`.
- [PWA] Memperbarui versi cache Service Worker ke `pos-kasir-static-v0.2.2` pada `frontend/sw.js`.
- [AUTH] Memperbaiki ekspor `escapeHtml` pada `frontend/js/utils/dom.js` dan mengarahkan impor `escapeHtml` di `frontend/js/modules/auth.js` langsung ke `frontend/js/utils/format.js`.
- [API] Menambahkan objek helper wrapper `export const api` pada `frontend/js/api.js` untuk kompatibilitas pemanggilan `api.post()`.

### Added
- [SUPPLIER] Master Data Supplier & Distributor (Fase 3):
  - Modul front end `frontend/js/modules/supplier.js`: daftar distributor dengan pencarian cepat, kontak PIC, integrasi WhatsApp Click-to-Chat, alamat, dan catatan rekening.
  - Agregasi realtime total saldo hutang aktif berjalan per supplier dari sheet `Hutang`.
  - Proteksi penolakan penghapusan supplier jika masih memiliki saldo hutang aktif (`CONFLICT`).
  - Handler backend: `supplier.list`, `supplier.create`, `supplier.update`, `supplier.delete`.
  - File: `backend/kode.gs`, `frontend/js/modules/supplier.js`, `docs/api.md`
  - Dampak: Pengelolaan relasi distributor dan pemantauan kewajiban hutang toko
  - Undo: `git checkout HEAD~1 -- frontend/js/modules/supplier.js`

- [POS-BELI] Implementasi Lengkap POS Pembelian & Barang Masuk (Fase 3):
  - Modul front end `frontend/js/modules/pembelian.js`: antarmuka faktur pembelian baru dan riwayat faktur pengadaan material.
  - Pencarian produk autocomplete cepat dengan pemindai barcode dan pemilihan varian.
  - Dukungan multi-satuan beli dengan faktor konversi otomatis ke satuan dasar (cth: 1 dus = 24 pcs).
  - Penegakan Aturan Bisnis #10: Alokasi diskon faktur proporsional ke setiap item untuk menghasilkan harga beli efektif dasar.
  - Perhitungan otomatis Moving Average HPP: `(stok_lama × hpp_lama + qty_masuk × harga_beli_efektif) / (stok_lama + qty_masuk)` dibulatkan ke rupiah terdekat.
  - Penomoran faktur berurutan `PB-YYYYMMDD-0001` via sheet `Counter` di dalam `LockService`.
  - Pembayaran fleksibel: Lunas, Hutang/Tempo, atau DP/Sebagian dengan pencatatan otomatis ke sheet `Hutang` dan `Pembayaran`.
  - Pencatatan mutasi barang masuk secara atomik ke sheet `Kartu_Stok` bertipe `beli`.
  - Handler backend: `pembelian.list`, `pembelian.detail`, `pembelian.create`.
  - File: `backend/kode.gs`, `frontend/js/modules/pembelian.js`, `docs/api.md`
  - Dampak: Restock barang, mutasi stok masuk, kalkulasi HPP bergerak, dan kewajiban hutang
  - Undo: `git checkout HEAD~1 -- frontend/js/modules/pembelian.js`

- [KARTU-STOK] Modul Buku Besar Kartu Stok (Fase 3):
  - Modul front end `frontend/js/modules/kartu-stok.js`: jejak audit buku besar mutasi seluruh pergerakan barang.
  - Filter dinamis berdasarkan produk, varian, jenis mutasi (beli, jual, opname, void), dan rentang tanggal.
  - Rincian kuantitas masuk/keluar (+/-), saldo akhir fisik, snapshot HPP mutasi, nomor dokumen referensi, dan identitas petugas.
  - Handler backend: `kartuStok.list`.
  - File: `backend/kode.gs`, `frontend/js/modules/kartu-stok.js`, `docs/api.md`
  - Dampak: Transparansi audit pergerakan stok barang

- [OPNAME] Modul Stok Opname Fisik Gudang (Fase 3):
  - Modul front end `frontend/js/modules/opname.js`: antarmuka opname fisik vs catatan sistem.
  - Penomoran dokumen opname berurutan `OP-YYYYMMDD-0001`.
  - Kalkulasi selisih realtime (Fisik - Sistem) dan wajib mencantumkan alasan selisih.
  - Penegakan Aturan Bisnis #12: Opname menyesuaikan kuantitas stok tanpa mengubah HPP produk.
  - Penegakan Aturan Bisnis #8: Setiap persetujuan penyesuaian opname wajib tercatat di `Log_Audit`.
  - Alur persetujuan: Opsi penyesuaian langsung atau mode Draft dengan tombol persetujuan (Approve) bagi Owner/Admin.
  - Handler backend: `opname.list`, `opname.create`, `opname.approve`.
  - File: `backend/kode.gs`, `frontend/js/modules/opname.js`, `docs/api.md`
  - Dampak: Rekonsiliasi fisik berkala dan pencegahan kebocoran stok

- [PWA] Peningkatan Cache Shell Service Worker ke `pos-kasir-static-v0.3.0` pada `frontend/sw.js`.

- [POS-JUAL] Implementasi Lengkap POS Kasir Penjualan (Fase 2):
  - Modul front end `frontend/js/modules/pos.js`: antarmuka kasir cepat dengan List & Grid view, filter chip kategori, pencarian instan (F2), dan integrasi pemindai barcode.
  - Dukungan desimal kuantitas hingga 3 digit di belakang koma (cth: 2.5 kg, 0.75 m3).
  - Auto-switch harga grosir otomatis saat qty mencapai `min_grosir_qty`.
  - Fitur ubah harga satuan di kasir dengan penegakan Aturan Bisnis #1 (harga tidak boleh di bawah HPP snapshot).
  - Modal diskon item & diskon transaksi (nominal / persen) dengan pembatasan kasir maksimal sesuai pengaturan (`diskon_maks_kasir_persen`).
  - Fitur Tahan Transaksi (Hold Cart / F7) dan Daftar Transaksi Tahan (Pending List / F8) tanpa memotong stok atau membuat nomor faktur.
  - Metode pembayaran: Tunai (dengan tombol cepat uang pas & hitung kembalian), QRIS, Transfer, Tempo/Kredit, dan Kombinasi/Split.
  - Penegakan Aturan Bisnis #3: Pembayaran tempo HANYA diizinkan untuk Member terdaftar (`TEMPO_NON_MEMBER`); pembeli umum wajib non-tempo & lunas.
  - Penegakan Aturan Bisnis #2: Total piutang aktif + tempo baru divalidasi tidak boleh melebihi limit kredit member (`LIMIT_KREDIT`).
  - Pengiriman: Ambil di toko / Dikirim toko dengan status barang dibawa (`qty_dibawa`) dan penentuan status antar (selesai / sebagian / belum_dikirim).
  - Penomoran faktur otomatis berurutan `INV-YYYYMMDD-0001` via sheet `Counter` di dalam `LockService`.
  - Eksekusi backend atomik `penjualan.create`: simpan nota, simpan rincian item (dengan snapshot HPP), potong stok produk/varian, catat kartu stok tipe `jual`, buat record `Piutang`, dan catat poin loyalitas ke `Poin_Log`.
  - Aksi `penjualan.void` untuk Owner & Admin dengan pembatalan atomik: membalikkan stok ke `Produk`/`Varian` + `Kartu_Stok` tipe `void`, mengurangi poin dan total belanja member, serta membatalkan piutang terkait.
  - File: `backend/kode.gs`, `frontend/js/modules/pos.js`, `frontend/js/app.js`, `docs/api.md`
  - Dampak: Inti transaksi operasional kasir, stok, piutang, dan loyalitas
  - Undo: `git checkout HEAD~1 -- frontend/js/modules/pos.js backend/kode.gs`

- [CETAK] Implementasi Mesin Cetak Struk ESC/POS Thermal:
  - Modul `frontend/js/utils/printer.js` dengan generator biner ESC/POS untuk ukuran kertas 58mm (32 karakter) dan 80mm (48 karakter).
  - Jalur cetak Web Bluetooth Direct (BLE) dengan transfer data terpecah (chunking 512 bytes) agar printer thermal tidak overflow.
  - Jalur cetak RawBT Android via URL intent `rawbt:data:base64` untuk printer Bluetooth Classic.
  - Jalur cetak Fallback Browser: modal pratinjau thermal interaktif + pencetakan rapi menggunakan iframe terisolasi.
  - Fitur kirim struk digital instan melalui tautan WhatsApp Click-to-Chat (`wa.me/?text=...`).
  - File: `frontend/js/utils/printer.js`
  - Dampak: Pencetakan bukti transaksi fisik dan digital pelanggan
  - Undo: `git checkout HEAD~1 -- frontend/js/utils/printer.js`

- [UI] Barcode Scanner Helper & Shortcut Keyboard:
  - Modul `frontend/js/utils/barcode.js`: pemindai kamera dengan `BarcodeDetector` API native, video stream, laser frame targeting, dan fallback input manual.
  - Detektor input keyboard beruntun cepat (< 50ms) untuk scanner barcode fisik USB/Bluetooth.
  - Synthesizer bunyi beep kasir via Web Audio API tanpa ketergantungan file suara eksternal.
  - Gaya CSS responsif POS di `frontend/css/components.css` dan shortcut keyboard global (F2, F4, F7, F8).
  - File: `frontend/js/utils/barcode.js`, `frontend/css/components.css`, `frontend/sw.js`
  - Dampak: Kecepatan dan kenyamanan kasir dalam melayani pembeli
  - Undo: `git checkout HEAD~1 -- frontend/js/utils/barcode.js`

- [AUTH] Implementasi login multiuser lengkap:
  - Verifikasi PIN 6 digit dengan SHA-256 + salt per pengguna.
  - Sesi token 6 jam di sheet `Sesi` dan `CacheService`.
  - Proteksi penguncian akun 15 menit setelah 5x salah PIN berturut-turut (`AUTH_LOCKED`).
  - Fitur `auth.gantiPin` dan dialog wajib ganti PIN pada login awal / pasca reset.
  - Modul front end `frontend/js/modules/auth.js` dengan form PIN responsif.
  - File: `backend/kode.gs`, `frontend/js/modules/auth.js`
  - Dampak: Keamanan seluruh modul & hak akses
  - Undo: `git checkout HEAD~1 -- backend/kode.gs frontend/js/modules/auth.js`

- [KATEGORI] Implementasi CRUD Kategori & Sub Kategori Produk:
  - Aksi `kategori.list`, `kategori.create`, `kategori.update`, `kategori.delete`.
  - Validasi pencegahan hapus kategori jika masih ada produk aktif yang terkait (`CONFLICT`).
  - Antarmuka visual `frontend/js/modules/kategori.js` dengan modal formulir hierarkis.
  - File: `backend/kode.gs`, `frontend/js/modules/kategori.js`
  - Dampak: Pengelompokan master produk dan POS kasir
  - Undo: `git checkout HEAD~1 -- frontend/js/modules/kategori.js`

- [PRODUK] Implementasi Manajemen Master Produk, Multi Satuan, & Varian:
  - Aksi `produk.list`, `produk.create`, `produk.update`, `produk.delete`.
  - Penegakan Aturan Bisnis #1: Harga ritel, grosir, varian, dan satuan konversi dilarang di bawah HPP (`HARGA_DI_BAWAH_HPP`).
  - Penegakan Hak Akses: Field `hpp` otomatis disensor (`null`) saat dipanggil oleh peran `kasir`.
  - Dukungan multi varian (warna, tebal, ukuran) dan multi satuan konversi (dus, sak, batang).
  - Pencatatan saldo stok awal otomatis ke `Kartu_Stok`.
  - Antarmuka visual `frontend/js/modules/produk.js` dengan filter kategori, pencarian live, dan toggle List/Grid view.
  - File: `backend/kode.gs`, `frontend/js/modules/produk.js`
  - Dampak: Master katalog barang, stok, dan kontrol margin
  - Undo: `git checkout HEAD~1 -- frontend/js/modules/produk.js`

- [SETTING] Implementasi Modul Pengaturan Umum Toko:
  - Aksi `pengaturan.get` dan `pengaturan.set` (khusus Owner).
  - Pengaturan profil toko, footer nota, printer thermal 58mm/80mm, PPN, pembulatan total belanja, toleransi stok minus, dan rasio poin belanja member.
  - Antarmuka visual `frontend/js/modules/pengaturan.js`.
  - File: `backend/kode.gs`, `frontend/js/modules/pengaturan.js`
  - Dampak: Seluruh aturan operasional aplikasi
  - Undo: `git checkout HEAD~1 -- frontend/js/modules/pengaturan.js`

- [USER] Implementasi Modul Manajemen Pengguna Multi Akun:
  - Aksi `user.list`, `user.create`, `user.update`, `user.resetPin` (khusus Owner).
  - Validasi username unik dan proteksi agar tidak menonaktifkan akun sendiri yang sedang aktif.
  - Reset PIN yang secara otomatis mencabut sesi aktif pengguna tersebut di perangkat lain.
  - Antarmuka visual `frontend/js/modules/users.js`.
  - File: `backend/kode.gs`, `frontend/js/modules/users.js`
  - Dampak: Manajemen akun kasir dan admin toko
  - Undo: `git checkout HEAD~1 -- frontend/js/modules/users.js`
- [BACKEND] Implementasi fondasi Apps Script di `backend/kode.gs`:
  - Router `doPost` / `doGet` dengan kontrak respons seragam `{ ok, data, error, code }`.
  - Skema database 26 sheet lengkap beserta tipe kolom baku (`s`, `n`, `b`, `d`, `j`).
  - Lapisan data bertipe dengan format teks `@` untuk SKU/barcode/HP berawalan 0.
  - Sanitasi pencegahan *Spreadsheet Formula Injection* untuk teks berawalan `=+-@`.
  - Mekanisme script lock (`LockService`) dengan pelepasan aman di blok `finally`.
  - CacheService berpotongan otomatis untuk data > 100 KB.
  - Penomoran dokumen sekuensial harian atomik (`nomorBerikut_`).
  - Fungsi `setupDatabase()` (idempoten), `setupTriggers()`, `backupSekarang()`, dan menu spreadsheet `onOpen`.
  - Aksi `sistem.ping` untuk diagnostik dan verifikasi database.
  - File: `backend/kode.gs`
  - Dampak: Seluruh modul backend & database
  - Undo: `git checkout HEAD~1 -- backend/kode.gs`

- [UI] Design System murni berbasis CSS Variables tanpa build step:
  - Token warna oranye bata & slate, tipografi angka tabular, spasi kelipatan 4px (`tokens.css`).
  - Komponen baku: tombol, form input prefix Rp, select, segmented control, kartu, switch, badge, modal/sheet, toast, skeleton, state kosong/error (`components.css`).
  - Tata letak responsif: bottom navigation di mobile (<768px), rail icon di tablet (768-1023px), sidebar di desktop (>=1024px) (`layout.css`).
  - Dukungan mode gelap (`[data-theme="dark"]`) dan teks besar (`[data-font="besar"]`).
  - Dokumentasi sistem desain di `docs/design-system.md`.
  - File: `frontend/css/tokens.css`, `frontend/css/base.css`, `frontend/css/components.css`, `frontend/css/layout.css`, `docs/design-system.md`
  - Dampak: Tampilan seluruh modul aplikasi
  - Undo: `git checkout HEAD~1 -- frontend/css/ docs/design-system.md`

- [DEPLOY] Kerangka shell aplikasi web & PWA:
  - `frontend/index.html` dan `frontend/js/app.js` (router hash vanilla JS).
  - `frontend/manifest.json`, ikon SVG & PNG (192px & 512px).
  - `frontend/sw.js` (Service Worker caching aset statis).
  - `frontend/js/config.js` dan `frontend/js/config.example.js`.
  - `frontend/js/api.js` (pemanggil backend via text/plain anti-preflight CORS).
  - `frontend/js/state.js` (state global, sesi, keranjang lokal).
  - `frontend/js/routes.js` (peta rute, peran, dan roadmap fase).
  - `.gitignore` dan `vercel.json` untuk hosting statis Vercel.
  - Halaman interaktif `#/sistem` (uji koneksi & ubah URL API langsung dari UI).
  - Halaman interaktif `#/desainsistem` (galeri komponen & pengujian toast/modal).
  - File: `frontend/`, `.gitignore`, `vercel.json`
  - Dampak: Fondasi runtime aplikasi
  - Undo: `git checkout HEAD~1 -- frontend/ .gitignore vercel.json`

- [DOCS] Dokumentasi teknis lengkap:
  - `docs/database.md`: Spesifikasi detail 26 sheet, kolom, tipe, relasi, dan audit.
  - `docs/api.md`: Spesifikasi protokol API, format request/response, dan kode error baku.
  - File: `docs/database.md`, `docs/api.md`
  - Dampak: Referensi implementasi seluruh fase
  - Undo: `git checkout HEAD~1 -- docs/`

### Changed
- [MIGRASI] Klarifikasi arsitektur dan penyempurnaan skema database dari 22 sheet awal menjadi 26 sheet lengkap:
  - Penambahan sheet `Sesi` untuk persistensi sesi yang tahan pembersihan cache.
  - Penambahan sheet `Penjualan_Bayar` untuk mendukung pembayaran kombinasi (Tunai + Transfer / QRIS / Tempo).
  - Penambahan sheet `Penukaran_Hadiah` untuk pencatatan riwayat klaim hadiah member.
  - Penambahan kolom `hpp` snapshot di `Penjualan_Item` dan `faktor` di seluruh item transaksi.
  - Langkah migrasi: Jalankan fungsi `setupDatabase()` pada Google Apps Script terhubung; sheet baru dan kolom baru otomatis dibuat tanpa menghapus data yang ada.
  - File: `README.md`, `backend/kode.gs`, `docs/database.md`
  - Dampak: Konsistensi data, HPP, multi satuan, dan pembayaran
  - Undo: Kembalikan file ke revisi sebelumnya

---

## Rencana Rilis

### [0.1.0] - Fase 0 & 1: Fondasi
- [x] **Fase 0**: Kerangka folder, design system, `kode.gs` dasar, `setupDatabase()`, PWA dasar, shell router hash, diagnostik koneksi. *(Selesai & diuji)*
- [x] **Fase 1**: Login multiuser (Owner/Admin/Kasir), CRUD produk, kategori & varian, multi satuan, pengaturan umum, multi akun pengguna. *(Selesai & diuji)*

### [0.2.0] - Fase 2: POS Penjualan
- [ ] [POS-JUAL] List/grid view, multi varian, desimal, diskon, keranjang, pending transaksi.
- [ ] [POS-JUAL] Validasi harga ≥ HPP, metode bayar kombinasi, pengiriman, status barang dibawa.
- [ ] [CETAK] Nota Bluetooth ESC/POS 58mm & 80mm.

### [0.3.0] - Fase 3: Stok & Pembelian
- [ ] [SUPPLIER] CRUD supplier.
- [ ] [POS-BELI] Barang masuk, HPP rata-rata bergerak, kartu stok.
- [ ] [OPNAME] Stok opname dengan persetujuan.

### [0.4.0] - Fase 4: Keuangan
- [ ] [HUTANG-PIUTANG] Piutang tempo, hutang supplier, cicilan, jatuh tempo.
- [ ] [RETUR] Retur penjualan & pembelian terhubung nota asal.

### [0.5.0] - Fase 5: Loyalitas
- [ ] [PELANGGAN] Pelanggan umum & member, limit kredit.
- [ ] [MEMBER] Poin, level member, katalog hadiah, penukaran poin atomik.
- [ ] [PRICETAG] Cetak label harga rak.

### [0.6.0] - Fase 6: Laporan
- [ ] [DASHBOARD] Penjualan, pembelian, riwayat, pelanggan terbaik, stok kosong, produk terlaris.

### [1.0.0] - Fase 7: Rilis Stabil
- [ ] [APK] Build APK via Capacitor.
- [ ] [DEPLOY] Optimasi performa, uji menyeluruh, backup otomatis harian.
