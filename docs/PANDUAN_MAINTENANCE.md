# Panduan Struktur, Maintenance & Pengembangan — GAFFI POS Digital

Dokumen ringkas ini menjadi peta cepat bagi developer untuk melakukan perawatan rutin (*service*), penambahan fitur, perbaikan bug, dan rilis produksi tanpa risiko merusak modul lain.

---

## 1. Peta Struktur Direktori

```text
c:\POS KASIR TOKO\
├── frontend/                     # Aplikasi Web PWA + Sumber UI APK Android (Vercel outputDirectory)
│   ├── promo.html                # Beranda / Landing Page publik (https://www.gaffidigitalpos.com/)
│   ├── index.html                # Panel Aplikasi POS Utama (/app, /kasir, /login, & entry APK Android)
│   ├── katalog.html              # Etalase Katalog Publik Order WA (/katalog?kode=TB-XXXX)
│   ├── sw.js                     # Service Worker PWA (SWR 0ms + Cache Foto Offline)
│   ├── manifest.json             # Manifest PWA installable
│   ├── version.json              # Sumber cek OTA Update Web & APK (nativeBuild)
│   ├── assets/                   # Ikon aplikasi & og-banner.png (pratinjau link WA/SEO)
│   ├── download/                 # File unduhan: poskasirtoko.apk & POS-Kasir-USB-Bridge.bat
│   ├── css/
│   │   ├── tokens.css            # Design Tokens tunggal (Tema Light/Warm/Dark, 6 Aksen, Font)
│   │   ├── base.css              # Reset & tipografi dasar
│   │   ├── layout.css            # Kerangka Sidebar, Topbar, Bottom Nav & Transisi Halaman
│   │   ├── components.css        # Seluruh komponen UI, Modal, Pratinjau Cetak, POS & Checkout
│   │   ├── promo.css             # Styling Landing Page publik (/)
│   │   └── katalog-publik.css    # Styling Web Katalog publik (/katalog)
│   └── js/
│       ├── config.js             # Konfigurasi Supabase URL, versi, & tenant storage
│       ├── api.js                # Pemanggil API + SWR Cache + IndexedDB + Routing 7 Edge Functions
│       ├── app.js                # Bootstrap shell, navigasi, OTA update, & Status Sistem
│       ├── routes.js             # Peta rute SPA & hak akses peran/paket
│       ├── state.js              # Store state reaktif aplikasi
│       ├── promo.js              # Logika Landing Page, Panduan Mockup HP, Testimoni, & Order Add-On
│       ├── katalog-publik.js     # Logika Katalog Publik & Keranjang WA
│       ├── modules/              # 20 modul fitur (pos, produk, gudang, laporan, pegawai, lisensi-admin, landing-cms-admin, dll.)
│       └── utils/                # Utilitas terpusat (ui, format, printer, katalog-pdf, produk-import, offline-queue, idb-cache, dll.)
│
├── supabase/                     # Backend SaaS Multi-Tenant Produksi (PostgreSQL + 7 Edge Functions)
│   ├── migrations/               # Skema SQL 48 tabel ber-RLS ketat + migrasi fitur SaaS/Add-On/CMS
│   └── functions/
│       ├── _shared/              # Modul bersama: db.ts, auth.ts, crypto.ts, plans.ts
│       ├── api/                  # Gerbang utama: auth, daftar toko, pengaturan, user, backup, resetGoLive, addon, landing CMS, superAdmin
│       │   └── handlers/         # Handler terpisah per domain bisnis
│       ├── api-master/           # Kategori, Produk, Foto Storage, Pelanggan, Supplier, Katalog Publik
│       ├── api-pos/              # Bootstrap 1-shot, Shift Kasir, Penjualan (Checkout paralel), Pending
│       ├── api-inventory/        # Pembelian/Kulakan, Gudang/Transfer, Barang Rusak, Kartu Stok, Opname
│       ├── api-finance/          # Piutang, Hutang, Retur, Deposit, Hadiah/Poin, Biaya, Penawaran RAB, Pengiriman
│       ├── api-reports/          # 9 Tab Laporan Grafik & Tutup Buku Harian/Bulanan
│       └── api-hr/               # Pegawai, Absensi, Kasbon, & Slip Gaji
│
├── android/                      # Proyek Android Capacitor (pembungkus APK Native + RawBT)
├── tools/                        # Alat bantu operasional: pos-usb-bridge (Windows) & lisensi-server (referensi)
├── scripts/                      # Otomasi rilis & validasi (release.js, check-supabase.js, check-action-routes.js, check-gas.js)
├── tests/                        # Suite pengujian otomatis (syntax, import, UI consistency guard, 34 uji audit bisnis)
├── backend/                      # Referensi modul GAS legacy (digunakan oleh suite 34 uji audit regresi logika)
├── docs/                         # Dokumentasi arsitektur, API, database, design system & panduan ini
├── vercel.json                   # Routing produksi Vercel (^/$ -> promo.html, /app -> index.html, /katalog -> katalog.html)
├── package.json                  # Skrip npm & dependensi Capacitor
└── CHANGELOG.md                  # Catatan riwayat seluruh rilis versi
```

---

## 2. Perintah Perawatan & Verifikasi Rutin

Jalankan dari folder root `c:\POS KASIR TOKO`:

| Kebutuhan | Perintah | Fungsi |
|---|---|---|
| **Cek Cepat Menyeluruh (2 detik)** | `npm run check:all` | Cek fondasi Supabase, 108 kontrak aksi API, syntax 46 JS, import, global, & konsistensi UI/UX |
| **Cek Konsistensi UI/UX saja** | `npm run test:ui` | Pastikan 0 gradient/blur, 0 warna/font hardcoded, ikon SVG valid, 0 emoji di modul |
| **Cek Kontrak API Frontend ↔ Supabase** | `npm run check:actions` | Pastikan 100% aksi `apiCall()` punya handler di Edge Function tujuan |
| **Uji Penuh Semua Modul (34 Audit)** | `npm run test:all` | Validasi seluruh logika bisnis, akuntansi HPP, stok, piutang, retur, & shift |
| **Rilis Web/PWA & OTA Android** | `npm run release:quick -- X.Y.Z` | Sinkron versi di semua file, uji penuh, & sync Capacitor (`nativeBuild` tetap sehingga APK cukup OTA) |
| **Rilis + Build APK Native Baru** | `npm run release -- X.Y.Z` | Hanya jika ada perubahan kode Java/plugin native Android |

---

## 3. Alur Publikasi ke Produksi (Standar SOP)

1. **Ubah kode** di `frontend/` dan/atau `supabase/functions/`.
2. **Catat perubahan** di bagian atas `CHANGELOG.md`.
3. **Jalankan verifikasi cepat:** `npm run check:all`.
4. **Jika ada perubahan Edge Function Supabase:** Deploy fungsi terkait ke project `dibvlnoutezzusdjspxx` (`verify_jwt: false` karena autentikasi ditangani token sesi multi-tenant di `_shared/auth.ts`).
5. **Jalankan rilis & sinkronisasi versi:** `npm run release:quick -- X.Y.Z`.
6. **Commit, tag, dan push ke GitHub** (Vercel otomatis membangun dan mempublikasikan ke `https://www.gaffidigitalpos.com`):
   ```powershell
   git add -A
   git commit -m "vX.Y.Z: Ringkasan perubahan"
   git tag -f vX.Y.Z
   git -c http.sslBackend=openssl push origin main
   git -c http.sslBackend=openssl push -f origin vX.Y.Z
   ```

---

## 4. Aturan Emas Maintenance (Anti-Regresi)

- **Keamanan Multi-Tenant:** Setiap query SQL di Edge Function **wajib** menyertakan `.eq('tenant_id', ctx.tenant.id)`. Seluruh tabel di skema `public` wajib `ENABLE ROW LEVEL SECURITY` tanpa policy publik (`anon`/`authenticated` di-`REVOKE ALL`).
- **Konsistensi UI Solid-Flat:** Jangan gunakan `linear-gradient`, `backdrop-filter`, warna oranye hardcoded, atau `font-size` dalam `px` di luar template cetak kertas — selalu gunakan token CSS di `frontend/css/tokens.css`.
- **Kompatibilitas APK OTA:** Jangan ubah `nativeBuild` di `MainActivity.java` kecuali ada perubahan kode Java/Android native, agar aplikasi Android milik toko langsung menerima update instan tanpa unduh ulang APK.
- **Proteksi Akun Demo:** Akun demo publik (`TB-AKUNDEMO`) dilindungi di sisi server terhadap `sistem.resetGoLive` agar data simulasi selalu siap dicoba calon pelanggan.
