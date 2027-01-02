/**
 * app.js — Router & Shell Aplikasi POS Kasir Toko Bangunan
 * Vanilla JS (ES Modules) tanpa build step
 */

import { CONFIG, setApiUrl } from './config.js';
import { ROUTES, cariRute } from './routes.js';
import { apiCall, invalidateApiCache, seedApiCache, seedBootstrapBundle, getBootstrapKnownSync, hydrateApiCacheFromIdb, markOperationalCacheSoftStale, forceNextApiCallsFresh, hasFreshApiCache, getApiCacheStats, ambilSemuaProdukLokalAktif } from './api.js';
import { store } from './state.js';
import {
  ICONS,
  showToast,
  showModal,
  showConfirm,
  initTheme,
  bukaModalTemaWarna,
  ACCENT_PALETTES,
  THEME_MODES,
  FONT_SIZE_PRESETS,
  getThemeConfig,
  applyThemeConfig,
  setCloudThemeSyncHandler,
  jadwalkanSinkronTemaCloud,
  setThemeMode,
  setAccentColor,
  setFontSizePreset,
  getDensityMode,
  setDensityMode,
  toggleDensityMode
} from './utils/ui.js';
import { $, $$, renderSkeleton, renderEmpty, renderError } from './utils/dom.js';
import { escapeHtml, aktifkanAutoFormatRupiahGlobal } from './utils/format.js';

// Core Auth & Native Utilities (dibutuhkan segera saat boot)
import { pastikanLogin, konfirmasiLogout, tampilkanModalLogin, tampilkanDialogWajibGantiPin, tutupModalAuth } from './modules/auth.js';
import { haptic, syncStatusBarWithTheme, hideNativeSplashScreen, setupHardwareBackButton, tampilkanDialogKeluarAplikasi, bukaTautanEksternal } from './utils/native.js';
import { jumlahAntreanOffline, bukaModalAntreanOffline, inisialisasiAutoSyncAntreanOffline, sinkronkanAntreanOffline } from './utils/offline-queue.js';
import {
  PRO_ONLY_ROUTES,
  apakahRuteProTerkunci,
  simpanTenantAktifDariLogin,
  bukaModalUpgradePro,
  inisialisasiLisensiStartup,
  ambilKodeTokoAktif,
  ambilStatusLisensiAktif,
  renderBannerLisensi,
  hapusBannerLisensi,
  tampilkanLayarKunciLisensi,
  cekUlangLisensiLatarBelakang
} from './utils/lisensi.js';

// Lazy-Loader per Rute (Code Splitting Native ES Modules — memangkas >600 KB JS saat boot awal)
const ROUTE_MODULE_LOADERS = {
  pos: () => import('./modules/pos.js').then((m) => m.renderPosModule),
  dashboard: () => import('./modules/laporan.js').then((m) => m.renderLaporanModule),
  kategori: () => import('./modules/kategori.js').then((m) => m.renderKategoriModule),
  produk: () => import('./modules/produk.js').then((m) => m.renderProdukModule),
  supplier: () => import('./modules/supplier.js').then((m) => m.renderSupplierModule),
  pembelian: () => import('./modules/pembelian.js').then((m) => m.renderPembelianModule),
  gudang: () => import('./modules/gudang.js').then((m) => m.renderGudangModule),
  'kartu-stok': () => import('./modules/kartu-stok.js').then((m) => m.renderKartuStokModule),
  opname: () => import('./modules/opname.js').then((m) => m.renderOpnameModule),
  'hutang-piutang': () => import('./modules/hutang-piutang.js').then((m) => m.renderHutangPiutangModule),
  retur: () => import('./modules/retur.js').then((m) => m.renderReturModule),
  biaya: () => import('./modules/biaya.js').then((m) => m.renderBiayaModule),
  pelanggan: () => import('./modules/pelanggan.js').then((m) => m.renderPelangganModule),
  loyalti: () => import('./modules/loyalti.js').then((m) => m.renderLoyaltiModule),
  pricetag: () => import('./modules/pricetag.js').then((m) => m.renderPriceTagModule),
  pengaturan: () => import('./modules/pengaturan.js').then((m) => m.renderPengaturanModule),
  users: () => import('./modules/users.js').then((m) => m.renderUsersModule),
  pegawai: () => import('./modules/pegawai.js').then((m) => m.renderPegawaiModule),
  addon: () => import('./modules/addon.js').then((m) => m.renderAddonModule),
  tentang: () => import('./modules/tentang.js').then((m) => m.renderTentangModule),
  'lisensi-admin': () => import('./modules/lisensi-admin.js').then((m) => m.renderLisensiAdminModule)
};

const loadedRouteModules = new Map();
const pendingRouteLoads = new Map();

function loadRouteModule(routeId) {
  if (loadedRouteModules.has(routeId)) {
    return Promise.resolve(loadedRouteModules.get(routeId));
  }
  if (pendingRouteLoads.has(routeId)) {
    return pendingRouteLoads.get(routeId);
  }
  const loader = ROUTE_MODULE_LOADERS[routeId];
  if (!loader) return Promise.resolve(null);
  const p = loader()
    .then((fn) => {
      loadedRouteModules.set(routeId, fn);
      return fn;
    })
    .finally(() => {
      pendingRouteLoads.delete(routeId);
    });
  pendingRouteLoads.set(routeId, p);
  return p;
}

function preloadRouteModule(routeId) {
  if (!routeId || !ROUTE_MODULE_LOADERS[routeId] || loadedRouteModules.has(routeId) || pendingRouteLoads.has(routeId)) {
    return;
  }
  loadRouteModule(routeId).catch(() => { });
}

let cachedPrinterModalFn = null;
async function bukaKoneksiPrinterLazy() {
  if (!cachedPrinterModalFn) {
    const mod = await import('./utils/printer.js');
    cachedPrinterModalFn = mod.tampilkanModalKoneksiPrinter;
  }
  return cachedPrinterModalFn();
}

class App {
  constructor() {
    this.currentRoute = null;
    this._activeCleanup = null;
    this._renderSeq = 0;
    this._navStack = ['#/pos'];
    this._isPoppingNav = false;
    this._lastBootstrapAt = 0;
    this._bootstrapPromise = null;
  }

  async init() {
    // Bersihkan parameter cache-buster sementara (_upd) pasca-OTA update tanpa menghapus ?kode= atau #hash
    try {
      const curUrl = new URL(window.location.href);
      if (curUrl.searchParams.has('_upd')) {
        curUrl.searchParams.delete('_upd');
        const cleanSearch = curUrl.searchParams.toString();
        const cleanHref = `${curUrl.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${curUrl.hash || ''}`;
        window.history.replaceState(null, '', cleanHref);
      }
    } catch (_) { }
    // Verifikasi hasil OTA update sebelumnya (jika ada): bandingkan versi yang termuat dengan target
    let verifikasiUpdate = null;
    try {
      const tgt = String(sessionStorage.getItem('pos_update_target') || '').trim();
      const dari = String(sessionStorage.getItem('pos_update_from') || '').trim();
      sessionStorage.removeItem('pos_update_target');
      sessionStorage.removeItem('pos_update_from');
      if (tgt || dari) {
        window.__posJustUpdatedAt = Date.now();
        verifikasiUpdate = { tgt, dari };
      }
    } catch (_) { }
    initTheme();
    aktifkanAutoFormatRupiahGlobal();
    syncStatusBarWithTheme();
    setCloudThemeSyncHandler(async (temaPayload) => {
      if (!store.get('token')) return { synced: false };
      const res = await apiCall('pengaturan.simpanTema', temaPayload);
      const saved = res?.tampilan_tema || { ...temaPayload, updatedAt: new Date().toISOString() };
      const cfgLama = store.get('pengaturan') || {};
      store.set('pengaturan', { ...cfgLama, tampilan_tema: saved });
      return { synced: true, tampilan_tema: saved };
    });
    this.renderShell();
    // Pulihkan status sidebar collapsed pilihan user dari localStorage (Mode Accurate POS)
    try {
      if (localStorage.getItem('pos_sidebar_collapsed') === 'true') {
        $('.app')?.classList.add('sidebar-collapsed');
      }
    } catch (_) { }
    this.updateBrandUI();
    this.bindGlobalEvents();
    if (verifikasiUpdate) {
      setTimeout(() => {
        const verSekarang = String(CONFIG.VERSION || '0.0.0');
        const target = verifikasiUpdate.tgt || '';
        const berhasil = target
          ? this.bandingkanVersiSemver(verSekarang, target) >= 0
          : this.bandingkanVersiSemver(verSekarang, verifikasiUpdate.dari || '0.0.0') > 0;
        if (berhasil) {
          showToast(`Aplikasi berhasil diperbarui ke v${verSekarang}!`, 'success', 3500);
        } else {
          showToast(`Pembaruan belum termuat (masih v${verSekarang}). Tutup aplikasi dari daftar aplikasi terbaru lalu buka lagi, atau ketuk "Periksa Pembaruan" sekali lagi.`, 'warning', 7000);
        }
      }, 1200);
    }
    this.setupNavHoverPrefetch();
    this.setupMultiDeviceAutoSync();
    this.prewarmEdgeFunctions(['api-pos', 'api-master']);
    // Verifikasi lisensi / Kode Toko multi-tenant (Mode Default = Toko Utama 0ms tanpa gangguan)
    const statusLisensi = await inisialisasiLisensiStartup();
    const hashAwal = String(window.location.hash || '').split('?')[0];
    if (statusLisensi && !statusLisensi.diizinkan && hashAwal !== '#/lisensi-admin') {
      hideNativeSplashScreen();
      this.registerServiceWorker();
      tampilkanLayarKunciLisensi(statusLisensi, () => window.location.reload());
      return;
    }
    if (statusLisensi && statusLisensi.diizinkan) {
      renderBannerLisensi(statusLisensi);
    }
    // Hidrasi cache persisten IndexedDB sebelum rute pertama dirender (timeout aman maks 160ms)
    await hydrateApiCacheFromIdb(160);
    this.initRouter();
    setupHardwareBackButton(this.getBackNavController());
    window.__posNavigate = (path) => this.goTo(path);
    this.registerServiceWorker();
    this.pasangPelindungErrorGlobal();
    hideNativeSplashScreen();
    window.bukaKoneksiPrinter = bukaKoneksiPrinterLazy;
    inisialisasiAutoSyncAntreanOffline();
    this.perbaruiBadgeAntreanOffline();
    window.addEventListener('pos-offline-queue-changed', () => this.perbaruiBadgeAntreanOffline());

    // Tangani sesi kedaluwarsa (token 6 jam habis) secara elegan di tengah aktivitas tanpa menghapus keranjang
    this._handlingAuthExpired = false;
    window.addEventListener('pos-auth-expired', (ev) => {
      if (this._handlingAuthExpired || !store.get('token')) return;
      this._handlingAuthExpired = true;
      store.clearUserSession();
      this.updateUserUI(null);
      tutupModalAuth();
      showToast(ev?.detail?.message || 'Sesi login telah berakhir. Silakan masuk kembali.', 'warning', 4500);
      const rutePublik = ['sistem', 'desainsistem', 'lisensi-admin'];
      if (this.currentRoute && !rutePublik.includes(this.currentRoute.id)) {
        pastikanLogin((u) => {
          this._handlingAuthExpired = false;
          this.jalankanBootstrap({ skipCache: true }).catch(() => { });
          this.cekIzinDanRender(this.currentRoute, u);
        });
      } else {
        this._handlingAuthExpired = false;
      }
    });

    // Pantau perubahan identitas toko, pengaturan, & status paket tenant secara reaktif
    store.subscribe('toko', (toko) => this.updateBrandUI(toko));
    store.subscribe('pengaturan', () => this.updateBrandUI());
    store.subscribe('tenant', () => this.renderSidebar());

    // Tangani penolakan fitur Paket Pro & penonaktifan toko dari backend SaaS (tidak spam popup)
    this._lastAutoPlanPromptAt = 0;
    window.addEventListener('pos-plan-required', (ev) => {
      const msg = ev?.detail?.message || 'Fitur ini termasuk dalam Paket Bisnis Pro / Toko Prioritas (Promo Rp 99.000/bulan).';
      const now = Date.now();
      const cooldownMs = 5 * 60 * 1000; // Maksimal 1x auto-popup per 5 menit agar tidak mengganggu
      if (ev?.detail?.code === 'PLAN_LIMIT_REACHED' && (now - this._lastAutoPlanPromptAt) >= cooldownMs) {
        this._lastAutoPlanPromptAt = now;
        bukaModalUpgradePro(msg, ev?.detail);
      } else {
        showToast(msg, 'warning', 4500);
      }
    });
    window.addEventListener('pos-tenant-inactive', (ev) => {
      store.clearUserSession();
      this.updateUserUI(null);
      hapusBannerLisensi();
      tutupModalAuth();
      const det = ev?.detail || {};
      tampilkanLayarKunciLisensi({
        mode: 'tenant',
        kode_toko: det.detail?.kode_toko || ambilKodeTokoAktif() || 'NONAKTIF',
        nama_toko: store.getNamaToko ? store.getNamaToko() : '',
        fase: det.detail?.status === 'suspended' ? 'suspend' : 'nonaktif',
        diizinkan: false,
        pesan: det.message || 'Akun toko dinonaktifkan oleh Admin Developer. Data Anda tetap aman.'
      }, () => window.location.reload());
    });

    // Sinkronkan status koneksi online/offline pada badge net-pill
    const pill = $('#net-pill');
    if (pill) {
      if (navigator.onLine) {
        pill.classList.remove('is-offline');
      } else {
        pill.classList.add('is-offline');
      }
    }

    // Verifikasi sesi & sinkronkan paket operasional inti dalam 1 request gabungan (sistem.bootstrap)
    const token = store.get('token');
    if (token) {
      this.jalankanBootstrap({ skipCache: false })
        .then((res) => {
          if (!res || !res.user) return;
          if (res.user.wajib_ganti_pin) {
            tampilkanDialogWajibGantiPin(token, (u) => {
              this.cekIzinDanRender(this.currentRoute, u);
            });
          }
        })
        .catch((err) => {
          const code = String(err?.code || '').toUpperCase();
          const isAuthErr = code === 'AUTH_INVALID' || code === 'AUTH_REQUIRED' || code === 'TOKEN_EXPIRED' || code === 'UNAUTHORIZED';
          if (!isAuthErr) {
            // Jangan logout kasir saat perangkat offline / sinyal lemah / timeout!
            const cachedUser = store.get('user');
            if (cachedUser) {
              this.updateUserUI(cachedUser);
              this.updateBrandUI();
            }
            return;
          }
          store.clearUserSession();
          this.updateUserUI(null);
          tutupModalAuth();
          const rutePublik = ['sistem', 'desainsistem', 'lisensi-admin'];
          if (this.currentRoute && !rutePublik.includes(this.currentRoute.id)) {
            this._handlingAuthExpired = true;
            pastikanLogin((u) => {
              this._handlingAuthExpired = false;
              this.jalankanBootstrap({ skipCache: true }).catch(() => { });
              this.cekIzinDanRender(this.currentRoute, u);
            });
          } else {
            this._handlingAuthExpired = false;
          }
        });
    } else {
      this.updateUserUI(null);
      if (ambilKodeTokoAktif()) {
        this.muatPengaturanToko();
      }
    }
  }

  /**
   * Pemuatan awal 1-shot gabungan (sistem.bootstrap) dengan fallback aman ke auth.me
   * Langsung menyemai cache IndexedDB & indeks katalog lokal (0ms search) dalam 1 kali request GAS.
   */
  async jalankanBootstrap({ skipCache = false } = {}) {
    if (!store.get('token')) return null;
    if (this._bootstrapPromise && !skipCache) return this._bootstrapPromise;

    const run = (async () => {
      let res = null;
      try {
        const knownSync = getBootstrapKnownSync();
        const bootPayload = knownSync ? { known_sync: knownSync } : {};
        res = await apiCall('sistem.bootstrap', bootPayload, { skipCache });
      } catch (err) {
        const code = String(err?.code || '').toUpperCase();
        if (code === 'AUTH_INVALID' || code === 'AUTH_REQUIRED' || code === 'TOKEN_EXPIRED' || code === 'UNAUTHORIZED') {
          throw err;
        }
        // Fallback aman bila server GAS belum terdeploy dengan endpoint sistem.bootstrap
        res = await apiCall('auth.me', {}, { skipCache });
      }

      if (res && res.user) {
        this._lastBootstrapAt = Date.now();
        store.set('user', res.user);
        if (res.tenant) {
          simpanTenantAktifDariLogin(res.tenant);
        }
        if (res.pengaturan) {
          store.set('pengaturan', res.pengaturan);
          seedApiCache('pengaturan.get', {}, { pengaturan: res.pengaturan });
          if (res.pengaturan.tampilan_tema && res.pengaturan.tampilan_tema.updatedAt) {
            const applied = applyThemeConfig(res.pengaturan.tampilan_tema);
            syncStatusBarWithTheme(applied.theme);
          }
        }
        if (res.toko) store.setToko(res.toko);
        if (res.produk_aktif || res.kategori || res.pelanggan || res.produk_unchanged || res.pelanggan_unchanged || res.sync_ver) {
          seedBootstrapBundle(res);
        }
        this.updateUserUI(res.user);
        this.renderSidebar();
        this.updateBrandUI();
        this.hangatkanCacheLatarBelakang();
        try {
          window.dispatchEvent(new CustomEvent('pos-bootstrap-ready', { detail: res }));
        } catch (_) { }
      }
      return res;
    })();

    this._bootstrapPromise = run;
    try {
      return await run;
    } finally {
      if (this._bootstrapPromise === run) this._bootstrapPromise = null;
    }
  }

  /**
   * Smart Multi-Device Auto-Sync:
   * Saat Owner/Kasir kembali membuka tab browser/APK (atau saat koneksi internet pulih),
   * otomatis menyegarkan data lintas perangkat secara senyap (jeda minimal 60 detik, tidak mengganggu form/modal/keranjang).
   */
  setupMultiDeviceAutoSync() {
    const RUTE_AUTO_REFRESH = new Set([
      'dashboard', 'laporan', 'biaya', 'hutang-piutang', 'gudang', 'pelanggan', 'loyalti', 'pegawai'
    ]);

    const jalankanSyncHalus = async (paksaSetelahPulih = false) => {
      if (!store.get('token') || !navigator.onLine) return;
      if (this._isSyncing || this._bootstrapPromise) return;
      const selisihMs = Date.now() - (this._lastBootstrapAt || 0);
      if (!paksaSetelahPulih && selisihMs < 60000) return;

      // Re-verifikasi lisensi klien berkala (maks 1× per 30 menit, atau langsung saat sinyal pulih)
      const stLisBaru = await cekUlangLisensiLatarBelakang(paksaSetelahPulih ? 60000 : 30 * 60 * 1000);
      if (stLisBaru && !stLisBaru.diizinkan) return;

      markOperationalCacheSoftStale();
      try {
        await this.jalankanBootstrap({ skipCache: true });
      } catch (_) {
        return;
      }

      // Untuk layar pantau/laporan (bukan POS yang sudah ditangani event pos-bootstrap-ready),
      // segarkan tampilan hanya jika TIDAK ada modal terbuka & pengguna TIDAK sedang mengetik di input
      const ruteAktif = this.currentRoute;
      if (!ruteAktif || !RUTE_AUTO_REFRESH.has(ruteAktif.id)) return;
      if (document.querySelector('.overlay')) return;
      const elFokus = document.activeElement;
      const tagFokus = elFokus ? String(elFokus.tagName || '').toUpperCase() : '';
      if (tagFokus === 'INPUT' || tagFokus === 'TEXTAREA' || tagFokus === 'SELECT') return;

      this.renderPage(ruteAktif);
    };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        jalankanSyncHalus(false);
      }
    });

    window.addEventListener('focus', () => {
      jalankanSyncHalus(false);
    });

    window.addEventListener('online', () => {
      // Beri jeda 2,2 detik agar antrean transaksi offline selesai dikirim dulu sebelum menarik kondisi terbaru
      setTimeout(() => { jalankanSyncHalus(true); }, 2200);
    });
  }

  async muatPengaturanToko() {
    try {
      const res = await apiCall('pengaturan.get', {});
      if (res && res.pengaturan) {
        store.set('pengaturan', res.pengaturan);
        if (res.pengaturan.tampilan_tema && res.pengaturan.tampilan_tema.updatedAt) {
          const applied = applyThemeConfig(res.pengaturan.tampilan_tema);
          syncStatusBarWithTheme(applied.theme);
        }
        store.setToko({
          nama: res.pengaturan.toko_nama,
          alamat: res.pengaturan.toko_alamat,
          hp: res.pengaturan.toko_hp,
          logo: res.pengaturan.toko_logo_url || '',
          nota_footer: res.pengaturan.nota_footer
        });
        this.updateBrandUI();
      }
    } catch (e) {
      // Jika offline atau belum login, gunakan identitas dari cache lokal
    }
  }

  /**
   * Prefetch modul JS saat kursor hover/sentuh menu navigasi (150-300ms sebelum klik selesai)
   */
  setupNavHoverPrefetch() {
    const onIntent = (e) => {
      const link = e.target && typeof e.target.closest === 'function'
        ? e.target.closest('a[href^="#/"], [data-route]')
        : null;
      if (!link) return;
      const href = link.getAttribute('href') || '';
      const routeId = link.getAttribute('data-route') || href.replace(/^#\/?/, '').split('?')[0];
      if (routeId) preloadRouteModule(routeId);
    };
    document.addEventListener('pointerenter', onIntent, true);
    document.addEventListener('touchstart', onIntent, { passive: true, capture: true });
  }

  /**
   * Pre-warm Supabase Edge Functions di latar belakang (non-blocking, maks 1x per 4 menit)
   * Menghilangkan cold-start 2-3 detik sebelum kasir selesai ketik PIN atau klik Bayar!
   */
  prewarmEdgeFunctions(fnNames = ['api-pos', 'api-master']) {
    if (!navigator.onLine) return;
    const base = String(CONFIG.SUPABASE_FUNCTIONS_URL || '').replace(/\/+$/, '');
    if (!base) return;
    const now = Date.now();
    fnNames.forEach((fn) => {
      try {
        const key = `pos_warm_${fn}`;
        const last = Number(sessionStorage.getItem(key) || 0);
        if (now - last < 240000) return;
        sessionStorage.setItem(key, String(now));
        fetch(`${base}/${fn}`, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: '{"action":"sistem.ping","token":"","payload":{}}',
          keepalive: true
        }).catch(() => { });
      } catch (_) { }
    });
  }

  /**
   * Pemanasan cache paralel di latar belakang saat CPU idle
   * Supabase PostgreSQL melayani baca paralel instan (~120ms total) tanpa perlu jeda throttle lama.
   */
  hangatkanCacheLatarBelakang() {
    if (this._warmupRunning) return;
    const user = store.get('user');
    const isOwnerOrAdmin = user && (user.role === 'owner' || user.role === 'admin');
    const isProTenant = store.isPro ? store.isPro() : true;
    const queue = [
      { action: 'kategori.list', payload: {} },
      { action: 'pelanggan.list', payload: { cari: '', tipe: '', level: '', aktif_saja: false, limit: 100 } },
      { action: 'penjualan.pending.list', payload: {} }
    ];
    if (isOwnerOrAdmin && isProTenant) {
      queue.push({ action: 'supplier.list', payload: { aktif_saja: true, limit: 100 } });
    }

    const runStep = async () => {
      if (!store.get('token') || !navigator.onLine) {
        this._warmupRunning = false;
        return;
      }
      this._warmupRunning = true;
      if (isOwnerOrAdmin && isProTenant) {
        this.prewarmEdgeFunctions(['api-inventory']);
      }
      // Prefetch modul JS yang paling sering diakses berikutnya agar pindah halaman 0ms instan
      const modulPrioritas = isOwnerOrAdmin
        ? ['pos', 'produk', 'dashboard', 'pembelian', 'gudang', 'hutang-piutang', 'pelanggan']
        : ['pos', 'produk', 'pelanggan'];
      modulPrioritas.forEach((rid, idx) => {
        if (idx < 3) preloadRouteModule(rid);
        else setTimeout(() => {
          if (store.get('token')) preloadRouteModule(rid);
        }, idx * 90);
      });

      const pendingCalls = queue
        .filter((item) => !hasFreshApiCache(item.action, item.payload))
        .map((item) => apiCall(item.action, item.payload).catch(() => null));
      if (pendingCalls.length > 0) {
        await Promise.allSettled(pendingCalls);
      }
      this._warmupRunning = false;
    };

    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(() => { runStep(); }, { timeout: 1400 });
    } else {
      setTimeout(() => { runStep(); }, 450);
    }
  }

  updateBrandUI(toko) {
    const t = toko || store.get('toko') || {};
    const peng = store.get('pengaturan') || {};
    const nama = (t.nama || peng.toko_nama || 'POS Toko').trim();
    const logoUrl = String(t.logo || peng.toko_logo_url || '').trim();
    // Subtitle ringkas & proporsional untuk header brand navigasi aplikasi (bukan alamat jalan yang panjang)
    const sub = (nama && nama !== 'POS Toko') ? 'GAFFI DIGITAL' : 'Mitra Kasir Toko Bangunan';

    const elNama = $('#brand-nama-toko');
    if (elNama) {
      elNama.textContent = nama;
      elNama.title = nama;
    }

    const elSub = $('#brand-sub-toko');
    if (elSub) {
      elSub.textContent = sub;
      elSub.title = sub;
    }

    // Sinkronkan Logo Toko Kustom (atau Logo Wajib Aplikasi GAFFI DIGITAL POS) pada Sidebar & Topbar
    const renderLogoInto = (el) => {
      if (!el) return;
      if (logoUrl) {
        el.innerHTML = `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(nama)}" style="width: 100%; height: 100%; object-fit: contain; border-radius: inherit; display: block;">`;
        el.style.background = 'var(--surface)';
        el.style.padding = '3px';
        el.style.border = '1px solid var(--border)';
      } else {
        el.innerHTML = `<img src="/assets/icon-192.png" alt="GAFFI DIGITAL POS" style="width: 100%; height: 100%; object-fit: contain; border-radius: inherit; display: block;">`;
        el.style.background = 'transparent';
        el.style.padding = '0';
        el.style.border = 'none';
      }
    };
    renderLogoInto($('#brand-logo-sidebar'));
    renderLogoInto($('.topbar-logo .brand-logo'));
    renderLogoInto($('#brand-logo-lainnya'));

    // Perbarui judul tab/browser secara dinamis
    if (this.currentRoute && this.currentRoute.title) {
      document.title = `${this.currentRoute.title} | ${nama}`;
    } else {
      document.title = `${nama} - Gaffi Digital`;
    }
  }

  /**
   * Fitur Sinkronisasi Data Global (Reload / Refresh Aplikasi)
   * Menyinkronkan identitas toko, pengaturan dinamis, sesi user, dan me-render ulang modul aktif
   */
  async sinkronkanDataGlobal() {
    if (this._isSyncing) return;
    this._isSyncing = true;

    const setSpinning = (aktif) => {
      ['#btn-sync-top', '#btn-sync-tile', '#btn-sync-sistem'].forEach((sel) => {
        const el = $(sel);
        if (el) el.classList.toggle('is-spinning', aktif);
      });
    };

    setSpinning(true);

    haptic.medium();
    showToast('Menyinkronkan data dari server...', 'info', 2000);

    try {
      if (!navigator.onLine) {
        showToast('Sedang mode offline. Memuat data dari cache lokal...', 'warning', 3000);
        if (this.currentRoute) await this.renderPage(this.currentRoute);
        return;
      }

      // Kosongkan cache API in-memory & paksa pemanggilan berikutnya mengambil data segar dari server
      invalidateApiCache();
      forceNextApiCallsFresh(3500);

      // 1. Periksa pembaruan Service Worker PWA di latar belakang
      if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
        navigator.serviceWorker.getRegistration().then((reg) => reg?.update()).catch(() => { });
      }

      // 2. Jalankan sinkronisasi 1-shot sistem.bootstrap DAN render ulang halaman aktif secara PARALEL
      const token = store.get('token');
      const syncSessionPromise = token
        ? this.jalankanBootstrap({ skipCache: true }).catch(() => this.muatPengaturanToko())
        : this.muatPengaturanToko();

      // Render ulang halaman aktif bersamaan dengan sinkronisasi sesi
      const renderPromise = this.currentRoute
        ? Promise.resolve(this.renderPage(this.currentRoute))
        : Promise.resolve();

      // Pastikan tombol yang baru di-render ulang (seperti #btn-sync-tile / #btn-sync-sistem) tetap berputar
      setSpinning(true);

      await Promise.all([renderPromise, syncSessionPromise]);
      this.hangatkanCacheLatarBelakang();

      haptic.success();
      showToast('Sinkronisasi data berhasil! Data terbaru telah dimuat.', 'success', 2500);
    } catch (err) {
      console.error('Gagal sinkronisasi data global:', err);
      showToast('Gagal sinkronisasi: ' + (err.message || 'Koneksi terganggu'), 'error', 3500);
    } finally {
      this._isSyncing = false;
      setSpinning(false);
    }
  }

  bandingkanVersiSemver(a, b) {
    const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    const len = Math.max(pa.length, pb.length, 3);
    for (let i = 0; i < len; i++) {
      const va = pa[i] || 0;
      const vb = pb[i] || 0;
      if (va > vb) return 1;
      if (va < vb) return -1;
    }
    return 0;
  }

  tungguServiceWorkerSiap(reg, timeoutMs = 15000) {
    return new Promise((resolve) => {
      if (!reg) return resolve(null);
      if (reg.waiting) return resolve(reg.waiting);

      let selesai = false;
      const finish = (worker) => {
        if (selesai) return;
        selesai = true;
        clearTimeout(timer);
        resolve(worker || null);
      };

      const pantauWorker = (worker) => {
        if (!worker) return;
        if (worker.state === 'installed') {
          finish(worker);
          return;
        }
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed') {
            finish(worker);
          } else if (worker.state === 'redundant') {
            finish(null);
          }
        });
      };

      const timer = setTimeout(() => {
        finish(reg.waiting || window.swWaitingWorker || null);
      }, timeoutMs);

      if (reg.installing) {
        pantauWorker(reg.installing);
      } else {
        reg.addEventListener('updatefound', () => {
          pantauWorker(reg.installing);
        }, { once: true });
      }
    });
  }

  async periksaPembaruanAplikasi({ silent = false } = {}) {
    if (!navigator.onLine) {
      if (!silent) {
        showToast('Perangkat sedang offline. Hubungkan ke internet untuk memeriksa pembaruan.', 'warning');
      }
      return { hasUpdate: false, offline: true };
    }

    const currentVer = CONFIG.VERSION || '0.0.0';
    const isLocalhostOrigin = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    const isNativeApp = Boolean(
      (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) ||
      window.AndroidApp
    );
    const isLegacyLocalhostApk = isNativeApp && isLocalhostOrigin;
    const baseLiveUrl = (CONFIG.LIVE_APP_URL || 'https://www.gaffidigitalpos.com').replace(/\/+$/, '');
    const versionEndpoint = isLocalhostOrigin
      ? `${baseLiveUrl}/version.json?t=${Date.now()}`
      : `/version.json?t=${Date.now()}`;

    let remoteInfo = null;
    try {
      const res = await fetch(versionEndpoint, { cache: 'no-store', mode: 'cors' });
      if (res && res.ok) {
        remoteInfo = await res.json();
      }
    } catch (_) {
      // Abaikan jika gagal fetch version.json, tetap lanjut cek Service Worker lokal
    }

    const remoteVer = remoteInfo && remoteInfo.version ? String(remoteInfo.version).trim() : '';
    const isNewerRemote = Boolean(remoteVer && this.bandingkanVersiSemver(remoteVer, currentVer) > 0);
    const localNativeBuild = (window.AndroidApp && typeof window.AndroidApp.getNativeBuild === 'function')
      ? Number(window.AndroidApp.getNativeBuild() || 0)
      : (isNativeApp ? 1 : 0);
    const remoteNativeBuild = Number(remoteInfo?.nativeBuild || 0);
    const needsNativeApk = Boolean(
      isLegacyLocalhostApk ||
      (isNativeApp && remoteNativeBuild > 0 && localNativeBuild > 0 && remoteNativeBuild > localNativeBuild)
    );

    // Worker Service Worker baru HANYA dianggap "pembaruan" bila sudah ada SW aktif yang mengontrol halaman ini
    // DAN halaman tidak baru saja selesai OTA (30 detik). Tanpa guard ini, SW yang baru dipasang pasca-update
    // (state `installed` sesaat sebelum aktif) salah terbaca sebagai "update baru" sehingga banner update muncul terus.
    const adaKontrolerAktif = Boolean('serviceWorker' in navigator && navigator.serviceWorker.controller);
    const barusDiperbarui = Boolean(window.__posJustUpdatedAt && (Date.now() - window.__posJustUpdatedAt) < 30000);
    const bolehPakaiSw = adaKontrolerAktif && !barusDiperbarui;
    const swMenungguValid = (window.swWaitingWorker && window.swWaitingWorker.state === 'installed') ? window.swWaitingWorker : null;
    let readyWorker = bolehPakaiSw ? swMenungguValid : null;
    if (!isLegacyLocalhostApk && 'serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
      try {
        const reg = (await navigator.serviceWorker.getRegistration()) || window.swRegistration;
        if (reg) {
          await reg.update();
          if (reg.waiting && bolehPakaiSw) {
            readyWorker = reg.waiting;
          } else if (bolehPakaiSw && (reg.installing || isNewerRemote)) {
            // Tunggu singkat hingga SW selesai mengunduh aset baru (maks 3.5 detik agar tombol update cepat muncul)
            const waited = await this.tungguServiceWorkerSiap(reg, isNewerRemote ? 3500 : 2500);
            if (waited) readyWorker = waited;
          }
        }
      } catch (err) {
        if (!silent && !isNewerRemote) {
          throw err;
        }
      }
    }

    if (readyWorker) {
      window.swWaitingWorker = readyWorker;
    }

    const hasUpdate = Boolean(isNewerRemote || readyWorker || needsNativeApk);
    window.appHasUpdate = hasUpdate;
    if (remoteVer) window.appLatestVersion = remoteVer;
    window.appNeedsNativeApk = needsNativeApk;
    window.appApkUrl = (remoteInfo && remoteInfo.apkUrl) || CONFIG.APK_DOWNLOAD_URL;

    this.segarkanBannerUpdate();

    if (hasUpdate) {
      const labelVer = remoteVer ? `v${remoteVer}` : 'versi terbaru';
      if (window.appNeedsNativeApk) {
        showToast(`Pembaruan APK Android (${labelVer}) tersedia! Ketuk "Unduh & Perbarui APK" untuk memperbarui langsung.`, 'warning', 4500);
      } else {
        showToast(`Pembaruan ${labelVer} siap diterapkan! Ketuk tombol "Perbarui & Restart Aplikasi".`, 'warning', 4500);
      }
    } else if (!silent) {
      showToast(`Aplikasi Anda sudah menggunakan versi paling baru (v${CONFIG.VERSION || '2.4.6'})!`, 'success');
    }

    return { hasUpdate, remoteVer, needsNativeApk: window.appNeedsNativeApk };
  }

  registerServiceWorker() {
    if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then((registration) => {
        window.swRegistration = registration;

        // Cek update segera saat registrasi berhasil
        registration.update().catch(() => { });

        // Cek jika sudah ada worker baru yang menunggu (abaikan pemasangan perdana tanpa SW lama sebagai pengontrol)
        if (registration.waiting && navigator.serviceWorker.controller) {
          window.swWaitingWorker = registration.waiting;
          window.appHasUpdate = true;
          this.segarkanBannerUpdate();
        }

        // Pantau jika ada worker baru yang sedang diinstal
        registration.onupdatefound = () => {
          const installingWorker = registration.installing;
          if (!installingWorker) return;
          installingWorker.onstatechange = () => {
            if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
              window.swWaitingWorker = installingWorker;
              window.appHasUpdate = true;
              showToast('Pembaruan aplikasi tersedia! Ketuk tombol "Perbarui & Restart" untuk menerapkan.', 'warning');
              this.segarkanBannerUpdate();
            }
          };
        };

        // Cek version.json secara senyap 3.5 detik setelah boot (non-blocking) agar notifikasi update muncul otomatis
        setTimeout(() => {
          if (navigator.onLine) {
            this.periksaPembaruanAplikasi({ silent: true }).catch(() => { });
          }
        }, 3500);

        // Cek pembaruan dengan jeda minimal 60 detik agar visibilitychange + focus tidak memicu spam
        let lastSwCheck = Date.now();
        const cekUpdateThrottled = () => {
          const now = Date.now();
          if (now - lastSwCheck < 60000) return;
          lastSwCheck = now;
          registration.update().catch(() => { });
        };
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') cekUpdateThrottled();
        });
        window.addEventListener('focus', cekUpdateThrottled);

        // Cek pembaruan berkala otomatis setiap 5 menit
        setInterval(() => {
          lastSwCheck = Date.now();
          registration.update().catch(() => { });
        }, 5 * 60 * 1000);
      }).catch((err) => {
        console.warn('Registrasi Service Worker gagal:', err);
      });

      // Deteksi jika service worker controller berubah (reload aman: tunda jika ada modal/form aktif atau proses update manual)
      let refreshing = false;
      let hadController = Boolean(navigator.serviceWorker.controller);
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        // Klaim pertama kali oleh SW yang baru dipasang (mis. pasca-OTA) tidak perlu memuat ulang halaman lagi
        if (!hadController) {
          hadController = true;
          return;
        }
        if (refreshing || window.__posManualUpdating) return;
        const adaModalAktif = Boolean(document.querySelector('.overlay:not(.keluar)'));
        if (adaModalAktif && !window.__posUserRequestedUpdate) {
          window.appHasUpdate = true;
          this.segarkanBannerUpdate();
          return;
        }
        refreshing = true;
        window.location.reload();
      });
    }
  }

  isAppInstalled() {
    const isCapacitor = !!(
      (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) ||
      window.AndroidApp
    );
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    return isCapacitor || isStandalone;
  }

  pasangPelindungErrorGlobal() {
    if (this._errorGuardAttached || typeof window === 'undefined') return;
    this._errorGuardAttached = true;

    const tanganiChunkStale = (pesan) => {
      const msg = String(pesan || '').toLowerCase();
      const isChunkErr = (
        msg.includes('failed to fetch dynamically imported module') ||
        msg.includes('importing a module script failed') ||
        msg.includes('error loading dynamically imported module')
      );
      if (!isChunkErr || !navigator.onLine) return false;
      try {
        const lastReload = Number(sessionStorage.getItem('pos_chunk_reload_at') || 0);
        if (Date.now() - lastReload < 20000) return false;
        sessionStorage.setItem('pos_chunk_reload_at', String(Date.now()));
      } catch (_) { }
      showToast('Versi baru terdeteksi — memuat ulang halaman secara otomatis...', 'info', 2500);
      setTimeout(() => window.location.reload(), 650);
      return true;
    };

    window.addEventListener('unhandledrejection', (ev) => {
      const reason = ev?.reason;
      const msg = reason?.message || String(reason || '');
      if (tanganiChunkStale(msg)) {
        ev.preventDefault();
      }
    });

    window.addEventListener('error', (ev) => {
      const msg = ev?.message || ev?.error?.message || '';
      tanganiChunkStale(msg);
    });
  }

  async terapkanPembaruanSekarang(triggerBtn = null) {
    if (!navigator.onLine) {
      showToast('Tidak ada koneksi internet. Hubungkan ke internet terlebih dahulu untuk memperbarui aplikasi.', 'warning');
      return;
    }

    if (window.appNeedsNativeApk) {
      const apkBase = window.appApkUrl || CONFIG.APK_DOWNLOAD_URL;
      const sep = apkBase.includes('?') ? '&' : '?';
      const targetUrl = `${apkBase}${sep}v=${encodeURIComponent(window.appLatestVersion || CONFIG.VERSION || '')}&t=${Date.now()}`;
      showToast('Membuka unduhan APK terbaru...', 'info');
      bukaTautanEksternal(targetUrl);
      return;
    }

    if (triggerBtn) triggerBtn.disabled = true;
    window.__posManualUpdating = true;
    window.__posUserRequestedUpdate = true;
    showToast('Menerapkan pembaruan aplikasi & memuat ulang...', 'info');
    // Tandai target versi agar setelah reload aplikasi memverifikasi hasil update (sukses / gagal termuat)
    try {
      sessionStorage.setItem('pos_update_target', String(window.appLatestVersion || ''));
      sessionStorage.setItem('pos_update_from', String(CONFIG.VERSION || ''));
    } catch (_) { }
    try {
      // 1. Hapus seluruh cache aset statis lama; PERTAHANKAN pos-kasir-images-v1 agar foto produk tetap 0ms!
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => k !== 'pos-kasir-images-v1')
            .map((k) => caches.delete(k))
        );
      }

      // 2. Lepas seluruh registrasi Service Worker lama agar tidak mengintersep reload dengan aset versi sebelumnya.
      //    Saat halaman termuat segar dari server, registerServiceWorker() otomatis mendaftarkan SW versi terbaru.
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
        window.swRegistration = null;
        window.swWaitingWorker = null;
      }

      // 3. Bersihkan disk HTTP cache Android WebView agar file HTML/JS/CSS baru 100% langsung dimuat dari server
      if (window.AndroidApp && typeof window.AndroidApp.clearWebCache === 'function') {
        window.AndroidApp.clearWebCache();
      }
    } catch (e) {
      console.warn('Gagal bersihkan cache update:', e);
    }

    // 4. Beri jeda singkat agar UI thread WebView menyelesaikan clearCache(true), lalu navigasi cache-busted
    setTimeout(() => {
      try {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set('_upd', String(Date.now()));
        window.location.replace(nextUrl.toString());
      } catch (_) {
        window.location.reload();
      }
    }, 450);
  }

  segarkanBannerUpdate() {
    const banner = document.getElementById('banner-app-install-update');
    if (banner) {
      const isDetailed = banner.getAttribute('data-detailed') === 'true';
      banner.outerHTML = this.renderBannerAppHtml(isDetailed);
      this.pasangEventBanner(document.getElementById('banner-app-install-update'));
    }

    // Tampilkan tombol pil pembaruan cepat di Topbar agar terlihat dari halaman mana pun
    const topUpdateBtn = document.getElementById('btn-topbar-update');
    const topUpdateLbl = document.getElementById('lbl-topbar-update');
    if (topUpdateBtn) {
      const hasUpdate = Boolean(window.appHasUpdate);
      topUpdateBtn.style.display = hasUpdate ? 'inline-flex' : 'none';
      if (topUpdateLbl) {
        topUpdateLbl.textContent = window.appLatestVersion ? `v${window.appLatestVersion}` : 'Update';
      }
    }
  }

  renderBannerAppHtml(isDetailed = false) {
    const isInstalled = this.isAppInstalled();
    const hasUpdate = !!window.appHasUpdate;

    if (!isInstalled) {
      // KONDISI 1: Belum Diinstal (Dibuka lewat Web Browser biasa)
      return `
        <div id="banner-app-install-update" data-detailed="${isDetailed}" class="card card-body stack" style="background: var(--surface); border: 1px solid var(--border); border-left: 4px solid var(--primary);">
          <div class="row-between" style="flex-wrap: wrap; gap: var(--sp-3); align-items: center;">
            <div class="row" style="gap: var(--sp-3); align-items: center;">
              <div style="background: var(--primary); color: #fff; width: 44px; height: 44px; border-radius: var(--radius-xl); display: grid; place-items: center; flex-shrink: 0; box-shadow: 0 4px 10px rgba(var(--primary-rgb), 0.3);">
                ${ICONS.store}
              </div>
              <div>
                <div class="fw-bold" style="font-size: var(--fs-md);">Pasang Aplikasi Android (APK & PWA)</div>
                <div class="text-xs text-muted">Jalankan GAFFI DIGITAL layar penuh layaknya aplikasi native di smartphone Anda</div>
              </div>
            </div>
            <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
              <a href="./download/poskasirtoko.apk?v=${encodeURIComponent(CONFIG.VERSION || '')}" download="poskasirtoko.apk" class="btn btn-primary btn-sm" style="border-radius: var(--radius-full); text-decoration: none; font-weight: var(--fw-semibold); display: inline-flex; align-items: center; gap: 6px;">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>
                <span>Unduh File APK (.apk)</span>
              </a>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-pasang-pwa" style="border-radius: var(--radius-full); display: inline-flex; align-items: center; gap: 6px;">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><line x1="12" x2="12.01" y1="18" y2="18"/></svg>
                <span>Pasang via Chrome (PWA)</span>
              </button>
            </div>
          </div>

          ${isDetailed ? `
            <div style="background: var(--surface-2); padding: var(--sp-3); border-radius: var(--radius-md); font-size: var(--fs-xs); line-height: 1.6; border: 1px solid var(--border); margin-top: var(--sp-2);">
              <div class="fw-bold text-sm text-primary" style="margin-bottom: 4px;">Pilihan 1: Unduh & Pasang File APK Android (Paling Mudah & Pasti Berhasil)</div>
              1. Ketuk tombol <strong>"Unduh File APK (.apk)"</strong> di atas untuk mengunduh <code>poskasirtoko.apk</code>.<br>
              2. Buka file hasil unduhan di HP Android Anda.<br>
              3. Jika muncul konfirmasi keamanan, aktifkan/izinkan <em>"Pasang aplikasi dari sumber ini"</em> (fitur standar Android untuk APK direct download di luar Play Store).<br>
              4. Aplikasi akan langsung terpasang sebagai aplikasi Android native dengan performa optimal.<br>
              <div class="divider" style="margin: var(--sp-2) 0;"></div>
              <div class="fw-bold text-sm text-primary" style="margin-bottom: 4px;">Pilihan 2: Pasang PWA di Google Chrome HP</div>
              1. Buka Chrome di HP Anda &gt; ketuk ikon <strong>titik tiga (⋮)</strong> di pojok kanan atas.<br>
              2. Pilih menu <strong>"Tambahkan ke Layar Utama"</strong> (<em>Add to Home screen</em>) atau <strong>"Instal aplikasi"</strong>.<br>
              3. Ikon Gaffi POS akan muncul di beranda HP Anda dan berjalan fullscreen tanpa bar URL browser.
            </div>
          ` : ''}
        </div>
      `;
    }

    // KONDISI 2: Sudah Terpasang sebagai Aplikasi Native (Capacitor / PWA Standalone)
    if (hasUpdate) {
      // Kasus A: Ada Pembaruan Siap Diterapkan!
      const latestVerText = window.appLatestVersion ? `v${escapeHtml(window.appLatestVersion)}` : 'Baru';
      const needsNativeApk = !!window.appNeedsNativeApk;
      return `
        <div id="banner-app-install-update" data-detailed="${isDetailed}" class="card card-body stack" style="background: var(--primary-soft); border: 1px solid var(--primary); border-left: 4px solid var(--primary);">
          <div class="row-between" style="flex-wrap: wrap; gap: var(--sp-3); align-items: center;">
            <div class="row" style="gap: var(--sp-3); align-items: center;">
              <div style="background: var(--primary); color: #fff; width: 44px; height: 44px; border-radius: var(--radius-xl); display: grid; place-items: center; flex-shrink: 0; box-shadow: 0 4px 10px rgba(var(--primary-rgb), 0.35);">
                ${ICONS.store}
              </div>
              <div>
                <div class="row" style="gap: 6px; align-items: center;">
                  <span class="fw-bold" style="font-size: var(--fs-md);">Pembaruan Sistem ${latestVerText} Tersedia!</span>
                  <span class="badge badge-warning badge-sm">${needsNativeApk ? 'Update APK' : 'Update Siap'}</span>
                </div>
                <div class="text-xs text-muted" style="margin-top: 2px;">${needsNativeApk
          ? 'Pembaruan inti Android tersedia (Auto-Update OTA aktif setelah pasang versi ini). Unduh & pasang langsung menimpa tanpa hapus data.'
          : 'Versi terbaru siap diterapkan langsung di dalam aplikasi tanpa perlu unduh atau instal ulang APK.'
        }</div>
              </div>
            </div>
            <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
              ${needsNativeApk ? `
                <button type="button" class="btn btn-primary btn-sm" id="btn-inapp-download-apk" style="border-radius: var(--radius-full); font-weight: var(--fw-semibold); display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 2px 8px rgba(var(--primary-rgb), 0.35);">
                  ${ICONS.download}
                  <span>Unduh & Perbarui APK</span>
                </button>
              ` : `
                <button type="button" class="btn btn-primary btn-sm" id="btn-inapp-update-restart" style="border-radius: var(--radius-full); font-weight: var(--fw-semibold); display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 2px 8px rgba(var(--primary-rgb), 0.35);">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 2v6h-6M3 12a9 9 0 0 1 15-6.7L21 8M3 22v-6h6M21 12a9 9 0 0 1-15 6.7L3 16"/></svg>
                  <span>Perbarui & Restart Aplikasi</span>
                </button>
              `}
            </div>
          </div>
        </div>
      `;
    }

    // Kasus B: Aplikasi Up-To-Date & Terpasang Aktif
    return `
      <div id="banner-app-install-update" data-detailed="${isDetailed}" class="card card-body stack" style="background: var(--surface); border: 1px solid var(--border); border-left: 4px solid var(--green-500);">
        <div class="row-between" style="flex-wrap: wrap; gap: var(--sp-3); align-items: center;">
          <div class="row" style="gap: var(--sp-3); align-items: center;">
            <div style="background: var(--surface-3); color: var(--primary); width: 44px; height: 44px; border-radius: var(--radius-xl); display: grid; place-items: center; flex-shrink: 0; border: 1px solid var(--border);">
              ${ICONS.store}
            </div>
            <div>
              <div class="row" style="gap: 6px; align-items: center;">
                <span class="fw-bold" style="font-size: var(--fs-md);">GAFFI DIGITAL POS (Aplikasi Terpasang)</span>
                <span class="badge badge-success badge-sm badge-dot">Aktif</span>
              </div>
              <div class="text-xs text-muted" style="margin-top: 2px;">Versi v${CONFIG.VERSION || '2.4.58'} • Auto-Update OTA & Mode Offline Aktif</div>
            </div>
          </div>
          <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-inapp-check-update" style="border-radius: var(--radius-full); font-weight: var(--fw-medium); display: inline-flex; align-items: center; gap: 6px;">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8M21 3v5h-5"/></svg>
              <span>Periksa Pembaruan</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  pasangEventBanner(bannerContainer) {
    if (!bannerContainer) return;

    // Pasang via Chrome PWA
    bannerContainer.querySelector('#btn-pasang-pwa')?.addEventListener('click', () => {
      if (window.deferredPrompt) {
        window.deferredPrompt.prompt();
        window.deferredPrompt.userChoice.then((choiceResult) => {
          if (choiceResult.outcome === 'accepted') {
            showToast('Aplikasi berhasil dipasang di layar utama!', 'success');
          }
          window.deferredPrompt = null;
        });
      } else {
        showToast('Untuk memasang PWA: Buka menu titik tiga (⋮) di Chrome & pilih "Tambahkan ke Layar Utama".', 'info');
      }
    });

    // Periksa Pembaruan (Live version.json + Service Worker wait-for-install)
    bannerContainer.querySelector('#btn-inapp-check-update')?.addEventListener('click', async () => {
      const btn = bannerContainer.querySelector('#btn-inapp-check-update');
      if (btn) btn.disabled = true;
      showToast('Memeriksa ketersediaan pembaruan terbaru...', 'info');

      try {
        await this.periksaPembaruanAplikasi({ silent: false });
      } catch (err) {
        showToast('Gagal memeriksa pembaruan: ' + (err?.message || 'Koneksi terganggu'), 'error');
      } finally {
        const curBtn = document.getElementById('btn-inapp-check-update');
        if (curBtn) curBtn.disabled = false;
      }
    });

    // Unduh & Perbarui APK Native (hanya bila pembaruan inti Android dibutuhkan)
    bannerContainer.querySelector('#btn-inapp-download-apk')?.addEventListener('click', () => {
      this.terapkanPembaruanSekarang();
    });

    // Perbarui & Restart (OTA langsung di dalam APK & PWA, tetap menjaga cache foto produk)
    bannerContainer.querySelector('#btn-inapp-update-restart')?.addEventListener('click', async () => {
      const btn = bannerContainer.querySelector('#btn-inapp-update-restart');
      await this.terapkanPembaruanSekarang(btn);
    });
  }

  renderShell() {
    const appEl = $('#app');
    if (!appEl) return;

    appEl.innerHTML = `
      <div class="app">
        <!-- Backdrop Mobile Sidebar Drawer -->
        <div class="sidebar-backdrop" id="sidebar-backdrop"></div>
        <div class="sidebar-rail-tooltip" id="sidebar-rail-tooltip" role="tooltip" aria-hidden="true"></div>

        <!-- Sidebar Desktop / Tablet Rail -->
        <aside class="sidebar" id="sidebar">
          <div class="sidebar-brand">
            <div class="brand-logo" id="brand-logo-sidebar" style="cursor: pointer; background: transparent; padding: 0; border: none;" title="Perkecil / Perluas Menu (Mode Accurate POS)"><img src="/assets/icon-192.png" alt="GAFFI DIGITAL POS" style="width: 100%; height: 100%; object-fit: contain; border-radius: inherit; display: block;"></div>
            <div class="brand-text">
              <span id="brand-nama-toko" title="${escapeHtml(store.getNamaToko ? store.getNamaToko() : 'POS Toko')}">${escapeHtml(store.getNamaToko ? store.getNamaToko() : 'POS Toko')}</span>
              <small id="brand-sub-toko">GAFFI DIGITAL</small>
            </div>
            <button type="button" class="sidebar-toggle-btn" id="btn-toggle-sidebar" title="Perkecil Menu (Mode Ikon Accurate POS)" aria-label="Buka Tutup Side Menu">
              <span class="sidebar-toggle-icon">${ICONS.chevronLeft}</span>
            </button>
          </div>

          <nav class="sidebar-nav" id="sidebar-nav">
            <!-- Nav links akan di-render dinamis -->
          </nav>

          <div class="sidebar-footer">
            <button type="button" class="btn btn-sm btn-icon" id="btn-theme-sidebar" title="Tema, Warna & Ukuran Huruf" aria-label="Tema, Warna & Ukuran Huruf">
              ${ICONS.palette}
            </button>
            <button type="button" class="btn btn-sm btn-ghost grow text-xs" id="btn-user-sidebar" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              Masuk
            </button>
          </div>
        </aside>

        <!-- Main Content Area -->
        <div class="main">
          <!-- Top Bar -->
          <header class="topbar">
            <button type="button" class="btn btn-ghost btn-icon btn-sm btn-sidebar-toggle-top" id="btn-toggle-sidebar-top" title="Buka / Tutup Menu Samping" aria-label="Toggle Side Menu">
              ${ICONS.menu}
            </button>
            <div class="topbar-logo">
              <div class="brand-logo" style="background: transparent; padding: 0; border: none;"><img src="/assets/icon-192.png" alt="GAFFI DIGITAL POS" style="width: 100%; height: 100%; object-fit: contain; border-radius: inherit; display: block;"></div>
            </div>
            <div class="topbar-title-wrap">
              <span class="topbar-crumb" id="topbar-crumb"></span>
              <span class="topbar-crumb-sep" aria-hidden="true">/</span>
              <h1 class="topbar-title" id="topbar-title">POS Kasir</h1>
            </div>

            <div class="topbar-actions">
              <span class="badge badge-warning net-pill ${typeof navigator !== 'undefined' && navigator.onLine ? '' : 'is-offline'}" id="net-pill">Offline</span>

              <!-- Badge Antrean Transaksi Offline (muncul otomatis saat ada transaksi menunggu sinkron) -->
              <button type="button" class="btn btn-xs btn-warning" id="btn-offline-queue-top" style="display: none; align-items: center; gap: 4px; border-radius: var(--radius-full);" title="Antrean Transaksi Offline Menunggu Sinkronisasi">
                ${ICONS.cloud}
                <span id="lbl-offline-queue-top">0</span>
              </button>

              <!-- Pil Notifikasi Pembaruan OTA Instan (muncul otomatis di semua halaman saat versi baru siap) -->
              <button type="button" class="btn btn-xs btn-primary" id="btn-topbar-update" style="display: none; align-items: center; gap: 4px; border-radius: var(--radius-full);" title="Versi terbaru tersedia! Ketuk untuk memperbarui langsung">
                ${ICONS.sparkles}
                <span id="lbl-topbar-update">Update</span>
              </button>

              <!-- Quick Command Palette (Ctrl+K) -->
              <button type="button" class="btn-cmd-trigger" id="btn-cmd-palette" title="Lompat Cepat Menu & Aksi (Ctrl+K)" aria-label="Cari Cepat Menu">
                ${ICONS.search}
                <span class="btn-cmd-label">Menu</span>
                <kbd class="btn-cmd-kbd">Ctrl+K</kbd>
              </button>

              <!-- Pusat Notifikasi Pintar (Stok Kritis, Piutang/Hutang Tempo, Offline) -->
              <button type="button" class="btn-notif-trigger" id="btn-notif-top" title="Notifikasi & Peringatan Operasional" aria-label="Notifikasi Operasional" aria-haspopup="true" aria-expanded="false" aria-controls="notif-popover">
                ${ICONS.bell}
                <span class="notif-count-badge" id="notif-count-badge">0</span>
              </button>

              <!-- Quick Appearance Popover (1-Klik: Tema, Kerapatan, & Ukuran Huruf) -->
              <div class="appearance-popover-wrap">
                <button type="button" class="btn-appearance-trigger" id="btn-appearance-top" title="Tampilan Cepat: Tema, Kerapatan & Ukuran Huruf" aria-haspopup="true" aria-expanded="false" aria-controls="appearance-popover">
                  ${ICONS.density}
                  <span class="btn-appearance-label" id="lbl-density-top">${getDensityMode() === 'compact' ? 'Rapat' : 'Nyaman'}</span>
                </button>
              </div>

              <!-- Tombol Sinkronisasi Data Cepat di Topbar -->
              <button type="button" class="btn btn-ghost btn-icon btn-sm btn-sync" id="btn-sync-top" title="Sinkronisasi Data Global (F5)" aria-label="Sinkronisasi Data">
                ${ICONS.refresh}
              </button>

              <!-- Tombol Profil Pengguna / Login (Ringkas & Bersih) -->
              <button type="button" class="btn btn-ghost btn-sm" id="btn-user-top" style="gap: 6px; padding: 0 10px; border-radius: var(--radius-full); background: var(--surface-2); border: 1px solid var(--border);" title="Akun Pengguna">
                ${ICONS.users}
                <span id="label-user-top" class="text-xs fw-semibold">Login</span>
              </button>
            </div>
          </header>

          <!-- Workspace Multi-Tab Bar ala Accurate POS (Tablet & Desktop >= 768px) -->
          <div class="workspace-tabbar" id="workspace-tabbar" role="tablist" aria-label="Tab Halaman Terbuka">
            <div class="workspace-tab-list" id="workspace-tab-list"></div>
            <button type="button" class="workspace-tab-more" id="btn-workspace-tab-more" title="Daftar Tab Terbuka & Tutup Tab" aria-haspopup="true" aria-expanded="false" aria-controls="workspace-tab-menu">
              <span id="lbl-workspace-tab-count">1</span>
              ${ICONS.chevronDown}
            </button>
          </div>

          <!-- Banner Status Koneksi Realtime (Online/Offline Native Strip) -->
          <div class="net-status-bar" id="net-status-bar" role="status" aria-live="polite"></div>

          <!-- Indikator Pull-to-Refresh Mobile -->
          <div class="ptr-indicator" id="ptr-indicator" aria-hidden="true">
            ${ICONS.refresh}
            <span id="ptr-label">Tarik untuk segarkan</span>
          </div>

          <!-- Checklist Mulai Cepat Toko Baru (otomatis hilang untuk toko operasional) -->
          <div class="onboarding-bar" id="onboarding-bar" aria-live="polite"></div>

          <!-- Konten Halaman -->
          <main class="content masuk" id="page-content" role="main">
            ${renderSkeleton(3)}
          </main>
        </div>

        <!-- Smart Scroll-to-Top FAB -->
        <button type="button" class="scroll-top-fab" id="btn-scroll-top" title="Kembali ke Atas" aria-label="Kembali ke Atas">
          ${ICONS.arrowUp}
        </button>

        <!-- Popover Submenu Kategori Rail (Accurate Online Style >= 768px) -->
        <div class="rail-popout" id="rail-popout" role="dialog" aria-label="Menu Kategori">
          <div class="rail-popout-head">
            <span id="rail-popout-title">Menu</span>
            <button type="button" class="btn btn-ghost btn-icon btn-xs" id="btn-close-rail-popout" aria-label="Tutup">${ICONS.x}</button>
          </div>
          <div class="rail-popout-list" id="rail-popout-list"></div>
        </div>

        <!-- Popover Daftar Tab Terbuka (Accurate Workspace Tab Switcher) -->
        <div class="workspace-tab-menu" id="workspace-tab-menu" role="dialog" aria-label="Daftar Tab Terbuka">
          <div class="workspace-tab-menu-head">
            <span>Tab Terbuka</span>
            <span class="mono" id="lbl-workspace-tab-head-count">1</span>
          </div>
          <div class="workspace-tab-menu-list" id="workspace-tab-menu-list"></div>
          <div class="workspace-tab-menu-foot">
            <button type="button" class="btn btn-secondary btn-xs grow" id="btn-tabs-close-others">Tutup Lainnya</button>
            <button type="button" class="btn btn-ghost btn-xs text-danger" id="btn-tabs-close-all">Tutup Semua</button>
          </div>
        </div>

        <!-- Popover Pusat Notifikasi Pintar (Topbar) -->
        <div class="notif-popover" id="notif-popover" role="dialog" aria-label="Pusat Notifikasi Operasional">
          <div class="notif-popover-head">
            <span class="notif-popover-title">Notifikasi Operasional</span>
            <div class="row" style="gap: 4px;">
              <button type="button" class="btn btn-ghost btn-icon btn-xs" id="btn-refresh-notif" title="Segarkan Peringatan" aria-label="Segarkan">${ICONS.refresh}</button>
              <button type="button" class="btn btn-ghost btn-icon btn-xs" id="btn-close-notif" aria-label="Tutup">${ICONS.x}</button>
            </div>
          </div>
          <div class="notif-popover-body" id="notif-popover-body"></div>
          <div class="notif-popover-foot">
            <span id="notif-popover-summary">Memantau stok &amp; tagihan</span>
            <button type="button" class="btn btn-ghost btn-xs" id="btn-notif-goto-dashboard">Buka Laporan</button>
          </div>
        </div>

        <!-- Quick Appearance Popover (1-Klik dari Topbar) -->
        <div class="appearance-popover" id="appearance-popover" role="dialog" aria-label="Pengaturan Tampilan Cepat">
          <div class="appearance-popover-head">
            <span class="appearance-popover-title">Tampilan Cepat</span>
            <button type="button" class="btn btn-ghost btn-icon btn-xs" id="btn-close-appearance" aria-label="Tutup">${ICONS.x}</button>
          </div>
          <div class="appearance-group">
            <span class="appearance-group-label">Suasana Layar</span>
            <div class="appearance-seg" id="quick-theme-seg">
              <button type="button" data-q-theme="light">Terang</button>
              <button type="button" data-q-theme="warm">Hangat</button>
              <button type="button" data-q-theme="dark">Gelap</button>
            </div>
          </div>
          <div class="appearance-group">
            <span class="appearance-group-label">Kerapatan Tata Letak</span>
            <div class="appearance-seg" id="quick-density-seg">
              <button type="button" data-q-density="comfortable">Nyaman</button>
              <button type="button" data-q-density="compact">Rapat ERP</button>
            </div>
          </div>
          <div class="appearance-group">
            <span class="appearance-group-label">Ukuran Huruf</span>
            <div class="appearance-seg" id="quick-font-seg">
              <button type="button" data-q-font="kecil">Kecil</button>
              <button type="button" data-q-font="normal">Standar</button>
              <button type="button" data-q-font="besar">Besar</button>
            </div>
          </div>
          <div class="appearance-popover-foot">
            <button type="button" class="btn btn-secondary btn-sm btn-block" id="btn-open-full-theme">
              ${ICONS.palette}
              <span>Warna Aksen &amp; Font Lengkap</span>
            </button>
          </div>
        </div>

        <!-- Bottom Navigation Mobile -->
        <nav class="bottomnav" id="bottomnav" aria-label="Navigasi Bawah">
          <!-- Item diisi oleh renderBottomNav() -->
        </nav>
      </div>
    `;

    this.renderSidebar();
    this.renderBottomNav();
  }

  updateUserUI(user) {
    const labelTop = $('#label-user-top');
    const btnSidebar = $('#btn-user-sidebar');

    if (user) {
      const namaRingkas = user.nama ? user.nama.split(' ')[0] : user.username;
      if (labelTop) labelTop.textContent = namaRingkas;
      if (btnSidebar) {
        btnSidebar.textContent = `${namaRingkas} (${user.role})`;
        btnSidebar.classList.remove('btn-ghost');
        btnSidebar.classList.add('btn-secondary');
      }
    } else {
      if (labelTop) labelTop.textContent = 'Masuk';
      if (btnSidebar) {
        btnSidebar.textContent = 'Masuk';
        btnSidebar.classList.remove('btn-secondary');
        btnSidebar.classList.add('btn-ghost');
      }
    }
  }

  renderSidebar() {
    const navEl = $('#sidebar-nav');
    if (!navEl) return;

    const user = store.get('user');
    const userRole = user ? user.role : 'kasir';
    const showProBadges = Boolean(store.get('token') && store.getTenant() && !store.isPro());

    const groups = {};
    ROUTES.forEach((r) => {
      if (r.id === 'lainnya' || r.hiddenInMenu) return;
      if (r.roles && !r.roles.includes(userRole)) return; // Sembunyikan jika tidak ada akses
      if (!groups[r.group]) groups[r.group] = [];
      groups[r.group].push(r);
    });

    const GROUP_META = {
      Transaksi: { short: 'Kasir', icon: ICONS.cashier },
      'Katalog & Stok': { short: 'Stok', icon: ICONS.box },
      'Mitra & Loyalitas': { short: 'Mitra', icon: ICONS.users },
      Keuangan: { short: 'Keuangan', icon: ICONS.wallet },
      Sistem: { short: 'Sistem', icon: ICONS.settings }
    };

    this._sidebarGroups = groups;

    // 1. Rail Ikon Kategori ringkas untuk Desktop & Tablet (ala Accurate Online — tanpa scroll/slide panjang)
    const activeGroup = this.currentRoute?.group || 'Transaksi';
    let railHtml = '<div class="sidebar-rail-cats" role="navigation" aria-label="Kategori Menu">';
    Object.entries(groups).forEach(([groupName, items]) => {
      const meta = GROUP_META[groupName] || { short: groupName, icon: items[0]?.icon || ICONS.grid };
      const isAktif = groupName === activeGroup;
      railHtml += `
        <button type="button" class="rail-cat-btn ${isAktif ? 'is-active' : ''}" data-rail-group="${escapeHtml(groupName)}" title="${escapeHtml(groupName)}" aria-haspopup="true" aria-expanded="false">
          ${meta.icon}
          <span class="rail-cat-label">${escapeHtml(meta.short)}</span>
        </button>
      `;
    });
    railHtml += '</div>';

    // 2. Daftar lengkap untuk Mobile Drawer (< 768px)
    let mobileHtml = '<div class="sidebar-mobile-list">';
    Object.entries(groups).forEach(([groupName, items]) => {
      mobileHtml += `<div class="nav-group-title">${escapeHtml(groupName)}</div>`;
      items.forEach((r) => {
        const isLockedPro = showProBadges && PRO_ONLY_ROUTES.includes(r.id);
        const labelTooltip = isLockedPro ? `${r.shortTitle || r.title} (PRO)` : (r.shortTitle || r.title);
        mobileHtml += `
          <a href="${r.path}" class="nav-link" data-path="${r.path}" id="nav-side-${r.id}" title="${escapeHtml(labelTooltip)}" data-tooltip="${escapeHtml(labelTooltip)}">
            ${r.icon}
            <span class="nav-label">${escapeHtml(r.shortTitle || r.title)}</span>
            ${isLockedPro ? '<span class="badge badge-warning badge-sm nav-pro-badge">PRO</span>' : ''}
          </a>
        `;
      });
    });
    mobileHtml += '</div>';

    navEl.innerHTML = railHtml + mobileHtml;
    this.ikatEventRailPopout();
  }

  ikatEventRailPopout() {
    const popEl = $('#rail-popout');
    const titleEl = $('#rail-popout-title');
    const listEl = $('#rail-popout-list');
    if (!popEl || !listEl) return;

    const tutupPopout = () => {
      popEl.classList.remove('is-open');
      $$('.rail-cat-btn').forEach((b) => {
        b.classList.remove('is-open');
        b.setAttribute('aria-expanded', 'false');
      });
    };
    this._tutupRailPopout = tutupPopout;

    const bukaPopout = (btn, groupName) => {
      const items = (this._sidebarGroups && this._sidebarGroups[groupName]) || [];
      if (!items.length) return;
      if (typeof this._tutupAppearancePopover === 'function') this._tutupAppearancePopover();
      if (typeof this._tutupNotifPopover === 'function') this._tutupNotifPopover();
      if (typeof this._tutupTabMenu === 'function') this._tutupTabMenu();

      const sudahTerbuka = btn.classList.contains('is-open') && popEl.classList.contains('is-open');
      if (sudahTerbuka) {
        tutupPopout();
        return;
      }

      const showProBadges = Boolean(store.get('token') && store.getTenant() && !store.isPro());
      const aktifPath = this.currentRoute?.path || '';
      if (titleEl) titleEl.textContent = groupName;

      listEl.innerHTML = items.map((r) => {
        const isLockedPro = showProBadges && PRO_ONLY_ROUTES.includes(r.id);
        const isCurr = r.path === aktifPath;
        return `
          <a href="${r.path}" class="rail-popout-item" data-pop-path="${r.path}" ${isCurr ? 'aria-current="page"' : ''}>
            ${r.icon}
            <span class="grow">${escapeHtml(r.shortTitle || r.title)}</span>
            ${isLockedPro ? '<span class="badge badge-warning badge-sm" style="font-size: var(--fs-2xs);">PRO</span>' : ''}
          </a>
        `;
      }).join('');

      $$('.rail-cat-btn').forEach((b) => {
        const match = b === btn;
        b.classList.toggle('is-open', match);
        b.setAttribute('aria-expanded', match ? 'true' : 'false');
      });

      // Posisikan vertikal sejajar tombol kategori tanpa keluar viewport bawah
      const rect = btn.getBoundingClientRect();
      const topSafe = Math.max(58, Math.min(rect.top, window.innerHeight - Math.min(items.length * 42 + 64, 380)));
      popEl.style.top = `${Math.round(topSafe)}px`;
      popEl.classList.add('is-open');

      listEl.querySelectorAll('.rail-popout-item').forEach((a) => {
        a.addEventListener('click', (ev) => {
          ev.preventDefault();
          haptic.light();
          const p = a.getAttribute('data-pop-path');
          tutupPopout();
          if (p) this.goTo(p);
        });
      });
    };

    $$('.rail-cat-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        haptic.light();
        const grp = btn.getAttribute('data-rail-group') || '';
        bukaPopout(btn, grp);
      });
    });

    if (!this._railPopoutGlobalBound) {
      this._railPopoutGlobalBound = true;
      $('#btn-close-rail-popout')?.addEventListener('click', () => this._tutupRailPopout && this._tutupRailPopout());
      document.addEventListener('click', (e) => {
        if (!popEl.classList.contains('is-open')) return;
        if (popEl.contains(e.target) || e.target.closest('.rail-cat-btn')) return;
        if (this._tutupRailPopout) this._tutupRailPopout();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && popEl.classList.contains('is-open') && this._tutupRailPopout) {
          this._tutupRailPopout();
        }
      });
    }
  }

  renderBottomNav() {
    const navEl = $('#bottomnav');
    if (!navEl) return;

    const bottomRoutes = ROUTES.filter((r) => r.inBottomNav);
    let html = '';

    bottomRoutes.forEach((r) => {
      html += `
        <a href="${r.path}" class="bottomnav-link" data-path="${r.path}" id="nav-bot-${r.id}">
          <div class="ikon-wrap">${r.icon}</div>
          <span>${escapeHtml(r.shortTitle || r.title)}</span>
        </a>
      `;
    });

    navEl.innerHTML = html;

    $$('.bottomnav-link', navEl).forEach((btn) => {
      btn.addEventListener('click', () => {
        haptic.light();
      });
    });
  }

  bindGlobalEvents() {
    const bukaDialogTemaHandler = () => {
      haptic.light();
      bukaModalTemaWarna((cfg) => {
        syncStatusBarWithTheme(cfg.theme);
        haptic.light();
      });
    };

    $('#btn-theme-sidebar')?.addEventListener('click', bukaDialogTemaHandler);

    const triggerSyncHandler = () => {
      this.sinkronkanDataGlobal();
    };

    $('#btn-sync-top')?.addEventListener('click', triggerSyncHandler);

    const btnAppearance = $('#btn-appearance-top');
    const popAppearance = $('#appearance-popover');

    const syncQuickAppearanceUi = () => {
      const cfg = getThemeConfig();
      const density = getDensityMode();
      const lblD = $('#lbl-density-top');
      if (lblD) lblD.textContent = density === 'compact' ? 'Rapat' : 'Nyaman';

      popAppearance?.querySelectorAll('[data-q-theme]').forEach((b) => {
        b.setAttribute('aria-pressed', b.getAttribute('data-q-theme') === cfg.theme ? 'true' : 'false');
      });
      popAppearance?.querySelectorAll('[data-q-density]').forEach((b) => {
        b.setAttribute('aria-pressed', b.getAttribute('data-q-density') === density ? 'true' : 'false');
      });
      popAppearance?.querySelectorAll('[data-q-font]').forEach((b) => {
        const fid = b.getAttribute('data-q-font');
        const curFont = cfg.font || 'normal';
        const aktif = curFont === fid
          || (fid === 'kecil' && curFont === 'ringkas')
          || (fid === 'besar' && curFont === 'ekstra');
        b.setAttribute('aria-pressed', aktif ? 'true' : 'false');
      });
    };

    const tutupAppearancePopover = () => {
      popAppearance?.classList.remove('is-open');
      btnAppearance?.setAttribute('aria-expanded', 'false');
    };
    this._tutupAppearancePopover = tutupAppearancePopover;

    syncQuickAppearanceUi();

    btnAppearance?.addEventListener('click', (e) => {
      e.stopPropagation();
      haptic.light();
      if (typeof this._tutupNotifPopover === 'function') this._tutupNotifPopover();
      const willOpen = !popAppearance?.classList.contains('is-open');
      if (willOpen) {
        syncQuickAppearanceUi();
        popAppearance?.classList.add('is-open');
        btnAppearance.setAttribute('aria-expanded', 'true');
      } else {
        tutupAppearancePopover();
      }
    });

    $('#btn-close-appearance')?.addEventListener('click', () => tutupAppearancePopover());

    popAppearance?.addEventListener('click', (e) => {
      e.stopPropagation();
      const btnT = e.target.closest('[data-q-theme]');
      if (btnT) {
        haptic.light();
        const mode = btnT.getAttribute('data-q-theme');
        setThemeMode(mode);
        syncStatusBarWithTheme(mode);
        syncQuickAppearanceUi();
        return;
      }
      const btnD = e.target.closest('[data-q-density]');
      if (btnD) {
        haptic.light();
        const next = setDensityMode(btnD.getAttribute('data-q-density'));
        syncQuickAppearanceUi();
        showToast(next === 'compact' ? 'Mode Rapat (Compact ERP) aktif.' : 'Mode Nyaman (Standar) aktif.', 'info', 1800);
        return;
      }
      const btnF = e.target.closest('[data-q-font]');
      if (btnF) {
        haptic.light();
        setFontSizePreset(btnF.getAttribute('data-q-font'));
        syncQuickAppearanceUi();
      }
    });

    $('#btn-open-full-theme')?.addEventListener('click', () => {
      tutupAppearancePopover();
      bukaDialogTemaHandler();
    });

    document.addEventListener('click', (e) => {
      if (!popAppearance?.classList.contains('is-open')) return;
      if (popAppearance.contains(e.target) || btnAppearance?.contains(e.target)) return;
      tutupAppearancePopover();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && popAppearance?.classList.contains('is-open')) {
        tutupAppearancePopover();
      }
    });

    window.addEventListener('pos-density-change', () => {
      syncQuickAppearanceUi();
    });

    $('#btn-offline-queue-top')?.addEventListener('click', () => {
      haptic.light();
      bukaModalAntreanOffline({
        onSelesai: () => this.perbaruiBadgeAntreanOffline()
      });
    });

    $('#btn-topbar-update')?.addEventListener('click', async () => {
      haptic.medium();
      const targetVer = window.appLatestVersion ? `v${window.appLatestVersion}` : 'terbaru';
      const setuju = await showConfirm({
        title: `Perbarui ke Versi ${targetVer}?`,
        message: window.appNeedsNativeApk
          ? 'Pembaruan inti Android tersedia. Unduh dan pasang langsung untuk menimpa versi lama tanpa menghapus data.'
          : 'Aplikasi akan menerapkan versi terbaru dan memuat ulang secara otomatis (data transaksi & foto produk tetap aman).',
        confirmText: window.appNeedsNativeApk ? 'Unduh APK' : 'Perbarui Sekarang',
        cancelText: 'Nanti'
      });
      if (setuju) {
        await this.terapkanPembaruanSekarang($('#btn-topbar-update'));
      }
    });

    const hideSidebarTooltip = () => {
      const tipEl = $('#sidebar-rail-tooltip');
      if (!tipEl) return;
      tipEl.classList.remove('is-visible');
      tipEl.setAttribute('aria-hidden', 'true');
    };

    const isMiniRailMode = () => {
      const w = window.innerWidth;
      if (w >= 768 && w <= 1023) {
        return !$('#sidebar')?.classList.contains('is-expanded');
      }
      if (w >= 1024) {
        return Boolean($('.app')?.classList.contains('sidebar-collapsed'));
      }
      return false;
    };

    const showSidebarTooltip = (link) => {
      const tipEl = $('#sidebar-rail-tooltip');
      if (!tipEl || !link || !isMiniRailMode()) {
        hideSidebarTooltip();
        return;
      }
      const label = (link.getAttribute('data-tooltip') || '').trim();
      if (!label) {
        hideSidebarTooltip();
        return;
      }
      const rect = link.getBoundingClientRect();
      tipEl.textContent = label;
      tipEl.style.top = `${Math.round(rect.top + rect.height / 2)}px`;
      tipEl.style.left = `${Math.round(rect.right + 10)}px`;
      tipEl.classList.add('is-visible');
      tipEl.setAttribute('aria-hidden', 'false');
    };

    // Kontrol Buka/Tutup Sidebar (Mobile Drawer, Tablet Overlay Drawer, & Desktop Collapsible Rail)
    const toggleSidebarHandler = () => {
      const appContainer = $('.app');
      const sidebarEl = $('#sidebar');
      const backdropEl = $('#sidebar-backdrop');
      const w = window.innerWidth;

      hideSidebarTooltip();

      if (w < 768) {
        const isOpen = sidebarEl?.classList.toggle('is-mobile-open');
        backdropEl?.classList.toggle('is-visible', Boolean(isOpen));
      } else if (w <= 1023) {
        const isExpanded = sidebarEl?.classList.toggle('is-expanded');
        backdropEl?.classList.toggle('is-visible', Boolean(isExpanded));
      } else {
        const isCollapsed = appContainer?.classList.toggle('sidebar-collapsed');
        try {
          localStorage.setItem('pos_sidebar_collapsed', isCollapsed ? 'true' : 'false');
        } catch (_) { }
        // Trigger resize event segera dan setelah animasi selesai untuk render ulang tabel & grafik
        window.dispatchEvent(new Event('resize'));
        setTimeout(() => window.dispatchEvent(new Event('resize')), 250);
      }
      haptic.light();
    };

    const tutupOverlaySidebar = () => {
      $('#sidebar')?.classList.remove('is-mobile-open', 'is-expanded');
      $('#sidebar-backdrop')?.classList.remove('is-visible');
      hideSidebarTooltip();
    };

    $('#btn-toggle-sidebar-top')?.addEventListener('click', toggleSidebarHandler);
    $('#btn-toggle-sidebar')?.addEventListener('click', toggleSidebarHandler);
    $('#brand-logo-sidebar')?.addEventListener('click', () => {
      const w = window.innerWidth;
      if (w >= 768 && w <= 1023 && !$('#sidebar')?.classList.contains('is-expanded')) {
        toggleSidebarHandler();
      } else if (w >= 1024 && $('.app')?.classList.contains('sidebar-collapsed')) {
        toggleSidebarHandler();
      }
    });
    $('#sidebar-backdrop')?.addEventListener('click', tutupOverlaySidebar);

    const sidebarNavEl = $('#sidebar-nav');
    if (sidebarNavEl) {
      // Menutup drawer ketika link menu sidebar diklik pada layar mobile / tablet
      sidebarNavEl.addEventListener('click', (e) => {
        hideSidebarTooltip();
        if (e.target.closest('a') && window.innerWidth <= 1023) {
          tutupOverlaySidebar();
        }
      });

      // Floating tooltip untuk mode mini-rail agar tidak terpotong scroll container
      sidebarNavEl.addEventListener('mouseover', (e) => {
        const link = e.target.closest('.nav-link[data-tooltip]');
        if (link) showSidebarTooltip(link);
      });
      sidebarNavEl.addEventListener('mouseout', (e) => {
        const link = e.target.closest('.nav-link[data-tooltip]');
        if (link && !link.contains(e.relatedTarget)) {
          hideSidebarTooltip();
        }
      });
      sidebarNavEl.addEventListener('focusin', (e) => {
        const link = e.target.closest('.nav-link[data-tooltip]');
        if (link) showSidebarTooltip(link);
      });
      sidebarNavEl.addEventListener('focusout', (e) => {
        const link = e.target.closest('.nav-link[data-tooltip]');
        if (link && !link.contains(e.relatedTarget)) {
          hideSidebarTooltip();
        }
      });
      sidebarNavEl.addEventListener('scroll', hideSidebarTooltip, { passive: true });
    }

    window.addEventListener('resize', () => {
      hideSidebarTooltip();
      if (window.innerWidth >= 1024) {
        $('#sidebar')?.classList.remove('is-mobile-open', 'is-expanded');
        $('#sidebar-backdrop')?.classList.remove('is-visible');
      }
    }, { passive: true });

    // Prefetch modul rute secara proaktif saat pointer hover / sentuh navigasi (0ms transisi)
    const handleNavPrefetch = (e) => {
      const link = e.target && typeof e.target.closest === 'function' ? e.target.closest('a[data-path], a[href^="#/"]') : null;
      if (!link) return;
      const path = link.getAttribute('data-path') || link.getAttribute('href') || '';
      const r = cariRute(path);
      if (r && r.id) preloadRouteModule(r.id);
    };
    $('#sidebar-nav')?.addEventListener('pointerenter', handleNavPrefetch, true);
    $('#bottomnav')?.addEventListener('touchstart', handleNavPrefetch, { passive: true, capture: true });
    $('#bottomnav')?.addEventListener('pointerenter', handleNavPrefetch, true);

    $('#btn-cmd-palette')?.addEventListener('click', () => {
      haptic.light();
      this.bukaCommandPalette();
    });

    // Keyboard shortcut global: F5/Ctrl+R sinkronisasi; Ctrl+B sidebar; Ctrl+K Command Palette; '/' fokus cari cepat
    window.addEventListener('keydown', (e) => {
      const stLis = ambilStatusLisensiAktif();
      if (stLis && !stLis.diizinkan && String(window.location.hash || '').split('?')[0] !== '#/lisensi-admin') {
        return;
      }
      if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r')) {
        e.preventDefault();
        this.sinkronkanDataGlobal();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebarHandler();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        this.bukaCommandPalette();
      } else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (document.querySelector('.overlay:not(.keluar)')) return;
        const aktif = document.activeElement;
        const tag = aktif ? String(aktif.tagName || '').toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || aktif?.isContentEditable) return;
        const targetCari = document.querySelector(
          '#page-content #pos-search, #page-content input[type="search"], #page-content [id^="cari-"], #page-content [id^="search-"]'
        );
        if (targetCari && targetCari.offsetParent !== null) {
          e.preventDefault();
          targetCari.focus();
          if (typeof targetCari.select === 'function') targetCari.select();
        }
      }
    });

    // Tangkap prompt instalasi PWA untuk tombol pasang aplikasi di HP
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      window.deferredPrompt = e;
    });

    // Dialog Pengguna (Login / Logout / Ganti PIN)
    const bukaMenuUser = () => {
      const user = store.get('user');
      if (!user) {
        tampilkanModalLogin(() => {
          this.renderSidebar();
          this.navigate(window.location.hash || '#/pos');
        });
        return;
      }

      const curCfg = getThemeConfig();
      const quickFontOpts = FONT_SIZE_PRESETS.filter((f) => ['kecil', 'normal', 'besar'].includes(f.id));
      const modalUser = showModal({
        title: 'Akun Pengguna & Preferensi',
        size: 'sm',
        body: `
          <div class="stack">
            <div class="row" style="gap: var(--sp-3);">
              <div class="brand-logo" style="width: 44px; height: 44px; background: var(--surface-3); color: var(--text);">
                ${ICONS.users}
              </div>
              <div class="grow">
                <div class="fw-bold">${escapeHtml(user.nama || user.username)}</div>
                <div class="text-xs text-muted mono">@${escapeHtml(user.username)}</div>
                <span class="badge badge-primary" style="margin-top: 4px; text-transform: capitalize;">${escapeHtml(user.role)}</span>
              </div>
            </div>

            <div class="divider"></div>

            <!-- Panel Cepat Pilihan Warna & Suasana -->
            <div class="card card-body stack-sm" style="background: var(--surface-2); padding: var(--sp-3); border: 1px solid var(--border);">
              <div class="row-between items-center">
                <span class="text-xs fw-bold uppercase text-muted" style="letter-spacing: 0.04em;">Warna & Suasana Tema</span>
                <button type="button" class="btn btn-ghost btn-xs text-primary" id="btn-menu-tema">Kustomisasi Lengkap &rarr;</button>
              </div>
              <div class="quick-swatch-row" id="quick-user-swatches" style="margin-top: 2px;">
                ${ACCENT_PALETTES.map((a) => `
                  <button type="button" class="quick-swatch-dot ${curCfg.accent === a.id ? 'is-active' : ''}" data-quick-accent="${a.id}" style="background: ${a.hex};" title="${escapeHtml(a.nama)}">
                    ${curCfg.accent === a.id ? ICONS.check : ''}
                  </button>
                `).join('')}
              </div>
              <div class="row" style="gap: 6px; margin-top: 4px;" id="quick-user-modes">
                ${THEME_MODES.map((m) => `
                  <button type="button" class="btn btn-xs grow ${curCfg.theme === m.id ? 'btn-primary' : 'btn-secondary'}" data-quick-mode="${m.id}">
                    <span>${escapeHtml(m.nama)}</span>
                  </button>
                `).join('')}
              </div>
              <div class="row" style="gap: 6px; margin-top: 4px;" id="quick-user-fonts">
                ${quickFontOpts.map((f) => {
          const isAktif = curCfg.font === f.id
            || (f.id === 'kecil' && curCfg.font === 'ringkas')
            || (f.id === 'besar' && curCfg.font === 'ekstra');
          return `
                    <button type="button" class="btn btn-xs grow ${isAktif ? 'btn-primary' : 'btn-secondary'}" data-quick-font="${f.id}" title="Ukuran Huruf ${escapeHtml(f.nama)} (${f.pct}%)">
                      <span>${escapeHtml(f.nama)} (${f.pct}%)</span>
                    </button>
                  `;
        }).join('')}
              </div>
            </div>

            <div class="list">
              <button type="button" class="list-item" id="btn-menu-font">
                <div class="list-item-icon"><span class="fw-bold" style="font-size: var(--fs-sm);">Aa</span></div>
                <div class="grow">
                  <div class="list-item-title">Atur Ukuran &amp; Gaya Huruf (85% – 125%)</div>
                  <div class="list-item-sub">5 preset ukuran, slider kustom &amp; ketebalan huruf</div>
                </div>
              </button>
              <button type="button" class="list-item" id="btn-menu-sync">
                <div class="list-item-icon">${ICONS.refresh}</div>
                <div class="grow">
                  <div class="list-item-title">Sinkronisasi Data</div>
                  <div class="list-item-sub">Segarkan cache data &amp; stok lokal (F5)</div>
                </div>
              </button>
              <button type="button" class="list-item" id="btn-menu-shift">
                <div class="list-item-icon" style="background: var(--primary-soft); color: var(--primary-soft-text);">${ICONS.banknote}</div>
                <div class="grow">
                  <div class="list-item-title">Kas &amp; Shift Kasir</div>
                  <div class="list-item-sub">Hitung saldo laci &amp; cetak laporan kasir (F3)</div>
                </div>
              </button>
              <button type="button" class="list-item" id="btn-menu-ganti-pin">
                <div class="list-item-icon">${ICONS.userCheck}</div>
                <div class="grow">
                  <div class="list-item-title">Ganti PIN Keamanan</div>
                  <div class="list-item-sub">Ubah 6 angka PIN masuk akun Anda</div>
                </div>
              </button>
              <button type="button" class="list-item" id="btn-menu-tentang">
                <div class="list-item-icon">${ICONS.info}</div>
                <div class="grow">
                  <div class="list-item-title">Tentang Aplikasi &amp; Legal</div>
                  <div class="list-item-sub">Profil pengembang, Syarat &amp; Ketentuan, &amp; Kebijakan Privasi</div>
                </div>
              </button>
              <button type="button" class="list-item text-danger" id="btn-menu-logout">
                <div class="list-item-icon" style="background: var(--danger-soft); color: var(--danger-text);">${ICONS.rotateCcw}</div>
                <div class="grow">
                  <div class="list-item-title">Keluar Akun (Logout)</div>
                  <div class="list-item-sub">Akhiri sesi login di perangkat ini</div>
                </div>
              </button>
              <button type="button" class="list-item text-danger" id="btn-menu-exit-app">
                <div class="list-item-icon" style="background: var(--danger-soft); color: var(--danger-text);">${ICONS.logout}</div>
                <div class="grow">
                  <div class="list-item-title">Tutup Aplikasi</div>
                  <div class="list-item-sub">Tutup aplikasi POS dengan dialog konfirmasi</div>
                </div>
              </button>
            </div>
          </div>
        `
      });

      modalUser.el.querySelectorAll('[data-quick-accent]').forEach((dot) => {
        dot.addEventListener('click', () => {
          const acc = dot.getAttribute('data-quick-accent');
          setAccentColor(acc);
          jadwalkanSinkronTemaCloud();
          haptic.light();
          modalUser.el.querySelectorAll('[data-quick-accent]').forEach((d) => {
            const active = d === dot;
            d.classList.toggle('is-active', active);
            d.innerHTML = active ? ICONS.check : '';
          });
        });
      });

      modalUser.el.querySelectorAll('[data-quick-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.getAttribute('data-quick-mode');
          setThemeMode(mode);
          syncStatusBarWithTheme(mode);
          jadwalkanSinkronTemaCloud();
          haptic.light();
          modalUser.el.querySelectorAll('[data-quick-mode]').forEach((b) => {
            b.className = `btn btn-xs grow ${b === btn ? 'btn-primary' : 'btn-secondary'}`;
          });
        });
      });

      modalUser.el.querySelectorAll('[data-quick-font]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const fontId = btn.getAttribute('data-quick-font');
          setFontSizePreset(fontId);
          jadwalkanSinkronTemaCloud();
          haptic.light();
          modalUser.el.querySelectorAll('[data-quick-font]').forEach((b) => {
            b.className = `btn btn-xs grow ${b === btn ? 'btn-primary' : 'btn-secondary'}`;
          });
        });
      });

      document.getElementById('btn-menu-tema')?.addEventListener('click', () => {
        modalUser.close();
        setTimeout(() => bukaDialogTemaHandler(), 80);
      });

      document.getElementById('btn-menu-font')?.addEventListener('click', () => {
        modalUser.close();
        setTimeout(() => bukaDialogTemaHandler(), 80);
      });

      document.getElementById('btn-menu-sync')?.addEventListener('click', () => {
        triggerSyncHandler();
        modalUser.close();
      });

      document.getElementById('btn-menu-shift')?.addEventListener('click', () => {
        modalUser.close();
        if (typeof window.bukaModalShiftKasirGlobal === 'function') {
          window.bukaModalShiftKasirGlobal();
        } else {
          this.goTo('#/pos');
          setTimeout(() => {
            if (typeof window.bukaModalShiftKasirGlobal === 'function') {
              window.bukaModalShiftKasirGlobal();
            }
          }, 350);
        }
      });

      document.getElementById('btn-menu-ganti-pin')?.addEventListener('click', () => {
        modalUser.close();
        tampilkanDialogWajibGantiPin(store.get('token'));
      });

      document.getElementById('btn-menu-tentang')?.addEventListener('click', () => {
        modalUser.close();
        this.goTo('#/tentang');
      });

      document.getElementById('btn-menu-logout')?.addEventListener('click', () => {
        modalUser.close();
        konfirmasiLogout();
      });

      document.getElementById('btn-menu-exit-app')?.addEventListener('click', () => {
        modalUser.close();
        setTimeout(() => tampilkanDialogKeluarAplikasi(), 90);
      });
    };

    $('#btn-user-top')?.addEventListener('click', bukaMenuUser);
    $('#btn-user-sidebar')?.addEventListener('click', bukaMenuUser);

    store.subscribe('user', (user) => {
      this.updateUserUI(user);
      this.renderSidebar();
    });

    store.subscribe('isOnline', (online) => {
      const pill = $('#net-pill');
      if (pill) {
        pill.classList.toggle('is-offline', !online);
      }
      this.updateNetStatusBar(online, false);
      if (online && jumlahAntreanOffline() > 0) {
        sinkronkanAntreanOffline({ senyap: true }).catch(() => { });
      }
    });

    // Inisialisasi 6 Paket Native App (Scroll Elevation, Scroll-to-Top, Net Bar, Pull-to-Refresh)
    this.updateNetStatusBar(typeof navigator === 'undefined' ? true : navigator.onLine, true);
    this.setupScrollEnhancements();
    this.setupPullToRefresh();
    this.setupGlobalUxEnhancements();
    this.setupSmartNotificationsAndOnboarding();
    this.setupWorkspaceTabs();
  }

  /**
   * Multi-Tab Workspace Bar ala Accurate Online / Accurate POS (v2.4.23)
   * Membuka beberapa menu sekaligus sebagai tab dengan tombol tutup (x) & counter dropdown (N v).
   */
  setupWorkspaceTabs() {
    const MAX_TABS = 10;
    const STORAGE_KEY = 'pos_workspace_open_tabs_v1';
    const RUTE_DIKECUALIKAN = new Set(['lainnya', 'desainsistem', 'lisensi-admin']);

    const bacaTabsLokal = () => {
      try {
        const raw = sessionStorage.getItem(STORAGE_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(arr)) return [];
        return arr
          .map((id) => ROUTES.find((r) => r.id === id))
          .filter((r) => r && !RUTE_DIKECUALIKAN.has(r.id))
          .slice(0, MAX_TABS);
      } catch (_) {
        return [];
      }
    };

    const simpanTabsLokal = (tabs) => {
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(tabs.map((t) => t.id)));
      } catch (_) { }
    };

    this._openTabs = bacaTabsLokal();

    const menuEl = $('#workspace-tab-menu');
    const btnMore = $('#btn-workspace-tab-more');

    const tutupTabMenu = () => {
      menuEl?.classList.remove('is-open');
      btnMore?.setAttribute('aria-expanded', 'false');
    };
    this._tutupTabMenu = tutupTabMenu;

    const renderTabs = () => {
      const appEl = $('.app');
      const listEl = $('#workspace-tab-list');
      const menuListEl = $('#workspace-tab-menu-list');
      const lblCount = $('#lbl-workspace-tab-count');
      const lblHeadCount = $('#lbl-workspace-tab-head-count');
      const user = store.get('user');
      const token = store.get('token');

      if (!user || !token || this._openTabs.length === 0) {
        appEl?.classList.remove('has-workspace-tabs');
        if (listEl) listEl.innerHTML = '';
        tutupTabMenu();
        return;
      }

      // Filter hanya rute yang diizinkan untuk peran aktif
      this._openTabs = this._openTabs.filter((r) => !r.roles || r.roles.includes(user.role));
      if (this._openTabs.length === 0) {
        const defRute = ROUTES.find((r) => r.id === 'pos');
        if (defRute) this._openTabs.push(defRute);
      }
      simpanTabsLokal(this._openTabs);

      const aktifId = this.currentRoute?.id || '';
      appEl?.classList.add('has-workspace-tabs');

      if (lblCount) lblCount.textContent = String(this._openTabs.length);
      if (lblHeadCount) lblHeadCount.textContent = `${this._openTabs.length} tab`;

      if (listEl) {
        listEl.innerHTML = this._openTabs.map((t) => {
          const isAktif = t.id === aktifId;
          const bolehTutup = this._openTabs.length > 1;
          return `
            <div class="workspace-tab ${isAktif ? 'is-active' : ''}" role="tab" aria-selected="${isAktif}" data-wtab-id="${t.id}" data-wtab-path="${t.path}" title="${escapeHtml(t.title)}">
              <span class="workspace-tab-icon" aria-hidden="true">${t.icon}</span>
              <span class="workspace-tab-label">${escapeHtml(t.shortTitle || t.title)}</span>
              ${bolehTutup ? `
                <button type="button" class="workspace-tab-close" data-wtab-close="${t.id}" title="Tutup tab ${escapeHtml(t.shortTitle || t.title)}" aria-label="Tutup tab ${escapeHtml(t.shortTitle || t.title)}">
                  ${ICONS.x}
                </button>
              ` : ''}
            </div>
          `;
        }).join('');

        // Scroll tab aktif agar selalu terlihat di strip horizontal
        const activeTabEl = listEl.querySelector('.workspace-tab.is-active');
        if (activeTabEl) {
          try { activeTabEl.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' }); } catch (_) { }
        }
      }

      if (menuListEl) {
        menuListEl.innerHTML = this._openTabs.map((t) => {
          const isAktif = t.id === aktifId;
          return `
            <button type="button" class="workspace-tab-menu-item ${isAktif ? 'is-active' : ''}" data-wmenu-path="${t.path}">
              ${t.icon}
              <span class="grow" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(t.title)}</span>
              ${isAktif ? '<span class="badge badge-primary" style="font-size: var(--fs-2xs);">Aktif</span>' : ''}
            </button>
          `;
        }).join('');
      }
    };

    const tutupSatuTab = (tabId) => {
      if (this._openTabs.length <= 1) return;
      const idx = this._openTabs.findIndex((t) => t.id === tabId);
      if (idx === -1) return;
      const menutupAktif = this.currentRoute?.id === tabId;
      this._openTabs.splice(idx, 1);
      simpanTabsLokal(this._openTabs);
      if (menutupAktif) {
        const nextTab = this._openTabs[Math.max(0, idx - 1)] || this._openTabs[0];
        if (nextTab) this.goTo(nextTab.path);
      } else {
        renderTabs();
      }
    };

    this.daftarkanTabWorkspace = (rute) => {
      if (!rute || RUTE_DIKECUALIKAN.has(rute.id) || !store.get('token') || !store.get('user')) {
        renderTabs();
        return;
      }
      if (!this._openTabs.some((t) => t.id === rute.id)) {
        // Pastikan POS Kasir ada di awal bila daftar masih kosong
        if (this._openTabs.length === 0 && rute.id !== 'pos') {
          const posRute = ROUTES.find((r) => r.id === 'pos');
          if (posRute) this._openTabs.push(posRute);
        }
        this._openTabs.push(rute);
        if (this._openTabs.length > MAX_TABS) {
          // Buang tab paling lama yang bukan tab aktif dan bukan tab POS Kasir
          const idxBuang = this._openTabs.findIndex((t) => t.id !== rute.id && t.id !== 'pos');
          if (idxBuang !== -1) this._openTabs.splice(idxBuang, 1);
          else this._openTabs.shift();
        }
        simpanTabsLokal(this._openTabs);
      }
      renderTabs();
    };

    $('#workspace-tab-list')?.addEventListener('click', (e) => {
      const btnClose = e.target.closest('[data-wtab-close]');
      if (btnClose) {
        e.stopPropagation();
        haptic.light();
        tutupSatuTab(btnClose.getAttribute('data-wtab-close'));
        return;
      }
      const tabEl = e.target.closest('[data-wtab-path]');
      if (tabEl) {
        haptic.light();
        const path = tabEl.getAttribute('data-wtab-path');
        if (path && path !== this.currentRoute?.path) this.goTo(path);
      }
    });

    // Middle-click mouse pada tab untuk tutup cepat seperti browser/Accurate desktop
    $('#workspace-tab-list')?.addEventListener('auxclick', (e) => {
      if (e.button !== 1) return;
      const tabEl = e.target.closest('[data-wtab-id]');
      if (tabEl) {
        e.preventDefault();
        tutupSatuTab(tabEl.getAttribute('data-wtab-id'));
      }
    });

    btnMore?.addEventListener('click', (e) => {
      e.stopPropagation();
      haptic.light();
      if (typeof this._tutupAppearancePopover === 'function') this._tutupAppearancePopover();
      if (typeof this._tutupNotifPopover === 'function') this._tutupNotifPopover();
      const willOpen = !menuEl?.classList.contains('is-open');
      if (willOpen) {
        renderTabs();
        menuEl?.classList.add('is-open');
        btnMore.setAttribute('aria-expanded', 'true');
      } else {
        tutupTabMenu();
      }
    });

    $('#workspace-tab-menu-list')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-wmenu-path]');
      if (!btn) return;
      tutupTabMenu();
      const path = btn.getAttribute('data-wmenu-path');
      if (path && path !== this.currentRoute?.path) this.goTo(path);
    });

    $('#btn-tabs-close-others')?.addEventListener('click', () => {
      tutupTabMenu();
      if (!this.currentRoute) return;
      this._openTabs = [this.currentRoute];
      simpanTabsLokal(this._openTabs);
      renderTabs();
      showToast('Tab lainnya ditutup.', 'info', 1600);
    });

    $('#btn-tabs-close-all')?.addEventListener('click', () => {
      tutupTabMenu();
      const posRute = ROUTES.find((r) => r.id === 'pos');
      this._openTabs = posRute ? [posRute] : [];
      simpanTabsLokal(this._openTabs);
      if (posRute && this.currentRoute?.id !== 'pos') {
        this.goTo(posRute.path);
      } else {
        renderTabs();
      }
      showToast('Semua tab ditutup — kembali ke POS Kasir.', 'info', 1800);
    });

    document.addEventListener('click', (e) => {
      if (!menuEl?.classList.contains('is-open')) return;
      if (menuEl.contains(e.target) || btnMore?.contains(e.target)) return;
      tutupTabMenu();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuEl?.classList.contains('is-open')) tutupTabMenu();
    });

    store.subscribe('user', (u) => {
      if (!u) {
        this._openTabs = [];
        simpanTabsLokal([]);
      }
      renderTabs();
    });
  }

  /**
   * Pusat Notifikasi Pintar (Topbar) + Checklist Mulai Cepat Toko Baru (v2.4.16)
   */
  setupSmartNotificationsAndOnboarding() {
    const btnNotif = $('#btn-notif-top');
    const popNotif = $('#notif-popover');
    const bodyNotif = $('#notif-popover-body');
    const badgeNotif = $('#notif-count-badge');
    const summaryNotif = $('#notif-popover-summary');

    this._tagihanNotifCache = { fetchedAt: 0, piutangJatuh: 0, hutangJatuh: 0, totalPiutangNominal: 0, totalHutangNominal: 0 };

    const safeGetLS = (k) => {
      try { return localStorage.getItem(k); } catch (_) { return null; }
    };
    const safeSetLS = (k, v) => {
      try { localStorage.setItem(k, v); } catch (_) { }
    };

    const tutupNotifPopover = () => {
      popNotif?.classList.remove('is-open');
      btnNotif?.setAttribute('aria-expanded', 'false');
    };
    this._tutupNotifPopover = tutupNotifPopover;

    const kumpulkanItemNotifikasi = () => {
      const items = [];
      const user = store.get('user');
      if (!user || !store.get('token')) return items;

      const isAdminOrOwner = user.role === 'owner' || user.role === 'admin';

      // 1. Antrean Transaksi Offline
      const cntOffline = jumlahAntreanOffline();
      if (cntOffline > 0) {
        items.push({
          level: 'warning',
          icon: ICONS.cloud,
          title: `${cntOffline} Transaksi Offline Menunggu Sinkron`,
          desc: 'Ketuk untuk mengirim transaksi yang tertunda ke server cloud.',
          aksi: () => bukaModalAntreanOffline({ onSelesai: () => this.perbaruiBadgeAntreanOffline() })
        });
      }

      // 2. Stok Habis & Stok Kritis (0ms dari katalog lokal)
      const produkAktif = ambilSemuaProdukLokalAktif();
      if (Array.isArray(produkAktif) && produkAktif.length > 0) {
        const habis = [];
        const kritis = [];
        for (let i = 0; i < produkAktif.length; i++) {
          const p = produkAktif[i];
          if (!p || p.aktif === false) continue;
          const stok = Number(p.stok_total ?? ((Number(p.stok_toko || 0) + Number(p.stok_gudang || 0))));
          const minStok = Number(p.stok_min || 0);
          if (stok <= 0) {
            habis.push(p.nama || 'Produk');
          } else if (minStok > 0 && stok <= minStok) {
            kritis.push(p.nama || 'Produk');
          }
        }

        if (habis.length > 0) {
          const contoh = habis.slice(0, 2).join(', ') + (habis.length > 2 ? `, +${habis.length - 2} lainnya` : '');
          items.push({
            level: 'danger',
            icon: ICONS.alertTriangle,
            title: `${habis.length} Barang Stok Habis`,
            desc: contoh,
            aksi: () => this.goTo('#/produk')
          });
        }

        if (kritis.length > 0) {
          const contoh = kritis.slice(0, 2).join(', ') + (kritis.length > 2 ? `, +${kritis.length - 2} lainnya` : '');
          items.push({
            level: 'warning',
            icon: ICONS.box,
            title: `${kritis.length} Barang Mendekati Stok Minimum`,
            desc: contoh,
            aksi: () => this.goTo('#/produk')
          });
        }
      }

      // 3. Piutang & Hutang Jatuh Tempo (Owner/Admin Pro, diisi saat lazy-check)
      if (isAdminOrOwner && store.isPro()) {
        const tc = this._tagihanNotifCache;
        if (tc.piutangJatuh > 0) {
          items.push({
            level: 'danger',
            icon: ICONS.wallet,
            title: `${tc.piutangJatuh} Piutang Pelanggan Jatuh Tempo`,
            desc: 'Segera tagih via WhatsApp agar arus kas toko tetap sehat.',
            aksi: () => this.goTo('#/hutang-piutang')
          });
        }
        if (tc.hutangJatuh > 0) {
          items.push({
            level: 'warning',
            icon: ICONS.truck,
            title: `${tc.hutangJatuh} Hutang Supplier Jatuh Tempo`,
            desc: 'Cek daftar faktur supplier yang sudah melewati jatuh tempo.',
            aksi: () => this.goTo('#/hutang-piutang')
          });
        }
      }

      // 4. Masa Aktif Paket Trial / Bisnis Pro mendekati habis (<= 7 hari)
      const stLis = ambilStatusLisensiAktif();
      if (user.role === 'owner' && stLis && stLis.berakhir_pada && Number.isFinite(stLis.sisa_hari) && stLis.sisa_hari >= 0 && stLis.sisa_hari <= 7) {
        items.push({
          level: 'info',
          icon: ICONS.sparkles,
          title: `Masa Aktif ${stLis.label_paket || 'Paket'} Sisa ${stLis.sisa_hari} Hari`,
          desc: `Berakhir pada ${stLis.berakhir_pada}. Perpanjang agar fitur Bisnis Pro tetap aktif.`,
          aksi: () => bukaModalUpgradePro()
        });
      }

      return items;
    };

    const renderNotifPopover = () => {
      const items = kumpulkanItemNotifikasi();
      const total = items.length;
      const adaUrgent = items.some((it) => it.level === 'danger');

      if (badgeNotif) {
        badgeNotif.textContent = total > 9 ? '9+' : String(total);
        badgeNotif.classList.toggle('is-visible', total > 0);
        badgeNotif.classList.toggle('is-info', total > 0 && !adaUrgent);
      }

      if (summaryNotif) {
        summaryNotif.textContent = total > 0
          ? `${total} hal perlu perhatian`
          : 'Semua operasional aman terkendali';
      }

      if (!bodyNotif) return;
      if (total === 0) {
        bodyNotif.innerHTML = `
          <div class="notif-empty">
            <div class="notif-empty-icon">${ICONS.checkCircle}</div>
            <div class="fw-semibold text-sm" style="color: var(--text);">Semua Terkendali</div>
            <div class="text-xs">Tidak ada stok habis, stok menipis, tagihan jatuh tempo, atau antrean tertunda.</div>
          </div>
        `;
        return;
      }

      bodyNotif.innerHTML = items.map((it, idx) => `
        <button type="button" class="notif-item" data-notif-idx="${idx}">
          <span class="notif-icon is-${it.level}">${it.icon}</span>
          <span class="notif-meta">
            <span class="notif-item-title">${escapeHtml(it.title)}</span>
            <span class="notif-item-desc">${escapeHtml(it.desc)}</span>
          </span>
        </button>
      `).join('');

      bodyNotif.querySelectorAll('.notif-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = Number(btn.getAttribute('data-notif-idx'));
          const target = items[i];
          tutupNotifPopover();
          if (target && typeof target.aksi === 'function') target.aksi();
        });
      });
    };

    const segarkanTagihanJatuhTempo = async (paksa = false) => {
      const user = store.get('user');
      if (!user || !store.get('token') || !store.isPro()) return;
      if (user.role !== 'owner' && user.role !== 'admin') return;
      const now = Date.now();
      if (!paksa && now - (this._tagihanNotifCache.fetchedAt || 0) < 300000) return;

      const todayStr = new Date().toISOString().slice(0, 10);
      try {
        const [resPiu, resHut] = await Promise.all([
          apiCall('piutang.list', { status: 'belum_lunas', limit: 100 }, { skipCache: paksa }).catch(() => null),
          apiCall('hutang.list', { status: 'belum_lunas', limit: 100 }, { skipCache: paksa }).catch(() => null)
        ]);
        const listPiu = Array.isArray(resPiu?.items) ? resPiu.items : [];
        const listHut = Array.isArray(resHut?.items) ? resHut.items : [];
        const piutangJatuh = listPiu.filter((x) => {
          const jt = String(x.jatuh_tempo || '').slice(0, 10);
          return jt && jt <= todayStr && Number(x.sisa || 0) > 0;
        }).length;
        const hutangJatuh = listHut.filter((x) => {
          const jt = String(x.jatuh_tempo || '').slice(0, 10);
          return jt && jt <= todayStr && Number(x.sisa || 0) > 0;
        }).length;
        this._tagihanNotifCache = { fetchedAt: Date.now(), piutangJatuh, hutangJatuh };
        renderNotifPopover();
      } catch (_) { }
    };

    this.perbaruiNotifikasiPintar = (opts = {}) => {
      renderNotifPopover();
      if (opts.cekTagihan) segarkanTagihanJatuhTempo(Boolean(opts.paksa));
    };

    btnNotif?.addEventListener('click', (e) => {
      e.stopPropagation();
      haptic.light();
      if (typeof this._tutupAppearancePopover === 'function') this._tutupAppearancePopover();
      const willOpen = !popNotif?.classList.contains('is-open');
      if (willOpen) {
        renderNotifPopover();
        popNotif?.classList.add('is-open');
        btnNotif.setAttribute('aria-expanded', 'true');
        segarkanTagihanJatuhTempo(false);
      } else {
        tutupNotifPopover();
      }
    });

    $('#btn-close-notif')?.addEventListener('click', () => tutupNotifPopover());
    $('#btn-refresh-notif')?.addEventListener('click', () => {
      haptic.light();
      renderNotifPopover();
      segarkanTagihanJatuhTempo(true);
      showToast('Peringatan operasional diperbarui.', 'info', 1600);
    });
    $('#btn-notif-goto-dashboard')?.addEventListener('click', () => {
      tutupNotifPopover();
      this.goTo('#/dashboard');
    });

    document.addEventListener('click', (e) => {
      if (!popNotif?.classList.contains('is-open')) return;
      if (popNotif.contains(e.target) || btnNotif?.contains(e.target)) return;
      tutupNotifPopover();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && popNotif?.classList.contains('is-open')) tutupNotifPopover();
    });

    // ---- Checklist Mulai Cepat Toko Baru (Smart Onboarding) ----
    const renderOnboardingChecklist = () => {
      const bar = $('#onboarding-bar');
      if (!bar) return;

      const user = store.get('user');
      const token = store.get('token');
      const routeId = this.currentRoute?.id || '';
      const ruteDikecualikan = ['sistem', 'desainsistem', 'lisensi-admin', 'lainnya'];

      if (!user || !token || user.role !== 'owner' || ruteDikecualikan.includes(routeId)) {
        bar.classList.remove('is-visible');
        bar.innerHTML = '';
        return;
      }

      const kodeToko = ambilKodeTokoAktif() || 'DEFAULT';
      const dismissKey = `pos_onb_dismiss_${kodeToko}`;
      const collapseKey = `pos_onb_collapse_${kodeToko}`;
      const printerKey = `pos_onb_printer_${kodeToko}`;
      const saleKey = `pos_onb_sale_${kodeToko}`;

      if (safeGetLS(dismissKey) === '1') {
        bar.classList.remove('is-visible');
        bar.innerHTML = '';
        return;
      }

      const produkAktif = ambilSemuaProdukLokalAktif();
      // Tunggu sampai katalog awal selesai dimuat agar tidak muncul sekilas lalu hilang pada toko lama
      if (!Array.isArray(produkAktif)) {
        bar.classList.remove('is-visible');
        return;
      }

      const toko = store.get('toko') || {};
      const peng = store.get('pengaturan') || {};
      const punyaIdentitas = Boolean((toko.alamat || peng.toko_alamat) && (toko.hp || peng.toko_hp));
      const jumlahProduk = produkAktif.length;

      // Toko lama / akun demo yang sudah mapan (>= 5 produk & identitas terisi) tidak perlu diganggu onboarding
      if (jumlahProduk >= 5 && punyaIdentitas) {
        safeSetLS(dismissKey, '1');
        bar.classList.remove('is-visible');
        bar.innerHTML = '';
        return;
      }

      const step1Done = punyaIdentitas || Boolean(store.getLogoToko());
      const step2Done = jumlahProduk > 0;
      const step3Done = safeGetLS(printerKey) === '1' || Boolean(safeGetLS('pos_printer_paper_width'));
      const step4Done = safeGetLS(saleKey) === '1';

      const steps = [
        {
          id: 'profil',
          done: step1Done,
          title: 'Lengkapi Profil & Logo Toko',
          sub: 'Nama, alamat, WA & logo untuk struk',
          aksi: () => this.goTo('#/pengaturan')
        },
        {
          id: 'produk',
          done: step2Done,
          title: 'Tambah Produk Pertama',
          sub: 'Input manual atau import dari Excel',
          aksi: () => this.goTo('#/produk')
        },
        {
          id: 'printer',
          done: step3Done,
          title: 'Atur & Uji Printer Struk',
          sub: 'USB PC, Bluetooth HP, atau Cetak A5',
          aksi: () => {
            safeSetLS(printerKey, '1');
            bukaKoneksiPrinterLazy();
            renderOnboardingChecklist();
          }
        },
        {
          id: 'transaksi',
          done: step4Done,
          title: 'Coba Transaksi Pertama',
          sub: 'Buka kasir & cetak nota uji coba',
          aksi: () => this.goTo('#/pos')
        }
      ];

      const selesaiCount = steps.filter((s) => s.done).length;
      if (selesaiCount >= steps.length) {
        safeSetLS(dismissKey, '1');
        bar.classList.remove('is-visible');
        bar.innerHTML = '';
        return;
      }

      const pct = Math.round((selesaiCount / steps.length) * 100);
      const isCollapsed = safeGetLS(collapseKey) === '1';

      bar.innerHTML = `
        <div class="onboarding-card ${isCollapsed ? 'is-collapsed' : ''}" id="onboarding-card-inner">
          <div class="onboarding-head">
            <div class="onboarding-head-left">
              <span class="onboarding-badge">Mulai Cepat • ${selesaiCount}/${steps.length}</span>
              <span class="onboarding-title">Siapkan Toko Anda dalam 4 Langkah</span>
            </div>
            <div class="row" style="gap: 4px;">
              <button type="button" class="btn btn-ghost btn-xs" id="btn-onb-toggle">${isCollapsed ? 'Tampilkan' : 'Ringkas'}</button>
              <button type="button" class="btn btn-ghost btn-icon btn-xs" id="btn-onb-dismiss" title="Sembunyikan Panduan Mulai Cepat" aria-label="Tutup Panduan">${ICONS.x}</button>
            </div>
          </div>
          <div class="onboarding-progress-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
            <div class="onboarding-progress-fill" style="width: ${pct}%;"></div>
          </div>
          <div class="onboarding-steps">
            ${steps.map((s) => `
              <button type="button" class="onboarding-step ${s.done ? 'is-done' : ''}" data-onb-step="${s.id}">
                <span class="onboarding-step-check">${ICONS.check}</span>
                <span class="onboarding-step-text">
                  <span class="onboarding-step-title">${escapeHtml(s.title)}</span>
                  <span class="onboarding-step-sub">${escapeHtml(s.sub)}</span>
                </span>
              </button>
            `).join('')}
          </div>
        </div>
      `;
      bar.classList.add('is-visible');

      bar.querySelector('#btn-onb-toggle')?.addEventListener('click', () => {
        haptic.light();
        const nextCol = safeGetLS(collapseKey) !== '1';
        safeSetLS(collapseKey, nextCol ? '1' : '0');
        renderOnboardingChecklist();
      });

      bar.querySelector('#btn-onb-dismiss')?.addEventListener('click', () => {
        haptic.light();
        safeSetLS(dismissKey, '1');
        bar.classList.remove('is-visible');
        bar.innerHTML = '';
        showToast('Panduan Mulai Cepat disembunyikan.', 'info', 2000);
      });

      bar.querySelectorAll('[data-onb-step]').forEach((btn) => {
        btn.addEventListener('click', () => {
          haptic.light();
          const sid = btn.getAttribute('data-onb-step');
          const found = steps.find((x) => x.id === sid);
          if (found && typeof found.aksi === 'function') found.aksi();
        });
      });
    };

    this.renderOnboardingChecklist = renderOnboardingChecklist;

    window.addEventListener('pos-bootstrap-ready', () => {
      renderNotifPopover();
      renderOnboardingChecklist();
    });

    window.addEventListener('pos-sale-completed', () => {
      const kodeToko = ambilKodeTokoAktif() || 'DEFAULT';
      safeSetLS(`pos_onb_sale_${kodeToko}`, '1');
      renderNotifPopover();
      renderOnboardingChecklist();
    });

    store.subscribe('toko', () => renderOnboardingChecklist());
    store.subscribe('pengaturan', () => renderOnboardingChecklist());
    let _notifUserKey = '';
    store.subscribe('user', (u) => {
      // Reset cache tagihan & tutup semua popover saat logout / ganti akun / ganti toko
      // agar data jatuh tempo toko sebelumnya tidak bocor ke sesi berikutnya.
      const key = u ? `${ambilKodeTokoAktif() || ''}::${u.id || u.username || ''}` : '';
      if (key !== _notifUserKey) {
        _notifUserKey = key;
        this._tagihanNotifCache = { fetchedAt: 0, piutangJatuh: 0, hutangJatuh: 0 };
      }
      if (!u) {
        [this._tutupNotifPopover, this._tutupAppearancePopover, this._tutupTabMenu, this._tutupRailPopout]
          .forEach((fn) => { try { if (typeof fn === 'function') fn(); } catch (_) { } });
      }
      renderNotifPopover();
      renderOnboardingChecklist();
    });

    // Jalankan evaluasi awal setelah boot selesai ringan
    window.setTimeout(() => {
      renderNotifPopover();
      renderOnboardingChecklist();
    }, 600);
  }

  /**
   * Enhancement Kenyamanan Global (v2.4.15):
   * 1. Tombol hapus cepat (x) otomatis di seluruh kotak pencarian (.input-group)
   * 2. Auto-center tab & solid scroll-edge cue untuk tab horizontal HP/Tablet
   */
  setupGlobalUxEnhancements() {
    const isSearchInput = (el) => {
      if (!el || el.tagName !== 'INPUT') return false;
      if (el.readOnly || el.disabled) return false;
      if (el.type === 'search') return true;
      if (el.type !== 'text') return false;
      const group = el.closest('.input-group');
      if (!group) return false;
      const ph = String(el.getAttribute('placeholder') || '').toLowerCase();
      const id = String(el.id || '').toLowerCase();
      return ph.includes('cari') || ph.includes('search') || ph.includes('filter') || id.includes('cari') || id.includes('search');
    };

    const ensureClearBtn = (inp) => {
      if (!isSearchInput(inp)) return;
      const group = inp.closest('.input-group');
      if (!group) return;
      let btn = group.querySelector(':scope > .input-clear-btn');
      if (!btn) {
        group.classList.add('has-clear-btn');
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'input-clear-btn';
        btn.setAttribute('aria-label', 'Kosongkan pencarian');
        btn.title = 'Kosongkan pencarian';
        btn.innerHTML = ICONS.x;
        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          haptic.light();
          inp.value = '';
          btn.classList.remove('is-visible');
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          inp.dispatchEvent(new Event('change', { bubbles: true }));
          inp.focus();
        });
        group.appendChild(btn);
      }
      btn.classList.toggle('is-visible', Boolean(inp.value && inp.value.length > 0));
    };

    document.addEventListener('input', (e) => ensureClearBtn(e.target), true);
    document.addEventListener('focusin', (e) => ensureClearBtn(e.target), true);

    const updateEdgeCue = (strip) => {
      if (!strip) return;
      const maxScroll = strip.scrollWidth - strip.clientWidth;
      if (maxScroll <= 4) {
        strip.removeAttribute('data-can-scroll-left');
        strip.removeAttribute('data-can-scroll-right');
        return;
      }
      strip.setAttribute('data-can-scroll-left', strip.scrollLeft > 4 ? 'true' : 'false');
      strip.setAttribute('data-can-scroll-right', strip.scrollLeft < maxScroll - 4 ? 'true' : 'false');
    };

    this.refreshScrollEdgeCues = () => {
      $$('#tabs-laporan, .segmented').forEach((strip) => {
        updateEdgeCue(strip);
        if (!strip.dataset.edgeCueBound) {
          strip.dataset.edgeCueBound = '1';
          strip.addEventListener('scroll', () => updateEdgeCue(strip), { passive: true });
        }
      });
    };

    document.addEventListener('click', (e) => {
      const tabBtn = e.target.closest('#tabs-laporan > button, .segmented > button, .pos-category-chips > button');
      if (!tabBtn) return;
      const strip = tabBtn.parentElement;
      if (strip && strip.scrollWidth > strip.clientWidth + 4) {
        try {
          tabBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        } catch (_) { }
        window.setTimeout(() => updateEdgeCue(strip), 240);
      }
    });

    window.addEventListener('resize', () => {
      this.refreshScrollEdgeCues();
    }, { passive: true });
  }

  perbaruiBadgeAntreanOffline() {
    const btn = $('#btn-offline-queue-top');
    const lbl = $('#lbl-offline-queue-top');
    const cnt = jumlahAntreanOffline();
    if (!btn || !lbl) return;
    btn.style.display = cnt > 0 ? 'inline-flex' : 'none';
    lbl.textContent = `Antrean (${cnt})`;
  }

  /**
   * Paket 4: Banner status koneksi tipis & non-intrusif di bawah Topbar
   */
  updateNetStatusBar(online, isInitial = false) {
    const bar = $('#net-status-bar');
    if (!bar) return;
    if (this._netBarTimer) {
      clearTimeout(this._netBarTimer);
      this._netBarTimer = null;
    }

    if (!online) {
      bar.className = 'net-status-bar is-offline';
      bar.innerHTML = `${ICONS.wifiOff}<span>Koneksi internet terputus — Mode Offline (data lokal aktif)</span>`;
    } else if (!isInitial) {
      bar.className = 'net-status-bar is-reconnected';
      bar.innerHTML = `${ICONS.wifi}<span>Kembali Online — Menyinkronkan data terbaru...</span>`;
      this._netBarTimer = setTimeout(() => {
        bar.className = 'net-status-bar';
        bar.innerHTML = '';
      }, 2600);
    } else {
      bar.className = 'net-status-bar';
      bar.innerHTML = '';
    }
  }

  /**
   * Paket 3 & 5: Topbar Scroll Elevation + Smart Scroll-to-Top FAB
   */
  setupScrollEnhancements() {
    const topbar = $('.topbar');
    const btnTop = $('#btn-scroll-top');
    let ticking = false;

    const updateOnScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      topbar?.classList.toggle('is-scrolled', y > 8);
      if (btnTop) {
        const bolehTampil = y > 360 && this.currentRoute?.id !== 'pos';
        btnTop.classList.toggle('is-visible', bolehTampil);
      }
      ticking = false;
    };

    window.addEventListener('scroll', () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateOnScroll);
      }
    }, { passive: true });

    btnTop?.addEventListener('click', () => {
      haptic.light();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /**
   * Paket 5: Mobile Pull-to-Refresh Native Gesture (Tarik dari puncak halaman)
   */
  setupPullToRefresh() {
    const pageContent = $('#page-content');
    const ptrEl = $('#ptr-indicator');
    const ptrLabel = $('#ptr-label');
    if (!pageContent || !ptrEl) return;

    const svgIcon = ptrEl.querySelector('svg');
    const THRESHOLD = 68;
    let startY = 0;
    let startX = 0;
    let pullDist = 0;
    let tracking = false;
    let crossedThreshold = false;

    pageContent.addEventListener('touchstart', (e) => {
      if (window.innerWidth >= 1024) return;
      if (this._isSyncing) return;
      if ((window.scrollY || 0) > 0) return;
      if (document.querySelector('.overlay') || $('#sidebar')?.classList.contains('is-mobile-open')) return;
      if (!e.touches || e.touches.length !== 1) return;
      if (e.target.closest('input, textarea, select, .table-native-scroll, .segmented')) return;

      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      pullDist = 0;
      tracking = true;
      crossedThreshold = false;
    }, { passive: true });

    pageContent.addEventListener('touchmove', (e) => {
      if (!tracking || !e.touches || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - startY;
      const dx = Math.abs(e.touches[0].clientX - startX);

      // Batalkan jika pengguna menggeser horizontal atau ke atas
      if (dy <= 0 || dx > dy) {
        if (pullDist > 0) {
          pullDist = 0;
          ptrEl.classList.remove('is-visible', 'is-ready');
          ptrEl.style.transform = 'translate3d(-50%, -64px, 0)';
        }
        if (dy < -8) tracking = false;
        return;
      }

      if ((window.scrollY || 0) > 0) {
        tracking = false;
        return;
      }

      pullDist = Math.min(dy * 0.5, 86);
      if (pullDist > 12) {
        ptrEl.classList.add('is-visible');
        const offsetY = Math.min(pullDist - 54, 18);
        ptrEl.style.transform = `translate3d(-50%, ${offsetY}px, 0)`;
        if (svgIcon) {
          svgIcon.style.transform = `rotate(${Math.round(pullDist * 3.2)}deg)`;
        }

        const siap = pullDist >= THRESHOLD;
        ptrEl.classList.toggle('is-ready', siap);
        if (ptrLabel) {
          ptrLabel.textContent = siap ? 'Lepas untuk menyinkronkan' : 'Tarik untuk segarkan';
        }
        if (siap && !crossedThreshold) {
          crossedThreshold = true;
          haptic.light();
        }
      }
    }, { passive: true });

    const resetPtr = () => {
      if (!tracking) return;
      tracking = false;
      const jalankan = pullDist >= THRESHOLD;
      pullDist = 0;

      if (jalankan) {
        ptrEl.classList.add('is-refreshing');
        if (ptrLabel) ptrLabel.textContent = 'Menyinkronkan...';
        this.sinkronkanDataGlobal().finally(() => {
          ptrEl.classList.remove('is-visible', 'is-ready', 'is-refreshing');
          ptrEl.style.transform = 'translate3d(-50%, -64px, 0)';
          if (svgIcon) svgIcon.style.transform = '';
        });
      } else {
        ptrEl.classList.remove('is-visible', 'is-ready');
        ptrEl.style.transform = 'translate3d(-50%, -64px, 0)';
        if (svgIcon) svgIcon.style.transform = '';
      }
    };

    pageContent.addEventListener('touchend', resetPtr, { passive: true });
    pageContent.addEventListener('touchcancel', resetPtr, { passive: true });
  }

  /**
   * Paket 6: Quick Command Palette (Ctrl+K) — Lompat cepat modul & aksi sistem
   */
  bukaCommandPalette() {
    // Abaikan jika lisensi terkunci, belum login, atau palette sudah terbuka
    const stLis = ambilStatusLisensiAktif();
    if (stLis && !stLis.diizinkan) return;
    if (!store.get('token') || document.getElementById('cmd-palette-input')) return;
    [this._tutupNotifPopover, this._tutupAppearancePopover, this._tutupTabMenu, this._tutupRailPopout]
      .forEach((fn) => { try { if (typeof fn === 'function') fn(); } catch (_) { } });

    const user = store.get('user');
    const userRole = user ? user.role : 'kasir';

    const daftarRute = ROUTES.filter((r) => {
      if (r.id === 'lainnya' || r.hiddenInMenu) return false;
      if (r.roles && !r.roles.includes(userRole)) return false;
      return true;
    }).map((r) => ({
      grup: 'Navigasi Modul',
      id: `route-${r.id}`,
      judul: r.title,
      sub: `${r.group} — ${r.shortTitle || r.title}`,
      kataKunci: `${r.title} ${r.shortTitle || ''} ${r.group} ${r.id}`.toLowerCase(),
      ikon: r.icon,
      hint: r.path.replace('#/', '/'),
      aksi: () => {
        this.goTo(r.path);
      }
    }));

    const aksiCepat = [
      {
        grup: 'Aksi Cepat',
        id: 'act-notif',
        judul: 'Buka Notifikasi & Peringatan Toko',
        sub: 'Cek stok habis, stok menipis, piutang/hutang jatuh tempo & antrean offline',
        kataKunci: 'notifikasi lonceng peringatan stok habis kritis jatuh tempo piutang hutang',
        ikon: ICONS.bell,
        hint: 'Notif',
        aksi: () => {
          $('#btn-notif-top')?.click();
        }
      },
      {
        grup: 'Aksi Cepat',
        id: 'act-sync',
        judul: 'Sinkronisasi Data Global',
        sub: 'Segarkan katalog, stok, & sesi dari server cloud',
        kataKunci: 'sinkron sync refresh reload muat ulang data server',
        ikon: ICONS.refresh,
        hint: 'F5',
        aksi: () => this.sinkronkanDataGlobal()
      },
      {
        grup: 'Aksi Cepat',
        id: 'act-printer',
        judul: 'Koneksi & Uji Printer Bluetooth',
        sub: 'Atur printer thermal 58mm/80mm & RawBT',
        kataKunci: 'printer bluetooth rawbt thermal cetak struk tes',
        ikon: ICONS.printer,
        hint: 'Print',
        aksi: () => bukaKoneksiPrinterLazy()
      },
      {
        grup: 'Aksi Cepat',
        id: 'act-theme',
        judul: 'Tema, Warna & Ukuran Huruf',
        sub: 'Pilih 6 warna aksen, suasana latar (Terang/Hangat/Gelap), jenis & ukuran huruf',
        kataKunci: 'tema theme warna color aksen gelap terang hangat dark light warm mode malam suasana font huruf ukuran teks aksesibilitas aa',
        ikon: ICONS.palette,
        hint: 'Tampilan',
        aksi: () => {
          bukaModalTemaWarna((cfg) => syncStatusBarWithTheme(cfg.theme));
        }
      },
      {
        grup: 'Aksi Cepat',
        id: 'act-toggle-dark',
        judul: getThemeConfig().theme === 'dark' ? 'Beralih ke Tema Terang Sejuk' : 'Beralih ke Tema Gelap Malam',
        sub: 'Ganti suasana layar terang/gelap seketika tanpa menutup pekerjaan',
        kataKunci: 'gelap terang dark light malam siang tema suasana',
        ikon: getThemeConfig().theme === 'dark' ? ICONS.sun : ICONS.moon,
        hint: 'Tema',
        aksi: () => {
          const next = getThemeConfig().theme === 'dark' ? 'light' : 'dark';
          setThemeMode(next);
          syncStatusBarWithTheme(next);
          showToast(next === 'dark' ? 'Tema Gelap Malam aktif.' : 'Tema Terang Sejuk aktif.', 'info', 1800);
        }
      },
      {
        grup: 'Aksi Cepat',
        id: 'act-density',
        judul: getDensityMode() === 'compact' ? 'Ubah Tampilan ke Mode Nyaman (Standar)' : 'Aktifkan Mode Rapat (Compact ERP)',
        sub: 'Atur kerapatan tabel, kartu & form desktop ala ERP (tersimpan per perangkat)',
        kataKunci: 'rapat compact erp dense nyaman kerapatan tampilan tabel padat accurate',
        ikon: ICONS.density,
        hint: getDensityMode() === 'compact' ? 'Rapat' : 'Nyaman',
        aksi: () => {
          const next = toggleDensityMode();
          showToast(
            next === 'compact'
              ? 'Mode Rapat (Compact ERP) diaktifkan.'
              : 'Mode Nyaman (Standar) diaktifkan.',
            'info',
            2000
          );
        }
      }
    ];

    const semuaItem = [...daftarRute, ...aksiCepat];

    const modal = showModal({
      title: 'Lompat Cepat Menu & Aksi',
      size: 'sm',
      body: `
        <div class="cmd-palette-wrap">
          <div class="input-group">
            <span class="input-icon">${ICONS.search}</span>
            <input type="search" id="cmd-palette-input" class="input" placeholder="Ketik nama menu atau aksi (cth: stok, biaya, printer)..." autocomplete="off" data-autofocus>
          </div>
          <div class="cmd-palette-list" id="cmd-palette-list" role="listbox"></div>
          <div class="cmd-palette-foot">
            <span>Gunakan panah atas/bawah & Enter untuk memilih</span>
            <span class="mono">Esc tutup</span>
          </div>
        </div>
      `
    });

    const inputEl = modal.el.querySelector('#cmd-palette-input');
    const listEl = modal.el.querySelector('#cmd-palette-list');
    let hasilFilter = semuaItem;
    let indeksAktif = 0;

    const jalankanItem = (item) => {
      if (!item) return;
      haptic.light();
      modal.close();
      setTimeout(() => item.aksi(), 40);
    };

    const renderDaftar = () => {
      const q = (inputEl.value || '').trim().toLowerCase();
      hasilFilter = q
        ? semuaItem.filter((it) => it.kataKunci.includes(q) || it.judul.toLowerCase().includes(q) || it.sub.toLowerCase().includes(q))
        : semuaItem;

      if (indeksAktif >= hasilFilter.length) indeksAktif = 0;

      if (!hasilFilter.length) {
        listEl.innerHTML = `<div class="cat-picker-empty">Menu atau aksi "${escapeHtml(inputEl.value)}" tidak ditemukan.</div>`;
        return;
      }

      let html = '';
      let grupTerakhir = '';
      hasilFilter.forEach((it, idx) => {
        if (it.grup !== grupTerakhir) {
          grupTerakhir = it.grup;
          html += `<div class="cmd-palette-group">${escapeHtml(grupTerakhir)}</div>`;
        }
        html += `
          <button type="button" class="cmd-palette-item ${idx === indeksAktif ? 'is-selected' : ''}" data-idx="${idx}" role="option" aria-selected="${idx === indeksAktif}">
            <span class="cmd-palette-icon">${it.ikon}</span>
            <span class="cmd-palette-meta">
              <span class="cmd-palette-title">${escapeHtml(it.judul)}</span>
              <span class="cmd-palette-sub">${escapeHtml(it.sub)}</span>
            </span>
            <span class="cmd-palette-hint">${escapeHtml(it.hint)}</span>
          </button>
        `;
      });

      listEl.innerHTML = html;
      listEl.querySelectorAll('.cmd-palette-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-idx'));
          jalankanItem(hasilFilter[idx]);
        });
      });
    };

    inputEl.addEventListener('input', () => {
      indeksAktif = 0;
      renderDaftar();
    });

    inputEl.addEventListener('keydown', (e) => {
      if (!hasilFilter.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        indeksAktif = (indeksAktif + 1) % hasilFilter.length;
        renderDaftar();
        listEl.querySelector('.cmd-palette-item.is-selected')?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        indeksAktif = (indeksAktif - 1 + hasilFilter.length) % hasilFilter.length;
        renderDaftar();
        listEl.querySelector('.cmd-palette-item.is-selected')?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        jalankanItem(hasilFilter[indeksAktif]);
      }
    });

    renderDaftar();
  }

  getBackNavController() {
    return {
      getCurrentPath: () => (this.currentRoute && this.currentRoute.path) || '#/pos',
      canGoBack: () => {
        if (this._navStack.length > 1) return true;
        return Boolean(this.currentRoute && this.currentRoute.path !== '#/pos');
      },
      goBack: () => {
        if (this._navStack.length > 1) {
          this._navStack.pop();
        }
        const prevPath = this._navStack[this._navStack.length - 1] || '#/pos';
        this._isPoppingNav = true;
        try {
          window.history.replaceState(window.history.state, '', prevPath);
        } catch (_) { }
        this.navigate(prevPath);
        this._isPoppingNav = false;
      },
      goToRoot: () => {
        this._navStack = ['#/pos'];
        this._isPoppingNav = true;
        try {
          window.history.replaceState(window.history.state, '', '#/pos');
        } catch (_) { }
        this.navigate('#/pos');
        this._isPoppingNav = false;
      }
    };
  }

  goTo(targetHash) {
    const rute = cariRute(targetHash);
    if (!rute) return;
    try {
      window.history.replaceState(window.history.state, '', rute.path);
    } catch (_) { }
    this.navigate(rute.path);
  }

  initRouter() {
    const handleRoute = () => {
      const hash = window.location.hash || '#/pos';
      this.navigate(hash);
    };

    // Intersep klik tautan internal (#/...) agar memakai replaceState + stack navigasi rapi
    // (mencegah riwayat browser menumpuk & lompat-lompat saat tombol Kembali ditekan)
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = e.target && typeof e.target.closest === 'function' ? e.target.closest('a[href^="#/"]') : null;
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (!href) return;
      e.preventDefault();
      this.goTo(href);
    });

    window.addEventListener('hashchange', handleRoute);
    handleRoute();
  }

  navigate(hash) {
    const rute = cariRute(hash);

    // Proteksi keras: bila lisensi terkunci, blokir seluruh rute selain Panel Super Admin (#/lisensi-admin)
    const statusLis = ambilStatusLisensiAktif();
    if (statusLis && !statusLis.diizinkan && rute.id !== 'lisensi-admin') {
      tampilkanLayarKunciLisensi(statusLis, () => window.location.reload());
      return;
    }

    // Kelola stack navigasi deterministik & bebas loop (ala aplikasi native profesional)
    if (!this._isPoppingNav) {
      const BOTTOM_TABS = new Set(['#/pos', '#/dashboard', '#/produk', '#/pembelian', '#/lainnya']);
      if (rute.path === '#/pos') {
        this._navStack = ['#/pos'];
      } else if (BOTTOM_TABS.has(rute.path)) {
        this._navStack = ['#/pos', rute.path];
      } else {
        const existingIdx = this._navStack.indexOf(rute.path);
        if (existingIdx !== -1) {
          this._navStack = this._navStack.slice(0, existingIdx + 1);
        } else {
          this._navStack.push(rute.path);
        }
      }
    }

    this.currentRoute = rute;
    if (typeof this._tutupAppearancePopover === 'function') this._tutupAppearancePopover();
    if (typeof this._tutupNotifPopover === 'function') this._tutupNotifPopover();
    if (typeof this._tutupTabMenu === 'function') this._tutupTabMenu();
    if (typeof this._tutupRailPopout === 'function') this._tutupRailPopout();
    $('#btn-scroll-top')?.classList.remove('is-visible');
    $('.topbar')?.classList.remove('is-scrolled');

    $$('.rail-cat-btn').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-rail-group') === rute.group);
    });

    const crumbEl = $('#topbar-crumb');
    if (crumbEl) {
      crumbEl.textContent = (rute.group && rute.group !== 'Navigasi') ? rute.group : '';
    }

    const titleEl = $('#topbar-title');
    if (titleEl) titleEl.textContent = rute.title;

    if (typeof this.daftarkanTabWorkspace === 'function') this.daftarkanTabWorkspace(rute);

    window.setTimeout(() => {
      if (typeof this.refreshScrollEdgeCues === 'function') this.refreshScrollEdgeCues();
      if (typeof this.renderOnboardingChecklist === 'function') this.renderOnboardingChecklist();
      if (typeof this.perbaruiNotifikasiPintar === 'function') this.perbaruiNotifikasiPintar();
    }, 180);

    // Perbarui judul tab/browser secara dinamis sesuai identitas toko
    const namaToko = store.getNamaToko ? store.getNamaToko() : 'POS Toko';
    document.title = `${rute.title} | ${namaToko}`;

    $$('.nav-link, .bottomnav-link').forEach((link) => {
      if (link.getAttribute('data-path') === rute.path) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });

    // Validasi Sesi & Hak Akses Rute
    const rutePublik = ['sistem', 'desainsistem', 'lisensi-admin'];
    if (!rutePublik.includes(rute.id)) {
      const sudahLoginSebelumnya = Boolean(store.get('token') && store.get('user') && !store.get('user').wajib_ganti_pin);
      pastikanLogin((user) => {
        // Jalankan bootstrap penuh hanya saat transisi baru login (hindari tembak ulang 8-sheet di tiap pindah menu!)
        if (!sudahLoginSebelumnya) {
          this.jalankanBootstrap({ skipCache: true }).catch(() => { });
        }
        this.cekIzinDanRender(rute, user);
      });
      return;
    }

    const user = store.get('user');
    this.cekIzinDanRender(rute, user);
  }

  cekIzinDanRender(rute, user) {
    const content = $('#page-content');
    if (!content) return;

    // Periksa apakah peran user diizinkan mengakses rute ini
    if (rute.roles && user && !rute.roles.includes(user.role)) {
      showToast(`Akses ke halaman "${rute.title}" dibatasi untuk peran: ${rute.roles.join(', ')}.`, 'warning', 4000);
      this.goTo('#/pos');
      return;
    }

    // Periksa batasan paket Basic vs Bisnis Pro (data lama tetap aman di database)
    if (apakahRuteProTerkunci(rute.id)) {
      if (typeof this._activeCleanup === 'function') {
        try { this._activeCleanup(); } catch (_) { }
        this._activeCleanup = null;
      }
      content.innerHTML = `
        <div class="stack" style="max-width: 620px; margin: var(--sp-4) auto; gap: var(--sp-4);">
          <div class="card card-body stack" style="gap: var(--sp-3); text-align: center; padding: var(--sp-6);">
            <div style="margin: 0 auto; width: 56px; height: 56px; border-radius: var(--radius-xl); background: var(--primary-soft); color: var(--primary); display: grid; place-items: center;">
              ${ICONS.sparkles}
            </div>
            <div>
              <span class="badge badge-warning">FITUR PAKET BISNIS PRO / TOKO PRIORITAS</span>
              <h2 style="margin-top: var(--sp-2);">${escapeHtml(rute.title)}</h2>
              <p class="text-sm text-muted" style="margin-top: 6px; line-height: 1.6;">
                Modul <strong>${escapeHtml(rute.title)}</strong> tersedia khusus pada <strong>Paket Bisnis Pro / Toko Prioritas (Promo Rp 99.000/bulan)</strong>.
                Seluruh data lama Anda tetap tersimpan 100% aman di database cloud PostgreSQL dan langsung aktif kembali setelah berlangganan.
              </p>
            </div>
            <div class="row" style="justify-content: center; gap: var(--sp-2); flex-wrap: wrap; margin-top: var(--sp-2);">
              <button type="button" class="btn btn-primary" id="btn-gate-upgrade-pro">
                ${ICONS.award}
                <span>Upgrade ke Bisnis Pro (Rp 99.000/bln)</span>
              </button>
              <a href="#/pos" class="btn btn-secondary" style="text-decoration: none;">
                ${ICONS.cashier}
                <span>Kembali ke Kasir POS</span>
              </a>
            </div>
          </div>
        </div>
      `;
      content.querySelector('#btn-gate-upgrade-pro')?.addEventListener('click', () => {
        bukaModalUpgradePro(`Modul "${rute.title}" membutuhkan Paket Bisnis Pro / Toko Prioritas (Promo Rp 99.000/bulan).`);
      });
      return;
    }

    this.renderPage(rute);
  }

  renderPage(rute) {
    const content = $('#page-content');
    if (!content) return;

    // Bersihkan listener & resource modul sebelumnya agar bebas memory/event leak
    if (typeof this._activeCleanup === 'function') {
      try {
        this._activeCleanup();
      } catch (err) {
        console.warn('Cleanup modul sebelumnya gagal:', err);
      }
      this._activeCleanup = null;
    }

    const renderToken = ++this._renderSeq;

    // Pastikan kunci scroll modal tidak pernah tertinggal saat berpindah halaman di perangkat HP
    if (!document.querySelector('.overlay:not(.keluar)')) {
      document.documentElement.classList.remove('pos-modal-open');
    }

    window.scrollTo(0, 0);
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;

    content.classList.remove('masuk');
    requestAnimationFrame(() => {
      content.classList.add('masuk');
    });

    const isPos = rute && rute.id === 'pos';
    document.body.classList.toggle('pos-route-active', isPos);
    const appEl = document.querySelector('.app');
    if (appEl) {
      appEl.classList.toggle('pos-mode', isPos);
    }
    content.classList.toggle('pos-content-locked', isPos);

    const attachCleanup = (maybeCleanup) => {
      if (typeof maybeCleanup === 'function') {
        if (renderToken === this._renderSeq) {
          this._activeCleanup = maybeCleanup;
        } else {
          try { maybeCleanup(); } catch (_) { }
        }
      } else if (maybeCleanup && typeof maybeCleanup.then === 'function') {
        maybeCleanup.then((fn) => {
          if (typeof fn !== 'function') return;
          if (renderToken === this._renderSeq) {
            this._activeCleanup = fn;
          } else {
            try { fn(); } catch (_) { }
          }
        }).catch(() => { });
      }
    };

    if (rute.id === 'sistem') {
      this.renderHalamanSistem(content);
      return;
    }
    if (rute.id === 'desainsistem') {
      this.renderHalamanDesainSistem(content);
      return;
    }
    if (rute.id === 'lainnya') {
      this.renderHalamanLainnya(content);
      return;
    }

    if (ROUTE_MODULE_LOADERS[rute.id]) {
      const cachedRender = loadedRouteModules.get(rute.id);
      if (cachedRender) {
        attachCleanup(cachedRender(content));
        return;
      }

      content.innerHTML = renderSkeleton(3);
      loadRouteModule(rute.id)
        .then((renderFn) => {
          if (renderToken !== this._renderSeq) return;
          if (typeof renderFn === 'function') {
            attachCleanup(renderFn(content));
          } else {
            this.renderPlaceholder(content, rute);
          }
        })
        .catch((err) => {
          if (renderToken !== this._renderSeq) return;
          console.error(`Gagal memuat modul ${rute.id}:`, err);
          content.innerHTML = renderError({
            title: `Gagal Memuat Modul ${rute.title}`,
            message: err?.message || 'Periksa koneksi internet Anda lalu muat ulang halaman.',
            retryAction: `<button type="button" class="btn btn-primary btn-sm" id="btn-retry-lazy-mod">${ICONS.refresh} Coba Lagi</button>`
          });
          content.querySelector('#btn-retry-lazy-mod')?.addEventListener('click', () => {
            this.renderPage(rute);
          });
        });
      return;
    }

    this.renderPlaceholder(content, rute);
  }

  /* ======================================================================== */
  /* HALAMAN STATUS SISTEM                                                    */
  /* ======================================================================== */
  renderHalamanSistem(container) {
    container.innerHTML = `
      <div class="stack">
        <div class="page-header">
          <div>
            <h2>Status &amp; Diagnostik Sistem</h2>
            <p>Status paket SaaS, konektivitas cloud database PostgreSQL, dan perawatan cache perangkat</p>
          </div>
          <div class="row" style="gap: var(--sp-2);">
            <button type="button" class="btn btn-secondary btn-sync" id="btn-sync-sistem">
              ${ICONS.refresh}
              <span>Sinkron Data Global</span>
            </button>
            <button type="button" class="btn btn-primary" id="btn-ping-sistem">
              ${ICONS.database}
              <span>Uji Koneksi Server</span>
            </button>
          </div>
        </div>

        ${(() => {
        const stLis = ambilStatusLisensiAktif();
        const kodeAktif = ambilKodeTokoAktif();
        const isPro = Boolean(stLis?.is_pro);
        const isTrial = Boolean(stLis?.is_trial);
        const badgeClass = isTrial ? 'badge-info' : (isPro ? 'badge-success' : 'badge-warning');
        return `
            <div class="card card-body stack" style="gap: var(--sp-3);">
              <div class="row-between" style="flex-wrap: wrap; gap: var(--sp-2); align-items: center;">
                <div>
                  <div class="fw-bold" style="font-size: var(--fs-md);">Status Paket SaaS &amp; Kode Toko</div>
                  <div class="text-xs text-muted">
                    ${kodeAktif
            ? `Kode Toko: <strong class="mono">${escapeHtml(kodeAktif)}</strong>${stLis.nama_toko ? ` • ${escapeHtml(stLis.nama_toko)}` : ''}${stLis.berakhir_pada ? ` • Aktif s/d <strong class="mono">${escapeHtml(stLis.berakhir_pada)}</strong>` : ' • Gratis Selamanya'}`
            : 'Belum login ke Kode Toko — semua toko menggunakan sistem SaaS yang sama.'}
                  </div>
                </div>
                <span class="badge ${badgeClass}">
                  ${escapeHtml(stLis?.label_paket || 'Paket Basic (Gratis)')}
                </span>
              </div>
              ${!isPro || isTrial ? `
                <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
                  <button type="button" class="btn btn-primary btn-sm" id="btn-sistem-upgrade-pro">
                    ${ICONS.sparkles}
                    <span>Upgrade ke Bisnis Pro (Rp 99.000/bln)</span>
                  </button>
                </div>
              ` : ''}
            </div>
          `;
      })()}

        <div id="hasil-diagnostik" class="stack">
          <div class="card card-body">
            <div class="row-between">
              <div>
                <div class="fw-semibold">Status Cloud Server (Supabase PostgreSQL)</div>
                <div class="text-sm text-muted">Klik tombol "Uji Koneksi Server" untuk memverifikasi latensi &amp; kesiapan database.</div>
              </div>
              <span class="badge badge-info">SaaS Cloud</span>
            </div>
          </div>
        </div>

        <!-- Banner Pintar Status Aplikasi / Update / Unduh -->
        ${this.renderBannerAppHtml(true)}

        <!-- Panel Perawatan, Cache & Optimasi Performa -->
        <div class="card card-body stack" id="panel-perawatan-sistem">
          <div class="row-between" style="flex-wrap: wrap; gap: var(--sp-2); align-items: center;">
            <div>
              <div class="fw-bold" style="font-size: var(--fs-md);">Perawatan &amp; Optimasi Performa</div>
              <div class="text-xs text-muted">Pantau cache lokal dan bersihkan memori usang di perangkat ini</div>
            </div>
            <span class="badge badge-info" id="badge-env-mode">${this.isAppInstalled() ? 'Mode Aplikasi' : 'Mode Web Browser'}</span>
          </div>

          <div class="grid-3" id="stats-perawatan-lokal" style="gap: var(--sp-2);"></div>

          <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-bersihkan-cache-lokal">
              ${ICONS.refresh}
              <span>Bersihkan Cache Lokal</span>
            </button>
            ${!CONFIG.SAAS_MODE && store.get('user') && (store.get('user').role === 'owner' || store.get('user').role === 'admin') ? `
              <button type="button" class="btn btn-primary btn-sm" id="btn-maintenance-server">
                ${ICONS.database}
                <span>Jalankan Perawatan Server &amp; Database</span>
              </button>
            ` : ''}
          </div>

          <div id="hasil-maintenance-server"></div>
        </div>
      </div>
    `;

    this.pasangEventBanner(container.querySelector('#banner-app-install-update'));

    $('#btn-sistem-upgrade-pro', container)?.addEventListener('click', () => {
      bukaModalUpgradePro();
    });

    const statsPerawatanEl = $('#stats-perawatan-lokal', container);
    const renderStatsPerawatan = () => {
      if (!statsPerawatanEl) return;
      const st = getApiCacheStats();
      const swAktif = Boolean('serviceWorker' in navigator && navigator.serviceWorker.controller);
      statsPerawatanEl.innerHTML = `
        <div class="card card-body" style="background: var(--surface-2); padding: var(--sp-3); border: 1px solid var(--border);">
          <div class="text-xs text-muted">Turbo Cache (RAM &amp; IndexedDB)</div>
          <div class="fw-bold mono" style="font-size: var(--fs-md); margin-top: 2px;">${st.freshEntries} segar / ${st.totalEntries} entri</div>
          <div class="text-xs text-muted">${st.idbSupported ? `IndexedDB: ${st.idbEntries} entri (${st.idbKB} KB)` : `LocalStorage: ${st.persistedKB} KB`}</div>
        </div>
        <div class="card card-body" style="background: var(--surface-2); padding: var(--sp-3); border: 1px solid var(--border);">
          <div class="text-xs text-muted">Indeks Katalog 0ms &amp; Modul</div>
          <div class="fw-bold" style="font-size: var(--fs-md); margin-top: 2px; color: ${st.hasLocalCatalog ? 'var(--success-text)' : 'var(--text-muted)'};">${st.hasLocalCatalog ? 'Turbo Aktif (0ms)' : 'Menunggu Sync'}</div>
          <div class="text-xs text-muted">Modul dimuat: ${loadedRouteModules.size} / ${Object.keys(ROUTE_MODULE_LOADERS).length} • LS ${st.totalStorageKB} KB</div>
        </div>
        <div class="card card-body" style="background: var(--surface-2); padding: var(--sp-3); border: 1px solid var(--border);">
          <div class="text-xs text-muted">Service Worker Offline</div>
          <div class="fw-bold" style="font-size: var(--fs-md); margin-top: 2px; color: ${swAktif ? 'var(--success-text)' : 'var(--text-muted)'};">${swAktif ? 'Aktif (Cache-First)' : 'Mode Standar'}</div>
          <div class="text-xs text-muted">Versi v${CONFIG.VERSION || '2.4.6'}</div>
        </div>
      `;
    };
    renderStatsPerawatan();

    $('#btn-bersihkan-cache-lokal', container)?.addEventListener('click', async () => {
      const btn = $('#btn-bersihkan-cache-lokal', container);
      if (btn) btn.disabled = true;
      try {
        invalidateApiCache();
        forceNextApiCallsFresh(3000);
        let swDeleted = 0;
        if ('caches' in window) {
          const keys = await caches.keys();
          const currentPrefix = `pos-kasir-static-v${CONFIG.VERSION || ''}`;
          for (const k of keys) {
            if (k !== currentPrefix && k !== 'pos-kasir-images-v1') {
              await caches.delete(k);
              swDeleted++;
            }
          }
        }
        renderStatsPerawatan();
        showToast(
          swDeleted > 0
            ? `Cache lokal & ${swDeleted} cache lama dibersihkan! Sesi & keranjang tetap aman.`
            : 'Cache API lokal berhasil dibersihkan! Data segar akan dimuat otomatis.',
          'success',
          3200
        );
      } catch (err) {
        showToast('Gagal membersihkan cache: ' + (err.message || err), 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    $('#btn-maintenance-server', container)?.addEventListener('click', async () => {
      const btn = $('#btn-maintenance-server', container);
      const outEl = $('#hasil-maintenance-server', container);
      if (btn) {
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
      }
      if (outEl) {
        outEl.innerHTML = `<div class="row text-sm text-muted" style="gap: 8px;"><div class="spinner-sm"></div><span>Membersihkan cache server &amp; sesi kedaluwarsa...</span></div>`;
      }
      const mulai = Date.now();
      try {
        const res = await apiCall('sistem.maintenance', {}, { skipCache: true });
        const durasi = Date.now() - mulai;
        invalidateApiCache();
        renderStatsPerawatan();
        const r = res?.ringkasan_db || {};
        if (outEl) {
          outEl.innerHTML = `
            <div class="card card-body stack-sm" style="background: var(--surface-2); border: 1px solid var(--border); padding: var(--sp-3);">
              <div class="row-between">
                <span class="badge badge-success">Perawatan Selesai (${durasi} ms)</span>
                <span class="text-xs text-muted mono">${escapeHtml(res?.waktu_server || '')}</span>
              </div>
              <dl class="kv" style="margin-top: 4px;">
                <dt>Cache Server Disegarkan</dt>
                <dd>${res?.cache_dibersihkan ?? 0} tabel master + pengaturan</dd>
                <dt>Sesi Kedaluwarsa Dibersihkan</dt>
                <dd>${res?.sesi_dibersihkan ?? 0} sesi lama</dd>
                <dt>Nota Historis Disinkronkan</dt>
                <dd>${res?.nota_diperbaiki ?? 0} nota diperbaiki</dd>
                <dt>Data Aktif Database</dt>
                <dd class="mono text-xs">Produk: ${r.produk ?? 0} • Kategori: ${r.kategori ?? 0} • Pelanggan: ${r.pelanggan ?? 0} • Penjualan: ${r.penjualan ?? 0} • Sesi Aktif: ${r.sesi_aktif ?? 0}</dd>
              </dl>
            </div>
          `;
        }
        showToast('Perawatan server & penyegaran cache database berhasil!', 'success');
      } catch (err) {
        if (outEl) {
          outEl.innerHTML = `<div class="alert alert-danger">${ICONS.alertTriangle}<div>${escapeHtml(err.message || 'Gagal menjalankan perawatan server.')}</div></div>`;
        }
        showToast(err.message || 'Gagal menjalankan perawatan server', 'error');
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.removeAttribute('aria-busy');
        }
      }
    });

    $('#btn-percantik-spreadsheet', container)?.addEventListener('click', async () => {
      const btn = $('#btn-percantik-spreadsheet', container);
      const outEl = $('#hasil-maintenance-server', container);
      if (btn) {
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
      }
      const mulai = Date.now();
      const batchSize = 6;
      let offset = 0;
      let selesai = false;
      let totalSkema = 38;
      let waktuServer = '';
      const semuaMigrasi = [];

      const renderProgres = (sudah, total, daftarAktif) => {
        if (!outEl) return;
        const pct = total > 0 ? Math.min(100, Math.round((sudah / total) * 100)) : 0;
        outEl.innerHTML = `
          <div class="card card-body stack-sm" style="background: var(--surface-2); border: 1px solid var(--border); padding: var(--sp-3);">
            <div class="row-between items-center">
              <div class="row text-sm fw-semibold" style="gap: 8px;">
                <div class="spinner-sm"></div>
                <span>Menata &amp; menyinkronkan Spreadsheet (${sudah} / ${total} sheet)...</span>
              </div>
              <span class="badge badge-info mono">${pct}%</span>
            </div>
            <div style="height: 8px; background: var(--surface-3); border-radius: var(--radius-full); overflow: hidden;">
              <div style="height: 100%; width: ${pct}%; background: var(--primary); transition: width 0.25s ease;"></div>
            </div>
            ${daftarAktif ? `<div class="text-xs text-muted">Batch selesai: ${escapeHtml(daftarAktif)}</div>` : ''}
          </div>
        `;
      };

      renderProgres(0, totalSkema, '');
      try {
        let guard = 0;
        while (!selesai && guard < 15) {
          guard++;
          const res = await apiCall('sistem.percantikSheet', { offset, batch_size: batchSize }, { skipCache: true });
          totalSkema = res?.total_skema || totalSkema;
          waktuServer = res?.waktu_server || waktuServer;
          if (Array.isArray(res?.migrasi) && res.migrasi.length) {
            semuaMigrasi.push(...res.migrasi);
          }
          offset = Number(res?.next_offset || (offset + batchSize));
          selesai = Boolean(res?.selesai || offset >= totalSkema);
          const namaBatch = Array.isArray(res?.sheet_diproses) ? res.sheet_diproses.join(', ') : '';
          renderProgres(Math.min(offset, totalSkema), totalSkema, namaBatch);
        }

        const durasiDetik = ((Date.now() - mulai) / 1000).toFixed(1);
        if (outEl) {
          outEl.innerHTML = `
            <div class="card card-body stack-sm" style="background: var(--surface-2); border: 1px solid var(--border); padding: var(--sp-3);">
              <div class="row-between">
                <span class="badge badge-success">Spreadsheet Dipercantik (${durasiDetik} dtk)</span>
                <span class="text-xs text-muted mono">${escapeHtml(waktuServer)}</span>
              </div>
              <dl class="kv" style="margin-top: 4px;">
                <dt>Total Sheet Ditata</dt>
                <dd>${totalSkema} / ${totalSkema} sheet tersinkron, terurut &amp; seragam</dd>
                <dt>Pembaruan Skema</dt>
                <dd class="text-xs">${semuaMigrasi.length > 0 ? escapeHtml(semuaMigrasi.join(' • ')) : 'Seluruh sheet &amp; kolom sudah mutakhir'}</dd>
              </dl>
            </div>
          `;
        }
        showToast(`Seluruh ${totalSkema} sheet Spreadsheet berhasil disinkronkan & dipercantik!`, 'success', 4000);
      } catch (err) {
        if (outEl) {
          outEl.innerHTML = `<div class="alert alert-danger">${ICONS.alertTriangle}<div>${escapeHtml(err.message || 'Gagal menata Spreadsheet.')}</div></div>`;
        }
        showToast(err.message || 'Gagal menata Spreadsheet', 'error');
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.removeAttribute('aria-busy');
        }
      }
    });

    const inputUrl = $('#cfg-api-url', container);
    const btnSimpan = $('#btn-simpan-api-url', container);
    const btnPing = $('#btn-ping-sistem', container);
    const btnSync = $('#btn-sync-sistem', container);
    const hasilDiv = $('#hasil-diagnostik', container);

    btnSync?.addEventListener('click', () => {
      this.sinkronkanDataGlobal();
    });

    btnSimpan?.addEventListener('click', () => {
      const urlBaru = inputUrl.value.trim();
      if (!urlBaru || !/^https:\/\/.+/i.test(urlBaru)) {
        showToast('URL Backend harus diawali https:// (mis. https://dibvlnoutezzusdjspxx.supabase.co/functions/v1/api).', 'warning', 4500);
        inputUrl.focus();
        return;
      }
      setApiUrl(urlBaru);
      invalidateApiCache();
      forceNextApiCallsFresh(3000);
      showToast('URL Backend berhasil disimpan & cache lokal disegarkan!', 'success');
      btnPing?.click();
    });

    btnPing?.addEventListener('click', async () => {
      btnPing.setAttribute('aria-busy', 'true');
      btnPing.disabled = true;

      hasilDiv.innerHTML = `
        <div class="card card-body stack-sm">
          <div class="row"><div class="spinner"></div> <span>Menghubungi Cloud Server Supabase...</span></div>
        </div>
      `;

      const start = Date.now();
      try {
        const res = await apiCall('sistem.ping', {});
        const latency = Date.now() - start;
        const isSupabase = res?.engine === 'supabase' || CONFIG.SAAS_MODE;

        hasilDiv.innerHTML = `
          <div class="card card-body stack">
            <div class="row-between">
              <div class="row" style="align-items: center; gap: var(--sp-2);">
                <span class="badge badge-success" style="font-size: var(--fs-sm); padding: 4px 10px; display: inline-flex; align-items: center; gap: 6px;">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                  <span>Terhubung</span>
                </span>
                <span class="text-sm text-muted">Latency: ${latency} ms</span>
              </div>
              <span class="badge badge-primary">${isSupabase ? 'PostgreSQL Cloud' : `Versi API: ${escapeHtml(res.versi || '0.0.1')}`}</span>
            </div>

            <div class="divider"></div>

            <dl class="kv">
              <dt>Nama Sistem</dt>
              <dd>${escapeHtml(res.nama || 'GAFFI DIGITAL POS SaaS')}</dd>

              <dt>Status Database</dt>
              <dd>${isSupabase
            ? '<span class="text-success fw-bold">Aktif (Supabase PostgreSQL 17 + 7 Edge Functions)</span>'
            : (res.db_siap ? `<span class="text-success fw-bold">Siap (${res.total_sheet || 38} Sheet Lengkap)</span>` : '<span class="text-danger fw-bold">Belum Siap</span>')}</dd>

              <dt>Waktu Server</dt>
              <dd class="num">${escapeHtml(res.waktu || res.waktu_server || '-')}</dd>
            </dl>
          </div>
        `;
        showToast('Koneksi ke server cloud berhasil!', 'success');
      } catch (err) {
        hasilDiv.innerHTML = `
          <div class="card card-body stack">
            <div class="alert alert-danger">
              ${ICONS.alertTriangle}
              <div>
                <strong>Koneksi Gagal (${escapeHtml(err.code || 'ERROR')})</strong>
                <div>${escapeHtml(err.message)}</div>
              </div>
            </div>
          </div>
        `;
        showToast(err.message, 'error', 5000);
      } finally {
        btnPing.removeAttribute('aria-busy');
        btnPing.disabled = false;
      }
    });

    if (CONFIG.API_URL) {
      btnPing?.click();
    }
  }

  /* ======================================================================== */
  /* HALAMAN DESIGN SYSTEM                                                    */
  /* ======================================================================== */
  renderHalamanDesainSistem(container) {
    container.innerHTML = `
      <div class="stack">
        <div class="page-header">
          <div>
            <h2>Design System & Galeri Komponen</h2>
            <p>Komponen antarmuka berbasis CSS murni tokens.css & components.css</p>
          </div>
        </div>

        <div class="card card-body stack">
          <div class="section-title">Palet Warna Utama</div>
          <div class="swatch-grid">
            <div class="swatch">
              <div class="swatch-color" style="background: var(--primary)"></div>
              <div class="swatch-info"><strong>Primary</strong><br>--primary</div>
            </div>
            <div class="swatch">
              <div class="swatch-color" style="background: var(--surface)"></div>
              <div class="swatch-info"><strong>Surface</strong><br>--surface</div>
            </div>
            <div class="swatch">
              <div class="swatch-color" style="background: var(--bg)"></div>
              <div class="swatch-info"><strong>Background</strong><br>--bg</div>
            </div>
            <div class="swatch">
              <div class="swatch-color" style="background: var(--success)"></div>
              <div class="swatch-info"><strong>Success</strong><br>--success</div>
            </div>
            <div class="swatch">
              <div class="swatch-color" style="background: var(--warning)"></div>
              <div class="swatch-info"><strong>Warning</strong><br>--warning</div>
            </div>
            <div class="swatch">
              <div class="swatch-color" style="background: var(--danger)"></div>
              <div class="swatch-info"><strong>Danger</strong><br>--danger</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /* ======================================================================== */
  /* HALAMAN MENU LAINNYA (LISTVIEW ELEGAN & RAPI)                            */
  /* ======================================================================== */
  renderHalamanLainnya(container) {
    const user = store.get('user');
    const userRole = user ? user.role : 'kasir';

    const listRoutes = ROUTES.filter((r) => {
      if (r.id === 'lainnya' || r.hiddenInMenu) return false;
      if (r.roles && !r.roles.includes(userRole)) return false;
      return true;
    });

    const MENU_DESCRIPTIONS = {
      pos: 'Kasir transaksi penjualan, keranjang belanja & cetak struk',
      dashboard: 'Grafik omset harian, laba rugi, kas & valuasi stok',
      produk: 'Katalog barang, harga bertingkat grosir & cetak barcode',
      pembelian: 'Pencatatan faktur barang masuk distributor & update HPP',
      kategori: 'Pengelompokan barang & susunan hierarki sub-kategori',
      'kartu-stok': 'Riwayat mutasi keluar-masuk & kartu stok per barang',
      opname: 'Pemeriksaan fisik gudang & penyesuaian selisih stok',
      pricetag: 'Cetak label harga rak barcode ukuran kertas custom',
      pelanggan: 'Data member pelanggan, batas tempo piutang & poin',
      loyalti: 'Katalog reward penukaran poin member & kupon diskon',
      supplier: 'Daftar distributor rekanan toko & kontak vendor',
      'hutang-piutang': 'Buku tempo pelanggan, cicilan pembayaran & hutang',
      pegawai: 'Absensi masuk/pulang pegawai, rekap bulanan, bonus & cetak slip gaji',
      biaya: 'Pencatatan kas operasional, petty cash kasir & beban toko',
      retur: 'Pengembalian barang rusak pelanggan & retur ke supplier',
      addon: 'Pesan kertas struk thermal, printer Bluetooth, scanner & perangkat kasir',
      pengaturan: 'Profil toko, struk nota, printer & preferensi sistem',
      users: 'Manajemen pengguna, peran kasir/admin & ganti PIN',
      sistem: 'Status server cloud PostgreSQL, cache perangkat & diagnosis',
      tentang: 'Identitas GAFFI DIGITAL POS, CEO/Founder, Syarat & Ketentuan, & Kebijakan Privasi',
      desainsistem: 'Pratinjau galeri komponen UI & dokumentasi visual'
    };

    const groupTitles = {
      'Transaksi': 'Transaksi & Kasir',
      'Katalog & Stok': 'Katalog & Stok Barang',
      'Mitra & Loyalitas': 'Mitra, Pelanggan & Hadiah',
      'Keuangan': 'Keuangan & Retur',
      'Sistem': 'Pengaturan & Sistem'
    };

    // Kelompokkan rute berdasarkan grupnya
    const groupedRoutes = {};
    listRoutes.forEach((r) => {
      const g = r.group || 'Lainnya';
      if (!groupedRoutes[g]) groupedRoutes[g] = [];
      groupedRoutes[g].push(r);
    });

    const namaToko = store.getNamaToko ? store.getNamaToko() : 'POS Kasir Toko';
    const namaUser = user ? (user.nama || user.username) : 'Pengguna';
    const logoToko = String((store.get('toko') || {}).logo || (store.get('pengaturan') || {}).toko_logo_url || '').trim();
    const logoStyle = logoToko
      ? 'width: 44px; height: 44px; font-size: var(--fs-lg); border-radius: var(--radius-xl); flex-shrink: 0; background: var(--surface); padding: 3px; border: 1px solid var(--border);'
      : 'width: 44px; height: 44px; font-size: var(--fs-lg); border-radius: var(--radius-xl); flex-shrink: 0; background: transparent; padding: 0; border: none;';
    const logoInner = logoToko
      ? `<img src="${escapeHtml(logoToko)}" alt="${escapeHtml(namaToko)}" style="width: 100%; height: 100%; object-fit: contain; border-radius: inherit; display: block;">`
      : `<img src="/assets/icon-192.png" alt="GAFFI DIGITAL POS" style="width: 100%; height: 100%; object-fit: contain; border-radius: inherit; display: block;">`;

    let html = `
      <div class="menu-list-container">
        <!-- Kartu Profil & Identitas Toko Ringkas -->
        <div class="card card-body" style="background: var(--surface); margin-bottom: var(--sp-2);">
          <div class="row" style="justify-content: space-between; align-items: center; gap: var(--sp-3);">
            <div class="row" style="align-items: center; gap: var(--sp-3); flex: 1; min-width: 0;">
              <div class="brand-logo" id="brand-logo-lainnya" style="${logoStyle}">
                ${logoInner}
              </div>
              <div style="flex: 1; min-width: 0;">
                <div style="font-weight: var(--fw-bold); font-size: var(--fs-md); color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                  ${escapeHtml(namaToko)}
                </div>
                <div class="text-xs text-muted" style="display: flex; align-items: center; gap: 6px; margin-top: 3px;">
                  <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 140px;">${escapeHtml(namaUser)}</span>
                  <span class="badge badge-primary" style="font-size: var(--fs-2xs); text-transform: uppercase; padding: 1px 7px; border-radius: var(--radius-full); font-weight: var(--fw-bold);">
                    ${escapeHtml(userRole)}
                  </span>
                </div>
              </div>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-logout-menu" title="Keluar / Ganti Akun" aria-label="Keluar / Ganti Akun" style="flex-shrink: 0; display: inline-flex; align-items: center; gap: 6px;">
              ${ICONS.logout}
              <span>Keluar</span>
            </button>
          </div>
        </div>

        <!-- Kolom Pencarian Cepat Menu -->
        <div class="field" style="margin-bottom: var(--sp-2);">
          <div class="input-group">
            <span class="input-icon">${ICONS.search}</span>
            <input type="search" class="input" id="search-menu-lainnya" placeholder="Cari menu, fitur, atau alat..." autocomplete="off">
          </div>
        </div>

        <!-- Group Aksi Cepat / Alat Utama -->
        <div class="menu-group-wrap" data-group-wrap="alat">
          <div class="menu-group-heading">Alat & Aksi Cepat</div>
          <div class="menu-list-card">
            <button type="button" class="menu-list-item" id="btn-sync-tile" data-search="sinkron data perbarui cache produk pelanggan stok offline cloud">
              <div class="menu-list-icon is-primary">
                ${ICONS.refresh}
              </div>
              <div class="menu-list-body">
                <div class="menu-list-title">Sinkron Data Cloud</div>
                <div class="menu-list-desc">Perbarui cache produk, pelanggan & stok offline</div>
              </div>
              <div class="menu-list-chevron">${ICONS.chevronRight}</div>
            </button>

            <button type="button" class="menu-list-item" id="btn-printer-tile" data-search="printer bluetooth rawbt struk nota cetak kasir faktur">
              <div class="menu-list-icon is-info">
                ${ICONS.printer}
              </div>
              <div class="menu-list-body">
                <div class="menu-list-title">Printer Bluetooth (RawBT)</div>
                <div class="menu-list-desc">Pengaturan koneksi printer termal & tes cetak nota</div>
              </div>
              <div class="menu-list-chevron">${ICONS.chevronRight}</div>
            </button>

            <button type="button" class="menu-list-item" id="btn-theme-tile" data-search="tema warna suasana tampilan gelap terang hangat biru hijau oranye ungu merah">
              <div class="menu-list-icon is-success">
                ${ICONS.palette}
              </div>
              <div class="menu-list-body">
                <div class="menu-list-title">Tema, Warna & Suasana Aplikasi</div>
                <div class="menu-list-desc">Sesuaikan warna aksen favorit, mode terang/hangat/gelap & ukuran huruf</div>
              </div>
              <div class="menu-list-chevron">${ICONS.chevronRight}</div>
            </button>
          </div>
        </div>
    `;

    // Skema aksen ikon solid per grup agar cepat dipindai & harmonis di semua tema
    const groupIconTone = {
      'Transaksi': 'is-primary',
      'Katalog & Stok': 'is-info',
      'Mitra & Loyalitas': 'is-success',
      'Keuangan': 'is-warning',
      'Sistem': ''
    };

    // Render per grup rute
    Object.entries(groupedRoutes).forEach(([groupKey, items]) => {
      const displayTitle = groupTitles[groupKey] || groupKey;
      const toneClass = groupIconTone[groupKey] || '';
      html += `
        <div class="menu-group-wrap" data-group-wrap="${escapeHtml(groupKey)}">
          <div class="menu-group-heading">${escapeHtml(displayTitle)}</div>
          <div class="menu-list-card">
      `;

      const showProBadges = Boolean(store.get('token') && store.getTenant() && !store.isPro());
      items.forEach((r) => {
        const desc = MENU_DESCRIPTIONS[r.id] || r.shortTitle || '';
        const searchKeywords = `${r.title} ${r.shortTitle || ''} ${desc} ${displayTitle}`.toLowerCase();
        const isLockedPro = showProBadges && PRO_ONLY_ROUTES.includes(r.id);
        html += `
          <a href="${r.path}" class="menu-list-item" data-search="${escapeHtml(searchKeywords)}">
            <div class="menu-list-icon ${toneClass}">${r.icon}</div>
            <div class="menu-list-body">
              <div class="menu-list-title">
                <span>${escapeHtml(r.title)}</span>
                ${isLockedPro ? '<span class="badge badge-warning badge-sm" style="margin-left: 6px; font-size: var(--fs-2xs); padding: 1px 6px;">PRO</span>' : ''}
              </div>
              <div class="menu-list-desc">${escapeHtml(desc)}</div>
            </div>
            <div class="menu-list-chevron">${ICONS.chevronRight}</div>
          </a>
        `;
      });

      html += `
          </div>
        </div>
      `;
    });

    // Wadah pesan jika pencarian kosong
    html += `
        <div id="menu-search-empty" class="card card-body text-center" style="display: none; padding: var(--sp-8) var(--sp-4);">
          <div style="font-size: var(--fs-4xl); color: var(--text-muted); margin-bottom: var(--sp-2);">${ICONS.search}</div>
          <h4 style="margin-bottom: var(--sp-1);">Menu Tidak Ditemukan</h4>
          <p class="text-muted text-sm">Tidak ada menu atau fitur yang cocok dengan kata kunci pencarian Anda.</p>
        </div>
      </div>
    `;

    container.innerHTML = html;

    // Event handler: Sinkron data
    container.querySelector('#btn-sync-tile')?.addEventListener('click', () => {
      this.sinkronkanDataGlobal();
    });

    // Event handler: Printer Bluetooth (lazy-loaded)
    container.querySelector('#btn-printer-tile')?.addEventListener('click', () => {
      bukaKoneksiPrinterLazy();
    });

    // Event handler: Tema & Warna Suasana
    container.querySelector('#btn-theme-tile')?.addEventListener('click', () => {
      bukaModalTemaWarna((cfg) => syncStatusBarWithTheme(cfg.theme));
    });

    // Event handler: Logout
    container.querySelector('#btn-logout-menu')?.addEventListener('click', () => {
      konfirmasiLogout();
    });

    // Event handler: Pencarian menu instan
    const inpSearch = container.querySelector('#search-menu-lainnya');
    const emptyMsg = container.querySelector('#menu-search-empty');
    const allGroups = container.querySelectorAll('.menu-group-wrap');

    inpSearch?.addEventListener('input', () => {
      const q = inpSearch.value.trim().toLowerCase();
      let totalVisible = 0;

      allGroups.forEach((grp) => {
        let groupHasMatch = false;
        const items = grp.querySelectorAll('.menu-list-item');
        items.forEach((item) => {
          const hay = item.getAttribute('data-search') || '';
          if (!q || hay.includes(q)) {
            item.style.display = 'flex';
            groupHasMatch = true;
            totalVisible++;
          } else {
            item.style.display = 'none';
          }
        });

        grp.style.display = groupHasMatch ? 'flex' : 'none';
      });

      if (emptyMsg) {
        emptyMsg.style.display = totalVisible === 0 ? 'block' : 'none';
      }
    });
  }

  /* ======================================================================== */
  /* PLACEHOLDER MODUL FASE BERIKUTNYA                                        */
  /* ======================================================================== */
  renderPlaceholder(container, rute) {
    container.innerHTML = `
      <div class="stack">
        <div class="page-header">
          <div>
            <h2>${escapeHtml(rute.title)}</h2>
            <p>Modul dijadwalkan pada roadmap <strong>${escapeHtml(rute.fase)}</strong></p>
          </div>
        </div>

        <div class="card card-body">
          ${renderEmpty({
      title: `Modul ${rute.title}`,
      text: `Modul ini merupakan bagian dari roadmap pengembangan ${rute.fase}. Fitur akan dibangun lengkap sesuai standar arsitektur dan aturan bisnis README.md.`,
      icon: rute.icon,
      actionButton: `
              <div class="row">
                <a href="#/produk" class="btn btn-primary">${ICONS.box} Kelola Produk</a>
                <a href="#/sistem" class="btn btn-secondary">${ICONS.database} Cek Koneksi Backend</a>
              </div>
            `
    })}
        </div>
      </div>
    `;
  }
}

// Inisialisasi saat DOM siap
window.addEventListener('DOMContentLoaded', () => {
  const app = new App();
  app.init();
});
