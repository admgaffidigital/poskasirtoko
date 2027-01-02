/**
 * lisensi-admin.js — Panel Admin Developer SaaS GAFFI POS Digital (#/lisensi-admin)
 * Terhubung langsung ke Supabase Edge Function (superAdmin.* via saasCall):
 * - Login Username + Password Super Admin (serta Setup Super Admin Pertama Kali)
 * - Dashboard KPI: Total Toko, Toko Aktif, Bisnis Pro & Estimasi MRR, Trial 3 Bln, Basic Gratis, Tidak Aktif >= 30 Hari
 * - Tab 1 (Daftar Toko): Filter status & tidak aktif >= 30 hari, Nonaktifkan Massal 30 Hari, Upgrade/Perpanjang Pro (Rp 99.000/bln), Beri Trial 3 Bln, Turunkan ke Basic, Aktifkan/Nonaktifkan Toko, Link Katalog & Chat WA
 * - Tab 2 (Kode Promo Sales Offline): Kelola kode promo kunjungan toko (contoh: PRO3BLN) untuk Trial Bisnis Pro 3 Bulan
 */

import { CONFIG } from '../config.js';
import { saasCall } from '../api.js';
import { ICONS, showToast, showModal, showConfirm } from '../utils/ui.js';
import { renderSkeleton } from '../utils/dom.js';
import { escapeHtml, formatRupiah, parseRupiah, formatInputRupiah, formatTanggal } from '../utils/format.js';
import { bukaTautanEksternal } from '../utils/native.js';
import { renderLandingCmsPanel } from './landing-cms-admin.js';

const KEY_ADMIN_TOKEN = 'pos_saas_super_admin_token_v1';
const KEY_ADMIN_INFO = 'pos_saas_super_admin_info_v1';

function getAdminToken() {
  try { return sessionStorage.getItem(KEY_ADMIN_TOKEN) || ''; } catch (_) { return ''; }
}

function setAdminSession(token, adminInfo = null) {
  try {
    if (token) {
      sessionStorage.setItem(KEY_ADMIN_TOKEN, token);
      if (adminInfo) sessionStorage.setItem(KEY_ADMIN_INFO, JSON.stringify(adminInfo));
    } else {
      sessionStorage.removeItem(KEY_ADMIN_TOKEN);
      sessionStorage.removeItem(KEY_ADMIN_INFO);
    }
  } catch (_) { }
}

function getAdminInfo() {
  try {
    const raw = sessionStorage.getItem(KEY_ADMIN_INFO);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function ambilOriginPublik() {
  const raw = (typeof window !== 'undefined' && window.location && window.location.origin) ? window.location.origin : '';
  const isPub = /^https?:\/\//i.test(raw) && !/^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(raw);
  return isPub ? raw : (CONFIG.LIVE_APP_URL || 'https://www.gaffidigitalpos.com');
}

function normalisasiWa(hp) {
  const d = String(hp || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('62')) return d;
  if (d.startsWith('0')) return '62' + d.slice(1);
  if (d.startsWith('8')) return '62' + d;
  return d;
}

function badgePaketTenant(t) {
  if (t.status !== 'aktif') {
    return `<span class="badge badge-danger">${t.status === 'suspended' ? 'Suspended' : 'Nonaktif'}</span>`;
  }
  if (t.is_trial) {
    return `<span class="badge badge-info">Trial Pro (${t.days_left ?? 0}h)</span>`;
  }
  if (t.is_pro) {
    return `<span class="badge badge-success">Bisnis Pro (${t.days_left ?? 0}h)</span>`;
  }
  return '<span class="badge badge-secondary">Basic Gratis</span>';
}

const ADDON_KATEGORI_LIST = [
  'Printer Thermal',
  'Kertas Struk & ATK',
  'Tablet & Perangkat Kasir',
  'Scanner & Laci Uang',
  'Paket Bundling',
  'Jasa Setup & Training'
];

const ADDON_ORDER_STATUS_META = {
  menunggu_bayar: { label: 'Menunggu Bayar', cls: 'badge-warning' },
  diproses: { label: 'Diproses', cls: 'badge-info' },
  dikirim: { label: 'Dikirim', cls: 'badge-primary' },
  selesai: { label: 'Selesai', cls: 'badge-success' },
  batal: { label: 'Dibatalkan', cls: 'badge-danger' }
};

function kompresFotoAddonWebp(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file foto.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const maxSide = 640;
        let w = img.width;
        let h = img.height;
        if (w > maxSide || h > maxSide) {
          if (w >= h) { h = Math.round((h * maxSide) / w); w = maxSide; }
          else { w = Math.round((w * maxSide) / h); h = maxSide; }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/webp', 0.78);
        let mimeType = 'image/webp';
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.8);
          mimeType = 'image/jpeg';
        }
        resolve({ base64: dataUrl, mimeType });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function renderLisensiAdminModule(container) {
  const state = {
    tab: 'toko', // 'toko' | 'promo' | 'addon' | 'addon_orders'
    filter: 'semua',
    q: '',
    loading: false,
    ringkasan: {
      total_toko: 0,
      aktif: 0,
      nonaktif: 0,
      basic: 0,
      trial_pro: 0,
      bisnis_pro: 0,
      tidak_aktif_30_hari: 0,
      estimasi_mrr_rp: 0
    },
    addonSummary: {
      total_produk: 0,
      produk_aktif: 0,
      produk_landing: 0,
      total_pesanan: 0,
      pesanan_menunggu: 0,
      pesanan_diproses: 0,
      omzet_selesai_rp: 0
    },
    items: [],
    promos: [],
    addons: [],
    addonOrders: [],
    addonOrderFilter: 'semua',
    addonOrderQ: '',
    landingCms: {
      subTab: 'guides',
      loading: false,
      loaded: false,
      config: null,
      guides: [],
      customers: []
    },
    reqSeq: 0
  };

  function tanganiErrAdmin(err) {
    const code = String(err?.code || '').toUpperCase();
    if (code === 'AUTH_INVALID' || code === 'AUTH_REQUIRED' || code === 'UNAUTHORIZED') {
      setAdminSession('');
      showToast('Sesi Admin Developer berakhir. Silakan masuk kembali.', 'warning', 4000);
      function renderTabLandingCms() {
    const body = container.querySelector('#sa-tab-body');
    if (!body) return;
    renderLandingCmsPanel(body, {
      state,
      callAdmin,
      tanganiErrAdmin,
      reloadLandingCms: muatLandingCms,
      openPreviewBeranda: () => bukaTautanEksternal(`${ambilOriginPublik()}/?view=web`)
    });
  }

  async function muatLandingCms() {
    const seq = ++state.reqSeq;
    state.landingCms.loading = true;
    renderTabLandingCms();
    try {
      const res = await callAdmin('superAdmin.landing.get', {});
      if (seq !== state.reqSeq) return;
      state.landingCms.config = res.config || {};
      state.landingCms.guides = Array.isArray(res.guides) ? res.guides : [];
      state.landingCms.customers = Array.isArray(res.customers) ? res.customers : [];
      state.landingCms.loaded = true;
      state.landingCms.loading = false;
      renderTabLandingCms();
    } catch (err) {
      if (seq !== state.reqSeq) return;
      state.landingCms.loading = false;
      tanganiErrAdmin(err);
    }
  }

  render();
      return;
    }
    showToast(err?.message || 'Terjadi kesalahan saat menghubungi server.', 'error', 4500);
  }

  function bersihkanCacheLandingPublik() {
    try {
      localStorage.removeItem('gaffi_landing_cache_v1');
      localStorage.removeItem('gaffi_landing_cache_v2');
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('gaffi_landing_sync');
        ch.postMessage({ updatedAt: Date.now() });
        ch.close();
      }
    } catch (_) { }
  }

  async function callAdmin(action, payload = {}) {
    const res = await saasCall(action, payload, { token: getAdminToken(), timeoutMs: 25000 });
    if (/^superAdmin\.(addon|landing)\.(save|delete)/i.test(String(action || ''))) {
      bersihkanCacheLandingPublik();
    }
    return res;
  }

  function render() {
    if (!getAdminToken()) {
      renderLayarLoginAdmin();
      return;
    }
    renderDashboardAdmin();
  }

  function renderLayarLoginAdmin() {
    const showBootstrap = typeof window !== 'undefined' && String(window.location.hash || '').includes('setup=1');
    container.innerHTML = `
      <div class="stack" style="gap: var(--sp-4); max-width: 560px; margin: 0 auto;">
        <div class="page-header">
          <div class="page-header-info">
            <h1 class="page-title">Panel Admin Developer</h1>
            <p class="page-subtitle">Akses internal khusus pengelola sistem</p>
          </div>
          <div class="page-header-actions">
            <a href="#/pos" class="btn btn-secondary btn-sm" style="text-decoration: none;">
              ${ICONS.chevronLeft}
              <span>Kembali ke Aplikasi</span>
            </a>
          </div>
        </div>

        <form id="form-sa-login" class="card card-body stack" style="gap: var(--sp-3);" autocomplete="off">
          <div class="row-between items-center">
            <div class="fw-bold text-sm">Masuk Akun Super Admin</div>
            <span class="badge badge-info">Privat</span>
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="inp-sa-user">Username Super Admin <span class="wajib">*</span></label>
            <div class="input-group">
              <span class="input-icon">${ICONS.user}</span>
              <input type="text" class="input" id="inp-sa-user" placeholder="Username developer" required data-autofocus>
            </div>
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="inp-sa-pass">Password <span class="wajib">*</span></label>
            <div class="input-group">
              <span class="input-icon">${ICONS.userCheck}</span>
              <input type="password" class="input" id="inp-sa-pass" placeholder="Masukkan password" required>
            </div>
          </div>

          <button type="submit" class="btn btn-primary btn-block" id="btn-sa-login">
            ${ICONS.userCheck}
            <span>Masuk</span>
          </button>
        </form>

        ${showBootstrap ? `
        <details class="card card-body" open>
          <summary class="fw-semibold text-sm" style="cursor: pointer; list-style: none; display: flex; align-items: center; justify-content: space-between;">
            <span>Setup Super Admin Pertama Kali (Bootstrap)</span>
            <span class="text-xs text-muted">Hanya 1x</span>
          </summary>
          <form id="form-sa-bootstrap" class="stack" style="gap: var(--sp-3); margin-top: var(--sp-3);" autocomplete="off">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="inp-bs-key">Kunci Bootstrap <span class="wajib">*</span></label>
              <input type="password" class="input mono" id="inp-bs-key" placeholder="Masukkan kunci bootstrap" required>
            </div>
            <div class="grid-2" style="gap: var(--sp-2);">
              <div class="field" style="margin-bottom: 0;">
                <label class="field-label" for="inp-bs-user">Username <span class="wajib">*</span></label>
                <input type="text" class="input mono" id="inp-bs-user" value="superadmin" required>
              </div>
              <div class="field" style="margin-bottom: 0;">
                <label class="field-label" for="inp-bs-nama">Nama Developer <span class="wajib">*</span></label>
                <input type="text" class="input" id="inp-bs-nama" value="Developer GAFFI DIGITAL POS" required>
              </div>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="inp-bs-pass">Password Baru (min. 8 karakter) <span class="wajib">*</span></label>
              <input type="password" class="input" id="inp-bs-pass" minlength="8" placeholder="Minimal 8 karakter kuat" required>
            </div>
            <button type="submit" class="btn btn-secondary btn-block" id="btn-sa-bootstrap">
              ${ICONS.check}
              <span>Buat Akun Super Admin</span>
            </button>
          </form>
        </details>
        ` : ''}
      </div>
    `;

    container.querySelector('#form-sa-login')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = String(container.querySelector('#inp-sa-user')?.value || '').trim();
      const password = String(container.querySelector('#inp-sa-pass')?.value || '').trim();
      const btn = container.querySelector('#btn-sa-login');
      if (!username || !password) {
        showToast('Username dan password wajib diisi.', 'warning');
        return;
      }
      btn.disabled = true;
      try {
        const res = await saasCall('superAdmin.login', { username, password });
        setAdminSession(res.token, res.admin);
        showToast(`Selamat datang, ${res.admin?.nama || username}!`, 'success', 2500);
        function renderTabLandingCms() {
    const body = container.querySelector('#sa-tab-body');
    if (!body) return;
    renderLandingCmsPanel(body, {
      state,
      callAdmin,
      tanganiErrAdmin,
      reloadLandingCms: muatLandingCms,
      openPreviewBeranda: () => bukaTautanEksternal(`${ambilOriginPublik()}/?view=web`)
    });
  }

  async function muatLandingCms() {
    const seq = ++state.reqSeq;
    state.landingCms.loading = true;
    renderTabLandingCms();
    try {
      const res = await callAdmin('superAdmin.landing.get', {});
      if (seq !== state.reqSeq) return;
      state.landingCms.config = res.config || {};
      state.landingCms.guides = Array.isArray(res.guides) ? res.guides : [];
      state.landingCms.customers = Array.isArray(res.customers) ? res.customers : [];
      state.landingCms.loaded = true;
      state.landingCms.loading = false;
      renderTabLandingCms();
    } catch (err) {
      if (seq !== state.reqSeq) return;
      state.landingCms.loading = false;
      tanganiErrAdmin(err);
    }
  }

  render();
        muatDaftarToko();
      } catch (err) {
        showToast(err.message || 'Login Super Admin gagal.', 'error', 4500);
        btn.disabled = false;
      }
    });

    container.querySelector('#form-sa-bootstrap')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const setup_key = String(container.querySelector('#inp-bs-key')?.value || '').trim();
      const username = String(container.querySelector('#inp-bs-user')?.value || '').trim();
      const nama = String(container.querySelector('#inp-bs-nama')?.value || '').trim();
      const password = String(container.querySelector('#inp-bs-pass')?.value || '').trim();
      const btn = container.querySelector('#btn-sa-bootstrap');
      if (password.length < 8) {
        showToast('Password Super Admin minimal 8 karakter.', 'warning');
        return;
      }
      btn.disabled = true;
      try {
        const res = await saasCall('superAdmin.bootstrap', { setup_key, username, nama, password });
        showToast(res.pesan || 'Super Admin berhasil dibuat! Silakan login di form atas.', 'success', 4000);
        const inpUser = container.querySelector('#inp-sa-user');
        if (inpUser) inpUser.value = username;
      } catch (err) {
        showToast(err.message || 'Gagal membuat Super Admin.', 'error', 4500);
      } finally {
        btn.disabled = false;
      }
    });
  }

  function renderDashboardAdmin() {
    const r = state.ringkasan;
    const adm = getAdminInfo();
    const hargaPro = formatRupiah(CONFIG.HARGA_PRO_BULANAN || 99000);

    container.innerHTML = `
      <div class="stack" style="gap: var(--sp-4);">
        <div class="page-header">
          <div class="page-header-info">
            <h1 class="page-title">Panel Admin Developer SaaS</h1>
            <p class="page-subtitle">Masuk sebagai <strong>${escapeHtml(adm?.nama || adm?.username || 'Super Admin')}</strong> • Bisnis Pro ${hargaPro}/bln • Trial Offline 90 Hari</p>
          </div>
          <div class="row page-header-actions" style="flex-wrap: wrap; gap: var(--sp-2);">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-sa-open-promo">
              ${ICONS.arrowUpRight}
              <span>Landing Page</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-sa-logout">
              ${ICONS.logout}
              <span>Keluar Admin</span>
            </button>
          </div>
        </div>

        <div class="card-grid stat-grid">
          <div class="stat-card-pro">
            <div class="stat-card-header">
              <span class="stat-card-title">Total Toko Terdaftar</span>
              <span class="stat-card-icon">${ICONS.store}</span>
            </div>
            <div class="stat-card-value">${r.total_toko}</div>
            <div class="stat-card-desc">${r.aktif} aktif • ${r.nonaktif} nonaktif</div>
          </div>

          <div class="stat-card-pro">
            <div class="stat-card-header">
              <span class="stat-card-title">Bisnis Pro &amp; Estimasi Bulanan</span>
              <span class="stat-card-icon">${ICONS.banknote}</span>
            </div>
            <div class="stat-card-value" style="font-size: var(--fs-lg); color: var(--success);">${formatRupiah(r.estimasi_mrr_rp || 0)}</div>
            <div class="stat-card-desc">${r.bisnis_pro} toko Bisnis Pro (${hargaPro}/bln)</div>
          </div>

          <div class="stat-card-pro">
            <div class="stat-card-header">
              <span class="stat-card-title">Trial 3 Bln &amp; Basic</span>
              <span class="stat-card-icon">${ICONS.sparkles}</span>
            </div>
            <div class="stat-card-value">${r.trial_pro} / ${r.basic}</div>
            <div class="stat-card-desc">${r.trial_pro} Trial Pro 90h • ${r.basic} Basic Gratis</div>
          </div>

          <div class="stat-card-pro">
            <div class="stat-card-header">
              <span class="stat-card-title">Tidak Aktif &ge; 30 Hari</span>
              <span class="stat-card-icon">${ICONS.alertTriangle}</span>
            </div>
            <div class="stat-card-value" style="color: ${r.tidak_aktif_30_hari > 0 ? 'var(--danger)' : 'var(--text)'};">${r.tidak_aktif_30_hari}</div>
            <div class="stat-card-desc">Siap dinonaktifkan berkala</div>
          </div>
        </div>

        <div class="segmented" id="tabs-super-admin" role="tablist">
          <button type="button" class="${state.tab === 'toko' ? 'active' : ''}" aria-pressed="${state.tab === 'toko'}" data-sa-tab="toko">
            ${ICONS.store}
            <span>Daftar Toko (${r.total_toko})</span>
          </button>
          <button type="button" class="${state.tab === 'promo' ? 'active' : ''}" aria-pressed="${state.tab === 'promo'}" data-sa-tab="promo">
            ${ICONS.tag}
            <span>Kode Promo Sales</span>
          </button>
          <button type="button" class="${state.tab === 'addon' ? 'active' : ''}" aria-pressed="${state.tab === 'addon'}" data-sa-tab="addon">
            ${ICONS.shoppingBag}
            <span>Add-On &amp; Alat Kasir (${state.addonSummary.total_produk})</span>
          </button>
          <button type="button" class="${state.tab === 'addon_orders' ? 'active' : ''}" aria-pressed="${state.tab === 'addon_orders'}" data-sa-tab="addon_orders">
            ${ICONS.clipboard}
            <span>Pesanan Add-On${state.addonSummary.pesanan_menunggu > 0 ? ` (${state.addonSummary.pesanan_menunggu} Baru)` : ''}</span>
          </button>
          <button type="button" class="${state.tab === 'landing' ? 'active' : ''}" aria-pressed="${state.tab === 'landing'}" data-sa-tab="landing">
            ${ICONS.smartphone}
            <span>Kelola Landing Page</span>
          </button>
        </div>

        <div id="sa-tab-body"></div>
      </div>
    `;

    container.querySelector('#btn-sa-open-promo')?.addEventListener('click', () => {
      bukaTautanEksternal(`${ambilOriginPublik()}/?view=web`);
    });

    container.querySelector('#btn-sa-logout')?.addEventListener('click', async () => {
      try { await callAdmin('superAdmin.logout', {}); } catch (_) { }
      setAdminSession('');
      showToast('Keluar dari Panel Admin Developer.', 'info');
      function renderTabLandingCms() {
    const body = container.querySelector('#sa-tab-body');
    if (!body) return;
    renderLandingCmsPanel(body, {
      state,
      callAdmin,
      tanganiErrAdmin,
      reloadLandingCms: muatLandingCms,
      openPreviewBeranda: () => bukaTautanEksternal(`${ambilOriginPublik()}/?view=web`)
    });
  }

  async function muatLandingCms() {
    const seq = ++state.reqSeq;
    state.landingCms.loading = true;
    renderTabLandingCms();
    try {
      const res = await callAdmin('superAdmin.landing.get', {});
      if (seq !== state.reqSeq) return;
      state.landingCms.config = res.config || {};
      state.landingCms.guides = Array.isArray(res.guides) ? res.guides : [];
      state.landingCms.customers = Array.isArray(res.customers) ? res.customers : [];
      state.landingCms.loaded = true;
      state.landingCms.loading = false;
      renderTabLandingCms();
    } catch (err) {
      if (seq !== state.reqSeq) return;
      state.landingCms.loading = false;
      tanganiErrAdmin(err);
    }
  }

  render();
    });

    container.querySelectorAll('[data-sa-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tab = btn.dataset.saTab;
        renderDashboardAdmin();
        if (state.tab === 'toko') muatDaftarToko();
        else if (state.tab === 'promo') muatDaftarPromo();
        else if (state.tab === 'addon') muatDaftarAddon();
        else if (state.tab === 'addon_orders') muatDaftarAddonOrders();
        else if (state.tab === 'landing') muatLandingCms();
      });
    });

    if (state.tab === 'toko') renderTabToko();
    else if (state.tab === 'promo') renderTabPromo();
    else if (state.tab === 'addon') renderTabAddon();
    else if (state.tab === 'addon_orders') renderTabAddonOrders();
    else if (state.tab === 'landing') renderTabLandingCms();
  }

  function renderTabToko() {
    const body = container.querySelector('#sa-tab-body');
    if (!body) return;
    const r = state.ringkasan;

    const filterBtns = [
      { id: 'semua', label: 'Semua' },
      { id: 'tidak_aktif_30_hari', label: `Tidak Aktif >= 30 Hari (${r.tidak_aktif_30_hari})` },
      { id: 'pro', label: 'Bisnis Pro' },
      { id: 'trial_pro', label: 'Trial 3 Bulan' },
      { id: 'basic', label: 'Basic Gratis' },
      { id: 'nonaktif', label: 'Nonaktif' }
    ];

    body.innerHTML = `
      <div class="card card-body stack" style="gap: var(--sp-3);">
        <div class="row-between" style="gap: var(--sp-2); flex-wrap: wrap; align-items: center;">
          <div class="row" style="gap: 6px; flex-wrap: wrap;">
            ${filterBtns.map((f) => `
              <button type="button" class="btn btn-xs ${state.filter === f.id ? 'btn-primary' : 'btn-secondary'}" data-sa-filter="${f.id}">
                ${escapeHtml(f.label)}
              </button>
            `).join('')}
          </div>
          <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
            <button type="button" class="btn btn-danger btn-xs" id="btn-sa-bulk-30" ${r.tidak_aktif_30_hari === 0 ? 'disabled' : ''}>
              ${ICONS.xCircle}
              <span>Nonaktifkan Massal &ge; 30 Hari (${r.tidak_aktif_30_hari})</span>
            </button>
            <button type="button" class="btn btn-secondary btn-xs" id="btn-sa-refresh-toko">
              ${ICONS.refresh}
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        <div class="input-group">
          <span class="input-icon">${ICONS.search}</span>
          <input type="search" class="input" id="inp-sa-cari" placeholder="Cari kode toko, nama toko, pemilik, HP, atau kode promo..." value="${escapeHtml(state.q)}">
        </div>

        <div id="sa-toko-table-wrap">
          ${state.loading ? renderSkeleton('table', 4) : renderTabelTokoHtml()}
        </div>
      </div>
    `;

    body.querySelectorAll('[data-sa-filter]').forEach((b) => {
      b.addEventListener('click', () => {
        state.filter = b.dataset.saFilter;
        muatDaftarToko(true);
      });
    });

    let tCari = null;
    body.querySelector('#inp-sa-cari')?.addEventListener('input', (e) => {
      state.q = e.target.value;
      clearTimeout(tCari);
      tCari = setTimeout(() => muatDaftarToko(true), 250);
    });

    body.querySelector('#btn-sa-refresh-toko')?.addEventListener('click', () => muatDaftarToko(false));

    body.querySelector('#btn-sa-bulk-30')?.addEventListener('click', async () => {
      const ok = await showConfirm({
        title: 'Nonaktifkan Massal Toko Tidak Aktif >= 30 Hari?',
        message: `Seluruh ${state.ringkasan.tidak_aktif_30_hari} toko yang tidak memiliki aktivitas selama 30 hari terakhir akan dinonaktifkan sementara. Data seluruh toko tetap 100% aman di PostgreSQL dan bisa diaktifkan kembali kapan saja.`,
        confirmText: 'Ya, Nonaktifkan Massal',
        danger: true
      });
      if (!ok) return;
      try {
        const res = await callAdmin('superAdmin.tenants.nonaktifkanMassal30Hari', { hari_tidak_aktif: 30 });
        showToast(res.pesan || 'Penonaktifan massal selesai.', 'success', 4000);
        muatDaftarToko();
      } catch (err) {
        tanganiErrAdmin(err);
      }
    });

    ikatAksiTabelToko(body);
  }

  function renderTabelTokoHtml() {
    if (!state.items.length) {
      return `
        <div class="empty-state text-center" style="padding: var(--sp-6);">
          <div class="empty-icon">${ICONS.store}</div>
          <div class="fw-bold">Tidak ada toko pada filter ini</div>
          <div class="text-xs text-muted">Setiap toko baru yang mendaftar melalui aplikasi akan otomatis muncul di sini.</div>
        </div>
      `;
    }

    return `
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Kode &amp; Nama Toko</th>
              <th>Pemilik &amp; WA</th>
              <th>Paket &amp; Sumber</th>
              <th>Aktivitas Terakhir</th>
              <th style="text-align: right;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${state.items.map((t) => {
              const tglExp = t.plan_expires_at ? String(t.plan_expires_at).slice(0, 10) : '';
              const badgeIdle = t.is_inactive_30_hari
                ? `<span class="badge badge-danger" style="margin-top: 4px;">Idle ${t.hari_tidak_aktif} hari</span>`
                : `<span class="text-2xs text-muted">${t.hari_tidak_aktif === 0 ? 'Aktif hari ini' : `${t.hari_tidak_aktif} hari lalu`}</span>`;
              return `
                <tr>
                  <td data-label="Toko">
                    <div class="fw-bold mono" style="color: var(--primary);">${escapeHtml(t.kode_toko)}</div>
                    <div class="fw-semibold text-sm">${escapeHtml(t.nama_toko)}</div>
                    ${t.alamat ? `<div class="text-2xs text-muted">${escapeHtml(t.alamat)}</div>` : ''}
                  </td>
                  <td data-label="Pemilik & WA">
                    <div class="text-sm">${escapeHtml(t.pemilik_nama || '-')}</div>
                    <div class="text-xs mono text-muted">${escapeHtml(t.pemilik_hp || '-')}</div>
                  </td>
                  <td data-label="Paket">
                    <div>${badgePaketTenant(t)}</div>
                    <div class="text-2xs text-muted mono" style="margin-top: 3px;">${tglExp ? `s/d ${escapeHtml(tglExp)}` : 'Selamanya (Basic)'}</div>
                    ${t.promo_code_used ? `<div class="text-2xs text-muted">Promo: <strong class="mono">${escapeHtml(t.promo_code_used)}</strong></div>` : ''}
                  </td>
                  <td data-label="Aktivitas">
                    <div class="text-xs mono">${escapeHtml(formatTanggal(t.last_activity_at || t.created_at, true))}</div>
                    <div>${badgeIdle}</div>
                  </td>
                  <td data-label="Aksi" style="text-align: right;">
                    <div class="table-actions table-actions-grid-mobile" style="justify-content: flex-end;">
                      <button type="button" class="btn btn-primary btn-xs" data-act="plan" data-id="${escapeHtml(t.id)}">Atur Paket</button>
                      <button type="button" class="btn btn-secondary btn-xs" data-act="link" data-id="${escapeHtml(t.id)}">Link / WA</button>
                      <button type="button" class="btn btn-ghost btn-xs ${t.status === 'aktif' ? 'text-danger' : 'text-success'}" data-act="status" data-id="${escapeHtml(t.id)}">
                        ${t.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function ikatAksiTabelToko(scope) {
    scope.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        const act = btn.dataset.act;
        const t = state.items.find((x) => x.id === id);
        if (!t) return;

        if (act === 'plan') {
          bukaModalAturPaket(t);
        } else if (act === 'link') {
          bukaModalLinkToko(t);
        } else if (act === 'status') {
          const nextStatus = t.status === 'aktif' ? 'nonaktif' : 'aktif';
          const ok = await showConfirm({
            title: nextStatus === 'nonaktif' ? `Nonaktifkan Toko ${t.kode_toko}?` : `Aktifkan Kembali ${t.kode_toko}?`,
            message: nextStatus === 'nonaktif'
              ? `Toko "${t.nama_toko}" (${t.kode_toko}) tidak akan bisa login sampai Anda aktifkan kembali. Seluruh data tetap tersimpan aman di PostgreSQL.`
              : `Aktifkan kembali akses login untuk "${t.nama_toko}" (${t.kode_toko})?`,
            confirmText: nextStatus === 'nonaktif' ? 'Ya, Nonaktifkan' : 'Ya, Aktifkan',
            danger: nextStatus === 'nonaktif'
          });
          if (!ok) return;
          try {
            const res = await callAdmin('superAdmin.tenants.setStatus', {
              tenant_id: t.id,
              status: nextStatus,
              alasan: nextStatus === 'nonaktif'
                ? (t.is_inactive_30_hari ? `Tidak aktif selama ${t.hari_tidak_aktif} hari.` : 'Dinonaktifkan oleh Admin Developer.')
                : 'Diaktifkan kembali oleh Admin Developer.'
            });
            showToast(res.pesan || 'Status toko diperbarui.', 'success');
            muatDaftarToko();
          } catch (err) {
            tanganiErrAdmin(err);
          }
        }
      });
    });
  }

  function bukaModalAturPaket(t) {
    const hargaBulan = CONFIG.HARGA_PRO_BULANAN || 99000;
    const modal = showModal({
      title: `Atur Paket — ${t.nama_toko}`,
      size: 'md',
      body: `
        <form id="form-sa-plan" class="stack" style="gap: var(--sp-3);">
          <div class="card card-body" style="background: var(--surface-2); border: 1px solid var(--border); padding: var(--sp-3);">
            <div class="text-xs text-muted">Kode Toko: <strong class="mono">${escapeHtml(t.kode_toko)}</strong></div>
            <div class="text-xs text-muted">Paket Saat Ini: <strong>${escapeHtml(t.label_paket)}</strong>${t.plan_expires_at ? ` • s/d <span class="mono">${escapeHtml(String(t.plan_expires_at).slice(0, 10))}</span>` : ''}</div>
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Preset Cepat</label>
            <div class="row" style="gap: 6px; flex-wrap: wrap;" id="sa-plan-presets">
              <button type="button" class="btn btn-primary btn-xs" data-plan="pro" data-bulan="1" data-hari="30" data-nom="${hargaBulan}">Pro +1 Bln (${formatRupiah(hargaBulan)})</button>
              <button type="button" class="btn btn-secondary btn-xs" data-plan="pro" data-bulan="3" data-hari="90" data-nom="${hargaBulan * 3}">Pro +3 Bln (${formatRupiah(hargaBulan * 3)})</button>
              <button type="button" class="btn btn-secondary btn-xs" data-plan="pro" data-bulan="12" data-hari="365" data-nom="${hargaBulan * 12}">Pro +12 Bln (${formatRupiah(hargaBulan * 12)})</button>
              <button type="button" class="btn btn-secondary btn-xs" data-plan="trial_pro" data-bulan="3" data-hari="90" data-nom="0">Trial 3 Bln (90h)</button>
              <button type="button" class="btn btn-secondary btn-xs" data-plan="basic" data-bulan="0" data-hari="0" data-nom="0">Turunkan ke Basic</button>
            </div>
          </div>

          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Target Paket</label>
              <select class="select" name="plan" id="sa-sel-plan">
                <option value="pro" selected>Bisnis Pro (Berbayar)</option>
                <option value="trial_pro">Trial Bisnis Pro (Gratis 3 Bln)</option>
                <option value="basic">Paket Basic (Gratis — Kunci Fitur Pro)</option>
              </select>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Durasi (Hari)</label>
              <input type="number" min="0" max="1095" class="input mono" name="durasi_hari" id="sa-inp-hari" value="30">
            </div>
          </div>

          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Nominal Pembayaran (Rp)</label>
              <div class="input-prefix">
                <span>Rp</span>
                <input type="text" inputmode="numeric" data-rupiah="true" class="input mono" name="nominal_rp" id="sa-inp-nom" value="${formatInputRupiah(hargaBulan)}" autocomplete="off">
              </div>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Metode Bayar</label>
              <select class="select" name="metode_bayar">
                <option value="transfer">Transfer Bank</option>
                <option value="qris">QRIS</option>
                <option value="tunai">Tunai</option>
                <option value="promo">Promo / Trial Offline</option>
              </select>
            </div>
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Catatan (Opsional)</label>
            <input type="text" class="input" name="catatan" placeholder="Contoh: Transfer BCA lunas untuk 1 bulan">
          </div>

          <button type="submit" class="btn btn-primary btn-block" id="btn-sa-save-plan">
            ${ICONS.check}
            <span>Terapkan Perubahan Paket</span>
          </button>
        </form>
      `
    });

    const selPlan = modal.el.querySelector('#sa-sel-plan');
    const inpHari = modal.el.querySelector('#sa-inp-hari');
    const inpNom = modal.el.querySelector('#sa-inp-nom');

    const syncPlanInputs = () => {
      const val = selPlan?.value;
      if (inpHari) {
        inpHari.disabled = val === 'basic';
        if (val === 'basic') inpHari.value = '0';
        else if (val === 'trial_pro' && Number(inpHari.value) <= 0) inpHari.value = '90';
        else if (val === 'pro' && Number(inpHari.value) <= 0) inpHari.value = '30';
      }
      if (inpNom && (val === 'basic' || val === 'trial_pro')) {
        inpNom.value = '0';
      }
    };
    selPlan?.addEventListener('change', syncPlanInputs);

    modal.el.querySelectorAll('#sa-plan-presets button').forEach((b) => {
      b.addEventListener('click', () => {
        modal.el.querySelectorAll('#sa-plan-presets button').forEach((x) => {
          x.classList.remove('btn-primary');
          x.classList.add('btn-secondary');
        });
        b.classList.remove('btn-secondary');
        b.classList.add('btn-primary');
        if (selPlan) selPlan.value = b.dataset.plan;
        if (inpHari) inpHari.value = b.dataset.hari;
        if (inpNom) inpNom.value = formatInputRupiah(b.dataset.nom);
        syncPlanInputs();
      });
    });

    modal.el.querySelector('#form-sa-plan')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const btn = modal.el.querySelector('#btn-sa-save-plan');
      btn.disabled = true;
      try {
        const plan = String(fd.get('plan') || 'pro');
        const durasi_hari = plan === 'basic' ? 0 : Math.max(1, Number(fd.get('durasi_hari') || 30));
        const res = await callAdmin('superAdmin.tenants.setPlan', {
          tenant_id: t.id,
          plan,
          durasi_hari,
          nominal_rp: Math.max(0, parseRupiah(fd.get('nominal_rp') || 0)),
          metode_bayar: String(fd.get('metode_bayar') || 'transfer'),
          catatan: String(fd.get('catatan') || '').trim()
        });
        modal.close();
        showToast(res.pesan || 'Paket toko berhasil diperbarui!', 'success', 3500);
        muatDaftarToko();
      } catch (err) {
        tanganiErrAdmin(err);
        btn.disabled = false;
      }
    });
  }

  function bukaModalLinkToko(t) {
    const origin = ambilOriginPublik();
    const linkPos = `${origin}/?kode=${encodeURIComponent(t.kode_toko)}`;
    const linkKatalog = `${origin}/katalog?kode=${encodeURIComponent(t.kode_toko)}`;
    const waOwner = normalisasiWa(t.pemilik_hp);

    const teksWa = [
      `Halo ${t.pemilik_nama || 'Bapak/Ibu'}, informasi akun *GAFFI DIGITAL POS* untuk *${t.nama_toko}*:`,
      '',
      `• *Kode Toko:* ${t.kode_toko}`,
      `• *Paket:* ${t.label_paket}${t.plan_expires_at ? ` (s/d ${String(t.plan_expires_at).slice(0, 10)})` : ''}`,
      '',
      `*1. Link Aplikasi Kasir (PC / HP / Tablet):*`,
      linkPos,
      '',
      `*2. Link Katalog Online Publik (Fitur Bisnis Pro):*`,
      linkKatalog,
      '',
      `Jika membutuhkan bantuan atau upgrade Bisnis Pro / Toko Prioritas (Promo Rp 99.000/bulan), silakan balas pesan ini. Terima kasih!`
    ].join('\n');

    const modal = showModal({
      title: `Link Akses & WA — ${t.nama_toko}`,
      size: 'md',
      body: `
        <div class="stack" style="gap: var(--sp-3);">
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Link Login Aplikasi POS</label>
            <div class="row" style="gap: 6px;">
              <input type="text" class="input mono text-xs grow" readonly value="${escapeHtml(linkPos)}">
              <button type="button" class="btn btn-secondary btn-sm" id="btn-sa-copy-pos">${ICONS.copy}</button>
            </div>
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Link Katalog Online Publik</label>
            <div class="row" style="gap: 6px;">
              <input type="text" class="input mono text-xs grow" readonly value="${escapeHtml(linkKatalog)}">
              <button type="button" class="btn btn-secondary btn-sm" id="btn-sa-copy-kat">${ICONS.copy}</button>
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-block" id="btn-sa-chat-wa">
            ${ICONS.messageCircle}
            <span>Hubungi Pemilik via WhatsApp</span>
          </button>
        </div>
      `
    });

    modal.el.querySelector('#btn-sa-copy-pos')?.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(linkPos); showToast('Link POS disalin!', 'success'); } catch (_) { }
    });
    modal.el.querySelector('#btn-sa-copy-kat')?.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(linkKatalog); showToast('Link Katalog disalin!', 'success'); } catch (_) { }
    });
    modal.el.querySelector('#btn-sa-chat-wa')?.addEventListener('click', () => {
      const target = waOwner
        ? `https://wa.me/${waOwner}?text=${encodeURIComponent(teksWa)}`
        : `https://wa.me/?text=${encodeURIComponent(teksWa)}`;
      bukaTautanEksternal(target);
    });
  }

  function renderTabPromo() {
    const body = container.querySelector('#sa-tab-body');
    if (!body) return;

    body.innerHTML = `
      <div class="card card-body stack" style="gap: var(--sp-3);">
        <div class="row-between items-center" style="flex-wrap: wrap; gap: var(--sp-2);">
          <div>
            <div class="fw-bold text-sm">Kode Promo Sales Kunjungan Toko Offline</div>
            <div class="text-xs text-muted">Toko yang mendaftar memakai kode promo aktif langsung mendapat Trial Bisnis Pro 3 Bulan (90 Hari) otomatis.</div>
          </div>
          <div class="row" style="gap: var(--sp-2);">
            <button type="button" class="btn btn-secondary btn-xs" id="btn-sa-refresh-promo">${ICONS.refresh}<span>Segarkan</span></button>
            <button type="button" class="btn btn-primary btn-xs" id="btn-sa-add-promo">${ICONS.plus}<span>Buat Kode Promo</span></button>
          </div>
        </div>

        <div id="sa-promo-table-wrap">
          ${state.loading ? renderSkeleton('table', 3) : renderTabelPromoHtml()}
        </div>
      </div>
    `;

    body.querySelector('#btn-sa-refresh-promo')?.addEventListener('click', () => muatDaftarPromo());
    body.querySelector('#btn-sa-add-promo')?.addEventListener('click', () => bukaModalBuatPromo());
    ikatAksiTabelPromo(body);
  }

  function renderTabelPromoHtml() {
    if (!state.promos.length) {
      return `
        <div class="empty-state text-center" style="padding: var(--sp-5);">
          <div class="text-sm text-muted">Belum ada kode promo sales offline.</div>
        </div>
      `;
    }

    return `
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Kode &amp; Nama Promo</th>
              <th>Sales &amp; Wilayah</th>
              <th>Durasi &amp; Pemakaian</th>
              <th>Status</th>
              <th style="text-align: right;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${state.promos.map((p) => `
              <tr>
                <td data-label="Kode Promo">
                  <div class="fw-bold mono" style="color: var(--primary);">${escapeHtml(p.kode)}</div>
                  <div class="text-sm">${escapeHtml(p.nama)}</div>
                </td>
                <td data-label="Sales & Wilayah">
                  <div class="text-sm">${escapeHtml(p.sales_nama || '-')}</div>
                  <div class="text-xs text-muted">${escapeHtml(p.wilayah || '-')}</div>
                </td>
                <td data-label="Durasi & Kuota">
                  <div class="text-xs fw-bold">${p.durasi_hari} hari (${escapeHtml(p.plan_target)})</div>
                  <div class="text-xs text-muted mono">Terpakai: ${p.terpakai || 0}${p.kuota_maks ? ` / ${p.kuota_maks}` : ' (Tanpa Batas)'}</div>
                </td>
                <td data-label="Status">
                  <span class="badge ${p.aktif ? 'badge-success' : 'badge-secondary'}">${p.aktif ? 'Aktif' : 'Nonaktif'}</span>
                </td>
                <td data-label="Aksi" style="text-align: right;">
                  <div class="table-actions" style="justify-content: flex-end;">
                    <button type="button" class="btn btn-secondary btn-xs" data-promo-copy="${escapeHtml(p.kode)}">${ICONS.copy}<span>Salin</span></button>
                    <button type="button" class="btn btn-ghost btn-xs ${p.aktif ? 'text-danger' : 'text-success'}" data-promo-toggle="${escapeHtml(p.id)}" data-next="${p.aktif ? '0' : '1'}">
                      ${p.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function ikatAksiTabelPromo(scope) {
    scope.querySelectorAll('[data-promo-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const kode = btn.dataset.promoCopy;
        try {
          await navigator.clipboard.writeText(kode);
          showToast(`Kode promo ${kode} disalin!`, 'success', 2000);
        } catch (_) { }
      });
    });

    scope.querySelectorAll('[data-promo-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.promoToggle;
        const aktif = btn.dataset.next === '1';
        try {
          const res = await callAdmin('superAdmin.promo.toggle', { id, aktif });
          showToast(res.pesan || 'Status kode promo diperbarui.', 'success');
          muatDaftarPromo();
        } catch (err) {
          tanganiErrAdmin(err);
        }
      });
    });
  }

  function bukaModalBuatPromo() {
    const modal = showModal({
      title: 'Buat Kode Promo Sales Offline',
      size: 'md',
      body: `
        <form id="form-sa-promo-new" class="stack" style="gap: var(--sp-3);">
          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Kode Promo <span class="wajib">*</span></label>
              <input type="text" class="input mono uppercase" name="kode" placeholder="Contoh: KEDIRI3BLN" required>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Durasi Trial (Hari) <span class="wajib">*</span></label>
              <input type="number" min="1" max="365" class="input mono" name="durasi_hari" value="90" required>
            </div>
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Nama Promo <span class="wajib">*</span></label>
            <input type="text" class="input" name="nama" placeholder="Trial Bisnis Pro 3 Bulan Kunjungan Kediri" required>
          </div>
          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Nama Sales (Opsional)</label>
              <input type="text" class="input" name="sales_nama" placeholder="Nama tim lapangan">
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Wilayah (Opsional)</label>
              <input type="text" class="input" name="wilayah" placeholder="Kediri / Jawa Timur">
            </div>
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Kuota Maksimal (Kosongkan = Tanpa Batas)</label>
            <input type="number" min="1" class="input mono" name="kuota_maks" placeholder="Contoh: 50">
          </div>
          <button type="submit" class="btn btn-primary btn-block" id="btn-sa-create-promo">
            ${ICONS.check}
            <span>Simpan Kode Promo</span>
          </button>
        </form>
      `
    });

    modal.el.querySelector('#form-sa-promo-new')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const btn = modal.el.querySelector('#btn-sa-create-promo');
      btn.disabled = true;
      try {
        const kuotaRaw = String(fd.get('kuota_maks') || '').trim();
        const res = await callAdmin('superAdmin.promo.create', {
          kode: String(fd.get('kode') || '').trim().toUpperCase(),
          nama: String(fd.get('nama') || '').trim(),
          durasi_hari: Number(fd.get('durasi_hari') || 90),
          plan_target: 'trial_pro',
          sales_nama: String(fd.get('sales_nama') || '').trim(),
          wilayah: String(fd.get('wilayah') || '').trim(),
          kuota_maks: kuotaRaw ? Number(kuotaRaw) : null
        });
        modal.close();
        showToast(res.pesan || 'Kode promo berhasil dibuat!', 'success');
        muatDaftarPromo();
      } catch (err) {
        tanganiErrAdmin(err);
        btn.disabled = false;
      }
    });
  }

  async function muatDaftarToko(softOnlyTable = false) {
    const seq = ++state.reqSeq;
    state.loading = true;
    if (softOnlyTable) {
      const wrap = container.querySelector('#sa-toko-table-wrap');
      if (wrap) wrap.innerHTML = renderSkeleton('table', 4);
    } else {
      renderDashboardAdmin();
    }

    try {
      const res = await callAdmin('superAdmin.tenants.list', {
        filter: state.filter,
        q: state.q
      });
      if (seq !== state.reqSeq) return;
      state.ringkasan = res.ringkasan || state.ringkasan;
      state.items = Array.isArray(res.items) ? res.items : [];
      state.loading = false;
      renderDashboardAdmin();
    } catch (err) {
      if (seq !== state.reqSeq) return;
      state.loading = false;
      tanganiErrAdmin(err);
    }
  }

  async function muatDaftarPromo() {
    const seq = ++state.reqSeq;
    state.loading = true;
    renderTabPromo();
    try {
      const res = await callAdmin('superAdmin.promo.list', {});
      if (seq !== state.reqSeq) return;
      state.promos = Array.isArray(res.items) ? res.items : [];
      state.loading = false;
      renderTabPromo();
    } catch (err) {
      if (seq !== state.reqSeq) return;
      state.loading = false;
      tanganiErrAdmin(err);
    }
  }

  function renderTabAddon() {
    const body = container.querySelector('#sa-tab-body');
    if (!body) return;
    const s = state.addonSummary;

    body.innerHTML = `
      <div class="stack" style="gap: var(--sp-3);">
        <div class="card-grid stat-grid">
          <div class="stat-card-pro">
            <div class="stat-card-header">
              <span class="stat-card-title">Total Produk Add-On</span>
              <span class="stat-card-icon">${ICONS.shoppingBag}</span>
            </div>
            <div class="stat-card-value">${s.total_produk}</div>
            <div class="stat-card-desc">${s.produk_aktif} aktif • ${s.produk_landing} tampil di beranda</div>
          </div>
          <div class="stat-card-pro">
            <div class="stat-card-header">
              <span class="stat-card-title">Pesanan Menunggu</span>
              <span class="stat-card-icon">${ICONS.clock}</span>
            </div>
            <div class="stat-card-value" style="color: ${s.pesanan_menunggu > 0 ? 'var(--warning-text)' : 'var(--text)'};">${s.pesanan_menunggu}</div>
            <div class="stat-card-desc">${s.pesanan_diproses} sedang diproses / dikirim</div>
          </div>
          <div class="stat-card-pro">
            <div class="stat-card-header">
              <span class="stat-card-title">Omzet Add-On Terkonfirmasi</span>
              <span class="stat-card-icon">${ICONS.banknote}</span>
            </div>
            <div class="stat-card-value" style="font-size: var(--fs-lg); color: var(--success);">${formatRupiah(s.omzet_selesai_rp || 0)}</div>
            <div class="stat-card-desc">Dari total ${s.total_pesanan} pesanan masuk</div>
          </div>
        </div>

        <div class="card card-body stack" style="gap: var(--sp-3);">
          <div class="row-between items-center" style="gap: var(--sp-2); flex-wrap: wrap;">
            <div>
              <div class="fw-bold text-sm">Katalog Add-On &amp; Perlengkapan Alat Kasir</div>
              <div class="text-xs text-muted">Produk aktif otomatis muncul di menu <strong>Add-On Kasir</strong> member &amp; <strong>Landing Page Beranda</strong>.</div>
            </div>
            <div class="row" style="gap: var(--sp-2);">
              <button type="button" class="btn btn-primary btn-xs" id="btn-sa-add-addon">
                ${ICONS.plus}
                <span>Tambah Produk Add-On</span>
              </button>
              <button type="button" class="btn btn-secondary btn-xs" id="btn-sa-refresh-addon">
                ${ICONS.refresh}
                <span>Segarkan</span>
              </button>
            </div>
          </div>

          ${state.loading ? renderSkeleton('table', 4) : (
            !state.addons.length ? `
              <div class="empty-state" style="padding: var(--sp-8) var(--sp-4);">
                <div class="empty-state-icon">${ICONS.shoppingBag}</div>
                <div class="empty-state-title">Belum Ada Produk Add-On</div>
                <div class="empty-state-desc">Tambahkan kertas struk thermal, printer Bluetooth, scanner barcode, laci uang, atau tablet kasir.</div>
              </div>
            ` : `
              <div class="table-wrap">
                <table class="table">
                  <thead>
                    <tr>
                      <th>Produk</th>
                      <th>Kategori</th>
                      <th class="num">Harga Jual</th>
                      <th>Stok &amp; Tampil</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${state.addons.map((p) => `
                      <tr>
                        <td data-label="Produk">
                          <div class="row items-center" style="gap: 10px;">
                            <div style="width: 46px; height: 46px; border-radius: var(--radius-md); border: 1px solid var(--border); background: var(--surface-2); overflow: hidden; display: grid; place-items: center; flex-shrink: 0;">
                              ${p.foto_url
                                ? `<img src="${escapeHtml(p.foto_url)}" alt="${escapeHtml(p.nama)}" style="width: 100%; height: 100%; object-fit: cover;">`
                                : `<span style="color: var(--text-muted);">${ICONS.shoppingBag}</span>`
                              }
                            </div>
                            <div style="min-width: 0;">
                              <div class="fw-bold text-xs">${escapeHtml(p.nama)}</div>
                              <div class="text-2xs text-muted mono">${escapeHtml(p.kode)} • / ${escapeHtml(p.satuan || 'Unit')} ${p.badge ? `• <span class="text-primary fw-semibold">${escapeHtml(p.badge)}</span>` : ''}</div>
                            </div>
                          </div>
                        </td>
                        <td data-label="Kategori"><span class="badge badge-secondary badge-xs">${escapeHtml(p.kategori)}</span></td>
                        <td data-label="Harga Jual" class="num">
                          <div class="mono fw-bold text-xs">${formatRupiah(p.harga_rp)}</div>
                          ${Number(p.harga_pro_rp) > 0 ? `<div class="text-2xs text-success mono">Pro: ${formatRupiah(p.harga_pro_rp)}</div>` : ''}
                          ${Number(p.harga_coret_rp) > Number(p.harga_rp) ? `<div class="text-2xs text-muted mono" style="text-decoration: line-through;">${formatRupiah(p.harga_coret_rp)}</div>` : ''}
                        </td>
                        <td data-label="Stok & Tampil">
                          <div class="row" style="gap: 4px; flex-wrap: wrap;">
                            <span class="badge ${p.status_stok === 'tersedia' ? 'badge-success' : (p.status_stok === 'preorder' ? 'badge-info' : 'badge-danger')} badge-xs">${escapeHtml(p.status_stok)}</span>
                            ${p.aktif ? '<span class="badge badge-success badge-xs">Aktif</span>' : '<span class="badge badge-danger badge-xs">Nonaktif</span>'}
                            ${p.tampil_landing ? '<span class="badge badge-primary badge-xs">Beranda</span>' : ''}
                          </div>
                        </td>
                        <td data-label="Aksi">
                          <div class="table-actions">
                            <button type="button" class="btn btn-secondary btn-xs" data-addon-edit="${escapeHtml(p.id)}">${ICONS.edit}<span>Ubah</span></button>
                            <button type="button" class="btn btn-danger btn-xs" data-addon-del="${escapeHtml(p.id)}">${ICONS.trash}<span>Hapus</span></button>
                          </div>
                        </td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            `
          )}
        </div>
      </div>
    `;

    body.querySelector('#btn-sa-add-addon')?.addEventListener('click', () => bukaModalFormAddon(null));
    body.querySelector('#btn-sa-refresh-addon')?.addEventListener('click', () => muatDaftarAddon());

    body.querySelectorAll('[data-addon-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = state.addons.find((x) => x.id === btn.dataset.addonEdit);
        if (item) bukaModalFormAddon(item);
      });
    });

    body.querySelectorAll('[data-addon-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = state.addons.find((x) => x.id === btn.dataset.addonDel);
        if (!item) return;
        const ok = await showConfirm({
          title: `Hapus Produk Add-On "${item.nama}"?`,
          message: 'Produk akan dihapus dari etalase member dan landing page. Riwayat pesanan lama tetap aman.',
          confirmText: 'Ya, Hapus',
          danger: true
        });
        if (!ok) return;
        try {
          const res = await callAdmin('superAdmin.addon.delete', { id: item.id });
          showToast(res.pesan || 'Produk Add-On dihapus.', 'success');
          muatDaftarAddon();
        } catch (err) {
          tanganiErrAdmin(err);
        }
      });
    });
  }

  function bukaModalFormAddon(existing) {
    const isEdit = Boolean(existing && existing.id);
    let currentFotoUrl = existing?.foto_url || '';

    const modal = showModal({
      title: isEdit ? `Ubah Add-On: ${existing.nama}` : 'Tambah Produk Add-On & Alat Kasir',
      size: 'lg',
      body: `
        <form id="form-sa-addon" class="stack" style="gap: var(--sp-3);">
          <div class="row items-center" style="gap: var(--sp-3); padding: var(--sp-3); background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius-md); flex-wrap: wrap;">
            <div id="sa-addon-foto-prev" style="width: 78px; height: 78px; border-radius: var(--radius-md); border: 1px solid var(--border); background: var(--surface); overflow: hidden; display: grid; place-items: center; flex-shrink: 0;">
              ${currentFotoUrl
                ? `<img src="${escapeHtml(currentFotoUrl)}" alt="Preview" style="width: 100%; height: 100%; object-fit: cover;">`
                : `<span style="color: var(--text-muted);">${ICONS.image}</span>`
              }
            </div>
            <div class="stack" style="gap: 6px; flex: 1; min-width: 180px;">
              <div class="fw-semibold text-xs">Foto Produk Add-On (Otomatis WebP 640px di Supabase Cloud)</div>
              <div class="row" style="gap: 6px; flex-wrap: wrap;">
                <label class="btn btn-secondary btn-xs" style="cursor: pointer;">
                  ${ICONS.upload}
                  <span>Pilih / Unggah Foto</span>
                  <input type="file" id="inp-sa-addon-file" accept="image/*" style="display: none;">
                </label>
                <button type="button" class="btn btn-ghost btn-xs text-danger" id="btn-sa-addon-clear-foto" style="${currentFotoUrl ? '' : 'display: none;'}">Hapus Foto</button>
              </div>
              <div class="text-2xs text-muted" id="sa-addon-foto-status">${currentFotoUrl ? 'Foto terpasang di Cloud Storage.' : 'Opsional. Format JPG/PNG/WebP otomatis diperkecil.'}</div>
            </div>
          </div>

          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Nama Produk <span class="wajib">*</span></label>
              <input type="text" class="input" name="nama" value="${escapeHtml(existing?.nama || '')}" placeholder="Contoh: Kertas Struk Thermal 58mm (10 Roll)" required>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Kategori <span class="wajib">*</span></label>
              <select class="select" name="kategori">
                ${ADDON_KATEGORI_LIST.map((k) => `<option value="${escapeHtml(k)}" ${existing?.kategori === k ? 'selected' : ''}>${escapeHtml(k)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="grid-3" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Harga Jual Reguler (Rp) <span class="wajib">*</span></label>
              <div class="input-prefix">
                <span>Rp</span>
                <input type="text" inputmode="numeric" data-rupiah="true" class="input mono" name="harga_rp" value="${existing?.harga_rp ? formatInputRupiah(existing.harga_rp) : ''}" placeholder="45.000" autocomplete="off" required>
              </div>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Harga Khusus Bisnis Pro (Rp)</label>
              <div class="input-prefix">
                <span>Rp</span>
                <input type="text" inputmode="numeric" data-rupiah="true" class="input mono" name="harga_pro_rp" value="${formatInputRupiah(existing?.harga_pro_rp || 0)}" placeholder="40.000 (0 = sama)" autocomplete="off">
              </div>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Harga Coret / Promo (Rp)</label>
              <div class="input-prefix">
                <span>Rp</span>
                <input type="text" inputmode="numeric" data-rupiah="true" class="input mono" name="harga_coret_rp" value="${formatInputRupiah(existing?.harga_coret_rp || 0)}" placeholder="55.000 (opsional)" autocomplete="off">
              </div>
            </div>
          </div>

          <div class="grid-3" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Satuan</label>
              <input type="text" class="input" name="satuan" value="${escapeHtml(existing?.satuan || 'Unit')}" placeholder="Unit / Pack / Roll / Paket">
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Status Stok</label>
              <select class="select" name="status_stok">
                <option value="tersedia" ${(existing?.status_stok || 'tersedia') === 'tersedia' ? 'selected' : ''}>Tersedia (Ready)</option>
                <option value="preorder" ${existing?.status_stok === 'preorder' ? 'selected' : ''}>Pre-Order</option>
                <option value="habis" ${existing?.status_stok === 'habis' ? 'selected' : ''}>Stok Habis</option>
              </select>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Label / Badge</label>
              <input type="text" class="input" name="badge" value="${escapeHtml(existing?.badge || '')}" placeholder="Terlaris / Rekomendasi / Promo">
            </div>
          </div>

          <div class="grid-3" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Kode Produk (Auto jika kosong)</label>
              <input type="text" class="input mono uppercase" name="kode" value="${escapeHtml(existing?.kode || '')}" placeholder="ADD-STRUK58">
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Estimasi Stok Qty</label>
              <input type="number" min="0" class="input mono" name="stok_qty" value="${existing?.stok_qty ?? 10}">
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Urutan Tampil (Kecil = Atas)</label>
              <input type="number" min="1" max="9999" class="input mono" name="urutan" value="${existing?.urutan ?? 50}">
            </div>
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Deskripsi Singkat</label>
            <textarea class="input" name="deskripsi" rows="2" placeholder="Jelaskan keunggulan & manfaat produk untuk operasional kasir toko bangunan...">${escapeHtml(existing?.deskripsi || '')}</textarea>
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Spesifikasi / Kompatibilitas (1 baris ringkas)</label>
            <input type="text" class="input" name="spesifikasi" value="${escapeHtml(existing?.spesifikasi || '')}" placeholder="Contoh: Lebar 58mm • Bluetooth & USB • Siap RawBT GAFFI POS">
          </div>

          <div class="row" style="gap: var(--sp-4); flex-wrap: wrap;">
            <label class="row items-center" style="gap: 8px; cursor: pointer;">
              <input type="checkbox" name="tampil_landing" ${existing?.tampil_landing !== false ? 'checked' : ''}>
              <span class="text-xs fw-semibold">Tampilkan di Landing Page Beranda</span>
            </label>
            <label class="row items-center" style="gap: 8px; cursor: pointer;">
              <input type="checkbox" name="aktif" ${existing?.aktif !== false ? 'checked' : ''}>
              <span class="text-xs fw-semibold">Produk Aktif (Tampil ke Member)</span>
            </label>
          </div>

          <button type="submit" class="btn btn-primary btn-block" id="btn-sa-save-addon">
            ${ICONS.check}
            <span>${isEdit ? 'Simpan Perubahan Produk' : 'Tambahkan ke Katalog Add-On'}</span>
          </button>
        </form>
      `
    });

    const prevEl = modal.el.querySelector('#sa-addon-foto-prev');
    const statusEl = modal.el.querySelector('#sa-addon-foto-status');
    const clearBtn = modal.el.querySelector('#btn-sa-addon-clear-foto');

    modal.el.querySelector('#inp-sa-addon-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (statusEl) statusEl.textContent = 'Mengompres & mengunggah foto ke Supabase Cloud...';
      try {
        const { base64, mimeType } = await kompresFotoAddonWebp(file);
        const namaInp = modal.el.querySelector('input[name="nama"]')?.value || 'addon';
        const res = await callAdmin('superAdmin.addon.uploadFoto', {
          base64,
          mimeType,
          nama: namaInp,
          old_url: currentFotoUrl
        });
        currentFotoUrl = res.url || '';
        if (prevEl && currentFotoUrl) {
          prevEl.innerHTML = `<img src="${escapeHtml(currentFotoUrl)}" alt="Preview" style="width: 100%; height: 100%; object-fit: cover;">`;
        }
        if (clearBtn) clearBtn.style.display = '';
        if (statusEl) statusEl.textContent = 'Foto berhasil diunggah ke Cloud Storage!';
      } catch (err) {
        if (statusEl) statusEl.textContent = err?.message || 'Gagal mengunggah foto.';
        showToast(err?.message || 'Gagal upload foto Add-On.', 'error');
      } finally {
        e.target.value = '';
      }
    });

    clearBtn?.addEventListener('click', () => {
      currentFotoUrl = '';
      if (prevEl) prevEl.innerHTML = `<span style="color: var(--text-muted);">${ICONS.image}</span>`;
      clearBtn.style.display = 'none';
      if (statusEl) statusEl.textContent = 'Foto dihapus (klik Simpan untuk menerapkan).';
    });

    modal.el.querySelector('#form-sa-addon')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const btn = modal.el.querySelector('#btn-sa-save-addon');
      btn.disabled = true;
      try {
        const res = await callAdmin('superAdmin.addon.save', {
          id: existing?.id || '',
          kode: String(fd.get('kode') || '').trim().toUpperCase(),
          nama: String(fd.get('nama') || '').trim(),
          kategori: String(fd.get('kategori') || 'Printer Thermal'),
          deskripsi: String(fd.get('deskripsi') || '').trim(),
          spesifikasi: String(fd.get('spesifikasi') || '').trim(),
          satuan: String(fd.get('satuan') || 'Unit').trim(),
          harga_rp: parseRupiah(fd.get('harga_rp') || 0),
          harga_pro_rp: parseRupiah(fd.get('harga_pro_rp') || 0),
          harga_coret_rp: parseRupiah(fd.get('harga_coret_rp') || 0),
          status_stok: String(fd.get('status_stok') || 'tersedia'),
          stok_qty: Number(fd.get('stok_qty') || 0),
          badge: String(fd.get('badge') || '').trim(),
          urutan: Number(fd.get('urutan') || 50),
          foto_url: currentFotoUrl,
          tampil_landing: fd.get('tampil_landing') === 'on',
          aktif: fd.get('aktif') === 'on'
        });
        modal.close();
        showToast(res.pesan || 'Produk Add-On disimpan!', 'success');
        muatDaftarAddon();
      } catch (err) {
        tanganiErrAdmin(err);
        btn.disabled = false;
      }
    });
  }

  function renderTabAddonOrders() {
    const body = container.querySelector('#sa-tab-body');
    if (!body) return;

    const statusFilters = [
      { id: 'semua', label: 'Semua' },
      { id: 'menunggu_bayar', label: 'Menunggu Bayar' },
      { id: 'diproses', label: 'Diproses' },
      { id: 'dikirim', label: 'Dikirim' },
      { id: 'selesai', label: 'Selesai' },
      { id: 'batal', label: 'Dibatalkan' }
    ];

    body.innerHTML = `
      <div class="card card-body stack" style="gap: var(--sp-3);">
        <div class="row-between items-center" style="gap: var(--sp-2); flex-wrap: wrap;">
          <div class="row" style="gap: 6px; flex-wrap: wrap;">
            ${statusFilters.map((f) => `
              <button type="button" class="btn btn-xs ${state.addonOrderFilter === f.id ? 'btn-primary' : 'btn-secondary'}" data-aor-filter="${f.id}">
                ${escapeHtml(f.label)}
              </button>
            `).join('')}
          </div>
          <button type="button" class="btn btn-secondary btn-xs" id="btn-sa-refresh-aor">
            ${ICONS.refresh}
            <span>Segarkan</span>
          </button>
        </div>

        <div class="input-group">
          <span class="input-icon">${ICONS.search}</span>
          <input type="search" class="input" id="inp-sa-cari-aor" placeholder="Cari no. pesanan, kode toko, nama pemesan, WA, atau no. resi..." value="${escapeHtml(state.addonOrderQ)}">
        </div>

        ${state.loading ? renderSkeleton('table', 4) : (
          !state.addonOrders.length ? `
            <div class="empty-state" style="padding: var(--sp-8) var(--sp-4);">
              <div class="empty-state-icon">${ICONS.clipboard}</div>
              <div class="empty-state-title">Belum Ada Pesanan Add-On</div>
              <div class="empty-state-desc">Pesanan alat kasir &amp; ATK dari member POS maupun pengunjung Landing Page akan muncul di sini.</div>
            </div>
          ` : `
            <div class="stack" style="gap: var(--sp-3);">
              ${state.addonOrders.map((o) => {
                const sm = ADDON_ORDER_STATUS_META[o.status] || ADDON_ORDER_STATUS_META.menunggu_bayar;
                const itemsArr = Array.isArray(o.items) ? o.items : [];
                return `
                  <div class="card card-body stack" style="gap: 8px; padding: var(--sp-3); border: 1px solid var(--border);">
                    <div class="row-between items-center" style="gap: 8px; flex-wrap: wrap;">
                      <div class="row items-center" style="gap: 6px; flex-wrap: wrap;">
                        <span class="mono fw-bold text-sm">${escapeHtml(o.no_pesanan)}</span>
                        <span class="badge ${sm.cls} badge-xs">${escapeHtml(sm.label)}</span>
                        <span class="badge badge-secondary badge-xs">${o.sumber === 'landing' ? 'Landing Page' : 'Member POS'}</span>
                      </div>
                      <span class="text-2xs text-muted">${formatTanggal(o.created_at, true)}</span>
                    </div>

                    <div class="grid-2" style="gap: 8px;">
                      <div class="text-xs">
                        <div><strong>${escapeHtml(o.nama_pemesan)}</strong> • <span class="mono">${escapeHtml(o.no_wa)}</span></div>
                        <div class="text-muted">${o.kode_toko ? `<span class="mono fw-semibold">${escapeHtml(o.kode_toko)}</span> • ` : ''}${escapeHtml(o.nama_toko || 'Pengunjung Umum')}</div>
                      </div>
                      <div class="text-xs text-muted">
                        <strong>Alamat:</strong> ${escapeHtml(o.alamat_kirim || '-')}
                      </div>
                    </div>

                    <div class="stack" style="gap: 4px; padding: 8px 10px; background: var(--surface-2); border-radius: var(--radius-md);">
                      ${itemsArr.map((it) => `
                        <div class="row-between text-xs">
                          <span>${escapeHtml(it.nama)} &times; <strong>${it.qty} ${escapeHtml(it.satuan || 'Unit')}</strong></span>
                          <span class="mono fw-semibold">${formatRupiah(it.subtotal_rp)}</span>
                        </div>
                      `).join('')}
                      <div class="row-between text-xs" style="padding-top: 4px; border-top: 1px dashed var(--border);">
                        <span class="fw-bold">Total (${escapeHtml(o.metode_bayar || 'Transfer')})</span>
                        <span class="mono fw-bold text-sm text-primary">${formatRupiah(o.total_rp)}</span>
                      </div>
                    </div>

                    ${o.no_resi ? `<div class="text-xs"><strong>Resi (${escapeHtml(o.ekspedisi || '-')}):</strong> <span class="mono fw-bold">${escapeHtml(o.no_resi)}</span></div>` : ''}
                    ${o.catatan_pemesan ? `<div class="text-xs text-muted"><strong>Catatan Pemesan:</strong> ${escapeHtml(o.catatan_pemesan)}</div>` : ''}

                    <div class="row" style="gap: 6px; flex-wrap: wrap;">
                      <button type="button" class="btn btn-primary btn-xs" data-aor-edit="${escapeHtml(o.id)}">${ICONS.edit}<span>Perbarui Status &amp; Resi</span></button>
                      <button type="button" class="btn btn-secondary btn-xs" data-aor-wa="${escapeHtml(o.id)}">${ICONS.messageCircle}<span>Chat WA Pemesan</span></button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `
        )}
      </div>
    `;

    body.querySelectorAll('[data-aor-filter]').forEach((b) => {
      b.addEventListener('click', () => {
        state.addonOrderFilter = b.dataset.aorFilter;
        muatDaftarAddonOrders();
      });
    });

    let tCari = null;
    body.querySelector('#inp-sa-cari-aor')?.addEventListener('input', (e) => {
      state.addonOrderQ = e.target.value;
      clearTimeout(tCari);
      tCari = setTimeout(() => muatDaftarAddonOrders(), 250);
    });

    body.querySelector('#btn-sa-refresh-aor')?.addEventListener('click', () => muatDaftarAddonOrders());

    body.querySelectorAll('[data-aor-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ord = state.addonOrders.find((x) => x.id === btn.dataset.aorEdit);
        if (ord) bukaModalUpdateOrderAddon(ord);
      });
    });

    body.querySelectorAll('[data-aor-wa]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ord = state.addonOrders.find((x) => x.id === btn.dataset.aorWa);
        if (!ord) return;
        const wa = normalisasiWa(ord.no_wa);
        if (!wa) { showToast('Nomor WA pemesan tidak valid.', 'warning'); return; }
        const sm = ADDON_ORDER_STATUS_META[ord.status] || ADDON_ORDER_STATUS_META.menunggu_bayar;
        const pesan = [
          `Halo Kak *${ord.nama_pemesan}*, pembaruan pesanan Add-On GAFFI DIGITAL POS *${ord.no_pesanan}*:`,
          `Status: *${sm.label}*`,
          ord.no_resi ? `Ekspedisi: ${ord.ekspedisi || '-'} | No. Resi: *${ord.no_resi}*` : '',
          ord.catatan_admin ? `Catatan: ${ord.catatan_admin}` : '',
          `Total: ${formatRupiah(ord.total_rp)}`
        ].filter(Boolean).join('\n');
        bukaTautanEksternal(`https://wa.me/${wa}?text=${encodeURIComponent(pesan)}`);
      });
    });
  }

  function bukaModalUpdateOrderAddon(ord) {
    const modal = showModal({
      title: `Perbarui Pesanan ${ord.no_pesanan}`,
      size: 'sm',
      body: `
        <form id="form-sa-aor-upd" class="stack" style="gap: var(--sp-3);">
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Status Pesanan</label>
            <select class="select" name="status">
              <option value="menunggu_bayar" ${ord.status === 'menunggu_bayar' ? 'selected' : ''}>Menunggu Pembayaran</option>
              <option value="diproses" ${ord.status === 'diproses' ? 'selected' : ''}>Sedang Diproses / Packing</option>
              <option value="dikirim" ${ord.status === 'dikirim' ? 'selected' : ''}>Sudah Dikirim</option>
              <option value="selesai" ${ord.status === 'selesai' ? 'selected' : ''}>Selesai</option>
              <option value="batal" ${ord.status === 'batal' ? 'selected' : ''}>Dibatalkan</option>
            </select>
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Ekspedisi (Opsional)</label>
            <input type="text" class="input" name="ekspedisi" value="${escapeHtml(ord.ekspedisi || '')}" placeholder="J&amp;T / JNE / SPX / Kurir Lokal">
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Nomor Resi Pengiriman</label>
            <input type="text" class="input mono" name="no_resi" value="${escapeHtml(ord.no_resi || '')}" placeholder="Masukkan nomor resi...">
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Catatan Admin untuk Member</label>
            <textarea class="input" name="catatan_admin" rows="2" placeholder="Contoh: Paket dikirim hari ini, estimasi tiba 2 hari">${escapeHtml(ord.catatan_admin || '')}</textarea>
          </div>
          <button type="submit" class="btn btn-primary btn-block" id="btn-sa-aor-save">
            ${ICONS.check}
            <span>Simpan Status Pesanan</span>
          </button>
        </form>
      `
    });

    modal.el.querySelector('#form-sa-aor-upd')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const btn = modal.el.querySelector('#btn-sa-aor-save');
      btn.disabled = true;
      try {
        const res = await callAdmin('superAdmin.addon.updateOrder', {
          id: ord.id,
          status: String(fd.get('status') || 'menunggu_bayar'),
          ekspedisi: String(fd.get('ekspedisi') || '').trim(),
          no_resi: String(fd.get('no_resi') || '').trim(),
          catatan_admin: String(fd.get('catatan_admin') || '').trim()
        });
        modal.close();
        showToast(res.pesan || 'Status pesanan diperbarui!', 'success');
        muatDaftarAddonOrders();
        muatRingkasanAddonRingan();
      } catch (err) {
        tanganiErrAdmin(err);
        btn.disabled = false;
      }
    });
  }

  async function muatRingkasanAddonRingan() {
    try {
      const res = await callAdmin('superAdmin.addon.list', {});
      if (res?.ringkasan) state.addonSummary = res.ringkasan;
      if (Array.isArray(res?.items)) state.addons = res.items;
    } catch (_) { }
  }

  async function muatDaftarAddon() {
    const seq = ++state.reqSeq;
    state.loading = true;
    renderTabAddon();
    try {
      const res = await callAdmin('superAdmin.addon.list', {});
      if (seq !== state.reqSeq) return;
      state.addons = Array.isArray(res.items) ? res.items : [];
      state.addonSummary = res.ringkasan || state.addonSummary;
      state.loading = false;
      renderDashboardAdmin();
    } catch (err) {
      if (seq !== state.reqSeq) return;
      state.loading = false;
      tanganiErrAdmin(err);
    }
  }

  async function muatDaftarAddonOrders() {
    const seq = ++state.reqSeq;
    state.loading = true;
    renderTabAddonOrders();
    try {
      const res = await callAdmin('superAdmin.addon.orders', {
        status: state.addonOrderFilter,
        q: state.addonOrderQ
      });
      if (seq !== state.reqSeq) return;
      state.addonOrders = Array.isArray(res.items) ? res.items : [];
      state.loading = false;
      renderTabAddonOrders();
    } catch (err) {
      if (seq !== state.reqSeq) return;
      state.loading = false;
      tanganiErrAdmin(err);
    }
  }

  function renderTabLandingCms() {
    const body = container.querySelector('#sa-tab-body');
    if (!body) return;
    renderLandingCmsPanel(body, {
      state,
      callAdmin,
      tanganiErrAdmin,
      reloadLandingCms: muatLandingCms,
      openPreviewBeranda: () => bukaTautanEksternal(`${ambilOriginPublik()}/?view=web`)
    });
  }

  async function muatLandingCms() {
    const seq = ++state.reqSeq;
    state.landingCms.loading = true;
    renderTabLandingCms();
    try {
      const res = await callAdmin('superAdmin.landing.get', {});
      if (seq !== state.reqSeq) return;
      state.landingCms.config = res.config || {};
      state.landingCms.guides = Array.isArray(res.guides) ? res.guides : [];
      state.landingCms.customers = Array.isArray(res.customers) ? res.customers : [];
      state.landingCms.loaded = true;
      state.landingCms.loading = false;
      renderTabLandingCms();
    } catch (err) {
      if (seq !== state.reqSeq) return;
      state.landingCms.loading = false;
      tanganiErrAdmin(err);
    }
  }

  render();
  if (getAdminToken()) {
    muatDaftarToko();
    muatRingkasanAddonRingan();
  }
}
