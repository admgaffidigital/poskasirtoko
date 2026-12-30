# Blueprint Arsitektur SaaS — GAFFI POS Digital (Supabase + PostgreSQL)

Dokumen ini menjadi sumber kebenaran (*single source of truth*) migrasi dan transformasi **POS Kasir Toko Bangunan** dari arsitektur Spreadsheet + Google Apps Script menjadi sistem **SaaS Multi-Tenant** berbasis **Supabase (PostgreSQL + Edge Functions + Storage)** untuk domain tunggal (mis. `gaffiposdigital.com`) dan 1 APK Android universal.

---

## 1. Model Bisnis & Aturan Paket

| Aspek | **Basic (Gratis Selamanya)** | **Trial Bisnis Pro (3 Bulan / 90 Hari)** | **Bisnis Pro (Berlangganan)** |
|---|---|---|---|
| **Harga** | Rp 0 | Rp 0 (khusus daftar via toko offline / kode sales) | **Rp 100.000 / bulan** |
| **Cara Aktivasi** | Daftar mandiri di web/APK | Masukkan **Kode Promo Sales** saat daftar (atau diaktifkan Super Admin) | Diaktifkan/diperpanjang oleh Super Admin |
| **Akun Pengguna** | Maks **1 akun** (`owner` saja) | Tanpa batas (`owner`, `admin`, `kasir`) | Tanpa batas (`owner`, `admin`, `kasir`) |
| **Produk Aktif** | Maks **150 produk** standar (tanpa upload foto cloud) | Tanpa batas + Multi-Varian, Multi-Satuan, Import Massal, Foto Cloud | Tanpa batas + Multi-Varian, Multi-Satuan, Import Massal, Foto Cloud |
| **POS & Struk** | POS Kasir, Tunai/Transfer/QRIS, Struk Thermal & WA | Semua fitur + Grosir, Split Payment, RAB/Penawaran, Dot Matrix, Pengiriman/Surat Jalan | Semua fitur + Grosir, Split Payment, RAB/Penawaran, Dot Matrix, Pengiriman/Surat Jalan |
| **Laporan & Tutup Buku** | Dashboard & riwayat penjualan **30 hari terakhir** | Full Laporan (Laba Rugi, Arus Kas, Valuasi Stok, Shift Z-Report, Tutup Buku Bulanan, PDF/Excel) | Full Laporan (Laba Rugi, Arus Kas, Valuasi Stok, Shift Z-Report, Tutup Buku Bulanan, PDF/Excel) |
| **Modul Pro Lainnya** | Biaya Operasional dasar, Pelanggan Umum | Pembelian/Kulakan, Gudang & Mutasi, Barang Rusak, Kartu Stok, Opname, Supplier, Member Tempo/Piutang/Hutang/Deposit/Loyalti, Retur, Pegawai (Absensi/Kasbon/Gaji), Katalog Online, Price Tag | Sama penuh |

### Aturan Otomatis Saat Masa Trial / Pro Berakhir (Downgrade Aman)
1. **Tidak ada data yang dihapus.** Seluruh data transaksi, produk, stok gudang, piutang, laporan, dan user lama tetap aman di PostgreSQL.
2. Saat `now() > plan_expires_at`, sistem otomatis menurunkan hak akses efektif menjadi **`basic`** (`effective_plan = 'basic'`).
3. Fitur Pro mengembalikan error baku `PLAN_REQUIRED` di sisi server dan menampilkan layar upgrade rapi di antarmuka.
4. Hanya akun `owner` yang dapat login saat status kembali ke `basic`; akun `admin`/`kasir` otomatis terkunci sampai berlangganan Pro kembali.

### Aturan Kontrol Toko Tidak Aktif ≥ 30 Hari (Super Admin)
1. Setiap aksi login maupun transaksi toko otomatis memperbarui kolom `tenants.last_activity_at`.
2. Panel Super Admin menyediakan tab filter **`Tidak Aktif ≥ 30 Hari`** (`last_activity_at <= now() - interval '30 days'`).
3. Admin Developer dapat menonaktifkan satu toko (`superAdmin.tenants.setStatus`) atau menonaktifkan massal (`superAdmin.tenants.nonaktifkanMassal30Hari`).
4. Toko berstatus `nonaktif` diblokir akses login/API-nya dengan pesan yang jelas agar menghubungi Admin Developer untuk aktivasi kembali (data tetap utuh).

---

## 2. Arsitektur Teknis (Zero-Rewrite Frontend)

```
Web PWA (gaffiposdigital.com / Vercel) + 1 APK Android Universal (Capacitor)
                     │
                     │  POST /functions/v1/api
                     │  Body: { action, token, tenant_kode, payload }
                     │  Resp: { ok, data, error, code, meta }
                     ▼
      Supabase Edge Function API Gateway (Deno / TypeScript)
       ├── Validasi Tenant (status aktif, effective_plan Basic/Pro)
       ├── Validasi Sesi & Role (owner / admin / kasir / super_admin)
       ├── Feature Gate Server-Side (supabase/functions/_shared/plans.ts)
       └── Query & SQL Transaction ke PostgreSQL (service_role)
                     │
                     ▼
         Supabase PostgreSQL (1 Database Multi-Tenant)
       ├── Core SaaS: tenants, promo_codes, subscription_logs, super_admins
       ├── 38 Tabel Operasional (semua memiliki tenant_id + index + RLS)
       └── Schema `private`: helper atomik (next_counter, touch_tenant_activity)
```

### Keamanan Database (Sesuai Standar Supabase)
- **RLS aktif pada seluruh tabel di schema `public`** dengan kebijakan *default-deny* untuk `anon` & `authenticated` (karena seluruh autentikasi dan transaksi lewat Edge Function API, bukan akses tabel langsung dari browser).
- `SECURITY DEFINER` function hanya berada di schema tertutup `private`, tidak pernah di `public`, dan hak `EXECUTE` dicabut dari `PUBLIC`, `anon`, serta `authenticated`.
- Password/PIN disimpan menggunakan **PBKDF2-SHA256 + salt acak 16 byte** (tidak pernah plaintext), dan token sesi hanya disimpan dalam bentuk **hash SHA-256**.

---

## 3. Peta Jalan 4 Tahap

- **Tahap 1 (Fondasi SaaS & Database — Selesai pada tahap ini):**
  - `supabase/config.toml`
  - `supabase/migrations/20261230000001_saas_core_and_schema.sql` (Core SaaS + 38 tabel operasional + index + RLS)
  - `supabase/functions/_shared/plans.ts`, `crypto.ts`, `db.ts`
  - `supabase/functions/api/index.ts` (Daftar Toko Mandiri, Trial 3 Bulan Promo Sales, Login/Sesi, Panel Super Admin & Kontrol 30 Hari Tidak Aktif)
- **Tahap 2 (Handler Operasional Inti di Edge Function):**
  - `pengaturan.*`, `user.*`, `kategori.*`, `produk.*` (termasuk enforcement batas 150 produk & foto pada Basic), `pelanggan.*`, `supplier.*`, `shift.*`, `penjualan.*`, `sistem.bootstrap` (Delta Sync + info paket).
- **Tahap 3 (Handler Operasional Pro & Laporan SQL):**
  - `pembelian.*`, `gudang.*`, `rusak.*`, `kartuStok.*`, `opname.*`, `piutang.*`, `hutang.*`, `retur.*`, `deposit.*`, `hadiah.*`, `member.*`, `biaya.*`, `penawaran.*`, `pengiriman.*`, `pegawai.*`, `absensi.*`, `gaji.*`, `kasbon.*`, `laporan.*` (query SQL terindeks super cepat), `tutupBuku.*`, `katalog.publik`.
- **Tahap 4 (Adaptasi Frontend, Domain, & Rilis APK Universal):**
  - Update `config.js` & `api.js` (1 endpoint Supabase + `tenant_kode`), `auth.js` (Tab Masuk Toko + Daftar Usaha Gratis + Kode Promo Trial 3 Bulan), `app.js`/`routes.js` (Feature Gate Basic vs Pro + Banner Sisa Trial), `lisensi-admin.js` (Panel Super Admin SaaS + Filter Tidak Aktif ≥ 30 Hari), dan rilis APK universal + domain `gaffiposdigital.com`.

---

## 4. Panduan Menghubungkan Proyek Gratis Supabase

1. Buat akun gratis di [https://supabase.com](https://supabase.com) → **New Project** (pilih region **Singapore `ap-southeast-1`** agar latensi dari Indonesia paling rendah ~30–60ms).
2. Dari terminal proyek ini (atau via Supabase Dashboard SQL Editor), jalankan file migrasi:
   - `supabase/migrations/20261230000001_saas_core_and_schema.sql`
3. Buat akun Super Admin pertama Anda lewat SQL Editor (atau secret `BOOTSTRAP_SUPER_ADMIN_KEY`) lalu deploy Edge Function `api`:
   ```powershell
   npx supabase login
   npx supabase link --project-ref <PROJECT_REF_ANDA>
   npx supabase db push
   npx supabase functions deploy api --no-verify-jwt
   ```
4. Catatan paket gratis: Supabase Free Tier menyediakan `500 MB` PostgreSQL, `1 GB` Storage, `5 GB` bandwidth/bulan (auto-pause jika 0 aktivitas selama 7 hari). Saat klien Pro sudah mencapai 5+ toko (`Rp 500.000+/bln`), tinggal klik upgrade ke **Supabase Pro (\$25/bln)** tanpa ubah 1 baris kode pun.
