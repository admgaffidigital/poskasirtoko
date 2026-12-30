/**
 * loyalti.js — Modul Loyalitas Member, Katalog Hadiah, Penukaran Poin, Bukti Cetak/WA, & Koreksi Poin
 * Sesuai Fase 5 Roadmap POS Kasir Toko Bangunan & Aturan Bisnis #7, #14, #16
 */

import { apiCall, hasUsableApiCache } from '../api.js';
import { store } from '../state.js';
import { ICONS, showToast, showModal, showConfirm } from '../utils/ui.js';
import { $, renderSkeleton, renderEmpty } from '../utils/dom.js';
import { escapeHtml, formatTanggal } from '../utils/format.js';
import { bukaModalCetakBuktiTukarPoin } from '../utils/printer.js';

let tabAktifLoyalti = 'katalog';

export async function renderLoyaltiModule(container) {
  const user = store.get('user');
  const isOwner = user && user.role === 'owner';
  const isOwnerOrAdmin = user && (user.role === 'owner' || user.role === 'admin');

  container.innerHTML = `
    <div class="stack" style="gap: var(--sp-3);">
      <div class="page-header">
        <div>
          <h2>Poin &amp; Hadiah Loyalitas Member</h2>
          <p class="d-none-mobile">Katalog reward member, penukaran poin &amp; cetak bukti, riwayat klaim, serta bonus/koreksi poin</p>
        </div>
        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
          ${isOwner ? `
            <button type="button" class="btn btn-secondary btn-sm" id="btn-koreksi-poin">
              ${ICONS.award}
              <span>Bonus / Koreksi Poin</span>
            </button>
          ` : ''}
          ${isOwnerOrAdmin ? `
            <button type="button" class="btn btn-primary btn-sm" id="btn-tambah-hadiah">
              ${ICONS.plus}
              <span>Tambah Hadiah</span>
            </button>
          ` : ''}
        </div>
      </div>

      <div class="segmented pgw-tabs-bar" id="tabs-loyalti" role="tablist">
        <button type="button" id="tab-btn-katalog" class="pgw-tab-btn active" aria-pressed="true">
          ${ICONS.award}
          <span>Katalog Hadiah</span>
        </button>
        <button type="button" id="tab-btn-tukar" class="pgw-tab-btn" aria-pressed="false">
          ${ICONS.rotateCcw}
          <span>Formulir Tukar Poin</span>
        </button>
        <button type="button" id="tab-btn-riwayat" class="pgw-tab-btn" aria-pressed="false">
          ${ICONS.clipboard}
          <span>Riwayat Penukaran</span>
        </button>
      </div>

      <!-- Panel 1: Katalog Hadiah -->
      <div id="panel-katalog" class="stack">
        <div class="card card-body stack">
          <div class="row" style="gap: var(--sp-2); align-items: center;">
            <div class="input-group grow">
              <span class="input-icon">${ICONS.search}</span>
              <input type="search" class="input" id="search-hadiah" placeholder="Cari nama hadiah atau deskripsi...">
            </div>
          </div>

          <div id="area-grid-hadiah" style="margin-top: var(--sp-2);">
            ${renderSkeleton(4)}
          </div>
        </div>
      </div>

      <!-- Panel 2: Formulir Tukar Poin Kasir -->
      <div id="panel-tukar" class="stack" style="display: none;">
        <div class="card card-body stack" style="max-width: 680px; margin: 0 auto; width: 100%;">
          <div class="row" style="align-items: center; gap: var(--sp-2); margin-bottom: var(--sp-2); border-bottom: 1px solid var(--border); padding-bottom: var(--sp-3);">
            <div style="font-size: var(--fs-2xl); color: var(--warning-text);">${ICONS.award}</div>
            <div>
              <h3 style="margin: 0;">Penukaran Hadiah Member</h3>
              <p class="text-xs text-muted" style="margin: 0;">Cari member, pilih hadiah, verifikasi poin &amp; stok, lalu cetak / kirim WA bukti penukaran</p>
            </div>
          </div>

          <form id="form-tukar-poin" class="stack">
            <div class="field">
              <label class="field-label" for="cari-member-tukar">Cari &amp; Pilih Pelanggan Member *</label>
              <div class="input-group" style="margin-bottom: var(--sp-1);">
                <span class="input-icon">${ICONS.search}</span>
                <input type="search" class="input input-sm" id="cari-member-tukar" placeholder="Ketik nama, kode MBR, atau nomor HP member...">
              </div>
              <select class="select" id="tukar-member-select" required>
                <option value="">-- Pilih Pelanggan Member --</option>
              </select>
              <div id="info-member-terpilih" class="card card-body" style="background: var(--surface-2); padding: var(--sp-2); margin-top: var(--sp-1); display: none;">
                <div class="row" style="justify-content: space-between; align-items: center;">
                  <div>
                    <span class="text-xs text-muted">Saldo Poin Aktif Member:</span>
                    <div class="fw-bold text-warning mono" id="label-saldo-poin-member" style="font-size: var(--fs-lg);">0 Poin</div>
                  </div>
                  <span class="badge badge-primary" id="label-level-member">Reguler</span>
                </div>
              </div>
            </div>

            <div class="field">
              <label class="field-label" for="tukar-hadiah-select">Pilih Item Hadiah *</label>
              <select class="select" id="tukar-hadiah-select" required>
                <option value="">-- Pilih Hadiah Tersedia --</option>
              </select>
              <div id="info-hadiah-terpilih" class="card card-body" style="background: var(--surface-2); padding: var(--sp-2); margin-top: var(--sp-1); display: none;">
                <div class="row" style="justify-content: space-between; align-items: center;">
                  <div>
                    <span class="text-xs text-muted">Biaya Poin per Unit:</span>
                    <div class="fw-bold text-primary mono" id="label-poin-hadiah" style="font-size: var(--fs-base);">0 Poin</div>
                  </div>
                  <div style="text-align: right;">
                    <span class="text-xs text-muted">Stok Hadiah Tersedia:</span>
                    <div class="fw-bold mono" id="label-stok-hadiah">0 Unit</div>
                  </div>
                </div>
              </div>
            </div>

            <div class="row" style="gap: var(--sp-2);">
              <div class="field" style="width: 140px;">
                <label class="field-label" for="tukar-qty">Kuantitas Hadiah *</label>
                <input type="number" class="input input-num fw-bold" id="tukar-qty" min="1" max="50" value="1" required>
              </div>

              <div class="field grow">
                <label class="field-label">Total Poin yang Dipotong</label>
                <div class="input fw-bold text-danger mono" id="label-total-poin-potong" style="display: flex; align-items: center; background: var(--surface-2);">
                  0 Poin
                </div>
              </div>
            </div>

            <div id="alert-validasi-tukar" style="display: none;"></div>

            <div class="field">
              <label class="field-label" for="tukar-catatan">Catatan Petugas Kasir</label>
              <input type="text" class="input" id="tukar-catatan" placeholder="Contoh: Diserahkan langsung ke Pak Agus di kasir 1">
            </div>

            <div style="margin-top: var(--sp-2);">
              <button type="submit" class="btn btn-primary" id="btn-submit-tukar-poin" style="width: 100%; height: 42px;">
                ${ICONS.check}
                <span>Konfirmasi Penukaran &amp; Cetak Bukti</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Panel 3: Riwayat Penukaran Hadiah -->
      <div id="panel-riwayat" class="stack" style="display: none;">
        <div class="card card-body stack">
          <div class="row-between" style="gap: var(--sp-2); flex-wrap: wrap; align-items: center;">
            <h3 style="margin: 0;">Riwayat Klaim Hadiah Toko</h3>
            <div class="row" style="gap: var(--sp-2); align-items: center; flex: 1 1 280px; justify-content: flex-end; max-width: 400px;">
              <div class="input-group grow" style="min-width: 160px;">
                <span class="input-icon">${ICONS.search}</span>
                <input type="search" class="input input-sm" id="search-riwayat-tukar" placeholder="Cari no bukti, member, hadiah...">
              </div>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-refresh-riwayat-tukar" style="flex-shrink: 0;">
                ${ICONS.refresh}
                <span>Segarkan</span>
              </button>
            </div>
          </div>
          <div id="area-tabel-riwayat-tukar" style="margin-top: var(--sp-2);">
            ${renderSkeleton(4)}
          </div>
        </div>
      </div>
    </div>
  `;

  // Binding Tab Switching
  const btnKatalog = $('#tab-btn-katalog', container);
  const btnTukar = $('#tab-btn-tukar', container);
  const btnRiwayat = $('#tab-btn-riwayat', container);

  const panelKatalog = $('#panel-katalog', container);
  const panelTukar = $('#panel-tukar', container);
  const panelRiwayat = $('#panel-riwayat', container);

  const setTab = (aktif, preselectedHadiahId = '') => {
    tabAktifLoyalti = aktif;
    btnKatalog.setAttribute('aria-pressed', aktif === 'katalog');
    btnTukar.setAttribute('aria-pressed', aktif === 'tukar');
    btnRiwayat.setAttribute('aria-pressed', aktif === 'riwayat');
    btnKatalog.classList.toggle('active', aktif === 'katalog');
    btnTukar.classList.toggle('active', aktif === 'tukar');
    btnRiwayat.classList.toggle('active', aktif === 'riwayat');

    panelKatalog.style.display = aktif === 'katalog' ? 'flex' : 'none';
    panelTukar.style.display = aktif === 'tukar' ? 'flex' : 'none';
    panelRiwayat.style.display = aktif === 'riwayat' ? 'flex' : 'none';

    if (aktif === 'katalog') muatDataHadiah(container);
    if (aktif === 'tukar') inisialisasiFormTukar(container, preselectedHadiahId);
    if (aktif === 'riwayat') muatRiwayatPenukaran(container);
  };

  btnKatalog?.addEventListener('click', () => setTab('katalog'));
  btnTukar?.addEventListener('click', () => setTab('tukar'));
  btnRiwayat?.addEventListener('click', () => setTab('riwayat'));

  // Filter Hadiah
  let timeoutCari = null;
  const inputSearch = $('#search-hadiah', container);
  inputSearch?.addEventListener('input', () => {
    clearTimeout(timeoutCari);
    timeoutCari = setTimeout(() => muatDataHadiah(container), 300);
  });

  // Filter Riwayat Penukaran
  let timeoutCariRiw = null;
  $('#search-riwayat-tukar', container)?.addEventListener('input', () => {
    clearTimeout(timeoutCariRiw);
    timeoutCariRiw = setTimeout(() => muatRiwayatPenukaran(container, true), 300);
  });
  $('#btn-refresh-riwayat-tukar', container)?.addEventListener('click', () => muatRiwayatPenukaran(container, true));

  if (isOwner) {
    $('#btn-koreksi-poin', container)?.addEventListener('click', () => {
      bukaModalKoreksiPoin(() => {
        if (tabAktifLoyalti === 'tukar') inisialisasiFormTukar(container);
      });
    });
  }

  if (isOwnerOrAdmin) {
    $('#btn-tambah-hadiah', container)?.addEventListener('click', () => {
      bukaModalFormHadiah(container, null, () => muatDataHadiah(container));
    });
  }

  // Muat data awal sesuai tab aktif
  setTab(tabAktifLoyalti);
}

/* ========================================================================== */
/* KATALOG HADIAH GRID                                                        */
/* ========================================================================== */

async function muatDataHadiah(container) {
  const area = $('#area-grid-hadiah', container);
  if (!area) return;

  const cari = $('#search-hadiah', container)?.value.trim() || '';
  const payload = { cari, aktif_saja: false };
  if (!hasUsableApiCache('hadiah.list', payload)) {
    area.innerHTML = renderSkeleton(4);
  }

  try {
    const res = await apiCall('hadiah.list', payload);
    const items = res.items || [];

    if (items.length === 0) {
      area.innerHTML = renderEmpty('Belum ada item hadiah di katalog', 'Tambahkan merchandise atau voucher hadiah poin untuk member toko');
      return;
    }

    const user = store.get('user');
    const isOwnerOrAdmin = user && (user.role === 'owner' || user.role === 'admin');

    area.innerHTML = `
      <div class="grid grid-3" style="gap: var(--sp-3);">
        ${items.map((h) => {
      const stok = Number(h.stok || 0);
      const habis = stok <= 0;
      const statusBadge = h.aktif
        ? (habis ? '<span class="badge badge-danger">Stok Habis</span>' : '<span class="badge badge-success">Tersedia</span>')
        : '<span class="badge badge-warning">Nonaktif</span>';

      return `
            <div class="card card-body stack" style="justify-content: space-between; border-top: 4px solid var(--primary);">
              <div class="stack" style="gap: var(--sp-1);">
                <div class="row" style="justify-content: space-between; align-items: flex-start;">
                  <div style="font-size: var(--fs-3xl); color: var(--warning-text);">${ICONS.award}</div>
                  <div>${statusBadge}</div>
                </div>

                <div class="fw-bold" style="font-size: var(--fs-base); margin-top: var(--sp-1);">${escapeHtml(h.nama)}</div>
                <div class="text-xs text-muted" style="min-height: 36px;">${escapeHtml(h.deskripsi || 'Merchandise reward ' + (store.getNamaToko ? store.getNamaToko() : 'Toko'))}</div>

                <div class="row" style="justify-content: space-between; align-items: baseline; margin-top: var(--sp-2); padding-top: var(--sp-2); border-top: 1px solid var(--border);">
                  <div>
                    <span class="text-xs text-muted">Dibutuhkan:</span>
                    <div class="fw-bold text-warning mono" style="font-size: var(--fs-lg);">
                      ${(h.poin_dibutuhkan || 0).toLocaleString('id-ID')} <small style="font-size: var(--fs-2xs);">POIN</small>
                    </div>
                  </div>
                  <div style="text-align: right;">
                    <span class="text-xs text-muted">Stok:</span>
                    <div class="fw-bold mono ${habis ? 'text-danger' : ''}">${stok} Unit</div>
                  </div>
                </div>
              </div>

              <div class="row" style="gap: var(--sp-2); margin-top: var(--sp-3);">
                ${!habis && h.aktif ? `
                  <button type="button" class="btn btn-sm btn-primary grow btn-tukar-langsung" data-id="${escapeHtml(h.id)}">
                    <span>Tukar Hadiah Ini</span>
                  </button>
                ` : `
                  <button type="button" class="btn btn-sm btn-secondary grow" disabled>
                    <span>Stok Tidak Tersedia</span>
                  </button>
                `}
                ${isOwnerOrAdmin ? `
                  <button type="button" class="btn btn-sm btn-secondary btn-icon btn-edit-hadiah" data-id="${escapeHtml(h.id)}" title="Edit Hadiah">
                    ${ICONS.edit}
                  </button>
                  <button type="button" class="btn btn-sm btn-danger btn-icon btn-hapus-hadiah" data-id="${escapeHtml(h.id)}" data-nama="${escapeHtml(h.nama)}" title="Hapus Hadiah">
                    ${ICONS.trash}
                  </button>
                ` : ''}
              </div>
            </div>
          `;
    }).join('')}
      </div>
    `;

    // Pasang Event Listeners
    area.querySelectorAll('.btn-tukar-langsung').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id') || '';
        const btnTukar = $('#tab-btn-tukar', container);
        const btnKat = $('#tab-btn-katalog', container);
        const btnRiw = $('#tab-btn-riwayat', container);
        const pKat = $('#panel-katalog', container);
        const pTuk = $('#panel-tukar', container);
        const pRiw = $('#panel-riwayat', container);

        tabAktifLoyalti = 'tukar';
        if (btnKat) { btnKat.setAttribute('aria-pressed', 'false'); btnKat.classList.remove('active'); }
        if (btnTukar) { btnTukar.setAttribute('aria-pressed', 'true'); btnTukar.classList.add('active'); }
        if (btnRiw) { btnRiw.setAttribute('aria-pressed', 'false'); btnRiw.classList.remove('active'); }
        if (pKat) pKat.style.display = 'none';
        if (pTuk) pTuk.style.display = 'flex';
        if (pRiw) pRiw.style.display = 'none';

        inisialisasiFormTukar(container, id);
      });
    });

    area.querySelectorAll('.btn-edit-hadiah').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const h = items.find((x) => x.id === id);
        if (h) bukaModalFormHadiah(container, h, () => muatDataHadiah(container));
      });
    });

    area.querySelectorAll('.btn-hapus-hadiah').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (btn.disabled) return;
        const id = btn.getAttribute('data-id');
        const nama = btn.getAttribute('data-nama');
        const setuju = await showConfirm({
          title: `Hapus Hadiah "${nama}"?`,
          message: 'Item hadiah akan dihapus dari katalog penukaran. Riwayat penukaran lama tetap tersimpan aman.',
          confirmText: 'Ya, Hapus',
          danger: true
        });
        if (setuju) {
          btn.disabled = true;
          try {
            const resH = await apiCall('hadiah.delete', { id });
            showToast(resH.pesan || 'Hadiah berhasil dihapus', 'success');
            await muatDataHadiah(container);
          } catch (err) {
            showToast(err.message || 'Gagal menghapus hadiah', 'error');
            btn.disabled = false;
          }
        }
      });
    });

  } catch (err) {
    area.innerHTML = `
      <div class="alert alert-danger">${escapeHtml(err.message || 'Gagal memuat katalog hadiah')}</div>
    `;
  }
}

/* ========================================================================== */
/* FORMULIR PENUKARAN POIN (DENGAN PENCARIAN LIVE & VALIDASI REAL-TIME)       */
/* ========================================================================== */

async function inisialisasiFormTukar(container, preselectedHadiahId = '') {
  const inpCariMember = $('#cari-member-tukar', container);
  const selMember = $('#tukar-member-select', container);
  const selHadiah = $('#tukar-hadiah-select', container);
  const inputQty = $('#tukar-qty', container);
  const infoMember = $('#info-member-terpilih', container);
  const infoHadiah = $('#info-hadiah-terpilih', container);
  const lblSaldoPoin = $('#label-saldo-poin-member', container);
  const lblLevelMember = $('#label-level-member', container);
  const lblPoinHadiah = $('#label-poin-hadiah', container);
  const lblStokHadiah = $('#label-stok-hadiah', container);
  const lblTotalPoin = $('#label-total-poin-potong', container);
  const alertVal = $('#alert-validasi-tukar', container);
  const btnSub = $('#btn-submit-tukar-poin', container);

  if (!selMember || !selHadiah) return;

  try {
    // Muat hingga 500 member aktif & hadiah aktif
    const [resPel, resH] = await Promise.all([
      apiCall('pelanggan.list', { tipe: 'member', aktif_saja: true, limit: 500 }),
      apiCall('hadiah.list', { aktif_saja: true, limit: 200 })
    ]);

    const allMembers = resPel.items || [];
    const hadiahs = resH.items || [];

    const renderOpsiMember = (kata = '', pertahankanId = '') => {
      const q = String(kata || '').trim().toLowerCase();
      const cocok = q
        ? allMembers.filter((m) =>
            String(m.nama || '').toLowerCase().includes(q) ||
            String(m.kode || '').toLowerCase().includes(q) ||
            String(m.hp || '').toLowerCase().includes(q)
          )
        : allMembers;

      const labelKosong = q
        ? (cocok.length ? `-- Ditemukan ${cocok.length} Member --` : '-- Member tidak ditemukan --')
        : `-- Pilih Pelanggan Member (${allMembers.length} member) --`;

      selMember.innerHTML = `<option value="">${labelKosong}</option>` +
        cocok.map((m) => `<option value="${escapeHtml(m.id)}" data-poin="${m.poin || 0}" data-level="${escapeHtml(m.level || 'Reguler')}">${escapeHtml(m.nama)}${m.kode ? ` [${escapeHtml(m.kode)}]` : ''} — ${(m.poin || 0).toLocaleString('id-ID')} Poin</option>`).join('');

      if (pertahankanId && cocok.some((m) => m.id === pertahankanId)) {
        selMember.value = pertahankanId;
      } else if (q && cocok.length === 1) {
        selMember.value = cocok[0].id;
      }
    };

    renderOpsiMember(inpCariMember?.value || '', selMember.value || '');

    selHadiah.innerHTML = '<option value="">-- Pilih Hadiah Tersedia --</option>' +
      hadiahs.map((h) => `<option value="${escapeHtml(h.id)}" data-poin="${h.poin_dibutuhkan || 0}" data-stok="${h.stok || 0}">${escapeHtml(h.nama)} (${(h.poin_dibutuhkan || 0).toLocaleString('id-ID')} Poin, Stok: ${h.stok})</option>`).join('');

    if (preselectedHadiahId) {
      selHadiah.value = preselectedHadiahId;
    }

    const hitungPoin = () => {
      const optM = selMember.selectedOptions[0];
      const optH = selHadiah.selectedOptions[0];
      const qty = Math.max(1, parseInt(inputQty.value || 1, 10));

      let poinM = 0;
      let poinH = 0;
      let stokH = 0;
      const adaMember = Boolean(optM && optM.value);
      const adaHadiah = Boolean(optH && optH.value);

      if (adaMember) {
        infoMember.style.display = 'block';
        poinM = parseInt(optM.getAttribute('data-poin') || 0, 10);
        lblSaldoPoin.textContent = `${poinM.toLocaleString('id-ID')} Poin`;
        lblLevelMember.textContent = optM.getAttribute('data-level') || 'Reguler';
      } else {
        infoMember.style.display = 'none';
      }

      const totalButuh = adaHadiah ? (parseInt(optH.getAttribute('data-poin') || 0, 10) * qty) : 0;
      if (adaHadiah) {
        infoHadiah.style.display = 'block';
        poinH = parseInt(optH.getAttribute('data-poin') || 0, 10);
        stokH = parseInt(optH.getAttribute('data-stok') || 0, 10);
        lblPoinHadiah.textContent = `${poinH.toLocaleString('id-ID')} Poin`;
        lblStokHadiah.textContent = `${stokH} Unit`;
        lblTotalPoin.textContent = `${totalButuh.toLocaleString('id-ID')} Poin`;
      } else {
        infoHadiah.style.display = 'none';
        lblTotalPoin.textContent = '0 Poin';
      }

      // Validasi real-time sebelum klik tombol
      const pesanMasalah = [];
      if (adaHadiah && stokH < qty) {
        pesanMasalah.push(`Stok hadiah tidak cukup (tersedia ${stokH} unit, diminta ${qty} unit).`);
      }
      if (adaMember && adaHadiah && poinM < totalButuh) {
        const kurang = totalButuh - poinM;
        pesanMasalah.push(`Saldo poin member kurang ${kurang.toLocaleString('id-ID')} poin (saldo: ${poinM.toLocaleString('id-ID')}, butuh: ${totalButuh.toLocaleString('id-ID')}).`);
      }

      if (alertVal) {
        if (pesanMasalah.length > 0) {
          alertVal.style.display = '';
          alertVal.innerHTML = `<div class="alert alert-danger" style="margin: 0;">${ICONS.alertTriangle}<div>${pesanMasalah.map((m) => `<div>${escapeHtml(m)}</div>`).join('')}</div></div>`;
        } else {
          alertVal.style.display = 'none';
          alertVal.innerHTML = '';
        }
      }
      if (btnSub) {
        btnSub.disabled = pesanMasalah.length > 0;
      }
    };

    if (inpCariMember) {
      inpCariMember.oninput = () => {
        renderOpsiMember(inpCariMember.value, selMember.value);
        hitungPoin();
      };
    }
    selMember.onchange = hitungPoin;
    selHadiah.onchange = hitungPoin;
    inputQty.oninput = hitungPoin;
    hitungPoin();

    $('#form-tukar-poin', container).onsubmit = async (e) => {
      e.preventDefault();
      const pelanggan_id = selMember.value;
      const hadiah_id = selHadiah.value;
      const qty = parseInt(inputQty.value, 10);
      const catatan = $('#tukar-catatan', container)?.value.trim();

      if (!pelanggan_id) {
        showToast('Pilih pelanggan member terlebih dahulu', 'warning');
        return;
      }
      if (!hadiah_id) {
        showToast('Pilih hadiah yang akan ditukarkan', 'warning');
        return;
      }

      if (btnSub) {
        btnSub.disabled = true;
        btnSub.innerHTML = '<span class="spinner spinner-sm"></span> Memproses...';
      }

      try {
        const resTukar = await apiCall('member.tukarPoin', {
          pelanggan_id,
          hadiah_id,
          qty,
          catatan
        });

        showToast(resTukar.pesan || 'Penukaran poin berhasil!', 'success', 4500);

        // Reset form & muat ulang data terbaru
        const inputCatatan = $('#tukar-catatan', container);
        if (inputCatatan) inputCatatan.value = '';
        if (inpCariMember) inpCariMember.value = '';
        inputQty.value = 1;
        await inisialisasiFormTukar(container);

        // Langsung buka modal cetak / kirim WA bukti penukaran
        if (resTukar && resTukar.no_tukar) {
          bukaModalCetakBuktiTukarPoin(resTukar);
        }
      } catch (err) {
        showToast(err.message || 'Gagal memproses penukaran poin', 'error');
      } finally {
        if (btnSub) {
          btnSub.disabled = false;
          btnSub.innerHTML = `${ICONS.check} <span>Konfirmasi Penukaran &amp; Cetak Bukti</span>`;
        }
      }
    };

  } catch (err) {
    showToast('Gagal memuat data formulir tukar poin: ' + err.message, 'error');
  }
}

/* ========================================================================== */
/* RIWAYAT PENUKARAN HADIAH (DENGAN NAMA HADIAH, QTY, CETAK BUKTI & BATAL)    */
/* ========================================================================== */

async function muatRiwayatPenukaran(container, paksa = false) {
  const area = $('#area-tabel-riwayat-tukar', container);
  if (!area) return;

  const q = $('#search-riwayat-tukar', container)?.value.trim() || '';
  const payload = { q: q || undefined, limit: 100 };
  if (paksa || !hasUsableApiCache('member.riwayatTukar', payload)) {
    area.innerHTML = renderSkeleton(4);
  }

  const user = store.get('user');
  const isOwnerOrAdmin = user && (user.role === 'owner' || user.role === 'admin');

  try {
    const res = await apiCall('member.riwayatTukar', payload, { skipCache: paksa });
    const items = res.items || [];

    if (items.length === 0) {
      area.innerHTML = renderEmpty('Belum ada riwayat penukaran hadiah', 'Klaim penukaran hadiah member akan tercatat lengkap beserta nama hadiah & nomor bukti di sini.');
      return;
    }

    area.innerHTML = `
      <div class="table-wrap">
        <table class="table table-card-2col">
          <thead>
            <tr>
              <th>No. Bukti &amp; Waktu</th>
              <th>Pelanggan Member</th>
              <th>Hadiah &amp; Qty</th>
              <th class="num">Poin &amp; Sisa</th>
              <th>Catatan &amp; Petugas</th>
              <th class="text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${items.map((it) => `
              <tr>
                <td data-label="No. Bukti & Waktu">
                  <div class="cell-stack" style="gap: 2px;">
                    <div class="mono fw-bold text-xs">${escapeHtml(it.no_tukar || '-')}</div>
                    <div class="mono text-2xs text-muted">${formatTanggal(it.tanggal, true)}</div>
                  </div>
                </td>
                <td data-label="Pelanggan Member">
                  <div class="cell-stack" style="gap: 2px;">
                    <div class="fw-bold">${escapeHtml(it.pelanggan_nama || '-')}</div>
                    <div class="text-2xs text-muted">${escapeHtml(it.pelanggan_kode || '')}${it.pelanggan_level ? ` • ${escapeHtml(it.pelanggan_level)}` : ''}</div>
                  </div>
                </td>
                <td data-label="Hadiah & Qty">
                  <div class="cell-stack" style="gap: 2px;">
                    <div class="fw-semibold">${escapeHtml(it.hadiah_nama || 'Hadiah')}</div>
                    <div><span class="badge badge-info text-2xs mono">${it.qty || 1} unit</span></div>
                  </div>
                </td>
                <td class="num" data-label="Poin & Sisa">
                  <div class="cell-stack" style="gap: 2px; align-items: flex-end;">
                    <div class="mono fw-bold text-danger">-${Number(it.poin_ditukar || 0).toLocaleString('id-ID')} Poin</div>
                    <div class="mono text-2xs text-muted">Sisa: ${Number(it.sisa_poin || 0).toLocaleString('id-ID')} Poin</div>
                  </div>
                </td>
                <td data-label="Catatan & Petugas">
                  <div class="cell-stack" style="gap: 2px;">
                    <div class="text-xs">${escapeHtml(it.catatan || '-')}</div>
                    <div class="text-2xs text-muted">Petugas: ${escapeHtml(it.petugas_nama || '-')}</div>
                  </div>
                </td>
                <td data-label="Aksi" class="text-right" style="white-space: nowrap;">
                  <div class="table-actions table-actions-grid-mobile">
                    <button type="button" class="btn btn-secondary btn-xs btn-riw-cetak" data-id="${escapeHtml(it.id)}" title="Cetak / Kirim WA Bukti Tukar Poin">
                      ${ICONS.printer}
                      <span>Bukti</span>
                    </button>
                    ${isOwnerOrAdmin ? `
                      <button type="button" class="btn btn-outline-danger btn-xs btn-riw-batal" data-id="${escapeHtml(it.id)}" title="Batalkan Penukaran & Kembalikan Poin/Stok">
                        ${ICONS.rotateCcw}
                        <span>Batal</span>
                      </button>
                    ` : ''}
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    area.querySelectorAll('.btn-riw-cetak').forEach((btn) => {
      btn.addEventListener('click', () => {
        const it = items.find((x) => x.id === btn.getAttribute('data-id'));
        if (it) bukaModalCetakBuktiTukarPoin(it);
      });
    });

    area.querySelectorAll('.btn-riw-batal').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const it = items.find((x) => x.id === btn.getAttribute('data-id'));
        if (!it || btn.disabled) return;
        const ok = await showConfirm({
          title: 'Batalkan Penukaran Hadiah?',
          message: `Penukaran ${it.no_tukar} (${it.qty}x ${it.hadiah_nama}) atas nama ${it.pelanggan_nama} akan dibatalkan. Saldo +${Number(it.poin_ditukar || 0).toLocaleString('id-ID')} poin dan stok hadiah +${it.qty} unit akan otomatis dikembalikan.`,
          confirmText: 'Ya, Batalkan & Kembalikan',
          danger: true
        });
        if (!ok) return;
        btn.disabled = true;
        try {
          const resBatal = await apiCall('member.batalTukar', { id: it.id });
          showToast(resBatal.pesan || 'Penukaran berhasil dibatalkan.', 'success', 4500);
          muatRiwayatPenukaran(container, true);
        } catch (err) {
          showToast(err.message || 'Gagal membatalkan penukaran.', 'error');
          btn.disabled = false;
        }
      });
    });
  } catch (err) {
    area.innerHTML = `
      <div class="alert alert-danger">${escapeHtml(err.message || 'Gagal memuat riwayat penukaran')}</div>
    `;
  }
}

/* ========================================================================== */
/* MODAL BONUS / KOREKSI POIN MANUAL (KHUSUS OWNER)                           */
/* ========================================================================== */

async function bukaModalKoreksiPoin(onSaved) {
  let members = [];
  try {
    const res = await apiCall('pelanggan.list', { tipe: 'member', aktif_saja: true, limit: 500 });
    members = res.items || [];
  } catch (_) {
    members = [];
  }
  if (!members.length) {
    showToast('Belum ada pelanggan berstatus Member aktif.', 'warning');
    return;
  }

  const modal = showModal({
    title: 'Bonus / Koreksi Poin Member (Owner)',
    size: 'md',
    body: `
      <form id="form-koreksi-poin" class="stack" style="gap: var(--sp-3);">
        <div class="field" style="margin-bottom: 0;">
          <label class="field-label" for="kp-cari">Pilih Pelanggan Member *</label>
          <div class="input-group" style="margin-bottom: var(--sp-1);">
            <span class="input-icon">${ICONS.search}</span>
            <input type="search" class="input input-sm" id="kp-cari" placeholder="Cari nama, kode MBR, atau HP...">
          </div>
          <select class="select" id="kp-member" required>
            ${members.map((m) => `<option value="${escapeHtml(m.id)}" data-poin="${m.poin || 0}">${escapeHtml(m.nama)}${m.kode ? ` [${escapeHtml(m.kode)}]` : ''} — Saldo: ${(m.poin || 0).toLocaleString('id-ID')} Poin</option>`).join('')}
          </select>
        </div>

        <div class="grid-2" style="gap: var(--sp-2);">
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="kp-aksi">Jenis Penyesuaian</label>
            <select class="select" id="kp-aksi">
              <option value="tambah">Tambah Bonus Poin (+)</option>
              <option value="kurang">Kurangi / Koreksi Poin (-)</option>
            </select>
          </div>
          <div class="field" style="margin-bottom: 0;">
            <label class="field-label" for="kp-jumlah">Jumlah Poin *</label>
            <input type="number" class="input mono fw-bold" id="kp-jumlah" min="1" value="10" required>
          </div>
        </div>

        <div class="card card-body" style="background: var(--surface-2); padding: var(--sp-3);">
          <div class="row-between text-xs">
            <span>Saldo Saat Ini: <strong class="mono" id="kp-saldo-lama">0 Poin</strong></span>
            <span>Saldo Setelah Koreksi: <strong class="mono text-primary" id="kp-saldo-baru">0 Poin</strong></span>
          </div>
        </div>

        <div class="field" style="margin-bottom: 0;">
          <label class="field-label" for="kp-alasan">Alasan Bonus / Koreksi *</label>
          <input type="text" class="input" id="kp-alasan" placeholder="Mis. Bonus promo mandor proyek / koreksi selisih poin" minlength="3" maxlength="200" required>
        </div>
      </form>
    `,
    footer: `
      <div class="row" style="width: 100%; justify-content: flex-end; gap: var(--sp-2);">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-kp-batal">Batal</button>
        <button type="submit" form="form-koreksi-poin" class="btn btn-primary btn-sm" id="btn-kp-simpan">
          ${ICONS.check}
          <span>Simpan Koreksi Poin</span>
        </button>
      </div>
    `
  });

  const inpCari = modal.el.querySelector('#kp-cari');
  const selMem = modal.el.querySelector('#kp-member');
  const selAksi = modal.el.querySelector('#kp-aksi');
  const inpJml = modal.el.querySelector('#kp-jumlah');
  const elLama = modal.el.querySelector('#kp-saldo-lama');
  const elBaru = modal.el.querySelector('#kp-saldo-baru');

  const updatePreview = () => {
    const opt = selMem?.selectedOptions[0];
    const lama = parseInt(opt?.getAttribute('data-poin') || 0, 10);
    const jml = Math.max(0, parseInt(inpJml?.value || 0, 10));
    const delta = selAksi?.value === 'kurang' ? -jml : jml;
    const baru = lama + delta;
    if (elLama) elLama.textContent = `${lama.toLocaleString('id-ID')} Poin`;
    if (elBaru) {
      elBaru.textContent = `${baru.toLocaleString('id-ID')} Poin`;
      elBaru.style.color = baru < 0 ? 'var(--danger-text)' : 'var(--primary)';
    }
  };

  inpCari?.addEventListener('input', () => {
    const q = inpCari.value.trim().toLowerCase();
    const prev = selMem.value;
    const cocok = q
      ? members.filter((m) => String(m.nama || '').toLowerCase().includes(q) || String(m.kode || '').toLowerCase().includes(q) || String(m.hp || '').toLowerCase().includes(q))
      : members;
    selMem.innerHTML = cocok.length
      ? cocok.map((m) => `<option value="${escapeHtml(m.id)}" data-poin="${m.poin || 0}">${escapeHtml(m.nama)}${m.kode ? ` [${escapeHtml(m.kode)}]` : ''} — Saldo: ${(m.poin || 0).toLocaleString('id-ID')} Poin</option>`).join('')
      : '<option value="">-- Member tidak ditemukan --</option>';
    if (prev && cocok.some((m) => m.id === prev)) selMem.value = prev;
    updatePreview();
  });

  selMem?.addEventListener('change', updatePreview);
  selAksi?.addEventListener('change', updatePreview);
  inpJml?.addEventListener('input', updatePreview);
  updatePreview();

  modal.el.querySelector('#btn-kp-batal')?.addEventListener('click', () => modal.close());

  modal.el.querySelector('#form-koreksi-poin')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pelId = selMem?.value;
    const jmlAbs = Math.max(0, parseInt(inpJml?.value || 0, 10));
    const delta = selAksi?.value === 'kurang' ? -jmlAbs : jmlAbs;
    const alasan = modal.el.querySelector('#kp-alasan')?.value.trim() || '';
    if (!pelId) {
      showToast('Pilih member terlebih dahulu.', 'warning');
      return;
    }
    if (jmlAbs <= 0) {
      showToast('Jumlah poin harus lebih dari 0.', 'warning');
      return;
    }
    if (alasan.length < 3) {
      showToast('Alasan koreksi/bonus minimal 3 karakter.', 'warning');
      return;
    }

    const btn = modal.el.querySelector('#btn-kp-simpan');
    if (btn) btn.disabled = true;
    try {
      const res = await apiCall('member.koreksiPoin', { pelanggan_id: pelId, jumlah: delta, alasan });
      showToast(res.pesan || 'Poin member diperbarui!', 'success', 4000);
      modal.close();
      if (onSaved) onSaved();
    } catch (err) {
      showToast(err.message || 'Gagal memperbarui poin member.', 'error');
      if (btn) btn.disabled = false;
    }
  });
}

/* ========================================================================== */
/* MODAL FORM TAMBAH / EDIT HADIAH                                            */
/* ========================================================================== */

function bukaModalFormHadiah(container, hadiah = null, onSaved) {
  const isEdit = Boolean(hadiah && hadiah.id);

  const modalBody = document.createElement('div');
  modalBody.className = 'stack';

  modalBody.innerHTML = `
    <form id="form-hadiah" class="stack">
      <div class="field">
        <label class="field-label" for="h-nama">Nama Item Hadiah *</label>
        <input type="text" class="input" id="h-nama" value="${escapeHtml(hadiah ? hadiah.nama : '')}" placeholder="Contoh: Kaos Eksklusif Toko Bangunan / Payung / Jam Dinding" required>
      </div>

      <div class="field">
        <label class="field-label" for="h-deskripsi">Deskripsi Singkat</label>
        <textarea class="input" id="h-deskripsi" rows="2" placeholder="Keterangan spesifikasi hadiah...">${escapeHtml(hadiah ? hadiah.deskripsi : '')}</textarea>
      </div>

      <div class="row" style="gap: var(--sp-2);">
        <div class="field grow">
          <label class="field-label" for="h-poin">Poin Dibutuhkan *</label>
          <input type="number" class="input mono fw-bold" id="h-poin" min="1" value="${hadiah ? (hadiah.poin_dibutuhkan || 100) : 100}" required>
          <span class="text-xs text-muted">Jumlah poin member untuk menukar 1 unit</span>
        </div>

        <div class="field" style="width: 140px;">
          <label class="field-label" for="h-stok">Stok Hadiah *</label>
          <input type="number" class="input mono fw-bold" id="h-stok" min="0" value="${hadiah ? (hadiah.stok || 0) : 10}" required>
        </div>
      </div>

      <div class="field" style="margin-top: var(--sp-1);">
        <label style="display: flex; align-items: center; gap: 8px; font-size: var(--fs-sm); cursor: pointer;">
          <input type="checkbox" id="h-aktif" ${hadiah && hadiah.aktif === false ? '' : 'checked'}>
          <span class="fw-semibold">Aktif di Katalog Penukaran</span>
        </label>
      </div>

      <div class="modal-footer" style="padding: var(--sp-3) 0 0 0; justify-content: flex-end;">
        <button type="button" class="btn btn-secondary" id="btn-batal-hadiah">Batal</button>
        <button type="submit" class="btn btn-primary" id="btn-simpan-hadiah">
          ${ICONS.check}
          <span>${isEdit ? 'Simpan Perubahan' : 'Tambah Hadiah'}</span>
        </button>
      </div>
    </form>
  `;

  const modalInstance = showModal({
    title: isEdit ? 'Edit Item Hadiah Poin' : 'Tambah Hadiah Poin Baru',
    body: modalBody,
    width: '460px'
  });

  $('#btn-batal-hadiah', modalBody)?.addEventListener('click', () => modalInstance.close());

  $('#form-hadiah', modalBody)?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const nama = $('#h-nama', modalBody)?.value.trim();
    const deskripsi = $('#h-deskripsi', modalBody)?.value.trim();
    const poin_dibutuhkan = parseInt($('#h-poin', modalBody)?.value || 1, 10);
    const stok = parseInt($('#h-stok', modalBody)?.value || 0, 10);
    const aktif = $('#h-aktif', modalBody)?.checked;

    if (!nama) {
      showToast('Nama hadiah wajib diisi', 'warning');
      return;
    }
    if (poin_dibutuhkan <= 0) {
      showToast('Poin dibutuhkan harus lebih dari 0', 'warning');
      return;
    }

    const btnSimpan = $('#btn-simpan-hadiah', modalBody);
    btnSimpan.disabled = true;
    btnSimpan.innerHTML = '<span class="spinner spinner-sm"></span> Menyimpan...';

    try {
      if (isEdit) {
        await apiCall('hadiah.update', { id: hadiah.id, nama, deskripsi, poin_dibutuhkan, stok, aktif });
        showToast(`Hadiah "${nama}" berhasil diperbarui`, 'success');
      } else {
        await apiCall('hadiah.create', { nama, deskripsi, poin_dibutuhkan, stok, aktif });
        showToast(`Hadiah "${nama}" berhasil ditambahkan ke katalog`, 'success');
      }

      modalInstance.close();
      if (onSaved) onSaved();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan hadiah', 'error');
      btnSimpan.disabled = false;
      btnSimpan.innerHTML = `${ICONS.check} <span>${isEdit ? 'Simpan Perubahan' : 'Tambah Hadiah'}</span>`;
    }
  });
}
