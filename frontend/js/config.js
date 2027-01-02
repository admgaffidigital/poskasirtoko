/**
 * Konfigurasi Aplikasi GAFFI POS Digital — Multi-Tenant SaaS (Supabase)
 * Seluruh toko (Basic Gratis, Trial Pro 3 Bulan, Bisnis Pro) berjalan seragam
 * pada 1 domain & 1 APK universal melalui Supabase Edge Functions.
 */

export const SUPABASE_URL = 'https://dibvlnoutezzusdjspxx.supabase.co';
export const SUPABASE_FUNCTIONS_URL = `${SUPABASE_URL}/functions/v1`;
export const DEFAULT_API_URL = `${SUPABASE_FUNCTIONS_URL}/api`;
const DEFAULT_LICENSE_SERVER_URL = `${SUPABASE_FUNCTIONS_URL}/api`;

const TAB_ISOLATED_FLAG = 'pos_tab_isolated_mode';

function deteksiModeIsolasiTabAwal() {
  if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') return false;
  try {
    const sp = new URLSearchParams(window.location.search || '');
    let tabParam = String(sp.get('tab') || '').trim().toLowerCase();
    const hash = String(window.location.hash || '');
    const idxQ = hash.indexOf('?');
    if (idxQ !== -1 && !tabParam) {
      const spH = new URLSearchParams(hash.slice(idxQ + 1));
      tabParam = String(spH.get('tab') || '').trim().toLowerCase();
    }
    if (tabParam === '1' || tabParam === 'true') {
      sessionStorage.setItem(TAB_ISOLATED_FLAG, '1');
      return true;
    }
    if (tabParam === '0' || tabParam === 'false') {
      sessionStorage.removeItem(TAB_ISOLATED_FLAG);
      return false;
    }
    return sessionStorage.getItem(TAB_ISOLATED_FLAG) === '1';
  } catch (_) {
    return false;
  }
}

let tabIsolatedMode = deteksiModeIsolasiTabAwal();

// Auto-bersih override URL Google Apps Script lama agar seluruh perangkat otomatis memakai backend Supabase SaaS
if (typeof localStorage !== 'undefined') {
  try {
    const oldOverride = String(localStorage.getItem('pos_override_api_url') || '').trim();
    if (oldOverride && oldOverride.includes('script.google.com')) {
      localStorage.removeItem('pos_override_api_url');
      localStorage.removeItem('pos_token');
      localStorage.removeItem('pos_user');
      localStorage.removeItem('pos_api_cache_v1');
    }
    const oldLicUrl = String(localStorage.getItem('pos_license_server_url') || '').trim();
    if (oldLicUrl && oldLicUrl.includes('script.google.com')) {
      localStorage.removeItem('pos_license_server_url');
    }
  } catch (_) { }
}

export function isTabIsolatedMode() {
  return tabIsolatedMode;
}

export function setTabIsolatedMode(aktif) {
  tabIsolatedMode = Boolean(aktif);
  if (typeof sessionStorage !== 'undefined') {
    try {
      if (tabIsolatedMode) sessionStorage.setItem(TAB_ISOLATED_FLAG, '1');
      else sessionStorage.removeItem(TAB_ISOLATED_FLAG);
    } catch (_) { }
  }
}

export function getTenantStorage() {
  if (tabIsolatedMode && typeof sessionStorage !== 'undefined') {
    return sessionStorage;
  }
  if (typeof localStorage !== 'undefined') {
    return localStorage;
  }
  return null;
}

function safeStorageGet(storageObj, key) {
  try {
    return storageObj ? storageObj.getItem(key) : null;
  } catch (_) {
    return null;
  }
}

const tenantStoreAwal = getTenantStorage();
const LOCAL_OVERRIDE_URL = safeStorageGet(tenantStoreAwal, 'pos_override_api_url');
const LOCAL_LICENSE_URL = typeof localStorage !== 'undefined' ? safeStorageGet(localStorage, 'pos_license_server_url') : null;

export const CONFIG = {
  APP_NAME: 'GAFFI DIGITAL POS',
  APP_SHORT_NAME: 'GAFFI DIGITAL POS',
  VERSION: '2.4.52',
  SAAS_MODE: true,
  COMPANY_NAME: 'PUTRI UTAMA TEKNIK',
  FOUNDER_NAME: 'Novan Restu Utomo',
  FOUNDER_ROLE: 'CEO / Founder Aplikasi GAFFI DIGITAL POS',
  OFFICE_ADDRESS: 'Jl. Pakem RT 005 RW 003, Ds. Banyuanyar, Kec. Gurah, Kab. Kediri, Jawa Timur, Indonesia',
  WEBSITE_DOMAIN: 'www.gaffidigitalpos.com',
  HARGA_PRO_NORMAL: 150000,
  HARGA_PRO_BULANAN: 99000,
  TRIAL_OFFLINE_HARI: 90,
  SUPABASE_URL,
  SUPABASE_FUNCTIONS_URL,
  LIVE_APP_URL: 'https://www.gaffidigitalpos.com',
  APK_DOWNLOAD_URL: 'https://www.gaffidigitalpos.com/download/poskasirtoko.apk',
  SUPPORT_WA: '6285733242474',
  API_URL: LOCAL_OVERRIDE_URL || DEFAULT_API_URL,
  LICENSE_SERVER_URL: LOCAL_LICENSE_URL || DEFAULT_LICENSE_SERVER_URL,
  API_TIMEOUT_MS: 30000,
  DEBUG: false
};

export function setApiUrl(newUrl) {
  const st = getTenantStorage();
  if (st) {
    if (newUrl) {
      st.setItem('pos_override_api_url', newUrl.trim());
      CONFIG.API_URL = newUrl.trim();
    } else {
      st.removeItem('pos_override_api_url');
      CONFIG.API_URL = DEFAULT_API_URL;
    }
  } else if (newUrl) {
    CONFIG.API_URL = newUrl.trim();
  }
}

export function setLicenseServerUrl(newUrl) {
  const clean = String(newUrl || '').trim();
  if (typeof localStorage !== 'undefined') {
    try {
      if (clean) {
        localStorage.setItem('pos_license_server_url', clean);
      } else {
        localStorage.removeItem('pos_license_server_url');
      }
    } catch (_) { }
  }
  CONFIG.LICENSE_SERVER_URL = clean || DEFAULT_LICENSE_SERVER_URL;
}

export function getLicenseServerUrl() {
  if (typeof localStorage !== 'undefined') {
    const saved = safeStorageGet(localStorage, 'pos_license_server_url');
    if (saved && saved.trim()) return saved.trim();
  }
  return String(CONFIG.LICENSE_SERVER_URL || DEFAULT_LICENSE_SERVER_URL).trim();
}
