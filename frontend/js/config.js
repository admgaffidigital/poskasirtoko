/**
 * Konfigurasi Aplikasi POS Kasir Toko Bangunan
 * Catatan: URL Web App Google Apps Script aman di-commit karena bukan rahasia (akses dijaga oleh token sesi).
 */

export const DEFAULT_API_URL = 'https://script.google.com/macros/s/AKfycbydBAAmucD6mVuVjt8ZPB5YJSXd_Wj1R-WIa-MshGGAfQvVNXgASj_fWXiSkS55W2U45g/exec';
const DEFAULT_LICENSE_SERVER_URL = 'https://script.google.com/macros/s/AKfycbzcWMCPUNyPkN3Ik_EnW4c5HHdEzTLgMxSH234PwlQDh_02ggH8VFkMYWFIt53X2fNIJg/exec';

const LOCAL_OVERRIDE_URL = typeof localStorage !== 'undefined' ? localStorage.getItem('pos_override_api_url') : null;
const LOCAL_LICENSE_URL = typeof localStorage !== 'undefined' ? localStorage.getItem('pos_license_server_url') : null;

export const CONFIG = {
  APP_NAME: 'POS Kasir Toko Bangunan',
  APP_SHORT_NAME: 'POS Toko',
  VERSION: '1.0.208',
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
  if (typeof localStorage !== 'undefined') {
    if (newUrl) {
      localStorage.setItem('pos_override_api_url', newUrl.trim());
      CONFIG.API_URL = newUrl.trim();
    } else {
      localStorage.removeItem('pos_override_api_url');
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
