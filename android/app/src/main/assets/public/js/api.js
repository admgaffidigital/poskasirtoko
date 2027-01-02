/**
 * api.js — Pemanggil Backend Google Apps Script Web App
 * Sesuai kontrak README bagian 9:
 * - Request POST dengan Content-Type: text/plain;charset=utf-8 (hindari preflight CORS)
 * - Format request: { action, token, payload }
 * - Format respons: { ok, data, error, code }
 * - Penanganan timeout, offline, dan error baku
 */

import { CONFIG, getTenantStorage, isTabIsolatedMode } from './config.js';
import { isIdbSupported, idbLoadAllValid, idbPutEntries, idbDeleteKeys, idbClearAll } from './utils/idb-cache.js';

export class ApiError extends Error {
  constructor(message, code = 'SERVER', detail = null) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.detail = detail;
  }
}

// Kunci penyimpanan cache persisten di localStorage untuk fitur Stale-While-Revalidate (SWR)
const PERSISTENT_CACHE_KEY = 'pos_api_cache_v1';

// Cache respons in-memory di sisi klien untuk query baca (read queries)
const memoryApiCache = new Map();

// Koleksi request yang sedang berjalan untuk deduplikasi request identik (In-Flight Request Coalescing)
const inFlightRequests = new Map();

// Generasi cache untuk mencegah request lama/hydrasi IDB menimpa cache setelah invalidate / ganti toko
let cacheGeneration = 0;

// Pengunci keras di level API ketika lisensi klien tidak diizinkan (expired / suspend / not_found)
let apiLockedByLicense = false;

export function setApiLicenseLocked(locked) {
  apiLockedByLicense = Boolean(locked);
}

function ambilTenantScope() {
  const st = getTenantStorage();
  if (st) {
    const kode = String(st.getItem('pos_tenant_kode') || '').trim().toUpperCase();
    if (kode) return kode;
  }
  return 'DEFAULT';
}

function buatCacheKey(action, token, payloadStr) {
  return `${action}::${ambilTenantScope()}::${token}::${payloadStr}`;
}

function buatCachePrefix(action, token) {
  return `${action}::${ambilTenantScope()}::${token}::`;
}

// Aksi yang dapat di-cache dengan aman (TTL segar dalam milidetik; SWR stale window = 6x TTL hingga 15 menit)
const CACHE_CONFIG = {
  'kategori.list': 300000,         // 5 menit
  'pengaturan.get': 600000,        // 10 menit
  'produk.list': 120000,           // 2 menit (katalog instan per filter & paginasi)
  'pelanggan.list': 300000,        // 5 menit (instan 0ms di POS Kasir, Pelanggan, & Loyalti)
  'pelanggan.detail': 60000,       // 1 menit
  'supplier.list': 180000,         // 3 menit
  'hadiah.list': 180000,           // 3 menit
  'user.list': 60000,              // 1 menit
  'auth.me': 45000,                // 45 detik
  'kartuStok.list': 60000,         // 1 menit
  'opname.list': 60000,            // 1 menit
  'gudang.ringkasan': 45000,       // 45 detik
  'gudang.transferList': 45000,    // 45 detik
  'rusak.list': 45000,             // 45 detik
  'pembelian.list': 60000,         // 1 menit
  'pembelian.detail': 60000,       // 1 menit
  'penjualan.list': 60000,         // 1 menit
  'penjualan.detail': 60000,       // 1 menit
  'penjualan.pending.list': 45000, // 45 detik
  'penjualan.shiftKasir': 45000,   // 45 detik
  'shift.aktif': 45000,            // 45 detik
  'shift.list': 60000,             // 1 menit
  'pengiriman.list': 45000,        // 45 detik
  'penawaran.list': 45000,         // 45 detik
  'piutang.list': 60000,           // 1 menit
  'piutang.detail': 60000,         // 1 menit
  'hutang.list': 60000,            // 1 menit
  'hutang.detail': 60000,          // 1 menit
  'retur.list': 60000,             // 1 menit
  'retur.detail': 60000,           // 1 menit
  'biaya.list': 60000,             // 1 menit
  'deposit.riwayat': 60000,        // 1 menit
  'member.riwayatPoin': 60000,     // 1 menit
  'member.riwayatTukar': 60000,    // 1 menit
  'laporan.dashboard': 60000,      // 1 menit
  'laporan.penjualan': 60000,      // 1 menit
  'laporan.pembelian': 60000,      // 1 menit
  'laporan.arusKas': 60000,        // 1 menit
  'laporan.labaRugi': 60000,       // 1 menit
  'laporan.stokValuasi': 60000,    // 1 menit
  'tutupBuku.list': 60000,         // 1 menit
  'tutupBuku.rekapHarian': 30000,  // 30 detik
  'tutupBuku.evaluasiBulanan': 45000, // 45 detik
  'pegawai.list': 180000,          // 3 menit
  'absensi.harian': 30000,         // 30 detik
  'absensi.rekapBulanan': 60000,   // 1 menit
  'gaji.list': 60000,              // 1 menit
  'kasbon.list': 45000,            // 45 detik
  'produk.__syncVer': 86400000,    // 24 jam (otomatis terhapus bila prefix 'produk.' di-invalidate)
  'pelanggan.__syncVer': 86400000  // 24 jam (otomatis terhapus bila prefix 'pelanggan.' di-invalidate)
};

// Aksi yang disimpan ke localStorage agar instan (0ms) saat halaman di-reload (F5)
const PERSISTABLE_ACTIONS = new Set([
  'kategori.list',
  'pengaturan.get',
  'produk.list',
  'produk.__syncVer',
  'pelanggan.list',
  'pelanggan.__syncVer',
  'supplier.list',
  'hadiah.list',
  'gudang.ringkasan',
  'penjualan.pending.list',
  'shift.aktif',
  'pengiriman.list',
  'retur.list',
  'pembelian.list',
  'piutang.list',
  'hutang.list',
  'biaya.list',
  'pegawai.list',
  'absensi.harian',
  'gaji.list',
  'kasbon.list',
  'laporan.dashboard',
  'laporan.penjualan',
  'laporan.arusKas'
]);

// Aksi master/katalog dengan masa tahan cache SWR panjang (24 jam) di IndexedDB agar buka pagi hari instan 0ms
const LONG_STALE_ACTIONS = new Set([
  'kategori.list',
  'pengaturan.get',
  'produk.list',
  'pelanggan.list',
  'supplier.list',
  'hadiah.list',
  'pegawai.list'
]);

const FULL_CATALOG_PAYLOAD = { aktif_saja: true, semua_aktif: true, page: 1, limit: 1500 };

function hitungStaleExpiry(action, ttl, now = Date.now()) {
  if (LONG_STALE_ACTIONS.has(action)) {
    return now + 86400000; // 24 jam di IndexedDB (tetap revalidasi latar belakang saat TTL segar habis)
  }
  return now + Math.max(ttl * 6, 900000);
}

let idbHydrationPromise = null;
let idbStatsSnapshot = { supported: isIdbSupported(), entries: 0, approxKB: 0 };

// Pola mutasi data yang otomatis mengosongkan cache terkait secara instan
const MUTATION_PATTERNS = [
  { trigger: 'kategori.', targets: ['kategori.', 'produk.', 'laporan.'] },
  { trigger: 'produk.', targets: ['produk.', 'gudang.', 'kartuStok.', 'laporan.'] },
  { trigger: 'penjualan.', targets: ['produk.', 'gudang.', 'pelanggan.', 'penjualan.', 'shift.', 'pengiriman.', 'piutang.', 'kartuStok.', 'laporan.', 'member.', 'deposit.', 'tutupBuku.'] },
  { trigger: 'shift.', targets: ['shift.', 'penjualan.', 'laporan.', 'tutupBuku.'] },
  { trigger: 'tutupBuku.', targets: ['tutupBuku.', 'shift.', 'laporan.'] },
  { trigger: 'pengiriman.', targets: ['pengiriman.', 'penjualan.', 'laporan.'] },
  { trigger: 'penawaran.', targets: ['penawaran.'] },
  { trigger: 'pembelian.', targets: ['produk.', 'gudang.', 'supplier.', 'pembelian.', 'hutang.', 'kartuStok.', 'laporan.', 'tutupBuku.'] },
  { trigger: 'opname.', targets: ['produk.', 'gudang.', 'opname.', 'kartuStok.', 'laporan.', 'tutupBuku.'] },
  { trigger: 'gudang.', targets: ['gudang.', 'produk.', 'kartuStok.', 'laporan.', 'tutupBuku.'] },
  { trigger: 'rusak.', targets: ['rusak.', 'gudang.', 'produk.', 'kartuStok.', 'laporan.', 'tutupBuku.'] },
  { trigger: 'retur.', targets: ['produk.', 'gudang.', 'retur.', 'piutang.', 'hutang.', 'kartuStok.', 'laporan.', 'pelanggan.', 'supplier.', 'penjualan.', 'shift.', 'member.', 'deposit.', 'tutupBuku.'] },
  { trigger: 'piutang.', targets: ['piutang.', 'pelanggan.', 'penjualan.', 'shift.', 'laporan.', 'member.', 'tutupBuku.'] },
  { trigger: 'hutang.', targets: ['hutang.', 'supplier.', 'pembelian.', 'laporan.', 'tutupBuku.'] },
  { trigger: 'pelanggan.', targets: ['pelanggan.', 'piutang.', 'deposit.', 'laporan.'] },
  { trigger: 'deposit.', targets: ['pelanggan.', 'deposit.', 'penjualan.', 'shift.', 'laporan.', 'tutupBuku.'] },
  { trigger: 'supplier.', targets: ['supplier.', 'hutang.', 'laporan.'] },
  { trigger: 'hadiah.', targets: ['hadiah.', 'pelanggan.', 'member.'] },
  { trigger: 'member.', targets: ['pelanggan.', 'hadiah.', 'member.'] },
  { trigger: 'biaya.', targets: ['biaya.', 'penjualan.', 'shift.', 'laporan.', 'tutupBuku.'] },
  { trigger: 'pegawai.', targets: ['pegawai.', 'absensi.', 'gaji.', 'kasbon.'] },
  { trigger: 'absensi.', targets: ['absensi.', 'gaji.'] },
  { trigger: 'gaji.', targets: ['gaji.', 'kasbon.', 'biaya.', 'shift.', 'laporan.', 'tutupBuku.'] },
  { trigger: 'kasbon.', targets: ['kasbon.', 'gaji.', 'shift.', 'penjualan.', 'laporan.', 'tutupBuku.'] },
  { trigger: 'kartuStok.', targets: ['kartuStok.', 'produk.', 'laporan.'] },
  { trigger: 'sistem.', targets: [''] },
  { trigger: 'pengaturan.', targets: ['pengaturan.'] },
  { trigger: 'user.', targets: ['user.', 'auth.'] },
  { trigger: 'auth.gantiPin', targets: ['auth.'] },
  { trigger: 'auth.logout', targets: [''] },
  { trigger: 'auth.login', targets: [''] }
];

let persistTimer = null;
const MAX_MEMORY_CACHE_ENTRIES = 180;
const MAX_PERSIST_BYTES = 550000; // Batas ~550 KB agar localStorage tetap ringan & cepat saat reload

function pangkasCacheMemori() {
  const now = Date.now();
  for (const [k, v] of memoryApiCache.entries()) {
    if (!v || (v.staleExpiry && now >= v.staleExpiry)) {
      memoryApiCache.delete(k);
    }
  }
  if (memoryApiCache.size > MAX_MEMORY_CACHE_ENTRIES) {
    const excess = memoryApiCache.size - MAX_MEMORY_CACHE_ENTRIES;
    let removed = 0;
    for (const k of memoryApiCache.keys()) {
      memoryApiCache.delete(k);
      if (++removed >= excess) break;
    }
  }
}

function muatCachePersisten() {
  if (isTabIsolatedMode() || typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(PERSISTENT_CACHE_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw);
    const now = Date.now();
    const scope = ambilTenantScope();
    let expiredFound = false;
    for (const [k, v] of Object.entries(obj)) {
      const parts = k.split('::');
      if (parts.length < 4 || parts[1] !== scope) {
        expiredFound = true;
        continue;
      }
      if (v && v.staleExpiry && now < v.staleExpiry) {
        memoryApiCache.set(k, v);
      } else {
        expiredFound = true;
      }
    }
    if (expiredFound) jadwalkanSimpanCachePersisten();
  } catch (_) { }
}

function adalahEntriBeratLocalStorage(key, act) {
  if (act === 'produk.list') {
    return key.includes('"semua_aktif":true') || key.includes('"limit":1500') || key.includes('"limit":500') || key.includes('"limit":250');
  }
  if (act === 'pelanggan.list') {
    return key.includes('"semua":true') || key.includes('"limit":500');
  }
  return false;
}

function jadwalkanSimpanCachePersisten() {
  if (isTabIsolatedMode()) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    try {
      pangkasCacheMemori();
      const objLs = {};
      const idbBatch = [];
      const now = Date.now();
      let lsCount = 0;
      let lsEstBytes = 2;
      let idbEstBytes = 0;

      for (const [k, v] of memoryApiCache.entries()) {
        const act = k.split('::')[0] || '';
        if (PERSISTABLE_ACTIONS.has(act) && v && now < v.staleExpiry) {
          if (idbBatch.length < 120) {
            idbBatch.push({ key: k, value: v });
          }
          // Entri berat (katalog/pelanggan penuh) cukup disimpan asinkron ke IndexedDB agar main-thread & localStorage ringan
          if (adalahEntriBeratLocalStorage(k, act)) {
            const itemsLen = Array.isArray(v?.data?.items) ? v.data.items.length : 0;
            idbEstBytes += k.length + (itemsLen * 420);
            continue;
          }
          // Simpan subset ringkas di localStorage untuk first-paint sinkron 0ms
          if (typeof localStorage !== 'undefined' && lsCount < 40) {
            const entryJson = JSON.stringify(v);
            idbEstBytes += k.length + entryJson.length;
            if (lsEstBytes + k.length + entryJson.length <= MAX_PERSIST_BYTES) {
              objLs[k] = v;
              lsEstBytes += k.length + entryJson.length + 6;
              lsCount++;
            }
          }
        }
      }

      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(PERSISTENT_CACHE_KEY, JSON.stringify(objLs));
        } catch (_) { }
      }

      if (isIdbSupported() && idbBatch.length > 0) {
        idbStatsSnapshot = {
          supported: true,
          entries: idbBatch.length,
          approxKB: Number((idbEstBytes / 1024).toFixed(1))
        };
        idbPutEntries(idbBatch).catch(() => { });
      }
    } catch (_) { }
  }, 180);
}

/**
 * Hidrasi penuh cache API dari IndexedDB saat startup aplikasi (timeout aman max 160ms)
 */
export function hydrateApiCacheFromIdb(timeoutMs = 160) {
  if (isTabIsolatedMode() || !isIdbSupported()) return Promise.resolve({ hydrated: 0 });
  if (idbHydrationPromise) return idbHydrationPromise;

  const startGen = cacheGeneration;
  const scope = ambilTenantScope();
  const loadPromise = idbLoadAllValid(Date.now())
    .then(({ entries, approxBytes }) => {
      if (startGen !== cacheGeneration) return { hydrated: 0, aborted: true };
      let hydrated = 0;
      const now = Date.now();
      for (let i = 0; i < entries.length; i++) {
        const { key, value } = entries[i];
        if (!key || !value || !value.staleExpiry || now >= value.staleExpiry) continue;
        const parts = key.split('::');
        if (parts.length < 4 || parts[1] !== scope) continue;
        const existing = memoryApiCache.get(key);
        if (!existing || (value.expiry || 0) > (existing.expiry || 0)) {
          memoryApiCache.set(key, value);
          hydrated++;
        }
      }
      idbStatsSnapshot = {
        supported: true,
        entries: hydrated,
        approxKB: Number((approxBytes / 1024).toFixed(1))
      };
      return { hydrated, totalIdb: entries.length };
    })
    .catch(() => ({ hydrated: 0, totalIdb: 0 }));

  idbHydrationPromise = Promise.race([
    loadPromise,
    new Promise((resolve) => setTimeout(() => resolve({ hydrated: 0, timedOut: true }), timeoutMs))
  ]);

  return idbHydrationPromise;
}

/**
 * Periksa apakah aksi + payload sudah memiliki cache yang masih segar di memori
 */
export function hasFreshApiCache(action, payload = {}, explicitToken = null) {
  if (!CACHE_CONFIG[action]) return false;
  const token = ambilTokenAktif(explicitToken);
  const payloadStr = payload && Object.keys(payload).length > 0 ? JSON.stringify(payload) : '';
  const cacheKey = buatCacheKey(action, token, payloadStr);
  const entry = memoryApiCache.get(cacheKey);
  return Boolean(entry && Date.now() < entry.expiry);
}

/**
 * Periksa apakah aksi + payload sudah punya cache instan (Fresh atau Stale-While-Revalidate)
 * agar UI tidak berkedip menampilkan skeleton saat berpindah tab/halaman.
 */
export function hasUsableApiCache(action, payload = {}, explicitToken = null) {
  if (!CACHE_CONFIG[action] || Date.now() < forceFreshUntil) return false;
  const token = ambilTokenAktif(explicitToken);
  const payloadStr = payload && Object.keys(payload).length > 0 ? JSON.stringify(payload) : '';
  const cacheKey = buatCacheKey(action, token, payloadStr);
  const entry = memoryApiCache.get(cacheKey);
  return Boolean(entry && entry.staleExpiry && Date.now() < entry.staleExpiry);
}

/**
 * Ringkasan statistik cache API klien untuk halaman Perawatan & Diagnostik Sistem
 */
export function getApiCacheStats() {
  pangkasCacheMemori();
  const now = Date.now();
  let freshCount = 0;
  let staleCount = 0;
  for (const v of memoryApiCache.values()) {
    if (v && now < v.expiry) freshCount++;
    else if (v && now < v.staleExpiry) staleCount++;
  }
  let persistedBytes = 0;
  let totalStorageBytes = 0;
  if (typeof localStorage !== 'undefined') {
    try {
      persistedBytes = (localStorage.getItem(PERSISTENT_CACHE_KEY) || '').length;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) totalStorageBytes += key.length + (localStorage.getItem(key) || '').length;
      }
    } catch (_) { }
  }
  return {
    totalEntries: memoryApiCache.size,
    freshEntries: freshCount,
    staleEntries: staleCount,
    inFlightCount: inFlightRequests.size,
    persistedKB: Number((persistedBytes / 1024).toFixed(1)),
    totalStorageKB: Number((totalStorageBytes / 1024).toFixed(1)),
    idbSupported: idbStatsSnapshot.supported,
    idbEntries: idbStatsSnapshot.entries,
    idbKB: idbStatsSnapshot.approxKB,
    hasLocalCatalog: hasFullLocalCatalog()
  };
}

// Hidrasi cache dari localStorage saat modul dimuat pertama kali
muatCachePersisten();

function ambilTokenAktif(explicitToken) {
  let token = explicitToken;
  const st = getTenantStorage();
  if (!token && st) {
    const raw = st.getItem('pos_token') || '';
    if (raw.startsWith('"') && raw.endsWith('"')) {
      try { token = JSON.parse(raw); } catch { token = raw; }
    } else {
      token = raw;
    }
  }
  return (token || '').trim();
}

/**
 * Isi cache API secara langsung (mis. dari hasil auth.me atau prefetch gabungan)
 */
export function seedApiCache(action, payload = {}, data, explicitToken = null) {
  const ttl = CACHE_CONFIG[action];
  if (!ttl || data === undefined) return;
  const token = ambilTokenAktif(explicitToken);
  const payloadStr = payload && Object.keys(payload).length > 0 ? JSON.stringify(payload) : '';
  const cacheKey = buatCacheKey(action, token, payloadStr);
  const now = Date.now();
  memoryApiCache.set(cacheKey, {
    data,
    expiry: now + ttl,
    staleExpiry: hitungStaleExpiry(action, ttl, now)
  });
  if (PERSISTABLE_ACTIONS.has(action)) {
    jadwalkanSimpanCachePersisten();
  }
}

export function getBootstrapKnownSync(explicitToken = null) {
  const token = ambilTokenAktif(explicitToken);
  if (!token) return null;
  const known = {};
  if (hasFullLocalCatalog(token)) {
    const ePrd = memoryApiCache.get(buatCacheKey('produk.__syncVer', token, ''));
    if (ePrd && ePrd.data && Date.now() < (ePrd.staleExpiry || 0)) {
      known.produk = String(ePrd.data);
    }
  }
  if (hasUsableApiCache('pelanggan.list', { semua: true }, token)) {
    const ePel = memoryApiCache.get(buatCacheKey('pelanggan.__syncVer', token, ''));
    if (ePel && ePel.data && Date.now() < (ePel.staleExpiry || 0)) {
      known.pelanggan = String(ePel.data);
    }
  }
  return Object.keys(known).length > 0 ? known : null;
}

let chainingCatalogToken = '';
function lengkapiKatalogLokalJikaTerpotong(token, apiUrlSnap) {
  if (!token || chainingCatalogToken === token || typeof navigator === 'undefined' || !navigator.onLine) return;
  const fullKey = buatCacheKey('produk.list', token, JSON.stringify(FULL_CATALOG_PAYLOAD));
  const fullEntry = memoryApiCache.get(fullKey);
  if (!fullEntry || !fullEntry.data || !fullEntry.data.has_more || !Array.isArray(fullEntry.data.items)) return;

  chainingCatalogToken = token;
  const startGen = cacheGeneration;
  const jalankan = async () => {
    try {
      const seen = new Set(fullEntry.data.items.map((x) => x && x.id).filter(Boolean));
      const gabungan = [...fullEntry.data.items];
      let page = 2;
      let hasMore = true;
      const totalTarget = Number(fullEntry.data.total || gabungan.length);

      while (hasMore && page <= 5 && startGen === cacheGeneration && navigator.onLine) {
        const res = await apiCall('produk.list', { aktif_saja: true, semua_aktif: true, page, limit: FULL_CATALOG_PAYLOAD.limit }, { token, skipCache: true });
        if (startGen !== cacheGeneration) return;
        const batch = Array.isArray(res?.items) ? res.items : [];
        if (!batch.length) break;
        batch.forEach((pr) => {
          if (pr && pr.id && !seen.has(pr.id)) {
            seen.add(pr.id);
            gabungan.push(pr);
          }
        });
        hasMore = Boolean(res?.has_more) && gabungan.length < totalTarget;
        page++;
      }

      if (startGen === cacheGeneration && !hasMore) {
        seedApiCache('produk.list', FULL_CATALOG_PAYLOAD, {
          items: gabungan,
          total: gabungan.length,
          page: 1,
          limit: FULL_CATALOG_PAYLOAD.limit,
          has_more: false
        }, token);
      }
    } catch (_) {
      // Abaikan gangguan latar belakang; query akan fallback ke server
    } finally {
      if (chainingCatalogToken === token) chainingCatalogToken = '';
    }
  };

  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(() => { jalankan(); }, { timeout: 2500 });
  } else {
    setTimeout(() => { jalankan(); }, 900);
  }
}

/**
 * Semai seluruh paket hasil endpoint gabungan sistem.bootstrap ke cache lokal (RAM + IndexedDB)
 * sehingga seluruh modul langsung terbuka 0ms tanpa waterfall request.
 */
export function seedBootstrapBundle(bundle, explicitToken = null) {
  if (!bundle || typeof bundle !== 'object') return;
  const token = ambilTokenAktif(explicitToken);
  const now = Date.now();

  if (bundle.pengaturan) {
    seedApiCache('pengaturan.get', {}, { pengaturan: bundle.pengaturan }, token);
  }
  if (bundle.kategori && Array.isArray(bundle.kategori.items)) {
    seedApiCache('kategori.list', {}, bundle.kategori, token);
    seedApiCache('kategori.list', { aktif_saja: true }, bundle.kategori, token);
  }
  if (bundle.sync_ver && typeof bundle.sync_ver === 'object') {
    if (bundle.sync_ver.produk) seedApiCache('produk.__syncVer', {}, String(bundle.sync_ver.produk), token);
    if (bundle.sync_ver.pelanggan) seedApiCache('pelanggan.__syncVer', {}, String(bundle.sync_ver.pelanggan), token);
  }

  if (bundle.produk_unchanged) {
    const prodPrefix = buatCachePrefix('produk.list', token);
    const prdTtl = CACHE_CONFIG['produk.list'] || 120000;
    for (const [k, v] of memoryApiCache.entries()) {
      if (k.startsWith(prodPrefix) && v) {
        v.expiry = now + prdTtl;
        v.staleExpiry = hitungStaleExpiry('produk.list', prdTtl, now);
      }
    }
  } else if (bundle.produk_aktif && Array.isArray(bundle.produk_aktif.items)) {
    const items = bundle.produk_aktif.items;
    const total = bundle.produk_aktif.total ?? items.length;
    const hasMore = Boolean(bundle.produk_aktif.has_more);
    seedApiCache('produk.list', FULL_CATALOG_PAYLOAD, {
      items,
      total,
      page: 1,
      limit: FULL_CATALOG_PAYLOAD.limit,
      has_more: hasMore
    }, token);
    // Semai juga halaman pertama POS default (limit 30) agar langsung 0ms
    const page1Items = items.slice(0, 30);
    seedApiCache('produk.list', { aktif_saja: true, page: 1, limit: 30 }, {
      items: page1Items,
      total,
      page: 1,
      limit: 30,
      has_more: total > 30
    }, token);
    if (hasMore) {
      lengkapiKatalogLokalJikaTerpotong(token);
    }
  }

  if (bundle.pelanggan_unchanged) {
    const pelPrefix = buatCachePrefix('pelanggan.list', token);
    const pelTtl = CACHE_CONFIG['pelanggan.list'] || 300000;
    for (const [k, v] of memoryApiCache.entries()) {
      if (k.startsWith(pelPrefix) && v) {
        v.expiry = now + pelTtl;
        v.staleExpiry = hitungStaleExpiry('pelanggan.list', pelTtl, now);
      }
    }
  } else if (bundle.pelanggan && Array.isArray(bundle.pelanggan.items)) {
    const allItems = bundle.pelanggan.items;
    const activeItems = allItems.filter((it) => it.aktif !== false);
    const activeMembers = activeItems.filter((it) => it.tipe === 'member');
    seedApiCache('pelanggan.list', { semua: true }, { items: activeItems, total: activeItems.length, page: 1, limit: activeItems.length }, token);
    seedApiCache('pelanggan.list', { cari: '', tipe: '', level: '', aktif_saja: false, limit: 100 }, { items: allItems, total: allItems.length, page: 1, limit: 100 }, token);
    seedApiCache('pelanggan.list', { tipe: 'member', aktif_saja: true, limit: 100 }, { items: activeMembers, total: activeMembers.length, page: 1, limit: 100 }, token);
    seedApiCache('pelanggan.list', { tipe: 'member', limit: 100 }, { items: activeMembers, total: activeMembers.length, page: 1, limit: 100 }, token);
    seedApiCache('pelanggan.list', { tipe: 'member', aktif_saja: true, limit: 500 }, { items: activeMembers, total: activeMembers.length, page: 1, limit: 500 }, token);
  }
  if (bundle.shift && typeof bundle.shift === 'object') {
    seedApiCache('shift.aktif', {}, bundle.shift, token);
  }
  if (bundle.pending && Array.isArray(bundle.pending.items)) {
    seedApiCache('penjualan.pending.list', {}, bundle.pending, token);
  }
  if (bundle.hadiah && Array.isArray(bundle.hadiah.items)) {
    seedApiCache('hadiah.list', {}, bundle.hadiah, token);
  }
  if (bundle.supplier && Array.isArray(bundle.supplier.items)) {
    seedApiCache('supplier.list', { aktif_saja: true, limit: 100 }, bundle.supplier, token);
    seedApiCache('supplier.list', { aktif_saja: true, limit: 200 }, bundle.supplier, token);
  }
}

function ambilEntriKatalogLokal(explicitToken = null) {
  if (Date.now() < forceFreshUntil) return null;
  const token = ambilTokenAktif(explicitToken);
  const key = buatCacheKey('produk.list', token, JSON.stringify(FULL_CATALOG_PAYLOAD));
  const entry = memoryApiCache.get(key);
  if (!entry || !entry.data || !Array.isArray(entry.data.items)) return null;
  if (entry.data.has_more) return null; // Katalog > 1500 produk aktif, fallback ke query server
  if (entry.staleExpiry && Date.now() >= entry.staleExpiry) return null;
  return entry;
}

/**
 * Cek apakah indeks katalog produk aktif lengkap sudah tersedia di memori/IndexedDB (0ms search)
 */
export function hasFullLocalCatalog(explicitToken = null) {
  return Boolean(ambilEntriKatalogLokal(explicitToken));
}

/**
 * Query katalog produk aktif 100% lokal di RAM (< 5ms, tanpa request ke GAS).
 * Mengembalikan null bila indeks lokal belum siap atau meminta item nonaktif agar otomatis fallback ke server.
 */
export function queryLocalCatalog(payload = {}, explicitToken = null) {
  const p = payload || {};
  if (p.status === 'nonaktif' || p.status === 'semua' || p.aktif_saja === false) return null;
  const entry = ambilEntriKatalogLokal(explicitToken);
  if (!entry) return null;

  let list = entry.data.items;

  if (p.kategori_id && p.kategori_id !== 'semua') {
    const token = ambilTokenAktif(explicitToken);
    const katEntry = memoryApiCache.get(buatCacheKey('kategori.list', token, '')) ||
      memoryApiCache.get(buatCacheKey('kategori.list', token, JSON.stringify({ aktif_saja: true })));
    const targetKatIds = new Set([p.kategori_id]);
    const katItems = katEntry?.data?.items || [];
    for (let i = 0; i < katItems.length; i++) {
      if (katItems[i] && katItems[i].parent_id === p.kategori_id) {
        targetKatIds.add(katItems[i].id);
      }
    }
    list = list.filter((pr) => targetKatIds.has(pr.kategori_id));
  }

  if (p.filter_stok === 'menipis') {
    list = list.filter((pr) => {
      const s = Number(pr.stok || 0);
      return s > 0 && s <= Number(pr.stok_min || 0);
    });
  } else if (p.filter_stok === 'habis') {
    list = list.filter((pr) => Number(pr.stok || 0) <= 0);
  } else if (p.filter_stok === 'tersedia') {
    list = list.filter((pr) => Number(pr.stok || 0) > 0);
  }

  const q = String(p.q || '').trim().toLowerCase();
  if (q) {
    list = list.filter((pr) => {
      if (String(pr.nama || '').toLowerCase().includes(q)) return true;
      if (String(pr.sku || '').toLowerCase().includes(q)) return true;
      if (String(pr.barcode || '').toLowerCase().includes(q)) return true;
      if (Array.isArray(pr.varian)) {
        for (let i = 0; i < pr.varian.length; i++) {
          const v = pr.varian[i];
          if (
            String(v.nama_varian || '').toLowerCase().includes(q) ||
            String(v.sku || '').toLowerCase().includes(q) ||
            String(v.barcode || '').toLowerCase().includes(q)
          ) {
            return true;
          }
        }
      }
      return false;
    });
  }

  const sortBy = String(p.sort || 'terbaru').toLowerCase();
  if (sortBy && sortBy !== 'terbaru') {
    list = [...list].sort((a, b) => {
      if (sortBy === 'terlama') return String(a.created_at || '').localeCompare(String(b.created_at || ''));
      if (sortBy === 'nama_asc') return String(a.nama || '').localeCompare(String(b.nama || ''));
      if (sortBy === 'nama_desc') return String(b.nama || '').localeCompare(String(a.nama || ''));
      if (sortBy === 'stok_asc') return Number(a.stok || 0) - Number(b.stok || 0);
      if (sortBy === 'stok_desc') return Number(b.stok || 0) - Number(a.stok || 0);
      if (sortBy === 'harga_asc') return Number(a.harga_ritel || 0) - Number(b.harga_ritel || 0);
      if (sortBy === 'harga_desc') return Number(b.harga_ritel || 0) - Number(a.harga_ritel || 0);
      return 0;
    });
  }

  const page = Math.max(parseInt(p.page, 10) || 1, 1);
  const limit = Math.max(parseInt(p.limit, 10) || 30, 1);
  const mulai = (page - 1) * limit;
  const total = list.length;

  return {
    items: list.slice(mulai, mulai + limit),
    total,
    page,
    limit,
    has_more: (mulai + limit) < total,
    fromLocalIndex: true,
    isStale: Date.now() >= (entry.expiry || 0)
  };
}

/**
 * Ambil seluruh array produk aktif dari indeks lokal (0ms) untuk modal & utilitas massal
 * (Price Tag, Katalog PDF, Restock Assistant, Product Picker). Mengembalikan null jika belum lengkap.
 */
export function ambilSemuaProdukLokalAktif(explicitToken = null) {
  const entry = ambilEntriKatalogLokal(explicitToken);
  return entry ? entry.data.items : null;
}

/**
 * Pencarian instan barcode / SKU eksak di seluruh katalog produk aktif lokal (0ms)
 */
export function findLocalProductByCode(code, explicitToken = null) {
  const clean = String(code || '').trim().toLowerCase();
  if (!clean) return null;
  const entry = ambilEntriKatalogLokal(explicitToken);
  if (!entry) return null;

  const items = entry.data.items;
  for (let i = 0; i < items.length; i++) {
    const p = items[i];
    if (String(p.barcode || '').toLowerCase() === clean || String(p.sku || '').toLowerCase() === clean) {
      return { produk: p, varian: null };
    }
    if (Array.isArray(p.varian)) {
      for (let j = 0; j < p.varian.length; j++) {
        const v = p.varian[j];
        if (String(v.barcode || '').toLowerCase() === clean || String(v.sku || '').toLowerCase() === clean) {
          return { produk: p, varian: v };
        }
      }
    }
  }
  return null;
}

/**
 * Smart Cache Patch pasca penjualan sukses: langsung kurangi stok produk/varian & perbarui poin/deposit
 * pelanggan di cache lokal (0ms) sehingga kasir langsung siap transaksi berikutnya tanpa reload katalog!
 */
export function patchLocalCacheAfterSale(txPayload = {}, txResult = {}, explicitToken = null) {
  const token = ambilTokenAktif(explicitToken);
  const items = Array.isArray(txPayload.items) ? txPayload.items : [];
  const bulat = (n) => Math.round((Number(n) || 0) * 1000) / 1000;

  if (items.length > 0) {
    // Hitung total pengurangan qty dasar per produk & varian per lokasi (toko vs gudang)
    const defaultLok = txPayload.lokasi_stok === 'gudang' ? 'gudang' : 'toko';
    const deltaProduk = new Map();
    const deltaVarian = new Map();
    const tambahDelta = (map, id, lok, qty) => {
      const cur = map.get(id) || { total: 0, toko: 0, gudang: 0 };
      cur.total = bulat(cur.total + qty);
      if (lok === 'gudang') cur.gudang = bulat(cur.gudang + qty);
      else cur.toko = bulat(cur.toko + qty);
      map.set(id, cur);
    };
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it || !it.produk_id) continue;
      const faktor = Number(it.faktor || it.faktor_konversi || 1) || 1;
      const qtyDasar = bulat(Number(it.qty || 0) * faktor);
      if (qtyDasar <= 0) continue;
      const lok = (it.lokasi_stok || defaultLok) === 'gudang' ? 'gudang' : 'toko';
      tambahDelta(deltaProduk, it.produk_id, lok, qtyDasar);
      if (it.varian_id) {
        tambahDelta(deltaVarian, it.varian_id, lok, qtyDasar);
      }
    }

    const patchedProdukObjs = new WeakSet();
    const patchedVarianObjs = new WeakSet();
    const patchList = (arr) => {
      if (!Array.isArray(arr)) return;
      for (let i = 0; i < arr.length; i++) {
        const pr = arr[i];
        if (!pr || !deltaProduk.has(pr.id) || patchedProdukObjs.has(pr)) continue;
        patchedProdukObjs.add(pr);
        const dPr = deltaProduk.get(pr.id);
        pr.stok = Math.max(0, bulat(Number(pr.stok || 0) - dPr.total));
        if (dPr.toko > 0 && pr.stok_toko !== undefined && pr.stok_toko !== null) {
          pr.stok_toko = Math.max(0, bulat(Number(pr.stok_toko || 0) - dPr.toko));
        }
        if (dPr.gudang > 0 && pr.stok_gudang !== undefined && pr.stok_gudang !== null) {
          pr.stok_gudang = Math.max(0, bulat(Number(pr.stok_gudang || 0) - dPr.gudang));
        }
        if (Array.isArray(pr.varian)) {
          for (let j = 0; j < pr.varian.length; j++) {
            const v = pr.varian[j];
            if (v && deltaVarian.has(v.id) && !patchedVarianObjs.has(v)) {
              patchedVarianObjs.add(v);
              const dV = deltaVarian.get(v.id);
              v.stok = Math.max(0, bulat(Number(v.stok || 0) - dV.total));
              if (dV.toko > 0 && v.stok_toko !== undefined && v.stok_toko !== null) {
                v.stok_toko = Math.max(0, bulat(Number(v.stok_toko || 0) - dV.toko));
              }
              if (dV.gudang > 0 && v.stok_gudang !== undefined && v.stok_gudang !== null) {
                v.stok_gudang = Math.max(0, bulat(Number(v.stok_gudang || 0) - dV.gudang));
              }
            }
          }
        }
      }
    };

    const patchedUntil = Date.now() + 90000;
    const prodPrefix = buatCachePrefix('produk.list', token);
    for (const [k, v] of memoryApiCache.entries()) {
      if (k.startsWith(prodPrefix) && v?.data?.items) {
        patchList(v.data.items);
        // Perpanjang jendela segar lokal pasca patch 0ms agar tidak langsung menembak ulang produk.list 1500 item ke server
        v.expiry = Math.max(Number(v.expiry || 0), patchedUntil);
        if (v.staleExpiry !== undefined) {
          v.staleExpiry = Math.max(Number(v.staleExpiry || 0), patchedUntil + 300000);
        }
      }
    }
  }

  // Patch data pelanggan (poin, level, deposit, sisa_limit) & jaga kesegaran cache lokal
  const pelBaru = txResult?.pelanggan || null;
  const pelId = pelBaru?.id || txPayload?.pelanggan_id || '';
  const patchedPelUntil = Date.now() + 90000;
  const pelPrefix = buatCachePrefix('pelanggan.list', token);
  const patchedPelObjs = pelId ? new WeakSet() : null;
  const totalTempo = pelId && Array.isArray(txPayload.pembayaran)
    ? txPayload.pembayaran.filter((b) => b.metode === 'tempo').reduce((a, b) => a + Number(b.jumlah || 0), 0)
    : 0;
  const saldoDepBaru = pelId ? (pelBaru?.saldo_deposit ?? txResult?.penjualan?.saldo_deposit_setelah) : null;

  for (const [k, v] of memoryApiCache.entries()) {
    if (k.startsWith(pelPrefix) && Array.isArray(v?.data?.items)) {
      v.expiry = Math.max(Number(v.expiry || 0), patchedPelUntil);
      if (v.staleExpiry !== undefined) {
        v.staleExpiry = Math.max(Number(v.staleExpiry || 0), patchedPelUntil + 300000);
      }
      if (pelId) {
        for (let i = 0; i < v.data.items.length; i++) {
          const c = v.data.items[i];
          if (!c || c.id !== pelId || patchedPelObjs.has(c)) continue;
          patchedPelObjs.add(c);
          if (pelBaru) {
            if (pelBaru.poin !== undefined) c.poin = pelBaru.poin;
            if (pelBaru.level !== undefined) c.level = pelBaru.level;
            if (pelBaru.total_belanja !== undefined) c.total_belanja = pelBaru.total_belanja;
          }
          if (saldoDepBaru !== undefined && saldoDepBaru !== null) {
            c.saldo_deposit = Number(saldoDepBaru);
          }
          if (totalTempo > 0 && c.sisa_limit !== undefined) {
            c.sisa_limit = Math.max(0, Number(c.sisa_limit || 0) - totalTempo);
          }
        }
      }
    }
  }

  jadwalkanSimpanCachePersisten();
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('pos-sale-completed', { detail: txResult || {} }));
    } catch (_) { }
  }
}

/**
 * Tandai cache prefix sebagai soft-stale (tetap instan 0ms saat dibaca, lalu revalidasi di latar belakang)
 */
function tandaiCacheSoftStale(prefix) {
  for (const [key, val] of memoryApiCache.entries()) {
    const act = key.split('::')[0] || '';
    if ((act.startsWith(prefix) || key.startsWith(prefix)) && val) {
      val.expiry = 0;
    }
  }
}

/**
 * Tandai cache operasional & laporan lintas perangkat sebagai soft-stale saat perangkat kembali aktif
 * (tetap tampil 0ms bebas kedip SWR, sambil menarik angka terbaru dari perangkat lain di latar belakang)
 */
export function markOperationalCacheSoftStale() {
  const prefixes = [
    'laporan.', 'penjualan.', 'pembelian.', 'biaya.', 'piutang.', 'hutang.',
    'kasbon.', 'absensi.', 'gaji.', 'gudang.', 'opname.', 'rusak.', 'retur.',
    'pengiriman.', 'penawaran.', 'tutupBuku.', 'member.', 'deposit.'
  ];
  prefixes.forEach((p) => tandaiCacheSoftStale(p));
}

let forceFreshUntil = 0;

/**
 * Paksa seluruh pemanggilan apiCall berikutnya selama durasi tertentu untuk melewati pembacaan cache
 * dan mengambil data segar langsung dari server (kemudian memperbarui cache).
 * @param {number} [durationMs=2000]
 */
export function forceNextApiCallsFresh(durationMs = 2000) {
  forceFreshUntil = Date.now() + durationMs;
}

/**
 * Hapus entri cache API (semua atau berdasarkan awalan aksi)
 * @param {string} [prefix=null]
 */
export function invalidateApiCache(prefix = null) {
  if (!prefix) {
    cacheGeneration++;
    idbHydrationPromise = null;
    inFlightRequests.clear();
    if (persistTimer) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    memoryApiCache.clear();
    if (isTabIsolatedMode()) {
      return Promise.resolve(true);
    }
    idbStatsSnapshot = { supported: isIdbSupported(), entries: 0, approxKB: 0 };
    if (typeof localStorage !== 'undefined') {
      try { localStorage.removeItem(PERSISTENT_CACHE_KEY); } catch (_) { }
    }
    if (isIdbSupported()) {
      return idbClearAll().catch(() => false);
    }
    return Promise.resolve(true);
  }
  const deletedKeys = [];
  for (const key of memoryApiCache.keys()) {
    const act = key.split('::')[0] || '';
    if (act.startsWith(prefix) || key.startsWith(prefix)) {
      memoryApiCache.delete(key);
      deletedKeys.push(key);
    }
  }
  if (!isTabIsolatedMode() && deletedKeys.length > 0 && isIdbSupported()) {
    idbDeleteKeys(deletedKeys).catch(() => { });
  }
  jadwalkanSimpanCachePersisten();
  return Promise.resolve(true);
}

// Interceptor global (Capture Phase) agar seluruh tombol refresh/sinkronisasi di semua modul
// otomatis mengosongkan cache, memutar animasi ikon, dan memuat data segar dari server.
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const btn = e.target && typeof e.target.closest === 'function'
      ? e.target.closest('[id^="btn-refresh"], [id^="btn-segarkan"], [id^="btn-sync"], #btn-pos-refresh, .btn-refresh, .btn-sync, #btn-menu-sync')
      : null;
    if (!btn || btn.disabled) return;
    // Jangan hapus cache offline saat perangkat offline, klik sinkron antrean offline, atau cek status USB bridge lokal
    if (btn.id === 'btn-sync-semua-offline' || btn.id === 'btn-refresh-usb-bridge') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    invalidateApiCache();
    forceNextApiCallsFresh(2500);
    btn.classList.add('is-spinning');

    setTimeout(() => {
      const pending = Array.from(inFlightRequests.values());
      if (pending.length > 0) {
        Promise.allSettled(pending).finally(() => {
          btn.classList.remove('is-spinning');
        });
      } else {
        btn.classList.remove('is-spinning');
      }
    }, 550);
  }, true);
}

const READ_SUFFIXES = [
  '.list', '.transferList', '.get', '.detail', '.me', '.status', '.ping', '.bootstrap', '.aktif', '.backup',
  '.kartu', '.shift', '.shiftKasir', '.riwayat', '.riwayatPoin', '.riwayatTukar',
  '.dashboard', '.ringkasan', '.penjualan', '.pembelian',
  '.kas', '.arusKas', '.labaRugi', '.laba_rugi', '.stokValuasi',
  '.rekapHarian', '.evaluasiBulanan',
  '.harian', '.rekapBulanan', '.hitungDraft',
  '.cekToko', '.paketInfo'
];

// Routing langsung ke Domain Edge Function Supabase (0 proxy hop, latensi minimum)
const DOMAIN_ROUTE_MAP = [
  { fn: 'api-master', prefixes: ['kategori.', 'produk.', 'katalog.', 'pelanggan.', 'supplier.'] },
  { fn: 'api-pos', prefixes: ['shift.', 'penjualan.'], exact: ['sistem.bootstrap'] },
  { fn: 'api-inventory', prefixes: ['pembelian.', 'gudang.', 'rusak.', 'kartuStok.', 'opname.'] },
  { fn: 'api-finance', prefixes: ['piutang.', 'hutang.', 'retur.', 'deposit.', 'hadiah.', 'member.', 'biaya.', 'penawaran.', 'pengiriman.'] },
  { fn: 'api-reports', prefixes: ['laporan.', 'tutupBuku.'] },
  { fn: 'api-hr', prefixes: ['pegawai.', 'absensi.', 'gaji.', 'kasbon.'] }
];

function resolveTargetEndpointUrl(action, baseApiUrl) {
  const cleanBase = String(baseApiUrl || '').trim();
  if (!cleanBase) return '';
  if (!cleanBase.includes('.supabase.co/functions/v1')) return cleanBase;
  const rootFnUrl = cleanBase.replace(/\/api(?:-[a-z]+)?\/?$/i, '');
  for (let i = 0; i < DOMAIN_ROUTE_MAP.length; i++) {
    const rule = DOMAIN_ROUTE_MAP[i];
    if (rule.exact && rule.exact.includes(action)) return `${rootFnUrl}/${rule.fn}`;
    if (rule.prefixes && rule.prefixes.some((p) => action.startsWith(p))) return `${rootFnUrl}/${rule.fn}`;
  }
  return `${rootFnUrl}/api`;
}

function adalahAksiMutasi(action) {
  return !READ_SUFFIXES.some((s) => action.endsWith(s));
}

/**
 * Panggil aksi backend Apps Script
 * @param {string} action Nama aksi (cth: "sistem.ping", "auth.login", "produk.list")
 * @param {Object} [payload={}] Data yang dikirim
 * @param {Object} [options={}] Opsi tambahan (timeoutMs, token, skipCache)
 * @returns {Promise<any>} Data hasil dari respons backend
 */
export async function apiCall(action, payload = {}, options = {}) {
  if (apiLockedByLicense) {
    throw new ApiError(
      'Akses toko terkunci karena status langganan belum aktif. Hubungi Admin untuk perpanjangan.',
      'LICENSE_LOCKED'
    );
  }
  const apiUrl = CONFIG.API_URL;
  if (!apiUrl) {
    throw new ApiError(
      'URL API Backend belum diatur. Buka menu Pengaturan > Sistem untuk mengisi URL Google Apps Script Web App.',
      'CONFIG_MISSING'
    );
  }

  // Jika ini aksi mutasi (create/update/delete/bayar/void), hapus cache terkait seketika
  // Khusus penjualan.create: gunakan soft-stale untuk produk & pelanggan agar Smart Cache Patch 0ms dapat bekerja tanpa kedip
  if (adalahAksiMutasi(action)) {
    const softTargets = action === 'penjualan.create' ? new Set(['produk.', 'pelanggan.']) : null;
    let matched = false;
    MUTATION_PATTERNS.forEach(({ trigger, targets }) => {
      if (action.startsWith(trigger)) {
        matched = true;
        targets.forEach((t) => {
          if (softTargets && softTargets.has(t)) {
            tandaiCacheSoftStale(t);
          } else {
            invalidateApiCache(t);
          }
        });
      }
    });
    if (!matched) {
      const ns = action.split('.')[0];
      if (ns) invalidateApiCache(ns + '.');
      invalidateApiCache('laporan.');
    }
  }

  const token = ambilTokenAktif(options.token);
  const bypassCacheRead = Boolean(options.skipCache) || Date.now() < forceFreshUntil;
  const isCacheable = !bypassCacheRead && !!CACHE_CONFIG[action];
  const payloadStr = payload && Object.keys(payload).length > 0 ? JSON.stringify(payload) : '';
  const cacheKey = CACHE_CONFIG[action] ? buatCacheKey(action, token, payloadStr) : null;
  const reqGen = cacheGeneration;

  if (!navigator.onLine) {
    // Saat offline, kembalikan data dari cache bila tersedia
    if (cacheKey && memoryApiCache.has(cacheKey)) {
      return memoryApiCache.get(cacheKey).data;
    }
    throw new ApiError(
      'Tidak ada koneksi internet. Pastikan perangkat Anda terhubung ke jaringan.',
      'OFFLINE'
    );
  }

  // Eksekutor jaringan dengan deduplikasi In-Flight Coalescing
  const eksekusiJaringan = () => {
    if (cacheKey && inFlightRequests.has(cacheKey)) {
      return inFlightRequests.get(cacheKey);
    }

    const timeoutMs = options.timeoutMs || CONFIG.API_TIMEOUT_MS || 30000;
    const targetUrl = resolveTargetEndpointUrl(action, apiUrl);
    const tenantScope = ambilTenantScope();
    const tenantKode = options.tenant_kode || (payload && payload.kode_toko) || (tenantScope !== 'DEFAULT' ? tenantScope : '');
    const requestBody = JSON.stringify({
      action,
      token,
      tenant_kode: tenantKode,
      payload
    });

    const fetchPromise = (async () => {
      const bolehRetry = !adalahAksiMutasi(action);
      let percobaan = 0;
      const maksPercobaan = bolehRetry ? 2 : 1;

      while (percobaan < maksPercobaan) {
        percobaan++;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          // Gunakan Content-Type text/plain (CORS Simple Request -> 0 preflight OPTIONS, memangkas 150-250ms per request!)
          const res = await fetch(targetUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'text/plain;charset=utf-8'
            },
            body: requestBody,
            signal: controller.signal
          });

          clearTimeout(timer);

          if (!res.ok) {
            throw new ApiError(
              `Server mengembalikan status HTTP ${res.status} (${res.statusText})`,
              'HTTP_ERROR'
            );
          }

          const text = await res.text();
          let data;
          try {
            data = JSON.parse(text);
          } catch (parseErr) {
            console.error('[API] Respon bukan JSON valid:', text);
            throw new ApiError(
              'Format respons dari server tidak dapat dibaca.',
              'PARSE_ERROR'
            );
          }

          if (!data || typeof data !== 'object') {
            throw new ApiError('Format respons server tidak sesuai standar.', 'INVALID_RESPONSE');
          }

          if (data.ok === true) {
            if (CACHE_CONFIG[action] && reqGen === cacheGeneration) {
              const ttl = CACHE_CONFIG[action];
              const now = Date.now();
              const targetKey = buatCacheKey(action, token, payloadStr);
              memoryApiCache.set(targetKey, {
                data: data.data,
                expiry: now + ttl,
                staleExpiry: hitungStaleExpiry(action, ttl, now)
              });
              // Cross-seed varian cache kategori.list ({} <-> { aktif_saja: true }) agar tidak ada panggilan ganda
              if (action === 'kategori.list' && data.data && Array.isArray(data.data.items)) {
                if (Object.keys(payload).length === 0) {
                  seedApiCache('kategori.list', { aktif_saja: true }, data.data, token);
                } else if (payload.aktif_saja === true && Object.keys(payload).length === 1) {
                  seedApiCache('kategori.list', {}, data.data, token);
                }
              }
              // Cross-seed varian cache pelanggan.list hanya bila hasil lengkap (tidak terpotong paginasi)
              if (action === 'pelanggan.list' && data.data && Array.isArray(data.data.items)) {
                const isComplete = data.data.has_more !== true &&
                  (data.data.total == null || data.data.items.length >= Number(data.data.total));
                const isUnfilteredAll = isComplete && (!payload.cari && !payload.q && !payload.tipe && !payload.level) &&
                  (payload.semua === true || payload.aktif_saja === false || Object.keys(payload).length === 0);
                if (isUnfilteredAll) {
                  const allItems = data.data.items;
                  const activeItems = allItems.filter((it) => it.aktif !== false);
                  const activeMembers = activeItems.filter((it) => it.tipe === 'member');
                  seedApiCache('pelanggan.list', { semua: true }, { items: activeItems, total: activeItems.length, page: 1, limit: activeItems.length }, token);
                  seedApiCache('pelanggan.list', { tipe: 'member', aktif_saja: true, limit: 100 }, { items: activeMembers, total: activeMembers.length, page: 1, limit: 100 }, token);
                  seedApiCache('pelanggan.list', { tipe: 'member', limit: 100 }, { items: activeMembers, total: activeMembers.length, page: 1, limit: 100 }, token);
                }
              }
              if (memoryApiCache.size > MAX_MEMORY_CACHE_ENTRIES) {
                pangkasCacheMemori();
              }
              if (PERSISTABLE_ACTIONS.has(action)) {
                jadwalkanSimpanCachePersisten();
              }
            }
            if (cacheKey) inFlightRequests.delete(cacheKey);
            return data.data;
          } else {
            const errMsg = data.error || 'Terjadi kesalahan pada permintaan server.';
            const errCode = data.code || 'SERVER';
            if ((errCode === 'AUTH_INVALID' || errCode === 'AUTH_REQUIRED') && action !== 'auth.login' && action !== 'auth.logout' && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
              try {
                window.dispatchEvent(new CustomEvent('pos-auth-expired', { detail: { code: errCode, message: errMsg, action } }));
              } catch (_) { }
            }
            if ((errCode === 'PLAN_REQUIRED' || errCode === 'PLAN_LIMIT_REACHED') && !options.silentPlanGate && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
              // Hanya picu event upgrade untuk aksi tulis/buat eksplisit oleh pengguna, bukan query baca/prefetch latar belakang
              const isReadQuery = /\.(list|get|detail|aktif|ringkasan|rekapHarian|evaluasiBulanan|riwayat\w*|dashboard|penjualan|pembelian|labaRugi|arusKas|stokValuasi|harian|rekapBulanan|hitungDraft|shiftKasir)$/i.test(action);
              if (!isReadQuery || errCode === 'PLAN_LIMIT_REACHED') {
                try {
                  window.dispatchEvent(new CustomEvent('pos-plan-required', { detail: { code: errCode, message: errMsg, action, detail: data.detail || data.data || null } }));
                } catch (_) { }
              }
            }
            if (errCode === 'TENANT_INACTIVE' && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
              try {
                window.dispatchEvent(new CustomEvent('pos-tenant-inactive', { detail: { code: errCode, message: errMsg, detail: data.detail || data.data || null } }));
              } catch (_) { }
            }
            throw new ApiError(errMsg, errCode, data.detail || data.data);
          }
        } catch (err) {
          clearTimeout(timer);
          const isTransientNet = !(err instanceof ApiError) && err.name !== 'AbortError';
          if (isTransientNet && percobaan < maksPercobaan && navigator.onLine) {
            await new Promise((r) => setTimeout(r, 650));
            continue;
          }
          if (cacheKey) inFlightRequests.delete(cacheKey);
          if (err instanceof ApiError) throw err;

          // Fallback elegan ke cache lokal jika query baca gagal karena sinyal putus / timeout (WiFi tanpa internet)
          if (cacheKey && bolehRetry && !options.skipCache && memoryApiCache.has(cacheKey)) {
            const fallbackEntry = memoryApiCache.get(cacheKey);
            if (fallbackEntry && fallbackEntry.data !== undefined) {
              return fallbackEntry.data;
            }
          }

          if (err.name === 'AbortError') {
            throw new ApiError(
              'Waktu tunggu permintaan habis (timeout). Server membutuhkan waktu lebih lama dari biasanya.',
              'TIMEOUT'
            );
          }
          console.error('[API Error]', err);
          throw new ApiError(
            'Gagal menghubungi server. Periksa koneksi internet atau izin URL Web App.',
            'NETWORK_ERROR'
          );
        }
      }
    })();

    if (cacheKey) {
      inFlightRequests.set(cacheKey, fetchPromise);
    }
    return fetchPromise;
  };

  // Periksa cache (Fresh Hit = 0ms; Stale Hit = 0ms + Revalidasi Latar Belakang SWR)
  if (isCacheable && memoryApiCache.has(cacheKey)) {
    const entry = memoryApiCache.get(cacheKey);
    const now = Date.now();
    if (now < entry.expiry) {
      return entry.data;
    }
    if (entry.staleExpiry && now < entry.staleExpiry) {
      // Stale-While-Revalidate: Kembalikan data instan (0ms) dan segarkan di latar belakang
      eksekusiJaringan().catch(() => { });
      return entry.data;
    }
    memoryApiCache.delete(cacheKey);
  }

  return await eksekusiJaringan();
}

/**
 * Objek helper API serbaguna untuk kemudahan pemanggilan (cth: api.post(action, payload))
 */
export const api = {
  call: apiCall,
  post: async (action, payload = {}, options = {}) => {
    try {
      const res = await apiCall(action, payload, options);
      return { ok: true, data: res, error: null, code: null };
    } catch (err) {
      return { ok: false, data: null, error: err.message, code: err.code || 'SERVER' };
    }
  }
};

/**
 * Helper khusus endpoint SaaS & Super Admin Supabase (saas.*, superAdmin.*)
 * Memanggil langsung Edge Function `/functions/v1/api` tanpa menyentuh cache operasional toko.
 */
export async function saasCall(action, payload = {}, options = {}) {
  const url = options.url || `${CONFIG.SUPABASE_FUNCTIONS_URL}/api`;
  const token = options.token !== undefined ? String(options.token || '') : ambilTokenAktif(null);
  const tenantKode = options.tenant_kode || (payload && payload.kode_toko) || '';
  const timeoutMs = options.timeoutMs || CONFIG.API_TIMEOUT_MS || 25000;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    // CORS Simple Request (0 OPTIONS preflight -> 1 round-trip langsung ke Edge Function)
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token, tenant_kode: tenantKode, payload }),
      signal: controller ? controller.signal : undefined
    });
    if (timer) clearTimeout(timer);
    if (!res.ok) throw new ApiError(`Server mengembalikan HTTP ${res.status}`, 'HTTP_ERROR');
    const json = await res.json();
    if (!json || json.ok !== true) {
      throw new ApiError((json && json.error) || 'Permintaan SaaS gagal.', (json && json.code) || 'SERVER', json && (json.detail || json.data));
    }
    return json.data;
  } catch (err) {
    if (timer) clearTimeout(timer);
    if (err instanceof ApiError) throw err;
    if (err && err.name === 'AbortError') throw new ApiError('Waktu tunggu server habis (timeout).', 'TIMEOUT');
    throw new ApiError('Gagal menghubungi server GAFFI DIGITAL POS. Periksa koneksi internet Anda.', 'NETWORK_ERROR');
  }
}

/**
 * Helper kirimRequest: Mengembalikan objek { ok, data, error, code } tanpa melempar exception.
 */
export async function kirimRequest(action, payload = {}, options = {}) {
  return api.post(action, payload, options);
}



