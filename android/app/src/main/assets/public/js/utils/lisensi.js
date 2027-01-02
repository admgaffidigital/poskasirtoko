/**
 * lisensi.js — Sistem Multi-Tenant SaaS GAFFI POS Digital (Supabase)
 * Mengelola:
 * - Identitas Kode Toko aktif (seragam untuk semua toko, tanpa pembedaan Toko Utama / Demo)
 * - Status Paket: Paket Basic (Gratis), Trial Bisnis Pro 3 Bulan (90 Hari), & Bisnis Pro (Rp 100.000/bln)
 * - Gate fitur PRO (PRO_ONLY_ROUTES), modal Upgrade Bisnis Pro, banner status paket, & layar kunci toko nonaktif
 */

import { CONFIG, getTenantStorage, isTabIsolatedMode, setTabIsolatedMode } from '../config.js';
import { invalidateApiCache, setApiLicenseLocked, saasCall } from '../api.js';
import { store } from '../state.js';
import { ICONS, showToast, showModal, sinkronkanKunciScrollModal } from './ui.js';
import { escapeHtml, formatRupiah } from './format.js';
import { bukaTautanEksternal } from './native.js';

const KEY_TENANT_KODE = 'pos_tenant_kode';
const KEY_TENANT_CACHE = 'pos_tenant_cache_v1';
const KEY_RECENT_TENANTS = 'pos_recent_tenant_codes_v1';
const CACHE_OFFLINE_MAX_MS = 24 * 60 * 60 * 1000; // 24 jam toleransi offline

export const PRO_ONLY_ROUTES = [
  'pembelian',
  'gudang',
  'kartu-stok',
  'opname',
  'pricetag',
  'loyalti',
  'supplier',
  'hutang-piutang',
  'retur',
  'pegawai',
  'users'
];

let statusLisensiMemori = null;
let bannerDitutupSesiIni = (() => {
  try { return sessionStorage.getItem('pos_lis_banner_dismissed') === '1'; } catch (_) { return false; }
})();
let terakhirCekLisensiAt = 0;
let modalUpgradeAktif = null;

export const REKENING_UPGRADE_PRO = [
  {
    id: 'bca',
    nama: 'Bank BCA',
    nomor: '1401357489',
    atasNama: 'NOVAN RESTU UTOMO',
    logoSvg: `<svg viewBox="0 0 88 28" width="76" height="24" role="img" aria-label="Bank BCA"><rect width="88" height="28" rx="6" fill="#00529C"/><circle cx="14" cy="14" r="6" fill="#FFFFFF" opacity="0.22"/><path d="M11 14h6M14 11v6" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/><text x="27" y="19" fill="#FFFFFF" font-family="Arial,sans-serif" font-weight="800" font-size="14" letter-spacing="1">BCA</text></svg>`
  },
  {
    id: 'mandiri',
    nama: 'Bank Mandiri',
    nomor: '1710021554343',
    atasNama: 'NOVAN RESTU UTOMO',
    logoSvg: `<svg viewBox="0 0 88 28" width="76" height="24" role="img" aria-label="Bank Mandiri"><rect width="88" height="28" rx="6" fill="#003D79"/><path d="M8 9c12-4 28-4 40 0" stroke="#F5B700" stroke-width="2.6" fill="none" stroke-linecap="round"/><text x="10" y="21" fill="#FFFFFF" font-family="Arial,sans-serif" font-weight="700" font-size="12.5" letter-spacing="0.4">mandiri</text></svg>`
  },
  {
    id: 'bsi',
    nama: 'Bank BSI',
    nomor: '7400340557',
    atasNama: 'NOVAN RESTU UTOMO',
    logoSvg: `<svg viewBox="0 0 88 28" width="76" height="24" role="img" aria-label="Bank BSI"><rect width="88" height="28" rx="6" fill="#00A39D"/><polygon points="68,6 70,11 75,11 71,14 72.5,19 68,16 63.5,19 65,14 61,11 66,11" fill="#F7941D"/><text x="12" y="19" fill="#FFFFFF" font-family="Arial,sans-serif" font-weight="800" font-size="14.5" letter-spacing="1">BSI</text></svg>`
  },
  {
    id: 'btn',
    nama: 'Bank BTN',
    nomor: '4601880005515',
    atasNama: 'NOVAN RESTU UTOMO',
    logoSvg: `<svg viewBox="0 0 88 28" width="76" height="24" role="img" aria-label="Bank BTN"><rect width="88" height="28" rx="6" fill="#00529B"/><rect x="0" y="23" width="88" height="5" rx="2" fill="#FDB813"/><path d="M12 17V10l6-3 6 3v7h-4v-4h-4v4z" fill="#FDB813"/><text x="31" y="18.5" fill="#FFFFFF" font-family="Arial,sans-serif" font-weight="800" font-size="13.5" letter-spacing="1">BTN</text></svg>`
  },
  {
    id: 'dana',
    nama: 'DANA',
    nomor: '085733242474',
    atasNama: 'NOVAN RESTU UTOMO',
    logoSvg: `<svg viewBox="0 0 88 28" width="76" height="24" role="img" aria-label="DANA"><rect width="88" height="28" rx="6" fill="#118EEA"/><circle cx="15" cy="14" r="6.5" fill="#FFFFFF"/><path d="M11.5 13.5c2-1.4 5-1.4 7 0v2.5c-2 1.2-5 1.2-7 0z" fill="#118EEA"/><text x="27" y="18.5" fill="#FFFFFF" font-family="Arial,sans-serif" font-weight="800" font-size="13" letter-spacing="0.8">DANA</text></svg>`
  }
];

export function normalisasiKodeToko(kode) {
  return String(kode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
}

export function ambilKodeTokoAktif() {
  const st = getTenantStorage();
  if (!st) return '';
  return normalisasiKodeToko(st.getItem(KEY_TENANT_KODE) || '');
}

export function ambilInfoTenantLokal() {
  const st = getTenantStorage();
  if (!st) return null;
  try {
    const raw = st.getItem(KEY_TENANT_CACHE);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function simpanInfoTenantLokal(data) {
  const st = getTenantStorage();
  if (!st) return;
  try {
    if (!data) {
      st.removeItem(KEY_TENANT_CACHE);
    } else {
      st.setItem(KEY_TENANT_CACHE, JSON.stringify({
        ...data,
        _cachedAt: Date.now()
      }));
    }
  } catch (_) { }
}

export function ambilRiwayatKodeToko() {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(KEY_RECENT_TENANTS);
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return [];
    return list.filter((it) => it && it.kode_toko).slice(0, 5);
  } catch (_) {
    return [];
  }
}

function simpanRiwayatKodeToko(kode, namaToko = '') {
  if (typeof localStorage === 'undefined') return;
  const k = normalisasiKodeToko(kode);
  if (!k) return;
  try {
    const lama = ambilRiwayatKodeToko().filter((it) => it.kode_toko !== k);
    const baru = [{ kode_toko: k, nama_toko: String(namaToko || k).trim(), terakhirAt: Date.now() }, ...lama].slice(0, 5);
    localStorage.setItem(KEY_RECENT_TENANTS, JSON.stringify(baru));
  } catch (_) { }
}

function sinkronkanNamaTokoAwalDariTenant(tenantObj) {
  if (!tenantObj || !tenantObj.nama_toko) return;
  try {
    const curToko = store.get('toko') || {};
    const curNama = String(curToko.nama || '').trim();
    if (!curNama || curNama === 'POS Toko' || curNama === 'GAFFI POS Digital' || curNama === 'GAFFI DIGITAL POS') {
      store.setToko({
        ...curToko,
        nama: String(tenantObj.nama_toko).trim(),
        alamat: curToko.alamat || String(tenantObj.alamat || '').trim(),
        hp: curToko.hp || String(tenantObj.pemilik_hp || '').trim()
      });
    }
  } catch (_) { }
}

function buildStatusFromTenant(tenantObj) {
  if (!tenantObj) {
    return {
      mode: 'saas',
      kode_toko: ambilKodeTokoAktif(),
      nama_toko: '',
      paket: 'basic',
      label_paket: 'Paket Basic (Gratis)',
      is_pro: false,
      is_trial: false,
      is_expired: false,
      days_left: null,
      berakhir_pada: '',
      fase: 'ready',
      diizinkan: true,
      wa_support: CONFIG.SUPPORT_WA || '6285733242474',
      pesan: 'Siap masuk atau daftar usaha baru'
    };
  }

  const statusRaw = String(tenantObj.status || 'aktif').toLowerCase();
  const isActive = statusRaw === 'aktif';
  const isPro = Boolean(tenantObj.is_pro);
  const isTrial = Boolean(tenantObj.is_trial);
  const daysLeft = tenantObj.days_left !== null && tenantObj.days_left !== undefined
    ? Number(tenantObj.days_left)
    : null;
  const berakhirPada = tenantObj.plan_expires_at ? String(tenantObj.plan_expires_at).slice(0, 10) : '';

  let fase = 'basic';
  let pesan = 'Paket Basic (Gratis Selamanya) aktif.';

  if (!isActive) {
    fase = statusRaw === 'suspended' ? 'suspend' : 'nonaktif';
    pesan = tenantObj.nonaktif_alasan
      ? `Akun toko dinonaktifkan: ${tenantObj.nonaktif_alasan}`
      : 'Akun toko sedang dinonaktifkan oleh Admin Developer. Hubungi admin untuk mengaktifkan kembali (data tetap aman).';
  } else if (isTrial) {
    fase = daysLeft !== null && daysLeft <= 14 ? 'peringatan' : 'trial';
    pesan = daysLeft !== null
      ? `Trial Bisnis Pro 3 Bulan aktif (${daysLeft} hari tersisa s/d ${berakhirPada}).`
      : 'Trial Bisnis Pro 3 Bulan aktif.';
  } else if (isPro) {
    fase = daysLeft !== null && daysLeft <= 7 ? 'peringatan' : 'aktif';
    pesan = daysLeft !== null
      ? `Paket Bisnis Pro aktif (${daysLeft} hari tersisa s/d ${berakhirPada}).`
      : 'Paket Bisnis Pro aktif.';
  }

  return {
    mode: 'tenant',
    id: tenantObj.id || '',
    kode_toko: normalisasiKodeToko(tenantObj.kode_toko || ''),
    nama_toko: String(tenantObj.nama_toko || '').trim(),
    alamat: String(tenantObj.alamat || '').trim(),
    pemilik_hp: String(tenantObj.pemilik_hp || '').trim(),
    status: statusRaw,
    paket: tenantObj.plan || 'basic',
    raw_plan: tenantObj.raw_plan || tenantObj.plan || 'basic',
    label_paket: tenantObj.label_paket || (isTrial ? 'Trial Bisnis Pro (3 Bulan)' : (isPro ? 'Bisnis Pro / Toko Prioritas' : 'Paket Basic (Gratis)')),
    is_pro: isPro,
    is_trial: isTrial,
    is_expired: Boolean(tenantObj.is_expired),
    days_left: daysLeft,
    plan_expires_at: tenantObj.plan_expires_at || null,
    berakhir_pada: berakhirPada,
    harga_pro_bulanan: Number(tenantObj.harga_pro_bulanan || CONFIG.HARGA_PRO_BULANAN || 99000),
    limits: tenantObj.limits || null,
    fase,
    diizinkan: isActive,
    wa_support: CONFIG.SUPPORT_WA || '6285733242474',
    pesan
  };
}

export function apakahRuteProTerkunci(routeId) {
  if (!routeId) return false;
  if (!store.get('token')) return false;
  const tenant = store.getTenant ? store.getTenant() : store.get('tenant');
  if (!tenant) return false;
  if (tenant.is_pro) return false;
  return PRO_ONLY_ROUTES.includes(routeId);
}

export function simpanTenantAktifDariLogin(tenantObj) {
  if (!tenantObj || !tenantObj.kode_toko) return null;
  const kode = normalisasiKodeToko(tenantObj.kode_toko);
  const st = getTenantStorage();
  if (st) {
    st.setItem(KEY_TENANT_KODE, kode);
  }
  store.set('tenant', tenantObj);
  sinkronkanNamaTokoAwalDariTenant(tenantObj);
  simpanRiwayatKodeToko(kode, tenantObj.nama_toko);

  const statusObj = buildStatusFromTenant(tenantObj);
  setApiLicenseLocked(!statusObj.diizinkan);
  terakhirCekLisensiAt = Date.now();
  simpanInfoTenantLokal(statusObj);
  statusLisensiMemori = statusObj;
  sinkronkanKodeDiUrl(kode);
  renderBannerLisensi(statusObj);
  return statusObj;
}

export function ambilStatusLisensiAktif() {
  if (statusLisensiMemori) return statusLisensiMemori;
  const tenantStore = store.getTenant ? store.getTenant() : store.get('tenant');
  if (tenantStore) {
    statusLisensiMemori = buildStatusFromTenant(tenantStore);
    return statusLisensiMemori;
  }
  const cached = ambilInfoTenantLokal();
  if (cached && cached.kode_toko) {
    return cached;
  }
  return buildStatusFromTenant(null);
}

/**
 * Wrapper kompatibilitas menuju backend SaaS Supabase
 */
export async function panggilServerLisensi(action, payload = {}, { adminToken = '', timeoutMs = 25000 } = {}) {
  return saasCall(action, payload, { token: adminToken, timeoutMs });
}

function bacaKodeDariUrl() {
  if (typeof window === 'undefined') return '';
  try {
    const sp = new URLSearchParams(window.location.search || '');
    const q1 = sp.get('kode') || sp.get('toko') || '';
    if (q1) return normalisasiKodeToko(q1);

    const hash = String(window.location.hash || '');
    const idxQ = hash.indexOf('?');
    if (idxQ !== -1) {
      const spHash = new URLSearchParams(hash.slice(idxQ + 1));
      const q2 = spHash.get('kode') || spHash.get('toko') || '';
      if (q2) return normalisasiKodeToko(q2);
    }
  } catch (_) { }
  return '';
}

function bersihkanParameterKodeDariUrl() {
  if (typeof window === 'undefined' || !window.history || typeof window.history.replaceState !== 'function') return;
  try {
    const u = new URL(window.location.href);
    let changed = false;
    if (u.searchParams.has('kode')) { u.searchParams.delete('kode'); changed = true; }
    if (u.searchParams.has('toko')) { u.searchParams.delete('toko'); changed = true; }
    if (u.hash && u.hash.includes('?')) {
      const idxQ = u.hash.indexOf('?');
      const baseHash = u.hash.slice(0, idxQ);
      const spHash = new URLSearchParams(u.hash.slice(idxQ + 1));
      if (spHash.has('kode') || spHash.has('toko')) {
        spHash.delete('kode');
        spHash.delete('toko');
        const qRest = spHash.toString();
        u.hash = qRest ? `${baseHash}?${qRest}` : baseHash;
        changed = true;
      }
    }
    if (changed) {
      window.history.replaceState({}, document.title, u.pathname + u.search + u.hash);
    }
  } catch (_) { }
}

function sinkronkanKodeDiUrl(kodeAktif) {
  if (typeof window === 'undefined' || !window.history || typeof window.history.replaceState !== 'function') return;
  try {
    const u = new URL(window.location.href);
    const kodeClean = normalisasiKodeToko(kodeAktif);
    if (kodeClean) {
      u.searchParams.set('kode', kodeClean);
      u.searchParams.delete('toko');
      if (u.hash && u.hash.includes('?')) {
        const idxQ = u.hash.indexOf('?');
        const baseHash = u.hash.slice(0, idxQ);
        const spHash = new URLSearchParams(u.hash.slice(idxQ + 1));
        spHash.delete('kode');
        spHash.delete('toko');
        const qRest = spHash.toString();
        u.hash = qRest ? `${baseHash}?${qRest}` : baseHash;
      }
      window.history.replaceState({}, document.title, u.pathname + u.search + u.hash);
    }
  } catch (_) { }
}

async function verifikasiTenantKeServer(kodeAktif, { dariUrlBaru = false } = {}) {
  const cached = ambilInfoTenantLokal();
  const cacheCocok = Boolean(cached && cached.kode_toko === kodeAktif);

  try {
    const res = await saasCall('saas.cekToko', { kode_toko: kodeAktif }, { timeoutMs: 18000 });
    const tenantObj = res?.tenant;
    if (!tenantObj) {
      throw new Error('Data toko tidak ditemukan.');
    }

    if (dariUrlBaru) {
      try { store.resetTenantContext ? store.resetTenantContext() : store.clearUserSession(); } catch (_) { }
      await invalidateApiCache();
      simpanInfoTenantLokal(null);
      const st = getTenantStorage();
      if (st) st.setItem(KEY_TENANT_KODE, kodeAktif);
    }

    store.set('tenant', tenantObj);
    const statusObj = buildStatusFromTenant(tenantObj);
    setApiLicenseLocked(!statusObj.diizinkan);
    if (statusObj.diizinkan) {
      sinkronkanKodeDiUrl(kodeAktif);
      simpanRiwayatKodeToko(kodeAktif, statusObj.nama_toko);
      sinkronkanNamaTokoAwalDariTenant(tenantObj);
    }
    terakhirCekLisensiAt = Date.now();
    simpanInfoTenantLokal(statusObj);
    statusLisensiMemori = statusObj;
    return statusObj;
  } catch (err) {
    const code = String(err?.code || '').toUpperCase();
    if (code === 'TENANT_INACTIVE') {
      setApiLicenseLocked(true);
      statusLisensiMemori = {
        mode: 'tenant',
        kode_toko: kodeAktif,
        nama_toko: cacheCocok ? (cached.nama_toko || kodeAktif) : kodeAktif,
        status: err?.detail?.status || 'nonaktif',
        fase: err?.detail?.status === 'suspended' ? 'suspend' : 'nonaktif',
        diizinkan: false,
        wa_support: CONFIG.SUPPORT_WA || '6285733242474',
        pesan: err.message || `Akun toko ${kodeAktif} sedang dinonaktifkan.`
      };
      return statusLisensiMemori;
    }

    if (code === 'NOT_FOUND') {
      if (!dariUrlBaru) {
        // Bersihkan kode toko lama (misal sisa GAS) agar user langsung disambut layar login / daftar usaha baru
        await resetKeTokoUtama();
        return statusLisensiMemori;
      }
      setApiLicenseLocked(true);
      statusLisensiMemori = {
        mode: 'tenant',
        kode_toko: kodeAktif,
        nama_toko: kodeAktif,
        fase: 'not_found',
        diizinkan: false,
        wa_support: CONFIG.SUPPORT_WA || '6285733242474',
        pesan: err.message || `Kode Toko "${kodeAktif}" tidak terdaftar.`
      };
      return statusLisensiMemori;
    }

    // Fallback offline sementara (maksimal 24 jam) bila cache lokal valid
    if (cacheCocok && cached._cachedAt && (Date.now() - cached._cachedAt) < CACHE_OFFLINE_MAX_MS && cached.diizinkan) {
      setApiLicenseLocked(false);
      statusLisensiMemori = { ...cached, dariCache: true };
      return statusLisensiMemori;
    }

    // Jika belum pernah login di perangkat ini dan offline, tetap izinkan ke layar login agar tidak memblokir tanpa pesan
    setApiLicenseLocked(false);
    statusLisensiMemori = buildStatusFromTenant(store.getTenant ? store.getTenant() : null);
    return statusLisensiMemori;
  }
}

/**
 * Inisialisasi multi-tenant saat startup aplikasi.
 * Seragam untuk semua toko: tidak ada pembedaan Toko Utama vs Klien.
 */
export async function inisialisasiLisensiStartup() {
  const kodeUrl = bacaKodeDariUrl();
  const kodeTersimpan = ambilKodeTokoAktif();
  let kodeAktif = kodeTersimpan;

  if (kodeUrl === 'DEFAULT' || kodeUrl === 'RESET') {
    await resetKeTokoUtama();
    bersihkanParameterKodeDariUrl();
    return statusLisensiMemori;
  }

  const dariUrlBaru = Boolean(kodeUrl && kodeUrl !== kodeTersimpan);
  if (kodeUrl) {
    kodeAktif = kodeUrl;
  }

  if (!kodeAktif) {
    setApiLicenseLocked(false);
    statusLisensiMemori = buildStatusFromTenant(null);
    return statusLisensiMemori;
  }

  // Zero-Blocking Instant Boot: jika kode toko sudah terverifikasi sebelumnya di perangkat ini
  // (bukan ?kode= baru), langsung tampilkan UI 0ms dari cache & verifikasi latar belakang tanpa menahan render!
  if (!dariUrlBaru) {
    const cached = ambilInfoTenantLokal();
    if (cached && cached.kode_toko === kodeAktif && cached.diizinkan && cached._cachedAt && (Date.now() - cached._cachedAt) < CACHE_OFFLINE_MAX_MS) {
      setApiLicenseLocked(false);
      statusLisensiMemori = { ...cached, dariCache: true };
      sinkronkanNamaTokoAwalDariTenant(statusLisensiMemori);
      // Segarkan status tenant di latar belakang hanya bila user belum login (jika sudah login, sistem.bootstrap yang menyegarkannya)
      if (!store.get('token') && typeof navigator !== 'undefined' && navigator.onLine) {
        verifikasiTenantKeServer(kodeAktif, { dariUrlBaru: false }).catch(() => { });
      }
      return statusLisensiMemori;
    }
  }

  return verifikasiTenantKeServer(kodeAktif, { dariUrlBaru });
}

/**
 * Re-verifikasi status toko & paket di latar belakang (saat user kembali ke tab/APK)
 */
export async function cekUlangLisensiLatarBelakang(minIntervalMs = 15 * 60 * 1000) {
  const kode = ambilKodeTokoAktif();
  if (!kode || !navigator.onLine) return null;
  if (Date.now() - terakhirCekLisensiAt < minIntervalMs) return null;

  try {
    const fresh = await verifikasiTenantKeServer(kode, { dariUrlBaru: false });
    if (!fresh) return null;
    const hashSekarang = String(window.location.hash || '').split('?')[0];
    if (!fresh.diizinkan && hashSekarang !== '#/lisensi-admin') {
      hapusBannerLisensi();
      tampilkanLayarKunciLisensi(fresh, () => window.location.reload());
    } else if (fresh.diizinkan) {
      sembunyikanLayarKunciLisensi();
      renderBannerLisensi(fresh);
    }
    return fresh;
  } catch (_) {
    return null;
  }
}

/**
 * Hubungkan perangkat ke Kode Toko terdaftar di Supabase
 */
export async function aktivasiKodeToko(kodeInput) {
  const kode = normalisasiKodeToko(kodeInput);
  if (!kode || kode.length < 3) {
    throw new Error('Kode Toko minimal 3 karakter (contoh: TB-A1B2C3).');
  }
  const res = await saasCall('saas.cekToko', { kode_toko: kode }, { timeoutMs: 20000 });
  const tenantObj = res?.tenant;
  if (!tenantObj) throw new Error(`Kode Toko "${kode}" tidak ditemukan.`);

  if (isTabIsolatedMode()) {
    setTabIsolatedMode(false);
  }
  const prevKode = ambilKodeTokoAktif();
  if (prevKode !== kode) {
    try { store.resetTenantContext ? store.resetTenantContext() : store.clearUserSession(); } catch (_) { }
    await invalidateApiCache();
  }
  const st = getTenantStorage();
  if (st) st.setItem(KEY_TENANT_KODE, kode);

  store.set('tenant', tenantObj);
  const statusObj = buildStatusFromTenant(tenantObj);
  setApiLicenseLocked(!statusObj.diizinkan);
  if (statusObj.diizinkan) {
    sinkronkanKodeDiUrl(kode);
    simpanRiwayatKodeToko(kode, statusObj.nama_toko);
    sinkronkanNamaTokoAwalDariTenant(tenantObj);
  }
  terakhirCekLisensiAt = Date.now();
  simpanInfoTenantLokal(statusObj);
  statusLisensiMemori = statusObj;
  bannerDitutupSesiIni = false;
  return statusObj;
}

/**
 * Lepas Kode Toko aktif di perangkat ini agar bisa masuk ke toko lain atau daftar usaha baru
 */
export async function resetKeTokoUtama() {
  const st = getTenantStorage();
  if (st) {
    st.removeItem(KEY_TENANT_KODE);
    st.removeItem(KEY_TENANT_CACHE);
  }
  setApiLicenseLocked(false);
  try { store.resetTenantContext ? store.resetTenantContext() : store.clearUserSession(); } catch (_) { }
  await invalidateApiCache();
  setTabIsolatedMode(false);
  bersihkanParameterKodeDariUrl();
  statusLisensiMemori = buildStatusFromTenant(null);
  sembunyikanLayarKunciLisensi();
  hapusBannerLisensi();
}

function formatTautanWaUpgrade(st, mode = 'upgrade', bankTerpilih = null) {
  const wa = String(st?.wa_support || CONFIG.SUPPORT_WA || '6285733242474').replace(/\D/g, '');
  const harga = formatRupiah(CONFIG.HARGA_PRO_BULANAN || 99000);
  const infoBank = bankTerpilih
    ? `• Tujuan Transfer: ${bankTerpilih.nama} (${bankTerpilih.nomor} a.n. ${bankTerpilih.atasNama})`
    : '• Tujuan Transfer: Rekening a.n. NOVAN RESTU UTOMO';
  const teks = mode === 'reaktivasi'
    ? [
      'Halo Admin GAFFI DIGITAL POS, saya ingin mengaktifkan kembali akun toko saya:',
      `• Kode Toko: ${st?.kode_toko || '-'}`,
      `• Nama Toko: ${st?.nama_toko || '-'}`,
      'Mohon dibantu aktivasi kembali. Terima kasih!'
    ].join('\n')
    : [
      `Halo Admin GAFFI DIGITAL POS, saya sudah / akan melakukan pembayaran *Paket Bisnis Pro / Toko Prioritas (Promo ${harga}/bulan)*:`,
      `• Kode Toko: ${st?.kode_toko || '-'}`,
      `• Nama Toko: ${st?.nama_toko || '-'}`,
      `• Paket Saat Ini: ${st?.label_paket || 'Basic'}`,
      infoBank,
      'Berikut saya lampirkan bukti transfernya. Mohon diaktifkan Bisnis Pro ya. Terima kasih!'
    ].join('\n');
  return `https://wa.me/${wa}?text=${encodeURIComponent(teks)}`;
}

/**
 * Modal Upgrade Paket Bisnis Pro / Toko Prioritas (Promo Rp 99.000/bln, normal Rp 150.000) + Rekening Transfer & DANA
 */
export function bukaModalUpgradePro(alasan = '', _detail = {}) {
  if (modalUpgradeAktif) return modalUpgradeAktif;

  const st = ambilStatusLisensiAktif();
  const hargaNormal = formatRupiah(CONFIG.HARGA_PRO_NORMAL || 150000);
  const harga = formatRupiah(CONFIG.HARGA_PRO_BULANAN || 99000);
  let bankAktif = REKENING_UPGRADE_PRO[0];

  const modal = showModal({
    title: 'Upgrade ke Bisnis Pro / Toko Prioritas',
    size: 'md',
    onClose: () => {
      modalUpgradeAktif = null;
    },
    body: `
      <div class="stack" style="gap: var(--sp-3);">
        ${alasan ? `
          <div class="alert alert-warning">
            ${ICONS.sparkles}
            <div class="text-sm">${escapeHtml(alasan)}</div>
          </div>
        ` : ''}

        <div class="card card-body" style="background: var(--primary-soft); border: 1.5px solid var(--primary); padding: var(--sp-3);">
          <div class="row-between items-center" style="gap: var(--sp-2); flex-wrap: wrap;">
            <div>
              <span class="badge badge-primary">PAKET BISNIS PRO / TOKO PRIORITAS</span>
              <div class="fw-bold text-md" style="margin-top: 4px;">Buka Seluruh Fitur Tanpa Batas</div>
            </div>
            <div class="text-right">
              <div class="row items-center" style="justify-content: flex-end; gap: 6px; margin-bottom: 2px;">
                <s class="mono text-xs text-muted">${hargaNormal}</s>
                <span class="badge badge-danger text-2xs">Promo Hemat 34%</span>
              </div>
              <div class="mono fw-bold" style="font-size: var(--fs-xl); color: var(--primary);">${harga}</div>
              <div class="text-2xs text-muted">per bulan • aktif instan setelah konfirmasi</div>
            </div>
          </div>

          <div class="divider" style="margin: var(--sp-2) 0;"></div>

          <div class="grid-2" style="gap: 6px; font-size: var(--fs-xs);">
            <div class="row" style="gap: 6px; align-items: flex-start;"><span style="color: var(--success); flex-shrink: 0;">${ICONS.checkCircle}</span><span>Produk &amp; transaksi tanpa batas</span></div>
            <div class="row" style="gap: 6px; align-items: flex-start;"><span style="color: var(--success); flex-shrink: 0;">${ICONS.checkCircle}</span><span>Multi-User (Owner, Admin, Kasir)</span></div>
            <div class="row" style="gap: 6px; align-items: flex-start;"><span style="color: var(--success); flex-shrink: 0;">${ICONS.checkCircle}</span><span>Pembelian, HPP, Multi-Gudang &amp; Opname</span></div>
            <div class="row" style="gap: 6px; align-items: flex-start;"><span style="color: var(--success); flex-shrink: 0;">${ICONS.checkCircle}</span><span>Piutang Tempo, Hutang, Deposit &amp; Split Bayar</span></div>
            <div class="row" style="gap: 6px; align-items: flex-start;"><span style="color: var(--success); flex-shrink: 0;">${ICONS.checkCircle}</span><span>Absensi, Kasbon, Slip Gaji &amp; Loyalti</span></div>
            <div class="row" style="gap: 6px; align-items: flex-start;"><span style="color: var(--success); flex-shrink: 0;">${ICONS.checkCircle}</span><span>Foto Cloud, Multi-Varian &amp; Katalog Online</span></div>
            <div class="row" style="gap: 6px; align-items: flex-start;"><span style="color: var(--success); flex-shrink: 0;">${ICONS.checkCircle}</span><span>Faktur &amp; Struk 100% Tanpa Watermark + Logo Toko</span></div>
          </div>
        </div>

        <div class="card card-body stack" style="gap: var(--sp-2); padding: var(--sp-3); border: 1px solid var(--border);">
          <div class="row-between items-center" style="flex-wrap: wrap; gap: 4px;">
            <div class="fw-bold text-sm">Pembayaran Transfer Bank &amp; DANA</div>
            <span class="badge badge-info text-2xs">a.n. NOVAN RESTU UTOMO</span>
          </div>
          <div class="text-xs text-muted">
            Transfer nominal <strong class="mono" style="color: var(--text);">${harga}</strong> ke salah satu rekening resmi berikut, lalu kirim bukti transfer via WhatsApp:
          </div>

          <div class="stack" style="gap: 8px;" id="upgrade-bank-list">
            ${REKENING_UPGRADE_PRO.map((b, idx) => `
              <div class="row-between items-center upgrade-bank-item" data-bank-id="${escapeHtml(b.id)}" style="gap: var(--sp-2); padding: 8px 10px; border-radius: var(--radius-md); border: 1.5px solid ${idx === 0 ? 'var(--primary)' : 'var(--border)'}; background: ${idx === 0 ? 'var(--primary-soft)' : 'var(--surface-2)'}; cursor: pointer;">
                <div class="row items-center" style="gap: 10px; min-width: 0;">
                  <div style="flex-shrink: 0; display: flex; align-items: center;">${b.logoSvg}</div>
                  <div style="min-width: 0;">
                    <div class="fw-bold mono text-sm" style="color: var(--text); letter-spacing: 0.03em;">${escapeHtml(b.nomor)}</div>
                    <div class="text-2xs text-muted">${escapeHtml(b.nama)} • a.n. <strong>${escapeHtml(b.atasNama)}</strong></div>
                  </div>
                </div>
                <button type="button" class="btn btn-secondary btn-xs btn-copy-rekening" data-copy-rek="${escapeHtml(b.nomor)}" data-bank-nama="${escapeHtml(b.nama)}" style="flex-shrink: 0;">
                  ${ICONS.copy}
                  <span>Salin</span>
                </button>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="row" style="gap: 8px; align-items: flex-start; padding: 8px 10px; background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius-md);">
          <span style="color: var(--success); flex-shrink: 0;">${ICONS.checkCircle}</span>
          <div class="text-xs text-muted" style="line-height: 1.45;">
            <strong style="color: var(--text);">Data 100% Aman:</strong> Seluruh data di PostgreSQL tetap tersimpan utuh dan tidak pernah dihapus meski suatu saat kembali ke Paket Basic.
          </div>
        </div>

        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
          <button type="button" class="btn btn-primary grow" id="btn-upgrade-wa-now">
            ${ICONS.messageCircle}
            <span>Kirim Bukti Transfer via WhatsApp</span>
          </button>
          <button type="button" class="btn btn-secondary" id="btn-upgrade-ke-addon">
            ${ICONS.shoppingBag}
            <span>Add-On Alat Kasir</span>
          </button>
          <button type="button" class="btn btn-secondary" id="btn-upgrade-close">Tutup</button>
        </div>
      </div>
    `
  });

  modalUpgradeAktif = modal;

  const pilihBank = (bankId) => {
    const found = REKENING_UPGRADE_PRO.find((x) => x.id === bankId);
    if (!found) return;
    bankAktif = found;
    modal.el.querySelectorAll('.upgrade-bank-item').forEach((row) => {
      const selected = row.getAttribute('data-bank-id') === bankId;
      row.style.borderColor = selected ? 'var(--primary)' : 'var(--border)';
      row.style.background = selected ? 'var(--primary-soft)' : 'var(--surface-2)';
    });
  };

  modal.el.querySelectorAll('.upgrade-bank-item').forEach((row) => {
    row.addEventListener('click', () => {
      pilihBank(row.getAttribute('data-bank-id'));
    });
  });

  modal.el.querySelectorAll('.btn-copy-rekening').forEach((btnCopy) => {
    btnCopy.addEventListener('click', async (e) => {
      e.stopPropagation();
      const row = btnCopy.closest('.upgrade-bank-item');
      if (row) pilihBank(row.getAttribute('data-bank-id'));
      const rek = btnCopy.getAttribute('data-copy-rek') || '';
      const namaBank = btnCopy.getAttribute('data-bank-nama') || 'Rekening';
      try {
        await navigator.clipboard.writeText(rek);
        showToast(`No. ${namaBank} (${rek}) berhasil disalin!`, 'success', 2500);
      } catch (_) {
        showToast(`${namaBank}: ${rek} (a.n. NOVAN RESTU UTOMO)`, 'info', 4000);
      }
    });
  });

  modal.el.querySelector('#btn-upgrade-wa-now')?.addEventListener('click', () => {
    bukaTautanEksternal(formatTautanWaUpgrade(st, 'upgrade', bankAktif));
  });
  modal.el.querySelector('#btn-upgrade-ke-addon')?.addEventListener('click', () => {
    modal.close();
    if (typeof window !== 'undefined') {
      if (typeof window.__posNavigate === 'function') window.__posNavigate('#/addon');
      else window.location.hash = '#/addon';
    }
  });

  modal.el.querySelector('#btn-upgrade-close')?.addEventListener('click', () => modal.close());
  return modal;
}

export function hapusBannerLisensi() {
  document.getElementById('pos-license-banner')?.remove();
}

/**
 * Render strip informasi Paket SaaS (Trial Pro 3 Bulan / Basic Gratis / Pengingat Perpanjangan Pro)
 */
export function renderBannerLisensi(statusInput) {
  const st = statusInput || ambilStatusLisensiAktif();
  hapusBannerLisensi();
  if (!store.get('token')) return;
  if (!st || st.mode !== 'tenant' || !st.diizinkan || bannerDitutupSesiIni) return;

  const isTrial = Boolean(st.is_trial);
  const isBasic = !st.is_pro;
  const isProExpiring = Boolean(st.is_pro && !isTrial && st.fase === 'peringatan');

  if (!isTrial && !isBasic && !isProExpiring) return;

  const mainEl = document.querySelector('.main') || document.body;
  if (!mainEl) return;

  const harga = formatRupiah(CONFIG.HARGA_PRO_BULANAN || 99000);
  const bar = document.createElement('div');
  bar.id = 'pos-license-banner';

  if (isTrial) {
    const warn = st.days_left !== null && st.days_left <= 14;
    bar.className = `license-banner ${warn ? 'is-warning' : 'is-info'} no-print`;
    bar.innerHTML = `
      <div class="license-banner-body">
        <span class="license-banner-icon">${ICONS.sparkles}</span>
        <div class="license-banner-text">
          <strong>Trial Bisnis Pro 3 Bulan (${escapeHtml(st.kode_toko)}):</strong>
          <span>${st.days_left !== null ? `Sisa ${st.days_left} hari (s/d ${escapeHtml(st.berakhir_pada)})` : 'Aktif'} • Semua fitur Pro terbuka penuh.</span>
        </div>
      </div>
      <div class="license-banner-actions">
        <button type="button" class="btn btn-xs btn-primary" id="btn-lis-banner-upgrade">
          ${ICONS.award}
          <span>Langganan Pro</span>
        </button>
        <button type="button" class="btn btn-ghost btn-xs btn-icon" id="btn-lis-banner-close" aria-label="Tutup sementara">
          ${ICONS.x}
        </button>
      </div>
    `;
  } else if (isProExpiring) {
    bar.className = 'license-banner is-warning no-print';
    bar.innerHTML = `
      <div class="license-banner-body">
        <span class="license-banner-icon">${ICONS.alertTriangle}</span>
        <div class="license-banner-text">
          <strong>Pengingat Bisnis Pro:</strong>
          <span>Masa aktif berakhir dalam ${st.days_left} hari (${escapeHtml(st.berakhir_pada)}). Perpanjang agar fitur Pro tetap terbuka.</span>
        </div>
      </div>
      <div class="license-banner-actions">
        <button type="button" class="btn btn-xs btn-primary" id="btn-lis-banner-upgrade">
          ${ICONS.messageCircle}
          <span>Perpanjang Pro</span>
        </button>
        <button type="button" class="btn btn-ghost btn-xs btn-icon" id="btn-lis-banner-close" aria-label="Tutup sementara">
          ${ICONS.x}
        </button>
      </div>
    `;
  } else {
    bar.className = 'license-banner is-info no-print';
    bar.innerHTML = `
      <div class="license-banner-body">
        <span class="license-banner-icon">${ICONS.store}</span>
        <div class="license-banner-text">
          <strong>Paket Basic Gratis (${escapeHtml(st.kode_toko)}):</strong>
          <span>Maks 150 produk &amp; 1 Owner. Upgrade ke Bisnis Pro ${harga}/bln untuk buka semua fitur.</span>
        </div>
      </div>
      <div class="license-banner-actions">
        <button type="button" class="btn btn-xs btn-primary" id="btn-lis-banner-upgrade">
          ${ICONS.sparkles}
          <span>Upgrade Pro</span>
        </button>
        <button type="button" class="btn btn-ghost btn-xs btn-icon" id="btn-lis-banner-close" aria-label="Tutup sementara">
          ${ICONS.x}
        </button>
      </div>
    `;
  }

  const topbar = mainEl.querySelector('.topbar');
  if (topbar && topbar.nextSibling) {
    mainEl.insertBefore(bar, topbar.nextSibling);
  } else {
    mainEl.prepend(bar);
  }

  bar.querySelector('#btn-lis-banner-upgrade')?.addEventListener('click', () => {
    bukaModalUpgradePro();
  });
  bar.querySelector('#btn-lis-banner-close')?.addEventListener('click', () => {
    bannerDitutupSesiIni = true;
    try { sessionStorage.setItem('pos_lis_banner_dismissed', '1'); } catch (_) { }
    bar.remove();
  });
}

export function sembunyikanLayarKunciLisensi() {
  document.getElementById('pos-license-lock-screen')?.remove();
}

/**
 * Layar kunci penuh ketika akun toko dinonaktifkan (mis. tidak aktif >= 30 hari) atau tidak ditemukan
 */
export function tampilkanLayarKunciLisensi(statusInput, onUnlocked) {
  const st = statusInput || ambilStatusLisensiAktif();
  sembunyikanLayarKunciLisensi();
  try {
    document.querySelectorAll('.overlay').forEach((el) => el.remove());
    sinkronkanKunciScrollModal();
  } catch (_) { }

  const judul = st.fase === 'suspend'
    ? 'Akun Toko Ditangguhkan'
    : (st.fase === 'not_found' ? 'Kode Toko Tidak Terdaftar' : 'Akun Toko Dinonaktifkan Sementara');

  const wrap = document.createElement('div');
  wrap.id = 'pos-license-lock-screen';
  wrap.className = 'license-lock-overlay';
  wrap.innerHTML = `
    <div class="card card-body license-lock-card">
      <div class="license-lock-icon">${ICONS.alertTriangle}</div>
      <div class="badge badge-danger" style="margin: 0 auto;">${escapeHtml(st.kode_toko || 'NONAKTIF')}</div>
      <h2 class="license-lock-title">${escapeHtml(judul)}</h2>
      ${st.nama_toko ? `<div class="fw-semibold text-sm" style="color: var(--text);">${escapeHtml(st.nama_toko)}</div>` : ''}
      <p class="text-sm text-muted" style="line-height: 1.6; margin: 0;">${escapeHtml(st.pesan || 'Hubungi Admin GAFFI DIGITAL POS untuk mengaktifkan kembali toko Anda.')}</p>

      <div class="license-lock-safe-box">
        <span style="color: var(--success); display: inline-flex;">${ICONS.checkCircle}</span>
        <span><strong>Data 100% Aman:</strong> Seluruh produk, stok, pelanggan, piutang, dan laporan toko Anda tetap tersimpan utuh di database cloud PostgreSQL.</span>
      </div>

      <div class="stack" style="gap: var(--sp-2); width: 100%; margin-top: var(--sp-2);">
        ${st.fase === 'not_found' ? `
          <button type="button" class="btn btn-primary btn-block" id="btn-lock-default">
            ${ICONS.store}
            <span>Masuk / Daftar Usaha Baru</span>
          </button>
          <button type="button" class="btn btn-secondary btn-block" id="btn-lock-switch">
            ${ICONS.edit}
            <span>Masukkan Kode Toko Lain</span>
          </button>
        ` : `
          <button type="button" class="btn btn-primary btn-block" id="btn-lock-wa">
            ${ICONS.messageCircle}
            <span>Aktifkan Kembali via WhatsApp Admin</span>
          </button>
          <button type="button" class="btn btn-secondary btn-block" id="btn-lock-recheck">
            ${ICONS.refresh}
            <span>Cek Status Toko Ulang</span>
          </button>
          <div class="row" style="gap: var(--sp-2); width: 100%;">
            <button type="button" class="btn btn-ghost btn-sm grow" id="btn-lock-switch">
              <span>Ganti Kode Toko</span>
            </button>
            <button type="button" class="btn btn-ghost btn-sm grow" id="btn-lock-default">
              <span>Keluar ke Login</span>
            </button>
          </div>
        `}
      </div>
    </div>
  `;

  document.body.appendChild(wrap);

  wrap.querySelector('#btn-lock-wa')?.addEventListener('click', () => {
    bukaTautanEksternal(formatTautanWaUpgrade(st, 'reaktivasi'));
  });

  wrap.querySelector('#btn-lock-recheck')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const fresh = await inisialisasiLisensiStartup();
      if (fresh && fresh.diizinkan) {
        sembunyikanLayarKunciLisensi();
        renderBannerLisensi(fresh);
        showToast('Akun toko sudah aktif kembali! Selamat bekerja.', 'success', 3500);
        if (typeof onUnlocked === 'function') onUnlocked(fresh);
      } else {
        showToast(fresh?.pesan || 'Status toko masih nonaktif.', 'warning', 4000);
      }
    } catch (err) {
      showToast(err.message || 'Gagal memeriksa status toko.', 'error');
    } finally {
      btn.disabled = false;
    }
  });

  wrap.querySelector('#btn-lock-default')?.addEventListener('click', async () => {
    await resetKeTokoUtama();
    showToast('Silakan masuk dengan Kode Toko lain atau daftar usaha baru.', 'info', 2500);
    if (typeof onUnlocked === 'function') {
      onUnlocked(ambilStatusLisensiAktif());
    } else {
      window.location.reload();
    }
  });

  wrap.querySelector('#btn-lock-switch')?.addEventListener('click', () => {
    bukaModalAktivasiKodeToko((fresh) => {
      if (fresh && fresh.diizinkan) {
        sembunyikanLayarKunciLisensi();
        if (typeof onUnlocked === 'function') onUnlocked(fresh);
      }
    });
  });
}

/**
 * Modal Ganti / Verifikasi Kode Toko
 */
export function bukaModalAktivasiKodeToko(onChanged) {
  const kodeSekarang = ambilKodeTokoAktif();
  const infoLokal = ambilStatusLisensiAktif();
  const riwayatKode = ambilRiwayatKodeToko().filter((r) => r.kode_toko !== kodeSekarang);

  const modal = showModal({
    title: 'Ganti Kode Toko',
    size: 'md',
    body: `
      <form id="form-aktivasi-kode-toko" class="stack" style="gap: var(--sp-3);">
        <div class="card card-body" style="background: var(--surface-2); border: 1px solid var(--border); padding: var(--sp-3);">
          <div class="text-xs text-muted">Toko Aktif di Perangkat Ini</div>
          <div class="fw-bold text-sm" style="margin-top: 2px;">
            ${kodeSekarang
              ? `<span class="mono" style="color: var(--primary);">${escapeHtml(kodeSekarang)}</span> ${infoLokal?.nama_toko ? `• ${escapeHtml(infoLokal.nama_toko)}` : ''}`
              : 'Belum terhubung ke toko'}
          </div>
          ${kodeSekarang && infoLokal?.label_paket
            ? `<div class="text-xs text-muted" style="margin-top: 2px;">Paket: <strong>${escapeHtml(infoLokal.label_paket)}</strong>${infoLokal.berakhir_pada ? ` • s/d <span class="mono">${escapeHtml(infoLokal.berakhir_pada)}</span>` : ''}</div>`
            : ''}
        </div>

        <div class="field">
          <label class="field-label" for="inp-kode-toko-aktivasi">Masukkan Kode Toko <span class="wajib">*</span></label>
          <div class="input-group">
            <span class="input-icon">${ICONS.store}</span>
            <input type="text" class="input mono uppercase" id="inp-kode-toko-aktivasi" placeholder="Contoh: TB-A1B2C3" value="${escapeHtml(kodeSekarang)}" required autocomplete="off">
          </div>
          <div class="field-hint">Masukkan Kode Toko yang didapat saat pendaftaran usaha di GAFFI DIGITAL POS.</div>
        </div>

        ${riwayatKode.length > 0 ? `
          <div class="stack" style="gap: 6px;">
            <div class="text-xs text-muted fw-semibold">Riwayat Toko di Perangkat Ini:</div>
            <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
              ${riwayatKode.map((r) => `
                <button type="button" class="btn btn-secondary btn-xs btn-quick-kode-klien" data-kode="${escapeHtml(r.kode_toko)}">
                  <span class="mono fw-bold" style="color: var(--primary);">${escapeHtml(r.kode_toko)}</span>
                  ${r.nama_toko && r.nama_toko !== r.kode_toko ? `<span>• ${escapeHtml(r.nama_toko)}</span>` : ''}
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
          <button type="submit" class="btn btn-primary grow" id="btn-submit-aktivasi-kode">
            ${ICONS.check}
            <span>Hubungkan ke Toko</span>
          </button>
          ${kodeSekarang ? `
            <button type="button" class="btn btn-secondary" id="btn-reset-toko-utama">
              <span>Lepas Toko Ini</span>
            </button>
          ` : ''}
        </div>
      </form>
    `
  });

  modal.el.querySelectorAll('.btn-quick-kode-klien').forEach((btnQuick) => {
    btnQuick.addEventListener('click', () => {
      const inp = modal.el.querySelector('#inp-kode-toko-aktivasi');
      const form = modal.el.querySelector('#form-aktivasi-kode-toko');
      const kodeDipilih = btnQuick.getAttribute('data-kode') || '';
      if (inp && kodeDipilih) {
        inp.value = kodeDipilih;
        form?.requestSubmit ? form.requestSubmit() : modal.el.querySelector('#btn-submit-aktivasi-kode')?.click();
      }
    });
  });

  modal.el.querySelector('#form-aktivasi-kode-toko')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const inp = modal.el.querySelector('#inp-kode-toko-aktivasi');
    const btn = modal.el.querySelector('#btn-submit-aktivasi-kode');
    const kode = normalisasiKodeToko(inp?.value || '');
    if (!kode || kode.length < 3) {
      showToast('Masukkan Kode Toko minimal 3 karakter.', 'warning');
      return;
    }

    btn.disabled = true;
    const orig = btn.innerHTML;
    btn.innerHTML = `<span class="spinner-sm"></span><span>Memverifikasi...</span>`;

    try {
      const st = await aktivasiKodeToko(kode);
      modal.close();
      if (st.diizinkan) {
        showToast(`Terhubung ke ${st.nama_toko || kode}! Silakan masuk dengan akun Anda.`, 'success', 3500);
        if (typeof onChanged === 'function') {
          onChanged(st);
        } else {
          window.location.reload();
        }
      } else {
        tampilkanLayarKunciLisensi(st, onChanged);
      }
    } catch (err) {
      showToast(err.message || 'Kode Toko tidak ditemukan atau gagal terhubung.', 'error', 4500);
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  });

  modal.el.querySelector('#btn-reset-toko-utama')?.addEventListener('click', async () => {
    await resetKeTokoUtama();
    modal.close();
    showToast('Sesi toko dilepas. Anda dapat masuk ke toko lain atau mendaftar usaha baru.', 'info', 3000);
    if (typeof onChanged === 'function') {
      onChanged(ambilStatusLisensiAktif());
    } else {
      window.location.reload();
    }
  });
}
