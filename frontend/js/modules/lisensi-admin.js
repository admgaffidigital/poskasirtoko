/**
 * lisensi-admin.js — Panel Super Admin Multi-Toko & Langganan (#/lisensi-admin)
 * Terproteksi PIN 6 digit khusus Super Admin (terpisah dari login Owner/Kasir toko biasa).
 * Fitur:
 * - Pengaturan URL Server Master Lisensi (tools/lisensi-server/Code.gs) & Tes Koneksi
 * - Daftar Klien, Tambah/Edit Klien, Perpanjang Cepat (+7h/+30h/+90h/+365h/Lifetime), Suspend/Aktifkan
 * - Salin Link Aktivasi POS (?kode=...), Link Katalog Online (/katalog?kode=...), & Kirim Undangan WA
 * - Riwayat Pembayaran Langganan & Pengaturan WA Support / Masa Tenggang / Ganti PIN Super Admin
 */

import { CONFIG, getLicenseServerUrl, setLicenseServerUrl } from '../config.js';
import { panggilServerLisensi, normalisasiKodeToko } from '../utils/lisensi.js';
import { ICONS, showToast, showModal, showConfirm } from '../utils/ui.js';
import { renderSkeleton } from '../utils/dom.js';
import { escapeHtml, formatRupiah, formatTanggal } from '../utils/format.js';
import { bukaTautanEksternal } from '../utils/native.js';

const KEY_ADMIN_TOKEN = 'pos_lis_adm_token_v1';

function getAdminToken() {
  try { return sessionStorage.getItem(KEY_ADMIN_TOKEN) || ''; } catch (_) { return ''; }
}

function setAdminToken(tok) {
  try {
    if (tok) sessionStorage.setItem(KEY_ADMIN_TOKEN, tok);
    else sessionStorage.removeItem(KEY_ADMIN_TOKEN);
  } catch (_) { }
}

function ambilOriginPublik() {
  const raw = (typeof window !== 'undefined' && window.location && window.location.origin) ? window.location.origin : '';
  const isPub = /^https?:\/\//i.test(raw) && !/^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(raw);
  return isPub ? raw : (CONFIG.LIVE_APP_URL || 'https://admgaffidigital-poskasirtoko.vercel.app');
}

function parseNonNegInt(val, fallback) {
  if (val === '' || val === null || val === undefined) return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : fallback;
}

function normalisasiWa(hp) {
  const d = String(hp || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('62')) return d;
  if (d.startsWith('0')) return '62' + d.slice(1);
  if (d.startsWith('8')) return '62' + d;
  return d;
}

function badgeFaseKlien(k) {
  if (k.fase === 'suspend') return `<span class="badge badge-danger">Suspend</span>`;
  if (k.fase === 'expired') return `<span class="badge badge-danger">Terkunci (Habis)</span>`;
  if (k.fase === 'tenggang') return `<span class="badge badge-danger">Tenggang (Sisa ${k.sisa_tenggang}h)</span>`;
  if (k.fase === 'peringatan') return `<span class="badge badge-warning">Habis ${k.sisa_hari === 0 ? 'Hari Ini' : k.sisa_hari + ' Hari'}</span>`;
  if (k.paket === 'lifetime') return `<span class="badge badge-primary">Lifetime</span>`;
  return `<span class="badge badge-success">Aktif (${k.sisa_hari}h)</span>`;
}

export function renderLisensiAdminModule(container) {
  const state = {
    tab: 'klien', // 'klien' | 'riwayat' | 'konfig'
    q: '',
    filterStatus: 'semua',
    reqSeq: 0,
    items: [],
    ringkasan: { total: 0, aktif: 0, peringatan: 0, tenggang: 0, terkunci: 0, lifetime: 0, omzet_bulan_ini: 0 },
    konfig: { wa_support: CONFIG.SUPPORT_WA || '6285733242474', nama_penyedia: '', default_grace_hari: 3 },
    riwayat: [],
    loading: false
  };

  function render() {
    const serverUrl = getLicenseServerUrl();
    const adminToken = getAdminToken();

    if (!serverUrl || !adminToken) {
      renderLayarMasukSuperAdmin(serverUrl);
      return;
    }

    renderDashboardSuperAdmin();
  }

  function renderLayarMasukSuperAdmin(serverUrl) {
    container.innerHTML = `
      <div class="stack" style="gap: var(--sp-4); max-width: 640px; margin: 0 auto;">
        <div class="page-header">
          <div class="page-header-info">
            <h1 class="page-title">Panel Super Admin Lisensi</h1>
            <p class="page-subtitle">Kelola klien langganan multi-toko, masa aktif, perpanjangan, &amp; akses POS</p>
          </div>
        </div>

        <div class="card card-body stack" style="gap: var(--sp-3);">
          <div class="row-between items-center" style="gap: var(--sp-2);">
            <div class="fw-bold text-sm">1. Alamat Server Master Lisensi (GAS)</div>
            <span class="badge ${serverUrl ? 'badge-success' : 'badge-warning'} text-2xs">${serverUrl ? 'Terisi' : 'Belum Diatur'}</span>
          </div>
          <div class="field">
            <label class="field-label" for="inp-adm-lis-url">URL Web App Server Master Lisensi</label>
            <input type="url" class="input mono text-xs" id="inp-adm-lis-url" placeholder="https://script.google.com/macros/s/.../exec" value="${escapeHtml(serverUrl)}">
            <div class="field-hint">Deploy <code>tools/lisensi-server/Code.gs</code> ke Google Spreadsheet khusus Master Lisensi, lalu tempel URL Web App di sini.</div>
          </div>
          <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-simpan-url-lis">
              ${ICONS.check}
              <span>Simpan &amp; Tes Koneksi</span>
            </button>
          </div>
        </div>

        <form id="form-adm-lis-login" class="card card-body stack" style="gap: var(--sp-3);">
          <div class="fw-bold text-sm">2. Masuk dengan PIN Super Admin (6 Digit)</div>
          <div class="field">
            <label class="field-label" for="inp-adm-lis-pin">PIN Super Admin <span class="wajib">*</span></label>
            <div class="input-group">
              <span class="input-icon">${ICONS.userCheck}</span>
              <input type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" class="input tabular" id="inp-adm-lis-pin" placeholder="••••••" required ${!serverUrl ? 'disabled' : ''}>
            </div>
            <div class="field-hint">PIN 6 digit yang muncul saat menjalankan fungsi <code>setupMasterLisensi()</code> di Apps Script Master Lisensi.</div>
          </div>
          <button type="submit" class="btn btn-primary" id="btn-adm-lis-login" ${!serverUrl ? 'disabled' : ''}>
            ${ICONS.userCheck}
            <span>Masuk ke Panel Super Admin</span>
          </button>
        </form>
      </div>
    `;

    container.querySelector('#btn-simpan-url-lis')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const inp = container.querySelector('#inp-adm-lis-url');
      const url = String(inp?.value || '').trim();
      if (!url || !/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/i.test(url)) {
        showToast('Masukkan URL Web App Google Apps Script yang valid (.../exec).', 'warning');
        return;
      }
      btn.disabled = true;
      try {
        const res = await panggilServerLisensi('lisensi.ping', {}, { serverUrl: url, timeoutMs: 22000 });
        setLicenseServerUrl(url);
        showToast(`Terhubung ke Server Master Lisensi (${res.nama_penyedia || 'OK'})!`, 'success', 3500);
        render();
      } catch (err) {
        showToast(err.message || 'Gagal terhubung ke Server Master Lisensi.', 'error', 4500);
      } finally {
        btn.disabled = false;
      }
    });

    container.querySelector('#form-adm-lis-login')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const pin = String(container.querySelector('#inp-adm-lis-pin')?.value || '').trim();
      const btn = container.querySelector('#btn-adm-lis-login');
      if (!/^\d{6}$/.test(pin)) {
        showToast('PIN Super Admin wajib 6 digit angka.', 'warning');
        return;
      }
      btn.disabled = true;
      try {
        const res = await panggilServerLisensi('admin.login', { pin });
        setAdminToken(res.admin_token);
        state.konfig = {
          wa_support: res.wa_support || CONFIG.SUPPORT_WA,
          nama_penyedia: res.nama_penyedia || '',
          default_grace_hari: parseNonNegInt(res.default_grace_hari, 3)
        };
        showToast('Selamat datang di Panel Super Admin Lisensi!', 'success', 2500);
        render();
        muatDataKlien();
      } catch (err) {
        showToast(err.message || 'PIN Super Admin salah.', 'error');
        btn.disabled = false;
      }
    });
  }

  function renderDashboardSuperAdmin() {
    const r = state.ringkasan;
    const perluPerhatian = (r.peringatan || 0) + (r.tenggang || 0);

    container.innerHTML = `
      <div class="stack" style="gap: var(--sp-4);">
        <div class="page-header">
          <div class="page-header-info">
            <h1 class="page-title">Panel Super Admin Lisensi</h1>
            <p class="page-subtitle">Kontrol langganan multi-toko, perpanjangan cepat, &amp; link undangan klien</p>
          </div>
          <div class="row page-header-actions" style="flex-wrap: wrap; gap: var(--sp-2);">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-lis-landing-page" title="Buka Halaman Promo / Landing Page Publik (/promo)">
              ${ICONS.arrowUpRight}
              <span>Landing Page</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-lis-copy-promo" title="Salin Link Landing Page (/promo)">
              ${ICONS.copy}
              <span>Salin Link</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-lis-adm-logout">
              ${ICONS.logout}
              <span>Keluar Admin</span>
            </button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-lis-tambah-klien">
              ${ICONS.plus}
              <span>Tambah Klien</span>
            </button>
          </div>
        </div>

        <div class="card-grid stat-grid">
          <div class="stat-card-pro">
            <div class="stat-card-header">
              <span class="stat-card-title">Total Klien</span>
              <span class="stat-card-icon">${ICONS.store}</span>
            </div>
            <div class="stat-card-value">${r.total}</div>
            <div class="stat-card-desc">${r.aktif} aktif • ${r.lifetime} lifetime</div>
          </div>
          <div class="stat-card-pro">
            <div class="stat-card-header">
              <span class="stat-card-title">Segera Habis / Tenggang</span>
              <span class="stat-card-icon">${ICONS.alertTriangle}</span>
            </div>
            <div class="stat-card-value" style="color: ${perluPerhatian > 0 ? 'var(--warning)' : 'var(--text)'};">${perluPerhatian}</div>
            <div class="stat-card-desc">${r.peringatan} H-7 • ${r.tenggang} tenggang</div>
          </div>
          <div class="stat-card-pro">
            <div class="stat-card-header">
              <span class="stat-card-title">Terkunci / Suspend</span>
              <span class="stat-card-icon">${ICONS.xCircle}</span>
            </div>
            <div class="stat-card-value" style="color: ${r.terkunci > 0 ? 'var(--danger)' : 'var(--text)'};">${r.terkunci}</div>
            <div class="stat-card-desc">Menunggu perpanjangan</div>
          </div>
          <div class="stat-card-pro">
            <div class="stat-card-header">
              <span class="stat-card-title">Omzet Langganan Bln Ini</span>
              <span class="stat-card-icon">${ICONS.banknote}</span>
            </div>
            <div class="stat-card-value" style="font-size: var(--fs-lg);">${formatRupiah(r.omzet_bulan_ini || 0)}</div>
            <div class="stat-card-desc">Tercatat di Riwayat Bayar</div>
          </div>
        </div>

        <div class="segmented pgw-tabs-bar is-3col" role="tablist">
          <button type="button" class="pgw-tab-btn ${state.tab === 'klien' ? 'active' : ''}" data-lis-tab="klien">
            ${ICONS.store}
            <span class="lis-tab-desktop">Daftar Klien</span>
            <span class="lis-tab-mobile">Klien</span>
          </button>
          <button type="button" class="pgw-tab-btn ${state.tab === 'riwayat' ? 'active' : ''}" data-lis-tab="riwayat">
            ${ICONS.clipboard}
            <span class="lis-tab-desktop">Riwayat Bayar</span>
            <span class="lis-tab-mobile">Riwayat</span>
          </button>
          <button type="button" class="pgw-tab-btn ${state.tab === 'konfig' ? 'active' : ''}" data-lis-tab="konfig">
            ${ICONS.settings}
            <span class="lis-tab-desktop">Pengaturan Master</span>
            <span class="lis-tab-mobile">Master</span>
          </button>
        </div>

        <div id="lis-adm-tab-body"></div>
      </div>
    `;

    container.querySelector('#btn-lis-landing-page')?.addEventListener('click', () => {
      const urlPromo = `${ambilOriginPublik()}/promo`;
      bukaTautanEksternal(urlPromo);
    });

    container.querySelector('#btn-lis-copy-promo')?.addEventListener('click', async () => {
      const urlPromo = `${ambilOriginPublik()}/promo`;
      try {
        await navigator.clipboard.writeText(urlPromo);
        showToast('Link Landing Page (/promo) berhasil disalin!', 'success', 2600);
      } catch (_) {
        showToast(`Link Promo: ${urlPromo}`, 'info', 4500);
      }
    });

    container.querySelector('#btn-lis-adm-logout')?.addEventListener('click', () => {
      setAdminToken('');
      showToast('Keluar dari sesi Super Admin.', 'info');
      render();
    });

    container.querySelector('#btn-lis-tambah-klien')?.addEventListener('click', () => {
      bukaModalFormKlien(null);
    });

    container.querySelectorAll('[data-lis-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tab = btn.dataset.lisTab;
        renderDashboardSuperAdmin();
        if (state.tab === 'klien') muatDataKlien();
        else if (state.tab === 'riwayat') muatRiwayatBayar();
        else renderTabKonfig();
      });
    });

    if (state.tab === 'klien') renderTabKlien();
    else if (state.tab === 'riwayat') renderTabRiwayat();
    else renderTabKonfig();
  }

  function renderTabKlien() {
    const body = container.querySelector('#lis-adm-tab-body');
    if (!body) return;

    body.innerHTML = `
      <div class="card card-body stack" style="gap: var(--sp-3);">
        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap; align-items: center;">
          <div class="input-group grow" style="min-width: 220px;">
            <span class="input-icon">${ICONS.search}</span>
            <input type="text" class="input" id="inp-lis-cari" placeholder="Cari kode toko, nama toko, owner, HP..." value="${escapeHtml(state.q)}">
          </div>
          <select class="select" id="sel-lis-filter" style="width: auto; min-width: 170px;">
            <option value="semua" ${state.filterStatus === 'semua' ? 'selected' : ''}>Semua Status</option>
            <option value="aktif" ${state.filterStatus === 'aktif' ? 'selected' : ''}>Aktif</option>
            <option value="perlu_perhatian" ${state.filterStatus === 'perlu_perhatian' ? 'selected' : ''}>Segera Habis / Tenggang</option>
            <option value="terkunci" ${state.filterStatus === 'terkunci' ? 'selected' : ''}>Terkunci / Suspend</option>
            <option value="lifetime" ${state.filterStatus === 'lifetime' ? 'selected' : ''}>Lifetime</option>
          </select>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-lis-refresh">
            ${ICONS.refresh}
            <span>Segarkan</span>
          </button>
        </div>

        <div id="lis-klien-table-wrap">
          ${state.loading ? renderSkeleton('table', 4) : renderTabelKlienHtml()}
        </div>
      </div>
    `;

    let tSearch = null;
    body.querySelector('#inp-lis-cari')?.addEventListener('input', (e) => {
      state.q = e.target.value;
      clearTimeout(tSearch);
      tSearch = setTimeout(() => muatDataKlien(true), 250);
    });

    body.querySelector('#sel-lis-filter')?.addEventListener('change', (e) => {
      state.filterStatus = e.target.value;
      muatDataKlien(true);
    });

    body.querySelector('#btn-lis-refresh')?.addEventListener('click', () => muatDataKlien(false));
    ikatAksiTabelKlien(body);
  }

  function renderTabelKlienHtml() {
    if (!state.items.length) {
      return `
        <div class="empty-state text-center" style="padding: var(--sp-6);">
          <div class="empty-icon">${ICONS.store}</div>
          <div class="fw-bold">Belum ada klien terdaftar</div>
          <div class="text-xs text-muted">Klik tombol <strong>Tambah Klien</strong> di kanan atas untuk mendaftarkan toko langganan pertama Anda.</div>
        </div>
      `;
    }

    return `
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Kode &amp; Nama Toko</th>
              <th>Owner &amp; WhatsApp</th>
              <th>Paket &amp; Masa Aktif</th>
              <th>Status</th>
              <th style="text-align: right;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${state.items.map((k) => `
              <tr>
                <td data-label="Toko">
                  <div class="fw-bold mono" style="color: var(--primary);">${escapeHtml(k.kode_toko)}</div>
                  <div class="fw-semibold text-sm">${escapeHtml(k.nama_toko)}</div>
                  ${k.catatan ? `<div class="text-2xs text-muted">${escapeHtml(k.catatan)}</div>` : ''}
                </td>
                <td data-label="Owner & WA">
                  <div class="text-sm">${escapeHtml(k.nama_owner || '-')}</div>
                  <div class="text-xs text-muted mono">${escapeHtml(k.hp_owner || '-')}</div>
                </td>
                <td data-label="Paket & Berlaku">
                  <div class="text-xs uppercase fw-bold">${escapeHtml(k.paket)}</div>
                  <div class="text-xs mono text-muted">${k.paket === 'lifetime' ? 'Selamanya' : `s/d ${escapeHtml(k.berakhir_pada || '-')}`}</div>
                  <div class="text-2xs text-muted">Tenggang: ${k.grace_hari} hari</div>
                </td>
                <td data-label="Status">
                  ${badgeFaseKlien(k)}
                </td>
                <td data-label="Aksi" style="text-align: right;">
                  <div class="table-actions table-actions-grid-mobile" style="justify-content: flex-end;">
                    <button type="button" class="btn btn-primary btn-xs" data-act="perpanjang" data-id="${escapeHtml(k.id)}">Perpanjang</button>
                    <button type="button" class="btn btn-secondary btn-xs" data-act="link" data-id="${escapeHtml(k.id)}">Link / WA</button>
                    <button type="button" class="btn btn-secondary btn-xs btn-icon" data-act="edit" data-id="${escapeHtml(k.id)}" title="Edit Klien">${ICONS.edit}</button>
                    <button type="button" class="btn btn-ghost btn-xs ${k.status === 'suspend' ? 'text-success' : 'text-warning'}" data-act="toggle" data-id="${escapeHtml(k.id)}">
                      ${k.status === 'suspend' ? 'Aktifkan' : 'Suspend'}
                    </button>
                    <button type="button" class="btn btn-ghost btn-xs btn-icon text-danger" data-act="hapus" data-id="${escapeHtml(k.id)}" title="Hapus Klien">${ICONS.trash}</button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function ikatAksiTabelKlien(scope) {
    scope.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        const act = btn.dataset.act;
        const klien = state.items.find((x) => x.id === id);
        if (!klien) return;

        if (act === 'edit') {
          bukaModalFormKlien(klien);
        } else if (act === 'perpanjang') {
          bukaModalPerpanjang(klien);
        } else if (act === 'link') {
          bukaModalLinkUndangan(klien);
        } else if (act === 'toggle') {
          const nextStatus = klien.status === 'suspend' ? 'aktif' : 'suspend';
          const ok = await showConfirm({
            title: nextStatus === 'suspend' ? 'Suspend Akses Klien?' : 'Aktifkan Kembali Klien?',
            message: nextStatus === 'suspend'
              ? `Akses POS untuk "${klien.nama_toko}" (${klien.kode_toko}) akan langsung terkunci sampai Anda aktifkan kembali. Data mereka tetap aman.`
              : `Aktifkan kembali akses POS untuk "${klien.nama_toko}" (${klien.kode_toko})?`,
            confirmText: nextStatus === 'suspend' ? 'Ya, Suspend' : 'Ya, Aktifkan',
            danger: nextStatus === 'suspend'
          });
          if (!ok) return;
          try {
            await panggilServerLisensi('admin.setStatus', { id: klien.id, status: nextStatus }, { adminToken: getAdminToken() });
            showToast(`Status ${klien.nama_toko} diubah menjadi ${nextStatus.toUpperCase()}.`, 'success');
            muatDataKlien();
          } catch (err) {
            tanganiErrAdmin(err);
          }
        } else if (act === 'hapus') {
          const ok = await showConfirm({
            title: 'Hapus Klien dari Master Lisensi?',
            message: `Hapus "${klien.nama_toko}" (${klien.kode_toko}) dari daftar lisensi? (Spreadsheet milik klien sendiri tidak ikut terhapus.)`,
            confirmText: 'Ya, Hapus',
            danger: true
          });
          if (!ok) return;
          try {
            await panggilServerLisensi('admin.hapusKlien', { id: klien.id }, { adminToken: getAdminToken() });
            showToast(`Klien ${klien.kode_toko} berhasil dihapus.`, 'success');
            muatDataKlien();
          } catch (err) {
            tanganiErrAdmin(err);
          }
        }
      });
    });
  }

  function bukaModalFormKlien(klien) {
    const isEdit = Boolean(klien);
    const modal = showModal({
      title: isEdit ? `Edit Klien — ${klien.kode_toko}` : 'Tambah Klien Langganan Baru',
      size: 'md',
      body: `
        <form id="form-lis-klien" class="stack" style="gap: var(--sp-3);">
          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field">
              <label class="field-label">Kode Toko <span class="wajib">*</span></label>
              <input type="text" class="input mono uppercase" name="kode_toko" placeholder="TB-BERKAH01" value="${escapeHtml(klien?.kode_toko || '')}" required>
            </div>
            <div class="field">
              <label class="field-label">Nama Toko <span class="wajib">*</span></label>
              <input type="text" class="input" name="nama_toko" placeholder="TB. Berkah Jaya" value="${escapeHtml(klien?.nama_toko || '')}" required>
            </div>
          </div>

          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field">
              <label class="field-label">Nama Pemilik (Owner)</label>
              <input type="text" class="input" name="nama_owner" placeholder="Bapak Budi" value="${escapeHtml(klien?.nama_owner || '')}">
            </div>
            <div class="field">
              <label class="field-label">No. WhatsApp Owner</label>
              <input type="tel" class="input mono" name="hp_owner" placeholder="081234567890" value="${escapeHtml(klien?.hp_owner || '')}">
            </div>
          </div>

          <div class="field">
            <label class="field-label">URL Web App GAS Klien <span class="wajib">*</span></label>
            <input type="url" class="input mono text-xs" name="api_url" placeholder="https://script.google.com/macros/s/.../exec" value="${escapeHtml(klien?.api_url || '')}" required>
          </div>

          <div class="grid-3" style="gap: var(--sp-2);">
            <div class="field">
              <label class="field-label">Paket</label>
              <select class="select" name="paket" id="sel-klien-paket">
                <option value="trial" ${klien?.paket === 'trial' ? 'selected' : ''}>Trial</option>
                <option value="bulanan" ${!klien || klien.paket === 'bulanan' ? 'selected' : ''}>Bulanan</option>
                <option value="tahunan" ${klien?.paket === 'tahunan' ? 'selected' : ''}>Tahunan</option>
                <option value="lifetime" ${klien?.paket === 'lifetime' ? 'selected' : ''}>Lifetime</option>
              </select>
            </div>
            <div class="field">
              <label class="field-label">Berakhir Pada</label>
              <input type="date" class="input mono" name="berakhir_pada" id="inp-klien-berakhir" value="${escapeHtml(klien?.berakhir_pada || '')}">
            </div>
            <div class="field">
              <label class="field-label">Masa Tenggang (Hari)</label>
              <input type="number" min="0" max="30" class="input mono" name="grace_hari" value="${escapeHtml(String(klien?.grace_hari ?? state.konfig.default_grace_hari ?? 3))}">
            </div>
          </div>

          <div class="field">
            <label class="field-label">Catatan Internal</label>
            <input type="text" class="input" name="catatan" placeholder="Contoh: Paket perdana + sudah setting printer USB" value="${escapeHtml(klien?.catatan || '')}">
          </div>

          <button type="submit" class="btn btn-primary btn-block" id="btn-simpan-klien">
            ${ICONS.check}
            <span>${isEdit ? 'Simpan Perubahan Klien' : 'Daftarkan Klien Baru'}</span>
          </button>
        </form>
      `
    });

    const selPaket = modal.el.querySelector('#sel-klien-paket');
    const inpBerakhir = modal.el.querySelector('#inp-klien-berakhir');
    const syncDateState = () => {
      if (!inpBerakhir) return;
      const isLife = selPaket?.value === 'lifetime';
      inpBerakhir.disabled = isLife;
      if (isLife) inpBerakhir.value = '';
    };
    selPaket?.addEventListener('change', syncDateState);
    syncDateState();

    modal.el.querySelector('#form-lis-klien')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const btn = modal.el.querySelector('#btn-simpan-klien');
      btn.disabled = true;
      try {
        await panggilServerLisensi('admin.simpanKlien', {
          id: klien?.id || '',
          kode_toko: normalisasiKodeToko(fd.get('kode_toko')),
          nama_toko: String(fd.get('nama_toko') || '').trim(),
          nama_owner: String(fd.get('nama_owner') || '').trim(),
          hp_owner: String(fd.get('hp_owner') || '').trim(),
          alamat: klien?.alamat || '',
          maks_user: klien?.maks_user ?? 0,
          api_url: String(fd.get('api_url') || '').trim(),
          paket: String(fd.get('paket') || 'bulanan'),
          status: klien?.status || 'aktif',
          berakhir_pada: String(fd.get('berakhir_pada') || '').trim(),
          grace_hari: parseNonNegInt(fd.get('grace_hari'), 3),
          catatan: String(fd.get('catatan') || '').trim()
        }, { adminToken: getAdminToken() });
        modal.close();
        showToast(isEdit ? 'Data klien diperbarui!' : 'Klien baru berhasil didaftarkan!', 'success');
        muatDataKlien();
      } catch (err) {
        tanganiErrAdmin(err);
        btn.disabled = false;
      }
    });
  }

  function bukaModalPerpanjang(klien) {
    const modal = showModal({
      title: `Perpanjang Langganan — ${klien.nama_toko}`,
      size: 'md',
      body: `
        <form id="form-lis-perpanjang" class="stack" style="gap: var(--sp-3);">
          <div class="card card-body" style="background: var(--surface-2); border: 1px solid var(--border); padding: var(--sp-3);">
            <div class="text-xs text-muted">Kode Toko: <strong class="mono">${escapeHtml(klien.kode_toko)}</strong></div>
            <div class="text-xs text-muted">Berakhir saat ini: <strong class="mono">${klien.paket === 'lifetime' ? 'LIFETIME' : escapeHtml(klien.berakhir_pada || '-')}</strong></div>
          </div>

          <div class="field">
            <label class="field-label">Pilih Paket Perpanjangan Cepat</label>
            <div class="row" style="gap: 6px; flex-wrap: wrap;" id="preset-durasi-lis">
              <button type="button" class="btn btn-secondary btn-xs" data-paket="trial" data-hari="7" data-nom="0">+7 Hari Trial</button>
              <button type="button" class="btn btn-primary btn-xs" data-paket="bulanan" data-hari="30" data-nom="150000">+1 Bulan (30h)</button>
              <button type="button" class="btn btn-secondary btn-xs" data-paket="bulanan" data-hari="90" data-nom="420000">+3 Bulan (90h)</button>
              <button type="button" class="btn btn-secondary btn-xs" data-paket="tahunan" data-hari="365" data-nom="1500000">+1 Tahun (365h)</button>
              <button type="button" class="btn btn-secondary btn-xs" data-paket="lifetime" data-hari="0" data-nom="0">Lifetime</button>
            </div>
          </div>

          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field">
              <label class="field-label">Paket</label>
              <select class="select" name="paket" id="inp-ext-paket">
                <option value="trial">Trial</option>
                <option value="bulanan" selected>Bulanan</option>
                <option value="tahunan">Tahunan</option>
                <option value="lifetime">Lifetime</option>
              </select>
            </div>
            <div class="field">
              <label class="field-label">Tambah Durasi (Hari)</label>
              <input type="number" min="1" class="input mono" name="durasi_hari" id="inp-ext-hari" value="30">
            </div>
          </div>

          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field">
              <label class="field-label">Nominal Pembayaran (Rp)</label>
              <input type="number" min="0" class="input mono" name="nominal" id="inp-ext-nom" value="150000">
            </div>
            <div class="field">
              <label class="field-label">Metode Bayar</label>
              <select class="select" name="metode">
                <option value="transfer">Transfer Bank</option>
                <option value="qris">QRIS</option>
                <option value="tunai">Tunai</option>
                <option value="promo">Gratis / Promo</option>
              </select>
            </div>
          </div>

          <div class="field">
            <label class="field-label">Catatan</label>
            <input type="text" class="input" name="catatan" placeholder="Contoh: Transfer BCA lunas">
          </div>

          <button type="submit" class="btn btn-primary btn-block" id="btn-submit-ext">
            ${ICONS.check}
            <span>Simpan &amp; Aktifkan Langganan</span>
          </button>
        </form>
      `
    });

    const selExtPaket = modal.el.querySelector('#inp-ext-paket');
    const inpExtHari = modal.el.querySelector('#inp-ext-hari');
    const syncExtState = () => {
      if (!inpExtHari) return;
      const isLife = selExtPaket?.value === 'lifetime';
      inpExtHari.disabled = isLife;
      inpExtHari.min = isLife ? '0' : '1';
      if (isLife) inpExtHari.value = '0';
      else if (Number(inpExtHari.value) < 1) inpExtHari.value = '30';
    };
    selExtPaket?.addEventListener('change', syncExtState);
    syncExtState();

    modal.el.querySelectorAll('#preset-durasi-lis button').forEach((b) => {
      b.addEventListener('click', () => {
        modal.el.querySelectorAll('#preset-durasi-lis button').forEach((x) => {
          x.classList.remove('btn-primary');
          x.classList.add('btn-secondary');
        });
        b.classList.remove('btn-secondary');
        b.classList.add('btn-primary');
        if (selExtPaket) selExtPaket.value = b.dataset.paket;
        if (inpExtHari) inpExtHari.value = b.dataset.hari;
        modal.el.querySelector('#inp-ext-nom').value = b.dataset.nom;
        syncExtState();
      });
    });

    modal.el.querySelector('#form-lis-perpanjang')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const btn = modal.el.querySelector('#btn-submit-ext');
      const paketDipilih = String(fd.get('paket') || 'bulanan');
      const durasiDipilih = paketDipilih === 'lifetime' ? 0 : parseNonNegInt(fd.get('durasi_hari'), 0);
      if (paketDipilih !== 'lifetime' && durasiDipilih < 1) {
        showToast('Durasi perpanjangan minimal 1 hari untuk paket non-lifetime.', 'warning');
        return;
      }
      btn.disabled = true;
      try {
        const res = await panggilServerLisensi('admin.perpanjang', {
          id: klien.id,
          paket: paketDipilih,
          durasi_hari: durasiDipilih,
          nominal: parseNonNegInt(fd.get('nominal'), 0),
          metode: String(fd.get('metode') || 'transfer'),
          catatan: String(fd.get('catatan') || '').trim()
        }, { adminToken: getAdminToken() });
        modal.close();
        showToast(`Langganan ${klien.nama_toko} diperpanjang s/d ${res?.bayar?.berakhir_sesudah || 'AKTIF'}!`, 'success', 4000);
        muatDataKlien();
      } catch (err) {
        tanganiErrAdmin(err);
        btn.disabled = false;
      }
    });
  }

  function bukaModalLinkUndangan(klien) {
    const origin = ambilOriginPublik();
    const linkPos = `${origin}/?kode=${encodeURIComponent(klien.kode_toko)}`;
    const linkKatalog = `${origin}/katalog?kode=${encodeURIComponent(klien.kode_toko)}`;
    const waKlien = normalisasiWa(klien.hp_owner);

    const teksUndangan = [
      `Halo ${klien.nama_owner || 'Bapak/Ibu'}, sistem *GAFFI DIGITAL — Mitra Kasir Toko Bangunan* untuk *${klien.nama_toko}* sudah AKTIF!`,
      '',
      `• *Kode Toko:* ${klien.kode_toko}`,
      `• *Paket:* ${String(klien.paket || '').toUpperCase()}${klien.berakhir_pada ? ` (aktif s/d ${klien.berakhir_pada})` : ''}`,
      '',
      `*1. Link Aplikasi Kasir (PC / HP / Tablet):*`,
      linkPos,
      '',
      `*2. Link Etalase Katalog Online Pembeli (bisa dipasang di Bio WA & Google Maps):*`,
      linkKatalog,
      '',
      `Cukup klik link #1 di Chrome/Edge atau masukkan Kode Toko *${klien.kode_toko}* pada aplikasi Android APK. Siap bantu kapan pun dibutuhkan!`
    ].join('\n');

    const modal = showModal({
      title: `Link Akses & Undangan — ${klien.nama_toko}`,
      size: 'md',
      body: `
        <div class="stack" style="gap: var(--sp-3);">
          <div class="field">
            <label class="field-label">Link Aplikasi GAFFI DIGITAL (Auto-Aktivasi)</label>
            <div class="row" style="gap: 6px;">
              <input type="text" class="input mono text-xs grow" readonly value="${escapeHtml(linkPos)}">
              <button type="button" class="btn btn-secondary btn-sm" id="btn-copy-link-pos">${ICONS.copy}</button>
            </div>
          </div>
          <div class="field">
            <label class="field-label">Link Katalog Online Publik Toko Klien</label>
            <div class="row" style="gap: 6px;">
              <input type="text" class="input mono text-xs grow" readonly value="${escapeHtml(linkKatalog)}">
              <button type="button" class="btn btn-secondary btn-sm" id="btn-copy-link-kat">${ICONS.copy}</button>
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-block" id="btn-send-wa-undangan">
            ${ICONS.messageCircle}
            <span>Kirim Undangan &amp; Link ke WhatsApp Klien</span>
          </button>
        </div>
      `
    });

    modal.el.querySelector('#btn-copy-link-pos')?.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(linkPos); showToast('Link POS klien disalin!', 'success'); } catch (_) { }
    });
    modal.el.querySelector('#btn-copy-link-kat')?.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(linkKatalog); showToast('Link Katalog Online klien disalin!', 'success'); } catch (_) { }
    });
    modal.el.querySelector('#btn-send-wa-undangan')?.addEventListener('click', () => {
      const targetUrl = waKlien
        ? `https://wa.me/${waKlien}?text=${encodeURIComponent(teksUndangan)}`
        : `https://wa.me/?text=${encodeURIComponent(teksUndangan)}`;
      bukaTautanEksternal(targetUrl);
    });
  }

  function renderTabRiwayat() {
    const body = container.querySelector('#lis-adm-tab-body');
    if (!body) return;

    body.innerHTML = `
      <div class="card card-body stack" style="gap: var(--sp-3);">
        <div class="row-between items-center">
          <div class="fw-bold text-sm">Riwayat Pembayaran &amp; Perpanjangan Langganan</div>
          <button type="button" class="btn btn-secondary btn-xs" id="btn-riw-lis-refresh">${ICONS.refresh}<span>Segarkan</span></button>
        </div>
        ${state.loading ? renderSkeleton('table', 4) : (
          !state.riwayat.length
            ? `<div class="empty-state text-center" style="padding: var(--sp-5);"><div class="text-muted text-sm">Belum ada riwayat perpanjangan tercatat.</div></div>`
            : `
              <div class="table-wrap">
                <table class="table">
                  <thead>
                    <tr>
                      <th>Tanggal</th>
                      <th>Klien</th>
                      <th>Paket &amp; Masa Aktif</th>
                      <th style="text-align: right;">Nominal</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${state.riwayat.map((r) => `
                      <tr>
                        <td data-label="Tanggal" class="text-xs mono">${escapeHtml(formatTanggal(r.created_at, true))}</td>
                        <td data-label="Klien">
                          <div class="fw-bold mono text-xs" style="color: var(--primary);">${escapeHtml(r.kode_toko)}</div>
                          <div class="text-sm">${escapeHtml(r.nama_toko)}</div>
                        </td>
                        <td data-label="Paket">
                          <div class="text-xs uppercase fw-bold">${escapeHtml(r.paket)} (${r.durasi_hari ? '+' + r.durasi_hari + ' hari' : 'Lifetime'})</div>
                          <div class="text-2xs text-muted mono">${escapeHtml(r.berakhir_sebelum || '-')} → ${escapeHtml(r.berakhir_sesudah || '-')}</div>
                          ${r.catatan ? `<div class="text-2xs text-muted">${escapeHtml(r.catatan)}</div>` : ''}
                        </td>
                        <td data-label="Nominal" style="text-align: right;" class="fw-bold mono">
                          ${formatRupiah(r.nominal || 0)}
                          <div class="text-2xs text-muted uppercase">${escapeHtml(r.metode || '-')}</div>
                        </td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            `
        )}
      </div>
    `;

    body.querySelector('#btn-riw-lis-refresh')?.addEventListener('click', () => muatRiwayatBayar());
  }

  function renderTabKonfig() {
    const body = container.querySelector('#lis-adm-tab-body');
    if (!body) return;

    body.innerHTML = `
      <div class="grid-2" style="gap: var(--sp-3); align-items: start;">
        <form id="form-lis-konfig" class="card card-body stack" style="gap: var(--sp-3);">
          <div class="fw-bold text-sm">Pengaturan Umum Master Lisensi</div>
          <div class="field">
            <label class="field-label">WhatsApp Support / Perpanjangan (628...)</label>
            <input type="text" class="input mono" name="wa_support" value="${escapeHtml(state.konfig.wa_support || '')}" required>
          </div>
          <div class="field">
            <label class="field-label">Nama Penyedia Aplikasi</label>
            <input type="text" class="input" name="nama_penyedia" value="${escapeHtml(state.konfig.nama_penyedia || '')}">
          </div>
          <div class="field">
            <label class="field-label">Masa Tenggang Default (Hari)</label>
            <input type="number" min="0" max="30" class="input mono" name="default_grace_hari" value="${escapeHtml(String(state.konfig.default_grace_hari ?? 3))}">
          </div>
          <button type="submit" class="btn btn-primary btn-sm" id="btn-save-lis-konfig">${ICONS.check}<span>Simpan Pengaturan</span></button>
        </form>

        <form id="form-lis-ganti-pin" class="card card-body stack" style="gap: var(--sp-3);">
          <div class="fw-bold text-sm">Ganti PIN Super Admin (6 Digit)</div>
          <div class="field">
            <label class="field-label">PIN Lama</label>
            <input type="password" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" class="input tabular" name="pin_lama" required>
          </div>
          <div class="field">
            <label class="field-label">PIN Baru (6 Digit)</label>
            <input type="password" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" class="input tabular" name="pin_baru" required>
          </div>
          <button type="submit" class="btn btn-secondary btn-sm" id="btn-save-lis-pin">${ICONS.userCheck}<span>Ubah PIN Super Admin</span></button>
        </form>
      </div>
    `;

    body.querySelector('#form-lis-konfig')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const btn = body.querySelector('#btn-save-lis-konfig');
      btn.disabled = true;
      try {
        const res = await panggilServerLisensi('admin.simpanKonfig', {
          wa_support: String(fd.get('wa_support') || '').trim(),
          nama_penyedia: String(fd.get('nama_penyedia') || '').trim(),
          default_grace_hari: parseNonNegInt(fd.get('default_grace_hari'), 3)
        }, { adminToken: getAdminToken() });
        state.konfig = res;
        showToast('Pengaturan Master Lisensi disimpan!', 'success');
      } catch (err) {
        tanganiErrAdmin(err);
      } finally {
        btn.disabled = false;
      }
    });

    body.querySelector('#form-lis-ganti-pin')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const formEl = e.currentTarget;
      const fd = new FormData(formEl);
      const btn = body.querySelector('#btn-save-lis-pin');
      btn.disabled = true;
      try {
        const resPin = await panggilServerLisensi('admin.gantiPin', {
          pin_lama: String(fd.get('pin_lama') || '').trim(),
          pin_baru: String(fd.get('pin_baru') || '').trim()
        }, { adminToken: getAdminToken() });
        if (resPin && resPin.admin_token) {
          setAdminToken(resPin.admin_token);
        }
        formEl?.reset();
        showToast('PIN Super Admin berhasil diubah!', 'success');
      } catch (err) {
        if (err && (err.code === 'WRONG_PIN' || String(err.message || '').toLowerCase().includes('pin lama'))) {
          showToast(err.message || 'PIN lama tidak cocok.', 'error', 4000);
        } else {
          tanganiErrAdmin(err);
        }
      } finally {
        btn.disabled = false;
      }
    });
  }

  function tanganiErrAdmin(err) {
    if (err && err.code === 'AUTH_INVALID') {
      setAdminToken('');
      showToast('Sesi Super Admin berakhir. Silakan login ulang.', 'warning');
      render();
      return;
    }
    showToast(err?.message || 'Terjadi kesalahan pada Server Master Lisensi.', 'error', 4500);
  }

  async function muatDataKlien(keepSearchFocus = false) {
    const seq = ++state.reqSeq;
    state.loading = !keepSearchFocus;
    if (!keepSearchFocus) renderTabKlien();
    try {
      const res = await panggilServerLisensi('admin.listKlien', {
        q: state.q,
        filter_status: state.filterStatus
      }, { adminToken: getAdminToken() });
      if (seq !== state.reqSeq) return;
      state.items = res.items || [];
      state.ringkasan = res.ringkasan || state.ringkasan;
      if (res.konfig) state.konfig = res.konfig;
      state.loading = false;
      if (state.tab !== 'klien') return;
      if (keepSearchFocus) {
        const wrap = container.querySelector('#lis-klien-table-wrap');
        if (wrap) {
          wrap.innerHTML = renderTabelKlienHtml();
          ikatAksiTabelKlien(wrap);
        }
      } else {
        renderDashboardSuperAdmin();
      }
    } catch (err) {
      if (seq !== state.reqSeq) return;
      state.loading = false;
      tanganiErrAdmin(err);
    }
  }

  async function muatRiwayatBayar() {
    const seq = ++state.reqSeq;
    state.loading = true;
    renderTabRiwayat();
    try {
      const res = await panggilServerLisensi('admin.riwayatBayar', {}, { adminToken: getAdminToken() });
      if (seq !== state.reqSeq) return;
      state.riwayat = res.items || [];
      state.loading = false;
      if (state.tab !== 'riwayat') return;
      renderTabRiwayat();
    } catch (err) {
      if (seq !== state.reqSeq) return;
      state.loading = false;
      tanganiErrAdmin(err);
    }
  }

  render();
  if (getLicenseServerUrl() && getAdminToken()) {
    muatDataKlien();
  }
}
