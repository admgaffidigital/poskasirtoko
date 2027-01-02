-- ============================================================================
-- Migration: 20270103000002_landing_tinting_guide.sql
-- Tujuan   : Menambahkan panduan lengkap Mesin Cat Tinting (Mix Warna) pada
--            CMS Landing Page (public.landing_guides) & menonjolkan keunggulan
--            Mode Cat Tinting di Hero Lead + FAQ (public.landing_config).
-- ============================================================================

INSERT INTO public.landing_guides (id, kategori, judul, ringkasan, langkah, tips, foto_url, urutan, aktif)
VALUES (
  'gd_seed_05',
  'Langkah 05 • Mesin Cat Tinting',
  'Cara Mengelola & Transaksi Cat Tinting (Mix Mesin Warna)',
  'Solusi khusus toko bangunan bermesin oplos cat (Jotun, Nippon, Dulux, Avian, Mowilex) — cukup daftarkan kaleng Base, tanpa input ribuan kode warna.',
  '[
    "Di Manajemen Produk, input kaleng cat dasar saja (contoh: Dulux Catylac 5Kg Base A), lalu aktifkan saklar Produk Cat Tinting & atur Estimasi Modal (HPP) Tinta (standar 65%).",
    "Saat pembeli memilih warna di mesin tinting, kasir cukup ketuk produk kaleng Base di layar POS — panel Mix Mesin Cat Tinting otomatis terbuka.",
    "Ketik Kode / Nama Warna (contoh: NP OW 1001P - Barley White) dan salin Harga Jadi otomatis dari layar mesin atau stiker kaleng (kolom Tambahan Tinta tersinkron otomatis 2 arah).",
    "Jika 1 nota memesan beberapa kaleng Base A dengan warna berbeda, masukkan satu per satu — sistem memisahkan baris warna di struk & tetap memotong stok Base A secara tepat.",
    "Kode warna tercetak rapi di Struk Thermal, Faktur A5, & Surat Jalan; Laporan Laba Rugi otomatis menghitung HPP Base + Modal Tinta sementara HPP tetap rahasia dari kasir."
  ]'::jsonb,
  'Untuk toko tanpa mesin cat tinting, biarkan saklar Cat Tinting nonaktif — alur kasir tetap cepat 1 klik seperti biasa. Jangan catat ulang refill tinta ke Biaya Operasional bila sudah memakai Estimasi HPP Tinta 65% agar laba rugi tidak double-count.',
  '',
  50,
  true
)
ON CONFLICT (id) DO UPDATE SET
  kategori = EXCLUDED.kategori,
  judul = EXCLUDED.judul,
  ringkasan = EXCLUDED.ringkasan,
  langkah = EXCLUDED.langkah,
  tips = EXCLUDED.tips,
  urutan = EXCLUDED.urutan,
  aktif = EXCLUDED.aktif,
  updated_at = now();

UPDATE public.landing_config
SET
  hero_lead = 'Satu ekosistem kasir cloud PostgreSQL lengkap — mulai dari jual desimal kiloan/meteran, Mode Cat Tinting (Mix Mesin Warna), multi-satuan, foto per varian, stok Toko & Gudang, HPP, piutang proyek, hingga Add-On perlengkapan kasir siap pakai.',
  faqs = CASE
    WHEN EXISTS (
      SELECT 1 FROM jsonb_array_elements(COALESCE(faqs, '[]'::jsonb)) elem
      WHERE lower(COALESCE(elem->>'tanya', '')) LIKE '%cat tinting%'
    ) THEN faqs
    ELSE COALESCE(faqs, '[]'::jsonb) || jsonb_build_array(
      jsonb_build_object(
        'tanya', 'Apakah mendukung toko bangunan yang memiliki mesin mix cat tinting (Jotun, Nippon, Dulux, Avian, Mowilex)?',
        'jawab', 'Sangat mendukung! GAFFI DIGITAL POS memiliki Mode Cat Tinting (Mix Mesin Warna) khusus. Anda cukup mendaftarkan kaleng cat dasarnya saja (Base A/B/C/D) tanpa input ribuan kode warna. Saat transaksi, kasir tinggal ketik kode warna dan salin Harga Jadi otomatis dari layar mesin/stiker kaleng — stok kaleng Base terpotong presisi, kode warna tercetak di struk & faktur, dan HPP modal tinta terhitung otomatis di Laporan Laba Rugi.'
      )
    )
  END,
  updated_at = now()
WHERE id = 'default';
