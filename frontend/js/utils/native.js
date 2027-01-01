/**
 * native.js — Integrasi Fitur Native Android (Capacitor & Web/PWA APIs)
 * Meliputi: Hardware/Gesture Back Button (LIFO Berurutan + Dialog Konfirmasi Keluar),
 * Dynamic StatusBar, Haptic Feedback, dan Splash Screen
 */

import { showToast, showModal, closeTopOverlay, ICONS } from './ui.js';
import { getTenantStorage } from '../config.js';

let isBackHandlerInitialized = false;
let isExitDialogOpen = false;
let isExitingApp = false;
let navControllerRef = null;
let lastBackHandledAt = 0;
let webGuardDepth = 0;
let hasGestureArmedGuard = false;

function isNativeCapacitor() {
  return Boolean(
    typeof window !== 'undefined' &&
    window.Capacitor &&
    typeof window.Capacitor.isNativePlatform === 'function' &&
    window.Capacitor.isNativePlatform()
  );
}

/**
 * Umpan Balik Getaran Taktil (Haptic Feedback) POS
 * Menggunakan Web Vibration API yang didukung penuh di Android WebView & Chrome
 */
export const haptic = {
  /** Sentuhan ringan: klik tombol, ganti tab, navigasi (10ms) */
  light() {
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(10);
      }
    } catch (_) {}
  },

  /** Sentuhan sedang: tambah barang ke keranjang, pilih kategori (25ms) */
  medium() {
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(25);
      }
    } catch (_) {}
  },

  /** Sentuhan sukses: transaksi selesai, cetak nota, data tersimpan */
  success() {
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([15, 50, 25]);
      }
    } catch (_) {}
  },

  /** Peringatan / Stok Habis / Gagal input */
  warning() {
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([35, 45, 35]);
      }
    } catch (_) {}
  },

  /** Hapus item / Void transaksi */
  delete() {
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([20, 60]);
      }
    } catch (_) {}
  }
};

/**
 * Sinkronisasi Status Bar Android dengan Tema Aplikasi (Terang / Hangat / Gelap)
 * @param {'light'|'warm'|'dark'} [mode]
 */
export async function syncStatusBarWithTheme(mode) {
  const currentTheme = mode || document.documentElement.getAttribute('data-theme') || 'light';
  const isDark = currentTheme === 'dark';
  const bgColor = isDark ? '#0f172a' : (currentTheme === 'warm' ? '#fffdf8' : '#ffffff');

  // 1. Update HTML meta theme-color untuk browser & PWA
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', bgColor);
  }

  // 2. Update Android Native StatusBar via Capacitor Plugin jika tersedia
  try {
    const capacitor = window.Capacitor;
    if (capacitor) {
      const StatusBar = capacitor.Plugins?.StatusBar;
      if (StatusBar) {
        await StatusBar.setBackgroundColor({
          color: bgColor
        });
        // Style 'DARK' = ikon putih (untuk latar gelap); Style 'LIGHT' = ikon hitam (untuk latar terang)
        await StatusBar.setStyle({
          style: isDark ? 'DARK' : 'LIGHT'
        });
      }
    }
  } catch (err) {
    // Abaikan jika tidak di platform native
  }
}

/**
 * Menghilangkan Native Splash Screen dengan transisi halus
 */
export function hideNativeSplashScreen() {
  try {
    const capacitor = window.Capacitor;
    if (capacitor) {
      const SplashScreen = capacitor.Plugins?.SplashScreen;
      if (SplashScreen && typeof SplashScreen.hide === 'function') {
        SplashScreen.hide({ fadeOutDuration: 300 });
      }
    }
  } catch (_) {}
}

/**
 * Hitung jumlah item aktif di keranjang POS (untuk peringatan ramah saat keluar)
 */
function hitungItemKeranjangAktif() {
  const badge = document.getElementById('cart-item-count');
  if (badge) {
    const n = parseInt(badge.textContent || '0', 10);
    if (Number.isFinite(n) && n > 0) return n;
  }
  try {
    const st = getTenantStorage() || localStorage;
    const raw = st.getItem('pos_active_cart');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.length;
    }
  } catch (_) {}
  return 0;
}

/**
 * Tutup aplikasi secara bersih (APK Android / PWA / Web)
 */
function keluarDariAplikasi() {
  isExitingApp = true;
  haptic.medium();

  // 1. Jalur Native Android Bridge (MainActivity.java -> finishAndRemoveTask)
  if (window.AndroidApp && typeof window.AndroidApp.exitApp === 'function') {
    window.AndroidApp.exitApp();
    return;
  }

  // 2. Jalur Capacitor App Plugin
  const CapApp = window.Capacitor?.Plugins?.App;
  if (CapApp && typeof CapApp.exitApp === 'function') {
    CapApp.exitApp();
    return;
  }

  // 3. Jalur PWA / Browser Web
  try {
    window.close();
  } catch (_) {}
  setTimeout(() => {
    const stepsBack = Math.max(2, webGuardDepth + 1);
    try {
      window.history.go(-stepsBack);
    } catch (_) {
      window.history.back();
    }
  }, 60);
}

/**
 * Tampilkan Dialog Konfirmasi Keluar Aplikasi yang profesional
 */
export function tampilkanDialogKeluarAplikasi() {
  const existing = document.querySelector('.overlay[data-modal-id="exit-confirm"]:not(.keluar)');
  if (existing) {
    if (typeof existing._closeModal === 'function') existing._closeModal();
    return;
  }
  if (isExitDialogOpen) return;
  isExitDialogOpen = true;
  haptic.medium();

  const jmlKeranjang = hitungItemKeranjangAktif();
  const pesanUtama = jmlKeranjang > 0
    ? `Masih ada <strong>${jmlKeranjang} item</strong> di keranjang belanja yang belum diselesaikan. Apakah Anda yakin ingin menutup aplikasi?`
    : 'Apakah Anda yakin ingin menutup aplikasi <strong>GAFFI DIGITAL</strong>?';

  const modal = showModal({
    title: '',
    size: 'sm',
    isSheet: false,
    modalId: 'exit-confirm',
    onClose: () => {
      isExitDialogOpen = false;
    },
    body: `
      <div class="row" style="align-items: flex-start; gap: var(--sp-3); padding: var(--sp-1) 0;">
        <div style="width: 44px; height: 44px; border-radius: var(--radius-full); background: var(--primary-soft); color: var(--primary); display: grid; place-items: center; flex-shrink: 0;">
          ${ICONS.logout}
        </div>
        <div class="stack" style="gap: 4px; flex: 1; min-width: 0;">
          <div class="fw-bold text-base" style="color: var(--text);">Keluar dari Aplikasi?</div>
          <div class="text-sm text-muted" style="line-height: 1.5;">${pesanUtama}</div>
        </div>
      </div>
    `,
    footer: `
      <div class="row" style="width: 100%; justify-content: flex-end; gap: var(--sp-2);">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-batal-keluar-app">Batal</button>
        <button type="button" class="btn btn-danger btn-sm" id="btn-konfirmasi-keluar-app" style="font-weight: var(--fw-semibold);">Ya, Tutup Aplikasi</button>
      </div>
    `
  });

  const headerTitle = modal.el.querySelector('.dialog-title');
  if (headerTitle) headerTitle.style.display = 'none';

  modal.el.querySelector('#btn-batal-keluar-app')?.addEventListener('click', () => {
    haptic.light();
    modal.close();
  });

  modal.el.querySelector('#btn-konfirmasi-keluar-app')?.addEventListener('click', () => {
    modal.close();
    keluarDariAplikasi();
  });
}

/**
 * Tutup dropdown terbuka pada halaman utama (di luar modal) jika ada
 */
function tutupDropdownHalamanAktif() {
  const openCatPicker = document.querySelector('#page-content .cat-picker.is-open');
  if (openCatPicker) {
    openCatPicker.classList.remove('is-open');
    const panel = openCatPicker.querySelector('.cat-picker-panel');
    if (panel) panel.hidden = true;
    return true;
  }

  const openAutocomplete = Array.from(document.querySelectorAll('#page-content .autocomplete-dropdown')).find(
    (el) => el.style.display === 'block'
  );
  if (openAutocomplete) {
    openAutocomplete.style.display = 'none';
    return true;
  }

  return false;
}

/**
 * Handler terpusat tombol/gestur Kembali (LIFO Berurutan):
 * 1. Jika dialog konfirmasi keluar sudah terbuka -> tutup dialognya & tetap di aplikasi
 * 2. Tutup dropdown/modal/dialog/bottom-sheet paling atas (1 per 1 dari atas ke bawah)
 *    - Jika modal wajib (Login / Wajib Ganti PIN) -> tampilkan dialog keluar aplikasi
 * 3. Tutup Sidebar Drawer Mobile jika sedang terbuka
 * 4. Tutup dropdown terbuka di halaman utama
 * 5. Di POS Kasir Mobile tab Keranjang -> kembali ke tab Katalog
 * 6. Mundur 1 langkah pada stack navigasi terurut (bebas lompat-lompat)
 * 7. Di halaman utama (#/pos) -> tampilkan Dialog Konfirmasi Keluar Aplikasi
 */
export function tanganiTombolKembali() {
  // Cegah pemicuan ganda (misalnya dari native MainActivity & Capacitor AppPlugin sekaligus)
  const now = Date.now();
  if (now - lastBackHandledAt < 180) return;
  lastBackHandledAt = now;

  // 1. Jika dialog konfirmasi keluar sedang terbuka -> tutup saja (batal keluar)
  const exitModal = document.querySelector('.overlay[data-modal-id="exit-confirm"]:not(.keluar)');
  if (exitModal) {
    haptic.light();
    if (typeof exitModal._closeModal === 'function') exitModal._closeModal();
    return;
  }

  // 2. Tutup lapisan overlay paling atas secara berurutan (LIFO)
  const overlayStatus = closeTopOverlay();
  if (overlayStatus === 'closed_dropdown' || overlayStatus === 'closed_modal') {
    haptic.light();
    return;
  }
  if (overlayStatus === 'mandatory') {
    tampilkanDialogKeluarAplikasi();
    return;
  }

  // 3. Tutup Sidebar Drawer Mobile jika terbuka
  const sidebarEl = document.getElementById('sidebar');
  if (sidebarEl && sidebarEl.classList.contains('is-mobile-open')) {
    sidebarEl.classList.remove('is-mobile-open');
    document.getElementById('sidebar-backdrop')?.classList.remove('is-visible');
    haptic.light();
    return;
  }

  // 3.5. Jika mode "Tandai & Pilih" (Multi-Select) sedang aktif -> keluar dari mode pilih dulu
  if (typeof window !== 'undefined' && typeof window.__posCancelSelectMode === 'function') {
    const cancelled = window.__posCancelSelectMode();
    if (cancelled) {
      haptic.light();
      return;
    }
  }

  // 4. Tutup dropdown yang sedang terbuka di halaman aktif
  if (tutupDropdownHalamanAktif()) {
    haptic.light();
    return;
  }

  // 5. Di POS Kasir Mobile, jika sedang di tampilan Keranjang -> kembali ke Katalog
  const posWrapper = document.getElementById('pos-wrapper');
  if (posWrapper && posWrapper.getAttribute('data-mobile-view') === 'cart') {
    const btnBackToCatalog = document.getElementById('btn-back-to-catalog');
    if (btnBackToCatalog) {
      haptic.light();
      btnBackToCatalog.click();
      return;
    }
  }

  // 6. Mundur 1 langkah secara berurutan sesuai stack navigasi (bebas lompat-lompat)
  if (navControllerRef && typeof navControllerRef.canGoBack === 'function' && navControllerRef.canGoBack()) {
    haptic.light();
    navControllerRef.goBack();
    return;
  }

  const hash = (window.location.hash || '#/pos').split('?')[0];
  if (hash !== '#/pos' && hash !== '#' && hash !== '') {
    haptic.light();
    if (navControllerRef && typeof navControllerRef.goToRoot === 'function') {
      navControllerRef.goToRoot();
    } else {
      window.location.hash = '#/pos';
    }
    return;
  }

  // 7. Sudah di halaman utama (#/pos) -> tampilkan Dialog Konfirmasi Keluar Aplikasi
  tampilkanDialogKeluarAplikasi();
}

/**
 * Inisialisasi Handler Tombol Fisik / Gestur Back Android (APK Capacitor + PWA + Mobile Web)
 * @param {Object} [navController] Pengendali stack navigasi dari App
 */
export function setupHardwareBackButton(navController = null) {
  if (navController) {
    navControllerRef = navController;
  }
  if (typeof window !== 'undefined') {
    // Ekspos handler global agar MainActivity.java dapat memanggilnya langsung dari OnBackPressedDispatcher
    window.__posHandleNativeBack = tanganiTombolKembali;
  }
  if (isBackHandlerInitialized) return;
  isBackHandlerInitialized = true;

  // Peringatan standar browser jika pengguna menutup tab saat masih ada item belum dibayar di keranjang
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', (e) => {
      if (isExitingApp) return;
      if (hitungItemKeranjangAktif() > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }

  // Jalur 1: Native Android APK (MainActivity.java OnBackPressedDispatcher + Capacitor App Plugin fallback)
  if (isNativeCapacitor() || (typeof window !== 'undefined' && window.AndroidApp)) {
    try {
      const App = window.Capacitor?.Plugins?.App;
      if (App && typeof App.addListener === 'function') {
        App.addListener('backButton', () => {
          tanganiTombolKembali();
        });
      }
    } catch (err) {
      console.warn('Gagal menginisialisasi listener backButton Capacitor:', err);
    }
    return;
  }

  // Jalur 2: Web Browser & PWA (Android Chrome / Standalone) dengan History Sentinel anti-skip
  // Chrome Android menerapkan History Manipulation Intervention yang melewati pushState tanpa interaksi user.
  // Oleh karena itu sentinel diperkuat di dalam gestur nyata (pointerdown/touchstart/keydown) agar popstate 100% terpanggil.
  if (typeof window !== 'undefined' && window.history && typeof window.history.pushState === 'function') {
    const getActivePath = () => (
      (navControllerRef && typeof navControllerRef.getCurrentPath === 'function')
        ? navControllerRef.getCurrentPath()
        : (window.location.hash || '#/pos')
    );

    const armBackGuard = (fromUserGesture = false) => {
      if (isExitingApp) return;
      const curPath = getActivePath();
      const state = window.history.state;
      const sudahGuard = Boolean(state && state.__posBackGuard);
      const sudahGestureGuard = Boolean(sudahGuard && state.gesture === true);

      try {
        if (fromUserGesture) {
          if (!hasGestureArmedGuard || !sudahGestureGuard) {
            window.history.pushState({ __posBackGuard: true, gesture: true, path: curPath }, '', curPath);
            hasGestureArmedGuard = true;
            webGuardDepth = Math.min(webGuardDepth + 1, 3);
          }
        } else if (!sudahGuard) {
          window.history.pushState({ __posBackGuard: true, gesture: false, path: curPath }, '', curPath);
          webGuardDepth = Math.min(webGuardDepth + 1, 3);
        }
      } catch (_) {}
    };

    // Pasang guard sentinel awal saat aplikasi siap (untuk browser non-intervention)
    armBackGuard(false);

    // Perkuat sentinel di dalam gestur pengguna nyata (wajib agar Chrome Android & PWA tidak melompati dialog keluar)
    const armOnGesture = () => {
      if (!hasGestureArmedGuard && !isExitingApp) {
        armBackGuard(true);
      }
    };
    window.addEventListener('pointerdown', armOnGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', armOnGesture, { capture: true, passive: true });
    window.addEventListener('keydown', armOnGesture, { capture: true, passive: true });

    window.addEventListener('popstate', () => {
      if (isExitingApp) return;
      hasGestureArmedGuard = false;
      webGuardDepth = Math.max(0, webGuardDepth - 1);
      // Pasang ulang guard agar tekanan Back berikutnya tetap tertangkap berurutan
      armBackGuard(false);
      tanganiTombolKembali();
    });
  }
}

/**
 * Konversi string UTF-8 atau binary Uint8Array/ArrayBuffer ke Base64 aman
 * (termasuk karakter Unicode/Rupiah/BOM dan file Excel .xlsx biner)
 */
function teksKeBase64(isi) {
  let bytes;
  if (isi instanceof Uint8Array) {
    bytes = isi;
  } else if (isi instanceof ArrayBuffer) {
    bytes = new Uint8Array(isi);
  } else if (ArrayBuffer.isView(isi)) {
    bytes = new Uint8Array(isi.buffer, isi.byteOffset, isi.byteLength);
  } else {
    bytes = new TextEncoder().encode(String(isi ?? ''));
  }
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

/**
 * Buka tautan eksternal (WhatsApp, Play Store, Browser) secara aman di Android APK maupun Web/PWA.
 * Di Android APK, memakai Intent native agar tidak menimpa WebView atau diblokir popup blocker.
 * @param {string} url
 */
export function bukaTautanEksternal(url) {
  if (!url) return false;
  try {
    if (typeof window !== 'undefined' && window.AndroidApp && typeof window.AndroidApp.openExternalUrl === 'function') {
      return Boolean(window.AndroidApp.openExternalUrl(String(url)));
    }
  } catch (_) {}
  try {
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Cetak / Simpan PDF dokumen HTML secara universal:
 * - Android APK: memanggil Android PrintManager native (`window.AndroidApp.printHtml`) -> langsung bisa Print / Save as PDF.
 * - Web / PWA: mencetak via iframe tersembunyi (anti popup blocker).
 * @param {string} htmlDoc Dokumen HTML lengkap (<!DOCTYPE html>...)
 * @param {string} [jobName='Dokumen Toko']
 * @returns {boolean} true jika ditangani native Android PrintManager, false jika memakai iframe web
 */
export function cetakHtmlPintar(htmlDoc, jobName = 'Dokumen Toko') {
  try {
    if (typeof window !== 'undefined' && window.AndroidApp && typeof window.AndroidApp.printHtml === 'function') {
      const ok = window.AndroidApp.printHtml(String(htmlDoc || ''), String(jobName || 'Dokumen Toko'));
      if (ok) return true;
    }
  } catch (err) {
    console.warn('Native Android printHtml gagal, fallback iframe:', err);
  }
  return false;
}

/**
 * Unduh / Ekspor file teks (CSV, Excel XML .xls, Backup JSON) secara universal:
 * - Android APK: simpan ke folder Downloads/POSKasirToko & buka dialog Bagikan/Buka native Android.
 * - Web / PWA: Blob + anchor download + URL.revokeObjectURL bersih tanpa memory leak.
 * @param {string} namaFile
 * @param {string} konten
 * @param {string} [mime='text/plain;charset=utf-8']
 */
export function unduhFilePintar(namaFile, konten, mime = 'text/plain;charset=utf-8') {
  try {
    if (typeof window !== 'undefined' && window.AndroidApp && typeof window.AndroidApp.saveAndShareFile === 'function') {
      const b64 = teksKeBase64(konten);
      const hasil = window.AndroidApp.saveAndShareFile(String(namaFile || 'export.txt'), String(mime || 'application/octet-stream'), b64);
      if (typeof hasil === 'string' && hasil.startsWith('OK')) {
        showToast(
          hasil === 'OK_DOWNLOADS'
            ? `File "${namaFile}" tersimpan di Downloads/POSKasirToko & siap dibagikan.`
            : `File "${namaFile}" siap disimpan / dibagikan.`,
          'success',
          3500
        );
        return true;
      }
    }
  } catch (err) {
    console.warn('Native Android saveAndShareFile gagal, fallback web blob:', err);
  }

  const blob = new Blob([konten], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = namaFile;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    if (a.parentElement) a.remove();
    URL.revokeObjectURL(url);
  }, 600);
  return true;
}


