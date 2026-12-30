-- ============================================================================
-- GAFFI POS DIGITAL — Covering Indexes untuk Foreign Keys & Hardening
-- ============================================================================
-- Menghilangkan peringatan unindexed_foreign_keys pada operasi ON DELETE CASCADE
-- dan mencabut hak EXECUTE publik pada fungsi bawaan public.rls_auto_enable().

CREATE INDEX IF NOT EXISTS absensi_pegawai_pegawai_id_fk_idx ON public.absensi_pegawai (pegawai_id);
CREATE INDEX IF NOT EXISTS kasbon_bayar_kasbon_id_fk_idx ON public.kasbon_bayar (kasbon_id);
CREATE INDEX IF NOT EXISTS kasbon_pegawai_pegawai_id_fk_idx ON public.kasbon_pegawai (pegawai_id);
CREATE INDEX IF NOT EXISTS pembelian_item_pembelian_id_fk_idx ON public.pembelian_item (pembelian_id);
CREATE INDEX IF NOT EXISTS penggajian_pegawai_pegawai_id_fk_idx ON public.penggajian_pegawai (pegawai_id);
CREATE INDEX IF NOT EXISTS penjualan_bayar_penjualan_id_fk_idx ON public.penjualan_bayar (penjualan_id);
CREATE INDEX IF NOT EXISTS penjualan_item_penjualan_id_fk_idx ON public.penjualan_item (penjualan_id);
CREATE INDEX IF NOT EXISTS retur_item_retur_id_fk_idx ON public.retur_item (retur_id);
CREATE INDEX IF NOT EXISTS satuan_konversi_produk_id_fk_idx ON public.satuan_konversi (produk_id);
CREATE INDEX IF NOT EXISTS sesi_user_id_fk_idx ON public.sesi (user_id);
CREATE INDEX IF NOT EXISTS varian_produk_id_fk_idx ON public.varian (produk_id);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'rls_auto_enable' AND p.pronargs = 0
  ) THEN
    REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
  END IF;
END $$;
