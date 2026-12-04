# Panduan Mengisi Gambar Galeri Landing Page (`/promo`)

Folder ini (`frontend/assets/promo/`) digunakan untuk menampilkan **screenshot asli aplikasi** di bagian **Galeri Tampilan Aplikasi** pada halaman promosi (`/promo`) serta **banner pratinjau WhatsApp/Facebook** (`og-banner.png`).

Anda **tidak perlu mengedit kode apa pun** — cukup simpan screenshot dengan **nama file yang sama persis** di folder ini (format `.jpg`, `.png`, atau `.webp` semuanya didukung otomatis).

---

## Daftar 6 Slot Gambar Galeri (Rasio Ideal `16:10` / Desktop `1440×900` atau `1600×1000`)

| No | Nama File (pilih `.jpg` / `.png` / `.webp`) | Judul di Landing Page | Screenshot yang Paling Cocok Diambil |
|----|---------------------------------------------|-----------------------|--------------------------------------|
| 1 | `01-pos-kasir.jpg` | **Layar Kasir POS Turbo (0 ms)** | Buka `#/pos` (bisa di Akun Demo `TB-AKUNDEMO`). Pastikan katalog produk berfoto, badge multi-satuan/varian, indikator stok `T:... • G:...`, dan keranjang belanja di sebelah kanan terlihat jelas. |
| 2 | `02-dashboard-laporan.jpg` | **Dashboard & Tutup Buku Bulanan** | Buka `#/dashboard` → tab **Ringkasan Eksekutif** atau **Tutup Bulanan**. Tampilkan kartu KPI omset/laba, diagram donat struktur omset, perbandingan arus kas, dan Top 10 Produk Terlaris. |
| 3 | `03-mode-rapat-drawer.jpg` | **Mode Rapat ERP & Panel Rincian Samping** | Aktifkan tombol **Rapat** di Topbar desktop, buka `#/dashboard` → tab **Penjualan**, lalu klik **Rincian** pada salah satu nota agar **Panel Samping (Slide-Over Drawer)** tampil terbuka di kanan sementara tabel tetap terlihat di kiri. |
| 4 | `04-gudang-stok.jpg` | **Stok Toko vs Gudang & Katalog Produk** | Buka `#/gudang` atau `#/produk` yang memperlihatkan pemisahan stok Etalase Toko vs Gudang, status stok aman/kritis, serta fitur Transfer Stok / Opname. |
| 5 | `05-piutang-kasbon.jpg` | **Piutang Proyek, Deposit & SDM** | Buka `#/hutang-piutang` (atau `#/pegawai`) yang menampilkan daftar tagihan tempo pelanggan/kontraktor, jatuh tempo, dan tombol pengingat WA 1-klik. |
| 6 | `06-katalog-online.jpg` | **Etalase Katalog Online Publik (/katalog)** | Buka `/katalog?kode=TB-AKUNDEMO` di browser (desktop atau mode HP) yang menampilkan foto produk, filter kategori, harga transparan tanpa HPP, dan tombol keranjang Order WhatsApp. |

---

## Banner Share Link WhatsApp / Facebook (`og-banner.png`)

- **Nama file:** `og-banner.png` (sudah tersedia versi bawaan siap pakai berukuran `1200×630` px).
- Jika ingin diganti desain sendiri (misal dari Canva), simpan ukuran `1200×630` px dengan nama yang sama persis (`og-banner.png`) untuk menimpa file bawaan.

---

## Tips Agar Galeri Terlihat Tajam & Ringan
1. **Ukuran file ideal:** 150 KB – 400 KB per gambar (format `.jpg` kualitas 80–85% atau `.webp` agar halaman `/promo` tetap buka <1 detik di HP).
2. **Gunakan Akun Demo (`TB-AKUNDEMO`):** Sangat disarankan mengambil screenshot dari Akun Demo agar data asli toko Anda (omset riil, nama pelanggan pribadi, HPP asli) tetap terjaga privasinya.
3. **Setelah menaruh gambar:** Jalankan commit & push ke GitHub (atau minta asisten menyimpan/rilis) agar otomatis tayang di Vercel.
