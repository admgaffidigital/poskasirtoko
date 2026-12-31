-- ============================================================================
-- GAFFI POS DIGITAL — MIGRASI FOTO PRODUK PER VARIAN
-- Menambahkan kolom foto_url pada tabel public.varian agar setiap varian
-- (warna, ukuran, motif, tipe) dapat memiliki foto produk tersendiri.
-- ============================================================================

ALTER TABLE public.varian
  ADD COLUMN IF NOT EXISTS foto_url text NOT NULL DEFAULT '';
