#!/usr/bin/env node
/**
 * scripts/check-action-routes.js — Guard Kontrak Routing Aksi Frontend <-> 7 Supabase Edge Functions
 * Memastikan 100% aksi apiCall() di frontend/js diarahkan oleh api.js ke Edge Function yang benar
 * dan benar-benar memiliki handler aktif (0 salah rute, 0 aksi hilang).
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

const EDGE_FUNCTION_FILES = {
  'api': [
    'supabase/functions/api/index.ts',
    'supabase/functions/api/handlers/pengaturan_user.ts',
    'supabase/functions/api/handlers/addon.ts',
    'supabase/functions/api/handlers/landing.ts'
  ],
  'api-master': [
    'supabase/functions/api-master/index.ts',
    'supabase/functions/api/handlers/katalog_produk.ts',
    'supabase/functions/api/handlers/mitra.ts'
  ],
  'api-pos': [
    'supabase/functions/api-pos/index.ts',
    'supabase/functions/api/handlers/shift_pos.ts'
  ],
  'api-inventory': [
    'supabase/functions/api-inventory/index.ts',
    'supabase/functions/api/handlers/pembelian_stok.ts'
  ],
  'api-finance': [
    'supabase/functions/api-finance/index.ts',
    'supabase/functions/api/handlers/keuangan_loyalti.ts'
  ],
  'api-reports': [
    'supabase/functions/api-reports/index.ts',
    'supabase/functions/api/handlers/laporan_tutupbuku.ts'
  ],
  'api-hr': [
    'supabase/functions/api-hr/index.ts',
    'supabase/functions/api/handlers/sdm_gaji.ts'
  ]
};

const ROUTES = [
  { fn: 'api-master', prefixes: ['kategori.', 'produk.', 'katalog.', 'pelanggan.', 'supplier.'] },
  { fn: 'api-pos', prefixes: ['shift.', 'penjualan.'], exact: ['sistem.bootstrap'] },
  { fn: 'api-inventory', prefixes: ['pembelian.', 'gudang.', 'rusak.', 'kartuStok.', 'opname.'] },
  { fn: 'api-finance', prefixes: ['piutang.', 'hutang.', 'retur.', 'deposit.', 'hadiah.', 'member.', 'biaya.', 'penawaran.', 'pengiriman.'] },
  { fn: 'api-reports', prefixes: ['laporan.', 'tutupBuku.'] },
  { fn: 'api-hr', prefixes: ['pegawai.', 'absensi.', 'gaji.', 'kasbon.'] }
];

function resolveTargetFn(action) {
  for (const r of ROUTES) {
    if (r.exact && r.exact.includes(action)) return r.fn;
    if (r.prefixes && r.prefixes.some((p) => action.startsWith(p))) return r.fn;
  }
  return 'api';
}

const fnActions = {};
for (const [fn, relFiles] of Object.entries(EDGE_FUNCTION_FILES)) {
  const set = new Set();
  for (const rel of relFiles) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const m of src.matchAll(/case\s+['"]([^'"]+)['"]\s*:/g)) set.add(m[1]);
    for (const m of src.matchAll(/action\s*===\s*['"]([^'"]+)['"]/g)) set.add(m[1]);
    for (const m of src.matchAll(/['"]([a-zA-Z0-9_]+\.[a-zA-Z0-9_.-]+)['"]\s*:/g)) set.add(m[1]);
  }
  fnActions[fn] = set;
}

const feActions = new Map();
function scanDir(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scanDir(full);
    else if (full.endsWith('.js')) {
      const s = fs.readFileSync(full, 'utf8');
      for (const m of s.matchAll(/\b(?:apiCall|apiCallSafe|apiCallPublic|callApi|panggilApi|enqueueOfflineAction)\s*\(\s*['"]([a-zA-Z0-9_.-]+)['"]/g)) {
        const act = m[1];
        if (!feActions.has(act)) feActions.set(act, new Set());
        feActions.get(act).add(path.relative(ROOT, full));
      }
    }
  }
}
scanDir(path.join(ROOT, 'frontend/js'));

const fnNames = Object.keys(EDGE_FUNCTION_FILES);
const allHandled = new Set(fnNames.flatMap((d) => [...fnActions[d]]));
let gagal = 0;

for (const [act, files] of feActions.entries()) {
  const targetFn = resolveTargetFn(act);
  if (!fnActions[targetFn].has(act)) {
    gagal++;
    if (allHandled.has(act)) {
      const actual = fnNames.filter((d) => fnActions[d].has(act)).join(', ');
      console.error(`✖ SALAH RUTE: "${act}" diarahkan ke [${targetFn}], tetapi ditangani di [${actual}] (${[...files].join(', ')})`);
    } else {
      console.error(`✖ HANDLER HILANG: "${act}" (target: ${targetFn}) dipanggil oleh ${[...files].join(', ')}`);
    }
  }
}

if (gagal > 0) {
  console.error(`\n❌ Validasi kontrak aksi gagal: ${gagal} masalah ditemukan.`);
  process.exit(1);
}

console.log(`✔ Kontrak API Frontend <-> 7 Edge Functions 100% VALID (${feActions.size} aksi unik, 0 salah rute, 0 handler hilang).`);
