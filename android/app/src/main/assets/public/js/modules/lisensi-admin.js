/**
 * lisensi-admin.js — Panel Admin Developer SaaS GAFFI POS Digital (#/lisensi-admin)
 * Terhubung langsung ke Supabase Edge Function (superAdmin.* via saasCall):
 * - Login Username + Password Super Admin (serta Setup Super Admin Pertama Kali)
 * - Dashboard KPI: Total Toko, Toko Aktif, Bisnis Pro & Estimasi MRR, Trial 3 Bln, Basic Gratis, Tidak Aktif >= 30 Hari
 * - Tab 1 (Daftar Toko): Filter status & tidak aktif >= 30 hari, Nonaktifkan Massal 30 Hari, Upgrade/Perpanjang Pro (Rp 100.000/bln), Beri Trial 3 Bln, Turunkan ke Basic, Aktifkan/Nonaktifkan Toko, Link Katalog & Chat WA
 * - Tab 2 (Kode Promo Sales Offline): Kelola kode promo kunjungan toko (contoh: PRO3BLN) untuk Trial Bisnis Pro 3 Bulan
 */

import { CONFIG } from '../config.js';
import { saasCall } from '../api.js';
import { ICONS, showToast, showModal, showConfirm } from '../utils/ui.js';
import { renderSkeleton } from '../utils/dom.js';
import { escapeHtml, formatRupiah, formatTanggal } from '../utils/format.js';
import { bukaTautanEksternal } from '../utils/native.js';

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
  return isPub ? raw : (CONFIG.LIVE_APP_URL || 'https://admgaffidigital-poskasirtoko.vercel.app');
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

export function renderLisensiAdminModule(container) {
  const state = {
    tab: 'toko', // 'toko' | 'promo'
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
    items: [],
    promos: [],
    reqSeq: 0
  };

  function tanganiErrAdmin(err) {
    const code = String(err?.code || '').toUpperCase();
    if (code === 'AUTH_INVALID' || code === 'AUTH_REQUIRED' || code === 'UNAUTHORIZED') {
      setAdminSession('');
      showToast('Sesi Admin Developer berakhir. Silakan masuk kembali.', 'warning', 4000);
      render();
      return;
    }
    showToast(err?.message || 'Terjadi kesalahan saat menghubungi server.', 'error', 4500);
  }

  async function callAdmin(action, payload = {}) {
    return saasCall(action, payload, { token: getAdminToken(), timeoutMs: 25000 });
  }

  function render() {
    if (!getAdminToken()) {
      renderLayarLoginAdmin();
      return;
    }
    renderDashboardAdmin();
  }

  function renderLayarLoginAdmin() {
    container.innerHTML = `
      <div class="stack" style="gap: var(--sp-4); max-width: 560px; margin: 0 auto;">
        <div class="page-header">
          <div class="page-header-info">
            <h1 class="page-title">Panel Admin Developer SaaS</h1>
            <p class="page-subtitle">Kontrol seluruh toko terdaftar, paket Bisnis Pro, kode promo sales offline, &amp; penonaktifan toko tidak aktif 30 hari</p>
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
            <span class="badge badge-info">Supabase Cloud</span>
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="inp-sa-user">Username Super Admin <span class="wajib">*</span></label>
            <div class="input-group">
              <span class="input-icon">${ICONS.user}</span>
              <input type="text" class="input" id="inp-sa-user" placeholder="Contoh: superadmin" required data-autofocus>
            </div>
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="inp-sa-pass">Password <span class="wajib">*</span></label>
            <div class="input-group">
              <span class="input-icon">${ICONS.userCheck}</span>
              <input type="password" class="input" id="inp-sa-pass" placeholder="Masukkan password Super Admin" required>
            </div>
          </div>

          <button type="submit" class="btn btn-primary btn-block" id="btn-sa-login">
            ${ICONS.userCheck}
            <span>Masuk ke Panel Admin Developer</span>
          </button>
        </form>

        <details class="card card-body">
          <summary class="fw-semibold text-sm" style="cursor: pointer; list-style: none; display: flex; align-items: center; justify-content: space-between;">
            <span>Setup Super Admin Pertama Kali (Bootstrap)</span>
            <span class="text-xs text-muted">Hanya 1x</span>
          </summary>
          <form id="form-sa-bootstrap" class="stack" style="gap: var(--sp-3); margin-top: var(--sp-3);" autocomplete="off">
            <div class="text-xs text-muted">Gunakan kunci <code>BOOTSTRAP_SUPER_ADMIN_KEY</code> yang disetel di Supabase Edge Function Secrets untuk membuat akun Super Admin perdana.</div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="inp-bs-key">Kunci Bootstrap <span class="wajib">*</span></label>
              <input type="password" class="input mono" id="inp-bs-key" placeholder="Masukkan BOOTSTRAP_SUPER_ADMIN_KEY" required>
            </div>
            <div class="grid-2" style="gap: var(--sp-2);">
              <div class="field" style="margin-bottom: 0;">
                <label class="field-label" for="inp-bs-user">Username <span class="wajib">*</span></label>
                <input type="text" class="input mono" id="inp-bs-user" value="superadmin" required>
              </div>
              <div class="field" style="margin-bottom: 0;">
                <label class="field-label" for="inp-bs-nama">Nama Developer <span class="wajib">*</span></label>
                <input type="text" class="input" id="inp-bs-nama" value="Developer GAFFI POS" required>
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
    const hargaPro = formatRupiah(CONFIG.HARGA_PRO_BULANAN || 100000);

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
              <span class="stat-card-title">Bisnis Pro &amp; Estimasi MRR</span>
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

        <div class="segmented" role="tablist" style="display: grid; grid-template-columns: 1fr 1fr;">
          <button type="button" class="btn btn-sm ${state.tab === 'toko' ? 'btn-primary' : 'btn-ghost'}" data-sa-tab="toko">
            ${ICONS.store}
            <span>Daftar Toko (${r.total_toko})</span>
          </button>
          <button type="button" class="btn btn-sm ${state.tab === 'promo' ? 'btn-primary' : 'btn-ghost'}" data-sa-tab="promo">
            ${ICONS.tag}
            <span>Kode Promo Sales Offline</span>
          </button>
        </div>

        <div id="sa-tab-body"></div>
      </div>
    `;

    container.querySelector('#btn-sa-open-promo')?.addEventListener('click', () => {
      bukaTautanEksternal(`${ambilOriginPublik()}/promo`);
    });

    container.querySelector('#btn-sa-logout')?.addEventListener('click', async () => {
      try { await callAdmin('superAdmin.logout', {}); } catch (_) { }
      setAdminSession('');
      showToast('Keluar dari Panel Admin Developer.', 'info');
      render();
    });

    container.querySelectorAll('[data-sa-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tab = btn.dataset.saTab;
        renderDashboardAdmin();
        if (state.tab === 'toko') muatDaftarToko();
        else muatDaftarPromo();
      });
    });

    if (state.tab === 'toko') renderTabToko();
    else renderTabPromo();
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
    const hargaBulan = CONFIG.HARGA_PRO_BULANAN || 100000;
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
              <button type="button" class="btn btn-primary btn-xs" data-plan="pro" data-bulan="1" data-hari="30" data-nom="${hargaBulan}">Pro +1 Bln (Rp 100rb)</button>
              <button type="button" class="btn btn-secondary btn-xs" data-plan="pro" data-bulan="3" data-hari="90" data-nom="${hargaBulan * 3}">Pro +3 Bln (Rp 300rb)</button>
              <button type="button" class="btn btn-secondary btn-xs" data-plan="pro" data-bulan="12" data-hari="365" data-nom="${hargaBulan * 12}">Pro +12 Bln (Rp 1,2jt)</button>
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
              <input type="number" min="0" class="input mono" name="nominal_rp" id="sa-inp-nom" value="${hargaBulan}">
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
        if (inpNom) inpNom.value = b.dataset.nom;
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
          nominal_rp: Math.max(0, Number(fd.get('nominal_rp') || 0)),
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
      `Halo ${t.pemilik_nama || 'Bapak/Ibu'}, informasi akun *GAFFI POS Digital* untuk *${t.nama_toko}*:`,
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
      `Jika membutuhkan bantuan atau upgrade Bisnis Pro (Rp 100.000/bulan), silakan balas pesan ini. Terima kasih!`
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

  render();
  if (getAdminToken()) {
    muatDaftarToko();
  }
}
