# 🏗️ GAFFI DIGITAL — Mitra Kasir Toko Bangunan

> **GAFFI DIGITAL** — *Mitra Kasir Toko Bangunan*. Aplikasi kasir (POS) khusus toko bangunan dan material: penjualan multi-satuan, stok, hutang-piutang, RAB, laporan, dan cetak struk. Jalan di HP Android, PC, dan tablet, serta tetap bisa dipakai saat offline.

Aplikasi Point of Sale (POS) untuk toko bangunan: penjualan, pembelian, stok, membership, hutang-piutang, dan laporan dalam satu sistem. Berjalan di **Web** dan **Android (APK)** dengan tampilan ala aplikasi native, responsif, dan ramah mobile.

> **Status:** Produksi (Seluruh Modul Aktif + Modular GAS 11 File & `clasp` + Hybrid OTA APK) · **Versi:** 1.0.202 · **Versi skema DB:** 1 (38 sheet) · **Dokumen wajib dibaca agent:** `README.md` → `CHANGELOG.md` → `PROMPT_ANTIGRAVITY.md`

---

## 📑 Daftar Isi

1. [Tujuan](#1-tujuan)
2. [Keputusan Teknis Final](#2-keputusan-teknis-final)
3. [Arsitektur & Tech Stack](#3-arsitektur--tech-stack)
4. [Prinsip UI/UX](#4-prinsip-uiux)
5. [Peran & Hak Akses](#5-peran--hak-akses)
6. [Modul & Fitur](#6-modul--fitur)
7. [Aturan Bisnis](#7-aturan-bisnis)
8. [Struktur Database (Spreadsheet)](#8-struktur-database-spreadsheet)
9. [Kontrak API](#9-kontrak-api)
10. [Alur Kerja Sistem](#10-alur-kerja-sistem)
11. [Keamanan](#11-keamanan)
12. [Struktur Folder](#12-struktur-folder)
13. [Pedoman untuk AI Agent](#13-pedoman-untuk-ai-agent)
14. [Changelog, Backup, Undo/Redo](#14-changelog-backup-undoredo)
15. [Instalasi & Deploy](#15-instalasi--deploy)
16. [Definition of Done](#16-definition-of-done)
17. [Roadmap](#17-roadmap)
18. [Ide Inovasi](#18-ide-inovasi)
19. [Batasan yang Diketahui](#19-batasan-yang-diketahui)

---

## 1. Tujuan

- Mempercepat transaksi kasir toko bangunan (multi varian, desimal, ritel/grosir).
- Mengontrol stok, HPP, dan margin secara akurat.
- Mengelola pelanggan member, poin, serta penjualan tempo/kredit.
- Menyajikan laporan yang mudah dibaca pemilik toko.
- Mudah dikelola, dikembangkan, dirawat, dan direvisi secara terstruktur.

## 2. Keputusan Teknis Final

Keputusan ini **mengikat**. Agent tidak boleh mengubahnya tanpa persetujuan tertulis dari pemilik proyek. (Klarifikasi K1–K18 disetujui pemilik proyek pada 2026-11-12, lihat CHANGELOG.)

| Topik | Keputusan | Alasan |
|---|---|---|
| Framework front end | **Vanilla JavaScript (ES Modules) + HTML + CSS**, tanpa build step | Paling stabil untuk agent AI, deploy statis di Vercel, mudah dirawat |
| Styling | CSS murni dengan **CSS variables** (design system sendiri) | Konsisten, tanpa dependensi |
| PWA | Ya (`manifest.json` + service worker, cache aset statis saja) | Bisa dipasang di HP dan jadi dasar APK |
| APK Android | **Capacitor** membungkus build web (Fase 7) | Akses Bluetooth native (termasuk Bluetooth Classic) |
| Metode HPP | **Rata-rata bergerak (moving average)**, per **satuan dasar** | Sederhana dan stabil di Spreadsheet; FIFO tidak dipakai |
| Mata uang | Rupiah (IDR), **integer tanpa desimal** | Hindari galat floating point |
| Qty | Boleh desimal, maksimal **3 digit** di belakang koma | Mendukung meter/kg/liter |
| Pembulatan | `subtotal = Math.round(qty × harga)`; pembulatan total ke kelipatan Rp100 terdekat bisa diaktifkan di Pengaturan (default: mati) | Konsisten dan dapat ditelusuri |
| Urutan hitung | diskon item → subtotal → diskon transaksi → pajak (jika aktif) → pembulatan | Satu urutan baku di front end dan backend |
| Stok minus | **Tidak diizinkan** (bisa diaktifkan Owner di Pengaturan) | Cegah selisih stok |
| Pajak (PPN) | **Mati** secara default, bisa diaktifkan di Pengaturan (default 11%) | Sebagian besar toko tidak memakai |
| Poin | **1 poin per Rp10.000** dari total setelah diskon, dibulatkan ke bawah, × pengali level (dapat diubah di Pengaturan) | Sederhana |
| Level member | Reguler (1×), Silver (≥ Rp10 jt, 1,2×), Gold (≥ Rp50 jt, 1,5×), Platinum (≥ Rp100 jt, 2×) dari `total_belanja` bersih; ambang & pengali dapat diedit Owner di Pengaturan Umum | Memberi insentif |
| Tempo default | 30 hari; limit kredit per pelanggan (default 0 = harus diatur Owner/Admin dulu) | Aman secara default |
| Pelanggan umum | Transaksi tanpa pelanggan → `pelanggan_id` kosong | Tidak perlu record "Umum" |
| Pembayaran | Tunai, Transfer, QRIS, Tempo, atau **kombinasi**; rinciannya di sheet `Penjualan_Bayar` | Kombinasi bisa dilacak per metode |
| Pending transaksi | Disimpan **di server** (`Penjualan.status = pending`), **tidak menahan stok**, belum punya nomor nota; nomor diberikan saat final | Bisa dilanjutkan di perangkat lain, nomor nota tidak bolong |
| Offline | Di luar cakupan v1.0. Keranjang aktif disimpan di `localStorage` agar tidak hilang saat refresh | Validasi stok & nomor nota wajib di server |
| Sesi login | Token acak; yang disimpan hanya **hash token** di sheet `Sesi` + `CacheService` (cache sebagai percepatan); berlaku 6 jam, diperpanjang saat aktif | Tahan terhadap cache yang terhapus |
| Hash PIN | SHA-256 + salt per user (`Utilities.computeDigest`) | Tidak menyimpan teks polos |
| Kunci login | 5 kali gagal → kunci 15 menit; penghitung disimpan di sheet `Users` (`gagal_login`, `kunci_sampai`) | Tidak hilang saat cache dibersihkan |
| Akun Owner awal | `setupDatabase()` membuat user `owner` dengan **PIN acak 6 digit** yang ditampilkan sekali; wajib ganti PIN saat login pertama | Tidak ada PIN default yang di-hardcode |
| Printer | **ESC/POS** 58mm = 32 karakter, 80mm = 48 karakter. Jalur: (1) Web Bluetooth (printer BLE, Chrome Android), (2) aplikasi **RawBT** (printer Bluetooth Classic di Android), (3) cetak browser sebagai cadangan, (4) plugin Bluetooth Capacitor di APK | Banyak printer thermal murah hanya Bluetooth Classic |
| Format nomor | `INV-YYYYMMDD-0001` (jual), `PB-` (beli), `RT-` (retur), `OP-` (opname), `TK-` (tukar poin), `EXP-` (biaya), `DEP-` (deposit), `SHF-` (shift), `RAB-` (penawaran), `TRF-` (transfer stok), `RSK-` (barang rusak), `PGW-` (pegawai), `SLIP-` (gaji), `KBN-`/`KBB-` (kasbon/bayar bon); reset lewat sheet `Counter` | Mudah dilacak |
| Penyimpanan data | Tiap kolom punya tipe (`teks`, `angka`, `boolean`, `waktu`, `json`); kolom teks diformat teks (`@`) agar SKU/barcode/HP berawalan 0 tidak rusak; waktu disimpan sebagai teks `yyyy-MM-dd HH:mm:ss` (WIB) | Data tidak diubah otomatis oleh Spreadsheet |
| Daftar data | Aksi `*.list` memakai paginasi (`page`, `limit`, default 50, maks 200) | Spreadsheet & Apps Script lambat untuk data besar |
| Konfigurasi front end | `frontend/js/config.js` **di-commit**; hanya berisi URL Web App (bukan rahasia) | Deploy Vercel tanpa build step tetap berjalan |
| Zona waktu | `Asia/Jakarta` | Seragam |

## 3. Arsitektur & Tech Stack

| Lapisan | Teknologi |
|---|---|
| Editor / Dev | VS Code & Antigravity |
| Front end | Vanilla JS (ES Modules), push ke **GitHub** |
| Hosting | **Vercel** (auto-deploy branch `main`, output directory `frontend`) |
| Back end | **Google Apps Script** (11 modul murni di `backend/src/*.gs`, auto-deploy multi-file via `clasp`) |
| Database | **Google Spreadsheet** (satu sheet per entitas) |
| Platform | Web + Android APK (PWA → Capacitor) |

```
[Web / APK] ──HTTPS POST──► [Vercel: frontend] ──► [Apps Script Web App: backend/src/*.gs] ──► [Google Spreadsheet (38 Sheet)]
```

**Catatan teknis penting Apps Script:**
- Kirim request dengan `Content-Type: text/plain;charset=utf-8` (body JSON string) agar **tidak memicu CORS preflight**, yang tidak didukung Apps Script.
- Deploy Web App: *Execute as: Me*, *Who has access: Anyone*. Keamanan dijaga lewat token sesi, bukan lewat akses Google.
- Gunakan `LockService.getScriptLock()` pada semua operasi tulis.
- Gunakan operasi batch (`getValues`/`setValues`), bukan per-sel. Cache pembacaan berat dengan `CacheService` (maks 100 KB per key → data besar dipecah per potongan).
- Batas eksekusi ±6 menit per panggilan; kuota harian berlaku. Hindari loop panggilan berlebihan dari front end.

## 4. Prinsip UI/UX

- **Native-app feel**: bottom navigation di mobile, sidebar di desktop, transisi halus, tanpa reload halaman.
- **Responsif**: mobile-first (360px), tablet, desktop.
- **Konsisten**: satu design system (warna, tipografi, spasi, komponen) — lihat `docs/design-system.md`.
- **Ramah mobile**: target sentuh ≥ 44px, input angka memakai keypad numerik, tombol aksi utama mudah dijangkau ibu jari.
- **Cepat**: loading skeleton, cache aset statis, keranjang aktif tersimpan lokal (bukan antrean transaksi offline).
- **Aksesibel**: kontras jelas, label ringkas, pesan error mudah dipahami, mode gelap, opsi ukuran font besar.
- **Bahasa**: seluruh UI Bahasa Indonesia, format angka `1.234.567` dan tanggal `dd/mm/yyyy`.

## 5. Peran & Hak Akses

| Fitur | Owner | Admin | Kasir |
|---|:-:|:-:|:-:|
| Dashboard penjualan & pembelian | ✅ | ✅ | ❌ |
| Dashboard laba, HPP agregat, margin | ✅ | ❌ | ❌ |
| POS Penjualan | ✅ | ✅ | ✅ |
| Lihat HPP & margin per produk (Produk/POS) | ✅ | ✅ | ❌ |
| Produk & kategori (tambah/edit/hapus) | ✅ | ✅ | lihat saja |
| Price Tag | ✅ | ✅ | ❌ |
| Pelanggan (lihat, tambah) | ✅ | ✅ | ✅ |
| Pelanggan (edit limit kredit, tempo, hapus) | ✅ | ✅ | ❌ |
| Supplier | ✅ | ✅ | ❌ |
| POS Pembelian | ✅ | ✅ | ❌ |
| Kartu Stok | ✅ | ✅ | ❌ |
| Hutang & Piutang | ✅ | ✅ | lihat piutang saja |
| Stok Opname | ✅ | ✅ | ❌ |
| Retur | ✅ (langsung disetujui) | ✅ (langsung disetujui) | ajukan (perlu persetujuan) |
| Void transaksi hari yang sama | ✅ | ✅ | ❌ |
| Void transaksi hari sebelumnya | ✅ | ❌ | ❌ |
| Hadiah (kelola katalog) & Batal Penukaran | ✅ | ✅ | ❌ |
| Tukar poin pelanggan (cetak/WA bukti) | ✅ | ✅ | ✅ |
| Bonus / Koreksi Poin Manual | ✅ | ❌ | ❌ |
| Biaya Operasional (catat / hapus) | ✅ / ✅ | ✅ / ✅ | ✅ (catat) / ❌ |
| Shift Kasir (buka/tutup shift sendiri) | ✅ | ✅ | ✅ |
| Gudang (transfer stok & lapor rusak / setujui rusak) | ✅ / ✅ | ✅ / ✅ | ✅ / ❌ |
| Absensi Harian & Kasbon Pegawai (catat/bayar bon) | ✅ | ✅ | ✅ (absen hari ini & kasbon) |
| Rekap Absensi Bulanan & Batal Kasbon | ✅ | ✅ | ❌ |
| Data Master Pegawai, Penggajian, Bonus & Slip Gaji | ✅ | ❌ | ❌ |
| Tutup Buku Bulanan & Reset Go-Live | ✅ | ❌ | ❌ |
| Diskon di atas batas (`diskon_maks_kasir_persen`, default 10%) | ✅ | ✅ | ❌ |
| Multi akun pengguna | ✅ | ❌ | ❌ |
| Pengaturan umum, logo toko, backup & percantik sheet | ✅ | ❌ | ❌ |

> Hak akses **harus ditegakkan di backend**, bukan hanya disembunyikan di tampilan.

## 6. Modul & Fitur

### 6.1 Login Multiuser
Akun Owner / Admin / Kasir, username + PIN, sesi token, log login, kunci setelah gagal berulang, wajib ganti PIN pada login pertama/setelah reset.

### 6.2 Dashboard Laporan
Penjualan & Pembelian (harian/mingguan/bulanan), Riwayat Penjualan, Riwayat Pembelian, Pelanggan Terbaik, Stok Kosong/hampir habis, Produk Terlaris, filter rentang tanggal. Laba/HPP hanya untuk Owner.

### 6.3 POS Penjualan
- Tampilan produk **List view** dan **Grid view**, pencarian cepat + scan barcode (termasuk barcode satuan konversi).
- **Multi varian**, **multi satuan**, **desimal**, **diskon** (per item dan per transaksi, nominal atau persen).
- **Edit harga tidak boleh di bawah HPP** (dibandingkan per satuan jual: `hpp × faktor`).
- Menampilkan harga **HPP**, **ritel**, **grosir** (HPP hanya untuk role berizin).
- Keranjang belanja (tersimpan lokal) dan **pending transaksi** di server (simpan, lanjutkan, hapus).
- Jenis pembayaran: Tunai, Transfer, QRIS, Tempo/Kredit, atau kombinasi.
- Pengiriman: **Ambil di toko** / **Dikirim toko** (alamat + catatan).
- **Status bawa barang**: tandai item yang sudah dibawa dan yang belum; sisa menjadi daftar antar.
- **Tempo/Kredit hanya untuk member terdaftar.** Pembeli umum: Tunai/Transfer/QRIS (atau kombinasinya) dan wajib lunas.
- **Cetak nota** ESC/POS 58mm & 80mm (jalur cetak lihat bagian 2).

### 6.4 Produk
Buat, edit, hapus (soft delete), kategori & sub kategori, varian, satuan & konversi satuan (dengan barcode per satuan), harga ritel/grosir, HPP, stok minimum, barcode/SKU, foto.

#### 6.4.1 Tata Cara & Panduan Penggunaan Varian & Satuan Kemasan (Multi Satuan)

| Fitur | Varian Produk (Warna / Ukuran / Tebal) | Konversi Satuan Kemasan (Multi Satuan) |
| :--- | :--- | :--- |
| **Fungsi Utama** | Membedakan barang dengan spesifikasi/fisik berbeda | Menjual barang yang sama dalam kemasan grosir/dus/ikat/rol |
| **Pengelolaan Stok** | **Terpisah per varian**. Pengurangan stok hanya pada varian yang terjual | **Satu stok fisik induk** (satuan dasar). Jual kemasan memotong stok satuan dasar × faktor |
| **Barcode & SKU** | Tiap varian memiliki barcode dan SKU unik tersendiri | Tiap kemasan memiliki barcode kemasan tersendiri (misal barcode di kardus) |
| **Contoh Toko Bangunan** | Cat (Putih 5kg, Krem 5kg); Besi (8mm, 10mm); Pipa (Tebal C, Tebal D) | Pipa (1 Ikat = 25 Batang); Kabel (1 Rol = 50 Meter); Semen (1 Truk = 100 Sak) |
| **Di Kasir POS** | Kasir memilih varian saat memasukkan item ke keranjang | Kasir dapat beralih satuan eceran/kemasan langsung di keranjang via badge `[ BTG ▾ ]` |

**Langkah Setting Varian:**
1. Di formulir Tambah/Ubah Produk, buka tab **Varian & Satuan**.
2. Aktifkan sakelar *"Produk memiliki beberapa varian (Warna, Ukuran, Tebal)"*, lalu tekan tombol **"+ Varian"**.
3. Isi **Nama Varian** (contoh: `Putih 5kg`, `10mm`, `Tebal C`), **Harga Ritel**, dan **Stok Awal**. SKU dan Barcode boleh dikosongkan (otomatis digenerate sistem).

**Langkah Setting Satuan Kemasan:**
1. Pastikan **Satuan Dasar** di Tab 1 sudah diisi dengan benar (contoh: `BTG`, `MTR`, `SAK`, `PCS`, `KG`).
2. Di Tab **Varian & Satuan** bagian Konversi Satuan Kemasan, tekan tombol **"+ Satuan Kemasan"**.
3. Isi **Nama Kemasan** (contoh: `IKAT`, `DUS`, `ROL`, `TRUK`), **Isi / Faktor** (contoh: `25` untuk 1 ikat berisi 25 batang), dan **Harga per Kemasan (Rp)**.

**Di Kasir POS:**
Kasir dapat menjual eceran maupun kemasan secara fleksibel. Cukup klik badge satuan `[ BTG ▾ ]` pada keranjang belanja untuk beralih satuan dan harga serta subtotal langsung terhitung ulang seketika.

### 6.5 Price Tag Harga
Cetak label harga rak: pilih produk, ukuran label, jumlah salinan, pratinjau.

### 6.6 Pelanggan
Pelanggan umum dan member, riwayat transaksi, limit kredit, tempo hari, saldo piutang.

### 6.7 Royalti Membership & Poin
Level member otomatis (*Reguler / Silver / Gold / Platinum*, ambang belanja & pengali poin dapat diedit Owner di Pengaturan Umum), perolehan poin khusus belanja barang lunas (ongkir tidak dihitung poin; transaksi tempo/DP otomatis dihitung saat lunas), katalog hadiah, pencarian live member & validasi real-time penukaran poin (`Penukaran_Hadiah`), cetak thermal 58/80mm & kirim WA bukti tukar poin, riwayat penukaran lengkap (nama hadiah, qty, batal penukaran atomik Owner/Admin), serta Bonus/Koreksi Poin manual (khusus Owner).

### 6.8 Supplier
Data supplier, riwayat pembelian, saldo hutang, serta **Asisten Restock PO WhatsApp** langsung ke nomor supplier untuk barang stok habis/menipis.

### 6.9 POS Pembelian
Input barang masuk (dengan satuan, konversi, diskon item, ongkir/biaya bongkar, serta distribusi lokasi **Toko / Gudang**), update stok, hitung ulang HPP (rata-rata bergerak), pembayaran tunai atau hutang, plus *Quick-Add Supplier* langsung di layar transaksi.

### 6.10 Hutang, Piutang, & Saldo Titipan (Deposit)
Piutang pelanggan tempo dan hutang ke supplier: cicilan, jatuh tempo, pengingat H-3 / lewat tempo + tagih via WhatsApp, serta **Saldo Titipan / Deposit Pelanggan** (`Deposit_Log`) yang bisa dipakai bayar di POS tanpa double-count arus kas.

### 6.11 Stok Opname & Multi-Lokasi Gudang (`#/gudang`)
Hitung fisik vs sistem per lokasi (**Toko** / **Gudang**), transfer stok antar lokasi (`Mutasi_Lokasi`), pelaporan & klaim **Barang Rusak / Susut** (`Barang_Rusak` dengan foto bukti & integrasi Laba Rugi).

### 6.12 Retur Penjualan & Pembelian
Retur terhubung ke nota asal (per item); efek ke stok lokasi, kas, poin, dan piutang/hutang. Retur dari Kasir berstatus `diajukan` dan baru berefek setelah disetujui Owner/Admin.

### 6.13 Multi Akun Pengguna
Tambah/nonaktifkan user, atur role, reset PIN (memaksa ganti PIN), paksa logout.

### 6.14 Pengaturan Umum, Logo Kustom, Backup, & Go-Live
Profil & **Upload Logo Toko Kustom** (tampil di Login, Sidebar, Faktur A5, Surat Jalan, RAB, Katalog PDF, Evaluasi Bulanan, & Slip Gaji), footer nota, ukuran kertas & jalur cetak (Direct USB PC Bridge, RawBT Android, Web Bluetooth, Browser), aturan poin & editor **Level Member**, pajak, pembulatan, stok minus, batas diskon kasir, wajib buka shift, backup 1-klik JSON/Excel 38 tabel, **Percantik & Sinkronkan 38 Sheet Spreadsheet**, dan **Wizard Persiapan Go-Live (Reset Data Simulasi)** dengan 3 lapis pengaman + auto-backup Drive.

### 6.15 Biaya Operasional, Shift Kasir, & Tutup Buku Bulanan
- **Biaya Operasional (`#/biaya`)**: pencatatan kas keluar dari *Kas Laci Kasir*, *Kas Utama Toko*, atau *Transfer Bank* yang terintegrasi ke Shift Kasir, Arus Kas, & Laba Rugi.
- **Shift Kasir (`X/Z-Report`)**: buka shift dengan modal awal, hitung kas fisik laci otomatis (termasuk tunai, piutang tunai, deposit, kasbon laci, biaya kasir, & refund), selisih wajib catatan, cetak struk & kirim rekap WA 1-klik ke Owner.
- **Tutup Harian & Tutup Buku Bulanan (`Tutup_Buku`)**: penguncian periode (*Period Lock*), evaluasi performa + 9 tab grafik visual Pure SVG, ekspor Evaluasi PDF A4 & CSV/Excel.

### 6.16 Pengiriman (Surat Jalan) & Penawaran Harga / RAB
Antrean pengiriman bertahap (`belum_dikirim` → `sebagian` → `selesai`), cetak Surat Jalan A5, serta buat **Penawaran Harga / RAB (`RAB-...`)** tanpa memotong stok dengan konversi 1-klik menjadi nota POS.

### 6.17 Etalase Katalog Online Publik (`/katalog`)
Halaman etalase publik ringan tanpa login (`katalog.publik`, HPP & stok internal 100% tersembunyi), pencarian cepat, filter kategori/varian/satuan, harga grosir otomatis, dan keranjang order 1-klik ke WhatsApp Toko.

### 6.18 Absensi Pegawai, Kasbon Pegawai, & Penggajian (`#/pegawai`)
- **Absensi Harian & Rekap Bulanan**: Check-In/Check-Out real-time WIB (dukungan PIN absen pribadi), deteksi keterlambatan & lembur otomatis, koreksi manual (Hadir, 1/2 Hari, Izin, Sakit, Alpha), detail kalender harian, & ekspor CSV.
- **Kasbon Pegawai & Pembayaran Bon (Opsi B)**: pencatatan kasbon bebas nominal oleh Owner/Admin/Kasir (`KBN-...`), integrasi otomatis ke **Laci Shift Kasir** & **Laporan Arus Kas**, cetak/WA bukti kasbon, pembayaran cicilan langsung (`KBB-...`) maupun **Potong Otomatis saat Buat Slip Gaji**, dan pemulihan saldo otomatis jika dibatalkan.
- **Penggajian, Bonus, & Slip Gaji (Owner)**: perhitungan otomatis dari absensi (*Harian / Mingguan / Bulanan*), bonus & potongan dinamis, integrasi otomatis ke *Biaya Operasional* & *Laba Rugi* bebas double-count, serta cetak Slip Gaji 3 format (PDF A5 Formal, Thermal 58/80mm, & WhatsApp).

## 7. Aturan Bisnis

1. Harga jual **tidak boleh < HPP** (validasi di front end **dan** backend). Berlaku untuk harga per item setelah diskon item, dan total setelah diskon transaksi tidak boleh di bawah total HPP transaksi.
2. Tempo/kredit **hanya member**; total piutang aktif + sisa tempo transaksi baru tidak boleh melebihi limit kredit. Tempo boleh sebagian (DP + sisa tempo).
3. Pembeli umum (tanpa pelanggan/tipe umum): Tunai/Transfer/QRIS atau kombinasinya, wajib lunas. Member boleh semua metode.
4. Transaksi final tidak diedit langsung; koreksi lewat **retur / void + alasan wajib**.
5. Setiap perubahan stok tercatat di `Kartu_Stok` (siapa, kapan, kenapa, qty dalam satuan dasar, saldo, HPP).
6. Hapus data = **soft delete** (`deleted = TRUE`).
7. **Poin hanya dari transaksi lunas**: tunai/non-tempo saat final; tempo saat piutangnya lunas. Retur dan void mengurangi poin terkait (saldo poin minimum 0, kekurangannya dicatat di `Log_Audit`).
8. Aksi sensitif (diskon di atas `audit_diskon_persen`, void, opname, ubah harga/HPP, ubah role, reset PIN, ubah pengaturan, login gagal) masuk `Log_Audit`.
9. Pengiriman parsial: `qty_dibawa` per item menentukan sisa antar; nota menampilkan sisa.
10. HPP dihitung ulang saat pembelian (per satuan dasar): `hpp_baru = (stok_lama × hpp_lama + qty_masuk × harga_beli_efektif) / (stok_lama + qty_masuk)`, dibulatkan ke rupiah. Jika `stok_lama ≤ 0` maka `hpp_baru = harga_beli_efektif`. Diskon faktur pembelian dialokasikan proporsional ke item untuk `harga_beli_efektif`.
11. `Penjualan_Item.hpp` menyimpan **HPP per satuan jual saat transaksi** (snapshot) agar laba historis tidak berubah.
12. Retur penjualan mengembalikan stok dan menghitung ulang HPP memakai HPP snapshot item asal (rumus aturan 10). Retur pembelian mengurangi stok pada HPP berjalan (HPP tidak berubah). Opname tidak mengubah HPP.
13. Void hanya untuk transaksi hari yang sama (Owner/Admin) atau kapan saja oleh Owner; efeknya membalik stok, kas, poin, piutang. Transaksi yang sudah punya retur atau pembayaran piutang tidak boleh di-void (gunakan retur).
14. Penukaran poin mengurangi poin dan stok hadiah secara atomik; poin tidak boleh negatif.
15. Diskon oleh Kasir dibatasi `diskon_maks_kasir_persen` dari subtotal (default 10%); di atas itu ditolak backend dengan kode `FORBIDDEN`.
16. `total_belanja` pelanggan bertambah saat transaksi final (bukan pending) dan berkurang saat retur/void; level dihitung ulang dari nilai ini.
17. Produk bervarian: stok, HPP, dan harga dikelola per varian; `Produk.stok` = jumlah stok varian (dihitung backend, hanya untuk tampilan).
18. Pending tidak menahan stok; stok divalidasi ulang saat transaksi difinalkan.

## 8. Struktur Database (Spreadsheet)

**Kolom umum di SEMUA sheet:** `id` (UUID, kolom pertama) dan di akhir: `created_at`, `updated_at`, `created_by`, `deleted` (TRUE/FALSE). Baris pertama = header, tidak boleh diubah urutannya tanpa migrasi tercatat di CHANGELOG. Detail tipe tiap kolom ada di `docs/database.md` dan konstanta `SKEMA` di `backend/src/00_konfig_skema_router.gs` (sumber kebenaran teknis).

Total **38 sheet** (sumber kebenaran teknis: `SKEMA` di `backend/src/00_konfig_skema_router.gs`):

| Sheet | Kolom khusus |
|---|---|
| `Users` | username, nama, role, pin_hash, salt, aktif, wajib_ganti_pin, gagal_login, kunci_sampai, last_login |
| `Sesi` | user_id, token_hash, kedaluwarsa, terakhir_aktif, perangkat |
| `Kategori` | nama, parent_id, urutan |
| `Produk` | sku, barcode, nama, kategori_id, satuan_dasar, hpp, harga_ritel, harga_grosir, min_grosir_qty, stok, stok_min, punya_varian, foto_url, aktif, stok_toko, stok_gudang |
| `Varian` | produk_id, nama_varian, sku, barcode, hpp, harga_ritel, harga_grosir, stok, stok_min, aktif, stok_toko, stok_gudang |
| `Satuan_Konversi` | produk_id, satuan, faktor, barcode, harga_ritel, harga_grosir |
| `Pelanggan` | kode, nama, hp, alamat, tipe (umum/member), level, limit_kredit, tempo_hari, poin, total_belanja, aktif, saldo_deposit |
| `Supplier` | nama, kontak, hp, alamat, catatan, aktif |
| `Penjualan` | no_nota, tanggal, kasir_id, pelanggan_id, subtotal, diskon_tipe, diskon_nilai, diskon, pajak, pembulatan, total, bayar, kembalian, metode_bayar, status_bayar, pengiriman, alamat_kirim, status_antar, catatan, status (pending/final/void), void_alasan, void_oleh, void_at, poin_didapat, ongkir |
| `Penjualan_Item` | penjualan_id, produk_id, varian_id, nama, satuan, faktor, qty, qty_dasar, qty_dibawa, tipe_harga, harga_asli, harga, hpp, diskon_tipe, diskon_nilai, diskon, subtotal, lokasi_stok |
| `Penjualan_Bayar` | penjualan_id, metode (tunai/transfer/qris/tempo/deposit), jumlah, referensi |
| `Pembelian` | no_faktur, no_faktur_supplier, tanggal, supplier_id, subtotal, diskon, total, bayar, status_bayar, jatuh_tempo, catatan, status, diskon_item, ongkir, biaya_bongkar, biaya_masuk_hutang, metode_alokasi_biaya |
| `Pembelian_Item` | pembelian_id, produk_id, varian_id, nama, satuan, faktor, qty, qty_dasar, harga_beli, subtotal, diskon_persen, diskon_item, lokasi_masuk, qty_toko, qty_gudang |
| `Piutang` | penjualan_id, pelanggan_id, total, terbayar, sisa, jatuh_tempo, status (belum/sebagian/lunas) |
| `Hutang` | pembelian_id, supplier_id, total, terbayar, sisa, jatuh_tempo, status |
| `Pembayaran` | tipe (piutang/hutang), ref_id, jumlah, metode, tanggal, catatan |
| `Poin_Log` | pelanggan_id, jumlah (+/−), jenis (dapat/tukar/retur/void/koreksi), ref_id, saldo |
| `Deposit_Log` | no_bukti, pelanggan_id, jenis (masuk/pakai/tarik/retur/void), metode, jumlah, saldo, ref_id, catatan |
| `Hadiah` | nama, deskripsi, poin_dibutuhkan, stok, aktif |
| `Penukaran_Hadiah` | no_tukar, pelanggan_id, hadiah_id, qty, poin, catatan |
| `Kartu_Stok` | produk_id, varian_id, tipe (jual/beli/retur_jual/retur_beli/opname/void/koreksi/transfer/rusak), qty (+/−, satuan dasar), saldo, hpp, ref_id, user_id, keterangan, lokasi, saldo_toko, saldo_gudang |
| `Opname` | no_opname, tanggal, produk_id, varian_id, qty_sistem, qty_fisik, selisih, alasan, status (draft/disetujui/ditolak), disetujui_oleh, disetujui_at, lokasi |
| `Retur` | no_retur, tipe (jual/beli), ref_id, pihak_id, tanggal, total, metode_refund, alasan, status (diajukan/disetujui/ditolak), disetujui_oleh, disetujui_at, lokasi |
| `Retur_Item` | retur_id, ref_item_id, produk_id, varian_id, nama, satuan, faktor, qty, qty_dasar, harga, hpp, subtotal |
| `Biaya` | no_transaksi, tanggal, kategori, nominal, keterangan, sumber_dana, shift_id, user_id, user_nama, bukti_url, status |
| `Shift_Kasir` | no_shift, kasir_id, kasir_nama, waktu_buka, waktu_tutup, status, modal_awal, total_transaksi, total_penjualan, total_tunai, total_transfer, total_tempo, total_deposit_pakai, total_diskon, total_piutang_tunai, total_deposit_tunai, total_tarik_deposit_tunai, total_refund_tunai, total_biaya_kasir, kas_sistem, kas_fisik, selisih, catatan_buka, catatan_tutup, ditutup_oleh, ditutup_oleh_nama, total_kasbon_keluar, total_kasbon_masuk |
| `Penawaran` | no_penawaran, tanggal, berlaku_sampai, kasir_id, kasir_nama, pelanggan_id, pelanggan_nama, pelanggan_hp, alamat_kirim, judul_proyek, subtotal, diskon_tipe, diskon_nilai, diskon, ongkir, total, pengiriman, catatan, items_json, status, penjualan_id, no_nota_konversi |
| `Tutup_Buku` | periode, tipe, status, waktu_tutup, ditutup_oleh, ditutup_oleh_nama, omset_kotor, total_diskon, omset_bersih, total_hpp, laba_kotor, total_biaya, laba_bersih, margin_persen, total_transaksi, total_pembelian, arus_kas_masuk, arus_kas_keluar, arus_kas_bersih, saldo_piutang, saldo_hutang, valuasi_stok, selisih_shift, setoran_owner, sisa_modal_besok, catatan, snapshot_json |
| `Mutasi_Lokasi` | no_mutasi, tanggal, arah, asal, tujuan, pembawa, catatan, total_item, total_qty_dasar, items_json, status, void_alasan, void_oleh, void_at |
| `Barang_Rusak` | no_rusak, tanggal, produk_id, varian_id, nama, satuan, faktor, qty, qty_dasar, lokasi, kategori_rusak, tindak_lanjut, hpp, nilai_kerugian, foto_url, keterangan, status, pelapor_id, pelapor_nama, disetujui_oleh, disetujui_at, klaim_status, klaim_at, klaim_catatan |
| `Pegawai` | kode, nama, jabatan, hp, alamat, user_id, pin_hash, salt, skema_gaji, gaji_pokok, uang_makan, tarif_lembur, jam_masuk_std, jam_pulang_std, toleransi_telat, tanggal_masuk, aktif, catatan |
| `Absensi_Pegawai` | pegawai_id, pegawai_nama, tanggal, jam_masuk, jam_pulang, status, terlambat_menit, durasi_menit, lembur_jam, catatan, dicatat_oleh |
| `Penggajian_Pegawai` | no_slip, pegawai_id, pegawai_nama, jabatan, skema_gaji, periode_tipe, periode_label, tgl_mulai, tgl_selesai, hari_hadir, hari_setengah, hari_terlambat, total_telat_menit, hari_izin, hari_sakit, hari_alpha, total_lembur_jam, gaji_pokok, uang_makan, lembur_nominal, bonus_total, bonus_json, potongan_total, potongan_json, total_kotor, total_bersih, status_bayar, tanggal_bayar, sumber_dana, biaya_id, biaya_no, catatan, kasbon_potong_total, kasbon_potong_json |
| `Kasbon_Pegawai` | no_kasbon, pegawai_id, pegawai_nama, jabatan, tanggal, jumlah, terbayar, sisa, status, sumber_dana, shift_id, jatuh_tempo, keterangan, dicatat_oleh, user_id |
| `Kasbon_Bayar` | no_bayar, kasbon_id, no_kasbon, pegawai_id, pegawai_nama, tanggal, jumlah, metode, tujuan_kas, shift_id, ref_slip_id, ref_no_slip, catatan, dicatat_oleh, user_id |
| `Pengaturan` | key, value (JSON) |
| `Log_Audit` | user_id, aksi, modul, ref_id, detail_json |
| `Counter` | key (mis. INV-20261130), nilai |

## 9. Kontrak API

**Request** (semua via `POST`, body JSON string, header `Content-Type: text/plain;charset=utf-8`):

```json
{ "action": "modul.aksi", "token": "…", "payload": { } }
```

**Respons seragam:**

```json
{ "ok": true, "data": { }, "error": null, "code": null }
{ "ok": false, "data": null, "error": "Pesan ramah pengguna", "code": "KODE_ERROR" }
```

**Kode error baku:** `AUTH_REQUIRED`, `AUTH_INVALID`, `AUTH_LOCKED`, `FORBIDDEN`, `VALIDATION`, `NOT_FOUND`, `STOK_KURANG`, `HARGA_DI_BAWAH_HPP`, `LIMIT_KREDIT`, `TEMPO_NON_MEMBER`, `POIN_KURANG`, `CONFLICT`, `SERVER`.

**Penamaan aksi:** `sistem.ping`, `auth.login`, `auth.logout`, `auth.me`, `auth.gantiPin`, `produk.list`, `produk.create`, `produk.update`, `produk.delete`, `penjualan.create`, `penjualan.pending.save`, `penjualan.void`, `pembelian.create`, `piutang.bayar`, `hutang.bayar`, `opname.create`, `opname.approve`, `retur.create`, `retur.approve`, `member.tukarPoin`, `laporan.dashboard`, `pengaturan.get`, `pengaturan.set`, dan seterusnya mengikuti pola `modul.aksi`.

**Paginasi** untuk semua aksi daftar: payload `{ page, limit, q, ... }`, respons `data: { items, total, page, limit }`.

Dokumentasi lengkap tiap aksi wajib ditulis di `docs/api.md` saat modul dibuat.

## 10. Alur Kerja Sistem

**Penjualan**
```
Login → pilih produk/varian/satuan → keranjang → diskon/edit harga (≥ HPP)
→ pilih pelanggan → metode bayar & pengiriman → konfirmasi
→ backend (dalam satu Lock): validasi semua → nomor nota → simpan nota + item + bayar
→ kurangi stok + Kartu_Stok → poin (bila lunas) → Piutang (bila tempo) → Log_Audit → cetak nota
```

**Pembelian**
```
Pilih supplier → input barang, satuan & harga beli → simpan
→ tambah stok → hitung ulang HPP → Kartu_Stok → catat Hutang bila belum lunas
```

**Retur**
```
Cari nota asal → pilih item (≤ qty yang belum diretur) → alasan
→ (Kasir: diajukan → disetujui Owner/Admin) → sesuaikan stok, kas, poin, piutang/hutang → Log_Audit
```

## 11. Keamanan

- Jangan simpan PIN teks polos; gunakan hash + salt. Token sesi disimpan sebagai hash.
- Semua aksi divalidasi **token + role** di backend.
- Validasi dan sanitasi seluruh input. Nilai **teks** berawalan `=`, `+`, `-`, `@` diberi awalan apostrof (`'`) saat ditulis ke Spreadsheet (cegah formula injection) — **tidak ditolak**, sehingga nomor HP `+62…` tetap valid. Kolom angka divalidasi sebagai angka.
- Spreadsheet database **tidak dibagikan** ke publik; hanya akun pemilik.
- URL Web App bukan rahasia (terlihat oleh siapa pun yang membuka aplikasi) sehingga boleh ada di `frontend/js/config.js`. **Tidak ada** rahasia/kredensial lain di front end atau repo.
- Batasi percobaan login; catat kegagalan ke `Log_Audit`.
- Front end selalu meng-escape data sebelum ditampilkan sebagai HTML (cegah XSS).

## 12. Struktur Folder

Root repositori = folder proyek ini.

```
./
├── README.md
├── CHANGELOG.md
├── PROMPT_ANTIGRAVITY.md
├── .gitignore
├── vercel.json
├── docs/
│   ├── database.md
│   ├── api.md
│   └── design-system.md
├── frontend/
│   ├── index.html
│   ├── katalog.html        # Etalase Katalog Online Publik (/katalog)
│   ├── manifest.json
│   ├── version.json        # Manifest versi live Auto-Update OTA
│   ├── sw.js
│   ├── css/ (tokens.css, base.css, components.css, layout.css, katalog-publik.css)
│   ├── js/
│   │   ├── config.js       # URL Web App (di-commit, bukan rahasia)
│   │   ├── app.js          # bootstrap, router hash, & OTA updater
│   │   ├── routes.js       # daftar rute, menu, role, fase
│   │   ├── api.js          # pemanggil backend + SWR cache persisten
│   │   ├── state.js        # state global + penyimpanan lokal
│   │   ├── katalog-publik.js
│   │   ├── modules/        # 20 modul fitur (auth, pos, produk, pembelian, gudang, biaya, pegawai, loyalti, laporan, dst.)
│   │   └── utils/          # format, dom, ui, charts, printer, barcode, native, offline-queue, restock-assistant, dst.
│   ├── download/           # poskasirtoko.apk & POS-Kasir-USB-Bridge.bat
│   └── assets/ (icons/)
├── backend/
│   └── src/                # 11 modul Google Apps Script (00_... s/d 10_...) + appsscript.json via clasp
├── android/                # Proyek Capacitor Android (Hybrid OTA + PrintManager/FileProvider/WA bridge)
├── scripts/                # check-gas.js, release.js
├── tests/                  # 18 skrip uji & audit otomatis (termasuk 32 skenario test_debug_final.js)
└── tools/pos-usb-bridge/   # Bridge Direct USB Thermal Printer Windows
```

Backup data tidak disimpan di repo; backup ada di Google Drive (lihat bagian 14).

## 13. Pedoman untuk AI Agent

1. **Jangan asal mengerjakan.** Satu fase/modul dalam satu waktu.
2. **Analisis sebab-akibat dulu**, baru kode.
3. **Baca README & CHANGELOG** sebelum memulai; keduanya sumber kebenaran.
4. **Konsisten** dengan design system, penamaan, struktur folder, dan keputusan teknis final.
5. **Jangan merusak fitur lain**: cek dampak ke stok, kas, poin, piutang.
6. **Lakukan debugging** dan uji manual sebelum menyatakan selesai.
7. **Catat setiap perubahan** di `CHANGELOG.md`.
8. **Beri ide inovatif** dan berkreasi maksimal, ditandai **[USULAN]**; jangan ubah aturan bisnis tanpa persetujuan.
9. **Presisi dan akurat**: bila ragu atau data kurang, tanyakan; jangan menebak.
10. **Jangan hardcode** rahasia.
11. Perubahan kolom wajib dilakukan serentak di `SKEMA` (`backend/src/00_konfig_skema_router.gs`), `docs/database.md`, README bagian 8, dan CHANGELOG **[MIGRASI]**.

## 14. Changelog, Backup, Undo/Redo

- **Git**: commit kecil dan bermakna, satu fitur satu branch, merge ke `main` setelah diuji.
- Format commit: `feat(pos): …`, `fix(stok): …`, `refactor:`, `docs:`, `chore:`.
- **Tag rilis** di Git setiap versi (`v1.0.202`) agar mudah rollback.
- **`CHANGELOG.md`** wajib diperbarui pada setiap perubahan.
- **Backup data**: trigger Apps Script harian (jendela 23:00–24:00 WIB, sesuai perilaku trigger Apps Script) menyalin Spreadsheet ke folder Drive `Backup POS`, simpan 30 salinan terakhir; fungsi `setupTriggers()` dan `backupSekarang()` tersedia di `backend/src/09_setup_trigger_beautifier.gs`.
- **Rollback**: Vercel → redeploy deployment sebelumnya; Apps Script → pilih versi deployment lama; data → pulihkan dari salinan backup.
- **Migrasi skema**: setiap perubahan kolom dicatat di CHANGELOG (kategori `Changed`, label **[MIGRASI]**) dan `docs/database.md`; `setupDatabase()` aman dijalankan ulang dan akan menambahkan sheet/kolom yang belum ada tanpa menghapus data.

## 15. Instalasi & Deploy

1. **Buat repo GitHub** dan push isi folder ini.
2. **Buat Spreadsheet** kosong (mis. "DB POS Toko Bangunan") → *Extensions › Apps Script*.
3. Sinkronkan ke-11 modul di `backend/src/*.gs` beserta `appsscript.json` menggunakan `clasp push` (atau `npm run gas:deploy`). Di *Project Settings* pastikan zona waktu `Asia/Jakarta`.
4. Pilih fungsi `setupDatabase` → *Run* → izinkan akses. **Catat PIN Owner** yang muncul (dialog di Spreadsheet & *Execution log*). Lalu jalankan `setupTriggers`.
5. **Deploy** → *New deployment* → *Web app* → Execute as *Me*, Access *Anyone* → salin URL (`…/exec`).
6. Isi `API_URL` di `frontend/js/config.js` dengan URL tersebut, commit & push.
7. Hubungkan repo ke **Vercel** (Framework: *Other*, Build command: kosong, Output directory: `frontend`) lalu deploy.
8. Buka URL Vercel → menu **Sistem** → *Cek Koneksi* harus berstatus terhubung (`38 Sheet`). Login dengan akun `owner` dan **segera ganti PIN**.
9. **Printer Bluetooth / Direct USB PC**: pasangkan printer 58/80mm, pilih jalur cetak di **Pengaturan**, atau jalankan `tools/pos-usb-bridge/` untuk cetak Direct USB tanpa dialog di PC.
10. **APK Android (Hybrid OTA)**: dijalankan otomatis via `npm run release`, membangun `frontend/download/poskasirtoko.apk` siap unduh langsung dari aplikasi.

> Setiap kali file di `backend/src/*.gs` diubah: jalankan `npx @google/clasp push --force` lalu `npx @google/clasp deploy -i <DEPLOYMENT_ID> -d "<deskripsi>"` (atau *Deploy › Manage deployments › Edit › Version: New version*) agar URL tetap sama dan perubahan aktif.

## 16. Definition of Done

Sebuah modul dianggap selesai jika:
- [ ] Sesuai README (aturan bisnis & hak akses) dan keputusan teknis final.
- [ ] Validasi di front end **dan** backend.
- [ ] Efek ke stok/kas/poin/piutang benar dan tercatat di `Kartu_Stok` / `Log_Audit`.
- [ ] Tampil baik di layar 360px, tablet, dan desktop.
- [ ] Penanganan error dan state kosong/loading tersedia.
- [ ] Daftar uji manual dijalankan dan hasilnya dicatat.
- [ ] `docs/api.md` dan `docs/database.md` diperbarui.
- [ ] `CHANGELOG.md` diperbarui.

## 17. Roadmap

- [x] **Fase 0 – Persiapan**: kerangka folder, design system, GAS dasar, `setupDatabase()`, PWA dasar *(Selesai)*
- [x] **Fase 1 – Fondasi**: login multiuser, produk, kategori, varian, pengaturan, multi akun *(Selesai & diuji)*
- [x] **Fase 2 – POS Penjualan**: kasir, pending transaksi, nota Bluetooth/Thermal/WA *(Selesai & diuji)*
- [x] **Fase 3 – Stok & Pembelian**: supplier, POS pembelian, kartu stok, stok opname, multi-gudang & barang rusak *(Selesai & diuji)*
- [x] **Fase 4 – Keuangan**: hutang & piutang, retur, biaya operasional, shift kasir, tutup buku harian/bulanan & laporan lengkap *(Selesai & diuji)*
- [x] **Fase 5 – Loyalitas & Katalog**: pelanggan, deposit, membership level kustom, poin & hadiah + cetak bukti/batal/bonus, price tag, katalog publik `/katalog` *(Selesai & diuji)*
- [x] **Fase 6 – Operasional & SDM**: pengiriman/surat jalan, penawaran/RAB, pegawai, absensi harian, kasbon pegawai + potong otomatis slip gaji *(Selesai & diuji)*
- [x] **Fase 7 – Finalisasi & Modularisasi**: APK Hybrid OTA Capacitor, modularisasi 11 file GAS via `clasp`, 38 sheet Spreadsheet, bridge Direct USB PC, backup otomatis, & 32 skenario audit otomatis *(Selesai & Dirilis v1.0.202)*

## 18. Ide Inovasi

- Mode **offline-first** dengan sinkronisasi otomatis (pasca v1.0).
- **Kalkulator kebutuhan material** (luas dinding → semen/bata/cat).
- Kirim nota via **WhatsApp** (tautan/PDF).
- **Pengingat piutang** otomatis.
- **Scan barcode** lewat kamera HP.
- **Notifikasi stok minimum** untuk Owner.
- **Rekomendasi restock** dari produk terlaris.
- Dashboard **laba rugi** dan margin per produk.
- Mode **tutup kasir** (rekap kas harian & selisih); sampai ada, kas dihitung dari `Penjualan_Bayar` + `Pembayaran` + refund retur.
- **Arsip tahunan** sheet besar (`Kartu_Stok`, `Log_Audit`, `Penjualan_Item`) ke Spreadsheet arsip.

## 19. Batasan yang Diketahui

- Web Bluetooth hanya mendukung printer **BLE** dan hanya di Chrome/Edge (Android/desktop), tidak di iOS. Printer Bluetooth Classic di web memakai aplikasi RawBT atau cetak browser.
- Apps Script: ±6 menit per eksekusi, kuota harian, latensi 1–3 detik per panggilan. Gunakan cache dan batch.
- Spreadsheet: maks 10 juta sel per file. Lakukan arsip berkala bila data tumbuh besar.
- `CacheService` dapat dikosongkan sewaktu-waktu oleh Google; data penting tetap di sheet.

---

## 20. Prosedur Mutlak Simpan & Rilis Versi (`npm run release`)

Untuk memastikan versi aplikasi selalu mutakhir di seluruh platform (Web, PWA, dan Android APK) tanpa ada yang tertinggal atau terlupakan:

```bash
# Sinkronkan versi, jalankan seluruh uji audit, dan buat ulang file APK Android:
npm run release

# Atau jika ingin menaikkan versi patch secara otomatis (misal 1.0.17 -> 1.0.18):
npm run release -- patch
```

Perintah di atas secara otomatis mengeksekusi urutan terpadu:
1. Menyelaraskan nomor versi di `package.json`, `frontend/js/config.js`, `frontend/index.html`, `frontend/sw.js`, `frontend/js/app.js`, dan `android/app/build.gradle`.
2. Menjalankan seluruh pengujian unit & audit (syntax, import, konsistensi UI/UX, paritas 130 API, & 32 skenario audit wajib 100% PASS).
3. Menyinkronkan aset web modern ke Android via `npx cap sync android`.
4. Mengompilasi paket binary APK terbaru via Gradle (`.\gradlew.bat assembleDebug`).
5. Menyalin APK hasil kompilasi ke `frontend/download/poskasirtoko.apk` (sehingga tombol download selalu menyediakan APK paling mutakhir).
6. Menyinkronkan ulang ke folder Android dan siap di-push ke GitHub.

---

_Dokumen ini adalah panduan utama proyek. Setiap perubahan fitur atau aturan wajib diperbarui di sini dan di `CHANGELOG.md`._
