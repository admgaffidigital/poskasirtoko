-- ============================================================================
-- GAFFI POS Digital — CMS Landing Page, Panduan Mockup HP & Showcase Pelanggan
-- Migrasi: 20261231000002_landing_cms.sql
-- ============================================================================

-- 1. Konfigurasi Konten Beranda (Single-row CMS: id = 'default')
CREATE TABLE IF NOT EXISTS public.landing_config (
  id text PRIMARY KEY DEFAULT 'default',
  hero_badge text NOT NULL DEFAULT '',
  hero_title text NOT NULL DEFAULT '',
  hero_lead text NOT NULL DEFAULT '',
  wa_admin text NOT NULL DEFAULT '6285733242474',
  demo_kode text NOT NULL DEFAULT 'TB-AKUNDEMO',
  demo_nama_toko text NOT NULL DEFAULT 'TB. DEMO POS KASIR',
  demo_username text NOT NULL DEFAULT 'demo',
  demo_pin text NOT NULL DEFAULT '123456',
  founder_nama text NOT NULL DEFAULT 'Novan Restu Utomo',
  founder_toko text NOT NULL DEFAULT 'TB. PUTRI UTAMA TEKNIK',
  founder_alamat text NOT NULL DEFAULT 'Jl. Pakem RT 005 / RW 003, Ds. Banyuanyar, Kec. Gurah, Kab. Kediri',
  founder_pesan text NOT NULL DEFAULT '',
  cta_badge text NOT NULL DEFAULT 'Daftar Mandiri 30 Detik • Gratis Selamanya',
  cta_title text NOT NULL DEFAULT 'Siap Bikin Toko Bangunan Anda Jauh Lebih Rapi & Terkendali?',
  cta_desc text NOT NULL DEFAULT '',
  sections jsonb NOT NULL DEFAULT '{"demo":true,"panduan":true,"pelanggan":true,"addon":true,"banding":true,"fitur":true,"langkah":true,"harga":true,"founder":true,"faq":true}'::jsonb,
  faqs jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Panduan Penggunaan dengan Frame Mockup HP Otomatis (Pengganti Galeri)
CREATE TABLE IF NOT EXISTS public.landing_guides (
  id text PRIMARY KEY,
  kategori text NOT NULL DEFAULT 'Panduan Dasar',
  judul text NOT NULL,
  ringkasan text NOT NULL DEFAULT '',
  langkah jsonb NOT NULL DEFAULT '[]'::jsonb,
  tips text NOT NULL DEFAULT '',
  foto_url text NOT NULL DEFAULT '',
  urutan integer NOT NULL DEFAULT 100,
  aktif boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Showcase Toko Pelanggan yang Sudah Menggunakan GAFFI POS Digital
CREATE TABLE IF NOT EXISTS public.landing_customers (
  id text PRIMARY KEY,
  nama_toko text NOT NULL,
  kota text NOT NULL DEFAULT '',
  bidang text NOT NULL DEFAULT 'Toko Bangunan & Material',
  nama_pemilik text NOT NULL DEFAULT '',
  testimoni text NOT NULL DEFAULT '',
  rating integer NOT NULL DEFAULT 5 CHECK (rating >= 1 AND rating <= 5),
  foto_url text NOT NULL DEFAULT '',
  kode_toko text NOT NULL DEFAULT '',
  badge text NOT NULL DEFAULT 'Pengguna Aktif',
  urutan integer NOT NULL DEFAULT 100,
  aktif boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Indeks Performa
CREATE INDEX IF NOT EXISTS idx_landing_guides_aktif_urutan
  ON public.landing_guides (urutan, created_at ASC)
  WHERE aktif = true;

CREATE INDEX IF NOT EXISTS idx_landing_customers_aktif_urutan
  ON public.landing_customers (urutan, created_at ASC)
  WHERE aktif = true;

-- 5. Keamanan Ketat: RLS + REVOKE anon/authenticated
ALTER TABLE public.landing_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.landing_guides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.landing_customers ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.landing_config FROM anon, authenticated;
REVOKE ALL ON TABLE public.landing_guides FROM anon, authenticated;
REVOKE ALL ON TABLE public.landing_customers FROM anon, authenticated;

-- 6. Seed Default Konten Beranda, 4 Panduan HP & 3 Showcase Pelanggan
INSERT INTO public.landing_config (
  id, hero_badge, hero_title, hero_lead, wa_admin,
  demo_kode, demo_nama_toko, demo_username, demo_pin,
  founder_nama, founder_toko, founder_alamat, founder_pesan,
  cta_badge, cta_title, cta_desc, sections, faqs
) VALUES (
  'default',
  'Asli Dibangun & Dipakai Harian oleh Owner Toko Bangunan (TB. PUTRI UTAMA TEKNIK)',
  'Kelola Toko Bangunan Tanpa Pusing Stok Bocor, Salah Modal HPP, & Piutang Proyek',
  'Satu ekosistem kasir modern lengkap — dari Aplikasi POS Cloud PostgreSQL (kiloan/meteran desimal, multi-satuan, stok Toko & Gudang, HPP, piutang proyek, kasbon & slip gaji, Katalog WA) hingga Add-On Perlengkapan Kasir (kertas struk thermal, printer Bluetooth, barcode scanner, laci uang & tablet siap pakai).',
  '6285733242474',
  'TB-AKUNDEMO',
  'TB. DEMO POS KASIR',
  'demo',
  '123456',
  'Novan Restu Utomo',
  'TB. PUTRI UTAMA TEKNIK',
  'Jl. Pakem RT 005 / RW 003, Ds. Banyuanyar, Kec. Gurah, Kab. Kediri',
  'Aplikasi ini saya bangun bukan dari teori kantor, melainkan dari pengalaman nyata mengelola TB. PUTRI UTAMA TEKNIK setiap hari — menghadapi pembeli kiloan, harga kulakan yang naik-turun, stok gudang, piutang proyek, hingga kasbon karyawan. Tujuannya satu: agar sesama pemilik toko bangunan bisa punya pembukuan yang rapi, jujur, dan menenangkan hati tanpa biaya selangit.',
  'Daftar Mandiri 30 Detik • Gratis Selamanya',
  'Siap Bikin Toko Bangunan Anda Jauh Lebih Rapi & Terkendali?',
  'Mulai gratis dengan Paket Basic (Rp 0), nikmati Trial Bisnis Pro 3 Bulan saat kunjungan sales, atau konsultasikan paket aplikasi + perangkat kasir langsung via WhatsApp.',
  '{"demo":true,"panduan":true,"pelanggan":true,"addon":true,"banding":true,"fitur":true,"langkah":true,"harga":true,"founder":true,"faq":true}'::jsonb,
  '[
    {"tanya":"Apakah data barang & transaksi saya aman jika suatu saat berhenti langganan Bisnis Pro?","jawab":"100% aman! Seluruh data produk, harga, stok, pelanggan, piutang, dan transaksi tersimpan rapi di database cloud PostgreSQL (Supabase) terisolasi khusus Kode Toko Anda. Jika masa Bisnis Pro atau Trial 3 Bulan berakhir, akun kembali ke Paket Basic Gratis tanpa menghapus data lama."},
    {"tanya":"Apakah bisa dipakai di komputer kasir dan dipantau dari HP Owner secara bersamaan?","jawab":"Bisa! Anda bisa membuka aplikasi di 1 atau lebih PC kasir, tablet gudang, sekaligus HP Owner bersamaan. Transaksi divalidasi real-time di server sehingga stok & nomor nota tidak mungkin bentrok, dan tampilan otomatis tersinkron."},
    {"tanya":"Apakah saya juga bisa membeli printer thermal, kertas struk, dan perangkat kasir di sini?","jawab":"Bisa sekali! Di menu Add-On & Perlengkapan Kasir (tersedia langsung di beranda ini maupun di dalam aplikasi POS), Anda dapat memesan kertas struk thermal 58mm, printer Bluetooth/USB siap pakai, barcode scanner, laci uang, hingga paket tablet kasir dengan harga spesial bagi member Bisnis Pro."},
    {"tanya":"Bagaimana kalau internet atau WiFi di toko sedang mati?","jawab":"Kasir tetap bisa melayani pembeli! Berkat Mode Turbo IndexedDB + Antrean Transaksi Offline, katalog tetap terbuka cepat, transaksi tersimpan aman di perangkat, struk tetap bisa dicetak, lalu otomatis terkirim ke Cloud saat sinyal kembali."},
    {"tanya":"Apakah ada potongan biaya per transaksi atau biaya tambahan per kasir?","jawab":"Tidak ada potongan per transaksi dan tidak ada biaya tersembunyi. Paket Basic Gratis selamanya (Rp 0), atau Bisnis Pro flat Rp 100.000/bulan untuk multi-kasir tanpa batas."},
    {"tanya":"Berapa lama proses pendaftaran sampai toko saya siap dipakai jualan?","jawab":"Hanya 30 detik! Klik Daftar Usaha Gratis, isi nama toko, username & PIN 6 digit — Kode Toko Anda langsung aktif saat itu juga. Jika didaftarkan lewat kunjungan tim sales, masukkan kode sales untuk langsung aktif Trial Bisnis Pro 3 Bulan (90 Hari) GRATIS."}
  ]'::jsonb
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.landing_guides (id, kategori, judul, ringkasan, langkah, tips, foto_url, urutan, aktif) VALUES
  (
    'gd_seed_01',
    'Langkah 01 • Mulai Cepat',
    'Cara Daftar Usaha Gratis & Login Pertama Kali',
    'Buat akun toko Anda dalam 30 detik langsung dari HP atau komputer kasir tanpa instalasi server rumit.',
    '["Buka tombol Daftar Gratis di beranda atau buka APK GAFFI POS di HP Android.","Pilih tab Daftar Usaha Gratis, lalu isi Nama Toko, Nama Pemilik, No. WA, Username, dan PIN 6 digit.","Jika memiliki Kode Promo kunjungan sales offline, masukkan untuk langsung aktif Trial Bisnis Pro 3 Bulan (90 Hari) GRATIS.","Klik Buat Toko & Mulai Gratis — catat Kode Toko unik Anda (contoh: TB-XXXXXX) untuk login di perangkat kasir lainnya."]'::jsonb,
    'Simpan Kode Toko Anda di catatan atau grup internal toko agar kasir & admin mudah masuk dari HP atau PC lain.',
    '',
    10,
    true
  ),
  (
    'gd_seed_02',
    'Langkah 02 • Transaksi Harian',
    'Cara Melayani Transaksi POS Kasir & Multi-Satuan',
    'Proses belanja eceran, kiloan/meteran desimal, grosir otomatis, hingga bayar tempo member dalam hitungan detik.',
    '["Buka menu POS Kasir, cari barang dengan ketik nama/SKU atau scan barcode kamera HP / scanner USB.","Ketuk produk untuk masuk keranjang — jika barang punya varian warna/ukuran atau satuan konversi (Sak/Dus/Roll), pilih langsung di jendela cepat.","Sesuaikan qty (mendukung angka desimal seperti 2.5 kg atau 12.75 m) — harga grosir otomatis aktif bila memenuhi minimum qty.","Ketuk tombol BAYAR, pilih Tunai / QRIS / Transfer / Tempo / Deposit, lalu simpan & langsung cetak struk atau kirim nota via WhatsApp."]'::jsonb,
    'Gunakan tombol Tahan (F7) jika pembeli masih menambah barang, atau tombol RAB untuk mencetak penawaran proyek A5.',
    '',
    20,
    true
  ),
  (
    'gd_seed_03',
    'Langkah 03 • Stok & Gudang',
    'Cara Kelola Produk, HPP, & Pemisahan Stok Toko vs Gudang',
    'Pantau stok etalase depan dan stok gudang belakang secara terpisah agar tidak ada barang selisih atau dijual di bawah modal.',
    '["Masuk ke menu Manajemen Produk lalu ketuk + Tambah Produk (atau Import Excel untuk ratusan barang sekaligus).","Isi Harga Modal (HPP) dan pakai Kalkulator Margin otomatis untuk menentukan harga ritel & grosir secara presisi.","Atur stok awal Toko dan stok Gudang, serta batas Stok Minimum agar sistem otomatis memberi peringatan saat barang menipis.","Gunakan menu Gudang & Mutasi kapan pun memindahkan barang dari gudang ke etalase toko."]'::jsonb,
    'Foto produk otomatis dikompres WebP ringan ke Cloud sehingga hemat kuota dan langsung muncul di Etalase Katalog Online Anda.',
    '',
    30,
    true
  ),
  (
    'gd_seed_04',
    'Langkah 04 • Cetak & Laporan',
    'Cara Sambungkan Printer Thermal Bluetooth & Pantau Laba Bersih',
    'Cetak struk tajam 58mm/80mm dari HP maupun PC, lalu pantau Laba Bersih Riil langsung dari HP Owner kapan saja.',
    '["Nyalakan printer thermal Bluetooth Anda dan pasangkan (pair) lewat pengaturan Bluetooth HP Android.","Buka menu Lainnya → Printer Bluetooth (RawBT), pilih lebar kertas (58mm/80mm), lalu tekan Tes Cetak Struk.","Setiap akhir hari, kasir menutup Shift Kasir (Z-Report) untuk mencocokkan uang fisik laci secara transparan.","Pemilik toko cukup buka Dashboard Laporan dari HP untuk melihat Omset, Laba Bersih Riil, Piutang Tempo, hingga Tutup Buku Bulanan PDF."]'::jsonb,
    'Di PC Windows kasir, gunakan fitur Direct POS USB untuk cetak 1 klik super cepat tanpa pop-up dialog Chrome.',
    '',
    40,
    true
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.landing_customers (id, nama_toko, kota, bidang, nama_pemilik, testimoni, rating, foto_url, kode_toko, badge, urutan, aktif) VALUES
  (
    'cst_seed_01',
    'TB. PUTRI UTAMA TEKNIK',
    'Gurah, Kab. Kediri — Jawa Timur',
    'Toko Bangunan, Material & Alat Teknik',
    'Novan Restu Utomo',
    'Dipakai operasional harian dari buka toko sampai tutup buku bulanan. Stok toko & gudang tidak pernah selisih lagi, penjualan paku kiloan & pipa multi-ukuran jadi cepat, dan piutang proyek terkontrol rapi.',
    5,
    '',
    '',
    'Toko Percontohan Utama',
    10,
    true
  ),
  (
    'cst_seed_02',
    'TB. Berkah Jaya Material',
    'Pare, Kediri — Jawa Timur',
    'Material Bangunan & Cat',
    'H. Slamet Widodo',
    'Sebelumnya catatan piutang tukang sering tercecer di nota kertas. Sekarang tagih tempo tinggal klik kirim WhatsApp dan kasir baru langsung paham pakai dalam sehari.',
    5,
    '',
    '',
    'Pengguna Bisnis Pro',
    20,
    true
  ),
  (
    'cst_seed_03',
    'UD. Karya Mandiri Teknik',
    'Nganjuk — Jawa Timur',
    'Besi, Pipa PVC & Perkakas',
    'Bpk. Agus Santoso',
    'Fitur multi-satuan Roll ke Meteran dan harga grosir otomatis sangat membantu. Owner bisa pantau omset dan laba bersih langsung dari HP walau sedang keluar kota.',
    5,
    '',
    '',
    'Pengguna Bisnis Pro',
    30,
    true
  )
ON CONFLICT (id) DO NOTHING;
