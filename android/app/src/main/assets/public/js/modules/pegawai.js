/**
 * pegawai.js — Modul Terpadu Absensi Harian, Rekap Kehadiran Bulanan,
 * Penggajian (Harian / Mingguan / Bulanan), Bonus, Potongan/Kasbon, & Slip Gaji Pegawai.
 *
 * Hak akses:
 * - Owner : Akses penuh semua 4 tab (Absensi, Rekap Bulanan, Penggajian & Slip Gaji, Data Pegawai)
 * - Admin : Tab Absensi Harian & Rekap Bulanan (kelola kehadiran, tanpa mengintip nominal gaji)
 * - Kasir : Tab Absensi Harian hari ini saja (Check-In / Check-Out via PIN absen)
 */

import { apiCall } from '../api.js';
import { store } from '../state.js';
import { ICONS, showToast, showModal, showConfirm } from '../utils/ui.js';
import { $, renderSkeleton, renderEmpty } from '../utils/dom.js';
import { escapeHtml, formatRupiah, parseRupiah, formatTanggal } from '../utils/format.js';
import { bukaModalCetakSlipGaji } from '../utils/printer.js';

const DAFTAR_JABATAN = [
  'Kasir',
  'Admin Toko',
  'Kepala Toko',
  'Staf Gudang',
  'Supir Pengiriman',
  'Kenek / Kuli Bongkar',
  'Pramuniaga / Sales',
  'Lainnya'
];

const LABEL_STATUS_ABSEN = {
  hadir: { label: 'Hadir', cls: 'badge-success' },
  setengah_hari: { label: 'Setengah Hari', cls: 'badge-info' },
  izin: { label: 'Izin', cls: 'badge-warning' },
  sakit: { label: 'Sakit', cls: 'badge-warning' },
  alpha: { label: 'Alpha', cls: 'badge-danger' }
};

function hariIniIso_() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function bulanIniYm_() {
  return hariIniIso_().slice(0, 7);
}

function rentangMingguIni_() {
  const now = new Date();
  const day = now.getDay(); // 0=Min, 1=Sen ... 6=Sab
  const diffSenin = day === 0 ? -6 : (1 - day);
  const senin = new Date(now);
  senin.setDate(now.getDate() + diffSenin);
  const sabtu = new Date(senin);
  sabtu.setDate(senin.getDate() + 5);
  const fmt = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  return { mulai: fmt(senin), selesai: fmt(sabtu) };
}

function rentangBulan_(ym) {
  const [yStr, mStr] = String(ym || bulanIniYm_()).split('-');
  const y = parseInt(yStr, 10) || new Date().getFullYear();
  const m = parseInt(mStr, 10) || (new Date().getMonth() + 1);
  const lastDay = new Date(y, m, 0).getDate();
  const mm = String(m).padStart(2, '0');
  return { mulai: `${y}-${mm}-01`, selesai: `${y}-${mm}-${String(lastDay).padStart(2, '0')}` };
}

function formatDurasiJam_(menit) {
  const m = Number(menit) || 0;
  if (m <= 0) return '-';
  const j = Math.floor(m / 60);
  const s = m % 60;
  return s > 0 ? `${j}j ${s}m` : `${j}j`;
}

function formatJamTampil_(val, fallback = '') {
  const s = String(val || '').trim();
  if (!s) return fallback;
  const m1 = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (m1) return `${m1[1].padStart(2, '0')}:${m1[2]}`;
  const m2 = s.match(/\b(\d{2}):(\d{2}):\d{2}\b/);
  if (m2) return `${m2[1]}:${m2[2]}`;
  return fallback || s;
}

function formatHpTampil_(val) {
  const s = String(val || '').trim();
  if (/^8\d{8,12}$/.test(s)) return '0' + s;
  return s;
}

function labelSkema_(skema) {
  const s = String(skema || 'harian').toLowerCase();
  if (s === 'bulanan') return 'Bulanan';
  if (s === 'mingguan') return 'Mingguan';
  return 'Harian';
}

function labelSumberKas_(sumber) {
  const s = String(sumber || 'kas_toko').toLowerCase();
  if (s === 'kas_kasir') return 'Kas Laci Kasir';
  if (s === 'bank') return 'Transfer Bank';
  return 'Kas Utama Toko';
}

function formatNamaBulan_(ym) {
  const bulanNama = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const [y, m] = String(ym || bulanIniYm_()).split('-');
  const idx = (parseInt(m, 10) || 1) - 1;
  return `${bulanNama[idx] || m} ${y || ''}`;
}

export function renderPegawaiModule(container) {
  const user = store.get('user') || {};
  const isOwner = user.role === 'owner';
  const isOwnerOrAdmin = user.role === 'owner' || user.role === 'admin';

  const state = {
    tab: 'absensi',
    tanggalAbsen: hariIniIso_(),
    bulanRekap: bulanIniYm_(),
    bulanGaji: bulanIniYm_(),
    filterSkemaGaji: '',
    filterStatusGaji: '',
    searchPegawai: '',
    tampilNonaktif: false,
    cachePegawai: [],
    cacheHarian: null,
    cacheRekap: null,
    cacheGaji: null
  };

  const tabs = [
    { id: 'absensi', label: 'Absensi Harian', icon: ICONS.userCheck, allow: true },
    { id: 'rekap', label: 'Rekap Bulanan', icon: ICONS.calendar, allow: isOwnerOrAdmin },
    { id: 'gaji', label: 'Gaji, Bonus & Slip', icon: ICONS.banknote, allow: isOwner },
    { id: 'master', label: 'Data Pegawai', icon: ICONS.users, allow: isOwner }
  ].filter((t) => t.allow);

  container.innerHTML = `
    <div class="stack" style="gap: var(--sp-3);">
      <div class="page-header">
        <div>
          <h2>Absensi &amp; Gaji Pegawai</h2>
          <p class="d-none-mobile">Catat jam masuk/pulang pegawai, rekap kehadiran bulanan, bonus, dan cetak slip gaji</p>
        </div>
        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
          ${isOwner ? `
            <button type="button" class="btn btn-secondary btn-sm" id="btn-pgw-tambah-header">
              ${ICONS.plus}
              <span>Tambah Pegawai</span>
            </button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-pgw-buat-slip-header">
              ${ICONS.banknote}
              <span>Buat Slip Gaji</span>
            </button>
          ` : ''}
        </div>
      </div>

      ${tabs.length > 1 ? `
        <div class="segmented pgw-tabs-bar" id="pgw-tabs">
          ${tabs.map((t) => `
            <button type="button" class="pgw-tab-btn ${state.tab === t.id ? 'active' : ''}" data-tab="${t.id}">
              ${t.icon}
              <span>${t.label}</span>
            </button>
          `).join('')}
        </div>
      ` : ''}

      <div id="pgw-tab-body" class="stack" style="gap: var(--sp-3);"></div>
    </div>
  `;

  const bodyEl = $('#pgw-tab-body', container);
  let clockTimer = null;

  function hentikanJam() {
    if (clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
  }

  function mulaiJamLive() {
    hentikanJam();
    const updateClock = () => {
      const el = container.querySelector('#pgw-live-clock');
      if (!el) return;
      const now = new Date();
      el.textContent = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' WIB';
    };
    updateClock();
    clockTimer = setInterval(updateClock, 1000);
  }

  async function pastikanDaftarPegawai(paksa = false) {
    if (!paksa && state.cachePegawai.length > 0) return state.cachePegawai;
    const res = await apiCall('pegawai.list', { termasuk_nonaktif: isOwner });
    state.cachePegawai = Array.isArray(res?.items) ? res.items : [];
    return state.cachePegawai;
  }

  async function muatTabAktif(paksa = false) {
    hentikanJam();
    if (state.tab === 'absensi') await renderTabAbsensi(paksa);
    else if (state.tab === 'rekap') await renderTabRekap(paksa);
    else if (state.tab === 'gaji') await renderTabGaji(paksa);
    else if (state.tab === 'master') await renderTabMaster(paksa);
  }

  container.querySelectorAll('.pgw-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTab = btn.getAttribute('data-tab');
      if (!nextTab || nextTab === state.tab) return;
      state.tab = nextTab;
      container.querySelectorAll('.pgw-tab-btn').forEach((b) => b.classList.toggle('active', b.getAttribute('data-tab') === nextTab));
      muatTabAktif(false);
    });
  });

  $('#btn-pgw-tambah-header', container)?.addEventListener('click', () => bukaModalPegawai(null));
  $('#btn-pgw-buat-slip-header', container)?.addEventListener('click', () => bukaModalBuatSlipGaji());

  /* ======================================================================== */
  /* TAB 1: ABSENSI HARIAN (CHECK-IN, CHECK-OUT, & KOREKSI MANUAL)            */
  /* ======================================================================== */

  async function renderTabAbsensi(paksa = false) {
    bodyEl.innerHTML = renderSkeleton(4);
    try {
      const res = await apiCall('absensi.harian', { tanggal: state.tanggalAbsen }, { skipCache: paksa });
      state.cacheHarian = res;
      const r = res?.ringkasan || {};
      const items = Array.isArray(res?.items) ? res.items : [];
      const isHariIni = state.tanggalAbsen === hariIniIso_();

      bodyEl.innerHTML = `
        <div class="card card-body row-between" style="gap: var(--sp-3); flex-wrap: wrap; align-items: center;">
          <div class="row" style="gap: var(--sp-3); align-items: center; flex-wrap: wrap;">
            <div style="background: var(--primary-soft); color: var(--primary); width: 42px; height: 42px; border-radius: var(--radius-lg); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
              ${ICONS.calendar}
            </div>
            <div>
              <div class="text-xs text-muted fw-semibold">Waktu Kehadiran Saat Ini</div>
              <div class="row" style="gap: var(--sp-2); align-items: baseline; flex-wrap: wrap;">
                <span class="fw-bold text-lg mono" id="pgw-live-clock">--:--:-- WIB</span>
                <span class="badge badge-neutral text-xs">${formatTanggal(state.tanggalAbsen)}</span>
              </div>
            </div>
          </div>

          <div class="row" style="gap: var(--sp-2); align-items: center; flex-wrap: wrap;">
            ${isOwnerOrAdmin ? `
              <input type="date" class="input input-sm" id="pgw-absen-tanggal" value="${escapeHtml(state.tanggalAbsen)}" style="width: auto;">
            ` : ''}
            <button type="button" class="btn btn-secondary btn-sm" id="btn-pgw-refresh-harian" title="Segarkan data absensi">
              ${ICONS.refresh}
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        <div class="stat-grid">
          <div class="card card-body" style="padding: var(--sp-3);">
            <div class="text-xs text-muted">Hadir Hari Ini</div>
            <div class="text-xl fw-bold mono" style="color: var(--success-text); margin-top: 2px;">${r.hadir || 0} <span class="text-xs text-muted fw-normal">/ ${r.total_pegawai || 0}</span></div>
          </div>
          <div class="card card-body" style="padding: var(--sp-3);">
            <div class="text-xs text-muted">Sedang Bertugas</div>
            <div class="text-xl fw-bold mono" style="color: var(--info-text); margin-top: 2px;">${r.belum_pulang || 0}</div>
          </div>
          <div class="card card-body" style="padding: var(--sp-3);">
            <div class="text-xs text-muted">Terlambat</div>
            <div class="text-xl fw-bold mono" style="color: var(--warning-text); margin-top: 2px;">${r.terlambat || 0}</div>
          </div>
          <div class="card card-body" style="padding: var(--sp-3);">
            <div class="text-xs text-muted">Izin / Sakit / Alpha</div>
            <div class="text-xl fw-bold mono" style="color: var(--danger-text); margin-top: 2px;">${r.tidak_hadir || 0}</div>
          </div>
        </div>

        <div class="card">
          ${items.length === 0 ? `
            <div class="card-body">
              ${renderEmpty(
                'Belum Ada Data Pegawai Aktif',
                isOwner
                  ? 'Tambahkan pegawai toko terlebih dahulu (kasir, admin, supir, kuli/gudang) untuk mulai mencatat absensi harian.'
                  : 'Hubungi Owner untuk menambahkan daftar pegawai toko.'
              )}
              ${isOwner ? `
                <div class="row" style="justify-content: center; margin-top: var(--sp-2);">
                  <button type="button" class="btn btn-primary btn-sm" id="btn-pgw-empty-add">
                    ${ICONS.plus}
                    <span>Tambah Pegawai Pertama</span>
                  </button>
                </div>
              ` : ''}
            </div>
          ` : `
            <div class="table-wrap">
              <table class="table table-card-2col">
                <thead>
                  <tr>
                    <th>Pegawai</th>
                    <th>Jadwal</th>
                    <th>Jam Masuk</th>
                    <th>Jam Pulang</th>
                    <th>Status</th>
                    <th class="text-right">Aksi Kehadiran</th>
                  </tr>
                </thead>
                <tbody>
                  ${items.map((row) => {
                    const pg = row.pegawai;
                    const ab = row.absensi;
                    const stMeta = ab ? (LABEL_STATUS_ABSEN[ab.status] || LABEL_STATUS_ABSEN.hadir) : null;
                    const telatBadge = ab && ab.terlambat_menit > 0
                      ? `<span class="badge badge-warning text-2xs">Telat ${ab.terlambat_menit}m</span>`
                      : '';
                    const lemburBadge = ab && ab.lembur_jam > 0
                      ? `<span class="badge badge-info text-2xs">Lembur ${ab.lembur_jam}j</span>`
                      : '';

                    let aksiHtml = '';
                    if (isHariIni) {
                      if (!ab || !ab.jam_masuk) {
                        aksiHtml += `<button type="button" class="btn btn-primary btn-xs btn-absen-masuk" data-id="${escapeHtml(pg.id)}">${ICONS.check}<span>Masuk</span></button>`;
                      } else if (!ab.jam_pulang && (ab.status === 'hadir' || ab.status === 'setengah_hari')) {
                        aksiHtml += `<button type="button" class="btn btn-secondary btn-xs btn-absen-pulang" data-id="${escapeHtml(pg.id)}">${ICONS.logout}<span>Pulang</span></button>`;
                      }
                    }
                    if (isOwnerOrAdmin) {
                      aksiHtml += `<button type="button" class="btn btn-secondary btn-xs btn-absen-manual" data-id="${escapeHtml(pg.id)}" title="Input / Koreksi Absensi Manual">${ICONS.edit}<span>Koreksi</span></button>`;
                    }
                    if (!aksiHtml) {
                      aksiHtml = `<span class="text-xs text-muted">Selesai</span>`;
                    }

                    return `
                      <tr>
                        <td data-label="Pegawai">
                          <div class="cell-stack" style="gap: 2px;">
                            <div class="fw-bold">${escapeHtml(pg.nama)}</div>
                            <div class="text-xs text-muted">${escapeHtml(pg.jabatan || 'Staf')}${pg.punya_pin ? ' • PIN Aktif' : ''}</div>
                          </div>
                        </td>
                        <td data-label="Jadwal" class="mono text-xs text-muted" style="white-space: nowrap;">${escapeHtml(formatJamTampil_(pg.jam_masuk_std, '07:30'))}–${escapeHtml(formatJamTampil_(pg.jam_pulang_std, '16:30'))}</td>
                        <td data-label="Jam Masuk" class="mono fw-semibold" style="white-space: nowrap;">${ab && ab.jam_masuk ? escapeHtml(formatJamTampil_(ab.jam_masuk, '-')) : '<span class="text-muted">-</span>'}</td>
                        <td data-label="Jam Pulang" class="mono" style="white-space: nowrap;">
                          <div class="cell-stack" style="gap: 1px;">
                            ${ab && ab.jam_pulang
                              ? `<strong>${escapeHtml(formatJamTampil_(ab.jam_pulang, '-'))}</strong><span class="text-2xs text-muted">${formatDurasiJam_(ab.durasi_menit)}</span>`
                              : '<span class="text-muted">-</span>'}
                          </div>
                        </td>
                        <td data-label="Status">
                          <div class="cell-stack" style="gap: 3px;">
                            <div class="row" style="gap: 4px; flex-wrap: wrap;">
                              ${stMeta ? `<span class="badge ${stMeta.cls} text-2xs">${stMeta.label}</span>` : '<span class="badge badge-neutral text-2xs">Belum Absen</span>'}
                              ${telatBadge}
                              ${lemburBadge}
                            </div>
                            ${ab && ab.catatan ? `<div class="text-2xs text-muted">${escapeHtml(ab.catatan)}</div>` : ''}
                          </div>
                        </td>
                        <td data-label="Aksi" class="text-right" style="white-space: nowrap;">
                          <div class="table-actions">
                            ${aksiHtml}
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      `;

      mulaiJamLive();

      $('#pgw-absen-tanggal', bodyEl)?.addEventListener('change', (e) => {
        state.tanggalAbsen = e.target.value || hariIniIso_();
        renderTabAbsensi(true);
      });
      $('#btn-pgw-refresh-harian', bodyEl)?.addEventListener('click', () => renderTabAbsensi(true));
      $('#btn-pgw-empty-add', bodyEl)?.addEventListener('click', () => bukaModalPegawai(null));

      bodyEl.querySelectorAll('.btn-absen-masuk').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = items.find((x) => x.pegawai.id === btn.getAttribute('data-id'));
          if (item) bukaModalAbsenCepat(item.pegawai, 'checkin');
        });
      });

      bodyEl.querySelectorAll('.btn-absen-pulang').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = items.find((x) => x.pegawai.id === btn.getAttribute('data-id'));
          if (item) bukaModalAbsenCepat(item.pegawai, 'checkout');
        });
      });

      bodyEl.querySelectorAll('.btn-absen-manual').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = items.find((x) => x.pegawai.id === btn.getAttribute('data-id'));
          if (item) bukaModalAbsenManual(item.pegawai, item.absensi);
        });
      });
    } catch (err) {
      bodyEl.innerHTML = `<div class="card card-body">${renderEmpty('Gagal Memuat Absensi', err.message || 'Periksa koneksi internet Anda.')}</div>`;
    }
  }

  function bukaModalAbsenCepat(pegawai, mode) {
    const isMasuk = mode === 'checkin';
    const perluPin = Boolean(pegawai.punya_pin) && !isOwnerOrAdmin;
    const opsiPinAdmin = Boolean(pegawai.punya_pin) && isOwnerOrAdmin;

    const modal = showModal({
      title: isMasuk ? `Absen Masuk — ${pegawai.nama}` : `Absen Pulang — ${pegawai.nama}`,
      size: 'sm',
      body: `
        <form id="form-absen-cepat" class="stack" style="gap: var(--sp-3);">
          <div class="card card-body" style="background: var(--surface-2); padding: var(--sp-3);">
            <div class="fw-bold">${escapeHtml(pegawai.nama)}</div>
            <div class="text-xs text-muted">${escapeHtml(pegawai.jabatan || 'Staf')} • Jadwal ${escapeHtml(formatJamTampil_(pegawai.jam_masuk_std, '07:30'))}–${escapeHtml(formatJamTampil_(pegawai.jam_pulang_std, '16:30'))}</div>
            <div class="text-xs" style="color: var(--primary); margin-top: 4px;">Jam dicatat otomatis menggunakan waktu server WIB.</div>
          </div>

          ${perluPin ? `
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="inp-absen-pin">Masukkan PIN Absen Pegawai *</label>
              <input type="password" inputmode="numeric" maxlength="6" class="input mono" id="inp-absen-pin" placeholder="4–6 digit PIN" required autocomplete="off">
            </div>
          ` : opsiPinAdmin ? `
            <div class="text-xs text-muted">Anda masuk sebagai <strong>${escapeHtml(user.role)}</strong> — dapat mengabsenkan pegawai langsung tanpa PIN.</div>
          ` : ''}

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="inp-absen-catatan">Catatan (Opsional)</label>
            <input type="text" class="input" id="inp-absen-catatan" placeholder="${isMasuk ? 'Mis. Shift pagi, kirim proyek...' : 'Mis. Bongkar semen selesai...'}" maxlength="200">
          </div>
        </form>
      `,
      footer: `
        <div class="row" style="width: 100%; justify-content: flex-end; gap: var(--sp-2);">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-absen-batal">Batal</button>
          <button type="submit" form="form-absen-cepat" class="btn btn-primary btn-sm" id="btn-absen-submit">
            ${ICONS.check}
            <span>${isMasuk ? 'Konfirmasi Masuk' : 'Konfirmasi Pulang'}</span>
          </button>
        </div>
      `
    });

    modal.el.querySelector('#btn-absen-batal')?.addEventListener('click', () => modal.close());
    modal.el.querySelector('#inp-absen-pin')?.focus();

    modal.el.querySelector('#form-absen-cepat')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = modal.el.querySelector('#btn-absen-submit');
      const pinVal = modal.el.querySelector('#inp-absen-pin')?.value.trim() || '';
      const catatan = modal.el.querySelector('#inp-absen-catatan')?.value.trim() || '';
      if (perluPin && !pinVal) {
        showToast('Masukkan PIN Absen pegawai terlebih dahulu.', 'warning');
        return;
      }
      if (btn) btn.disabled = true;
      try {
        const res = await apiCall(isMasuk ? 'absensi.checkin' : 'absensi.checkout', {
          pegawai_id: pegawai.id,
          pin_absen: pinVal,
          bypass_pin: isOwnerOrAdmin,
          catatan
        });
        showToast(res?.pesan || 'Absensi berhasil dicatat!', 'success');
        modal.close();
        renderTabAbsensi(true);
      } catch (err) {
        showToast(err.message || 'Gagal mencatat absensi.', 'error');
        if (btn) btn.disabled = false;
      }
    });
  }

  function bukaModalAbsenManual(pegawai, absensi) {
    const stAwal = absensi?.status || 'hadir';
    const modal = showModal({
      title: `Koreksi Absensi — ${pegawai.nama}`,
      size: 'sm',
      body: `
        <form id="form-absen-manual" class="stack" style="gap: var(--sp-3);">
          <div class="text-xs text-muted">Tanggal: <strong class="mono">${escapeHtml(state.tanggalAbsen)}</strong> (${formatTanggal(state.tanggalAbsen)})</div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="man-status">Status Kehadiran</label>
            <select class="select" id="man-status">
              <option value="hadir" ${stAwal === 'hadir' ? 'selected' : ''}>Hadir Penuh</option>
              <option value="setengah_hari" ${stAwal === 'setengah_hari' ? 'selected' : ''}>Setengah Hari (0,5 hari)</option>
              <option value="izin" ${stAwal === 'izin' ? 'selected' : ''}>Izin</option>
              <option value="sakit" ${stAwal === 'sakit' ? 'selected' : ''}>Sakit</option>
              <option value="alpha" ${stAwal === 'alpha' ? 'selected' : ''}>Alpha / Tanpa Keterangan</option>
            </select>
          </div>
          <div id="man-jam-wrap" class="stack" style="gap: var(--sp-2);">
            <div class="grid-2" style="gap: var(--sp-2);">
              <div class="field" style="margin-bottom: 0;">
                <label class="field-label" for="man-jam-masuk">Jam Masuk</label>
                <input type="time" class="input" id="man-jam-masuk" value="${escapeHtml(formatJamTampil_(absensi?.jam_masuk || pegawai.jam_masuk_std, '07:30'))}">
              </div>
              <div class="field" style="margin-bottom: 0;">
                <label class="field-label" for="man-jam-pulang">Jam Pulang</label>
                <input type="time" class="input" id="man-jam-pulang" value="${escapeHtml(formatJamTampil_(absensi?.jam_pulang || pegawai.jam_pulang_std, '16:30'))}">
              </div>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="man-lembur">Jam Lembur (Jam, boleh desimal mis. 1.5)</label>
              <input type="number" step="0.5" min="0" max="24" class="input mono" id="man-lembur" value="${Number(absensi?.lembur_jam) || 0}">
            </div>
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="man-catatan">Catatan</label>
            <input type="text" class="input" id="man-catatan" value="${escapeHtml(absensi?.catatan || '')}" placeholder="Keterangan izin, proyek, atau lembur...">
          </div>
        </form>
      `,
      footer: `
        <div class="row" style="width: 100%; justify-content: flex-end; gap: var(--sp-2);">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-man-batal">Batal</button>
          <button type="submit" form="form-absen-manual" class="btn btn-primary btn-sm" id="btn-man-simpan">Simpan Absensi</button>
        </div>
      `
    });

    const stEl = modal.el.querySelector('#man-status');
    const jamWrap = modal.el.querySelector('#man-jam-wrap');
    const syncVis = () => {
      const v = stEl?.value || 'hadir';
      if (jamWrap) jamWrap.style.display = (v === 'hadir' || v === 'setengah_hari') ? '' : 'none';
    };
    syncVis();
    stEl?.addEventListener('change', syncVis);

    modal.el.querySelector('#btn-man-batal')?.addEventListener('click', () => modal.close());
    modal.el.querySelector('#form-absen-manual')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = modal.el.querySelector('#btn-man-simpan');
      if (btn) btn.disabled = true;
      try {
        const res = await apiCall('absensi.simpanManual', {
          pegawai_id: pegawai.id,
          tanggal: state.tanggalAbsen,
          status: stEl?.value || 'hadir',
          jam_masuk: modal.el.querySelector('#man-jam-masuk')?.value || '',
          jam_pulang: modal.el.querySelector('#man-jam-pulang')?.value || '',
          lembur_jam: Number(modal.el.querySelector('#man-lembur')?.value) || 0,
          catatan: modal.el.querySelector('#man-catatan')?.value.trim() || ''
        });
        showToast(res?.pesan || 'Absensi tersimpan!', 'success');
        modal.close();
        renderTabAbsensi(true);
      } catch (err) {
        showToast(err.message || 'Gagal menyimpan absensi.', 'error');
        if (btn) btn.disabled = false;
      }
    });
  }

  /* ======================================================================== */
  /* TAB 2: REKAP KEHADIRAN BULANAN SEMUA PEGAWAI                             */
  /* ======================================================================== */

  async function renderTabRekap(paksa = false) {
    bodyEl.innerHTML = renderSkeleton(4);
    try {
      const res = await apiCall('absensi.rekapBulanan', { bulan: state.bulanRekap }, { skipCache: paksa });
      state.cacheRekap = res;
      const r = res?.ringkasan || {};
      const items = Array.isArray(res?.items) ? res.items : [];

      bodyEl.innerHTML = `
        <div class="card card-body row-between" style="gap: var(--sp-2); flex-wrap: wrap; align-items: center;">
          <div class="row" style="gap: var(--sp-2); align-items: center; flex-wrap: wrap;">
            <label class="text-xs fw-semibold text-muted" for="pgw-rekap-bulan">Periode Bulan:</label>
            <input type="month" class="input input-sm" id="pgw-rekap-bulan" value="${escapeHtml(state.bulanRekap)}" style="width: auto;">
            <span class="badge badge-info text-xs">${escapeHtml(formatNamaBulan_(state.bulanRekap))}</span>
          </div>
          <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-rekap-csv" ${items.length === 0 ? 'disabled' : ''}>
              ${ICONS.download}
              <span>Ekspor CSV</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-rekap-refresh">
              ${ICONS.refresh}
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        <div class="stat-grid">
          <div class="card card-body" style="padding: var(--sp-3);">
            <div class="text-xs text-muted">Total Hari Hadir</div>
            <div class="text-xl fw-bold mono" style="color: var(--success-text); margin-top: 2px;">${r.total_hadir || 0} <span class="text-xs text-muted fw-normal">+ ${r.total_setengah_hari || 0} (1/2)</span></div>
          </div>
          <div class="card card-body" style="padding: var(--sp-3);">
            <div class="text-xs text-muted">Total Keterlambatan</div>
            <div class="text-xl fw-bold mono" style="color: var(--warning-text); margin-top: 2px;">${r.total_terlambat || 0}x</div>
          </div>
          <div class="card card-body" style="padding: var(--sp-3);">
            <div class="text-xs text-muted">Total Jam Lembur</div>
            <div class="text-xl fw-bold mono" style="color: var(--info-text); margin-top: 2px;">${r.total_lembur_jam || 0} <span class="text-xs text-muted fw-normal">jam</span></div>
          </div>
          <div class="card card-body" style="padding: var(--sp-3);">
            <div class="text-xs text-muted">Izin / Sakit / Alpha</div>
            <div class="text-xl fw-bold mono" style="color: var(--danger-text); margin-top: 2px;">${r.total_tidak_hadir || 0} <span class="text-xs text-muted fw-normal">hr</span></div>
          </div>
        </div>

        <div class="card">
          ${items.length === 0 ? `
            <div class="card-body">${renderEmpty('Belum Ada Rekap Kehadiran', 'Belum ada pegawai atau catatan absensi pada bulan ini.')}</div>
          ` : `
            <div class="table-wrap">
              <table class="table table-card-2col">
                <thead>
                  <tr>
                    <th>Pegawai</th>
                    <th class="text-right">Hadir</th>
                    <th class="text-right">1/2 Hari</th>
                    <th class="text-right">Terlambat</th>
                    <th class="text-right">Izin / Sakit / Alpha</th>
                    <th class="text-right">Lembur</th>
                    <th class="text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  ${items.map((it) => `
                    <tr>
                      <td data-label="Pegawai">
                        <div class="cell-stack" style="gap: 2px;">
                          <div class="fw-bold">${escapeHtml(it.pegawai.nama)}</div>
                          <div class="text-xs text-muted">${escapeHtml(it.pegawai.jabatan || 'Staf')}</div>
                        </div>
                      </td>
                      <td data-label="Hadir" class="text-right mono fw-bold" style="color: var(--success-text);">${it.hadir} hr</td>
                      <td data-label="1/2 Hari" class="text-right mono">${it.setengah_hari} hr</td>
                      <td data-label="Terlambat" class="text-right mono">${it.terlambat_kali}x <span class="text-xs text-muted">(${it.total_telat_menit}m)</span></td>
                      <td data-label="Izin / Sakit / Alpha" class="text-right mono">${it.izin} / ${it.sakit} / <strong style="color: ${it.alpha > 0 ? 'var(--danger-text)' : 'inherit'};">${it.alpha}</strong></td>
                      <td data-label="Lembur" class="text-right mono">${it.total_lembur_jam} jam</td>
                      <td data-label="Aksi" class="text-right" style="white-space: nowrap;">
                        <div class="table-actions">
                          <button type="button" class="btn btn-secondary btn-xs btn-rekap-detail" data-id="${escapeHtml(it.pegawai.id)}">
                            ${ICONS.eye}
                            <span>Kalender</span>
                          </button>
                          ${isOwner ? `
                            <button type="button" class="btn btn-primary btn-xs btn-rekap-buat-slip" data-id="${escapeHtml(it.pegawai.id)}">
                              ${ICONS.banknote}
                              <span>Gaji</span>
                            </button>
                          ` : ''}
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      `;

      $('#pgw-rekap-bulan', bodyEl)?.addEventListener('change', (e) => {
        state.bulanRekap = e.target.value || bulanIniYm_();
        renderTabRekap(true);
      });
      $('#btn-rekap-refresh', bodyEl)?.addEventListener('click', () => renderTabRekap(true));
      $('#btn-rekap-csv', bodyEl)?.addEventListener('click', () => eksporCsvRekapBulanan(res));

      bodyEl.querySelectorAll('.btn-rekap-detail').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = items.find((x) => x.pegawai.id === btn.getAttribute('data-id'));
          if (item) bukaModalKalenderPegawai(item, res);
        });
      });

      bodyEl.querySelectorAll('.btn-rekap-buat-slip').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-id');
          bukaModalBuatSlipGaji({ pegawaiId: id, bulan: state.bulanRekap });
        });
      });
    } catch (err) {
      bodyEl.innerHTML = `<div class="card card-body">${renderEmpty('Gagal Memuat Rekap Bulanan', err.message || 'Terjadi kesalahan.')}</div>`;
    }
  }

  function bukaModalKalenderPegawai(rekapItem, resBulan) {
    const jumlahHari = Number(resBulan?.jumlah_hari) || 30;
    const ym = resBulan?.bulan || state.bulanRekap;
    const harian = rekapItem.harian || {};
    const baris = [];

    for (let d = 1; d <= jumlahHari; d++) {
      const tgl = `${ym}-${String(d).padStart(2, '0')}`;
      const rec = harian[tgl];
      if (!rec) continue;
      const stMeta = LABEL_STATUS_ABSEN[rec.status] || LABEL_STATUS_ABSEN.hadir;
      baris.push(`
        <tr>
          <td data-label="Tanggal" class="mono text-xs">${escapeHtml(tgl)}</td>
          <td data-label="Status"><span class="badge ${stMeta.cls} text-2xs">${stMeta.label}</span></td>
          <td data-label="Masuk" class="mono text-xs">${escapeHtml(rec.jam_masuk || '-')}</td>
          <td data-label="Pulang" class="mono text-xs">${escapeHtml(rec.jam_pulang || '-')}</td>
          <td data-label="Telat / Lembur" class="mono text-xs">
            ${rec.terlambat_menit > 0 ? `Telat ${rec.terlambat_menit}m` : 'Tepat'}${rec.lembur_jam > 0 ? ` • Lembur ${rec.lembur_jam}j` : ''}
          </td>
          <td data-label="Catatan" class="text-xs text-muted">${escapeHtml(rec.catatan || '-')}</td>
        </tr>
      `);
    }

    const modal = showModal({
      title: `Detail Absensi ${rekapItem.pegawai.nama} — ${formatNamaBulan_(ym)}`,
      size: 'lg',
      body: `
        <div class="stack" style="gap: var(--sp-3);">
          <div class="row" style="gap: 6px; flex-wrap: wrap;">
            <span class="badge badge-success text-xs">Hadir: ${rekapItem.hadir} hr</span>
            <span class="badge badge-info text-xs">1/2 Hari: ${rekapItem.setengah_hari} hr</span>
            <span class="badge badge-warning text-xs">Telat: ${rekapItem.terlambat_kali}x (${rekapItem.total_telat_menit} mnt)</span>
            <span class="badge badge-neutral text-xs">Izin/Sakit/Alpha: ${rekapItem.izin}/${rekapItem.sakit}/${rekapItem.alpha}</span>
            <span class="badge badge-primary text-xs">Lembur: ${rekapItem.total_lembur_jam} jam</span>
          </div>
          ${baris.length === 0 ? renderEmpty('Belum Ada Catatan Harian', 'Belum ada absensi tercatat untuk pegawai ini pada bulan ini.') : `
            <div class="table-wrap" style="max-height: 55vh;">
              <table class="table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Status</th>
                    <th>Masuk</th>
                    <th>Pulang</th>
                    <th>Telat / Lembur</th>
                    <th>Catatan</th>
                  </tr>
                </thead>
                <tbody>${baris.join('')}</tbody>
              </table>
            </div>
          `}
        </div>
      `,
      footer: `<button type="button" class="btn btn-secondary btn-sm" id="btn-kal-tutup">Tutup</button>`
    });
    modal.el.querySelector('#btn-kal-tutup')?.addEventListener('click', () => modal.close());
  }

  function eksporCsvRekapBulanan(res) {
    const items = Array.isArray(res?.items) ? res.items : [];
    if (!items.length) return;
    const header = ['Kode', 'Nama Pegawai', 'Jabatan', 'Hadir', 'Setengah Hari', 'Terlambat (Kali)', 'Total Telat (Menit)', 'Izin', 'Sakit', 'Alpha', 'Total Lembur (Jam)'];
    const rows = items.map((it) => [
      it.pegawai.kode || '',
      it.pegawai.nama || '',
      it.pegawai.jabatan || '',
      it.hadir,
      it.setengah_hari,
      it.terlambat_kali,
      it.total_telat_menit,
      it.izin,
      it.sakit,
      it.alpha,
      it.total_lembur_jam
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Rekap-Absensi-${res.bulan || state.bulanRekap}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Rekap kehadiran bulanan berhasil diunduh (CSV/Excel)!', 'success');
  }

  /* ======================================================================== */
  /* TAB 3: PENGGAJIAN (HARIAN / MINGGUAN / BULANAN), BONUS & SLIP GAJI       */
  /* ======================================================================== */

  async function renderTabGaji(paksa = false) {
    if (!isOwner) return;
    bodyEl.innerHTML = renderSkeleton(4);
    try {
      const [resGaji] = await Promise.all([
        apiCall('gaji.list', {
          bulan: state.bulanGaji,
          periode_tipe: state.filterSkemaGaji,
          status_bayar: state.filterStatusGaji
        }, { skipCache: paksa }),
        pastikanDaftarPegawai(false)
      ]);
      state.cacheGaji = resGaji;
      const r = resGaji?.ringkasan || {};
      const items = Array.isArray(resGaji?.items) ? resGaji.items : [];

      bodyEl.innerHTML = `
        <div class="card card-body row-between" style="gap: var(--sp-2); flex-wrap: wrap; align-items: center;">
          <div class="row" style="gap: var(--sp-2); flex-wrap: wrap; align-items: center;">
            <input type="month" class="input input-sm" id="gaji-filter-bulan" value="${escapeHtml(state.bulanGaji)}" style="width: auto;">
            <select class="select select-sm" id="gaji-filter-skema" style="width: auto;">
              <option value="">Semua Skema</option>
              <option value="harian" ${state.filterSkemaGaji === 'harian' ? 'selected' : ''}>Harian</option>
              <option value="mingguan" ${state.filterSkemaGaji === 'mingguan' ? 'selected' : ''}>Mingguan</option>
              <option value="bulanan" ${state.filterSkemaGaji === 'bulanan' ? 'selected' : ''}>Bulanan</option>
            </select>
            <select class="select select-sm" id="gaji-filter-status" style="width: auto;">
              <option value="">Semua Status</option>
              <option value="lunas" ${state.filterStatusGaji === 'lunas' ? 'selected' : ''}>Lunas</option>
              <option value="draft" ${state.filterStatusGaji === 'draft' ? 'selected' : ''}>Draft</option>
            </select>
          </div>
          <div class="row" style="gap: var(--sp-2);">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-gaji-refresh" title="Segarkan data penggajian">
              ${ICONS.refresh}
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        <div class="stat-grid">
          <div class="card card-body" style="padding: var(--sp-3);">
            <div class="text-xs text-muted">Total Gaji Dibayar</div>
            <div class="text-lg fw-bold mono" style="color: var(--primary); margin-top: 2px;">${formatRupiah(r.total_dibayar || 0)}</div>
          </div>
          <div class="card card-body" style="padding: var(--sp-3);">
            <div class="text-xs text-muted">Total Bonus Diberikan</div>
            <div class="text-lg fw-bold mono" style="color: var(--success-text); margin-top: 2px;">${formatRupiah(r.total_bonus || 0)}</div>
          </div>
          <div class="card card-body" style="padding: var(--sp-3);">
            <div class="text-xs text-muted">Slip Lunas</div>
            <div class="text-lg fw-bold mono" style="color: var(--info-text); margin-top: 2px;">${r.count_lunas || 0} <span class="text-xs text-muted fw-normal">slip</span></div>
          </div>
          <div class="card card-body" style="padding: var(--sp-3);">
            <div class="text-xs text-muted">Draft Belum Dibayar</div>
            <div class="text-lg fw-bold mono" style="color: var(--warning-text); margin-top: 2px;">${r.count_draft || 0} <span class="text-xs text-muted fw-normal">(${formatRupiah(r.total_draft || 0)})</span></div>
          </div>
        </div>

        <div class="card">
          ${items.length === 0 ? `
            <div class="card-body">
              ${renderEmpty('Belum Ada Slip Gaji pada Periode Ini', 'Klik tombol "Buat Slip Gaji" untuk menghitung gaji otomatis dari absensi, menambahkan bonus/potongan, dan mencetak slip gaji.')}
            </div>
          ` : `
            <div class="table-wrap">
              <table class="table table-card-2col">
                <thead>
                  <tr>
                    <th>No. Slip &amp; Pegawai</th>
                    <th>Periode</th>
                    <th>Kehadiran</th>
                    <th class="text-right">Gaji &amp; Bonus</th>
                    <th class="text-right">Terima Bersih</th>
                    <th>Status</th>
                    <th class="text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  ${items.map((g) => `
                    <tr>
                      <td data-label="No. Slip & Pegawai">
                        <div class="cell-stack" style="gap: 2px;">
                          <div class="fw-bold">${escapeHtml(g.pegawai_nama)}</div>
                          <div class="text-xs text-muted mono">${escapeHtml(g.no_slip)} • ${escapeHtml(g.jabatan || 'Staf')}</div>
                        </div>
                      </td>
                      <td data-label="Periode">
                        <div class="cell-stack" style="gap: 3px;">
                          <div class="text-xs fw-semibold">${escapeHtml(g.periode_label)}</div>
                          <div><span class="badge badge-neutral text-2xs">${labelSkema_(g.periode_tipe)}</span></div>
                        </div>
                      </td>
                      <td data-label="Kehadiran" class="text-xs mono">
                        <div class="cell-stack" style="gap: 2px;">
                          <div>Hadir ${g.hari_hadir || 0}${g.hari_setengah ? `+${g.hari_setengah}½` : ''} hr</div>
                          ${g.total_lembur_jam ? `<div class="text-2xs text-muted">Lembur ${g.total_lembur_jam} jam</div>` : ''}
                        </div>
                      </td>
                      <td data-label="Gaji & Bonus" class="text-right mono text-xs">
                        <div class="cell-stack" style="gap: 2px; align-items: flex-end;">
                          <div>Pokok: ${formatRupiah(g.gaji_pokok || 0)}</div>
                          ${g.bonus_total > 0 ? `<div style="color: var(--success-text);">Bonus: +${formatRupiah(g.bonus_total)}</div>` : ''}
                          ${g.potongan_total > 0 ? `<div style="color: var(--danger-text);">Potongan: -${formatRupiah(g.potongan_total)}</div>` : ''}
                        </div>
                      </td>
                      <td data-label="Terima Bersih" class="text-right mono fw-bold" style="color: var(--primary); white-space: nowrap;">
                        ${formatRupiah(g.total_bersih || 0)}
                      </td>
                      <td data-label="Status">
                        <div class="cell-stack" style="gap: 2px;">
                          ${g.status_bayar === 'lunas'
                            ? `<div><span class="badge badge-success text-2xs">Lunas</span></div><div class="text-2xs text-muted">${labelSumberKas_(g.sumber_dana)}</div>`
                            : `<div><span class="badge badge-warning text-2xs">Draft</span></div>`}
                        </div>
                      </td>
                      <td data-label="Aksi" class="text-right" style="white-space: nowrap;">
                        <div class="table-actions">
                          ${g.status_bayar !== 'lunas' ? `
                            <button type="button" class="btn btn-primary btn-xs btn-gaji-bayar" data-id="${escapeHtml(g.id)}">${ICONS.check}<span>Bayar</span></button>
                          ` : ''}
                          <button type="button" class="btn btn-secondary btn-xs btn-gaji-cetak" data-id="${escapeHtml(g.id)}">${ICONS.printer}<span>Slip</span></button>
                          <button type="button" class="btn btn-outline-danger btn-xs btn-gaji-hapus" data-id="${escapeHtml(g.id)}" title="Batalkan Slip Gaji">${ICONS.trash}<span class="d-none-desktop">Hapus</span></button>
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      `;

      $('#gaji-filter-bulan', bodyEl)?.addEventListener('change', (e) => {
        state.bulanGaji = e.target.value || '';
        renderTabGaji(true);
      });
      $('#gaji-filter-skema', bodyEl)?.addEventListener('change', (e) => {
        state.filterSkemaGaji = e.target.value || '';
        renderTabGaji(true);
      });
      $('#gaji-filter-status', bodyEl)?.addEventListener('change', (e) => {
        state.filterStatusGaji = e.target.value || '';
        renderTabGaji(true);
      });
      $('#btn-gaji-refresh', bodyEl)?.addEventListener('click', () => renderTabGaji(true));

      bodyEl.querySelectorAll('.btn-gaji-cetak').forEach((btn) => {
        btn.addEventListener('click', () => {
          const slip = items.find((x) => x.id === btn.getAttribute('data-id'));
          if (slip) bukaModalCetakSlipGaji(slip);
        });
      });

      bodyEl.querySelectorAll('.btn-gaji-bayar').forEach((btn) => {
        btn.addEventListener('click', () => {
          const slip = items.find((x) => x.id === btn.getAttribute('data-id'));
          if (slip) bukaModalBayarSlipDraft(slip);
        });
      });

      bodyEl.querySelectorAll('.btn-gaji-hapus').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const slip = items.find((x) => x.id === btn.getAttribute('data-id'));
          if (!slip) return;
          const ok = await showConfirm({
            title: 'Batalkan Slip Gaji?',
            message: `Slip gaji ${slip.no_slip} atas nama ${slip.pegawai_nama} (${formatRupiah(slip.total_bersih)}) akan dibatalkan.${slip.biaya_no ? ` Catatan biaya operasional ${slip.biaya_no} juga akan otomatis dibatalkan.` : ''}`,
            confirmText: 'Ya, Batalkan',
            danger: true
          });
          if (!ok) return;
          try {
            const res = await apiCall('gaji.delete', { id: slip.id });
            showToast(res?.pesan || 'Slip gaji dibatalkan.', 'success');
            renderTabGaji(true);
          } catch (err) {
            showToast(err.message || 'Gagal membatalkan slip gaji.', 'error');
          }
        });
      });
    } catch (err) {
      bodyEl.innerHTML = `<div class="card card-body">${renderEmpty('Gagal Memuat Data Penggajian', err.message || 'Terjadi kesalahan.')}</div>`;
    }
  }

  function bukaModalBayarSlipDraft(slip) {
    const modal = showModal({
      title: `Bayar Gaji — ${slip.pegawai_nama}`,
      size: 'sm',
      body: `
        <div class="stack" style="gap: var(--sp-3);">
          <div class="card card-body" style="background: var(--primary-soft); padding: var(--sp-3);">
            <div class="text-xs text-muted">Total Gaji Dibayarkan (${escapeHtml(slip.no_slip)})</div>
            <div class="text-xl fw-bold mono" style="color: var(--primary); margin-top: 2px;">${formatRupiah(slip.total_bersih || 0)}</div>
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="bayar-sumber-dana">Sumber Dana Pembayaran</label>
            <select class="select" id="bayar-sumber-dana">
              <option value="kas_toko">Kas Utama Toko (Brankas / Owner)</option>
              <option value="kas_kasir">Kas Laci Kasir (Petty Cash)</option>
              <option value="bank">Transfer Bank</option>
            </select>
            <div class="field-hint">Otomatis dicatat ke Biaya Operasional kategori "Gaji &amp; Uang Makan Karyawan".</div>
          </div>
        </div>
      `,
      footer: `
        <div class="row" style="width: 100%; justify-content: flex-end; gap: var(--sp-2);">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-byr-batal">Batal</button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-byr-konfirm">Bayar Lunas &amp; Cetak Slip</button>
        </div>
      `
    });

    modal.el.querySelector('#btn-byr-batal')?.addEventListener('click', () => modal.close());
    modal.el.querySelector('#btn-byr-konfirm')?.addEventListener('click', async () => {
      const btn = modal.el.querySelector('#btn-byr-konfirm');
      if (btn) btn.disabled = true;
      try {
        const sumber = modal.el.querySelector('#bayar-sumber-dana')?.value || 'kas_toko';
        const res = await apiCall('gaji.bayar', { id: slip.id, sumber_dana: sumber });
        showToast(res?.pesan || 'Gaji berhasil dibayarkan!', 'success');
        modal.close();
        renderTabGaji(true);
        if (res?.item) bukaModalCetakSlipGaji(res.item);
      } catch (err) {
        showToast(err.message || 'Gagal membayar slip gaji.', 'error');
        if (btn) btn.disabled = false;
      }
    });
  }

  async function bukaModalBuatSlipGaji(prefill = {}) {
    let daftarPgw = [];
    try {
      daftarPgw = (await pastikanDaftarPegawai(false)).filter((p) => p.aktif);
    } catch (_) {
      daftarPgw = [];
    }
    if (!daftarPgw.length) {
      showToast('Tambahkan minimal 1 pegawai aktif terlebih dahulu di tab Data Pegawai.', 'warning', 3500);
      return;
    }

    const pgwAwal = daftarPgw.find((p) => p.id === prefill.pegawaiId) || daftarPgw[0];
    const tipeAwal = prefill.bulan ? 'bulanan' : (pgwAwal.skema_gaji || 'harian');
    const rentangAwal = tipeAwal === 'bulanan'
      ? rentangBulan_(prefill.bulan || bulanIniYm_())
      : (tipeAwal === 'mingguan' ? rentangMingguIni_() : { mulai: hariIniIso_(), selesai: hariIniIso_() });

    const bonusRows = [];
    const potonganRows = [];

    const modal = showModal({
      title: 'Buat Slip Gaji Pegawai',
      size: 'lg',
      body: `
        <form id="form-slip-gaji" class="stack" style="gap: var(--sp-3);">
          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="slip-pegawai">Pilih Pegawai *</label>
              <select class="select" id="slip-pegawai" required>
                ${daftarPgw.map((p) => `
                  <option value="${escapeHtml(p.id)}" ${p.id === pgwAwal.id ? 'selected' : ''}>
                    ${escapeHtml(p.nama)} — ${escapeHtml(p.jabatan)} (${labelSkema_(p.skema_gaji)})
                  </option>
                `).join('')}
              </select>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="slip-periode-tipe">Periode Penggajian</label>
              <select class="select" id="slip-periode-tipe">
                <option value="harian" ${tipeAwal === 'harian' ? 'selected' : ''}>Harian</option>
                <option value="mingguan" ${tipeAwal === 'mingguan' ? 'selected' : ''}>Mingguan</option>
                <option value="bulanan" ${tipeAwal === 'bulanan' ? 'selected' : ''}>Bulanan</option>
              </select>
            </div>
          </div>

          <div class="grid-3" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="slip-tgl-mulai">Tanggal Mulai</label>
              <input type="date" class="input" id="slip-tgl-mulai" value="${escapeHtml(rentangAwal.mulai)}" required>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="slip-tgl-selesai">Tanggal Selesai</label>
              <input type="date" class="input" id="slip-tgl-selesai" value="${escapeHtml(rentangAwal.selesai)}" required>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="slip-periode-label">Label Periode di Slip</label>
              <input type="text" class="input" id="slip-periode-label" value="${escapeHtml(tipeAwal === 'bulanan' ? formatNamaBulan_(rentangAwal.mulai.slice(0, 7)) : (rentangAwal.mulai === rentangAwal.selesai ? formatTanggal(rentangAwal.mulai) : `${rentangAwal.mulai} s/d ${rentangAwal.selesai}`))}" required>
            </div>
          </div>

          <div class="card card-body" id="slip-rekap-absen-box" style="background: var(--surface-2); padding: var(--sp-3);">
            <div class="row-between items-center" style="gap: var(--sp-2); flex-wrap: wrap;">
              <div class="text-xs fw-semibold" id="slip-rekap-absen-text">Menghitung kehadiran dari data absensi...</div>
              <button type="button" class="btn btn-secondary btn-xs" id="btn-slip-hitung-ulang">
                ${ICONS.calculator}
                <span>Hitung Ulang dari Absensi</span>
              </button>
            </div>
          </div>

          <div class="grid-3" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="slip-gaji-pokok">Gaji Pokok / Harian (Rp)</label>
              <input type="text" inputmode="numeric" class="input mono slip-num-inp" id="slip-gaji-pokok" value="0">
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="slip-uang-makan">Uang Makan (Rp)</label>
              <input type="text" inputmode="numeric" class="input mono slip-num-inp" id="slip-uang-makan" value="0">
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="slip-lembur">Upah Lembur (Rp)</label>
              <input type="text" inputmode="numeric" class="input mono slip-num-inp" id="slip-lembur" value="0">
            </div>
          </div>

          <!-- BONUS DINAMIS -->
          <div class="card card-body stack" style="gap: var(--sp-2); padding: var(--sp-3);">
            <div class="row-between items-center">
              <div class="text-xs fw-bold uppercase" style="color: var(--success-text);">Bonus &amp; Tunjangan Tambahan</div>
              <button type="button" class="btn btn-secondary btn-xs" id="btn-slip-add-bonus">
                ${ICONS.plus}
                <span>Tambah Bonus</span>
              </button>
            </div>
            <div id="slip-bonus-list" class="stack" style="gap: 6px;"></div>
          </div>

          <!-- POTONGAN / KASBON DINAMIS -->
          <div class="card card-body stack" style="gap: var(--sp-2); padding: var(--sp-3);">
            <div class="row-between items-center">
              <div class="text-xs fw-bold uppercase" style="color: var(--danger-text);">Potongan / Kasbon Pegawai</div>
              <button type="button" class="btn btn-secondary btn-xs" id="btn-slip-add-potongan">
                ${ICONS.plus}
                <span>Tambah Potongan</span>
              </button>
            </div>
            <div id="slip-potongan-list" class="stack" style="gap: 6px;"></div>
          </div>

          <!-- RINGKASAN TOTAL & OPSI BAYAR -->
          <div class="card card-body" style="background: var(--primary-soft); border: 1.5px solid var(--primary); padding: var(--sp-3);">
            <div class="row-between items-center" style="flex-wrap: wrap; gap: var(--sp-2);">
              <div class="text-xs">
                <div>Total Kotor: <strong class="mono" id="slip-sum-kotor">Rp 0</strong></div>
                <div>Total Potongan: <strong class="mono" id="slip-sum-potongan" style="color: var(--danger-text);">- Rp 0</strong></div>
              </div>
              <div class="text-right">
                <div class="text-2xs uppercase fw-bold" style="color: var(--primary-soft-text);">Total Terima Bersih</div>
                <div class="text-xl fw-bold mono" id="slip-sum-bersih" style="color: var(--primary);">Rp 0</div>
              </div>
            </div>
          </div>

          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="slip-sumber-dana">Sumber Dana (Jika Langsung Bayar)</label>
              <select class="select" id="slip-sumber-dana">
                <option value="kas_toko">Kas Utama Toko (Brankas / Owner)</option>
                <option value="kas_kasir">Kas Laci Kasir (Petty Cash)</option>
                <option value="bank">Transfer Bank</option>
              </select>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="slip-catatan">Catatan Slip (Opsional)</label>
              <input type="text" class="input" id="slip-catatan" placeholder="Mis. Bonus kerajinan & bongkar semen...">
            </div>
          </div>
        </form>
      `,
      footer: `
        <div class="row-between" style="width: 100%; gap: var(--sp-2); flex-wrap: wrap;">
          <button type="button" class="btn btn-ghost btn-sm" id="btn-slip-batal">Batal</button>
          <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-slip-simpan-draft">Simpan Draft</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-slip-bayar-sekarang">
              ${ICONS.check}
              <span>Bayar Lunas &amp; Cetak Slip</span>
            </button>
          </div>
        </div>
      `
    });

    const elPgw = modal.el.querySelector('#slip-pegawai');
    const elTipe = modal.el.querySelector('#slip-periode-tipe');
    const elMulai = modal.el.querySelector('#slip-tgl-mulai');
    const elSelesai = modal.el.querySelector('#slip-tgl-selesai');
    const elLabel = modal.el.querySelector('#slip-periode-label');
    const elPokok = modal.el.querySelector('#slip-gaji-pokok');
    const elMakan = modal.el.querySelector('#slip-uang-makan');
    const elLembur = modal.el.querySelector('#slip-lembur');
    const elRekapTxt = modal.el.querySelector('#slip-rekap-absen-text');
    const elBonusList = modal.el.querySelector('#slip-bonus-list');
    const elPotList = modal.el.querySelector('#slip-potongan-list');

    function updateTotalPreview() {
      const pokok = parseRupiah(elPokok?.value);
      const makan = parseRupiah(elMakan?.value);
      const lembur = parseRupiah(elLembur?.value);
      const bTot = bonusRows.reduce((s, r) => s + (parseRupiah(r.nominal) || 0), 0);
      const pTot = potonganRows.reduce((s, r) => s + (parseRupiah(r.nominal) || 0), 0);
      const kotor = pokok + makan + lembur + bTot;
      const bersih = Math.max(0, kotor - pTot);
      const kEl = modal.el.querySelector('#slip-sum-kotor');
      const pEl = modal.el.querySelector('#slip-sum-potongan');
      const bEl = modal.el.querySelector('#slip-sum-bersih');
      if (kEl) kEl.textContent = formatRupiah(kotor);
      if (pEl) pEl.textContent = '- ' + formatRupiah(pTot);
      if (bEl) bEl.textContent = formatRupiah(bersih);
    }

    function renderDynamicRows(targetEl, arr, placeholderNama) {
      if (!targetEl) return;
      if (arr.length === 0) {
        targetEl.innerHTML = `<div class="text-xs text-muted">Belum ada item ditambahkan.</div>`;
        updateTotalPreview();
        return;
      }
      targetEl.innerHTML = arr.map((r, idx) => `
        <div class="row" style="gap: 6px; align-items: center;">
          <input type="text" class="input input-sm grow dyn-nama" data-idx="${idx}" value="${escapeHtml(r.nama)}" placeholder="${escapeHtml(placeholderNama)}">
          <input type="text" inputmode="numeric" class="input input-sm mono dyn-nom" data-idx="${idx}" value="${r.nominal ? Number(r.nominal).toLocaleString('id-ID') : ''}" placeholder="Rp 0" style="width: 130px;">
          <button type="button" class="btn btn-ghost btn-xs dyn-del" data-idx="${idx}" title="Hapus">${ICONS.x}</button>
        </div>
      `).join('');

      targetEl.querySelectorAll('.dyn-nama').forEach((inp) => {
        inp.addEventListener('input', () => {
          arr[Number(inp.getAttribute('data-idx'))].nama = inp.value;
        });
      });
      targetEl.querySelectorAll('.dyn-nom').forEach((inp) => {
        inp.addEventListener('input', () => {
          const val = parseRupiah(inp.value);
          arr[Number(inp.getAttribute('data-idx'))].nominal = val;
          updateTotalPreview();
        });
      });
      targetEl.querySelectorAll('.dyn-del').forEach((btn) => {
        btn.addEventListener('click', () => {
          arr.splice(Number(btn.getAttribute('data-idx')), 1);
          renderDynamicRows(targetEl, arr, placeholderNama);
        });
      });
      updateTotalPreview();
    }

    renderDynamicRows(elBonusList, bonusRows, 'Mis. Bonus Target / Bongkar / Kerajinan');
    renderDynamicRows(elPotList, potonganRows, 'Mis. Kasbon / Potongan Telat');

    modal.el.querySelector('#btn-slip-add-bonus')?.addEventListener('click', () => {
      bonusRows.push({ nama: 'Bonus Kerajinan', nominal: 0 });
      renderDynamicRows(elBonusList, bonusRows, 'Mis. Bonus Target / Bongkar / Kerajinan');
    });
    modal.el.querySelector('#btn-slip-add-potongan')?.addEventListener('click', () => {
      potonganRows.push({ nama: 'Kasbon Pegawai', nominal: 0 });
      renderDynamicRows(elPotList, potonganRows, 'Mis. Kasbon / Potongan Telat');
    });

    [elPokok, elMakan, elLembur].forEach((inp) => {
      inp?.addEventListener('input', updateTotalPreview);
    });

    async function hitungOtomatis() {
      const pgwId = elPgw?.value;
      const mulai = elMulai?.value;
      const selesai = elSelesai?.value;
      const tipe = elTipe?.value || 'harian';
      if (!pgwId || !mulai || !selesai) return;
      if (elRekapTxt) elRekapTxt.textContent = 'Menghitung otomatis dari catatan absensi...';
      try {
        const res = await apiCall('gaji.hitungDraft', {
          pegawai_id: pgwId,
          tgl_mulai: mulai,
          tgl_selesai: selesai,
          periode_tipe: tipe
        }, { skipCache: true });
        const k = res?.kalkulasi || {};
        if (elPokok) elPokok.value = (k.gaji_pokok || 0).toLocaleString('id-ID');
        if (elMakan) elMakan.value = (k.uang_makan || 0).toLocaleString('id-ID');
        if (elLembur) elLembur.value = (k.lembur_nominal || 0).toLocaleString('id-ID');
        if (elRekapTxt) {
          elRekapTxt.innerHTML = `Rekap Absensi: <strong>${k.hari_hadir || 0} hadir</strong>, <strong>${k.hari_setengah || 0} (1/2 hr)</strong>, telat <strong>${k.hari_terlambat || 0}x</strong>, izin/sakit/alpha <strong>${k.hari_izin || 0}/${k.hari_sakit || 0}/${k.hari_alpha || 0}</strong>, lembur <strong>${k.total_lembur_jam || 0} jam</strong>.`;
        }
        updateTotalPreview();
      } catch (err) {
        if (elRekapTxt) elRekapTxt.textContent = 'Gagal menghitung otomatis: ' + (err.message || '');
      }
    }

    elTipe?.addEventListener('change', () => {
      const t = elTipe.value;
      if (t === 'bulanan') {
        const rb = rentangBulan_(bulanIniYm_());
        if (elMulai) elMulai.value = rb.mulai;
        if (elSelesai) elSelesai.value = rb.selesai;
        if (elLabel) elLabel.value = formatNamaBulan_(rb.mulai.slice(0, 7));
      } else if (t === 'mingguan') {
        const rm = rentangMingguIni_();
        if (elMulai) elMulai.value = rm.mulai;
        if (elSelesai) elSelesai.value = rm.selesai;
        if (elLabel) elLabel.value = `Mingguan (${rm.mulai} s/d ${rm.selesai})`;
      } else {
        const hi = hariIniIso_();
        if (elMulai) elMulai.value = hi;
        if (elSelesai) elSelesai.value = hi;
        if (elLabel) elLabel.value = `Harian (${formatTanggal(hi)})`;
      }
      hitungOtomatis();
    });

    elPgw?.addEventListener('change', () => {
      const pg = daftarPgw.find((p) => p.id === elPgw.value);
      if (pg && elTipe && pg.skema_gaji) {
        elTipe.value = pg.skema_gaji;
        elTipe.dispatchEvent(new Event('change'));
        return;
      }
      hitungOtomatis();
    });

    elMulai?.addEventListener('change', hitungOtomatis);
    elSelesai?.addEventListener('change', hitungOtomatis);
    modal.el.querySelector('#btn-slip-hitung-ulang')?.addEventListener('click', hitungOtomatis);
    modal.el.querySelector('#btn-slip-batal')?.addEventListener('click', () => modal.close());

    async function simpanSlip(langsungBayar) {
      const btnDraft = modal.el.querySelector('#btn-slip-simpan-draft');
      const btnBayar = modal.el.querySelector('#btn-slip-bayar-sekarang');
      if (btnDraft) btnDraft.disabled = true;
      if (btnBayar) btnBayar.disabled = true;

      try {
        const payload = {
          pegawai_id: elPgw?.value,
          periode_tipe: elTipe?.value || 'harian',
          periode_label: elLabel?.value.trim() || `${elMulai?.value} s/d ${elSelesai?.value}`,
          tgl_mulai: elMulai?.value,
          tgl_selesai: elSelesai?.value,
          gaji_pokok: parseRupiah(elPokok?.value),
          uang_makan: parseRupiah(elMakan?.value),
          lembur_nominal: parseRupiah(elLembur?.value),
          bonus_list: bonusRows.filter((b) => b.nama.trim() && parseRupiah(b.nominal) > 0).map((b) => ({ nama: b.nama.trim(), nominal: parseRupiah(b.nominal) })),
          potongan_list: potonganRows.filter((p) => p.nama.trim() && parseRupiah(p.nominal) > 0).map((p) => ({ nama: p.nama.trim(), nominal: parseRupiah(p.nominal) })),
          langsung_bayar: langsungBayar,
          sumber_dana: modal.el.querySelector('#slip-sumber-dana')?.value || 'kas_toko',
          catatan: modal.el.querySelector('#slip-catatan')?.value.trim() || ''
        };
        const res = await apiCall('gaji.create', payload);
        showToast(res?.pesan || 'Slip gaji berhasil dibuat!', 'success');
        modal.close();
        if (state.tab === 'gaji') {
          renderTabGaji(true);
        } else {
          state.tab = 'gaji';
          container.querySelectorAll('.pgw-tab-btn').forEach((b) => b.classList.toggle('active', b.getAttribute('data-tab') === 'gaji'));
          renderTabGaji(true);
        }
        if (res?.item) bukaModalCetakSlipGaji(res.item);
      } catch (err) {
        showToast(err.message || 'Gagal menyimpan slip gaji.', 'error');
        if (btnDraft) btnDraft.disabled = false;
        if (btnBayar) btnBayar.disabled = false;
      }
    }

    modal.el.querySelector('#btn-slip-simpan-draft')?.addEventListener('click', () => simpanSlip(false));
    modal.el.querySelector('#btn-slip-bayar-sekarang')?.addEventListener('click', () => simpanSlip(true));

    hitungOtomatis();
  }

  /* ======================================================================== */
  /* TAB 4: DATA PEGAWAI & ATURAN GAJI (KHUSUS OWNER)                         */
  /* ======================================================================== */

  async function renderTabMaster(paksa = false) {
    if (!isOwner) return;
    if (paksa || state.cachePegawai.length === 0) {
      bodyEl.innerHTML = renderSkeleton(4);
    }
    try {
      const semua = await pastikanDaftarPegawai(paksa);
      const q = state.searchPegawai.toLowerCase().trim();
      const items = semua.filter((p) => {
        if (!state.tampilNonaktif && !p.aktif) return false;
        if (q) {
          return String(p.nama || '').toLowerCase().includes(q) ||
            String(p.jabatan || '').toLowerCase().includes(q) ||
            String(p.kode || '').toLowerCase().includes(q);
        }
        return true;
      });

      bodyEl.innerHTML = `
        <div class="card card-body row-between" style="gap: var(--sp-2); flex-wrap: wrap; align-items: center;">
          <div class="row grow" style="gap: var(--sp-3); flex-wrap: wrap; align-items: center;">
            <div class="input-group grow" style="max-width: 340px;">
              <span class="input-icon">${ICONS.search}</span>
              <input type="search" class="input" id="pgw-master-search" value="${escapeHtml(state.searchPegawai)}" placeholder="Cari nama, jabatan, kode...">
            </div>
            <label class="row text-xs" style="gap: 6px; cursor: pointer; align-items: center;">
              <input type="checkbox" id="pgw-master-nonaktif" ${state.tampilNonaktif ? 'checked' : ''}>
              <span>Tampilkan Nonaktif</span>
            </label>
          </div>
          <div class="row" style="gap: var(--sp-2); align-items: center;">
            <span class="badge badge-neutral text-xs mono">${items.length} Pegawai</span>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-master-refresh" title="Segarkan daftar pegawai">
              ${ICONS.refresh}
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        <div class="card">
          ${items.length === 0 ? `
            <div class="card-body">
              ${renderEmpty('Belum Ada Data Pegawai', 'Tambahkan pegawai toko (Kasir, Admin, Supir, Kenek/Kuli Gudang) beserta aturan gaji & jam kerjanya.')}
              <div class="row" style="justify-content: center; margin-top: var(--sp-2);">
                <button type="button" class="btn btn-primary btn-sm" id="btn-master-add-pgw">
                  ${ICONS.plus}
                  <span>Tambah Pegawai Pertama</span>
                </button>
              </div>
            </div>
          ` : `
            <div class="table-wrap">
              <table class="table table-card-2col">
                <thead>
                  <tr>
                    <th>Pegawai</th>
                    <th>Skema &amp; Gaji</th>
                    <th>Uang Makan / Lembur</th>
                    <th>Jam Kerja</th>
                    <th>Status</th>
                    <th class="text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  ${items.map((p) => `
                    <tr>
                      <td data-label="Pegawai">
                        <div class="cell-stack" style="gap: 2px;">
                          <div class="fw-bold">${escapeHtml(p.nama)}</div>
                          <div class="text-xs text-muted">${escapeHtml(p.jabatan)} • <span class="mono">${escapeHtml(p.kode)}</span>${p.hp ? ` • <span class="mono">${escapeHtml(formatHpTampil_(p.hp))}</span>` : ''}</div>
                        </div>
                      </td>
                      <td data-label="Skema & Gaji">
                        <div class="cell-stack" style="gap: 3px;">
                          <div><span class="badge badge-info text-2xs">${labelSkema_(p.skema_gaji)}</span></div>
                          <div class="mono fw-bold text-xs" style="white-space: nowrap;">${formatRupiah(p.gaji_pokok || 0)}<span class="text-muted fw-normal">${p.skema_gaji === 'bulanan' ? '/bln' : '/hr'}</span></div>
                        </div>
                      </td>
                      <td data-label="Uang Makan / Lembur" class="mono text-xs">
                        <div class="cell-stack" style="gap: 2px;">
                          <div>Makan: ${formatRupiah(p.uang_makan || 0)}/hr</div>
                          <div class="text-muted">Lembur: ${formatRupiah(p.tarif_lembur || 0)}/jam</div>
                        </div>
                      </td>
                      <td data-label="Jam Kerja" class="mono text-xs">
                        <div class="cell-stack" style="gap: 2px;">
                          <div style="white-space: nowrap;">${escapeHtml(formatJamTampil_(p.jam_masuk_std, '07:30'))}–${escapeHtml(formatJamTampil_(p.jam_pulang_std, '16:30'))}</div>
                          <div class="text-muted">Tol. ${p.toleransi_telat || 15}m${p.punya_pin ? ' • PIN' : ''}</div>
                        </div>
                      </td>
                      <td data-label="Status">
                        <span class="badge ${p.aktif ? 'badge-success' : 'badge-neutral'} text-2xs">${p.aktif ? 'Aktif' : 'Nonaktif'}</span>
                      </td>
                      <td data-label="Aksi" class="text-right" style="white-space: nowrap;">
                        <div class="table-actions">
                          <button type="button" class="btn btn-secondary btn-xs btn-pgw-edit" data-id="${escapeHtml(p.id)}">${ICONS.edit}<span>Edit</span></button>
                          <button type="button" class="btn btn-outline-danger btn-xs btn-pgw-del" data-id="${escapeHtml(p.id)}" title="Hapus Pegawai">${ICONS.trash}<span class="d-none-desktop">Hapus</span></button>
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      `;

      $('#pgw-master-search', bodyEl)?.addEventListener('input', (e) => {
        const pos = e.target.selectionStart;
        state.searchPegawai = e.target.value || '';
        renderTabMaster(false).then(() => {
          const inp = $('#pgw-master-search', bodyEl);
          if (inp) {
            inp.focus();
            if (typeof pos === 'number') inp.setSelectionRange(pos, pos);
          }
        });
      });
      $('#pgw-master-nonaktif', bodyEl)?.addEventListener('change', (e) => {
        state.tampilNonaktif = Boolean(e.target.checked);
        renderTabMaster(false);
      });
      $('#btn-master-add-pgw', bodyEl)?.addEventListener('click', () => bukaModalPegawai(null));
      $('#btn-master-refresh', bodyEl)?.addEventListener('click', () => renderTabMaster(true));

      bodyEl.querySelectorAll('.btn-pgw-edit').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pg = semua.find((x) => x.id === btn.getAttribute('data-id'));
          if (pg) bukaModalPegawai(pg);
        });
      });

      bodyEl.querySelectorAll('.btn-pgw-del').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const pg = semua.find((x) => x.id === btn.getAttribute('data-id'));
          if (!pg) return;
          const ok = await showConfirm({
            title: 'Hapus Data Pegawai?',
            message: `Pegawai "${pg.nama}" (${pg.jabatan}) akan dihapus dari daftar aktif. Riwayat absensi & slip gaji lama tetap tersimpan aman.`,
            confirmText: 'Ya, Hapus',
            danger: true
          });
          if (!ok) return;
          try {
            const res = await apiCall('pegawai.delete', { id: pg.id });
            showToast(res?.pesan || 'Pegawai dihapus.', 'success');
            await pastikanDaftarPegawai(true);
            renderTabMaster(true);
          } catch (err) {
            showToast(err.message || 'Gagal menghapus pegawai.', 'error');
          }
        });
      });
    } catch (err) {
      bodyEl.innerHTML = `<div class="card card-body">${renderEmpty('Gagal Memuat Data Pegawai', err.message || 'Terjadi kesalahan.')}</div>`;
    }
  }

  function bukaModalPegawai(pgw) {
    const isEdit = Boolean(pgw && pgw.id);
    const skemaAwal = pgw?.skema_gaji || 'harian';

    const modal = showModal({
      title: isEdit ? `Edit Pegawai — ${pgw.nama}` : 'Tambah Pegawai Baru',
      size: 'md',
      body: `
        <form id="form-pegawai-master" class="stack" style="gap: var(--sp-3);">
          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="pgw-f-nama">Nama Lengkap *</label>
              <input type="text" class="input" id="pgw-f-nama" value="${escapeHtml(pgw?.nama || '')}" placeholder="Mis. Budi Santoso" required>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="pgw-f-jabatan">Jabatan *</label>
              <input type="text" class="input" id="pgw-f-jabatan" list="pgw-jabatan-list" value="${escapeHtml(pgw?.jabatan || 'Kasir')}" required>
              <datalist id="pgw-jabatan-list">
                ${DAFTAR_JABATAN.map((j) => `<option value="${escapeHtml(j)}"></option>`).join('')}
              </datalist>
            </div>
          </div>

          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="pgw-f-hp">Nomor WhatsApp (untuk Slip Gaji)</label>
              <input type="tel" class="input mono" id="pgw-f-hp" value="${escapeHtml(formatHpTampil_(pgw?.hp || ''))}" placeholder="08xxxxxxxxxx">
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="pgw-f-tgl">Tanggal Mulai Kerja</label>
              <input type="date" class="input" id="pgw-f-tgl" value="${escapeHtml(pgw?.tanggal_masuk || hariIniIso_())}">
            </div>
          </div>

          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="pgw-f-skema">Skema Penggajian</label>
              <select class="select" id="pgw-f-skema">
                <option value="harian" ${skemaAwal === 'harian' ? 'selected' : ''}>Harian (dihitung per hari hadir)</option>
                <option value="mingguan" ${skemaAwal === 'mingguan' ? 'selected' : ''}>Mingguan (rekap per hari hadir)</option>
                <option value="bulanan" ${skemaAwal === 'bulanan' ? 'selected' : ''}>Bulanan (gaji pokok tetap per bulan)</option>
              </select>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="pgw-f-gaji" id="lbl-pgw-f-gaji">${skemaAwal === 'bulanan' ? 'Gaji Pokok Bulanan (Rp)' : 'Tarif Gaji per Hari (Rp)'}</label>
              <input type="text" inputmode="numeric" class="input mono" id="pgw-f-gaji" value="${pgw?.gaji_pokok ? Number(pgw.gaji_pokok).toLocaleString('id-ID') : ''}" placeholder="Mis. 100.000">
            </div>
          </div>

          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="pgw-f-makan">Uang Makan per Hari (Rp, opsional)</label>
              <input type="text" inputmode="numeric" class="input mono" id="pgw-f-makan" value="${pgw?.uang_makan ? Number(pgw.uang_makan).toLocaleString('id-ID') : ''}" placeholder="Mis. 20.000">
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="pgw-f-lembur">Tarif Lembur per Jam (Rp, opsional)</label>
              <input type="text" inputmode="numeric" class="input mono" id="pgw-f-lembur" value="${pgw?.tarif_lembur ? Number(pgw.tarif_lembur).toLocaleString('id-ID') : ''}" placeholder="Mis. 15.000">
            </div>
          </div>

          <div class="grid-3" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="pgw-f-jmasuk">Jam Masuk</label>
              <input type="time" class="input" id="pgw-f-jmasuk" value="${escapeHtml(formatJamTampil_(pgw?.jam_masuk_std, '07:30'))}">
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="pgw-f-jpulang">Jam Pulang</label>
              <input type="time" class="input" id="pgw-f-jpulang" value="${escapeHtml(formatJamTampil_(pgw?.jam_pulang_std, '16:30'))}">
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="pgw-f-tol">Toleransi Telat (mnt)</label>
              <input type="number" min="0" max="180" class="input mono" id="pgw-f-tol" value="${pgw?.toleransi_telat !== undefined ? pgw.toleransi_telat : 15}">
            </div>
          </div>

          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="pgw-f-pin">PIN Absen Pribadi (4–6 digit, opsional)</label>
              <input type="password" inputmode="numeric" maxlength="6" class="input mono" id="pgw-f-pin" placeholder="${pgw?.punya_pin ? 'Kosongkan jika tidak ubah PIN' : 'Kosongkan jika tanpa PIN'}" autocomplete="new-password">
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="pgw-f-alamat">Alamat Singkat (Opsional)</label>
              <input type="text" class="input" id="pgw-f-alamat" value="${escapeHtml(pgw?.alamat || '')}" placeholder="Desa / Kecamatan">
            </div>
          </div>

          ${isEdit ? `
            <label class="row text-xs" style="gap: 6px; cursor: pointer;">
              <input type="checkbox" id="pgw-f-aktif" ${pgw.aktif ? 'checked' : ''}>
              <span>Status Pegawai Aktif</span>
            </label>
          ` : ''}
        </form>
      `,
      footer: `
        <div class="row" style="width: 100%; justify-content: flex-end; gap: var(--sp-2);">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-pgw-f-batal">Batal</button>
          <button type="submit" form="form-pegawai-master" class="btn btn-primary btn-sm" id="btn-pgw-f-simpan">
            ${ICONS.check}
            <span>${isEdit ? 'Simpan Perubahan' : 'Simpan Pegawai'}</span>
          </button>
        </div>
      `
    });

    const skemaEl = modal.el.querySelector('#pgw-f-skema');
    const lblGaji = modal.el.querySelector('#lbl-pgw-f-gaji');
    skemaEl?.addEventListener('change', () => {
      if (lblGaji) lblGaji.textContent = skemaEl.value === 'bulanan' ? 'Gaji Pokok Bulanan (Rp)' : 'Tarif Gaji per Hari (Rp)';
    });

    modal.el.querySelector('#btn-pgw-f-batal')?.addEventListener('click', () => modal.close());
    modal.el.querySelector('#form-pegawai-master')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = modal.el.querySelector('#btn-pgw-f-simpan');
      const nama = modal.el.querySelector('#pgw-f-nama')?.value.trim() || '';
      const jabatan = modal.el.querySelector('#pgw-f-jabatan')?.value.trim() || '';
      if (!nama || !jabatan) {
        showToast('Nama dan Jabatan pegawai wajib diisi.', 'warning');
        return;
      }
      if (btn) btn.disabled = true;
      try {
        const payload = {
          nama,
          jabatan,
          hp: modal.el.querySelector('#pgw-f-hp')?.value.trim() || '',
          alamat: modal.el.querySelector('#pgw-f-alamat')?.value.trim() || '',
          tanggal_masuk: modal.el.querySelector('#pgw-f-tgl')?.value || hariIniIso_(),
          skema_gaji: skemaEl?.value || 'harian',
          gaji_pokok: parseRupiah(modal.el.querySelector('#pgw-f-gaji')?.value),
          uang_makan: parseRupiah(modal.el.querySelector('#pgw-f-makan')?.value),
          tarif_lembur: parseRupiah(modal.el.querySelector('#pgw-f-lembur')?.value),
          jam_masuk_std: modal.el.querySelector('#pgw-f-jmasuk')?.value || '07:30',
          jam_pulang_std: modal.el.querySelector('#pgw-f-jpulang')?.value || '16:30',
          toleransi_telat: Number(modal.el.querySelector('#pgw-f-tol')?.value) || 0,
          pin_absen: modal.el.querySelector('#pgw-f-pin')?.value.trim() || ''
        };
        if (isEdit) {
          payload.id = pgw.id;
          payload.aktif = Boolean(modal.el.querySelector('#pgw-f-aktif')?.checked);
        }
        const res = await apiCall(isEdit ? 'pegawai.update' : 'pegawai.create', payload);
        showToast(res?.pesan || 'Data pegawai tersimpan!', 'success');
        modal.close();
        await pastikanDaftarPegawai(true);
        muatTabAktif(true);
      } catch (err) {
        showToast(err.message || 'Gagal menyimpan data pegawai.', 'error');
        if (btn) btn.disabled = false;
      }
    });
  }

  muatTabAktif(false);

  return () => {
    hentikanJam();
  };
}
