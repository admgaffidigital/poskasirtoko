/**
 * lisensi.js — Sistem Aktivasi Kode Toko, Verifikasi Masa Aktif, Banner H-7 / Masa Tenggang 3 Hari,
 * dan Layar Kunci Langganan Multi-Toko.
 *
 * Prinsip Keamanan & Kenyamanan:
 * - Jika tidak ada Kode Toko aktif, perangkat otomatis berjalan di Mode Default (Toko Utama Owner).
 * - Klien langganan cukup membuka link `?kode=KODE_TOKO` atau klik "Aktivasi Kode Toko" di layar Login/Sistem.
 * - Status lisensi terakhir di-cache 24 jam agar kasir klien yang sah tetap bisa kerja saat sinyal putus sementara.
 */

import { CONFIG, setApiUrl, getLicenseServerUrl, getTenantStorage, isTabIsolatedMode, setTabIsolatedMode } from '../config.js';
import { invalidateApiCache, setApiLicenseLocked } from '../api.js';
import { store } from '../state.js';
import { ICONS, showToast, showModal } from './ui.js';
import { escapeHtml } from './format.js';
import { bukaTautanEksternal } from './native.js';

const KEY_TENANT_KODE = 'pos_tenant_kode';
const KEY_TENANT_CACHE = 'pos_tenant_cache_v1';
const KEY_RECENT_TENANTS = 'pos_recent_tenant_codes_v1';
const CACHE_OFFLINE_MAX_MS = 24 * 60 * 60 * 1000; // 24 jam toleransi offline

let statusLisensiMemori = null;
let bannerDitutupSesiIni = false;
let terakhirCekLisensiAt = 0;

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

function adalahKodeDemo(kode) {
  const k = normalisasiKodeToko(kode);
  return k === 'TB-AKUNDEMO' || k.startsWith('TB-DEMO');
}

export function ambilRiwayatKodeToko() {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(KEY_RECENT_TENANTS);
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return [];
    return list
      .filter((it) => it && it.kode_toko && !adalahKodeDemo(it.kode_toko))
      .slice(0, 3);
  } catch (_) {
    return [];
  }
}

function simpanRiwayatKodeToko(kode, namaToko = '') {
  if (typeof localStorage === 'undefined') return;
  const k = normalisasiKodeToko(kode);
  if (!k || adalahKodeDemo(k)) return;
  try {
    const lama = ambilRiwayatKodeToko().filter((it) => it.kode_toko !== k);
    const baru = [{ kode_toko: k, nama_toko: String(namaToko || k).trim(), terakhirAt: Date.now() }, ...lama].slice(0, 3);
    localStorage.setItem(KEY_RECENT_TENANTS, JSON.stringify(baru));
  } catch (_) { }
}

function sinkronkanNamaTokoAwalDariLisensi(statusObj) {
  if (!statusObj || !statusObj.diizinkan || !statusObj.nama_toko) return;
  try {
    const curToko = store.get('toko') || {};
    const curNama = String(curToko.nama || '').trim();
    if (!curNama || curNama === 'POS Toko') {
      store.setToko({ ...curToko, nama: String(statusObj.nama_toko).trim() });
    }
  } catch (_) { }
}

export function ambilStatusLisensiAktif() {
  return statusLisensiMemori || {
    mode: ambilKodeTokoAktif() ? 'tenant' : 'default',
    kode_toko: ambilKodeTokoAktif(),
    nama_toko: '',
    fase: 'aktif',
    diizinkan: true,
    wa_support: CONFIG.SUPPORT_WA || '6285733242474'
  };
}

const LISENSI_READONLY_ACTIONS = new Set([
  'lisensi.ping',
  'lisensi.cek',
  'admin.login',
  'admin.listKlien',
  'admin.riwayatBayar',
  'admin.konfig'
]);

/**
 * Panggil Server Master Lisensi GAS (tanpa CORS preflight)
 * Default timeout 25 detik + auto-retry 1x untuk aksi baca/idempoten saat cold-start GAS.
 */
export async function panggilServerLisensi(action, payload = {}, { adminToken = '', serverUrl = '', timeoutMs = 25000, maxRetry } = {}) {
  const url = String(serverUrl || getLicenseServerUrl() || '').trim();
  if (!url) {
    const err = new Error('URL Server Master Lisensi belum dikonfigurasi. Atur dulu di Panel Super Admin (#/lisensi-admin).');
    err.code = 'LICENSE_URL_MISSING';
    throw err;
  }

  const retriesAllowed = Number.isInteger(maxRetry)
    ? Math.max(0, maxRetry)
    : (LISENSI_READONLY_ACTIONS.has(action) ? 1 : 0);

  let lastErr = null;
  for (let attempt = 0; attempt <= retriesAllowed; attempt++) {
    const curTimeout = attempt === 0 ? timeoutMs : Math.max(timeoutMs, 22000);
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), curTimeout) : null;

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, admin_token: adminToken, payload }),
        signal: controller ? controller.signal : undefined
      });
      if (timer) clearTimeout(timer);
      if (!res.ok) {
        const err = new Error(`Server Lisensi HTTP ${res.status}`);
        err.code = 'HTTP_ERROR';
        throw err;
      }
      const json = await res.json();
      if (!json || json.ok !== true) {
        const err = new Error((json && json.error) || 'Permintaan ke Server Lisensi gagal.');
        err.code = (json && json.code) || 'SERVER';
        throw err;
      }
      return json.data;
    } catch (err) {
      if (timer) clearTimeout(timer);
      let mappedErr = err;
      if (err && err.name === 'AbortError') {
        const e = new Error('Server Lisensi tidak merespons (timeout).');
        e.code = 'TIMEOUT';
        mappedErr = e;
      }
      lastErr = mappedErr;
      const retryable = mappedErr && (mappedErr.code === 'TIMEOUT' || mappedErr.name === 'TypeError');
      if (attempt < retriesAllowed && retryable) {
        await new Promise((r) => setTimeout(r, 450));
        continue;
      }
      throw mappedErr;
    }
  }
  throw lastErr || new Error('Server Lisensi tidak merespons (timeout).');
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
      // Bersihkan duplikat ?kode= di dalam hash bila ada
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

function kunciApiUrlSementara({ hapusStorage = true } = {}) {
  setApiLicenseLocked(true);
  if (hapusStorage) {
    const st = getTenantStorage();
    if (st) {
      try { st.removeItem('pos_override_api_url'); } catch (_) { }
    }
  }
  CONFIG.API_URL = '';
}

function apakahCacheLokalSudahExpired(cached) {
  if (!cached || cached.paket === 'lifetime') return false;
  if (cached.status === 'suspend' || cached.diizinkan === false) return true;
  const exp = String(cached.berakhir_pada || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(exp)) return true;
  const grace = Math.max(0, parseInt(cached.grace_hari, 10) || 0);
  const batasMs = new Date(`${exp}T23:59:59+07:00`).getTime() + grace * 86400000;
  return Date.now() > batasMs;
}

async function verifikasiTenantKeServer(kodeAktif, { dariUrlBaru = false } = {}) {
  const serverUrl = getLicenseServerUrl();
  const cached = ambilInfoTenantLokal();
  const cacheCocok = Boolean(cached && cached.kode_toko === kodeAktif);

  if (!serverUrl) {
    if (cacheCocok && cached.api_url && !apakahCacheLokalSudahExpired(cached)) {
      setApiUrl(cached.api_url);
      setApiLicenseLocked(false);
      statusLisensiMemori = { ...cached, mode: 'tenant', dariCache: true };
      sinkronkanNamaTokoAwalDariLisensi(statusLisensiMemori);
      return statusLisensiMemori;
    }
    kunciApiUrlSementara();
    statusLisensiMemori = {
      mode: 'tenant',
      kode_toko: kodeAktif,
      nama_toko: cacheCocok ? (cached.nama_toko || kodeAktif) : kodeAktif,
      fase: 'offline_check',
      diizinkan: false,
      wa_support: CONFIG.SUPPORT_WA || '6285733242474',
      pesan: 'Server Master Lisensi belum dikonfigurasi.'
    };
    return statusLisensiMemori;
  }

  try {
    const data = await panggilServerLisensi('lisensi.cek', { kode_toko: kodeAktif }, { timeoutMs: 18000 });
    // Simpan kode dari URL hanya setelah terverifikasi valid di server agar link salah ketik tidak mengunci browser permanen
    if (dariUrlBaru) {
      try { store.resetTenantContext ? store.resetTenantContext() : store.clearUserSession(); } catch (_) { }
      await invalidateApiCache();
      simpanInfoTenantLokal(null);
      const st = getTenantStorage();
      if (st) {
        st.setItem(KEY_TENANT_KODE, kodeAktif);
      }
    }
    const statusObj = { ...data, mode: 'tenant', terisolasiTab: isTabIsolatedMode() };
    if (statusObj.diizinkan && statusObj.api_url) {
      setApiUrl(statusObj.api_url);
      setApiLicenseLocked(false);
      sinkronkanKodeDiUrl(kodeAktif);
      simpanRiwayatKodeToko(kodeAktif, statusObj.nama_toko);
      sinkronkanNamaTokoAwalDariLisensi(statusObj);
    } else {
      kunciApiUrlSementara();
    }
    terakhirCekLisensiAt = Date.now();
    simpanInfoTenantLokal(statusObj);
    statusLisensiMemori = statusObj;
    return statusObj;
  } catch (err) {
    // Jika kode benar-benar tidak terdaftar di server, kunci rapi (tanpa menimpa localStorage jika hanya berasal dari URL)
    if (err && err.code === 'NOT_FOUND') {
      kunciApiUrlSementara({ hapusStorage: !dariUrlBaru });
      statusLisensiMemori = {
        mode: 'tenant',
        kode_toko: kodeAktif,
        nama_toko: cacheCocok ? (cached.nama_toko || kodeAktif) : kodeAktif,
        fase: 'not_found',
        diizinkan: false,
        wa_support: CONFIG.SUPPORT_WA || '6285733242474',
        pesan: err.message || `Kode Toko "${kodeAktif}" tidak terdaftar.`
      };
      return statusLisensiMemori;
    }

    // Jika offline/timeout sementara, izinkan fallback dari cache maksimal 24 jam HANYA bila cocok kode_toko & belum melewati berakhir_pada + grace_hari
    if (
      cacheCocok &&
      cached._cachedAt &&
      (Date.now() - cached._cachedAt) < CACHE_OFFLINE_MAX_MS &&
      cached.diizinkan &&
      cached.api_url &&
      !apakahCacheLokalSudahExpired(cached)
    ) {
      setApiUrl(cached.api_url);
      setApiLicenseLocked(false);
      statusLisensiMemori = { ...cached, mode: 'tenant', dariCache: true };
      sinkronkanNamaTokoAwalDariLisensi(statusLisensiMemori);
      return statusLisensiMemori;
    }

    // Fail-closed setelah >24 jam offline atau tanpa cache valid
    kunciApiUrlSementara();
    statusLisensiMemori = {
      mode: 'tenant',
      kode_toko: kodeAktif,
      nama_toko: cacheCocok ? (cached.nama_toko || kodeAktif) : kodeAktif,
      fase: 'offline_check',
      diizinkan: false,
      wa_support: CONFIG.SUPPORT_WA || '6285733242474',
      pesan: 'Tidak dapat memverifikasi lisensi saat ini (toleransi offline habis atau belum terverifikasi). Sambungkan internet lalu klik Cek Status Langganan Ulang.'
    };
    return statusLisensiMemori;
  }
}

/**
 * Jalankan verifikasi lisensi saat startup aplikasi.
 * - Jika tanpa kode toko: Mode Default (Toko Utama Owner — 100% bebas gangguan).
 * - Jika ada `?kode=` di URL atau tersimpan di localStorage: verifikasi ke Server Master Lisensi.
 */
export async function inisialisasiLisensiStartup() {
  const kodeUrl = bacaKodeDariUrl();
  const kodeTersimpan = ambilKodeTokoAktif();
  let kodeAktif = kodeTersimpan;

  // Jalur darurat 1-klik via URL (?kode=default atau ?kode=reset) untuk kembali ke Toko Utama
  if (kodeUrl === 'DEFAULT' || kodeUrl === 'RESET') {
    await resetKeTokoUtama();
    bersihkanParameterKodeDariUrl();
    return statusLisensiMemori;
  }

  const dariUrlBaru = Boolean(kodeUrl && kodeUrl !== kodeTersimpan);
  if (kodeUrl) {
    kodeAktif = kodeUrl;
  }

  // Mode Default (Toko Utama Owner)
  if (!kodeAktif) {
    setApiLicenseLocked(false);
    statusLisensiMemori = {
      mode: 'default',
      kode_toko: '',
      nama_toko: '',
      paket: 'lifetime',
      fase: 'aktif',
      diizinkan: true,
      wa_support: CONFIG.SUPPORT_WA || '6285733242474',
      pesan: 'Mode Toko Utama'
    };
    return statusLisensiMemori;
  }

  return verifikasiTenantKeServer(kodeAktif, { dariUrlBaru });
}

/**
 * Re-verifikasi lisensi berkala di latar belakang (dipanggil saat user kembali ke tab/APK)
 * agar klien yang membiarkan browser terbuka berhari-hari tetap terkunci otomatis saat lewat H+3 atau di-suspend.
 */
export async function cekUlangLisensiLatarBelakang(minIntervalMs = 30 * 60 * 1000) {
  const kode = ambilKodeTokoAktif();
  if (!kode || !getLicenseServerUrl() || !navigator.onLine) return null;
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
 * Aktivasi perangkat ke Kode Toko tertentu
 */
export async function aktivasiKodeToko(kodeInput) {
  const kode = normalisasiKodeToko(kodeInput);
  if (!kode || kode.length < 3) {
    throw new Error('Kode Toko minimal 3 karakter (cth: TB-BERKAH01).');
  }
  const data = await panggilServerLisensi('lisensi.cek', { kode_toko: kode }, { timeoutMs: 22000 });
  const isKodeDemo = kode === 'TB-AKUNDEMO' || kode.startsWith('TB-DEMO');
  if (isKodeDemo) {
    setTabIsolatedMode(true);
  } else if (isTabIsolatedMode()) {
    // Keluar dari mode isolasi tab Demo saat mengaktifkan kode toko klien nyata agar tersimpan permanen di localStorage
    setTabIsolatedMode(false);
    try {
      sessionStorage.removeItem(KEY_TENANT_KODE);
      sessionStorage.removeItem(KEY_TENANT_CACHE);
      sessionStorage.removeItem('pos_override_api_url');
    } catch (_) { }
  }
  const prevKode = ambilKodeTokoAktif();
  if (prevKode !== kode) {
    try { store.resetTenantContext ? store.resetTenantContext() : store.clearUserSession(); } catch (_) { }
    await invalidateApiCache();
  }
  const st = getTenantStorage();
  if (st) {
    st.setItem(KEY_TENANT_KODE, kode);
  }
  const statusObj = { ...data, mode: 'tenant', terisolasiTab: isTabIsolatedMode() };
  if (statusObj.diizinkan && statusObj.api_url) {
    setApiUrl(statusObj.api_url);
    setApiLicenseLocked(false);
    sinkronkanKodeDiUrl(kode);
    simpanRiwayatKodeToko(kode, statusObj.nama_toko);
    sinkronkanNamaTokoAwalDariLisensi(statusObj);
  } else {
    kunciApiUrlSementara();
  }
  terakhirCekLisensiAt = Date.now();
  simpanInfoTenantLokal(statusObj);
  statusLisensiMemori = statusObj;
  bannerDitutupSesiIni = false;
  return statusObj;
}

/**
 * Kembalikan perangkat ke Mode Toko Utama (Default)
 */
export async function resetKeTokoUtama() {
  const st = getTenantStorage();
  if (st) {
    st.removeItem(KEY_TENANT_KODE);
    st.removeItem(KEY_TENANT_CACHE);
  }
  setApiUrl('');
  setApiLicenseLocked(false);
  try { store.resetTenantContext ? store.resetTenantContext() : store.clearUserSession(); } catch (_) { }
  await invalidateApiCache();
  setTabIsolatedMode(false);
  bersihkanParameterKodeDariUrl();
  statusLisensiMemori = {
    mode: 'default',
    kode_toko: '',
    nama_toko: '',
    paket: 'lifetime',
    fase: 'aktif',
    diizinkan: true,
    wa_support: CONFIG.SUPPORT_WA || '6285733242474',
    pesan: 'Mode Toko Utama'
  };
  sembunyikanLayarKunciLisensi();
  hapusBannerLisensi();
}

function formatTautanWaPerpanjang(st) {
  const wa = String(st?.wa_support || CONFIG.SUPPORT_WA || '6285733242474').replace(/\D/g, '');
  const teks = [
    `Halo Admin GAFFI DIGITAL, saya ingin perpanjang / aktivasi langganan:`,
    `• Kode Toko: ${st?.kode_toko || '-'}`,
    `• Nama Toko: ${st?.nama_toko || '-'}`,
    st?.berakhir_pada ? `• Berakhir Pada: ${st.berakhir_pada}` : '',
    `Mohon info pembayarannya. Terima kasih!`
  ].filter(Boolean).join('\n');
  return `https://wa.me/${wa}?text=${encodeURIComponent(teks)}`;
}

export function hapusBannerLisensi() {
  document.getElementById('pos-license-banner')?.remove();
}

/**
 * Render banner pengingat H-7 (peringatan) atau H+0..H+3 (masa tenggang) di atas area konten
 */
export function renderBannerLisensi(statusInput) {
  const st = statusInput || ambilStatusLisensiAktif();
  hapusBannerLisensi();
  if (!st || st.mode !== 'tenant' || !st.diizinkan || bannerDitutupSesiIni) return;

  const isDemoIsolasi = isTabIsolatedMode() && st.fase === 'aktif';
  if (!isDemoIsolasi && st.fase !== 'peringatan' && st.fase !== 'tenggang') return;

  const isTenggang = st.fase === 'tenggang';
  const mainEl = document.querySelector('.main') || document.body;
  if (!mainEl) return;

  const bar = document.createElement('div');
  bar.id = 'pos-license-banner';
  bar.className = `license-banner ${isDemoIsolasi ? 'is-info' : (isTenggang ? 'is-grace' : 'is-warning')} no-print`;
  bar.innerHTML = isDemoIsolasi ? `
    <div class="license-banner-body">
      <span class="license-banner-icon">${ICONS.store}</span>
      <div class="license-banner-text">
        <strong>Mode Demo Terisolasi (${escapeHtml(st.kode_toko || 'DEMO')}):</strong>
        <span>Sesi tab ini terpisah dari Toko Utama sehingga tidak saling menimpa.</span>
      </div>
    </div>
    <div class="license-banner-actions">
      <button type="button" class="btn btn-ghost btn-xs btn-icon" id="btn-lis-banner-close" aria-label="Tutup sementara">
        ${ICONS.x}
      </button>
    </div>
  ` : `
    <div class="license-banner-body">
      <span class="license-banner-icon">${ICONS.alertTriangle}</span>
      <div class="license-banner-text">
        <strong>${isTenggang ? 'Masa Tenggang Langganan' : 'Pengingat Masa Aktif'}:</strong>
        <span>${escapeHtml(st.pesan || '')}</span>
      </div>
    </div>
    <div class="license-banner-actions">
      <button type="button" class="btn btn-xs ${isTenggang ? 'btn-danger' : 'btn-primary'}" id="btn-lis-banner-wa">
        ${ICONS.messageCircle}
        <span>Perpanjang WA</span>
      </button>
      <button type="button" class="btn btn-ghost btn-xs btn-icon" id="btn-lis-banner-close" aria-label="Tutup sementara">
        ${ICONS.x}
      </button>
    </div>
  `;

  const topbar = mainEl.querySelector('.topbar');
  if (topbar && topbar.nextSibling) {
    mainEl.insertBefore(bar, topbar.nextSibling);
  } else {
    mainEl.prepend(bar);
  }

  bar.querySelector('#btn-lis-banner-wa')?.addEventListener('click', () => {
    bukaTautanEksternal(formatTautanWaPerpanjang(st));
  });
  bar.querySelector('#btn-lis-banner-close')?.addEventListener('click', () => {
    bannerDitutupSesiIni = true;
    bar.remove();
  });
}

export function sembunyikanLayarKunciLisensi() {
  document.getElementById('pos-license-lock-screen')?.remove();
}

/**
 * Tampilkan layar kunci penuh (solid flat) ketika langganan expired (H+4+) atau suspend
 */
export function tampilkanLayarKunciLisensi(statusInput, onUnlocked) {
  const st = statusInput || ambilStatusLisensiAktif();
  sembunyikanLayarKunciLisensi();
  // Tutup modal lama yang mungkin sedang terbuka agar tidak menutupi layar kunci
  try {
    document.querySelectorAll('.overlay').forEach((el) => el.remove());
  } catch (_) { }

  const judul = st.fase === 'suspend'
    ? 'Akses Langganan Ditangguhkan'
    : (st.fase === 'not_found' ? 'Kode Toko Tidak Terdaftar' : 'Masa Aktif Langganan Berakhir');

  const wrap = document.createElement('div');
  wrap.id = 'pos-license-lock-screen';
  wrap.className = 'license-lock-overlay';
  wrap.innerHTML = `
    <div class="card card-body license-lock-card">
      <div class="license-lock-icon">${ICONS.alertTriangle}</div>
      <div class="badge badge-danger" style="margin: 0 auto;">${escapeHtml(st.kode_toko || 'LISENSI')}</div>
      <h2 class="license-lock-title">${escapeHtml(judul)}</h2>
      ${st.nama_toko ? `<div class="fw-semibold text-sm" style="color: var(--text);">${escapeHtml(st.nama_toko)}</div>` : ''}
      <p class="text-sm text-muted" style="line-height: 1.6; margin: 0;">${escapeHtml(st.pesan || 'Hubungi Admin untuk perpanjangan langganan.')}</p>

      <div class="license-lock-safe-box">
        <span style="color: var(--success); display: inline-flex;">${ICONS.checkCircle}</span>
        <span><strong>Data 100% Aman:</strong> Seluruh produk, stok, piutang, dan laporan toko Anda tetap tersimpan utuh di Google Sheets.</span>
      </div>

      <div class="stack" style="gap: var(--sp-2); width: 100%; margin-top: var(--sp-2);">
        ${st.fase === 'not_found' ? `
          <button type="button" class="btn btn-primary btn-block" id="btn-lock-default">
            ${ICONS.store}
            <span>Kembali ke Toko Utama (Default)</span>
          </button>
          <button type="button" class="btn btn-secondary btn-block" id="btn-lock-switch">
            ${ICONS.edit}
            <span>Masukkan Kode Toko Lain</span>
          </button>
          <button type="button" class="btn btn-ghost btn-sm btn-block" id="btn-lock-wa">
            ${ICONS.messageCircle}
            <span>Hubungi WhatsApp Admin</span>
          </button>
        ` : `
          <button type="button" class="btn btn-primary btn-block" id="btn-lock-wa">
            ${ICONS.messageCircle}
            <span>Perpanjang via WhatsApp Admin</span>
          </button>
          <button type="button" class="btn btn-secondary btn-block" id="btn-lock-recheck">
            ${ICONS.refresh}
            <span>Cek Status Langganan Ulang</span>
          </button>
          <div class="row" style="gap: var(--sp-2); width: 100%;">
            <button type="button" class="btn btn-ghost btn-sm grow" id="btn-lock-switch">
              <span>Ganti Kode Toko</span>
            </button>
            <button type="button" class="btn btn-ghost btn-sm grow" id="btn-lock-default">
              <span>Ke Toko Utama</span>
            </button>
          </div>
        `}
      </div>
    </div>
  `;

  document.body.appendChild(wrap);

  wrap.querySelector('#btn-lock-wa')?.addEventListener('click', () => {
    bukaTautanEksternal(formatTautanWaPerpanjang(st));
  });

  wrap.querySelector('#btn-lock-recheck')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const fresh = await inisialisasiLisensiStartup();
      if (fresh && fresh.diizinkan) {
        sembunyikanLayarKunciLisensi();
        renderBannerLisensi(fresh);
        showToast('Langganan sudah aktif kembali! Selamat bekerja.', 'success', 3500);
        if (typeof onUnlocked === 'function') onUnlocked(fresh);
      } else {
        showToast(fresh?.pesan || 'Status langganan masih belum aktif.', 'warning', 4000);
      }
    } catch (err) {
      showToast(err.message || 'Gagal memeriksa status lisensi.', 'error');
    } finally {
      btn.disabled = false;
    }
  });

  wrap.querySelector('#btn-lock-default')?.addEventListener('click', async () => {
    await resetKeTokoUtama();
    showToast('Dikembalikan ke Mode Toko Utama (Default).', 'success', 2500);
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
 * Modal Aktivasi / Ganti Kode Toko (dipanggil dari layar Login, menu Sistem, atau Layar Kunci)
 */
export function bukaModalAktivasiKodeToko(onChanged) {
  const kodeSekarang = ambilKodeTokoAktif();
  const infoLokal = ambilInfoTenantLokal();
  const riwayatKode = ambilRiwayatKodeToko().filter((r) => r.kode_toko !== kodeSekarang);
  const serverUrlAda = Boolean(getLicenseServerUrl());

  const modal = showModal({
    title: 'Aktivasi Kode Toko & Langganan',
    size: 'md',
    body: `
      <form id="form-aktivasi-kode-toko" class="stack" style="gap: var(--sp-3);">
        <div class="card card-body" style="background: var(--surface-2); border: 1px solid var(--border); padding: var(--sp-3);">
          <div class="text-xs text-muted">Status Perangkat Saat Ini</div>
          <div class="fw-bold text-sm" style="margin-top: 2px;">
            ${kodeSekarang
              ? `Mode Klien: <span class="mono" style="color: var(--primary);">${escapeHtml(kodeSekarang)}</span> ${infoLokal?.nama_toko ? `(${escapeHtml(infoLokal.nama_toko)})` : ''}`
              : 'Mode Toko Utama (Default)'}
          </div>
          ${kodeSekarang && infoLokal?.berakhir_pada
            ? `<div class="text-xs text-muted" style="margin-top: 2px;">Masa aktif s/d: <strong class="mono">${escapeHtml(infoLokal.berakhir_pada)}</strong></div>`
            : ''}
        </div>

        ${!serverUrlAda ? `
          <div class="card card-body" style="background: var(--warning-soft); border: 1px solid var(--warning); padding: var(--sp-3); color: var(--text);">
            <div class="text-xs fw-bold">Server Master Lisensi Belum Diatur</div>
            <div class="text-xs text-muted" style="margin-top: 2px;">Untuk mengaktifkan Kode Toko klien, Admin perlu mengisi URL Server Master Lisensi di menu Panel Super Admin (<code>#/lisensi-admin</code>) terlebih dahulu.</div>
          </div>
        ` : ''}

        <div class="field">
          <label class="field-label" for="inp-kode-toko-aktivasi">Masukkan Kode Toko <span class="wajib">*</span></label>
          <div class="input-group">
            <span class="input-icon">${ICONS.store}</span>
            <input type="text" class="input mono uppercase" id="inp-kode-toko-aktivasi" placeholder="Contoh: TB-BERKAH01" value="${escapeHtml(kodeSekarang)}" required autocomplete="off">
          </div>
          <div class="field-hint">Minta Kode Toko resmi kepada Admin GAFFI DIGITAL setelah pendaftaran.</div>
        </div>

        ${riwayatKode.length > 0 ? `
          <div class="stack" style="gap: 6px;">
            <div class="text-xs text-muted fw-semibold">Toko Klien Tersimpan di Perangkat Ini:</div>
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
          <button type="submit" class="btn btn-primary grow" id="btn-submit-aktivasi-kode" ${!serverUrlAda ? 'disabled' : ''}>
            ${ICONS.check}
            <span>Aktifkan Kode Toko</span>
          </button>
          ${kodeSekarang ? `
            <button type="button" class="btn btn-secondary" id="btn-reset-toko-utama">
              <span>Kembali ke Default</span>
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
        showToast(`Berhasil terhubung ke ${st.nama_toko || kode}! Silakan login dengan akun toko Anda.`, 'success', 4000);
        renderBannerLisensi(st);
        if (typeof onChanged === 'function') {
          onChanged(st);
        } else {
          window.location.reload();
        }
      } else {
        tampilkanLayarKunciLisensi(st, onChanged);
      }
    } catch (err) {
      showToast(err.message || 'Kode Toko tidak valid atau gagal terhubung.', 'error', 4500);
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  });

  modal.el.querySelector('#btn-reset-toko-utama')?.addEventListener('click', async () => {
    await resetKeTokoUtama();
    modal.close();
    showToast('Perangkat dikembalikan ke Mode Toko Utama (Default).', 'success', 2500);
    if (typeof onChanged === 'function') {
      onChanged(ambilStatusLisensiAktif());
    } else {
      window.location.reload();
    }
  });
}
