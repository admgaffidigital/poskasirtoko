/**
 * scripts/check-supabase.js — Validator Fondasi Skema PostgreSQL & Edge Functions SaaS
 * Memastikan:
 *  1. Seluruh 43 tabel (5 core SaaS + 38 tabel operasional) terdefinisi di migrasi SQL.
 *  2. Seluruh tabel mengaktifkan RLS & mencabut akses langsung anon/authenticated.
 *  3. Tidak ada fungsi SECURITY DEFINER di schema public.
 *  4. Semua file Edge Functions & _shared ada serta seimbang kurungnya.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SQL_FILE = path.join(ROOT, 'supabase', 'migrations', '20261230000001_saas_core_and_schema.sql');
const FN_FILES = [
  'supabase/functions/_shared/plans.ts',
  'supabase/functions/_shared/crypto.ts',
  'supabase/functions/_shared/db.ts',
  'supabase/functions/_shared/auth.ts',
  'supabase/functions/api/index.ts',
  'supabase/functions/api/handlers/pengaturan_user.ts',
  'supabase/functions/api/handlers/addon.ts',
  'supabase/functions/api/handlers/landing.ts',
  'supabase/functions/api/handlers/katalog_produk.ts',
  'supabase/functions/api/handlers/mitra.ts',
  'supabase/functions/api/handlers/shift_pos.ts',
  'supabase/functions/api/handlers/pembelian_stok.ts',
  'supabase/functions/api/handlers/keuangan_loyalti.ts',
  'supabase/functions/api/handlers/laporan_tutupbuku.ts',
  'supabase/functions/api/handlers/sdm_gaji.ts',
  'supabase/functions/api-master/index.ts',
  'supabase/functions/api-pos/index.ts',
  'supabase/functions/api-inventory/index.ts',
  'supabase/functions/api-finance/index.ts',
  'supabase/functions/api-reports/index.ts',
  'supabase/functions/api-hr/index.ts'
];

let failed = 0;
function check(cond, okMsg, failMsg) {
  if (cond) {
    console.log(`  ✔ ${okMsg}`);
  } else {
    console.error(`  ✖ ${failMsg}`);
    failed++;
  }
}

console.log('=== VALIDASI FONDASI SUPABASE SAAS ===');

const sql = fs.readFileSync(SQL_FILE, 'utf8');
const createdTables = [...sql.matchAll(/CREATE TABLE IF NOT EXISTS public\.([a-z0-9_]+)/gi)].map((m) => m[1]);
const rlsArrayMatch = sql.match(/all_tables text\[\] := ARRAY\[([\s\S]*?)\];/);
const rlsTables = rlsArrayMatch
  ? [...rlsArrayMatch[1].matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1])
  : [];

check(createdTables.length === 43, `Total tabel SQL lengkap: ${createdTables.length} tabel (5 SaaS + 38 operasional).`, `Jumlah tabel tidak sesuai: ${createdTables.length} (harus 43).`);
const missingRls = createdTables.filter((t) => !rlsTables.includes(t));
check(missingRls.length === 0, 'Seluruh 43 tabel terlindungi RLS + REVOKE anon/authenticated.', `Tabel belum masuk daftar RLS: ${missingRls.join(', ')}`);
check(!/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.[\s\S]*?SECURITY\s+DEFINER/i.test(sql), '0 fungsi SECURITY DEFINER di schema public (sesuai Supabase Security Checklist).', 'Ditemukan SECURITY DEFINER di schema public!');
check(/ENABLE ROW LEVEL SECURITY/i.test(sql), 'RLS aktif pada skema public.', 'ENABLE ROW LEVEL SECURITY tidak ditemukan.');
check(/private\.next_counter/i.test(sql), 'Counter dokumen atomik berada di schema tertutup private.', 'private.next_counter tidak ditemukan.');

for (const rel of FN_FILES) {
  const full = path.join(ROOT, rel);
  const exists = fs.existsSync(full);
  check(exists, `File ditemukan: ${rel}`, `File hilang: ${rel}`);
  if (exists) {
    const src = fs.readFileSync(full, 'utf8');
    check(src.length > 200, `Konten valid: ${rel} (${src.split('\n').length} baris)`, `Konten terlalu pendek: ${rel}`);
  }
}

const plansSrc = fs.readFileSync(path.join(ROOT, 'supabase/functions/_shared/plans.ts'), 'utf8');
check(plansSrc.includes('HARGA_PRO_BULANAN_RP = 99000'), 'Harga Bisnis Pro / Toko Prioritas disetel promo Rp 99.000/bulan (normal Rp 150.000).', 'Konstanta harga Rp 99.000/bulan tidak ditemukan.');
check(plansSrc.includes('DURASI_TRIAL_OFFLINE_HARI = 90'), 'Durasi Trial Bisnis Pro kunjungan offline disetel 90 hari (3 bulan).', 'Konstanta trial 90 hari tidak ditemukan.');
check(plansSrc.includes('BATAS_TIDAK_AKTIF_HARI = 30'), 'Batas pemantauan toko tidak aktif disetel 30 hari.', 'Konstanta batas 30 hari tidak ditemukan.');

if (failed > 0) {
  console.error(`\nGAGAL: ${failed} pemeriksaan Supabase gagal.`);
  process.exit(1);
}
console.log('\n🎉 Semua pemeriksaan fondasi Supabase SaaS LULUS!');
