-- ============================================================================
-- GAFFI DIGITAL POS — MIGRASI MODE CAT TINTING (MIX MESIN WARNA)
-- Menambahkan kolom opsional is_tinting & rasio_hpp_tinta pada public.produk,
-- serta kode_warna, biaya_tinta, & hpp_tinta pada public.penjualan_item.
-- 100% aman untuk toko non-tinting (default false / 0, tanpa mengubah data lama).
-- ============================================================================

ALTER TABLE public.produk
  ADD COLUMN IF NOT EXISTS is_tinting boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS rasio_hpp_tinta numeric(5,2) NOT NULL DEFAULT 65;

ALTER TABLE public.penjualan_item
  ADD COLUMN IF NOT EXISTS kode_warna text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS biaya_tinta numeric(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS hpp_tinta numeric(15,2) NOT NULL DEFAULT 0;
