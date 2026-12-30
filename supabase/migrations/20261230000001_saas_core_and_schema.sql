-- ============================================================================
-- GAFFI POS DIGITAL — Multi-Tenant SaaS PostgreSQL Schema (Tahap 1)
-- ============================================================================
-- Standar:
--   - 1 Database PostgreSQL untuk seluruh toko (isolasi per tenant_id + RLS)
--   - Semua nominal uang = BIGINT (Rupiah utuh, anti-overflow > 2,1 Miliar)
--   - Semua qty = NUMERIC(14,3) (presisi 3 angka desimal)
--   - Semua waktu = TIMESTAMPTZ (zona UTC, dikonversi WIB saat presentasi)
--   - ID = TEXT time-ordered sortable (anti-fragmentasi indeks B-Tree & kompatibel
--     penuh dengan frontend serta migrasi dari Google Sheets)
--   - RLS aktif di SEMUA tabel public (default-deny untuk anon & authenticated;
--     akses transaksi melalui Supabase Edge Function API dengan validasi sesi,
--     role, status aktif, dan paket Basic vs Bisnis Pro)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Schema internal tertutup (tidak pernah diekspos ke Data API / PostgREST)
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- FUNGSI HELPER INTERNAL (Schema private)
-- ----------------------------------------------------------------------------

-- Generator ID sortable berbasis waktu (YYYYMMDDHH24MISSMS + 8 hex acak)
CREATE OR REPLACE FUNCTION private.gen_sortable_id(prefix text DEFAULT 'id')
RETURNS text
LANGUAGE sql
VOLATILE
SET search_path = ''
AS $$
  SELECT prefix || '_' ||
         to_char(clock_timestamp() AT TIME ZONE 'utc', 'YYYYMMDDHH24MISSMS') ||
         '_' || encode(extensions.gen_random_bytes(4), 'hex');
$$;

-- Trigger otomatis memperbarui kolom updated_at
CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Counter dokumen atomik bebas race-condition per tenant & key (mis. TRX-20261230)
CREATE OR REPLACE FUNCTION private.next_counter(p_tenant_id text, p_key text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_next bigint;
BEGIN
  INSERT INTO public.counters (id, tenant_id, key, nilai, created_at, updated_at, deleted)
  VALUES (private.gen_sortable_id('cnt'), p_tenant_id, p_key, 1, now(), now(), false)
  ON CONFLICT (tenant_id, key)
  DO UPDATE SET nilai = public.counters.nilai + 1, updated_at = now()
  RETURNING nilai INTO v_next;
  RETURN v_next;
END;
$$;

REVOKE EXECUTE ON FUNCTION private.gen_sortable_id(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION private.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION private.next_counter(text, text) FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO service_role;
GRANT EXECUTE ON FUNCTION private.gen_sortable_id(text) TO service_role;
GRANT EXECUTE ON FUNCTION private.next_counter(text, text) TO service_role;

-- ============================================================================
-- BAGIAN A: TABEL INTI SAAS (TENANTS, PROMO SALES, LANGGANAN, SUPER ADMIN)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.tenants (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('tnt'),
  kode_toko text NOT NULL UNIQUE,
  nama_toko text NOT NULL,
  pemilik_nama text NOT NULL DEFAULT '',
  pemilik_hp text NOT NULL DEFAULT '',
  pemilik_email text NOT NULL DEFAULT '',
  alamat text NOT NULL DEFAULT '',
  plan text NOT NULL DEFAULT 'basic' CHECK (plan IN ('basic', 'trial_pro', 'pro')),
  plan_expires_at timestamptz NULL,
  status text NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'nonaktif', 'suspended')),
  registered_via text NOT NULL DEFAULT 'mandiri' CHECK (registered_via IN ('mandiri', 'sales_offline', 'admin')),
  promo_code_used text NOT NULL DEFAULT '',
  sales_ref text NOT NULL DEFAULT '',
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  nonaktif_at timestamptz NULL,
  nonaktif_alasan text NOT NULL DEFAULT '',
  catatan_admin text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tenants_status_activity_idx
  ON public.tenants (status, last_activity_at);
CREATE INDEX IF NOT EXISTS tenants_plan_expires_idx
  ON public.tenants (plan, plan_expires_at)
  WHERE plan IN ('trial_pro', 'pro');

CREATE TABLE IF NOT EXISTS public.promo_codes (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('prm'),
  kode text NOT NULL UNIQUE,
  nama text NOT NULL,
  plan_target text NOT NULL DEFAULT 'trial_pro' CHECK (plan_target IN ('trial_pro', 'pro')),
  durasi_hari integer NOT NULL DEFAULT 90 CHECK (durasi_hari >= 1 AND durasi_hari <= 3650),
  sales_nama text NOT NULL DEFAULT '',
  wilayah text NOT NULL DEFAULT '',
  kuota_maks integer NULL CHECK (kuota_maks IS NULL OR kuota_maks >= 1),
  terpakai integer NOT NULL DEFAULT 0 CHECK (terpakai >= 0),
  berlaku_sampai timestamptz NULL,
  aktif boolean NOT NULL DEFAULT true,
  catatan text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.subscription_logs (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('sub'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  aksi text NOT NULL CHECK (aksi IN (
    'register_basic', 'register_trial', 'upgrade_pro', 'renew_pro',
    'downgrade_basic', 'deactivate_inactive', 'reactivate', 'suspend', 'change_plan'
  )),
  plan_sebelum text NOT NULL DEFAULT '',
  plan_sesudah text NOT NULL DEFAULT '',
  durasi_hari integer NOT NULL DEFAULT 0,
  nominal_rp bigint NOT NULL DEFAULT 0,
  metode_bayar text NOT NULL DEFAULT '',
  referensi text NOT NULL DEFAULT '',
  expires_at_baru timestamptz NULL,
  actor_type text NOT NULL DEFAULT 'system' CHECK (actor_type IN ('system', 'super_admin', 'tenant')),
  actor_id text NOT NULL DEFAULT '',
  catatan text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS subscription_logs_tenant_created_idx
  ON public.subscription_logs (tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.super_admins (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('sad'),
  username text NOT NULL UNIQUE,
  nama text NOT NULL,
  password_hash text NOT NULL,
  salt text NOT NULL,
  aktif boolean NOT NULL DEFAULT true,
  gagal_login integer NOT NULL DEFAULT 0,
  kunci_sampai timestamptz NULL,
  last_login timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.super_admin_sessions (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('sas'),
  super_admin_id text NOT NULL REFERENCES public.super_admins(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  kedaluwarsa timestamptz NOT NULL,
  terakhir_aktif timestamptz NOT NULL DEFAULT now(),
  perangkat text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS super_admin_sessions_admin_idx
  ON public.super_admin_sessions (super_admin_id);

-- ============================================================================
-- BAGIAN B: 38 TABEL OPERASIONAL MULTI-TENANT (100% PARITAS SKEMA POS KASIR)
-- ============================================================================

-- 1. Users
CREATE TABLE IF NOT EXISTS public.users (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('usr'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  username text NOT NULL,
  nama text NOT NULL,
  role text NOT NULL DEFAULT 'kasir' CHECK (role IN ('owner', 'admin', 'kasir')),
  pin_hash text NOT NULL,
  salt text NOT NULL,
  aktif boolean NOT NULL DEFAULT true,
  wajib_ganti_pin boolean NOT NULL DEFAULT false,
  gagal_login integer NOT NULL DEFAULT 0,
  kunci_sampai timestamptz NULL,
  last_login timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS users_tenant_username_uniq
  ON public.users (tenant_id, lower(username)) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS users_tenant_idx ON public.users (tenant_id) WHERE NOT deleted;

-- 2. Sesi
CREATE TABLE IF NOT EXISTS public.sesi (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('ses'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  kedaluwarsa timestamptz NOT NULL,
  terakhir_aktif timestamptz NOT NULL DEFAULT now(),
  perangkat text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS sesi_tenant_user_idx ON public.sesi (tenant_id, user_id) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS sesi_kedaluwarsa_idx ON public.sesi (kedaluwarsa) WHERE NOT deleted;

-- 3. Kategori
CREATE TABLE IF NOT EXISTS public.kategori (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('kat'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nama text NOT NULL,
  parent_id text NOT NULL DEFAULT '',
  urutan integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS kategori_tenant_idx ON public.kategori (tenant_id, urutan) WHERE NOT deleted;

-- 4. Produk
CREATE TABLE IF NOT EXISTS public.produk (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('prd'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sku text NOT NULL DEFAULT '',
  barcode text NOT NULL DEFAULT '',
  nama text NOT NULL,
  kategori_id text NOT NULL DEFAULT '',
  satuan_dasar text NOT NULL DEFAULT 'PCS',
  hpp bigint NOT NULL DEFAULT 0,
  harga_ritel bigint NOT NULL DEFAULT 0,
  harga_grosir bigint NOT NULL DEFAULT 0,
  min_grosir_qty numeric(14,3) NOT NULL DEFAULT 0,
  stok numeric(14,3) NOT NULL DEFAULT 0,
  stok_min numeric(14,3) NOT NULL DEFAULT 0,
  punya_varian boolean NOT NULL DEFAULT false,
  foto_url text NOT NULL DEFAULT '',
  aktif boolean NOT NULL DEFAULT true,
  stok_toko numeric(14,3) NOT NULL DEFAULT 0,
  stok_gudang numeric(14,3) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS produk_tenant_aktif_idx ON public.produk (tenant_id, aktif) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS produk_tenant_kat_idx ON public.produk (tenant_id, kategori_id) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS produk_tenant_sku_idx ON public.produk (tenant_id, lower(sku)) WHERE NOT deleted AND sku <> '';
CREATE INDEX IF NOT EXISTS produk_tenant_barcode_idx ON public.produk (tenant_id, barcode) WHERE NOT deleted AND barcode <> '';

-- 5. Varian
CREATE TABLE IF NOT EXISTS public.varian (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('var'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  produk_id text NOT NULL REFERENCES public.produk(id) ON DELETE CASCADE,
  nama_varian text NOT NULL,
  sku text NOT NULL DEFAULT '',
  barcode text NOT NULL DEFAULT '',
  hpp bigint NOT NULL DEFAULT 0,
  harga_ritel bigint NOT NULL DEFAULT 0,
  harga_grosir bigint NOT NULL DEFAULT 0,
  stok numeric(14,3) NOT NULL DEFAULT 0,
  stok_min numeric(14,3) NOT NULL DEFAULT 0,
  aktif boolean NOT NULL DEFAULT true,
  stok_toko numeric(14,3) NOT NULL DEFAULT 0,
  stok_gudang numeric(14,3) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS varian_tenant_produk_idx ON public.varian (tenant_id, produk_id) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS varian_tenant_barcode_idx ON public.varian (tenant_id, barcode) WHERE NOT deleted AND barcode <> '';

-- 6. Satuan Konversi
CREATE TABLE IF NOT EXISTS public.satuan_konversi (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('sat'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  produk_id text NOT NULL REFERENCES public.produk(id) ON DELETE CASCADE,
  satuan text NOT NULL,
  faktor numeric(14,3) NOT NULL DEFAULT 1,
  barcode text NOT NULL DEFAULT '',
  harga_ritel bigint NOT NULL DEFAULT 0,
  harga_grosir bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS satuan_konversi_tenant_produk_idx ON public.satuan_konversi (tenant_id, produk_id) WHERE NOT deleted;

-- 7. Pelanggan
CREATE TABLE IF NOT EXISTS public.pelanggan (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('pel'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  kode text NOT NULL DEFAULT '',
  nama text NOT NULL,
  hp text NOT NULL DEFAULT '',
  alamat text NOT NULL DEFAULT '',
  tipe text NOT NULL DEFAULT 'umum' CHECK (tipe IN ('umum', 'member')),
  level text NOT NULL DEFAULT 'Reguler',
  limit_kredit bigint NOT NULL DEFAULT 0,
  tempo_hari integer NOT NULL DEFAULT 30,
  poin bigint NOT NULL DEFAULT 0,
  total_belanja bigint NOT NULL DEFAULT 0,
  aktif boolean NOT NULL DEFAULT true,
  saldo_deposit bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS pelanggan_tenant_idx ON public.pelanggan (tenant_id, tipe) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS pelanggan_tenant_hp_idx ON public.pelanggan (tenant_id, hp) WHERE NOT deleted AND hp <> '';

-- 8. Supplier
CREATE TABLE IF NOT EXISTS public.supplier (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('sup'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nama text NOT NULL,
  kontak text NOT NULL DEFAULT '',
  hp text NOT NULL DEFAULT '',
  alamat text NOT NULL DEFAULT '',
  catatan text NOT NULL DEFAULT '',
  aktif boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS supplier_tenant_idx ON public.supplier (tenant_id) WHERE NOT deleted;

-- 9. Penjualan
CREATE TABLE IF NOT EXISTS public.penjualan (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('pjl'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  no_nota text NOT NULL,
  tanggal timestamptz NOT NULL DEFAULT now(),
  kasir_id text NOT NULL DEFAULT '',
  pelanggan_id text NOT NULL DEFAULT '',
  subtotal bigint NOT NULL DEFAULT 0,
  diskon_tipe text NOT NULL DEFAULT '',
  diskon_nilai numeric(14,3) NOT NULL DEFAULT 0,
  diskon bigint NOT NULL DEFAULT 0,
  pajak bigint NOT NULL DEFAULT 0,
  pembulatan bigint NOT NULL DEFAULT 0,
  total bigint NOT NULL DEFAULT 0,
  bayar bigint NOT NULL DEFAULT 0,
  kembalian bigint NOT NULL DEFAULT 0,
  metode_bayar text NOT NULL DEFAULT 'tunai',
  status_bayar text NOT NULL DEFAULT 'lunas',
  pengiriman text NOT NULL DEFAULT 'ambil',
  alamat_kirim text NOT NULL DEFAULT '',
  status_antar text NOT NULL DEFAULT 'selesai',
  catatan text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'selesai',
  void_alasan text NOT NULL DEFAULT '',
  void_oleh text NOT NULL DEFAULT '',
  void_at timestamptz NULL,
  poin_didapat bigint NOT NULL DEFAULT 0,
  ongkir bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS penjualan_tenant_nota_uniq ON public.penjualan (tenant_id, no_nota) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS penjualan_tenant_tanggal_idx ON public.penjualan (tenant_id, tanggal DESC) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS penjualan_tenant_pelanggan_idx ON public.penjualan (tenant_id, pelanggan_id) WHERE NOT deleted AND pelanggan_id <> '';
CREATE INDEX IF NOT EXISTS penjualan_tenant_pengiriman_idx ON public.penjualan (tenant_id, status_antar) WHERE NOT deleted AND pengiriman = 'dikirim';

-- 10. Penjualan_Item
CREATE TABLE IF NOT EXISTS public.penjualan_item (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('pji'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  penjualan_id text NOT NULL REFERENCES public.penjualan(id) ON DELETE CASCADE,
  produk_id text NOT NULL DEFAULT '',
  varian_id text NOT NULL DEFAULT '',
  nama text NOT NULL,
  satuan text NOT NULL DEFAULT 'PCS',
  faktor numeric(14,3) NOT NULL DEFAULT 1,
  qty numeric(14,3) NOT NULL DEFAULT 0,
  qty_dasar numeric(14,3) NOT NULL DEFAULT 0,
  qty_dibawa numeric(14,3) NOT NULL DEFAULT 0,
  tipe_harga text NOT NULL DEFAULT 'ritel',
  harga_asli bigint NOT NULL DEFAULT 0,
  harga bigint NOT NULL DEFAULT 0,
  hpp bigint NOT NULL DEFAULT 0,
  diskon_tipe text NOT NULL DEFAULT '',
  diskon_nilai numeric(14,3) NOT NULL DEFAULT 0,
  diskon bigint NOT NULL DEFAULT 0,
  subtotal bigint NOT NULL DEFAULT 0,
  lokasi_stok text NOT NULL DEFAULT 'toko',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS penjualan_item_tenant_pjl_idx ON public.penjualan_item (tenant_id, penjualan_id) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS penjualan_item_tenant_prd_idx ON public.penjualan_item (tenant_id, produk_id) WHERE NOT deleted;

-- 11. Penjualan_Bayar
CREATE TABLE IF NOT EXISTS public.penjualan_bayar (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('pjb'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  penjualan_id text NOT NULL REFERENCES public.penjualan(id) ON DELETE CASCADE,
  metode text NOT NULL DEFAULT 'tunai',
  jumlah bigint NOT NULL DEFAULT 0,
  referensi text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS penjualan_bayar_tenant_pjl_idx ON public.penjualan_bayar (tenant_id, penjualan_id) WHERE NOT deleted;

-- 12. Pembelian
CREATE TABLE IF NOT EXISTS public.pembelian (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('pbl'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  no_faktur text NOT NULL,
  no_faktur_supplier text NOT NULL DEFAULT '',
  tanggal timestamptz NOT NULL DEFAULT now(),
  supplier_id text NOT NULL DEFAULT '',
  subtotal bigint NOT NULL DEFAULT 0,
  diskon bigint NOT NULL DEFAULT 0,
  total bigint NOT NULL DEFAULT 0,
  bayar bigint NOT NULL DEFAULT 0,
  status_bayar text NOT NULL DEFAULT 'lunas',
  jatuh_tempo date NULL,
  catatan text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'selesai',
  diskon_item bigint NOT NULL DEFAULT 0,
  ongkir bigint NOT NULL DEFAULT 0,
  biaya_bongkar bigint NOT NULL DEFAULT 0,
  biaya_masuk_hutang boolean NOT NULL DEFAULT true,
  metode_alokasi_biaya text NOT NULL DEFAULT 'proporsional',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS pembelian_tenant_faktur_uniq ON public.pembelian (tenant_id, no_faktur) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS pembelian_tenant_tanggal_idx ON public.pembelian (tenant_id, tanggal DESC) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS pembelian_tenant_sup_idx ON public.pembelian (tenant_id, supplier_id) WHERE NOT deleted;

-- 13. Pembelian_Item
CREATE TABLE IF NOT EXISTS public.pembelian_item (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('pbi'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  pembelian_id text NOT NULL REFERENCES public.pembelian(id) ON DELETE CASCADE,
  produk_id text NOT NULL DEFAULT '',
  varian_id text NOT NULL DEFAULT '',
  nama text NOT NULL,
  satuan text NOT NULL DEFAULT 'PCS',
  faktor numeric(14,3) NOT NULL DEFAULT 1,
  qty numeric(14,3) NOT NULL DEFAULT 0,
  qty_dasar numeric(14,3) NOT NULL DEFAULT 0,
  harga_beli bigint NOT NULL DEFAULT 0,
  subtotal bigint NOT NULL DEFAULT 0,
  diskon_persen numeric(7,2) NOT NULL DEFAULT 0,
  diskon_item bigint NOT NULL DEFAULT 0,
  lokasi_masuk text NOT NULL DEFAULT 'toko',
  qty_toko numeric(14,3) NOT NULL DEFAULT 0,
  qty_gudang numeric(14,3) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS pembelian_item_tenant_pbl_idx ON public.pembelian_item (tenant_id, pembelian_id) WHERE NOT deleted;

-- 14. Piutang
CREATE TABLE IF NOT EXISTS public.piutang (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('ptg'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  penjualan_id text NOT NULL DEFAULT '',
  pelanggan_id text NOT NULL DEFAULT '',
  total bigint NOT NULL DEFAULT 0,
  terbayar bigint NOT NULL DEFAULT 0,
  sisa bigint NOT NULL DEFAULT 0,
  jatuh_tempo date NULL,
  status text NOT NULL DEFAULT 'belum_lunas',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS piutang_tenant_status_idx ON public.piutang (tenant_id, status) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS piutang_tenant_pel_idx ON public.piutang (tenant_id, pelanggan_id) WHERE NOT deleted;

-- 15. Hutang
CREATE TABLE IF NOT EXISTS public.hutang (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('htg'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  pembelian_id text NOT NULL DEFAULT '',
  supplier_id text NOT NULL DEFAULT '',
  total bigint NOT NULL DEFAULT 0,
  terbayar bigint NOT NULL DEFAULT 0,
  sisa bigint NOT NULL DEFAULT 0,
  jatuh_tempo date NULL,
  status text NOT NULL DEFAULT 'belum_lunas',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS hutang_tenant_status_idx ON public.hutang (tenant_id, status) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS hutang_tenant_sup_idx ON public.hutang (tenant_id, supplier_id) WHERE NOT deleted;

-- 16. Pembayaran (cicilan / pelunasan piutang & hutang)
CREATE TABLE IF NOT EXISTS public.pembayaran (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('byr'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  tipe text NOT NULL CHECK (tipe IN ('piutang', 'hutang')),
  ref_id text NOT NULL,
  jumlah bigint NOT NULL DEFAULT 0,
  metode text NOT NULL DEFAULT 'tunai',
  tanggal timestamptz NOT NULL DEFAULT now(),
  catatan text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS pembayaran_tenant_ref_idx ON public.pembayaran (tenant_id, tipe, ref_id) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS pembayaran_tenant_tanggal_idx ON public.pembayaran (tenant_id, tanggal DESC) WHERE NOT deleted;

-- 17. Poin_Log
CREATE TABLE IF NOT EXISTS public.poin_log (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('pnl'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  pelanggan_id text NOT NULL,
  jumlah bigint NOT NULL DEFAULT 0,
  jenis text NOT NULL DEFAULT '',
  ref_id text NOT NULL DEFAULT '',
  saldo bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS poin_log_tenant_pel_idx ON public.poin_log (tenant_id, pelanggan_id, created_at DESC) WHERE NOT deleted;

-- 18. Deposit_Log
CREATE TABLE IF NOT EXISTS public.deposit_log (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('dpl'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  no_bukti text NOT NULL DEFAULT '',
  pelanggan_id text NOT NULL,
  jenis text NOT NULL DEFAULT '',
  metode text NOT NULL DEFAULT 'tunai',
  jumlah bigint NOT NULL DEFAULT 0,
  saldo bigint NOT NULL DEFAULT 0,
  ref_id text NOT NULL DEFAULT '',
  catatan text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS deposit_log_tenant_pel_idx ON public.deposit_log (tenant_id, pelanggan_id, created_at DESC) WHERE NOT deleted;

-- 19. Hadiah
CREATE TABLE IF NOT EXISTS public.hadiah (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('hdh'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nama text NOT NULL,
  deskripsi text NOT NULL DEFAULT '',
  poin_dibutuhkan bigint NOT NULL DEFAULT 0,
  stok integer NOT NULL DEFAULT 0,
  aktif boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS hadiah_tenant_idx ON public.hadiah (tenant_id) WHERE NOT deleted;

-- 20. Penukaran_Hadiah
CREATE TABLE IF NOT EXISTS public.penukaran_hadiah (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('tkr'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  no_tukar text NOT NULL,
  pelanggan_id text NOT NULL,
  hadiah_id text NOT NULL,
  qty integer NOT NULL DEFAULT 1,
  poin bigint NOT NULL DEFAULT 0,
  catatan text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS penukaran_hadiah_tenant_idx ON public.penukaran_hadiah (tenant_id, created_at DESC) WHERE NOT deleted;

-- 21. Kartu_Stok
CREATE TABLE IF NOT EXISTS public.kartu_stok (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('kst'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  produk_id text NOT NULL,
  varian_id text NOT NULL DEFAULT '',
  tipe text NOT NULL,
  qty numeric(14,3) NOT NULL DEFAULT 0,
  saldo numeric(14,3) NOT NULL DEFAULT 0,
  hpp bigint NOT NULL DEFAULT 0,
  ref_id text NOT NULL DEFAULT '',
  user_id text NOT NULL DEFAULT '',
  keterangan text NOT NULL DEFAULT '',
  lokasi text NOT NULL DEFAULT 'toko',
  saldo_toko numeric(14,3) NOT NULL DEFAULT 0,
  saldo_gudang numeric(14,3) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS kartu_stok_tenant_prd_idx ON public.kartu_stok (tenant_id, produk_id, created_at DESC) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS kartu_stok_tenant_created_idx ON public.kartu_stok (tenant_id, created_at DESC) WHERE NOT deleted;

-- 22. Opname
CREATE TABLE IF NOT EXISTS public.opname (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('opn'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  no_opname text NOT NULL,
  tanggal timestamptz NOT NULL DEFAULT now(),
  produk_id text NOT NULL,
  varian_id text NOT NULL DEFAULT '',
  qty_sistem numeric(14,3) NOT NULL DEFAULT 0,
  qty_fisik numeric(14,3) NOT NULL DEFAULT 0,
  selisih numeric(14,3) NOT NULL DEFAULT 0,
  alasan text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft',
  disetujui_oleh text NOT NULL DEFAULT '',
  disetujui_at timestamptz NULL,
  lokasi text NOT NULL DEFAULT 'toko',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS opname_tenant_tanggal_idx ON public.opname (tenant_id, tanggal DESC) WHERE NOT deleted;

-- 23. Retur
CREATE TABLE IF NOT EXISTS public.retur (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('rtr'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  no_retur text NOT NULL,
  tipe text NOT NULL CHECK (tipe IN ('jual', 'beli')),
  ref_id text NOT NULL,
  pihak_id text NOT NULL DEFAULT '',
  tanggal timestamptz NOT NULL DEFAULT now(),
  total bigint NOT NULL DEFAULT 0,
  metode_refund text NOT NULL DEFAULT 'kas',
  alasan text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'diajukan',
  disetujui_oleh text NOT NULL DEFAULT '',
  disetujui_at timestamptz NULL,
  lokasi text NOT NULL DEFAULT 'toko',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS retur_tenant_tanggal_idx ON public.retur (tenant_id, tanggal DESC) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS retur_tenant_ref_idx ON public.retur (tenant_id, ref_id) WHERE NOT deleted;

-- 24. Retur_Item
CREATE TABLE IF NOT EXISTS public.retur_item (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('rti'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  retur_id text NOT NULL REFERENCES public.retur(id) ON DELETE CASCADE,
  ref_item_id text NOT NULL DEFAULT '',
  produk_id text NOT NULL DEFAULT '',
  varian_id text NOT NULL DEFAULT '',
  nama text NOT NULL,
  satuan text NOT NULL DEFAULT 'PCS',
  faktor numeric(14,3) NOT NULL DEFAULT 1,
  qty numeric(14,3) NOT NULL DEFAULT 0,
  qty_dasar numeric(14,3) NOT NULL DEFAULT 0,
  harga bigint NOT NULL DEFAULT 0,
  hpp bigint NOT NULL DEFAULT 0,
  subtotal bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS retur_item_tenant_rtr_idx ON public.retur_item (tenant_id, retur_id) WHERE NOT deleted;

-- 25. Biaya
CREATE TABLE IF NOT EXISTS public.biaya (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('bya'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  no_transaksi text NOT NULL,
  tanggal timestamptz NOT NULL DEFAULT now(),
  kategori text NOT NULL DEFAULT 'Lain-lain',
  nominal bigint NOT NULL DEFAULT 0,
  keterangan text NOT NULL DEFAULT '',
  sumber_dana text NOT NULL DEFAULT 'kas_toko',
  shift_id text NOT NULL DEFAULT '',
  user_id text NOT NULL DEFAULT '',
  user_nama text NOT NULL DEFAULT '',
  bukti_url text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'aktif',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS biaya_tenant_tanggal_idx ON public.biaya (tenant_id, tanggal DESC) WHERE NOT deleted;

-- 26. Shift_Kasir
CREATE TABLE IF NOT EXISTS public.shift_kasir (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('shf'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  no_shift text NOT NULL,
  kasir_id text NOT NULL,
  kasir_nama text NOT NULL DEFAULT '',
  waktu_buka timestamptz NOT NULL DEFAULT now(),
  waktu_tutup timestamptz NULL,
  status text NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'ditutup')),
  modal_awal bigint NOT NULL DEFAULT 0,
  total_transaksi integer NOT NULL DEFAULT 0,
  total_penjualan bigint NOT NULL DEFAULT 0,
  total_tunai bigint NOT NULL DEFAULT 0,
  total_transfer bigint NOT NULL DEFAULT 0,
  total_tempo bigint NOT NULL DEFAULT 0,
  total_deposit_pakai bigint NOT NULL DEFAULT 0,
  total_diskon bigint NOT NULL DEFAULT 0,
  total_piutang_tunai bigint NOT NULL DEFAULT 0,
  total_deposit_tunai bigint NOT NULL DEFAULT 0,
  total_tarik_deposit_tunai bigint NOT NULL DEFAULT 0,
  total_refund_tunai bigint NOT NULL DEFAULT 0,
  total_biaya_kasir bigint NOT NULL DEFAULT 0,
  kas_sistem bigint NOT NULL DEFAULT 0,
  kas_fisik bigint NOT NULL DEFAULT 0,
  selisih bigint NOT NULL DEFAULT 0,
  catatan_buka text NOT NULL DEFAULT '',
  catatan_tutup text NOT NULL DEFAULT '',
  ditutup_oleh text NOT NULL DEFAULT '',
  ditutup_oleh_nama text NOT NULL DEFAULT '',
  total_kasbon_keluar bigint NOT NULL DEFAULT 0,
  total_kasbon_masuk bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS shift_kasir_tenant_status_idx ON public.shift_kasir (tenant_id, status, waktu_buka DESC) WHERE NOT deleted;

-- 27. Penawaran (RAB)
CREATE TABLE IF NOT EXISTS public.penawaran (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('rab'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  no_penawaran text NOT NULL,
  tanggal timestamptz NOT NULL DEFAULT now(),
  berlaku_sampai date NULL,
  kasir_id text NOT NULL DEFAULT '',
  kasir_nama text NOT NULL DEFAULT '',
  pelanggan_id text NOT NULL DEFAULT '',
  pelanggan_nama text NOT NULL DEFAULT '',
  pelanggan_hp text NOT NULL DEFAULT '',
  alamat_kirim text NOT NULL DEFAULT '',
  judul_proyek text NOT NULL DEFAULT '',
  subtotal bigint NOT NULL DEFAULT 0,
  diskon_tipe text NOT NULL DEFAULT '',
  diskon_nilai numeric(14,3) NOT NULL DEFAULT 0,
  diskon bigint NOT NULL DEFAULT 0,
  ongkir bigint NOT NULL DEFAULT 0,
  total bigint NOT NULL DEFAULT 0,
  pengiriman text NOT NULL DEFAULT 'ambil',
  catatan text NOT NULL DEFAULT '',
  items_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'aktif',
  penjualan_id text NOT NULL DEFAULT '',
  no_nota_konversi text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS penawaran_tenant_tanggal_idx ON public.penawaran (tenant_id, tanggal DESC) WHERE NOT deleted;

-- 28. Tutup_Buku
CREATE TABLE IF NOT EXISTS public.tutup_buku (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('tbk'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  periode text NOT NULL,
  tipe text NOT NULL DEFAULT 'bulanan' CHECK (tipe IN ('harian', 'bulanan')),
  status text NOT NULL DEFAULT 'terkunci',
  waktu_tutup timestamptz NOT NULL DEFAULT now(),
  ditutup_oleh text NOT NULL DEFAULT '',
  ditutup_oleh_nama text NOT NULL DEFAULT '',
  omset_kotor bigint NOT NULL DEFAULT 0,
  total_diskon bigint NOT NULL DEFAULT 0,
  omset_bersih bigint NOT NULL DEFAULT 0,
  total_hpp bigint NOT NULL DEFAULT 0,
  laba_kotor bigint NOT NULL DEFAULT 0,
  total_biaya bigint NOT NULL DEFAULT 0,
  laba_bersih bigint NOT NULL DEFAULT 0,
  margin_persen numeric(7,2) NOT NULL DEFAULT 0,
  total_transaksi integer NOT NULL DEFAULT 0,
  total_pembelian bigint NOT NULL DEFAULT 0,
  arus_kas_masuk bigint NOT NULL DEFAULT 0,
  arus_kas_keluar bigint NOT NULL DEFAULT 0,
  arus_kas_bersih bigint NOT NULL DEFAULT 0,
  saldo_piutang bigint NOT NULL DEFAULT 0,
  saldo_hutang bigint NOT NULL DEFAULT 0,
  valuasi_stok bigint NOT NULL DEFAULT 0,
  selisih_shift bigint NOT NULL DEFAULT 0,
  setoran_owner bigint NOT NULL DEFAULT 0,
  sisa_modal_besok bigint NOT NULL DEFAULT 0,
  catatan text NOT NULL DEFAULT '',
  snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS tutup_buku_tenant_periode_uniq
  ON public.tutup_buku (tenant_id, tipe, periode) WHERE NOT deleted;

-- 29. Mutasi_Lokasi
CREATE TABLE IF NOT EXISTS public.mutasi_lokasi (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('mts'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  no_mutasi text NOT NULL,
  tanggal timestamptz NOT NULL DEFAULT now(),
  arah text NOT NULL DEFAULT 'gudang_ke_toko',
  asal text NOT NULL DEFAULT 'gudang',
  tujuan text NOT NULL DEFAULT 'toko',
  pembawa text NOT NULL DEFAULT '',
  catatan text NOT NULL DEFAULT '',
  total_item integer NOT NULL DEFAULT 0,
  total_qty_dasar numeric(14,3) NOT NULL DEFAULT 0,
  items_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'selesai',
  void_alasan text NOT NULL DEFAULT '',
  void_oleh text NOT NULL DEFAULT '',
  void_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS mutasi_lokasi_tenant_tanggal_idx ON public.mutasi_lokasi (tenant_id, tanggal DESC) WHERE NOT deleted;

-- 30. Barang_Rusak
CREATE TABLE IF NOT EXISTS public.barang_rusak (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('rsk'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  no_rusak text NOT NULL,
  tanggal timestamptz NOT NULL DEFAULT now(),
  produk_id text NOT NULL,
  varian_id text NOT NULL DEFAULT '',
  nama text NOT NULL,
  satuan text NOT NULL DEFAULT 'PCS',
  faktor numeric(14,3) NOT NULL DEFAULT 1,
  qty numeric(14,3) NOT NULL DEFAULT 0,
  qty_dasar numeric(14,3) NOT NULL DEFAULT 0,
  lokasi text NOT NULL DEFAULT 'toko',
  kategori_rusak text NOT NULL DEFAULT '',
  tindak_lanjut text NOT NULL DEFAULT 'write_off',
  hpp bigint NOT NULL DEFAULT 0,
  nilai_kerugian bigint NOT NULL DEFAULT 0,
  foto_url text NOT NULL DEFAULT '',
  keterangan text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'diajukan',
  pelapor_id text NOT NULL DEFAULT '',
  pelapor_nama text NOT NULL DEFAULT '',
  disetujui_oleh text NOT NULL DEFAULT '',
  disetujui_at timestamptz NULL,
  klaim_status text NOT NULL DEFAULT '',
  klaim_at timestamptz NULL,
  klaim_catatan text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS barang_rusak_tenant_tanggal_idx ON public.barang_rusak (tenant_id, tanggal DESC) WHERE NOT deleted;

-- 31. Pegawai
CREATE TABLE IF NOT EXISTS public.pegawai (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('pgw'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  kode text NOT NULL,
  nama text NOT NULL,
  jabatan text NOT NULL DEFAULT 'Staf Toko',
  hp text NOT NULL DEFAULT '',
  alamat text NOT NULL DEFAULT '',
  user_id text NOT NULL DEFAULT '',
  pin_hash text NOT NULL DEFAULT '',
  salt text NOT NULL DEFAULT '',
  skema_gaji text NOT NULL DEFAULT 'harian',
  gaji_pokok bigint NOT NULL DEFAULT 0,
  uang_makan bigint NOT NULL DEFAULT 0,
  tarif_lembur bigint NOT NULL DEFAULT 0,
  jam_masuk_std text NOT NULL DEFAULT '07:30',
  jam_pulang_std text NOT NULL DEFAULT '16:30',
  toleransi_telat integer NOT NULL DEFAULT 15,
  tanggal_masuk date NULL,
  aktif boolean NOT NULL DEFAULT true,
  catatan text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS pegawai_tenant_idx ON public.pegawai (tenant_id, aktif) WHERE NOT deleted;

-- 32. Absensi_Pegawai
CREATE TABLE IF NOT EXISTS public.absensi_pegawai (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('abs'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  pegawai_id text NOT NULL REFERENCES public.pegawai(id) ON DELETE CASCADE,
  pegawai_nama text NOT NULL DEFAULT '',
  tanggal date NOT NULL,
  jam_masuk text NOT NULL DEFAULT '',
  jam_pulang text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'hadir',
  terlambat_menit integer NOT NULL DEFAULT 0,
  durasi_menit integer NOT NULL DEFAULT 0,
  lembur_jam numeric(7,2) NOT NULL DEFAULT 0,
  catatan text NOT NULL DEFAULT '',
  dicatat_oleh text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS absensi_tenant_pgw_tgl_uniq
  ON public.absensi_pegawai (tenant_id, pegawai_id, tanggal) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS absensi_tenant_tgl_idx ON public.absensi_pegawai (tenant_id, tanggal DESC) WHERE NOT deleted;

-- 33. Penggajian_Pegawai
CREATE TABLE IF NOT EXISTS public.penggajian_pegawai (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('slp'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  no_slip text NOT NULL,
  pegawai_id text NOT NULL REFERENCES public.pegawai(id) ON DELETE CASCADE,
  pegawai_nama text NOT NULL DEFAULT '',
  jabatan text NOT NULL DEFAULT '',
  skema_gaji text NOT NULL DEFAULT 'harian',
  periode_tipe text NOT NULL DEFAULT 'harian',
  periode_label text NOT NULL DEFAULT '',
  tgl_mulai date NULL,
  tgl_selesai date NULL,
  hari_hadir integer NOT NULL DEFAULT 0,
  hari_setengah integer NOT NULL DEFAULT 0,
  hari_terlambat integer NOT NULL DEFAULT 0,
  total_telat_menit integer NOT NULL DEFAULT 0,
  hari_izin integer NOT NULL DEFAULT 0,
  hari_sakit integer NOT NULL DEFAULT 0,
  hari_alpha integer NOT NULL DEFAULT 0,
  total_lembur_jam numeric(7,2) NOT NULL DEFAULT 0,
  gaji_pokok bigint NOT NULL DEFAULT 0,
  uang_makan bigint NOT NULL DEFAULT 0,
  lembur_nominal bigint NOT NULL DEFAULT 0,
  bonus_total bigint NOT NULL DEFAULT 0,
  bonus_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  potongan_total bigint NOT NULL DEFAULT 0,
  potongan_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_kotor bigint NOT NULL DEFAULT 0,
  total_bersih bigint NOT NULL DEFAULT 0,
  status_bayar text NOT NULL DEFAULT 'draft',
  tanggal_bayar timestamptz NULL,
  sumber_dana text NOT NULL DEFAULT 'kas_toko',
  biaya_id text NOT NULL DEFAULT '',
  biaya_no text NOT NULL DEFAULT '',
  catatan text NOT NULL DEFAULT '',
  kasbon_potong_total bigint NOT NULL DEFAULT 0,
  kasbon_potong_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS penggajian_tenant_created_idx ON public.penggajian_pegawai (tenant_id, created_at DESC) WHERE NOT deleted;

-- 34. Kasbon_Pegawai
CREATE TABLE IF NOT EXISTS public.kasbon_pegawai (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('kbn'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  no_kasbon text NOT NULL,
  pegawai_id text NOT NULL REFERENCES public.pegawai(id) ON DELETE CASCADE,
  pegawai_nama text NOT NULL DEFAULT '',
  jabatan text NOT NULL DEFAULT '',
  tanggal timestamptz NOT NULL DEFAULT now(),
  jumlah bigint NOT NULL DEFAULT 0,
  terbayar bigint NOT NULL DEFAULT 0,
  sisa bigint NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'belum_lunas',
  sumber_dana text NOT NULL DEFAULT 'kas_toko',
  shift_id text NOT NULL DEFAULT '',
  jatuh_tempo date NULL,
  keterangan text NOT NULL DEFAULT '',
  dicatat_oleh text NOT NULL DEFAULT '',
  user_id text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS kasbon_tenant_status_idx ON public.kasbon_pegawai (tenant_id, status) WHERE NOT deleted;
CREATE INDEX IF NOT EXISTS kasbon_tenant_pgw_idx ON public.kasbon_pegawai (tenant_id, pegawai_id) WHERE NOT deleted;

-- 35. Kasbon_Bayar
CREATE TABLE IF NOT EXISTS public.kasbon_bayar (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('kby'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  no_bayar text NOT NULL,
  kasbon_id text NOT NULL REFERENCES public.kasbon_pegawai(id) ON DELETE CASCADE,
  no_kasbon text NOT NULL DEFAULT '',
  pegawai_id text NOT NULL DEFAULT '',
  pegawai_nama text NOT NULL DEFAULT '',
  tanggal timestamptz NOT NULL DEFAULT now(),
  jumlah bigint NOT NULL DEFAULT 0,
  metode text NOT NULL DEFAULT 'tunai',
  tujuan_kas text NOT NULL DEFAULT 'kas_toko',
  shift_id text NOT NULL DEFAULT '',
  ref_slip_id text NOT NULL DEFAULT '',
  ref_no_slip text NOT NULL DEFAULT '',
  catatan text NOT NULL DEFAULT '',
  dicatat_oleh text NOT NULL DEFAULT '',
  user_id text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS kasbon_bayar_tenant_kbn_idx ON public.kasbon_bayar (tenant_id, kasbon_id) WHERE NOT deleted;

-- 36. Pengaturan
CREATE TABLE IF NOT EXISTS public.pengaturan (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('cfg'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  key text NOT NULL,
  value jsonb NOT NULL DEFAULT 'null'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS pengaturan_tenant_key_uniq
  ON public.pengaturan (tenant_id, key) WHERE NOT deleted;

-- 37. Log_Audit
CREATE TABLE IF NOT EXISTS public.log_audit (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('aud'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id text NOT NULL DEFAULT '',
  aksi text NOT NULL,
  modul text NOT NULL DEFAULT '',
  ref_id text NOT NULL DEFAULT '',
  detail_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS log_audit_tenant_created_idx ON public.log_audit (tenant_id, created_at DESC);

-- 38. Counters (penomoran dokumen atomik per tenant)
CREATE TABLE IF NOT EXISTS public.counters (
  id text PRIMARY KEY DEFAULT private.gen_sortable_id('cnt'),
  tenant_id text NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  key text NOT NULL,
  nilai bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  deleted boolean NOT NULL DEFAULT false,
  UNIQUE (tenant_id, key)
);

-- ============================================================================
-- BAGIAN C: KEAMANAN RLS & LOCKDOWN DATA API (DEFENSE-IN-DEPTH)
-- ============================================================================
-- Seluruh tabel public mengaktifkan RLS dan mencabut akses langsung dari role
-- anon/authenticated sehingga 100% trafik wajib melalui Edge Function API yang
-- memverifikasi token sesi, tenant_id, status aktif, role, dan paket Basic/Pro.

DO $$
DECLARE
  tbl text;
  all_tables text[] := ARRAY[
    'tenants', 'promo_codes', 'subscription_logs', 'super_admins', 'super_admin_sessions',
    'users', 'sesi', 'kategori', 'produk', 'varian', 'satuan_konversi',
    'pelanggan', 'supplier', 'penjualan', 'penjualan_item', 'penjualan_bayar',
    'pembelian', 'pembelian_item', 'piutang', 'hutang', 'pembayaran',
    'poin_log', 'deposit_log', 'hadiah', 'penukaran_hadiah', 'kartu_stok',
    'opname', 'retur', 'retur_item', 'biaya', 'shift_kasir', 'penawaran',
    'tutup_buku', 'mutasi_lokasi', 'barang_rusak', 'pegawai', 'absensi_pegawai',
    'penggajian_pegawai', 'kasbon_pegawai', 'kasbon_bayar', 'pengaturan',
    'log_audit', 'counters'
  ];
BEGIN
  FOREACH tbl IN ARRAY all_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', tbl);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', tbl);
  END LOOP;
END $$;

-- Pasang trigger updated_at otomatis pada seluruh tabel yang memiliki kolom updated_at
DO $$
DECLARE
  tbl text;
  tables_with_updated_at text[] := ARRAY[
    'tenants', 'promo_codes', 'super_admins',
    'users', 'sesi', 'kategori', 'produk', 'varian', 'satuan_konversi',
    'pelanggan', 'supplier', 'penjualan', 'penjualan_item', 'penjualan_bayar',
    'pembelian', 'pembelian_item', 'piutang', 'hutang', 'pembayaran',
    'poin_log', 'deposit_log', 'hadiah', 'penukaran_hadiah', 'kartu_stok',
    'opname', 'retur', 'retur_item', 'biaya', 'shift_kasir', 'penawaran',
    'tutup_buku', 'mutasi_lokasi', 'barang_rusak', 'pegawai', 'absensi_pegawai',
    'penggajian_pegawai', 'kasbon_pegawai', 'kasbon_bayar', 'pengaturan',
    'log_audit', 'counters'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables_with_updated_at LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.set_updated_at()',
      tbl, tbl
    );
  END LOOP;
END $$;

-- Kode promo contoh bawaan untuk pendaftaran kunjungan toko offline (Trial Bisnis Pro 90 Hari)
INSERT INTO public.promo_codes (id, kode, nama, plan_target, durasi_hari, sales_nama, wilayah, kuota_maks, aktif, catatan)
VALUES (
  'prm_default_offline_90',
  'PRO3BLN',
  'Trial Bisnis Pro 3 Bulan (Kunjungan Toko Offline)',
  'trial_pro',
  90,
  'Tim Sales GAFFI',
  'Nasional',
  NULL,
  true,
  'Kode promo bawaan untuk aktivasi Trial Bisnis Pro 90 hari saat pendaftaran di toko offline.'
)
ON CONFLICT (kode) DO NOTHING;
