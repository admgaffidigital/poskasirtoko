/**
 * Konfigurasi Aplikasi POS Kasir Toko Bangunan
 * Catatan: URL Web App Google Apps Script aman di-commit karena bukan rahasia (akses dijaga oleh token sesi).
 */

export const DEFAULT_API_URL = 'https://script.google.com/macros/s/AKfycbydBAAmucD6mVuVjt8ZPB5YJSXd_Wj1R-WIa-MshGGAfQvVNXgASj_fWXiSkS55W2U45g/exec';
const DEFAULT_LICENSE_SERVER_URL = 'https://script.google.com/macros/s/AKfycbzcWMCPUNyPkN3Ik_EnW4c5HHdEzTLgMxSH234PwlQDh_02ggH8VFkMYWFIt53X2fNIJg/exec';

const TAB_ISOLATED_FLAG = 'pos_tab_isolated_mode';

function deteksiModeIsolasiTabAwal() {
  if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') return false;
  try {
    const sp = new URLSearchParams(window.location.search || '');
    let kode = String(sp.get('kode') || sp.get('toko') || '').trim().toUpperCase();
    let tabParam = String(sp.get('tab') || sp.get('demo') || '').trim().toLowerCase();
    const hash = String(window.location.hash || '');
    const idxQ = hash.indexOf('?');
    if (idxQ !== -1) {
      const spH = new URLSearchParams(hash.slice(idxQ + 1));
      if (!kode) kode = String(spH.get('kode') || spH.get('toko') || '').trim().toUpperCase();
      if (!tabParam) tabParam = String(spH.get('tab') || spH.get('demo') || '').trim().toLowerCase();
    }

    if (kode === 'DEFAULT' || kode === 'RESET') {
      sessionStorage.removeItem(TAB_ISOLATED_FLAG);
      return false;
    }

    const adalahDemoAtauTabKhusus = Boolean(
      tabParam === '1' || tabParam === 'true' ||
      kode === 'TB-AKUNDEMO' || kode.startsWith('TB-DEMO')
    );
    if (adalahDemoAtauTabKhusus) {
      sessionStorage.setItem(TAB_ISOLATED_FLAG, '1');
      return true;
    }

    // Jika URL membawa kode toko klien nyata (non-demo), keluar dari mode isolasi tab agar tersimpan permanen di localStorage
    if (kode) {
      sessionStorage.removeItem(TAB_ISOLATED_FLAG);
      return false;
    }

    return sessionStorage.getItem(TAB_ISOLATED_FLAG) === '1';
  } catch (_) {
    return false;
  }
}

let tabIsolatedMode = deteksiModeIsolasiTabAwal();

// Auto-migrasi bersih: bila sebelumnya (pra-v1.0.210) kode demo sempat tersimpan di localStorage,
// bersihkan otomatis saat membuka tab normal (tanpa ?kode=TB-AKUNDEMO) agar Toko Utama langsung pulih.
if (!tabIsolatedMode && typeof localStorage !== 'undefined') {
  try {
    const sisaKode = String(localStorage.getItem('pos_tenant_kode') || '').trim().toUpperCase();
    if (sisaKode === 'TB-AKUNDEMO' || sisaKode.startsWith('TB-DEMO')) {
      [
        'pos_tenant_kode',
        'pos_tenant_cache_v1',
        'pos_override_api_url',
        'pos_token',
        'pos_user',
        'pos_toko',
        'pos_pengaturan',
        'pos_active_cart',
        'pos_last_receipt',
        'pos_api_cache_v1',
        'pos_katalog_pdf_presets_v1'
      ].forEach((k) => localStorage.removeItem(k));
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

/**
 * Penyimpanan konteks tenant aktif:
 * - Tab Demo / Preview (`?kode=TB-AKUNDEMO` atau `?tab=1`) menggunakan `sessionStorage` per-tab
 *   sehingga bisa dibuka bersamaan di browser yang sama tanpa pernah menimpa Toko Utama.
 * - Mode normal (Toko Utama / Klien langganan permanen) menggunakan `localStorage`.
 */
export function getTenantStorage() {
  if (tabIsolatedMode && typeof sessionStorage !== 'undefined') {
    return sessionStorage;
  }
  if (typeof localStorage !== 'undefined') {
    return localStorage;
  }
  return null;
}

const tenantStoreAwal = getTenantStorage();
const LOCAL_OVERRIDE_URL = tenantStoreAwal ? tenantStoreAwal.getItem('pos_override_api_url') : null;
const LOCAL_LICENSE_URL = typeof localStorage !== 'undefined' ? localStorage.getItem('pos_license_server_url') : null;

export const CONFIG = {
  APP_NAME: 'GAFFI DIGITAL',
  APP_SHORT_NAME: 'Gaffi POS',
  VERSION: '1.0.240',
  LIVE_APP_URL: 'https://admgaffidigital-poskasirtoko.vercel.app',
  APK_DOWNLOAD_URL: 'https://admgaffidigital-poskasirtoko.vercel.app/download/poskasirtoko.apk',
  SUPPORT_WA: '6285733242474',
  // URL deployment Web App live (Toko Utama Default)
  API_URL: LOCAL_OVERRIDE_URL || DEFAULT_API_URL,
  // URL Server Master Lisensi Multi-Toko (tools/lisensi-server/Code.gs)
  LICENSE_SERVER_URL: LOCAL_LICENSE_URL || DEFAULT_LICENSE_SERVER_URL,
  API_TIMEOUT_MS: 30000,
  DEBUG: false
};

/**
 * Update URL API di runtime dan simpan di localStorage
 */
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

/**
 * Update URL Server Master Lisensi Multi-Toko di runtime
 */
export function setLicenseServerUrl(newUrl) {
  const clean = String(newUrl || '').trim();
  if (typeof localStorage !== 'undefined') {
    if (clean) {
      localStorage.setItem('pos_license_server_url', clean);
      CONFIG.LICENSE_SERVER_URL = clean;
    } else {
      localStorage.removeItem('pos_license_server_url');
      CONFIG.LICENSE_SERVER_URL = DEFAULT_LICENSE_SERVER_URL;
    }
  } else {
    CONFIG.LICENSE_SERVER_URL = clean || DEFAULT_LICENSE_SERVER_URL;
  }
}

export function getLicenseServerUrl() {
  if (typeof localStorage !== 'undefined') {
    const saved = localStorage.getItem('pos_license_server_url');
    if (saved && saved.trim()) return saved.trim();
  }
  return String(CONFIG.LICENSE_SERVER_URL || '').trim();
}
