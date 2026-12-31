-- ============================================================================
-- GAFFI POS Digital — Katalog Add-On Perlengkapan Kasir & Pesanan Member/Landing
-- Migrasi: 20261231000001_addon_marketplace.sql
-- ============================================================================

-- 1. Tabel Produk Add-On (dikelola oleh Super Admin Developer)
CREATE TABLE IF NOT EXISTS public.addon_products (
  id text PRIMARY KEY,
  kode text NOT NULL UNIQUE,
  nama text NOT NULL,
  kategori text NOT NULL DEFAULT 'Printer Thermal',
  deskripsi text NOT NULL DEFAULT '',
  spesifikasi text NOT NULL DEFAULT '',
  satuan text NOT NULL DEFAULT 'Unit',
  harga_rp integer NOT NULL DEFAULT 0 CHECK (harga_rp >= 0),
  harga_coret_rp integer NOT NULL DEFAULT 0 CHECK (harga_coret_rp >= 0),
  harga_pro_rp integer NOT NULL DEFAULT 0 CHECK (harga_pro_rp >= 0),
  foto_url text NOT NULL DEFAULT '',
  status_stok text NOT NULL DEFAULT 'tersedia' CHECK (status_stok IN ('tersedia', 'preorder', 'habis')),
  stok_qty integer NOT NULL DEFAULT 0 CHECK (stok_qty >= 0),
  badge text NOT NULL DEFAULT '',
  tampil_landing boolean NOT NULL DEFAULT true,
  urutan integer NOT NULL DEFAULT 100,
  aktif boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Tabel Pesanan Add-On (dari Member POS maupun Pengunjung Landing Page)
CREATE TABLE IF NOT EXISTS public.addon_orders (
  id text PRIMARY KEY,
  no_pesanan text NOT NULL UNIQUE,
  tenant_id text REFERENCES public.tenants(id) ON DELETE SET NULL,
  kode_toko text NOT NULL DEFAULT '',
  nama_toko text NOT NULL DEFAULT '',
  nama_pemesan text NOT NULL,
  no_wa text NOT NULL,
  alamat_kirim text NOT NULL DEFAULT '',
  sumber text NOT NULL DEFAULT 'aplikasi' CHECK (sumber IN ('aplikasi', 'landing')),
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_rp integer NOT NULL DEFAULT 0 CHECK (total_rp >= 0),
  metode_bayar text NOT NULL DEFAULT 'Transfer Bank',
  status text NOT NULL DEFAULT 'menunggu_bayar' CHECK (status IN ('menunggu_bayar', 'diproses', 'dikirim', 'selesai', 'batal')),
  no_resi text NOT NULL DEFAULT '',
  ekspedisi text NOT NULL DEFAULT '',
  catatan_pemesan text NOT NULL DEFAULT '',
  catatan_admin text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Indeks Performa (PostgreSQL Best Practices)
CREATE INDEX IF NOT EXISTS idx_addon_products_aktif_urutan
  ON public.addon_products (aktif, urutan, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_addon_products_landing
  ON public.addon_products (tampil_landing, aktif, urutan)
  WHERE aktif = true AND tampil_landing = true;

CREATE INDEX IF NOT EXISTS idx_addon_orders_tenant_created
  ON public.addon_orders (tenant_id, created_at DESC)
  WHERE tenant_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_addon_orders_status_created
  ON public.addon_orders (status, created_at DESC);

-- 4. Keamanan Ketat: Aktifkan RLS & Cabut Akses Langsung anon/authenticated
ALTER TABLE public.addon_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.addon_orders ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.addon_products FROM anon, authenticated;
REVOKE ALL ON TABLE public.addon_orders FROM anon, authenticated;

-- 5. Seed Produk Awal Siap Pakai (dapat diedit/dihapus penuh dari Panel Super Admin)
INSERT INTO public.addon_products
  (id, kode, nama, kategori, deskripsi, spesifikasi, satuan, harga_rp, harga_coret_rp, harga_pro_rp, status_stok, stok_qty, badge, tampil_landing, urutan, aktif)
VALUES
  (
    'add_seed_kertas58',
    'ADD-STRUK58',
    'Kertas Struk Thermal 58mm x 40mm (Isi 10 Roll)',
    'Kertas Struk & ATK',
    'Kertas struk thermal hasil cetak hitam pekat, tahan lama, bebas debu, cocok untuk semua printer kasir 58mm.',
    'Lebar 58mm • Diameter 40mm • 1 Pack = 10 Roll • Coreless hemat',
    'Pack',
    45000,
    55000,
    40000,
    'tersedia',
    50,
    'Terlaris',
    true,
    10,
    true
  ),
  (
    'add_seed_printer58',
    'ADD-PRN58BT',
    'Printer Thermal Bluetooth + USB 58mm (Siap GAFFI POS)',
    'Printer Thermal',
    'Printer struk kasir praktis siap pakai di HP Android (RawBT/Bluetooth) dan PC Windows (USB Direct Print).',
    'Koneksi Bluetooth & USB • Lebar 58mm • Auto-ready GAFFI POS • Garansi tukar unit',
    'Unit',
    325000,
    375000,
    305000,
    'tersedia',
    15,
    'Rekomendasi',
    true,
    20,
    true
  ),
  (
    'add_seed_scanner2d',
    'ADD-SCN2DWL',
    'Barcode Scanner 2D Wireless + USB (Kabel & Dongle)',
    'Scanner & Laci Uang',
    'Pemindai barcode 1D/2D super responsif untuk scan produk material, dus, dan kode QRIS/SKU kasir tanpa ribet.',
    'Plug & Play USB + Wireless 2.4GHz • Baca barcode 1D & QR 2D • Baterai awet',
    'Unit',
    285000,
    330000,
    270000,
    'tersedia',
    12,
    'Rekomendasi',
    true,
    30,
    true
  ),
  (
    'add_seed_drawer',
    'ADD-CSHDRW4',
    'Cash Drawer / Laci Uang Besi 4 Slot Kertas + 5 Koin',
    'Scanner & Laci Uang',
    'Laci kasir rangka besi kokoh dengan kunci pengaman dan port RJ11 yang otomatis terbuka saat struk tercetak.',
    '4 Slot Uang Kertas + 5 Slot Koin • Port RJ11 otomatis • Penjepit besi kuat',
    'Unit',
    485000,
    540000,
    460000,
    'tersedia',
    8,
    '',
    true,
    40,
    true
  ),
  (
    'add_seed_tablet',
    'ADD-TAB10ST',
    'Paket Tablet Kasir 10 Inch + Stand Meja Aluminium',
    'Tablet & Perangkat Kasir',
    'Perangkat tablet layar lega 10 inch lengkap dengan stand meja kokoh dan APK GAFFI POS sudah terpasang rapi.',
    'Layar 10 Inch • RAM 4/64GB • Stand Meja Aluminium 360° • Siap langsung pakai',
    'Paket',
    1850000,
    2050000,
    1790000,
    'preorder',
    5,
    'Promo',
    true,
    50,
    true
  ),
  (
    'add_seed_bundling',
    'ADD-BNDLKSR',
    'Paket Kasir Siap Pakai (Printer 58mm + 10 Roll + Scanner + Stand HP)',
    'Paket Bundling',
    'Solusi lengkap langsung buka kasir modern: 1 Printer Bluetooth/USB 58mm, 1 Pack Kertas (10 Roll), 1 Barcode Scanner, & 1 Stand HP/Tablet.',
    'Hemat Rp 85.000 • Setting dibantu sampai siap cetak • Cocok toko baru buka',
    'Paket',
    695000,
    780000,
    660000,
    'tersedia',
    10,
    'Bundling Hemat',
    true,
    5,
    true
  )
ON CONFLICT (id) DO NOTHING;
