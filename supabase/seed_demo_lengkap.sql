-- ============================================================================
-- GAFFI DIGITAL POS — Seed Data Dummy Lengkap Khusus Akun Demo (TB-AKUNDEMO)
-- Tenant Target: tnt_demo_gaffipos (TIDAK menyentuh tenant lain sama sekali!)
-- Idempotent (aman dijalankan ulang kapan saja memakai ON CONFLICT DO UPDATE).
-- Mencakup 100% modul: Pro Plan, 3 Role User, Produk + Cat Tinting + Multi-Varian
-- + Multi-Satuan + Stok Kritis/Habis, Supplier, Member + Deposit + Poin + Hadiah,
-- Pembelian + Hutang + Cicilan, Penjualan + Cat Tinting + Piutang + Hold Cart + RAB
-- + Surat Jalan, Mutasi Gudang, Kartu Stok, Opname, Barang Rusak, Retur, Shift Kasir,
-- Biaya Operasional, Tutup Buku, dan SDM Full (5 Pegawai, ~100 Absensi, Kasbon +
-- Cicilan, & Slip Gaji Lunas + Draft).
-- ============================================================================

-- 1. AKTIFKAN PAKET BISNIS PRO PENUH KHUSUS AKUN DEMO AGAR SEMUA MODUL BISA DIPELAJARI
UPDATE public.tenants
SET
  plan = 'pro',
  plan_expires_at = '2035-12-31T23:59:59+07:00',
  status = 'aktif',
  nama_toko = 'TB. DEMO POS KASIR',
  alamat = 'Jl. Raya Material Bangunan No. 88, Kab. Kediri, Jawa Timur',
  last_activity_at = now()
WHERE id = 'tnt_demo_gaffipos' AND kode_toko = 'TB-AKUNDEMO';

-- 2. MULTI-USER LENGKAP 3 PERAN (Owner: demo, Admin: admin, Kasir: kasir — semua PIN 123456)
INSERT INTO public.users (id, tenant_id, username, nama, role, pin_hash, salt, aktif, wajib_ganti_pin, created_by, deleted)
VALUES
  ('usr_demo_admin', 'tnt_demo_gaffipos', 'admin', 'Budi Santoso (Admin)', 'admin',
   '8ebca01070142b097b3d7279c5857463a29e7f82b1290d705185665fd74747a8',
   '8397301339c11e7616c873d4e8673d1b', true, false, 'usr_demo_owner', false)
ON CONFLICT (id) DO UPDATE SET
  nama = EXCLUDED.nama, role = EXCLUDED.role, aktif = true, deleted = false;

UPDATE public.users
SET nama = 'Rina Kartika (Kasir)'
WHERE id = 'usr_demo_kasir' AND tenant_id = 'tnt_demo_gaffipos';

-- 3. PRODUK TAMBAHAN: CAT TINTING (MIX MESIN WARNA), MULTI-VARIAN BESI, GRANIT MULTI-SATUAN, & STOK HABIS
INSERT INTO public.produk (
  id, tenant_id, sku, barcode, nama, kategori_id, satuan_dasar,
  hpp, harga_ritel, harga_grosir, min_grosir_qty,
  stok, stok_toko, stok_gudang, stok_min,
  punya_varian, is_tinting, rasio_hpp_tinta, foto_url, aktif, created_by, deleted
) VALUES
  ('prd_dm_21', 'tnt_demo_gaffipos', 'TNT-DLX05A', '8990001000211',
   'Dulux Catylac Interior 5Kg Base A (Mesin Tinting)', 'kat_dm_02', 'KLG',
   128000, 152000, 146000, 6, 40, 14, 26, 8, false, true, 65, '', true, 'usr_demo_owner', false),
  ('prd_dm_22', 'tnt_demo_gaffipos', 'TNT-NPP05C', '8990001000228',
   'Nippon Vinilex 5Kg Base C (Mesin Tinting)', 'kat_dm_02', 'KLG',
   132000, 158000, 150000, 6, 28, 10, 18, 6, false, true, 65, '', true, 'usr_demo_owner', false),
  ('prd_dm_23', 'tnt_demo_gaffipos', 'TNT-JTN25B', '8990001000235',
   'Jotun Majestic True Beauty 2.5L Base B (Mesin Tinting)', 'kat_dm_02', 'KLG',
   215000, 255000, 245000, 4, 18, 6, 12, 5, false, true, 65, '', true, 'usr_demo_owner', false),
  ('prd_dm_24', 'tnt_demo_gaffipos', 'BSI-SNI12V', '8990001000242',
   'Besi Beton Full SNI 12 Meter (Multi Ukuran)', 'kat_dm_04', 'BTG',
   42000, 52000, 49000, 20, 210, 60, 150, 25, true, false, 65, '', true, 'usr_demo_owner', false),
  ('prd_dm_25', 'tnt_demo_gaffipos', 'GRN-60CRM', '8990001000259',
   'Granit Lantai 60x60 Cream Polished KW1', 'kat_dm_05', 'DUS',
   118000, 148000, 140000, 20, 100, 18, 82, 15, false, false, 65, '', true, 'usr_demo_owner', false),
  ('prd_dm_26', 'tnt_demo_gaffipos', 'LST-PNS01', '8990001000266',
   'Saklar Engkel Tanam Panasonic Wide Series', 'kat_dm_06', 'PCS',
   18000, 26000, 23000, 12, 0, 0, 0, 10, false, false, 65, '', true, 'usr_demo_owner', false)
ON CONFLICT (id) DO UPDATE SET
  nama = EXCLUDED.nama, hpp = EXCLUDED.hpp, harga_ritel = EXCLUDED.harga_ritel,
  harga_grosir = EXCLUDED.harga_grosir, stok = EXCLUDED.stok, stok_toko = EXCLUDED.stok_toko,
  stok_gudang = EXCLUDED.stok_gudang, stok_min = EXCLUDED.stok_min,
  punya_varian = EXCLUDED.punya_varian, is_tinting = EXCLUDED.is_tinting,
  rasio_hpp_tinta = EXCLUDED.rasio_hpp_tinta, aktif = true, deleted = false;

-- Varian Besi Beton Full SNI (8mm, 10mm, 12mm)
INSERT INTO public.varian (
  id, tenant_id, produk_id, nama_varian, sku, barcode,
  hpp, harga_ritel, harga_grosir, stok, stok_toko, stok_gudang, stok_min, foto_url, aktif, created_by, deleted
) VALUES
  ('var_dm_07', 'tnt_demo_gaffipos', 'prd_dm_24', 'Diameter 8mm Full', 'BSI-SNI12V-8', '8990001000243',
   42000, 52000, 49000, 80, 25, 55, 15, '', true, 'usr_demo_owner', false),
  ('var_dm_08', 'tnt_demo_gaffipos', 'prd_dm_24', 'Diameter 10mm Full', 'BSI-SNI12V-10', '8990001000244',
   61000, 74000, 70500, 75, 20, 55, 15, '', true, 'usr_demo_owner', false),
  ('var_dm_09', 'tnt_demo_gaffipos', 'prd_dm_24', 'Diameter 12mm Full', 'BSI-SNI12V-12', '8990001000245',
   88000, 105000, 99500, 55, 15, 40, 10, '', true, 'usr_demo_owner', false)
ON CONFLICT (id) DO UPDATE SET
  stok = EXCLUDED.stok, stok_toko = EXCLUDED.stok_toko, stok_gudang = EXCLUDED.stok_gudang, deleted = false;

-- Konversi Satuan Tambahan (Granit per Palet, Semen per DO/Truk)
INSERT INTO public.satuan_konversi (
  id, tenant_id, produk_id, satuan, faktor, barcode, harga_ritel, harga_grosir, created_by, deleted
) VALUES
  ('sat_dm_03', 'tnt_demo_gaffipos', 'prd_dm_25', 'PALET', 40, '8990001000903', 5600000, 5440000, 'usr_demo_owner', false),
  ('sat_dm_04', 'tnt_demo_gaffipos', 'prd_dm_01', 'DO', 50, '8990001000904', 2950000, 2900000, 'usr_demo_owner', false)
ON CONFLICT (id) DO UPDATE SET
  faktor = EXCLUDED.faktor, harga_ritel = EXCLUDED.harga_ritel, harga_grosir = EXCLUDED.harga_grosir, deleted = false;

-- 4. SUPPLIER, PELANGGAN MEMBER + DEPOSIT, & HADIAH LOYALITAS TAMBAHAN
INSERT INTO public.supplier (id, tenant_id, nama, kontak, hp, alamat, catatan, aktif, created_by, deleted)
VALUES
  ('sup_dm_04', 'tnt_demo_gaffipos', 'PT. Rucika & Keramik Sentosa', 'Bpk. Anton Wijaya', '081333004455',
   'Kawasan Industri Rungkut Blok C-12, Surabaya', 'Distributor resmi pipa Rucika & granit KW1 (tempo 21 hari)', true, 'usr_demo_owner', false),
  ('sup_dm_05', 'tnt_demo_gaffipos', 'CV. Elektrik & Perkakas Nusantara', 'Ibu Linda', '081333005566',
   'Jl. Kenjeran No. 114, Surabaya', 'Supplier kabel Eterna, Panasonic, Broco & perkakas tukang', true, 'usr_demo_owner', false)
ON CONFLICT (id) DO UPDATE SET nama = EXCLUDED.nama, aktif = true, deleted = false;

INSERT INTO public.pelanggan (
  id, tenant_id, kode, nama, hp, alamat, tipe, level,
  limit_kredit, tempo_hari, poin, total_belanja, aktif, saldo_deposit, created_by, deleted
) VALUES
  ('pel_dm_05', 'tnt_demo_gaffipos', 'MBR-005', 'PT. Graha Bangun Sejahtera (Kontraktor)', '081234560005',
   'Perum Grand Kediri Residence Blok A1, Kediri', 'member', 'Platinum',
   40000000, 30, 1250, 118500000, true, 5500000, 'usr_demo_owner', false),
  ('pel_dm_06', 'tnt_demo_gaffipos', 'PLG-006', 'Pak Yanto (Renovasi Rumah)', '081234560006',
   'Ds. Gurah RT 02 RW 01, Kab. Kediri', 'umum', 'Reguler',
   0, 30, 0, 1850000, true, 0, 'usr_demo_owner', false)
ON CONFLICT (id) DO UPDATE SET
  nama = EXCLUDED.nama, saldo_deposit = EXCLUDED.saldo_deposit, poin = EXCLUDED.poin, deleted = false;

INSERT INTO public.hadiah (id, tenant_id, nama, deskripsi, poin_dibutuhkan, stok, aktif, created_by, deleted)
VALUES
  ('hdh_dm_04', 'tnt_demo_gaffipos', 'Helm Proyek Safety SNI', 'Helm pengaman standar proyek konstruksi warna kuning/putih', 250, 12, true, 'usr_demo_owner', false),
  ('hdh_dm_05', 'tnt_demo_gaffipos', 'Mesin Bor Listrik 10mm', 'Bor tangan listrik 450W bonus khusus kontraktor loyal', 1500, 3, true, 'usr_demo_owner', false)
ON CONFLICT (id) DO UPDATE SET stok = EXCLUDED.stok, aktif = true, deleted = false;

-- 5. PERBAIKI STATUS PENJUALAN SEED LAMA ('selesai' -> 'final') AGAR MASUK DASHBOARD & LABA RUGI
UPDATE public.penjualan
SET status = 'final'
WHERE tenant_id = 'tnt_demo_gaffipos' AND status = 'selesai';

-- 6. PEMBELIAN KULAKAN + HUTANG SUPPLIER + CICILAN HUTANG
INSERT INTO public.pembelian (
  id, tenant_id, no_faktur, no_faktur_supplier, tanggal, supplier_id,
  subtotal, diskon, total, bayar, status_bayar, jatuh_tempo, catatan, status,
  diskon_item, ongkir, biaya_bongkar, biaya_masuk_hutang, metode_alokasi_biaya, created_by, deleted
) VALUES
  ('pbl_dm_02', 'tnt_demo_gaffipos', 'PBL-20261228-0001', 'SJ-SN-8821', '2026-12-28T10:15:00+07:00', 'sup_dm_01',
   14350000, 0, 14700000, 8000000, 'sebagian', '2027-01-18', 'Restok semen 150 sak Gresik + 100 sak Tiga Roda', 'selesai',
   0, 250000, 100000, true, 'proporsional_nilai', 'usr_demo_owner', false),
  ('pbl_dm_03', 'tnt_demo_gaffipos', 'PBL-20261230-0001', 'INV-WA-4410', '2026-12-30T14:20:00+07:00', 'sup_dm_02',
   11420000, 220000, 11200000, 0, 'belum_lunas', '2027-01-10', 'Kulakan cat dasar Base Tinting Dulux, Nippon & Jotun', 'selesai',
   0, 0, 0, false, 'proporsional_nilai', 'usr_demo_owner', false),
  ('pbl_dm_04', 'tnt_demo_gaffipos', 'PBL-20270102-0001', 'INV-RK-1109', '2027-01-02T09:40:00+07:00', 'sup_dm_04',
   15600000, 0, 15800000, 15800000, 'lunas', NULL, 'Kulakan Granit 60x60 & Pipa Rucika AW (lunas transfer)', 'selesai',
   0, 150000, 50000, false, 'proporsional_nilai', 'usr_demo_owner', false)
ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, bayar = EXCLUDED.bayar, status_bayar = EXCLUDED.status_bayar, deleted = false;

INSERT INTO public.pembelian_item (
  id, tenant_id, pembelian_id, produk_id, varian_id, nama, satuan, faktor, qty, qty_dasar,
  harga_beli, subtotal, diskon_persen, diskon_item, lokasi_masuk, qty_toko, qty_gudang, created_by, deleted
) VALUES
  ('pbi_dm_02a', 'tnt_demo_gaffipos', 'pbl_dm_02', 'prd_dm_01', '', 'Semen Gresik 40Kg', 'SAK', 1, 150, 150, 53500, 8025000, 0, 0, 'campuran', 30, 120, 'usr_demo_owner', false),
  ('pbi_dm_02b', 'tnt_demo_gaffipos', 'pbl_dm_02', 'prd_dm_02', '', 'Semen Tiga Roda 50Kg', 'SAK', 1, 96, 96, 65885, 6325000, 0, 0, 'gudang', 0, 96, 'usr_demo_owner', false),
  ('pbi_dm_03a', 'tnt_demo_gaffipos', 'pbl_dm_03', 'prd_dm_21', '', 'Dulux Catylac Interior 5Kg Base A (Mesin Tinting)', 'KLG', 1, 35, 35, 128000, 4480000, 0, 0, 'campuran', 10, 25, 'usr_demo_owner', false),
  ('pbi_dm_03b', 'tnt_demo_gaffipos', 'pbl_dm_03', 'prd_dm_22', '', 'Nippon Vinilex 5Kg Base C (Mesin Tinting)', 'KLG', 1, 25, 25, 132000, 3300000, 0, 0, 'campuran', 8, 17, 'usr_demo_owner', false),
  ('pbi_dm_03c', 'tnt_demo_gaffipos', 'pbl_dm_03', 'prd_dm_23', '', 'Jotun Majestic True Beauty 2.5L Base B (Mesin Tinting)', 'KLG', 1, 17, 17, 214118, 3640000, 0, 0, 'campuran', 5, 12, 'usr_demo_owner', false),
  ('pbi_dm_04a', 'tnt_demo_gaffipos', 'pbl_dm_04', 'prd_dm_25', '', 'Granit Lantai 60x60 Cream Polished KW1', 'DUS', 1, 100, 100, 118000, 11800000, 0, 0, 'campuran', 20, 80, 'usr_demo_owner', false),
  ('pbi_dm_04b', 'tnt_demo_gaffipos', 'pbl_dm_04', 'prd_dm_09', 'var_dm_05', 'Pipa PVC Rucika AW 4 Meter - 3/4 Inch AW', 'BTG', 1, 122, 122, 31148, 3800000, 0, 0, 'gudang', 0, 122, 'usr_demo_owner', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.hutang (
  id, tenant_id, pembelian_id, supplier_id, total, terbayar, sisa, jatuh_tempo, status, created_by, deleted
) VALUES
  ('hut_dm_01', 'tnt_demo_gaffipos', 'pbl_dm_02', 'sup_dm_01', 9700000, 3000000, 6700000, '2027-01-18', 'sebagian', 'usr_demo_owner', false),
  ('hut_dm_02', 'tnt_demo_gaffipos', 'pbl_dm_03', 'sup_dm_02', 11200000, 0, 11200000, '2027-01-10', 'belum', 'usr_demo_owner', false)
ON CONFLICT (id) DO UPDATE SET terbayar = EXCLUDED.terbayar, sisa = EXCLUDED.sisa, status = EXCLUDED.status, deleted = false;

INSERT INTO public.pembayaran (id, tenant_id, tipe, ref_id, jumlah, metode, tanggal, catatan, created_by, deleted)
VALUES
  ('byr_dm_hut01', 'tnt_demo_gaffipos', 'hutang', 'hut_dm_01', 3000000, 'transfer', '2027-01-01T11:30:00+07:00', 'Cicilan tahap 1 via BCA ke PT. Semen Nusantara', 'usr_demo_owner', false)
ON CONFLICT (id) DO NOTHING;

-- 7. PENJUALAN TERBARU (TERMASUK CAT TINTING, TEMPO PIUTANG, DEPOSIT, DESIMAL, PENGIRIMAN, & HOLD CART)
INSERT INTO public.penjualan (
  id, tenant_id, no_nota, tanggal, kasir_id, pelanggan_id,
  subtotal, diskon_tipe, diskon_nilai, diskon, pajak, pembulatan,
  total, bayar, kembalian, metode_bayar, status_bayar,
  pengiriman, alamat_kirim, status_antar, catatan, status, poin_didapat, ongkir, created_by, deleted
) VALUES
  ('pjl_dm_07', 'tnt_demo_gaffipos', 'TRX-20270102-0001', '2027-01-02T10:15:00+07:00', 'usr_demo_kasir', 'pel_dm_03',
   561000, '', 0, 0, 0, 0, 561000, 561000, 0, 'qris', 'lunas',
   'ambil', '', 'selesai', 'Mix warna mesin tinting ruang tamu & kamar utama', 'final', 56, 0, 'usr_demo_kasir', false),
  ('pjl_dm_08', 'tnt_demo_gaffipos', 'TRX-20270102-0002', '2027-01-02T14:40:00+07:00', 'usr_demo_owner', 'pel_dm_01',
   7490000, '', 0, 0, 0, 0, 7640000, 4140000, 0, 'kombinasi', 'sebagian',
   'dikirim', 'Proyek Perum Graha Asri Blok D-7, Kediri', 'sebagian', 'Kirim 2 rit: semen sudah diantar, granit menyusul besok pagi', 'final', 764, 150000, 'usr_demo_owner', false),
  ('pjl_dm_09', 'tnt_demo_gaffipos', 'TRX-20270103-0001', '2027-01-03T00:45:00+07:00', 'usr_demo_owner', 'pel_dm_05',
   5001000, '', 0, 0, 0, 0, 5101000, 5101000, 0, 'kombinasi', 'lunas',
   'dikirim', 'Perum Grand Kediri Residence Blok A1 (Kavling 14)', 'belum_dikirim', 'Jadwal kirim pagi jam 08.30 oleh Supir Dwi (Pick Up)', 'final', 1000, 100000, 'usr_demo_owner', false),
  ('pjl_dm_10', 'tnt_demo_gaffipos', 'TRX-20270103-0002', '2027-01-03T01:05:00+07:00', 'usr_demo_owner', 'pel_dm_06',
   832250, '', 0, 0, 0, 0, 832250, 850000, 17750, 'tunai', 'lunas',
   'ambil', '', 'selesai', 'Belanja eceran desimal + mix cat Jotun Space', 'final', 0, 0, 'usr_demo_owner', false),
  ('pjl_dm_11', 'tnt_demo_gaffipos', 'TRX-20270103-0003', '2027-01-03T01:15:00+07:00', 'usr_demo_kasir', 'pel_dm_02',
   2400000, '', 0, 0, 0, 0, 2400000, 0, 0, 'tempo', 'belum_lunas',
   'dikirim', 'Proyek Ruko Simpang Lima Gumul, Kediri', 'selesai', 'Tempo 2 hari (tagihan proyek mandor)', 'final', 0, 0, 'usr_demo_kasir', false),
  ('pjl_dm_hold_01', 'tnt_demo_gaffipos', 'HOLD-20270103-0001', '2027-01-03T01:20:00+07:00', 'usr_demo_owner', 'pel_dm_02',
   1127500, '', 0, 0, 0, 0, 1127500, 0, 0, '', 'belum_lunas',
   'ambil', '', 'belum_dikirim', 'Menunggu konfirmasi jumlah sak tambahan dari tukang', 'pending', 0, 0, 'usr_demo_owner', false)
ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, total = EXCLUDED.total, bayar = EXCLUDED.bayar, status_bayar = EXCLUDED.status_bayar, deleted = false;

INSERT INTO public.penjualan_item (
  id, tenant_id, penjualan_id, produk_id, varian_id, nama, satuan, faktor, qty, qty_dasar, qty_dibawa,
  tipe_harga, harga_asli, harga, hpp, kode_warna, biaya_tinta, hpp_tinta,
  diskon_tipe, diskon_nilai, diskon, subtotal, lokasi_stok, created_by, deleted
) VALUES
  -- pjl_dm_07: Transaksi Cat Tinting 2 Warna Berbeda dalam 1 Nota!
  ('pji_dm_07a', 'tnt_demo_gaffipos', 'pjl_dm_07', 'prd_dm_21', '', 'Dulux Catylac Interior 5Kg Base A (Mesin Tinting) [Warna: 30YY 78/035 - Warm Cream]', 'KLG', 1, 2, 2, 2,
   'tinting', 172000, 172000, 141000, '30YY 78/035 - Warm Cream', 20000, 13000, '', 0, 0, 344000, 'toko', 'usr_demo_kasir', false),
  ('pji_dm_07b', 'tnt_demo_gaffipos', 'pjl_dm_07', 'prd_dm_21', '', 'Dulux Catylac Interior 5Kg Base A (Mesin Tinting) [Warna: 50BG 62/110 - Sky Blue]', 'KLG', 1, 1, 1, 1,
   'tinting', 184000, 184000, 148800, '50BG 62/110 - Sky Blue', 32000, 20800, '', 0, 0, 184000, 'toko', 'usr_demo_kasir', false),
  ('pji_dm_07c', 'tnt_demo_gaffipos', 'pjl_dm_07', 'prd_dm_18', '', 'Kuas Cat Eterna 3 Inch Gagang Kayu', 'PCS', 1, 2, 2, 2,
   'ritel', 16500, 16500, 11000, '', 0, 0, '', 0, 0, 33000, 'toko', 'usr_demo_kasir', false),
  -- pjl_dm_08: Tempo Proyek + Pengiriman Sebagian
  ('pji_dm_08a', 'tnt_demo_gaffipos', 'pjl_dm_08', 'prd_dm_01', '', 'Semen Gresik 40Kg', 'SAK', 1, 40, 40, 40,
   'grosir', 62000, 59500, 53500, '', 0, 0, '', 0, 0, 2380000, 'gudang', 'usr_demo_owner', false),
  ('pji_dm_08b', 'tnt_demo_gaffipos', 'pjl_dm_08', 'prd_dm_25', '', 'Granit Lantai 60x60 Cream Polished KW1', 'DUS', 1, 25, 25, 10,
   'grosir', 148000, 148000, 118000, '', 0, 0, '', 0, 0, 3700000, 'gudang', 'usr_demo_owner', false),
  ('pji_dm_08c', 'tnt_demo_gaffipos', 'pjl_dm_08', 'prd_dm_13', '', 'Besi Beton 10mm Full SNI (12 Meter)', 'BTG', 1, 20, 20, 20,
   'grosir', 74000, 70500, 61000, '', 0, 0, '', 0, 0, 1410000, 'gudang', 'usr_demo_owner', false),
  -- pjl_dm_09: Deposit + Transfer + Cat Tinting Nippon + Belum Dikirim
  ('pji_dm_09a', 'tnt_demo_gaffipos', 'pjl_dm_09', 'prd_dm_02', '', 'Semen Tiga Roda 50Kg', 'SAK', 1, 50, 50, 0,
   'grosir', 76000, 73000, 66000, '', 0, 0, '', 0, 0, 3650000, 'gudang', 'usr_demo_owner', false),
  ('pji_dm_09b', 'tnt_demo_gaffipos', 'pjl_dm_09', 'prd_dm_03', '', 'Pasir Lumajang Cor / Pasang (1 Pick Up)', 'RIT', 1, 3, 3, 0,
   'grosir', 340000, 325000, 265000, '', 0, 0, '', 0, 0, 975000, 'gudang', 'usr_demo_owner', false),
  ('pji_dm_09c', 'tnt_demo_gaffipos', 'pjl_dm_09', 'prd_dm_22', '', 'Nippon Vinilex 5Kg Base C (Mesin Tinting) [Warna: NP N 1998P - Ash Grey]', 'KLG', 1, 2, 2, 0,
   'tinting', 188000, 188000, 151500, 'NP N 1998P - Ash Grey', 30000, 19500, '', 0, 0, 376000, 'toko', 'usr_demo_owner', false),
  -- pjl_dm_10: Qty Desimal (3.5 kg & 15.5 m) + Cat Tinting Jotun
  ('pji_dm_10a', 'tnt_demo_gaffipos', 'pjl_dm_10', 'prd_dm_11', '', 'Paku Kayu Campur 5cm - 10cm (Kiloan)', 'KG', 1, 3.5, 3.5, 3.5,
   'ritel', 24000, 24000, 17500, '', 0, 0, '', 0, 0, 84000, 'toko', 'usr_demo_owner', false),
  ('pji_dm_10b', 'tnt_demo_gaffipos', 'pjl_dm_10', 'prd_dm_16', '', 'Kabel Listrik Eterna NYM 2x1.5mm (Meteran)', 'MTR', 1, 15.5, 15.5, 15.5,
   'ritel', 11500, 11500, 8200, '', 0, 0, '', 0, 0, 178250, 'toko', 'usr_demo_owner', false),
  ('pji_dm_10c', 'tnt_demo_gaffipos', 'pjl_dm_10', 'prd_dm_23', '', 'Jotun Majestic True Beauty 2.5L Base B (Mesin Tinting) [Warna: JOT 10678 - Space]', 'KLG', 1, 2, 2, 2,
   'tinting', 285000, 285000, 234500, 'JOT 10678 - Space', 30000, 19500, '', 0, 0, 570000, 'toko', 'usr_demo_owner', false),
  -- pjl_dm_11: Tempo Jatuh Tempo Terdekat
  ('pji_dm_11a', 'tnt_demo_gaffipos', 'pjl_dm_11', 'prd_dm_15', '', 'Mortar Perekat Bata Ringan MU-380 40Kg', 'SAK', 1, 20, 20, 20,
   'grosir', 105000, 99000, 86000, '', 0, 0, '', 0, 0, 1980000, 'gudang', 'usr_demo_kasir', false),
  ('pji_dm_11b', 'tnt_demo_gaffipos', 'pjl_dm_11', 'prd_dm_09', 'var_dm_05', 'Pipa PVC Rucika AW 4 Meter - 3/4 Inch AW', 'BTG', 1, 10, 10, 10,
   'ritel', 42000, 42000, 31000, '', 0, 0, '', 0, 0, 420000, 'toko', 'usr_demo_kasir', false),
  -- pjl_dm_hold_01: Transaksi Ditahan (Hold Cart)
  ('pji_dm_h01a', 'tnt_demo_gaffipos', 'pjl_dm_hold_01', 'prd_dm_01', '', 'Semen Gresik 40Kg', 'SAK', 1, 15, 15, 15,
   'grosir', 62000, 59500, 53500, '', 0, 0, '', 0, 0, 892500, 'toko', 'usr_demo_owner', false),
  ('pji_dm_h01b', 'tnt_demo_gaffipos', 'pjl_dm_hold_01', 'prd_dm_12', '', 'Kawat Bendrat / Kawat Beton (Kiloan)', 'KG', 1, 10, 10, 10,
   'grosir', 26000, 23500, 19000, '', 0, 0, '', 0, 0, 235000, 'toko', 'usr_demo_owner', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.penjualan_bayar (id, tenant_id, penjualan_id, metode, jumlah, referensi, created_by, deleted)
VALUES
  ('pjb_dm_07', 'tnt_demo_gaffipos', 'pjl_dm_07', 'qris', 561000, 'QRIS-20270102-881', 'usr_demo_kasir', false),
  ('pjb_dm_08a', 'tnt_demo_gaffipos', 'pjl_dm_08', 'transfer', 2640000, 'TRF-BCA-0201', 'usr_demo_owner', false),
  ('pjb_dm_08b', 'tnt_demo_gaffipos', 'pjl_dm_08', 'tempo', 5000000, '', 'usr_demo_owner', false),
  ('pjb_dm_09a', 'tnt_demo_gaffipos', 'pjl_dm_09', 'deposit', 3000000, 'DEP-20270103-0001', 'usr_demo_owner', false),
  ('pjb_dm_09b', 'tnt_demo_gaffipos', 'pjl_dm_09', 'transfer', 2101000, 'TRF-BRI-0301', 'usr_demo_owner', false),
  ('pjb_dm_10', 'tnt_demo_gaffipos', 'pjl_dm_10', 'tunai', 832250, '', 'usr_demo_owner', false),
  ('pjb_dm_11', 'tnt_demo_gaffipos', 'pjl_dm_11', 'tempo', 2400000, '', 'usr_demo_kasir', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.piutang (id, tenant_id, penjualan_id, pelanggan_id, total, terbayar, sisa, jatuh_tempo, status, created_by, deleted)
VALUES
  ('ptg_dm_02', 'tnt_demo_gaffipos', 'pjl_dm_08', 'pel_dm_01', 5000000, 1500000, 3500000, '2027-02-01', 'sebagian', 'usr_demo_owner', false),
  ('ptg_dm_03', 'tnt_demo_gaffipos', 'pjl_dm_11', 'pel_dm_02', 2400000, 0, 2400000, '2027-01-05', 'belum', 'usr_demo_kasir', false)
ON CONFLICT (id) DO UPDATE SET terbayar = EXCLUDED.terbayar, sisa = EXCLUDED.sisa, status = EXCLUDED.status, deleted = false;

INSERT INTO public.pembayaran (id, tenant_id, tipe, ref_id, jumlah, metode, tanggal, catatan, created_by, deleted)
VALUES
  ('byr_dm_ptg02', 'tnt_demo_gaffipos', 'piutang', 'ptg_dm_02', 1500000, 'tunai', '2027-01-03T00:55:00+07:00', 'Cicilan ke-1 piutang proyek Graha Asri (tunai ke kasir)', 'usr_demo_owner', false)
ON CONFLICT (id) DO NOTHING;

-- 8. PENAWARAN HARGA / RAB PROYEK
INSERT INTO public.penawaran (
  id, tenant_id, no_penawaran, tanggal, berlaku_sampai, kasir_id, kasir_nama,
  pelanggan_id, pelanggan_nama, pelanggan_hp, alamat_kirim, judul_proyek,
  subtotal, diskon_tipe, diskon_nilai, diskon, ongkir, total, pengiriman, catatan,
  items_json, status, penjualan_id, no_nota_konversi, created_by, deleted
) VALUES
  ('pnw_dm_01', 'tnt_demo_gaffipos', 'RAB-20270102-0001', '2027-01-02T15:00:00+07:00', '2027-01-16',
   'usr_demo_owner', 'Pemilik Demo', 'pel_dm_01', 'CV. Karya Mandiri Konstruksi (Pak Hendra)', '081234560001',
   'Jl. Ahmad Yani No. 45, Kota Kediri', 'Renovasi Ruko 2 Lantai Jl. Ahmad Yani',
   18600000, '', 0, 0, 150000, 18750000, 'dikirim', 'Harga berlaku 14 hari, termasuk kirim wilayah Kediri Kota',
   '[
     {"produk_id":"prd_dm_01","varian_id":"","nama":"Semen Gresik 40Kg","satuan":"SAK","faktor":1,"qty":100,"harga":59500,"subtotal":5950000},
     {"produk_id":"prd_dm_25","varian_id":"","nama":"Granit Lantai 60x60 Cream Polished KW1","satuan":"DUS","faktor":1,"qty":60,"harga":140000,"subtotal":8400000},
     {"produk_id":"prd_dm_21","varian_id":"","nama":"Dulux Catylac Interior 5Kg Base A (Mesin Tinting) [Warna: Putih Gading]","satuan":"KLG","faktor":1,"qty":25,"harga":170000,"subtotal":4250000}
   ]'::jsonb, 'aktif', '', '', 'usr_demo_owner', false),
  ('pnw_dm_02', 'tnt_demo_gaffipos', 'RAB-20261229-0001', '2026-12-29T11:20:00+07:00', '2027-01-12',
   'usr_demo_kasir', 'Rina Kartika (Kasir)', 'pel_dm_04', 'Bu Ratna (Proyek Kos Putri)', '081234560004',
   'Jl. Brawijaya Gang 3, Kediri', 'Pengecatan & Keramik Kos Putri Tahap 2',
   3525000, '', 0, 0, 0, 3525000, 'ambil', 'Sudah disetujui dan dikonversi ke nota',
   '[
     {"produk_id":"prd_dm_14","varian_id":"","nama":"Keramik Lantai 40x40 Putih Polos KW1","satuan":"DUS","faktor":1,"qty":35,"harga":58500,"subtotal":2047500},
     {"produk_id":"prd_dm_05","varian_id":"var_dm_01","nama":"Cat Anti Bocor No Drop 4Kg - Putih (002)","satuan":"KLG","faktor":1,"qty":7,"harga":211071,"subtotal":1477500}
   ]'::jsonb, 'dikonversi', 'pj_dm_04', 'INV-DEMO-0004', 'usr_demo_kasir', false)
ON CONFLICT (id) DO NOTHING;

-- 9. DEPOSIT LOG, POIN LOG, & PENUKARAN HADIAH
INSERT INTO public.deposit_log (id, tenant_id, no_bukti, pelanggan_id, jenis, metode, jumlah, saldo, ref_id, catatan, created_by, deleted)
VALUES
  ('dpl_dm_01', 'tnt_demo_gaffipos', 'DEP-20261227-0001', 'pel_dm_01', 'topup', 'transfer', 3500000, 3500000, 'TRF-DEP-01', 'Titipan dana material proyek Perum Graha Asri', 'usr_demo_owner', false),
  ('dpl_dm_02', 'tnt_demo_gaffipos', 'DEP-20261230-0001', 'pel_dm_05', 'topup', 'transfer', 8500000, 8500000, 'TRF-DEP-05', 'Deposit awal proyek Grand Kediri Residence', 'usr_demo_owner', false),
  ('dpl_dm_03', 'tnt_demo_gaffipos', 'DEP-20270103-0001', 'pel_dm_05', 'pakai', 'deposit', -3000000, 5500000, 'TRX-20270103-0001', 'Pembayaran nota TRX-20270103-0001', 'usr_demo_owner', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.poin_log (id, tenant_id, pelanggan_id, jumlah, jenis, ref_id, saldo, created_by, deleted)
VALUES
  ('pnl_dm_01', 'tnt_demo_gaffipos', 'pel_dm_01', 764, 'dapat', 'TRX-20270102-0002', 1040, 'usr_demo_owner', false),
  ('pnl_dm_02', 'tnt_demo_gaffipos', 'pel_dm_01', -200, 'tukar', 'TKR-20270102-0001', 840, 'usr_demo_owner', false),
  ('pnl_dm_03', 'tnt_demo_gaffipos', 'pel_dm_05', 1000, 'dapat', 'TRX-20270103-0001', 1250, 'usr_demo_owner', false),
  ('pnl_dm_04', 'tnt_demo_gaffipos', 'pel_dm_03', 56, 'dapat', 'TRX-20270102-0001', 429, 'usr_demo_kasir', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.penukaran_hadiah (id, tenant_id, no_tukar, pelanggan_id, hadiah_id, qty, poin, catatan, created_by, deleted)
VALUES
  ('tkr_dm_01', 'tnt_demo_gaffipos', 'TKR-20270102-0001', 'pel_dm_01', 'hdh_dm_02', 1, 200, 'Ditukar langsung oleh Pak Hendra di meja kasir', 'usr_demo_owner', false),
  ('tkr_dm_02', 'tnt_demo_gaffipos', 'TKR-20261230-0001', 'pel_dm_02', 'hdh_dm_01', 2, 300, 'Bonus kaos untuk tukang proyek Mandor Slamet', 'usr_demo_kasir', false)
ON CONFLICT (id) DO NOTHING;

-- 10. GUDANG: MUTASI LOKASI, KARTU STOK, OPNAME, BARANG RUSAK, & RETUR
INSERT INTO public.mutasi_lokasi (
  id, tenant_id, no_mutasi, tanggal, arah, asal, tujuan, pembawa, catatan,
  total_item, total_qty_dasar, items_json, status, created_by, deleted
) VALUES
  ('mts_dm_01', 'tnt_demo_gaffipos', 'TRF-20270101-0001', '2027-01-01T08:30:00+07:00',
   'gudang_ke_toko', 'gudang', 'toko', 'Dwi Prasetyo', 'Isi ulang stok etalase pagi',
   2, 38, '[{"produk_id":"prd_dm_01","nama":"Semen Gresik 40Kg","satuan":"SAK","qty":30},{"produk_id":"prd_dm_21","nama":"Dulux Catylac Interior 5Kg Base A (Mesin Tinting)","satuan":"KLG","qty":8}]'::jsonb,
   'selesai', 'usr_demo_admin', false),
  ('mts_dm_02', 'tnt_demo_gaffipos', 'TRF-20270102-0001', '2027-01-02T16:10:00+07:00',
   'toko_ke_gudang', 'toko', 'gudang', 'Heri Susanto', 'Rapikan kelebihan tumpukan keramik depan ke gudang belakang',
   1, 15, '[{"produk_id":"prd_dm_14","nama":"Keramik Lantai 40x40 Putih Polos KW1","satuan":"DUS","qty":15}]'::jsonb,
   'selesai', 'usr_demo_admin', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.kartu_stok (
  id, tenant_id, produk_id, varian_id, tipe, qty, saldo, hpp, ref_id, user_id,
  keterangan, lokasi, saldo_toko, saldo_gudang, created_at, created_by, deleted
) VALUES
  ('kst_dm_01', 'tnt_demo_gaffipos', 'prd_dm_01', '', 'beli', 150, 224, 53500, 'PBL-20261228-0001', 'usr_demo_owner', 'Pembelian Semen Gresik 40Kg', 'gudang', 44, 180, '2026-12-28T10:15:00+07:00', 'usr_demo_owner', false),
  ('kst_dm_02', 'tnt_demo_gaffipos', 'prd_dm_21', '', 'beli', 35, 43, 128000, 'PBL-20261230-0001', 'usr_demo_owner', 'Pembelian Dulux Base A Tinting', 'gudang', 17, 26, '2026-12-30T14:20:00+07:00', 'usr_demo_owner', false),
  ('kst_dm_03', 'tnt_demo_gaffipos', 'prd_dm_21', '', 'jual', -3, 40, 128000, 'TRX-20270102-0001', 'usr_demo_kasir', 'Penjualan Cat Tinting TRX-20270102-0001 (2 warna)', 'toko', 14, 26, '2027-01-02T10:15:00+07:00', 'usr_demo_kasir', false),
  ('kst_dm_04', 'tnt_demo_gaffipos', 'prd_dm_01', '', 'jual', -40, 184, 53500, 'TRX-20270102-0002', 'usr_demo_owner', 'Penjualan TRX-20270102-0002', 'gudang', 44, 140, '2027-01-02T14:40:00+07:00', 'usr_demo_owner', false),
  ('kst_dm_05', 'tnt_demo_gaffipos', 'prd_dm_14', '', 'rusak', -2, 140, 49000, 'RSK-20270101-0001', 'usr_demo_admin', 'Keramik pecah saat bongkar muat', 'gudang', 25, 115, '2027-01-01T13:15:00+07:00', 'usr_demo_admin', false),
  ('kst_dm_06', 'tnt_demo_gaffipos', 'prd_dm_11', '', 'opname', -0.5, 119.5, 17500, 'OP-20270101-0001', 'usr_demo_owner', 'Stok Opname susut timbangan paku kiloan', 'toko', 44.5, 75, '2027-01-01T17:10:00+07:00', 'usr_demo_owner', false),
  ('kst_dm_07', 'tnt_demo_gaffipos', 'prd_dm_22', '', 'jual', -2, 28, 132000, 'TRX-20270103-0001', 'usr_demo_owner', 'Penjualan Cat Tinting Nippon Ash Grey', 'toko', 10, 18, '2027-01-03T00:45:00+07:00', 'usr_demo_owner', false),
  ('kst_dm_08', 'tnt_demo_gaffipos', 'prd_dm_23', '', 'jual', -2, 18, 215000, 'TRX-20270103-0002', 'usr_demo_owner', 'Penjualan Cat Tinting Jotun Space', 'toko', 6, 12, '2027-01-03T01:05:00+07:00', 'usr_demo_owner', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.opname (
  id, tenant_id, no_opname, tanggal, produk_id, varian_id, qty_sistem, qty_fisik, selisih,
  alasan, status, disetujui_oleh, disetujui_at, lokasi, created_by, deleted
) VALUES
  ('opn_dm_01', 'tnt_demo_gaffipos', 'OP-20270101-0001', '2027-01-01T17:10:00+07:00', 'prd_dm_11', '',
   45, 44.5, -0.5, 'Susut timbangan eceran paku kiloan akhir bulan', 'disetujui', 'usr_demo_owner', '2027-01-01T17:15:00+07:00', 'toko', 'usr_demo_admin', false),
  ('opn_dm_02', 'tnt_demo_gaffipos', 'OP-20270103-0001', '2027-01-03T00:30:00+07:00', 'prd_dm_01', '',
   140, 139, -1, '1 sak sobek bagian sudut saat penataan palet gudang (menunggu persetujuan owner)', 'draft', '', NULL, 'gudang', 'usr_demo_admin', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.barang_rusak (
  id, tenant_id, no_rusak, tanggal, produk_id, varian_id, nama, satuan, faktor, qty, qty_dasar,
  lokasi, kategori_rusak, tindak_lanjut, hpp, nilai_kerugian, foto_url, keterangan, status,
  pelapor_id, pelapor_nama, disetujui_oleh, disetujui_at, klaim_status, klaim_at, klaim_catatan, created_by, deleted
) VALUES
  ('rsk_dm_01', 'tnt_demo_gaffipos', 'RSK-20270101-0001', '2027-01-01T13:15:00+07:00', 'prd_dm_14', '',
   'Keramik Lantai 40x40 Putih Polos KW1', 'DUS', 1, 2, 2, 'gudang', 'Pecah / Rusak Fisik', 'write_off',
   49000, 98000, '', '2 dus sudut pecah saat pemindahan palet', 'disetujui',
   'usr_demo_admin', 'Budi Santoso (Admin)', 'usr_demo_owner', '2027-01-01T14:00:00+07:00', '', NULL, '', 'usr_demo_admin', false),
  ('rsk_dm_02', 'tnt_demo_gaffipos', 'RSK-20270102-0001', '2027-01-02T11:45:00+07:00', 'prd_dm_05', 'var_dm_01',
   'Cat Anti Bocor No Drop 4Kg - Putih (002)', 'KLG', 1, 1, 1, 'toko', 'Kemasan Bocor / Penyok Pabrik', 'klaim_supplier',
   178000, 178000, '', 'Tutup kaleng cacat segel pabrik — diajukan klaim tukar ke CV. Warna Abadi', 'disetujui',
   'usr_demo_admin', 'Budi Santoso (Admin)', 'usr_demo_owner', '2027-01-02T12:10:00+07:00', '', NULL, '', 'usr_demo_admin', false),
  ('rsk_dm_03', 'tnt_demo_gaffipos', 'RSK-20270103-0001', '2027-01-03T00:25:00+07:00', 'prd_dm_02', '',
   'Semen Tiga Roda 50Kg', 'SAK', 1, 1, 1, 'gudang', 'Kedaluwarsa / Mengeras', 'write_off',
   66000, 66000, '', '1 sak mengeras terkena tampias hujan di dekat pintu gudang', 'diajukan',
   'usr_demo_admin', 'Budi Santoso (Admin)', '', NULL, '', NULL, '', 'usr_demo_admin', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.retur (
  id, tenant_id, no_retur, tipe, ref_id, pihak_id, tanggal, total, metode_refund, alasan,
  status, disetujui_oleh, disetujui_at, lokasi, created_by, deleted
) VALUES
  ('ret_dm_01', 'tnt_demo_gaffipos', 'RTR-20270101-0001', 'jual', 'pj_dm_04', 'pel_dm_04',
   '2027-01-01T15:30:00+07:00', 124000, 'kas', 'Kelebihan 2 dus keramik kondisi utuh belum dibuka',
   'disetujui', 'usr_demo_owner', '2027-01-01T15:40:00+07:00', 'toko', 'usr_demo_kasir', false),
  ('ret_dm_02', 'tnt_demo_gaffipos', 'RTR-20270102-0001', 'beli', 'pbl_dm_04', 'sup_dm_04',
   '2027-01-02T16:45:00+07:00', 93444, 'potong_hutang', '3 batang pipa 3/4 inch ujung retak saat kirim dari ekspedisi',
   'diajukan', '', NULL, 'gudang', 'usr_demo_admin', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.retur_item (
  id, tenant_id, retur_id, ref_item_id, produk_id, varian_id, nama, satuan, faktor, qty, qty_dasar, harga, hpp, subtotal, created_by, deleted
) VALUES
  ('rti_dm_01', 'tnt_demo_gaffipos', 'ret_dm_01', '', 'prd_dm_14', '', 'Keramik Lantai 40x40 Putih Polos KW1', 'DUS', 1, 2, 2, 62000, 49000, 124000, 'usr_demo_kasir', false),
  ('rti_dm_02', 'tnt_demo_gaffipos', 'ret_dm_02', 'pbi_dm_04b', 'prd_dm_09', 'var_dm_05', 'Pipa PVC Rucika AW 4 Meter - 3/4 Inch AW', 'BTG', 1, 3, 3, 31148, 31148, 93444, 'usr_demo_admin', false)
ON CONFLICT (id) DO NOTHING;

-- 11. SHIFT KASIR, BIAYA OPERASIONAL, & TUTUP BUKU (HARIAN + BULANAN DES 2026)
INSERT INTO public.shift_kasir (
  id, tenant_id, no_shift, kasir_id, kasir_nama, waktu_buka, waktu_tutup, status, modal_awal,
  total_transaksi, total_penjualan, total_tunai, total_transfer, total_tempo, total_deposit_pakai,
  total_diskon, total_piutang_tunai, total_deposit_tunai, total_tarik_deposit_tunai, total_refund_tunai,
  total_biaya_kasir, total_kasbon_keluar, total_kasbon_masuk, kas_sistem, kas_fisik, selisih,
  catatan_buka, catatan_tutup, ditutup_oleh, ditutup_oleh_nama, created_by, deleted
) VALUES
  ('shf_dm_02', 'tnt_demo_gaffipos', 'SHF-20270101-0001', 'usr_demo_kasir', 'Rina Kartika (Kasir)',
   '2027-01-01T08:00:00+07:00', '2027-01-01T17:15:00+07:00', 'ditutup', 500000,
   2, 585100, 585100, 0, 0, 0, 0, 0, 0, 0, 124000, 65000, 0, 0, 896100, 896100, 0,
   'Modal laci pagi uang pecahan kecil', 'Tutup shift sore kas laci pas 100%', 'usr_demo_kasir', 'Rina Kartika (Kasir)', 'usr_demo_kasir', false),
  ('shf_dm_03', 'tnt_demo_gaffipos', 'SHF-20270102-0001', 'usr_demo_kasir', 'Rina Kartika (Kasir)',
   '2027-01-02T08:00:00+07:00', '2027-01-02T17:20:00+07:00', 'ditutup', 500000,
   2, 8201000, 0, 3201000, 5000000, 0, 0, 0, 0, 0, 0, 85000, 0, 0, 415000, 420000, 5000,
   'Shift reguler Jumat', 'Lebih Rp 5.000 dari kembalian koin pelanggan', 'usr_demo_owner', 'Pemilik Demo', 'usr_demo_kasir', false),
  ('shf_dm_04', 'tnt_demo_gaffipos', 'SHF-20270103-0001', 'usr_demo_owner', 'Pemilik Demo',
   '2027-01-03T00:15:00+07:00', NULL, 'aktif', 500000,
   0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
   'Shift aktif operasional harian TB. DEMO POS KASIR', '', '', '', 'usr_demo_owner', false)
ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, deleted = false;

INSERT INTO public.biaya (
  id, tenant_id, no_transaksi, tanggal, kategori, nominal, keterangan,
  sumber_dana, shift_id, user_id, user_nama, bukti_url, status, created_by, deleted
) VALUES
  ('bya_dm_04', 'tnt_demo_gaffipos', 'BYA-20261231-0001', '2026-12-31T16:30:00+07:00', 'Listrik, Air & Internet', 685000,
   'Tagihan PLN toko + WiFi IndiHome kasir Desember 2026', 'kas_toko', '', 'usr_demo_owner', 'Pemilik Demo', '', 'aktif', 'usr_demo_owner', false),
  ('bya_dm_05', 'tnt_demo_gaffipos', 'BYA-20270101-0001', '2027-01-01T11:20:00+07:00', 'BBM & Pengiriman', 65000,
   'Isi Pertalite Pick-Up L300 kirim material area Gurah', 'kas_kasir', 'shf_dm_02', 'usr_demo_kasir', 'Rina Kartika (Kasir)', '', 'aktif', 'usr_demo_kasir', false),
  ('bya_dm_06', 'tnt_demo_gaffipos', 'BYA-20270102-0001', '2027-01-02T13:10:00+07:00', 'Perawatan Mesin & Alat', 85000,
   'Pembersihan nozzle & kalibrasi rutin mesin cat tinting', 'kas_kasir', 'shf_dm_03', 'usr_demo_kasir', 'Rina Kartika (Kasir)', '', 'aktif', 'usr_demo_kasir', false),
  ('bya_dm_07', 'tnt_demo_gaffipos', 'BYA-20270102-0002', '2027-01-02T15:00:00+07:00', 'ATK & Kertas Struk', 90000,
   'Beli 2 pak kertas thermal 58mm & nota surat jalan', 'kas_toko', '', 'usr_demo_admin', 'Budi Santoso (Admin)', '', 'aktif', 'usr_demo_admin', false),
  -- Biaya Gaji Pegawai Desember 2026 (terhubung langsung dengan penggajian_pegawai)
  ('bya_dm_gaji_01', 'tnt_demo_gaffipos', 'BYA-20261231-0011', '2026-12-31T17:00:00+07:00', 'Gaji & Upah Pegawai', 3325000, 'Pembayaran Slip Gaji SLIP-202612-0001 — Rina Kartika (Desember 2026)', 'kas_toko', '', 'usr_demo_owner', 'Pemilik Demo', '', 'aktif', 'usr_demo_owner', false),
  ('bya_dm_gaji_02', 'tnt_demo_gaffipos', 'BYA-20261231-0012', '2026-12-31T17:02:00+07:00', 'Gaji & Upah Pegawai', 3440000, 'Pembayaran Slip Gaji SLIP-202612-0002 — Dwi Prasetyo (Desember 2026, potong kasbon Rp 600.000)', 'kas_toko', '', 'usr_demo_owner', 'Pemilik Demo', '', 'aktif', 'usr_demo_owner', false),
  ('bya_dm_gaji_03', 'tnt_demo_gaffipos', 'BYA-20261231-0013', '2026-12-31T17:04:00+07:00', 'Gaji & Upah Pegawai', 4426000, 'Pembayaran Slip Gaji SLIP-202612-0003 — Budi Santoso (Desember 2026)', 'kas_toko', '', 'usr_demo_owner', 'Pemilik Demo', '', 'aktif', 'usr_demo_owner', false),
  ('bya_dm_gaji_04', 'tnt_demo_gaffipos', 'BYA-20261231-0014', '2026-12-31T17:06:00+07:00', 'Gaji & Upah Pegawai', 3296000, 'Pembayaran Slip Gaji SLIP-202612-0004 — Siti Aminah (Desember 2026)', 'kas_toko', '', 'usr_demo_owner', 'Pemilik Demo', '', 'aktif', 'usr_demo_owner', false),
  ('bya_dm_gaji_05', 'tnt_demo_gaffipos', 'BYA-20261231-0015', '2026-12-31T17:08:00+07:00', 'Gaji & Upah Pegawai', 2985000, 'Pembayaran Slip Gaji SLIP-202612-0005 — Heri Susanto (Desember 2026)', 'kas_toko', '', 'usr_demo_owner', 'Pemilik Demo', '', 'aktif', 'usr_demo_owner', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.tutup_buku (
  id, tenant_id, periode, tipe, status, waktu_tutup, ditutup_oleh, ditutup_oleh_nama,
  omset_kotor, total_diskon, omset_bersih, total_hpp, laba_kotor, total_biaya, laba_bersih,
  margin_persen, total_transaksi, total_pembelian, arus_kas_masuk, arus_kas_keluar, arus_kas_bersih,
  saldo_piutang, saldo_hutang, valuasi_stok, selisih_shift, setoran_owner, sisa_modal_besok, catatan,
  snapshot_json, created_by, deleted
) VALUES
  ('tbk_dm_202612', 'tnt_demo_gaffipos', '2026-12', 'bulanan', 'terkunci', '2026-12-31T21:00:00+07:00',
   'usr_demo_owner', 'Pemilik Demo',
   68450000, 850000, 67600000, 52100000, 15500000, 8420000, 7080000,
   10.47, 86, 27550000, 64200000, 48900000, 15300000,
   5900000, 17900000, 64850000, 0, 5000000, 500000, 'Tutup buku akhir tahun Desember 2026 — seluruh stok & kas cocok.',
   '{"catatan":"Periode Desember 2026 terkunci rapi"}'::jsonb, 'usr_demo_owner', false),
  ('tbk_dm_20270102', 'tnt_demo_gaffipos', '2027-01-02', 'harian', 'selesai', '2027-01-02T17:45:00+07:00',
   'usr_demo_owner', 'Pemilik Demo',
   8201000, 0, 8201000, 6414800, 1786200, 175000, 1611200,
   19.65, 2, 15800000, 3201000, 15975000, -12774000,
   5900000, 17900000, 68200000, 5000, 2500000, 500000, 'Tutup harian EOD Jumat 2 Januari 2027 — modal laci besok Rp 500.000',
   '{"saran_modal_besok":500000}'::jsonb, 'usr_demo_owner', false)
ON CONFLICT (id) DO NOTHING;

-- 12. MANAJEMEN SDM / KARYAWAN FULL LENGKAP: 5 PEGAWAI, ABSENSI ~100 BARIS, KASBON + CICILAN, & SLIP GAJI
UPDATE public.pegawai
SET user_id = 'usr_demo_kasir',
    hp = '081233440001',
    alamat = 'Jl. Joyoboyo No. 12, Kediri',
    tarif_lembur = 18000,
    jam_masuk_std = '08:00',
    jam_pulang_std = '17:00',
    toleransi_telat = 10,
    tanggal_masuk = '2025-03-01',
    catatan = 'Kasir senior & penanggung jawab shift kasir harian'
WHERE id = 'pgw_dm_01' AND tenant_id = 'tnt_demo_gaffipos';

UPDATE public.pegawai
SET hp = '081233440002',
    alamat = 'Ds. Sukorejo RT 03 RW 02, Gurah, Kediri',
    gaji_pokok = 115000,
    uang_makan = 25000,
    tarif_lembur = 18000,
    jam_masuk_std = '08:00',
    jam_pulang_std = '17:00',
    toleransi_telat = 10,
    tanggal_masuk = '2025-06-15',
    catatan = 'Supir Pick Up L300 & pengiriman proyek'
WHERE id = 'pgw_dm_02' AND tenant_id = 'tnt_demo_gaffipos';

INSERT INTO public.pegawai (
  id, tenant_id, kode, nama, jabatan, hp, alamat, user_id, pin_hash, salt,
  skema_gaji, gaji_pokok, uang_makan, tarif_lembur, jam_masuk_std, jam_pulang_std,
  toleransi_telat, tanggal_masuk, aktif, catatan, created_by, deleted
) VALUES
  ('pgw_dm_03', 'tnt_demo_gaffipos', 'PGW-003', 'Budi Santoso', 'Kepala Toko & Admin Stok',
   '081233440003', 'Jl. Soekarno Hatta No. 41, Kediri', 'usr_demo_admin',
   '8ebca01070142b097b3d7279c5857463a29e7f82b1290d705185665fd74747a8',
   '8397301339c11e7616c873d4e8673d1b',
   'bulanan', 3400000, 30000, 22000, '08:00', '17:00', 10, '2024-08-01', true,
   'Koordinator operasional gudang, kulakan supplier, & stok opname', 'usr_demo_owner', false),
  ('pgw_dm_04', 'tnt_demo_gaffipos', 'PGW-004', 'Siti Aminah', 'Operator Mesin Cat Tinting & Kasir 2',
   '081233440004', 'Ds. Banyuanyar RT 04 RW 02, Gurah, Kediri', '',
   '8ebca01070142b097b3d7279c5857463a29e7f82b1290d705185665fd74747a8',
   '8397301339c11e7616c873d4e8673d1b',
   'bulanan', 2500000, 25000, 18000, '08:00', '17:00', 10, '2025-09-10', true,
   'Spesialis mix warna mesin cat tinting Dulux/Nippon/Jotun & backup kasir', 'usr_demo_owner', false),
  ('pgw_dm_05', 'tnt_demo_gaffipos', 'PGW-005', 'Heri Susanto', 'Kernet Bongkar Muat & Gudang',
   '081233440005', 'Ds. Adan-Adan RT 01 RW 03, Gurah, Kediri', '',
   '8ebca01070142b097b3d7279c5857463a29e7f82b1290d705185665fd74747a8',
   '8397301339c11e7616c873d4e8673d1b',
   'harian', 100000, 20000, 15000, '08:00', '17:00', 15, '2026-02-01', true,
   'Bongkar muat truk semen, pasir, bata ringan & bantu kirim proyek', 'usr_demo_owner', false)
ON CONFLICT (id) DO UPDATE SET
  nama = EXCLUDED.nama, jabatan = EXCLUDED.jabatan, gaji_pokok = EXCLUDED.gaji_pokok,
  uang_makan = EXCLUDED.uang_makan, tarif_lembur = EXCLUDED.tarif_lembur, aktif = true, deleted = false;

-- Absensi Realistis 5 Pegawai (10 Des 2026 s/d 3 Jan 2027 — otomatis lewati Minggu)
WITH hari_kerja AS (
  SELECT d::date AS tgl, ROW_NUMBER() OVER (ORDER BY d) AS rn
  FROM generate_series('2026-12-10'::date, '2027-01-03'::date, interval '1 day') AS d
  WHERE EXTRACT(DOW FROM d) <> 0
),
daftar_pgw AS (
  SELECT id, nama, ROW_NUMBER() OVER (ORDER BY kode) AS pno
  FROM public.pegawai
  WHERE tenant_id = 'tnt_demo_gaffipos' AND deleted = false
)
INSERT INTO public.absensi_pegawai (
  id, tenant_id, pegawai_id, pegawai_nama, tanggal, jam_masuk, jam_pulang,
  status, terlambat_menit, durasi_menit, lembur_jam, catatan, dicatat_oleh, created_by, deleted
)
SELECT
  'abs_dm_' || dp.id || '_' || to_char(hk.tgl, 'YYYYMMDD') AS id,
  'tnt_demo_gaffipos',
  dp.id,
  dp.nama,
  hk.tgl,
  CASE
    WHEN hk.tgl = '2026-12-19' AND dp.pno = 4 THEN ''
    WHEN hk.tgl = '2026-12-23' AND dp.pno = 5 THEN ''
    WHEN (hk.rn + dp.pno) % 9 = 0 THEN '08:22'
    ELSE '07:52'
  END AS jam_masuk,
  CASE
    WHEN hk.tgl = '2027-01-03' THEN ''
    WHEN hk.tgl = '2026-12-19' AND dp.pno = 4 THEN ''
    WHEN hk.tgl = '2026-12-23' AND dp.pno = 5 THEN ''
    WHEN (hk.rn + dp.pno) % 6 = 0 THEN '19:00'
    WHEN (hk.rn + dp.pno) % 11 = 0 THEN '18:00'
    ELSE '17:05'
  END AS jam_pulang,
  CASE
    WHEN hk.tgl = '2026-12-19' AND dp.pno = 4 THEN 'sakit'
    WHEN hk.tgl = '2026-12-23' AND dp.pno = 5 THEN 'izin'
    ELSE 'hadir'
  END AS status,
  CASE
    WHEN hk.tgl = '2026-12-19' AND dp.pno = 4 THEN 0
    WHEN hk.tgl = '2026-12-23' AND dp.pno = 5 THEN 0
    WHEN (hk.rn + dp.pno) % 9 = 0 THEN 22
    ELSE 0
  END AS terlambat_menit,
  CASE
    WHEN hk.tgl = '2027-01-03' THEN 0
    WHEN hk.tgl = '2026-12-19' AND dp.pno = 4 THEN 0
    WHEN hk.tgl = '2026-12-23' AND dp.pno = 5 THEN 0
    WHEN (hk.rn + dp.pno) % 6 = 0 THEN 660
    WHEN (hk.rn + dp.pno) % 11 = 0 THEN 600
    ELSE 545
  END AS durasi_menit,
  CASE
    WHEN hk.tgl = '2027-01-03' THEN 0
    WHEN hk.tgl = '2026-12-19' AND dp.pno = 4 THEN 0
    WHEN hk.tgl = '2026-12-23' AND dp.pno = 5 THEN 0
    WHEN (hk.rn + dp.pno) % 6 = 0 THEN 2
    WHEN (hk.rn + dp.pno) % 11 = 0 THEN 1
    ELSE 0
  END AS lembur_jam,
  CASE
    WHEN hk.tgl = '2027-01-03' THEN 'Check-in pagi tepat waktu (shift berjalan)'
    WHEN hk.tgl = '2026-12-19' AND dp.pno = 4 THEN 'Izin sakit demam (surat dokter)'
    WHEN hk.tgl = '2026-12-23' AND dp.pno = 5 THEN 'Izin urusan keluarga'
    WHEN (hk.rn + dp.pno) % 6 = 0 THEN 'Lembur bongkar truk material & kirim proyek'
    WHEN (hk.rn + dp.pno) % 9 = 0 THEN 'Terlambat macet hujan pagi'
    ELSE 'Hadir normal'
  END AS catatan,
  'Pemilik Demo',
  'usr_demo_owner',
  false
FROM hari_kerja hk
CROSS JOIN daftar_pgw dp
ON CONFLICT (id) DO NOTHING;

-- Kasbon Pegawai & Cicilan Kasbon
INSERT INTO public.kasbon_pegawai (
  id, tenant_id, no_kasbon, pegawai_id, pegawai_nama, jabatan, tanggal,
  jumlah, terbayar, sisa, status, sumber_dana, shift_id, jatuh_tempo, keterangan, dicatat_oleh, user_id, created_by, deleted
) VALUES
  ('kbn_dm_01', 'tnt_demo_gaffipos', 'KBN-20261215-0001', 'pgw_dm_02', 'Dwi Prasetyo', 'Supir Pick Up & Gudang',
   '2026-12-15T10:00:00+07:00', 600000, 600000, 0, 'lunas', 'kas_toko', '', '2026-12-31',
   'Kasbon servis motor pribadi (lunas potong gaji Desember 2026)', 'Pemilik Demo', 'usr_demo_owner', 'usr_demo_owner', false),
  ('kbn_dm_02', 'tnt_demo_gaffipos', 'KBN-20261226-0001', 'pgw_dm_01', 'Rina Kartika', 'Kasir Utama',
   '2026-12-26T14:20:00+07:00', 500000, 200000, 300000, 'sebagian', 'kas_toko', '', '2027-01-31',
   'Kasbon keperluan sekolah anak (dicicil 2x)', 'Pemilik Demo', 'usr_demo_owner', 'usr_demo_owner', false),
  ('kbn_dm_03', 'tnt_demo_gaffipos', 'KBN-20270102-0001', 'pgw_dm_05', 'Heri Susanto', 'Kernet Bongkar Muat & Gudang',
   '2027-01-02T15:30:00+07:00', 350000, 0, 350000, 'belum', 'kas_kasir', 'shf_dm_03', '2027-01-25',
   'Kasbon kebutuhan rumah tangga awal bulan', 'Pemilik Demo', 'usr_demo_owner', 'usr_demo_owner', false),
  ('kbn_dm_04', 'tnt_demo_gaffipos', 'KBN-20270103-0001', 'pgw_dm_04', 'Siti Aminah', 'Operator Mesin Cat Tinting & Kasir 2',
   '2027-01-03T00:40:00+07:00', 400000, 0, 400000, 'belum', 'kas_toko', '', '2027-01-31',
   'Kasbon mendesak keluarga (potong gaji Januari 2027)', 'Pemilik Demo', 'usr_demo_owner', 'usr_demo_owner', false)
ON CONFLICT (id) DO UPDATE SET terbayar = EXCLUDED.terbayar, sisa = EXCLUDED.sisa, status = EXCLUDED.status, deleted = false;

INSERT INTO public.kasbon_bayar (
  id, tenant_id, no_bayar, kasbon_id, no_kasbon, pegawai_id, pegawai_nama, tanggal,
  jumlah, metode, tujuan_kas, shift_id, ref_slip_id, ref_no_slip, catatan, dicatat_oleh, user_id, created_by, deleted
) VALUES
  ('kbb_dm_01', 'tnt_demo_gaffipos', 'KBB-20261231-0001', 'kbn_dm_01', 'KBN-20261215-0001', 'pgw_dm_02', 'Dwi Prasetyo',
   '2026-12-31T17:02:00+07:00', 600000, 'potong_gaji', 'kas_toko', '', 'slp_dm_202612_02', 'SLIP-202612-0002',
   'Potong otomatis pada Slip Gaji Desember 2026', 'Pemilik Demo', 'usr_demo_owner', 'usr_demo_owner', false),
  ('kbb_dm_02', 'tnt_demo_gaffipos', 'KBB-20270102-0001', 'kbn_dm_02', 'KBN-20261226-0001', 'pgw_dm_01', 'Rina Kartika',
   '2027-01-02T16:00:00+07:00', 200000, 'tunai', 'kas_toko', '', '', '',
   'Cicilan tunai tahap 1 dari Rina Kartika', 'Pemilik Demo', 'usr_demo_owner', 'usr_demo_owner', false)
ON CONFLICT (id) DO NOTHING;

-- Slip Gaji Lengkap: 5 Slip Desember 2026 (LUNAS) + 2 Draft Mingguan Januari 2027 (DRAFT)
INSERT INTO public.penggajian_pegawai (
  id, tenant_id, no_slip, pegawai_id, pegawai_nama, jabatan, skema_gaji, periode_tipe, periode_label,
  tgl_mulai, tgl_selesai, hari_hadir, hari_setengah, hari_terlambat, total_telat_menit,
  hari_izin, hari_sakit, hari_alpha, total_lembur_jam,
  gaji_pokok, uang_makan, lembur_nominal, bonus_total, bonus_json, potongan_total, potongan_json,
  total_kotor, total_bersih, status_bayar, tanggal_bayar, sumber_dana, biaya_id, biaya_no,
  catatan, kasbon_potong_total, kasbon_potong_json, created_by, deleted
) VALUES
  ('slp_dm_202612_01', 'tnt_demo_gaffipos', 'SLIP-202612-0001', 'pgw_dm_01', 'Rina Kartika', 'Kasir Utama', 'bulanan', 'bulanan', 'Desember 2026',
   '2026-12-01', '2026-12-31', 25, 0, 2, 44, 0, 0, 0, 5,
   2600000, 625000, 90000, 100000, '[{"nama":"Bonus Kasir Tanpa Selisih","nominal":100000}]'::jsonb,
   90000, '[{"nama":"Potongan BPJS & Keterlambatan","nominal":90000}]'::jsonb,
   3415000, 3325000, 'lunas', '2026-12-31T17:00:00+07:00', 'kas_toko', 'bya_dm_gaji_01', 'BYA-20261231-0011',
   'Gaji bulan Desember 2026 lunas transfer', 0, '[]'::jsonb, 'usr_demo_owner', false),
  ('slp_dm_202612_02', 'tnt_demo_gaffipos', 'SLIP-202612-0002', 'pgw_dm_02', 'Dwi Prasetyo', 'Supir Pick Up & Gudang', 'harian', 'bulanan', 'Desember 2026',
   '2026-12-01', '2026-12-31', 26, 0, 1, 22, 0, 0, 0, 10,
   2990000, 650000, 180000, 220000, '[{"nama":"Uang Ritase Pengiriman Proyek","nominal":220000}]'::jsonb,
   600000, '[]'::jsonb,
   4040000, 3440000, 'lunas', '2026-12-31T17:02:00+07:00', 'kas_toko', 'bya_dm_gaji_02', 'BYA-20261231-0012',
   'Potong lunas kasbon KBN-20261215-0001 sebesar Rp 600.000', 600000,
   '[{"kasbon_id":"kbn_dm_01","no_kasbon":"KBN-20261215-0001","nominal":600000}]'::jsonb, 'usr_demo_owner', false),
  ('slp_dm_202612_03', 'tnt_demo_gaffipos', 'SLIP-202612-0003', 'pgw_dm_03', 'Budi Santoso', 'Kepala Toko & Admin Stok', 'bulanan', 'bulanan', 'Desember 2026',
   '2026-12-01', '2026-12-31', 26, 0, 0, 0, 0, 0, 0, 8,
   3400000, 780000, 176000, 150000, '[{"nama":"Tunjangan Jabatan Kepala Toko","nominal":150000}]'::jsonb,
   80000, '[{"nama":"Iuran BPJS Kesehatan","nominal":80000}]'::jsonb,
   4506000, 4426000, 'lunas', '2026-12-31T17:04:00+07:00', 'kas_toko', 'bya_dm_gaji_03', 'BYA-20261231-0013',
   'Gaji Kepala Toko Desember 2026 lunas', 0, '[]'::jsonb, 'usr_demo_owner', false),
  ('slp_dm_202612_04', 'tnt_demo_gaffipos', 'SLIP-202612-0004', 'pgw_dm_04', 'Siti Aminah', 'Operator Mesin Cat Tinting & Kasir 2', 'bulanan', 'bulanan', 'Desember 2026',
   '2026-12-01', '2026-12-31', 24, 0, 1, 22, 0, 1, 0, 6,
   2500000, 600000, 108000, 150000, '[{"nama":"Insentif Operator Mesin Cat Tinting","nominal":150000}]'::jsonb,
   62000, '[{"nama":"Potongan BPJS","nominal":62000}]'::jsonb,
   3358000, 3296000, 'lunas', '2026-12-31T17:06:00+07:00', 'kas_toko', 'bya_dm_gaji_04', 'BYA-20261231-0014',
   'Bonus khusus kelancaran penjualan cat tinting Desember 2026', 0, '[]'::jsonb, 'usr_demo_owner', false),
  ('slp_dm_202612_05', 'tnt_demo_gaffipos', 'SLIP-202612-0005', 'pgw_dm_05', 'Heri Susanto', 'Kernet Bongkar Muat & Gudang', 'harian', 'bulanan', 'Desember 2026',
   '2026-12-01', '2026-12-31', 24, 0, 1, 22, 1, 0, 0, 7,
   2400000, 480000, 105000, 0, '[]'::jsonb, 0, '[]'::jsonb,
   2985000, 2985000, 'lunas', '2026-12-31T17:08:00+07:00', 'kas_toko', 'bya_dm_gaji_05', 'BYA-20261231-0015',
   'Upah harian bongkar muat Desember 2026 lunas tunai', 0, '[]'::jsonb, 'usr_demo_owner', false),
  -- 2 Draft Slip Mingguan Awal Januari 2027 (Siap dicoba klik Bayar / Cetak Slip!)
  ('slp_dm_202701_01', 'tnt_demo_gaffipos', 'SLIP-202701-0001', 'pgw_dm_02', 'Dwi Prasetyo', 'Supir Pick Up & Gudang', 'harian', 'mingguan', 'Minggu 1 Jan 2027',
   '2027-01-01', '2027-01-03', 3, 0, 0, 0, 0, 0, 0, 2,
   345000, 75000, 36000, 50000, '[{"nama":"Uang Kirim Proyek Grand Kediri","nominal":50000}]'::jsonb,
   0, '[]'::jsonb,
   506000, 506000, 'draft', NULL, 'kas_toko', '', '',
   'Draft slip mingguan siap dibayar pada hari Sabtu', 0, '[]'::jsonb, 'usr_demo_owner', false),
  ('slp_dm_202701_02', 'tnt_demo_gaffipos', 'SLIP-202701-0002', 'pgw_dm_05', 'Heri Susanto', 'Kernet Bongkar Muat & Gudang', 'harian', 'mingguan', 'Minggu 1 Jan 2027',
   '2027-01-01', '2027-01-03', 3, 0, 0, 0, 0, 0, 0, 1,
   300000, 60000, 15000, 0, '[]'::jsonb,
   100000, '[]'::jsonb,
   375000, 275000, 'draft', NULL, 'kas_toko', '', '',
   'Draft slip mingguan dengan rencana cicilan kasbon Rp 100.000', 100000,
   '[{"kasbon_id":"kbn_dm_03","no_kasbon":"KBN-20270102-0001","nominal":100000}]'::jsonb, 'usr_demo_owner', false)
ON CONFLICT (id) DO NOTHING;
