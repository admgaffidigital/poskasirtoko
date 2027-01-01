/**
 * laporan.js — Modul Dashboard Eksekutif & Laporan Usaha (Fase 6)
 * Menampilkan ringkasan metrik penjualan, pembelian, arus kas, laba rugi,
 * valuasi aset persediaan stok, grafik tren harian ringan SVG, dan ekspor CSV/cetak.
 */

import { kirimRequest, hasUsableApiCache } from '../api.js';
import { store } from '../state.js';
import { $, $$, escapeHtml, renderSkeleton } from '../utils/dom.js';
import { formatRupiah, formatQty, formatTanggal, formatAngka } from '../utils/format.js';
import { ICONS, showToast, showModal, showDrawer, showConfirm } from '../utils/ui.js';
import { bukaModalUpgradePro } from '../utils/lisensi.js';
import { haptic } from '../utils/native.js';
import { eksporWorkbookXlsx } from '../utils/excel.js';
import { bukaModalPilihanCetakPenjualan, bukaModalPilihanCetakPembelian, bukaModalPilihanCetakShift, cetakFakturA5, bukaModalCetakSuratJalan } from '../utils/printer.js';
import { bukaModalAsistenRestock } from '../utils/restock-assistant.js';
import { cetakLaporanEvaluasiBulananPdf, eksporEvaluasiBulananExcel, formatLabelBulan } from '../utils/evaluasi-pdf.js';
import {
  CHART_PALETTE,
  singkatNominalChart,
  renderDonutChart,
  renderHorizontalBars,
  renderComparisonBars,
  renderWaterfallPnl,
  renderInsightBox
} from '../utils/charts.js';

// State lokal modul laporan
let stateLaporan = {
  tabAktif: 'dashboard', // 'dashboard', 'penjualan', 'pembelian', 'aruskas', 'labarugi', 'stok', 'shift', 'pengiriman', 'tutupbuku'
  periode: '30_hari',
  periodeBulanan: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`,
  dari: '',
  sampai: '',
  dataDashboard: null,
  dataPenjualan: null,
  dataPembelian: null,
  dataArusKas: null,
  dataLabaRugi: null,
  dataStokValuasi: null,
  dataShift: null,
  dataPengiriman: null,
  dataTutupBuku: null,
  filterStok: { status_stok: 'semua', kategori_id: '', q: '' },
  filterPenjualan: { status_bayar: '', metode_bayar: '' },
  filterPembelian: { status_bayar: '', supplier_id: '' },
  filterShift: { status: 'semua' },
  filterPengiriman: { status_antar: 'semua' },
  perPage: {}
};

/**
 * Helper: Pasang paginasi client-side yang ringan dan aman-print pada tabel laporan.
 * Menggunakan toggle kelas `.lap-page-hidden` pada <tr> sehingga semua event listener tombol aksi
 * di dalam baris tetap hidup tanpa perlu re-render ulang DOM dan saat cetak PDF semua baris tampil utuh.
 */
function pasangPaginasiTabelLaporan(scopeEl, { perPage = 20, label = 'data', key = '' } = {}) {
  if (!scopeEl) return;
  const tableWrap = scopeEl.querySelector('.table-wrap');
  const tbody = tableWrap?.querySelector('tbody');
  if (!tableWrap || !tbody) return;

  // Hapus bar paginasi lama jika ada
  const existingBar = tableWrap.parentElement?.querySelector('.lap-pagination-bar');
  if (existingBar) existingBar.remove();

  // Ambil semua baris data nyata (abaikan baris pesan kosong ber-colspan)
  const rows = Array.from(tbody.querySelectorAll('tr')).filter(
    (tr) => !tr.querySelector('td[colspan]')
  );
  const total = rows.length;
  if (total <= 20) return;

  const savedPerPage = key && stateLaporan.perPage[key] !== undefined
    ? Number(stateLaporan.perPage[key])
    : perPage;
  let currentPerPage = Number.isFinite(savedPerPage) ? savedPerPage : perPage;
  let currentPage = 1;

  const bar = document.createElement('div');
  bar.className = 'lap-pagination-bar no-print';
  bar.innerHTML = `
    <div class="lap-pagination-info"></div>
    <div class="lap-pagination-controls">
      <select class="input input-sm lap-pagination-perpage" aria-label="Jumlah baris per halaman">
        <option value="20" ${currentPerPage === 20 ? 'selected' : ''}>20 / hal</option>
        <option value="50" ${currentPerPage === 50 ? 'selected' : ''}>50 / hal</option>
        <option value="100" ${currentPerPage === 100 ? 'selected' : ''}>100 / hal</option>
        <option value="0" ${currentPerPage === 0 ? 'selected' : ''}>Semua (${formatAngka(total)})</option>
      </select>
      <div class="lap-pagination-nav">
        <button type="button" class="btn btn-secondary btn-sm lap-btn-prev" title="Halaman Sebelumnya">
          ${ICONS.chevronLeft}
          <span>Sebelumnya</span>
        </button>
        <span class="lap-pagination-indicator mono"></span>
        <button type="button" class="btn btn-secondary btn-sm lap-btn-next" title="Halaman Berikutnya">
          <span>Berikutnya</span>
          ${ICONS.chevronRight}
        </button>
      </div>
    </div>
  `;

  tableWrap.insertAdjacentElement('afterend', bar);

  const infoEl = bar.querySelector('.lap-pagination-info');
  const selPerPage = bar.querySelector('.lap-pagination-perpage');
  const navEl = bar.querySelector('.lap-pagination-nav');
  const btnPrev = bar.querySelector('.lap-btn-prev');
  const btnNext = bar.querySelector('.lap-btn-next');
  const indicatorEl = bar.querySelector('.lap-pagination-indicator');
  const cardEl = tableWrap.closest('.card');

  const terapkanHalaman = (scrollToTop = false) => {
    const showAll = currentPerPage <= 0;
    const totalPages = showAll ? 1 : Math.max(1, Math.ceil(total / currentPerPage));
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    const startIdx = showAll ? 0 : (currentPage - 1) * currentPerPage;
    const endIdx = showAll ? total : Math.min(total, startIdx + currentPerPage);

    rows.forEach((tr, idx) => {
      const visible = showAll || (idx >= startIdx && idx < endIdx);
      tr.classList.toggle('lap-page-hidden', !visible);
    });

    infoEl.innerHTML = `Menampilkan <strong>${formatAngka(startIdx + 1)}–${formatAngka(endIdx)}</strong> dari <strong>${formatAngka(total)}</strong> ${escapeHtml(label)}`;
    indicatorEl.textContent = `Hal ${currentPage} / ${totalPages}`;
    navEl.style.display = totalPages <= 1 ? 'none' : '';
    btnPrev.disabled = currentPage <= 1;
    btnNext.disabled = currentPage >= totalPages;

    if (scrollToTop && cardEl) {
      const rect = cardEl.getBoundingClientRect();
      if (rect.top < 72) {
        cardEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  selPerPage.addEventListener('change', () => {
    currentPerPage = Number(selPerPage.value) || 0;
    if (key) stateLaporan.perPage[key] = currentPerPage;
    currentPage = 1;
    terapkanHalaman(false);
  });

  btnPrev.addEventListener('click', () => {
    if (currentPage > 1) {
      currentPage--;
      terapkanHalaman(true);
    }
  });

  btnNext.addEventListener('click', () => {
    const totalPages = currentPerPage <= 0 ? 1 : Math.ceil(total / currentPerPage);
    if (currentPage < totalPages) {
      currentPage++;
      terapkanHalaman(true);
    }
  });

  terapkanHalaman(false);
}

/**
 * Entry point modul laporan
 */
export async function renderLaporanModule(container) {
  const user = store.get('user');
  const isOwner = user && user.role === 'owner';
  if (!isOwner && (stateLaporan.tabAktif === 'labarugi' || stateLaporan.tabAktif === 'tutupbuku')) {
    stateLaporan.tabAktif = 'dashboard';
  }

  // Inisialisasi tanggal default (30 hari terakhir)
  inisialisasiTanggalDefault();

  container.innerHTML = `
    <div class="stack" id="modul-laporan-root">
      <!-- Header Modul: Standar .page-header (Judul & Tombol Aksi Berdampingan) -->
      <div class="page-header page-header-inline no-print">
        <div>
          <h2>Dashboard & Laporan Usaha</h2>
          <p>Ringkasan performa penjualan, pembelian, arus kas, persediaan stok, dan laba toko</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-lap-ekspor-excel" style="display: ${stateLaporan.tabAktif === 'tutupbuku' ? 'none' : 'inline-flex'}; align-items: center; gap: 6px; flex-shrink: 0;">
          ${ICONS.download}
          <span>Ekspor Excel</span>
        </button>
      </div>

      <!-- Baris Filter Periode Cepat & Rentang Tanggal -->
      <div class="card no-print" id="card-periode-laporan-global" style="margin-bottom: var(--sp-3); ${stateLaporan.tabAktif === 'tutupbuku' ? 'display: none;' : ''}">
        <div class="card-body" style="padding: var(--sp-3);">
          <!-- Baris Atas: Label & Badge Rentang Tanggal Aktif -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--sp-2); gap: var(--sp-2);">
            <span style="font-weight: var(--fw-bold); font-size: var(--fs-xs); color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em;">Periode:</span>
            <div class="badge badge-secondary" id="badge-periode-aktif" style="padding: 4px 10px; font-size: var(--fs-xs); font-family: var(--font-mono); font-weight: var(--fw-semibold); border-radius: var(--radius-full); background: var(--surface-2); border: 1px solid var(--border); display: inline-flex; align-items: center; gap: 6px;">
              ${ICONS.calendar}
              <span>${formatTanggal(stateLaporan.dari)} s/d ${formatTanggal(stateLaporan.sampai)}</span>
            </div>
          </div>

          <!-- Segmented Control Preset Periode -->
          <div class="segmented" id="seg-periode" role="group" style="width: 100%; box-sizing: border-box;">
            <button type="button" class="btn btn-sm ${stateLaporan.periode === 'hari_ini' ? 'btn-primary' : 'btn-ghost'}" data-periode="hari_ini">Hari Ini</button>
            <button type="button" class="btn btn-sm ${stateLaporan.periode === '7_hari' ? 'btn-primary' : 'btn-ghost'}" data-periode="7_hari">7 Hari</button>
            <button type="button" class="btn btn-sm ${stateLaporan.periode === '30_hari' ? 'btn-primary' : 'btn-ghost'}" data-periode="30_hari">30 Hari</button>
            <button type="button" class="btn btn-sm ${stateLaporan.periode === 'bulan_ini' ? 'btn-primary' : 'btn-ghost'}" data-periode="bulan_ini">Bulan Ini</button>
            <button type="button" class="btn btn-sm ${stateLaporan.periode === 'tahun_ini' ? 'btn-primary' : 'btn-ghost'}" data-periode="tahun_ini">Tahun Ini</button>
            <button type="button" class="btn btn-sm ${stateLaporan.periode === 'kustom' ? 'btn-primary' : 'btn-ghost'}" data-periode="kustom">Kustom</button>
          </div>

          <!-- Bagian Pilihan Tanggal Manual (Hanya muncul jika mode Kustom) -->
          <div id="box-kustom-tanggal" class="date-range-bar" style="${stateLaporan.periode === 'kustom' ? '' : 'display: none;'}">
            <div class="date-range-field">
              <label for="inp-lap-dari">Dari</label>
              <input type="date" id="inp-lap-dari" class="input input-sm" value="${stateLaporan.dari}">
            </div>
            <div class="date-range-field">
              <label for="inp-lap-sampai">Sampai</label>
              <input type="date" id="inp-lap-sampai" class="input input-sm" value="${stateLaporan.sampai}">
            </div>
            <button type="button" class="btn btn-sm btn-primary date-range-apply" id="btn-terapkan-tanggal">Terapkan Rentang</button>
          </div>
        </div>
      </div>

      <!-- Segmented Tab Navigation -->
      <div class="segmented no-print" id="tabs-laporan" role="tablist" style="margin-bottom: var(--sp-3); overflow-x: auto; max-width: 100%; width: 100%; box-sizing: border-box;">
        <button type="button" id="tab-btn-dashboard" class="btn btn-sm" aria-pressed="${stateLaporan.tabAktif === 'dashboard'}">
          ${ICONS.chart}
          <span>Ringkasan Eksekutif</span>
        </button>
        <button type="button" id="tab-btn-penjualan" class="btn btn-sm" aria-pressed="${stateLaporan.tabAktif === 'penjualan'}">
          ${ICONS.shoppingBag}
          <span>Penjualan</span>
        </button>
        <button type="button" id="tab-btn-pembelian" class="btn btn-sm" aria-pressed="${stateLaporan.tabAktif === 'pembelian'}">
          ${ICONS.truck}
          <span>Pembelian</span>
        </button>
        <button type="button" id="tab-btn-aruskas" class="btn btn-sm" aria-pressed="${stateLaporan.tabAktif === 'aruskas'}">
          ${ICONS.wallet}
          <span>Arus Kas</span>
        </button>
        ${isOwner ? `
          <button type="button" id="tab-btn-labarugi" class="btn btn-sm" aria-pressed="${stateLaporan.tabAktif === 'labarugi'}">
            ${ICONS.award}
            <span>Laba Rugi & Margin</span>
          </button>
        ` : ''}
        <button type="button" id="tab-btn-stok" class="btn btn-sm" aria-pressed="${stateLaporan.tabAktif === 'stok'}">
          ${ICONS.box}
          <span>Nilai Aset Stok</span>
        </button>
        <button type="button" id="tab-btn-shift" class="btn btn-sm" aria-pressed="${stateLaporan.tabAktif === 'shift'}">
          ${ICONS.cashier}
          <span>Shift Kasir</span>
        </button>
        <button type="button" id="tab-btn-pengiriman" class="btn btn-sm" aria-pressed="${stateLaporan.tabAktif === 'pengiriman'}">
          ${ICONS.truck}
          <span>Pengiriman</span>
        </button>
        ${isOwner ? `
          <button type="button" id="tab-btn-tutupbuku" class="btn btn-sm" aria-pressed="${stateLaporan.tabAktif === 'tutupbuku'}">
            ${ICONS.calendar}
            <span>Tutup Bulanan</span>
          </button>
        ` : ''}
      </div>

      <!-- Wadah Konten Tab Aktif -->
      <div id="konten-tab-laporan">
        <!-- Render dinamis tab -->
      </div>
    </div>
  `;

  pasangEventHeader(container);
  muatDataTabAktif(container);
}

/** Inisialisasi tanggal YYYY-MM-DD */
function inisialisasiTanggalDefault() {
  const skrg = new Date();
  const formatTgl = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const t = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${t}`;
  };

  if (!stateLaporan.sampai) stateLaporan.sampai = formatTgl(skrg);
  if (!stateLaporan.dari) {
    const d30 = new Date(skrg.getTime() - 29 * 24 * 60 * 60 * 1000);
    stateLaporan.dari = formatTgl(d30);
  }
}

/** Pasang event listener kontrol header */
function pasangEventHeader(container) {
  // Tombol Tab
  const daftarTab = ['dashboard', 'penjualan', 'pembelian', 'aruskas', 'labarugi', 'stok', 'shift', 'pengiriman', 'tutupbuku'];
  daftarTab.forEach((tabId) => {
    const btn = $(`#tab-btn-${tabId}`, container);
    if (btn) {
      btn.addEventListener('click', () => {
        stateLaporan.tabAktif = tabId;
        $$('#tabs-laporan button', container).forEach((b) => b.setAttribute('aria-pressed', 'false'));
        btn.setAttribute('aria-pressed', 'true');
        if (typeof btn.scrollIntoView === 'function') {
          btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
        muatDataTabAktif(container);
      });
    }
  });

  // Tombol Ekspor Excel Global Laporan (.xlsx)
  $('#btn-lap-ekspor-excel', container)?.addEventListener('click', () => {
    jalankanEksporCsv();
  });

  // Tombol Shortcut Periode
  $$('#seg-periode button', container).forEach((btn) => {
    btn.addEventListener('click', () => {
      const per = btn.getAttribute('data-periode');
      stateLaporan.periode = per;

      $$('#seg-periode button', container).forEach((b) => {
        b.classList.remove('btn-primary');
        b.classList.add('btn-ghost');
      });
      btn.classList.remove('btn-ghost');
      btn.classList.add('btn-primary');
      haptic.light();

      const boxKustom = $('#box-kustom-tanggal', container);
      if (per === 'kustom') {
        if (boxKustom) boxKustom.style.display = '';
        $('#inp-lap-dari', container)?.focus();
        return;
      } else {
        if (boxKustom) boxKustom.style.display = 'none';
      }

      const skrg = new Date();
      const formatTgl = (d) => {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const t = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${t}`;
      };

      const hariIni = formatTgl(skrg);
      stateLaporan.sampai = hariIni;

      if (per === 'hari_ini') {
        stateLaporan.dari = hariIni;
      } else if (per === '7_hari') {
        const d7 = new Date(skrg.getTime() - 6 * 24 * 60 * 60 * 1000);
        stateLaporan.dari = formatTgl(d7);
      } else if (per === '30_hari') {
        const d30 = new Date(skrg.getTime() - 29 * 24 * 60 * 60 * 1000);
        stateLaporan.dari = formatTgl(d30);
      } else if (per === 'bulan_ini') {
        const dAwal = new Date(skrg.getFullYear(), skrg.getMonth(), 1);
        stateLaporan.dari = formatTgl(dAwal);
      } else if (per === 'tahun_ini') {
        const dThn = new Date(skrg.getFullYear(), 0, 1);
        stateLaporan.dari = formatTgl(dThn);
      }

      const inpDari = $('#inp-lap-dari', container);
      const inpSampai = $('#inp-lap-sampai', container);
      if (inpDari) inpDari.value = stateLaporan.dari;
      if (inpSampai) inpSampai.value = stateLaporan.sampai;

      const badgeAktif = $('#badge-periode-aktif', container);
      if (badgeAktif) {
        badgeAktif.innerHTML = `
          ${ICONS.calendar}
          <span>${formatTanggal(stateLaporan.dari)} s/d ${formatTanggal(stateLaporan.sampai)}</span>
        `;
      }

      muatDataTabAktif(container);
    });
  });

  // Tombol Terapkan Tanggal Manual
  const btnTerapkan = $('#btn-terapkan-tanggal', container);
  if (btnTerapkan) {
    btnTerapkan.addEventListener('click', () => {
      const d = $('#inp-lap-dari', container).value;
      const s = $('#inp-lap-sampai', container).value;
      if (!d || !s) {
        showToast('Tanggal Dari dan Sampai wajib diisi.', 'warning');
        return;
      }
      if (d > s) {
        showToast('Tanggal Dari tidak boleh melebihi Tanggal Sampai.', 'warning');
        return;
      }
      stateLaporan.dari = d;
      stateLaporan.sampai = s;
      stateLaporan.periode = 'kustom';
      haptic.light();

      $$('#seg-periode button', container).forEach((b) => {
        b.classList.remove('btn-primary');
        b.classList.add('btn-ghost');
      });
      const btnKustom = $('#seg-periode [data-periode="kustom"]', container);
      if (btnKustom) {
        btnKustom.classList.remove('btn-ghost');
        btnKustom.classList.add('btn-primary');
      }

      const badgeAktif = $('#badge-periode-aktif', container);
      if (badgeAktif) {
        badgeAktif.innerHTML = `
          ${ICONS.calendar}
          <span>${formatTanggal(stateLaporan.dari)} s/d ${formatTanggal(stateLaporan.sampai)}</span>
        `;
      }

      muatDataTabAktif(container);
    });
  }
}

const LAPORAN_PRO_TABS = {
  pembelian: { nama: 'Laporan Pembelian & Kulakan', desc: 'Analisis riwayat faktur kulakan supplier, HPP total (+ ongkir & bongkar), dan performa supplier.' },
  aruskas: { nama: 'Laporan Arus Kas', desc: 'Pantau arus uang masuk dan keluar (tunai, transfer, QRIS, biaya operasional, hingga kasbon).' },
  labarugi: { nama: 'Laporan Laba Rugi & Margin', desc: 'Hitung laba kotor, beban operasional, laba bersih, dan margin per produk secara otomatis.' },
  stok: { nama: 'Nilai Aset & Persediaan Stok', desc: 'Total nilai modal barang (HPP), deteksi stok menipis/habis, dan barang lambat laku.' },
  shift: { nama: 'Audit Laci & Shift Kasir', desc: 'Pencocokan uang fisik laci kasir, selisih kas, dan rekap per shift.' },
  pengiriman: { nama: 'Antrean Pengiriman & Surat Jalan', desc: 'Pantau status kirim barang proyek, kirim sebagian (bon), dan cetak Surat Jalan.' },
  tutupbuku: { nama: 'Tutup Buku & Evaluasi Bulanan', desc: 'Kunci transaksi bulanan, perbandingan dengan bulan lalu, serta ekspor PDF A4 & Excel.' }
};

function renderProLockedState(target, tabId) {
  const meta = LAPORAN_PRO_TABS[tabId] || { nama: 'Laporan Bisnis Pro', desc: 'Laporan analitik lengkap tersedia pada Paket Bisnis Pro.' };
  target.innerHTML = `
    <div class="card card-body stack" style="padding: var(--sp-6); text-align: center; align-items: center; gap: var(--sp-3); max-width: 520px; margin: var(--sp-2) auto;">
      <div style="width: 48px; height: 48px; border-radius: var(--radius-full); background: var(--primary-soft); color: var(--primary); display: grid; place-items: center;">
        ${ICONS.lock}
      </div>
      <span class="badge badge-warning badge-sm">Fitur Paket Bisnis Pro</span>
      <div class="fw-bold text-lg">${escapeHtml(meta.nama)}</div>
      <p class="text-sm text-muted" style="margin: 0; line-height: 1.55;">${escapeHtml(meta.desc)} Upgrade ke <strong>Paket Bisnis Pro / Toko Prioritas (Promo Rp 99.000/bulan)</strong> untuk membuka seluruh 9 tab laporan analitik lengkap.</p>
      <button type="button" class="btn btn-primary btn-sm" id="btn-lap-upgrade-pro">
        ${ICONS.sparkles}
        <span>Upgrade ke Bisnis Pro</span>
      </button>
    </div>
  `;
  target.querySelector('#btn-lap-upgrade-pro')?.addEventListener('click', () => {
    bukaModalUpgradePro(meta.nama);
  });
}

let laporanReqSeq = 0;
let lastPrefetchKey = '';

/**
 * Prefetch senyap tab laporan terpopuler (Penjualan, Arus Kas, Laba Rugi, Valuasi Stok)
 * setelah Ringkasan Eksekutif selesai tampil agar perpindahan tab menjadi 0ms instan dari cache SWR.
 */
function prefetchTabLaporanLatarBelakang(basePayload) {
  const key = `${basePayload.dari || ''}|${basePayload.sampai || ''}|${basePayload.periode || ''}`;
  if (lastPrefetchKey === key) return;
  lastPrefetchKey = key;

  const isPro = typeof store.isPro === 'function' ? store.isPro() : true;
  const user = store.get('user');
  const isOwner = Boolean(user && user.role === 'owner');
  const jobs = [
    ['laporan.penjualan', { ...basePayload, ...stateLaporan.filterPenjualan, limit: 150 }]
  ];
  if (isPro) {
    jobs.push(['laporan.arusKas', basePayload]);
    if (isOwner) jobs.push(['laporan.labaRugi', basePayload]);
    jobs.push(['laporan.stokValuasi', { ...stateLaporan.filterStok, limit: 200 }]);
  }

  setTimeout(() => {
    for (const [act, pl] of jobs) {
      if (hasUsableApiCache(act, pl)) continue;
      kirimRequest(act, pl, { silentPlanGate: true }).catch(() => { });
    }
  }, 220);
}

/**
 * Muat data sesuai tab aktif (bebas kedipan skeleton bila cache SWR siap & bebas balapan klik cepat)
 */
async function muatDataTabAktif(container) {
  const target = $('#konten-tab-laporan', container);
  if (!target) return;

  const cardPeriodeGlobal = $('#card-periode-laporan-global', container);
  if (cardPeriodeGlobal) {
    cardPeriodeGlobal.style.display = stateLaporan.tabAktif === 'tutupbuku' ? 'none' : '';
  }
  const btnLapExcel = $('#btn-lap-ekspor-excel', container);
  if (btnLapExcel) {
    btnLapExcel.style.display = stateLaporan.tabAktif === 'tutupbuku' ? 'none' : 'inline-flex';
  }

  // Untuk Paket Basic Gratis: langsung tampilkan kartu ajakan Bisnis Pro yang rapi pada tab PRO (tanpa pesan error merah)
  if (store.isPro && !store.isPro() && LAPORAN_PRO_TABS[stateLaporan.tabAktif]) {
    renderProLockedState(target, stateLaporan.tabAktif);
    return;
  }

  const seq = ++laporanReqSeq;
  const payload = {
    dari: stateLaporan.dari,
    sampai: stateLaporan.sampai,
    periode: stateLaporan.periode
  };

  let targetAction = 'laporan.dashboard';
  let targetPayload = payload;
  if (stateLaporan.tabAktif === 'penjualan') {
    targetAction = 'laporan.penjualan';
    targetPayload = { ...payload, ...stateLaporan.filterPenjualan, limit: 150 };
  } else if (stateLaporan.tabAktif === 'pembelian') {
    targetAction = 'laporan.pembelian';
    targetPayload = { ...payload, ...stateLaporan.filterPembelian, limit: 150 };
  } else if (stateLaporan.tabAktif === 'aruskas') {
    targetAction = 'laporan.arusKas';
  } else if (stateLaporan.tabAktif === 'labarugi') {
    targetAction = 'laporan.labaRugi';
  } else if (stateLaporan.tabAktif === 'stok') {
    targetAction = 'laporan.stokValuasi';
    targetPayload = { ...stateLaporan.filterStok, limit: 200 };
  } else if (stateLaporan.tabAktif === 'shift') {
    targetAction = 'shift.list';
    targetPayload = {
      dari: stateLaporan.dari,
      sampai: stateLaporan.sampai,
      status: stateLaporan.filterShift.status === 'semua' ? '' : stateLaporan.filterShift.status,
      limit: 150
    };
  } else if (stateLaporan.tabAktif === 'pengiriman') {
    targetAction = 'pengiriman.list';
    targetPayload = {
      dari: stateLaporan.dari,
      sampai: stateLaporan.sampai,
      status_antar: stateLaporan.filterPengiriman.status_antar === 'semua' ? '' : stateLaporan.filterPengiriman.status_antar,
      limit: 150
    };
  } else if (stateLaporan.tabAktif === 'tutupbuku') {
    targetAction = 'tutupBuku.evaluasiBulanan';
    targetPayload = { periode: stateLaporan.periodeBulanan };
  }

  if (!hasUsableApiCache(targetAction, targetPayload)) {
    target.innerHTML = `
      <div class="stack" style="gap: var(--sp-4);">
        <div class="card-grid" style="grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));">
          ${Array.from({ length: 4 }).map(() => `
            <div class="stat-card-pro">
              <div class="skeleton" style="height: 14px; width: 55%; border-radius: 4px;"></div>
              <div class="skeleton" style="height: 28px; width: 75%; margin-top: 10px; border-radius: 6px;"></div>
              <div class="skeleton" style="height: 12px; width: 45%; margin-top: 8px; border-radius: 4px;"></div>
            </div>
          `).join('')}
        </div>
        <div class="card card-body">
          ${renderSkeleton(5)}
        </div>
      </div>
    `;
  }

  try {
    const res = await kirimRequest(targetAction, targetPayload, { silentPlanGate: true });
    if (seq !== laporanReqSeq) return; // Abaikan respons lama jika user sudah berpindah tab/periode

    if (res && !res.ok && res.code === 'PLAN_REQUIRED') {
      renderProLockedState(target, stateLaporan.tabAktif);
      return;
    }

    if (stateLaporan.tabAktif === 'dashboard') {
      if (res && res.ok) {
        stateLaporan.dataDashboard = res.data;
        renderTabDashboard(target, res.data);
        // Prefetch senyap tab terpopuler di latar belakang agar pindah tab terasa 0ms instan
        prefetchTabLaporanLatarBelakang(payload);
      } else {
        target.innerHTML = renderErrorState(res ? res.error : 'Gagal memuat dashboard');
      }
    } else if (stateLaporan.tabAktif === 'penjualan') {
      if (res && res.ok) {
        stateLaporan.dataPenjualan = res.data;
        renderTabPenjualan(target, res.data);
      } else {
        target.innerHTML = renderErrorState(res ? res.error : 'Gagal memuat laporan penjualan');
      }
    } else if (stateLaporan.tabAktif === 'pembelian') {
      if (res && res.ok) {
        stateLaporan.dataPembelian = res.data;
        renderTabPembelian(target, res.data);
      } else {
        target.innerHTML = renderErrorState(res ? res.error : 'Gagal memuat laporan pembelian');
      }
    } else if (stateLaporan.tabAktif === 'aruskas') {
      if (res && res.ok) {
        stateLaporan.dataArusKas = res.data;
        renderTabArusKas(target, res.data);
      } else {
        target.innerHTML = renderErrorState(res ? res.error : 'Gagal memuat arus kas');
      }
    } else if (stateLaporan.tabAktif === 'labarugi') {
      if (res && res.ok) {
        stateLaporan.dataLabaRugi = res.data;
        renderTabLabaRugi(target, res.data);
      } else {
        target.innerHTML = renderErrorState(res ? res.error : 'Gagal memuat laba rugi');
      }
    } else if (stateLaporan.tabAktif === 'stok') {
      if (res && res.ok) {
        stateLaporan.dataStokValuasi = res.data;
        renderTabStokValuasi(target, res.data);
      } else {
        target.innerHTML = renderErrorState(res ? res.error : 'Gagal memuat valuasi stok');
      }
    } else if (stateLaporan.tabAktif === 'shift') {
      if (res && res.ok) {
        stateLaporan.dataShift = res.data;
        renderTabShiftKasir(target, res.data, container);
      } else {
        target.innerHTML = renderErrorState(res ? res.error : 'Gagal memuat riwayat shift kasir');
      }
    } else if (stateLaporan.tabAktif === 'pengiriman') {
      if (res && res.ok) {
        stateLaporan.dataPengiriman = res.data;
        renderTabPengiriman(target, res.data, container);
      } else {
        target.innerHTML = renderErrorState(res ? res.error : 'Gagal memuat antrean pengiriman');
      }
    } else if (stateLaporan.tabAktif === 'tutupbuku') {
      if (res && res.ok) {
        stateLaporan.dataTutupBuku = res.data;
        renderTabTutupBuku(target, res.data, container);
      } else {
        target.innerHTML = renderErrorState(res ? res.error : 'Gagal memuat evaluasi tutup buku bulanan');
      }
    }
  } catch (err) {
    if (seq !== laporanReqSeq) return;
    target.innerHTML = renderErrorState(err.message || 'Terjadi kesalahan sistem saat memuat laporan.');
  }
}

function renderErrorState(pesan) {
  return `
    <div class="card" style="padding: var(--sp-6); text-align: center; border-color: var(--danger);">
      <div style="font-size: var(--fs-xl); color: var(--danger); margin-bottom: var(--sp-2); display: inline-flex; align-items: center; justify-content: center; gap: 8px;">
        <span class="icon-fit" style="width: 22px; height: 22px;">${ICONS.alertTriangle}</span>
        <span>Gagal Memuat Data</span>
      </div>
      <p style="color: var(--text-muted); font-size: var(--fs-sm);">${escapeHtml(pesan)}</p>
    </div>
  `;
}

/* ========================================================================== */
/* 1. RENDER TAB: DASHBOARD EKSEKUTIF                                         */
/* ========================================================================== */
function renderTabDashboard(container, data) {
  const user = store.get('user');
  const isOwner = user && user.role === 'owner';
  const r = data.ringkasan || {};

  // Grafik Tren Harian Ringan Pure SVG
  const tren = data.tren || [];
  const svgChartHtml = buatSvgTrenChart(tren, isOwner);

  const produkTerlaris = data.produk_terlaris || [];
  const pelangganTerbaik = data.pelanggan_terbaik || [];
  const stokKritis = data.stok_kritis || [];
  const totalStokKritis = Number(data.total_stok_kritis ?? r.total_stok_kritis ?? stokKritis.length);
  const MAX_RINGKAS = 5;
  const maxOmsetTerlaris = Math.max(...produkTerlaris.map((p) => Number(p.total_omset || 0)), 1);

  // Susun Analisa Cerdas Otomatis (Bahasa Sederhana untuk Owner/Admin)
  const totalPenjualan = Number(r.total_penjualan || 0);
  const totalTransaksi = Number(r.total_transaksi || 0);
  const hariAktif = Math.max(1, tren.filter((t) => Number(t.penjualan || 0) > 0).length);
  const rataHarian = Math.round(totalPenjualan / hariAktif);
  const rataNota = totalTransaksi > 0 ? Math.round(totalPenjualan / totalTransaksi) : 0;
  const metodeMapDash = data.metode_bayar || {};
  const metodeEntries = [
    { nama: 'Tunai', val: Number(metodeMapDash.tunai?.total || 0) },
    { nama: 'Transfer Bank', val: Number(metodeMapDash.transfer?.total || 0) },
    { nama: 'QRIS', val: Number(metodeMapDash.qris?.total || 0) },
    { nama: 'Saldo Titipan', val: Number(metodeMapDash.deposit?.total || 0) },
    { nama: 'Tempo', val: Number(metodeMapDash.tempo?.total || 0) }
  ].sort((a, b) => b.val - a.val);
  const metodeDominan = metodeEntries[0];
  const persenDominan = totalPenjualan > 0 && metodeDominan ? Math.round((metodeDominan.val / totalPenjualan) * 100) : 0;
  const persenTempo = totalPenjualan > 0 ? Math.round((Number(metodeMapDash.tempo?.total || 0) / totalPenjualan) * 100) : 0;

  const dashBullets = [];
  if (totalPenjualan > 0) {
    dashBullets.push(`Rata-rata omset <strong>${formatRupiah(rataHarian)}/hari aktif</strong> (${formatAngka(hariAktif)} hari bertransaksi) dengan nilai belanja rata-rata <strong>${formatRupiah(rataNota)}/nota</strong>.`);
  } else {
    dashBullets.push('Belum ada transaksi penjualan tercatat pada periode tanggal yang dipilih.');
  }
  if (isOwner && totalPenjualan > 0) {
    const mb = Number(r.margin_bersih_persen || 0);
    const labelKesehatan = mb >= 20 ? 'Sangat Sehat' : (mb >= 10 ? 'Sehat' : (mb > 0 ? 'Tipis, cek biaya/harga jual' : 'Rugi, evaluasi biaya & HPP'));
    dashBullets.push(`Laba bersih riil mencapai <strong>${formatRupiah(r.laba_bersih_riil || 0)}</strong> (margin bersih <strong>${mb}%</strong> — ${labelKesehatan}).`);
  }
  if (produkTerlaris.length > 0 && totalPenjualan > 0) {
    const top1 = produkTerlaris[0];
    const topShare = Math.round((Number(top1.total_omset || 0) / totalPenjualan) * 100);
    dashBullets.push(`Produk terlaris: <strong>${escapeHtml(top1.nama)}</strong> menyumbang <strong>${topShare}%</strong> dari omset (${formatRupiah(top1.total_omset)}).`);
  }
  if (totalPenjualan > 0 && metodeDominan && metodeDominan.val > 0) {
    dashBullets.push(`Pembayaran didominasi <strong>${escapeHtml(metodeDominan.nama)} (${persenDominan}%)</strong>${persenTempo > 0 ? `, sedangkan porsi Tempo <strong>${persenTempo}%</strong>` : ''}.`);
  }
  if (totalStokKritis > 0 || Number(r.total_piutang_aktif || 0) > 0) {
    const peringatan = [];
    if (totalStokKritis > 0) peringatan.push(`<strong>${formatAngka(totalStokKritis)} item</strong> stok menipis/habis`);
    if (Number(r.total_piutang_aktif || 0) > 0) peringatan.push(`piutang aktif <strong>${formatRupiah(r.total_piutang_aktif)}</strong> (${formatAngka(r.count_piutang_aktif || 0)} nota)`);
    dashBullets.push(`Perlu perhatian: ${peringatan.join(' dan ')}.`);
  }

  let dashTone = 'primary';
  let dashBadge = 'Ringkasan Periode';
  if (isOwner && totalPenjualan > 0) {
    const mb = Number(r.margin_bersih_persen || 0);
    if (mb >= 15) { dashTone = 'success'; dashBadge = `Margin ${mb}% • Sehat`; }
    else if (mb > 0) { dashTone = 'warning'; dashBadge = `Margin ${mb}% • Cukup`; }
    else { dashTone = 'danger'; dashBadge = `Margin ${mb}% • Waspada`; }
  } else if (totalStokKritis > 0) {
    dashTone = 'warning';
    dashBadge = `${formatAngka(totalStokKritis)} Stok Kritis`;
  }

  const adaAksiPrioritas = totalStokKritis > 0 || Number(r.total_piutang_aktif || 0) > 0 || Number(r.total_hutang_aktif || 0) > 0;
  const aksiPrioritasHtml = adaAksiPrioritas ? `
    <div class="card card-body no-print" style="padding: var(--sp-3); background: var(--surface-2); border: 1px solid var(--border);">
      <div class="row-between" style="gap: var(--sp-2); flex-wrap: wrap; align-items: center;">
        <div class="fw-semibold text-xs" style="display: inline-flex; align-items: center; gap: 6px; color: var(--text);">
          <span style="color: var(--primary);">${ICONS.zap}</span>
          <span>Tindakan Cepat Hari Ini</span>
        </div>
        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
          ${Number(r.total_piutang_aktif || 0) > 0 ? `
            <a href="#/hutang-piutang" class="btn btn-xs btn-secondary" style="text-decoration: none; display: inline-flex; align-items: center; gap: 5px;">
              ${ICONS.messageCircle}
              <span>Tagih Piutang WA (${formatAngka(r.count_piutang_aktif || 0)} nota)</span>
            </a>
          ` : ''}
          ${Number(r.total_hutang_aktif || 0) > 0 ? `
            <a href="#/hutang-piutang" class="btn btn-xs btn-secondary" style="text-decoration: none; display: inline-flex; align-items: center; gap: 5px;">
              ${ICONS.wallet}
              <span>Hutang Supplier (${formatRupiah(r.total_hutang_aktif)})</span>
            </a>
          ` : ''}
          ${totalStokKritis > 0 ? `
            <button type="button" class="btn btn-xs btn-primary btn-open-asisten-restock" style="display: inline-flex; align-items: center; gap: 5px;">
              ${ICONS.truck}
              <span>Asisten Restock (${formatAngka(totalStokKritis)} item)</span>
            </button>
          ` : ''}
        </div>
      </div>
    </div>
  ` : '';

  const insightDashboardHtml = renderInsightBox({
    title: 'Analisis Cepat Performa Toko',
    badge: dashBadge,
    badgeTone: dashTone,
    bullets: dashBullets
  }) + aksiPrioritasHtml;

  container.innerHTML = `
    <div class="stack" style="gap: var(--sp-3);">
      <!-- Kartu Ringkasan Metrik Utama (Simetris Tanpa Kartu Yatim) -->
      <div class="dash-kpi-grid">
        ${isOwner ? `
          <div class="stat-card-pro dash-kpi-hero">
            <div class="dash-hero-inner">
              <div>
                <div class="stat-card-title" style="margin-bottom: 4px;">Laba Bersih Riil Toko</div>
                <div class="stat-card-value tabular" style="color: ${(r.laba_bersih_riil || 0) >= 0 ? 'var(--primary)' : 'var(--danger)'};">${formatRupiah(r.laba_bersih_riil || 0)}</div>
              </div>
              <div class="stack" style="align-items: flex-end; gap: 4px;">
                <span class="badge badge-primary">Margin Bersih ${r.margin_bersih_persen || 0}%</span>
                <span class="text-xs text-muted">${Number(r.total_kerugian_rusak || 0) > 0 ? `Omset − HPP − Biaya − Rusak (${formatRupiah(r.total_kerugian_rusak)})` : 'Omset − HPP − Biaya Operasional'}</span>
              </div>
            </div>
          </div>
        ` : ''}

        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Omset Penjualan</span>
            <div class="stat-card-icon icon-amber">${ICONS.shoppingBag}</div>
          </div>
          <div class="stat-card-value tabular" style="color: var(--primary);">${formatRupiah(r.total_penjualan || 0)}</div>
          <div class="stat-card-desc">${formatAngka(r.total_transaksi || 0)} transaksi • ${formatAngka(r.total_item_terjual || 0)} item${Number(r.total_retur_penjualan || 0) > 0 ? ` • Retur -${formatRupiah(r.total_retur_penjualan)}` : ''}</div>
        </div>

        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Pembelian Stok</span>
            <div class="stat-card-icon icon-blue">${ICONS.truck}</div>
          </div>
          <div class="stat-card-value tabular" style="color: var(--warning-text);">${formatRupiah(r.total_pembelian || 0)}</div>
          <div class="stat-card-desc">${formatAngka(r.total_faktur_beli || 0)} faktur beli</div>
        </div>

        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Piutang Aktif</span>
            <div class="stat-card-icon icon-rose">${ICONS.wallet}</div>
          </div>
          <div class="stat-card-value tabular" style="color: ${r.total_piutang_aktif > 0 ? 'var(--danger)' : 'var(--text-muted)'};">${formatRupiah(r.total_piutang_aktif || 0)}</div>
          <div class="stat-card-desc">${formatAngka(r.count_piutang_aktif || 0)} nota tempo</div>
        </div>

        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Hutang Supplier</span>
            <div class="stat-card-icon icon-rose">${ICONS.clipboard}</div>
          </div>
          <div class="stat-card-value tabular" style="color: ${r.total_hutang_aktif > 0 ? 'var(--danger)' : 'var(--text-muted)'};">${formatRupiah(r.total_hutang_aktif || 0)}</div>
          <div class="stat-card-desc">${formatAngka(r.count_hutang_aktif || 0)} tagihan berjalan</div>
        </div>

        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Biaya Operasional</span>
            <div class="stat-card-icon icon-rose">${ICONS.arrowUpRight}</div>
          </div>
          <div class="stat-card-value tabular" style="color: var(--danger);">${formatRupiah(r.total_biaya_operasional || 0)}</div>
          <div class="stat-card-desc">Beban kas toko</div>
        </div>

        ${isOwner ? `
          <div class="stat-card-pro">
            <div class="stat-card-header">
              <span class="stat-card-title">Nilai Aset Stok</span>
              <div class="stat-card-icon icon-emerald">${ICONS.box}</div>
            </div>
            <div class="stat-card-value tabular" style="color: var(--success-text);">${formatRupiah(r.total_nilai_aset_stok || 0)}</div>
            <div class="stat-card-desc">Modal berjalan (HPP)</div>
          </div>
        ` : `
          <div class="stat-card-pro">
            <div class="stat-card-header">
              <span class="stat-card-title">Stok Perlu Restok</span>
              <div class="stat-card-icon icon-amber">${ICONS.alertTriangle}</div>
            </div>
            <div class="stat-card-value tabular" style="color: ${totalStokKritis > 0 ? 'var(--danger)' : 'var(--success-text)'};">${formatAngka(totalStokKritis)} Item</div>
            <div class="stat-card-desc">${totalStokKritis > 0 ? 'Di bawah batas minimum' : 'Semua stok aman'}</div>
          </div>
        `}
      </div>

      <!-- Analisa Cerdas Otomatis -->
      ${insightDashboardHtml}

      <!-- Grafik Tren Harian -->
      <div class="card">
        <div class="card-header" style="justify-content: space-between; align-items: center; flex-wrap: wrap; gap: var(--sp-2);">
          <h3 class="card-title">${ICONS.chart} Tren Harian Penjualan & Pembelian</h3>
          <div class="cluster" style="font-size: var(--fs-xs); gap: var(--sp-3);">
            <span style="display: inline-flex; align-items: center; gap: 5px;">
              <span style="width: 10px; height: 10px; background: var(--primary); display: inline-block; border-radius: 2px;"></span> Penjualan
            </span>
            <span style="display: inline-flex; align-items: center; gap: 5px;">
              <span style="width: 10px; height: 10px; background: var(--warning); display: inline-block; border-radius: 2px;"></span> Pembelian
            </span>
          </div>
        </div>
        <div class="card-body" style="padding: var(--sp-3) var(--sp-4);">
          ${svgChartHtml}
        </div>
      </div>

      <!-- Grid 2 Kolom: Produk Terlaris & Pelanggan Terbaik (Compact Native Ranking List) -->
      <div class="card-grid" style="grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));">
        <!-- Produk Terlaris -->
        <div class="card" id="card-dash-terlaris">
          <div class="card-header" style="justify-content: space-between; align-items: center;">
            <h3 class="card-title">${ICONS.award} Produk Paling Laris</h3>
            <span class="badge badge-info badge-sm">Top ${produkTerlaris.length}</span>
          </div>
          <div class="dash-list">
            ${produkTerlaris.length === 0 ? `
              <div class="text-xs text-muted text-center" style="padding: var(--sp-5);">Belum ada penjualan di periode ini</div>
            ` : produkTerlaris.map((p, idx) => {
    const barPct = Math.max(6, Math.round((Number(p.total_omset || 0) / maxOmsetTerlaris) * 100));
    return `
              <div class="dash-row ${idx >= MAX_RINGKAS ? 'is-hidden-extra' : ''}">
                <div class="dash-rank ${idx < 3 ? `rank-${idx + 1}` : ''}">${idx + 1}</div>
                <div class="dash-row-main">
                  <div class="dash-row-title" title="${escapeHtml(p.nama)}">${escapeHtml(p.nama)}</div>
                  <div class="dash-row-sub">Terjual <b>${formatAngka(p.qty_terjual)} ${escapeHtml(p.satuan || '')}</b></div>
                  <div class="dash-mini-bar"><div class="dash-mini-bar-fill" style="width: ${barPct}%;"></div></div>
                </div>
                <div class="dash-row-right">
                  <div class="dash-row-val" style="color: var(--primary);">${formatRupiah(p.total_omset)}</div>
                </div>
              </div>
            `;
  }).join('')}
          </div>
          ${produkTerlaris.length > MAX_RINGKAS ? `
            <div class="dash-list-footer">
              <button type="button" class="btn btn-ghost btn-xs btn-toggle-dash-list" data-target="#card-dash-terlaris" data-total="${produkTerlaris.length}">
                Lihat Semua (${produkTerlaris.length} Produk)
              </button>
            </div>
          ` : ''}
        </div>

        <!-- Pelanggan Terbaik -->
        <div class="card" id="card-dash-pelanggan">
          <div class="card-header" style="justify-content: space-between; align-items: center;">
            <h3 class="card-title">${ICONS.users} Pelanggan Terbesar</h3>
            <span class="badge badge-primary badge-sm">Top ${pelangganTerbaik.length}</span>
          </div>
          <div class="dash-list">
            ${pelangganTerbaik.length === 0 ? `
              <div class="text-xs text-muted text-center" style="padding: var(--sp-5);">Belum ada transaksi member di periode ini</div>
            ` : pelangganTerbaik.map((m, idx) => `
              <div class="dash-row ${idx >= MAX_RINGKAS ? 'is-hidden-extra' : ''}">
                <div class="dash-rank ${idx < 3 ? `rank-${idx + 1}` : ''}">${idx + 1}</div>
                <div class="dash-row-main">
                  <div class="dash-row-title" title="${escapeHtml(m.nama)}">${escapeHtml(m.nama)}</div>
                  <div class="dash-row-sub">
                    <span class="badge badge-sm ${m.tipe === 'member' ? 'badge-primary' : 'badge-info'}">${escapeHtml(m.level || m.tipe)}</span>
                    <span>${formatAngka(m.total_transaksi)}x belanja</span>
                  </div>
                </div>
                <div class="dash-row-right">
                  <div class="dash-row-val" style="color: var(--success-text);">${formatRupiah(m.total_belanja)}</div>
                </div>
              </div>
            `).join('')}
          </div>
          ${pelangganTerbaik.length > MAX_RINGKAS ? `
            <div class="dash-list-footer">
              <button type="button" class="btn btn-ghost btn-xs btn-toggle-dash-list" data-target="#card-dash-pelanggan" data-total="${pelangganTerbaik.length}">
                Lihat Semua (${pelangganTerbaik.length} Pelanggan)
              </button>
            </div>
          ` : ''}
        </div>
      </div>

      <!-- Grid 2 Kolom: Metode Pembayaran & Stok Kritis (Ringkas + Lihat Semua) -->
      <div class="card-grid" style="grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));">
        <!-- Breakdown Metode Pembayaran -->
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${ICONS.wallet} Komposisi Metode Pembayaran</h3>
          </div>
          <div class="card-body">
            ${buatKomposisiMetodeBayar(data.metode_bayar || {}, r.total_penjualan || 1)}
          </div>
        </div>

        <!-- Stok Kritis & Kosong -->
        <div class="card" id="card-dash-stok-kritis">
          <div class="card-header" style="justify-content: space-between; align-items: center; gap: var(--sp-2);">
            <h3 class="card-title">${ICONS.alertTriangle} Stok Menipis / Habis <span class="badge ${totalStokKritis > 0 ? 'badge-danger' : 'badge-success'} badge-sm">${formatAngka(totalStokKritis)}</span></h3>
            <button type="button" class="btn btn-xs btn-primary no-print btn-open-asisten-restock" style="display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0;">${ICONS.truck}<span>PO Restock</span></button>
          </div>
          <div class="dash-list">
            ${stokKritis.length === 0 ? `
              <div class="text-xs text-center" style="color: var(--success-text); padding: var(--sp-5); display: flex; align-items: center; justify-content: center; gap: 6px;">
                <span class="icon-fit" style="width: 16px; height: 16px;">${ICONS.checkCircle}</span>
                <span>Semua stok barang dalam batas aman</span>
              </div>
            ` : stokKritis.map((s, idx) => `
              <div class="dash-row ${idx >= MAX_RINGKAS ? 'is-hidden-extra' : ''}">
                <div class="dash-row-main">
                  <div class="dash-row-title" title="${escapeHtml(s.nama)}">${escapeHtml(s.nama)}</div>
                  <div class="dash-row-sub">
                    <span class="mono">${escapeHtml(s.sku || '-')}</span>
                    <span>• Min ${formatAngka(s.stok_min)} ${escapeHtml(s.satuan)}</span>
                  </div>
                </div>
                <div class="dash-row-right">
                  <div class="dash-row-val" style="color: ${s.stok <= 0 ? 'var(--danger)' : 'var(--warning-text)'};">${formatAngka(s.stok)} ${escapeHtml(s.satuan)}</div>
                  <span class="badge badge-sm ${s.status === 'habis' ? 'badge-danger' : 'badge-warning'}">${s.status === 'habis' ? 'HABIS' : 'KRITIS'}</span>
                </div>
              </div>
            `).join('')}
          </div>
          ${(stokKritis.length > MAX_RINGKAS || totalStokKritis > stokKritis.length) ? `
            <div class="dash-list-footer" style="display: flex; justify-content: center; gap: var(--sp-2); flex-wrap: wrap;">
              ${stokKritis.length > MAX_RINGKAS ? `
                <button type="button" class="btn btn-ghost btn-xs btn-toggle-dash-list" data-target="#card-dash-stok-kritis" data-label-expand="${totalStokKritis > stokKritis.length ? `Lihat ${stokKritis.length} Teratas` : `Lihat Semua (${stokKritis.length} Item)`}">
                  ${totalStokKritis > stokKritis.length ? `Lihat ${stokKritis.length} Teratas` : `Lihat Semua (${stokKritis.length} Item)`}
                </button>
              ` : ''}
              ${totalStokKritis > stokKritis.length ? `
                <button type="button" class="btn btn-secondary btn-xs btn-open-asisten-restock">
                  Buka Semua (${formatAngka(totalStokKritis)} Item)
                </button>
              ` : ''}
            </div>
          ` : ''}
        </div>
      </div>
    </div>
  `;

  // Tombol Asisten Restock & PO WhatsApp Supplier
  container.querySelectorAll('.btn-open-asisten-restock').forEach((btn) => {
    btn.addEventListener('click', () => bukaModalAsistenRestock());
  });

  // Toggle "Lihat Semua / Ringkas" pada daftar dashboard
  container.querySelectorAll('.btn-toggle-dash-list').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cardSel = btn.getAttribute('data-target');
      const total = btn.getAttribute('data-total') || '';
      const labelExpand = btn.getAttribute('data-label-expand') || `Lihat Semua (${total})`;
      const card = container.querySelector(cardSel);
      if (!card) return;
      const expanded = btn.getAttribute('data-expanded') === 'true';
      card.querySelectorAll('.dash-row').forEach((row, idx) => {
        if (idx >= MAX_RINGKAS) {
          row.classList.toggle('is-hidden-extra', expanded);
        }
      });
      btn.setAttribute('data-expanded', expanded ? 'false' : 'true');
      btn.textContent = expanded ? labelExpand : 'Tampilkan Ringkas';
    });
  });
}

/** Generator Grafik SVG Tren Harian Murni Ringan */
function buatSvgTrenChart(tren, isOwner) {
  if (!tren || tren.length === 0) {
    return `<div style="text-align: center; padding: var(--sp-6); color: var(--text-muted); font-size: var(--fs-sm);">Belum ada data transaksi harian dalam rentang tanggal ini.</div>`;
  }

  const h = 200;
  const w = Math.max(320, tren.length * 42);
  const paddingBawah = 30;
  const paddingTop = 20;
  const paddingKiri = 48;
  const chartHeight = h - paddingBawah - paddingTop;
  const chartWidth = w - paddingKiri - 16;

  let maxVal = 0;
  tren.forEach((t) => {
    maxVal = Math.max(maxVal, t.penjualan || 0, t.pembelian || 0);
  });
  if (maxVal === 0) maxVal = 1000000;

  const stepX = chartWidth / Math.max(1, tren.length);
  const barWidth = Math.max(4, Math.min(14, stepX * 0.35));

  let barsHtml = '';
  let labelsHtml = '';

  // Garis horizontal pembagi (Grid lines)
  let gridHtml = '';
  for (let i = 0; i <= 4; i++) {
    const yVal = maxVal * (i / 4);
    const yPos = paddingTop + chartHeight - (chartHeight * (i / 4));
    gridHtml += `
      <line x1="${paddingKiri}" y1="${yPos}" x2="${w - 20}" y2="${yPos}" stroke="var(--border)" stroke-dasharray="3,3" stroke-width="1" />
      <text x="${paddingKiri - 8}" y="${yPos + 4}" font-size="10" fill="var(--text-muted)" text-anchor="end">${singkatNominal(yVal)}</text>
    `;
  }

  tren.forEach((t, i) => {
    const x = paddingKiri + (i * stepX) + (stepX / 2);
    const jY = chartHeight * ((t.penjualan || 0) / maxVal);
    const bY = chartHeight * ((t.pembelian || 0) / maxVal);

    // Bar Penjualan (Biru/Primer)
    barsHtml += `
      <rect x="${x - barWidth - 1}" y="${paddingTop + chartHeight - jY}" width="${barWidth}" height="${Math.max(1, jY)}" rx="2" fill="var(--primary)" opacity="0.9">
        <title>Tanggal ${t.tanggal}: Penjualan ${formatRupiah(t.penjualan || 0)} (${t.transaksi || 0} nota)</title>
      </rect>
    `;

    // Bar Pembelian (Kuning/Peringatan)
    barsHtml += `
      <rect x="${x + 1}" y="${paddingTop + chartHeight - bY}" width="${barWidth}" height="${Math.max(1, bY)}" rx="2" fill="var(--warning)" opacity="0.9">
        <title>Tanggal ${t.tanggal}: Pembelian ${formatRupiah(t.pembelian || 0)}</title>
      </rect>
    `;

    // Label Tanggal (Hanya tampilkan secukupnya agar tidak tumpang tindih)
    if (tren.length <= 15 || i % Math.ceil(tren.length / 10) === 0) {
      const labelTgl = t.tanggal ? t.tanggal.substring(5) : '';
      labelsHtml += `
        <text x="${x}" y="${h - 8}" font-size="10" fill="var(--text-muted)" text-anchor="middle">${labelTgl}</text>
      `;
    }
  });

  return `
    <div style="width: 100%; overflow-x: auto;">
      <svg class="chart-svg" viewBox="0 0 ${w} ${h}" style="width: 100%; ${tren.length > 8 ? `min-width: ${w}px;` : ''} height: ${h}px; display: block; font-family: inherit;">
        ${gridHtml}
        ${barsHtml}
        ${labelsHtml}
      </svg>
    </div>
  `;
}

function singkatNominal(n) {
  if (n >= 1000000000) return (n / 1000000000).toFixed(1) + 'M';
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'jt';
  if (n >= 1000) return (n / 1000).toFixed(0) + 'rb';
  return String(Math.round(n));
}

function buatKomposisiMetodeBayar(metodeMap, totalOmset) {
  const list = [
    { key: 'tunai', nama: 'Tunai (Kas Kasir)', warna: 'var(--success)' },
    { key: 'transfer', nama: 'Transfer Bank', warna: 'var(--primary)' },
    { key: 'qris', nama: 'QRIS', warna: 'var(--info)' },
    { key: 'deposit', nama: 'Saldo Titipan', warna: 'var(--warning)' },
    { key: 'tempo', nama: 'Tempo / Kredit', warna: 'var(--danger)' }
  ];

  const items = list.map((m) => {
    const item = metodeMap[m.key] || { total: 0, count: 0 };
    return {
      label: m.nama,
      value: Number(item.total || 0),
      color: m.warna,
      sub: `${formatAngka(item.count || 0)} transaksi`
    };
  });

  return renderDonutChart({
    items,
    centerLabel: 'Total Bayar',
    centerValue: singkatNominalChart(totalOmset > 1 ? totalOmset : items.reduce((a, b) => a + b.value, 0)),
    emptyText: 'Belum ada pembayaran tercatat pada periode ini'
  });
}

function formatLabelStatusBayar(st) {
  const s = String(st || '').toLowerCase();
  if (s === 'lunas') return 'Lunas';
  if (s === 'belum_lunas') return 'Belum Lunas';
  if (s === 'sebagian') return 'Sebagian';
  if (s === 'hutang') return 'Hutang';
  if (s === 'tempo') return 'Tempo';
  return st || '-';
}

function formatLabelMetodeBayar(m) {
  const s = String(m || '').toLowerCase();
  if (s === 'tunai') return 'Tunai';
  if (s === 'transfer') return 'Transfer';
  if (s === 'qris') return 'QRIS';
  if (s === 'deposit') return 'Saldo Titipan';
  if (s === 'tempo') return 'Tempo';
  if (s === 'kombinasi' || s === 'campuran') return 'Kombinasi';
  return m || '-';
}

/* ========================================================================== */
/* 2. RENDER TAB: LAPORAN PENJUALAN                                           */
/* ========================================================================== */
function renderTabPenjualan(container, data) {
  const user = store.get('user');
  const role = user?.role;
  const isOwner = role === 'owner';
  const isAdmin = role === 'admin';
  const canVoid = isOwner || isAdmin;
  const r = data.ringkasan || {};
  const items = data.items || [];

  // Agregasi visual Penjualan: Diagram Donat Status Nota & Grafik Performa per Kasir
  const statusMapJual = {
    lunas: { label: 'Lunas', value: 0, count: 0, color: 'var(--success)' },
    sebagian: { label: 'Sebagian / Cicil', value: 0, count: 0, color: 'var(--warning)' },
    belum_lunas: { label: 'Tempo / Belum Lunas', value: 0, count: 0, color: 'var(--danger)' },
    void_retur: { label: 'Void / Retur Penuh', value: 0, count: 0, color: 'var(--slate-500)' }
  };
  const kasirMap = new Map();

  items.forEach((j) => {
    const nom = Math.max(0, Number(j.total || 0));
    const isVoid = j.status === 'void' || j.status_retur === 'penuh';
    if (isVoid) {
      statusMapJual.void_retur.value += nom;
      statusMapJual.void_retur.count++;
      return;
    }
    const st = String(j.status_bayar || 'lunas').toLowerCase();
    if (st === 'sebagian') {
      statusMapJual.sebagian.value += nom;
      statusMapJual.sebagian.count++;
    } else if (st === 'belum_lunas' || st === 'hutang') {
      statusMapJual.belum_lunas.value += nom;
      statusMapJual.belum_lunas.count++;
    } else {
      statusMapJual.lunas.value += nom;
      statusMapJual.lunas.count++;
    }

    const namaKasir = String(j.kasir_nama || 'Kasir').trim() || 'Kasir';
    const curK = kasirMap.get(namaKasir) || { label: namaKasir, value: 0, count: 0 };
    curK.value += Math.max(0, nom - Number(j.total_retur || 0));
    curK.count++;
    kasirMap.set(namaKasir, curK);
  });

  const donutStatusJualHtml = renderDonutChart({
    items: Object.values(statusMapJual).map((x) => ({
      label: x.label,
      value: x.value,
      color: x.color,
      sub: `${formatAngka(x.count)} nota`
    })),
    centerLabel: 'Total Nota',
    centerValue: `${formatAngka(items.length)} nota`,
    emptyText: 'Belum ada nota penjualan sesuai filter'
  });

  const barKasirHtml = renderHorizontalBars({
    items: Array.from(kasirMap.values())
      .sort((a, b) => b.value - a.value)
      .map((k, idx) => ({
        label: k.label,
        value: k.value,
        sub: `(${formatAngka(k.count)} nota)`,
        color: CHART_PALETTE[idx % CHART_PALETTE.length]
      })),
    emptyText: 'Belum ada transaksi aktif untuk dibandingkan antar kasir',
    maxItems: 6
  });

  container.innerHTML = `
    <div class="stack" style="gap: var(--sp-4);">
      <!-- Kartu Ringkasan Penjualan -->
      <div class="card-grid" style="grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));">
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Total Omset Bersih</span>
            <div class="stat-card-icon icon-emerald">${ICONS.shoppingBag}</div>
          </div>
          <div class="stat-card-value" style="color: var(--primary);">${formatRupiah(r.total_omset || 0)}</div>
          <div class="stat-card-desc" style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
            <span class="badge badge-primary">${formatAngka(r.total_transaksi || 0)} Transaksi Aktif</span>
            ${(r.total_retur || 0) > 0 ? `<span class="badge badge-warning">Retur -${formatRupiah(r.total_retur)}</span>` : ''}
            ${(r.total_void || 0) > 0 ? `<span class="badge badge-danger">${formatAngka(r.total_void)} Batal</span>` : ''}
          </div>
        </div>
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Total Diskon Diberikan</span>
            <div class="stat-card-icon icon-amber">${ICONS.tag}</div>
          </div>
          <div class="stat-card-value" style="color: var(--warning);">${formatRupiah(r.total_diskon || 0)}</div>
          <div class="stat-card-desc">Potongan item &amp; nota aktif</div>
        </div>
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Total Pajak / PPN</span>
            <div class="stat-card-icon icon-blue">${ICONS.clipboard}</div>
          </div>
          <div class="stat-card-value" style="color: var(--info);">${formatRupiah(r.total_pajak || 0)}</div>
          <div class="stat-card-desc">Akumulasi PPN periode terpilih</div>
        </div>
        ${isOwner ? `
          <div class="stat-card-pro">
            <div class="stat-card-header">
              <span class="stat-card-title">Total Laba Penjualan</span>
              <div class="stat-card-icon icon-emerald">${ICONS.award}</div>
            </div>
            <div class="stat-card-value" style="color: var(--success);">${formatRupiah(r.total_laba || 0)}</div>
            <div class="stat-card-desc">Laba kotor transaksi aktif</div>
          </div>
        ` : ''}
      </div>

      <!-- Visualisasi Analisa Penjualan (Donut Status + Performa Kasir) -->
      <div class="card-grid" style="grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${ICONS.chart} Komposisi Status Pembayaran Nota</h3>
          </div>
          <div class="card-body">${donutStatusJualHtml}</div>
        </div>
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${ICONS.users} Kontribusi Penjualan per Kasir</h3>
          </div>
          <div class="card-body">${barKasirHtml}</div>
        </div>
      </div>

      <!-- Tabel Transaksi Penjualan -->
      <div class="card">
        <div class="card-header" style="justify-content: space-between; align-items: center; flex-wrap: wrap; gap: var(--sp-2);">
          <h3 class="card-title">${ICONS.shoppingBag} Daftar Nota Penjualan (${items.length} data)</h3>
          <div class="lap-subfilter-bar no-print">
            <select id="sel-filter-bayar-jual" class="input input-sm">
              <option value="">Semua Status</option>
              <option value="aktif_bersih" ${stateLaporan.filterPenjualan.status_bayar === 'aktif_bersih' ? 'selected' : ''}>Aktif (Tanpa Void/Retur Penuh)</option>
              <option value="lunas" ${stateLaporan.filterPenjualan.status_bayar === 'lunas' ? 'selected' : ''}>Lunas</option>
              <option value="belum_lunas" ${stateLaporan.filterPenjualan.status_bayar === 'belum_lunas' ? 'selected' : ''}>Belum Lunas (Tempo)</option>
              <option value="sebagian" ${stateLaporan.filterPenjualan.status_bayar === 'sebagian' ? 'selected' : ''}>Sebagian</option>
              <option value="diretur" ${stateLaporan.filterPenjualan.status_bayar === 'diretur' ? 'selected' : ''}>Pernah Diretur</option>
            </select>
            <select id="sel-filter-metode-jual" class="input input-sm">
              <option value="">Semua Metode</option>
              <option value="tunai" ${stateLaporan.filterPenjualan.metode_bayar === 'tunai' ? 'selected' : ''}>Tunai</option>
              <option value="transfer" ${stateLaporan.filterPenjualan.metode_bayar === 'transfer' ? 'selected' : ''}>Transfer</option>
              <option value="qris" ${stateLaporan.filterPenjualan.metode_bayar === 'qris' ? 'selected' : ''}>QRIS</option>
              <option value="deposit" ${stateLaporan.filterPenjualan.metode_bayar === 'deposit' ? 'selected' : ''}>Saldo Titipan</option>
              <option value="tempo" ${stateLaporan.filterPenjualan.metode_bayar === 'tempo' ? 'selected' : ''}>Tempo</option>
              <option value="kombinasi" ${stateLaporan.filterPenjualan.metode_bayar === 'kombinasi' ? 'selected' : ''}>Kombinasi</option>
            </select>
          </div>
        </div>

        <div class="card-body" style="padding: 0;">
          <div class="table-wrap">
            <table class="table table-card-2col">
              <thead>
                <tr>
                  <th>No Nota</th>
                  <th>Tanggal</th>
                  <th>Kasir</th>
                  <th>Pelanggan</th>
                  <th>Metode</th>
                  <th>Status</th>
                  <th style="text-align: right;">Total Transaksi</th>
                  ${isOwner ? `<th style="text-align: right;">Laba Kotor</th>` : ''}
                  <th class="no-print" style="text-align: center; width: ${canVoid ? '160px' : '100px'};">Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${items.length === 0 ? `
                  <tr><td colspan="${isOwner ? (canVoid ? 9 : 9) : (canVoid ? 8 : 8)}" style="text-align: center; color: var(--text-muted); padding: var(--sp-6);">Tidak ada data penjualan sesuai filter</td></tr>
                ` : items.map((j) => {
    const isVoided = j.status === 'void';
    const isReturPenuh = !isVoided && j.status_retur === 'penuh';
    const isReturSebagian = !isVoided && j.status_retur === 'sebagian';
    const adaRetur = isReturPenuh || isReturSebagian;
    const noReturStr = Array.isArray(j.daftar_no_retur) && j.daftar_no_retur.length ? j.daftar_no_retur.join(', ') : '';
    const totalBersih = j.total_bersih !== undefined ? j.total_bersih : j.total;
    return `
                  <tr style="${isVoided || isReturPenuh ? 'opacity: 0.7; background: var(--bg-surface-variant);' : ''}">
                    <td data-label="No Nota">
                      <div class="cell-stack" style="gap: 2px;">
                        <span style="font-family: var(--font-mono); font-weight: var(--fw-bold); white-space: nowrap; ${isVoided || isReturPenuh ? 'text-decoration: line-through;' : ''}">${escapeHtml(j.no_nota)}</span>
                        ${noReturStr ? `<span class="text-2xs font-mono text-warning">Retur: ${escapeHtml(noReturStr)}</span>` : ''}
                      </div>
                    </td>
                    <td style="font-size: var(--fs-xs); color: var(--text-muted); white-space: nowrap;" data-label="Tanggal">${formatTanggal(j.tanggal)}</td>
                    <td data-label="Kasir">${escapeHtml(j.kasir_nama || 'Kasir')}</td>
                    <td data-label="Pelanggan">${escapeHtml(j.pelanggan_nama || 'Umum')}</td>
                    <td data-label="Metode"><span class="badge badge-info">${escapeHtml(formatLabelMetodeBayar(j.metode_bayar || 'tunai'))}</span></td>
                    <td data-label="Status">
                      <div class="cell-stack" style="gap: 3px; align-items: flex-start;">
                        ${isVoided ? `
                          <span class="badge badge-danger" title="Transaksi Dibatalkan / Void">Dibatalkan</span>
                        ` : (isReturPenuh ? `
                          <span class="badge badge-warning" title="Seluruh nilai nota telah diretur">Diretur Penuh</span>
                        ` : `
                          <span class="badge ${j.status_bayar === 'lunas' ? 'badge-success' : (j.status_bayar === 'tempo' || j.status_bayar === 'belum_lunas' ? 'badge-danger' : 'badge-warning')}">
                            ${escapeHtml(formatLabelStatusBayar(j.status_bayar || 'lunas'))}
                          </span>
                          ${isReturSebagian ? `<span class="badge badge-warning badge-xs">Diretur Sebagian</span>` : ''}
                        `)}
                      </div>
                    </td>
                    <td class="tabular" style="text-align: right; white-space: nowrap; font-weight: var(--fw-bold);" data-label="Total Transaksi">
                      ${isVoided ? `
                        <span style="text-decoration: line-through; color: var(--text-muted);">${formatRupiah(j.total)}</span>
                      ` : (adaRetur ? `
                        <div class="cell-stack" style="align-items: flex-end; gap: 1px;">
                          <span class="text-2xs text-muted" style="text-decoration: line-through; font-weight: var(--fw-normal);">${formatRupiah(j.total)}</span>
                          <span style="color: ${isReturPenuh ? 'var(--text-muted)' : 'var(--text)'};">${formatRupiah(totalBersih)}</span>
                          <span class="text-2xs text-danger" style="font-weight: var(--fw-normal);">Retur -${formatRupiah(j.total_retur || 0)}</span>
                        </div>
                      ` : formatRupiah(j.total))}
                    </td>
                    ${isOwner ? `
                      <td class="tabular" style="text-align: right; white-space: nowrap; font-weight: var(--fw-semibold); color: ${isVoided || isReturPenuh ? 'var(--text-muted)' : 'var(--success)'};" data-label="Laba Kotor">
                        ${isVoided ? '-' : formatRupiah(j.laba_kotor || 0)}
                      </td>
                    ` : ''}
                    <td class="no-print" style="text-align: right;" data-label="Aksi">
                      <div class="table-actions">
                        <button type="button" class="btn btn-sm btn-primary btn-cetak-nota" data-id="${j.id}" title="Cetak Struk Penjualan">
                          ${ICONS.printer}
                          <span>Cetak</span>
                        </button>
                        <button type="button" class="btn btn-sm btn-secondary btn-detail-nota" data-id="${j.id}" title="Lihat Rincian Item">
                          ${ICONS.eye}
                          <span>Rincian</span>
                        </button>
                        ${canVoid && !isVoided && !adaRetur ? `
                          <button type="button" class="btn btn-sm btn-outline-danger btn-void-nota" data-id="${j.id}" data-nonota="${escapeHtml(j.no_nota)}" data-total="${formatRupiah(j.total)}" title="Batalkan Transaksi">
                            ${ICONS.trash}
                            <span>Batalkan</span>
                          </button>
                        ` : ''}
                      </div>
                    </td>
                  </tr>
                `}).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;

  // Filter change listener
  const selBayar = $('#sel-filter-bayar-jual', container);
  const selMetode = $('#sel-filter-metode-jual', container);
  if (selBayar) {
    selBayar.addEventListener('change', () => {
      stateLaporan.filterPenjualan.status_bayar = selBayar.value;
      muatDataTabAktif(container.closest('#modul-laporan-root'));
    });
  }
  if (selMetode) {
    selMetode.addEventListener('change', () => {
      stateLaporan.filterPenjualan.metode_bayar = selMetode.value;
      muatDataTabAktif(container.closest('#modul-laporan-root'));
    });
  }

  // Tombol Cetak Struk Nota Langsung
  $$('.btn-cetak-nota', container).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      btn.disabled = true;
      try {
        const res = await kirimRequest('penjualan.detail', { id });
        if (!res || !res.ok) {
          showToast(res ? (res.error || res.message) : 'Gagal mengambil detail nota', 'error');
          return;
        }
        bukaModalPilihanCetakPenjualan(res.data);
      } catch (err) {
        showToast('Gagal memuat detail nota: ' + err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });
  });

  // Tombol Rincian Nota Modal
  $$('.btn-detail-nota', container).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      bukaModalDetailNota(id, () => {
        muatDataTabAktif(container.closest('#modul-laporan-root'));
      });
    });
  });

  // Tombol Batalkan / Hapus Nota (Khusus Owner & Admin)
  if (canVoid) {
    $$('.btn-void-nota', container).forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const noNota = btn.getAttribute('data-nonota');
        const total = btn.getAttribute('data-total');
        konfirmasiVoidNota(id, noNota, total, () => {
          muatDataTabAktif(container.closest('#modul-laporan-root'));
        });
      });
    });
  }

  pasangPaginasiTabelLaporan(container, { perPage: 20, label: 'transaksi penjualan', key: 'penjualan' });
}

/**
 * Modal Konfirmasi & Eksekusi Pembatalan Nota (Void)
 * Fitur Khusus: Hanya Owner dan Admin yang memiliki otorisasi
 */
function konfirmasiVoidNota(penjualanId, noNota, totalFormatted, onSelesai) {
  const user = store.get('user');
  const role = user?.role;
  const isOwner = role === 'owner';
  const isAdmin = role === 'admin';

  if (!isOwner && !isAdmin) {
    showToast('Akses ditolak: Hanya Pemilik (Owner) dan Admin yang dapat membatalkan pesanan.', 'error');
    return;
  }

  const roleLabel = isOwner ? 'Pemilik Toko (Owner)' : 'Administrator';

  const modalBody = `
    <div class="stack" style="gap: var(--sp-3);">
      <div class="alert alert-danger" style="display: flex; gap: var(--sp-2); align-items: flex-start;">
        <span style="flex-shrink: 0; margin-top: 2px;">${ICONS.alertTriangle}</span>
        <div style="font-size: var(--fs-sm);">
          <strong>Otorisasi Pembatalan Nota (Void)</strong>
          <p style="margin: 4px 0 0 0;">
            Anda masuk sebagai <strong>${roleLabel}</strong>. Membatalkan nota <strong>${escapeHtml(noNota)}</strong> (${totalFormatted}) akan:
          </p>
          <ul style="margin: 6px 0 0 var(--sp-4); padding: 0; line-height: 1.5;">
            <li>Mengembalikan seluruh stok barang pada transaksi ini ke master persediaan otomatis.</li>
            <li>Mencatat riwayat mutasi balik ('void') pada kartu stok untuk audit barang.</li>
            <li>Membatalkan jurnal arus kas masuk terkait transaksi ini.</li>
          </ul>
          ${isAdmin ? `
            <div style="margin-top: 6px; padding: 8px 10px; background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius-sm); font-size: var(--fs-xs); display: flex; align-items: flex-start; gap: 6px;">
              <span class="icon-fit" style="width: 14px; height: 14px; margin-top: 2px;">${ICONS.info}</span>
              <span><strong>Catatan Admin:</strong> Sesuai SOP, Admin hanya dapat membatalkan transaksi hari ini. Untuk transaksi tanggal lampau silakan hubungi Pemilik Toko.</span>
            </div>
          ` : ''}
        </div>
      </div>

      <div class="form-group">
        <label class="label" for="input-alasan-void" style="font-weight: var(--fw-semibold);">
          Alasan Pembatalan (Wajib Diisi): <span style="color: var(--danger);">*</span>
        </label>
        <textarea id="input-alasan-void" class="input" rows="3" placeholder="Contoh: Pembeli keliru memilih varian / salah input kasir / pelanggan membatalkan pembelian" style="resize: vertical; font-size: var(--fs-sm);"></textarea>
        <div style="font-size: var(--fs-xs); color: var(--text-muted); margin-top: 4px;">
          Alasan akan tercatat permanen di riwayat audit pembatalan transaksi.
        </div>
      </div>
    </div>
  `;

  const footerHtml = `
    <div class="cluster" style="justify-content: flex-end; gap: var(--sp-2);">
      <button type="button" class="btn btn-secondary btn-sm btn-batal-void">Batal</button>
      <button type="button" class="btn btn-danger btn-sm btn-submit-void">
        ${ICONS.trash}
        <span>Ya, Batalkan Nota Ini</span>
      </button>
    </div>
  `;

  const modal = showModal({
    title: `Batalkan Nota: ${noNota}`,
    body: modalBody,
    footer: footerHtml,
    size: 'md'
  });

  const btnBatal = modal.el.querySelector('.btn-batal-void');
  if (btnBatal) btnBatal.addEventListener('click', () => modal.close());

  const btnSubmit = modal.el.querySelector('.btn-submit-void');
  if (btnSubmit) {
    btnSubmit.addEventListener('click', async () => {
      const inputAlasan = modal.el.querySelector('#input-alasan-void');
      const alasan = inputAlasan ? inputAlasan.value.trim() : '';

      if (!alasan) {
        showToast('Alasan pembatalan wajib diisi.', 'warning');
        inputAlasan?.focus();
        return;
      }

      btnSubmit.disabled = true;
      btnSubmit.innerHTML = '<span>Memproses...</span>';

      try {
        const res = await kirimRequest('penjualan.void', { id: penjualanId, alasan });
        if (!res || !res.ok) {
          showToast(res ? (res.error || res.message) : 'Gagal membatalkan transaksi', 'error');
          btnSubmit.disabled = false;
          btnSubmit.innerHTML = `${ICONS.trash} <span>Ya, Batalkan Nota Ini</span>`;
          return;
        }

        modal.close();
        haptic.delete();
        showToast(`Nota ${escapeHtml(noNota)} berhasil dibatalkan (void). Stok barang telah dikembalikan!`, 'success', 4000);
        if (typeof onSelesai === 'function') onSelesai();
      } catch (err) {
        showToast(err.message || 'Terjadi kesalahan sistem saat membatalkan transaksi', 'error');
        btnSubmit.disabled = false;
        btnSubmit.innerHTML = `${ICONS.trash} <span>Ya, Batalkan Nota Ini</span>`;
      }
    });
  }
}

/** Modal Detail Nota Penjualan */
async function bukaModalDetailNota(penjualanId, onUpdated) {
  try {
    const res = await kirimRequest('penjualan.detail', { id: penjualanId });
    if (!res || !res.ok) {
      showToast(res ? (res.error || res.message) : 'Gagal mengambil detail nota', 'error');
      return;
    }

    const d = res.data;
    const j = d.penjualan;
    const items = d.items || [];
    const user = store.get('user');
    const role = user?.role;
    const canVoid = role === 'owner' || role === 'admin';
    const isVoided = j.status === 'void';
    const returList = Array.isArray(d.retur_list) ? d.retur_list : [];
    const totalRetur = Number(d.total_retur || 0);
    const totalBersih = d.total_bersih !== undefined ? Number(d.total_bersih) : Number(j.total || 0);
    const statusRetur = d.status_retur || (totalRetur <= 0 ? '' : (Number(j.total || 0) > 0 && totalRetur >= Number(j.total || 0) ? 'penuh' : 'sebagian'));
    const adaRetur = returList.length > 0;

    const modalBody = `
      <div class="stack" style="gap: var(--sp-3);">
        ${isVoided ? `
          <div class="alert alert-danger" style="display: flex; gap: var(--sp-2); align-items: flex-start; margin-bottom: var(--sp-1);">
            <span style="flex-shrink: 0; margin-top: 2px;">${ICONS.alertTriangle}</span>
            <div style="font-size: var(--fs-sm);">
              <strong>TRANSAKSI INI TELAH DIBATALKAN (VOID)</strong>
              ${(j.void_alasan || j.alasan_void) ? `<div style="margin-top: 2px;"><strong>Alasan:</strong> ${escapeHtml(j.void_alasan || j.alasan_void)}</div>` : ''}
              ${j.void_at ? `<div style="font-size: var(--fs-xs); color: var(--text-muted); margin-top: 2px;">Waktu Batal: ${formatTanggal(j.void_at)}</div>` : ''}
            </div>
          </div>
        ` : ''}
        ${adaRetur ? `
          <div class="alert alert-warning" style="display: flex; gap: var(--sp-2); align-items: flex-start; margin-bottom: var(--sp-1);">
            <span style="flex-shrink: 0; margin-top: 2px;">${ICONS.rotateCcw}</span>
            <div style="font-size: var(--fs-sm);">
              <strong>NOTA INI MEMILIKI RIWAYAT RETUR (${d.status_retur === 'penuh' ? 'DIRETUR PENUH' : (d.status_retur === 'sebagian' ? 'DIRETUR SEBAGIAN' : 'MENUNGGU PERSETUJUAN')})</strong>
              <div style="margin-top: 4px; font-size: var(--fs-xs);">
                ${returList.map((rt) => `<div>• <strong class="font-mono">${escapeHtml(rt.no_retur)}</strong> (${escapeHtml(rt.status)}): -${formatRupiah(rt.total)} — ${escapeHtml(rt.alasan || '-')}</div>`).join('')}
              </div>
              <div style="margin-top: 4px; font-size: var(--fs-xs);">Nota tetap disimpan sebagai arsip akuntansi. Nilai bersih setelah retur: <strong>${formatRupiah(totalBersih)}</strong>.</div>
            </div>
          </div>
        ` : ''}

        <div class="cluster" style="justify-content: space-between; border-bottom: 1px solid var(--border); padding-bottom: var(--sp-2);">
          <div>
            <div style="font-weight: var(--fw-bold); font-size: var(--fs-lg); font-family: var(--font-mono); ${isVoided ? 'text-decoration: line-through;' : ''}">${escapeHtml(j.no_nota)}</div>
            <div style="font-size: var(--fs-xs); color: var(--text-muted);">${formatTanggal(j.tanggal)}</div>
          </div>
          <div style="text-align: right;">
            ${isVoided ? `
              <span class="badge badge-danger">Dibatalkan (Void)</span>
            ` : statusRetur === 'penuh' ? `
              <span class="badge badge-warning">Diretur Penuh</span>
            ` : `
              <span class="badge ${j.status_bayar === 'lunas' ? 'badge-success' : (j.status_bayar === 'sebagian' ? 'badge-warning' : 'badge-danger')}">${escapeHtml(formatLabelStatusBayar(j.status_bayar || 'lunas'))}</span>
            `}
          </div>
        </div>

        <div style="font-size: var(--fs-sm); display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: var(--sp-2);">
          <div>Kasir: <strong>${escapeHtml(d.kasir?.nama || d.kasir?.username || j.kasir_id || '-')}</strong></div>
          <div>Pelanggan: <strong>${escapeHtml(d.pelanggan?.nama || j.pelanggan_id || 'Pelanggan Umum')}</strong></div>
          <div>Metode Bayar: <strong>${escapeHtml(formatLabelMetodeBayar(j.metode_bayar || 'tunai'))}</strong></div>
        </div>

        <div class="table-wrap">
          <table class="table table-sm">
            <thead>
              <tr>
                <th>Item Barang</th>
                <th style="text-align: right;">Qty</th>
                <th style="text-align: right;">Harga</th>
                <th style="text-align: right;">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              ${items.map((it) => `
                <tr>
                  <td data-label="Item Barang">
                    <div class="row-between" style="width: 100%; align-items: center; gap: 8px;">
                      <span style="font-weight: var(--fw-medium);">${escapeHtml(it.nama)}</span>
                      <span style="font-size: var(--fs-xs); color: var(--text-muted);">${escapeHtml(it.satuan || '')}</span>
                    </div>
                  </td>
                  <td data-label="Qty" style="text-align: right;">${formatAngka(it.qty)} ${escapeHtml(it.satuan || '')}</td>
                  <td data-label="Harga Satuan" style="text-align: right;">${formatRupiah(it.harga)}</td>
                  <td data-label="Subtotal" style="text-align: right; font-weight: var(--fw-semibold);">${formatRupiah(it.subtotal)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div style="border-top: 1px solid var(--border); padding-top: var(--sp-2);">
          <div class="cluster" style="justify-content: space-between; font-size: var(--fs-sm);">
            <span>Subtotal:</span><span>${formatRupiah(j.subtotal)}</span>
          </div>
          ${j.diskon > 0 ? `
            <div class="cluster" style="justify-content: space-between; font-size: var(--fs-sm); color: var(--warning);">
              <span>Diskon:</span><span>- ${formatRupiah(j.diskon)}</span>
            </div>
          ` : ''}
          ${j.pajak > 0 ? `
            <div class="cluster" style="justify-content: space-between; font-size: var(--fs-sm); color: var(--info);">
              <span>PPN / Pajak:</span><span>+ ${formatRupiah(j.pajak)}</span>
            </div>
          ` : ''}
          ${Number(j.ongkir) > 0 ? `
            <div class="cluster" style="justify-content: space-between; font-size: var(--fs-sm); color: var(--primary);">
              <span>Ongkos Kirim:</span><span>+ ${formatRupiah(j.ongkir)}</span>
            </div>
          ` : ''}
          <div class="cluster" style="justify-content: space-between; font-weight: var(--fw-bold); font-size: var(--fs-base); margin-top: 4px;">
            <span>TOTAL TRANSAKSI:</span><span style="color: var(--primary);">${formatRupiah(j.total)}</span>
          </div>
          ${totalRetur > 0 ? `
            <div class="cluster" style="justify-content: space-between; font-size: var(--fs-sm); color: var(--danger); margin-top: 2px;">
              <span>Retur Disetujui:</span><span>- ${formatRupiah(totalRetur)}</span>
            </div>
            <div class="cluster" style="justify-content: space-between; font-weight: var(--fw-bold); font-size: var(--fs-base); border-top: 1px dashed var(--border); padding-top: 4px; margin-top: 4px;">
              <span>TOTAL BERSIH SETELAH RETUR:</span><span style="color: var(--success);">${formatRupiah(totalBersih)}</span>
            </div>
          ` : ''}
          ${(Number(d.sisa_tagihan || 0) > 0 || (Array.isArray(d.cicilan_piutang) && d.cicilan_piutang.length > 0)) && statusRetur !== 'penuh' ? `
            <div class="cluster" style="justify-content: space-between; font-size: var(--fs-sm); color: var(--success); margin-top: 4px;">
              <span>Sudah Dibayar / Cicilan:</span><span class="fw-semibold">${formatRupiah(j.bayar || 0)}</span>
            </div>
            ${Number(d.sisa_tagihan || 0) > 0 ? `
              <div class="cluster" style="justify-content: space-between; font-weight: var(--fw-bold); font-size: var(--fs-base); color: var(--danger); margin-top: 2px;">
                <span>SISA TAGIHAN (PIUTANG):</span><span>${formatRupiah(d.sisa_tagihan)}</span>
              </div>
            ` : ''}
          ` : ''}
        </div>
      </div>
    `;

    const footerHtml = `
      <div class="cluster" style="justify-content: space-between; width: 100%; flex-wrap: wrap; gap: var(--sp-2);">
        <div class="cluster" style="gap: var(--sp-2);">
          <button type="button" class="btn btn-primary btn-sm btn-modal-cetak-nota" title="Cetak Struk Penjualan">
            ${ICONS.printer}
            <span>Cetak Struk</span>
          </button>
          ${canVoid && !isVoided && !adaRetur ? `
            <button type="button" class="btn btn-danger btn-sm btn-modal-void-nota" title="Batalkan / Hapus Transaksi Ini">
              ${ICONS.trash}
              <span>Batalkan Transaksi (Void)</span>
            </button>
          ` : ''}
        </div>
        <button type="button" class="btn btn-secondary btn-sm btn-modal-tutup">Tutup</button>
      </div>
    `;

    const modal = showDrawer({
      title: 'Rincian Transaksi Penjualan',
      size: 'md',
      body: modalBody,
      footer: footerHtml
    });

    const btnTutup = modal.el.querySelector('.btn-modal-tutup');
    if (btnTutup) btnTutup.addEventListener('click', () => modal.close());

    const btnCetakStruk = modal.el.querySelector('.btn-modal-cetak-nota');
    if (btnCetakStruk) {
      btnCetakStruk.addEventListener('click', () => {
        bukaModalPilihanCetakPenjualan(d);
      });
    }

    const btnVoid = modal.el.querySelector('.btn-modal-void-nota');
    if (btnVoid) {
      btnVoid.addEventListener('click', () => {
        modal.close();
        konfirmasiVoidNota(j.id, j.no_nota, formatRupiah(j.total), onUpdated);
      });
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* ========================================================================== */
/* 3. RENDER TAB: LAPORAN PEMBELIAN                                           */
/* ========================================================================== */
function renderTabPembelian(container, data) {
  const r = data.ringkasan || {};
  const items = data.items || [];

  // Visualisasi Pembelian: Donat Status Pembayaran & Top Supplier Terbesar
  const donutBeliHtml = renderDonutChart({
    items: [
      { label: 'Sudah Dibayar', value: Number(r.total_terbayar || 0), color: 'var(--success)', sub: 'Lunas & cicilan' },
      { label: 'Sisa Hutang Tempo', value: Number(r.total_sisa_hutang || 0), color: 'var(--danger)', sub: 'Belum jatuh tempo / aktif' }
    ],
    centerLabel: 'Total Beli',
    centerValue: singkatNominalChart(r.total_pembelian || 0),
    emptyText: 'Belum ada transaksi pembelian pada periode ini'
  });

  const supMap = new Map();
  items.forEach((pb) => {
    const nama = String(pb.supplier_nama || 'Supplier Umum').trim() || 'Supplier Umum';
    const cur = supMap.get(nama) || { label: nama, value: 0, count: 0 };
    cur.value += Math.max(0, Number(pb.total || 0) - Number(pb.total_retur || 0));
    cur.count++;
    supMap.set(nama, cur);
  });

  const barSupplierHtml = renderHorizontalBars({
    items: Array.from(supMap.values())
      .sort((a, b) => b.value - a.value)
      .map((s, idx) => ({
        label: s.label,
        value: s.value,
        sub: `(${formatAngka(s.count)} faktur)`,
        color: CHART_PALETTE[idx % CHART_PALETTE.length]
      })),
    emptyText: 'Belum ada data pembelian supplier sesuai filter',
    maxItems: 6
  });

  container.innerHTML = `
    <div class="stack" style="gap: var(--sp-4);">
      <!-- Kartu Ringkasan Pembelian -->
      <div class="card-grid" style="grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));">
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Total Pembelian Bersih</span>
            <div class="stat-card-icon icon-amber">${ICONS.truck}</div>
          </div>
          <div class="stat-card-value" style="color: var(--warning);">${formatRupiah(r.total_pembelian || 0)}</div>
          <div class="stat-card-desc" style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
            <span class="badge badge-warning">${formatAngka(r.total_faktur || 0)} Faktur Aktif</span>
            ${(r.total_retur || 0) > 0 ? `<span class="badge badge-info">Retur -${formatRupiah(r.total_retur)}</span>` : ''}
          </div>
        </div>
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Total Telah Dibayar</span>
            <div class="stat-card-icon icon-emerald">${ICONS.check}</div>
          </div>
          <div class="stat-card-value" style="color: var(--success);">${formatRupiah(r.total_terbayar || 0)}</div>
          <div class="stat-card-desc">Pembayaran lunas &amp; cicilan supplier</div>
        </div>
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Total Sisa Hutang Faktur</span>
            <div class="stat-card-icon icon-rose">${ICONS.wallet}</div>
          </div>
          <div class="stat-card-value" style="color: ${r.total_sisa_hutang > 0 ? 'var(--danger)' : 'var(--text-muted)'};">
            ${formatRupiah(r.total_sisa_hutang || 0)}
          </div>
          <div class="stat-card-desc">${r.total_sisa_hutang > 0 ? 'Tagihan tempo belum lunas' : 'Seluruh faktur periode ini lunas'}</div>
        </div>
      </div>

      <!-- Visualisasi Pembelian (Donat Rasio Bayar + Top Supplier) -->
      <div class="card-grid" style="grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${ICONS.wallet} Rasio Pembayaran vs Sisa Hutang</h3>
          </div>
          <div class="card-body">${donutBeliHtml}</div>
        </div>
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${ICONS.truck} Top Supplier Pembelian Terbesar</h3>
          </div>
          <div class="card-body">${barSupplierHtml}</div>
        </div>
      </div>

      <!-- Tabel Faktur Pembelian -->
      <div class="card">
        <div class="card-header" style="justify-content: space-between; align-items: center; flex-wrap: wrap; gap: var(--sp-2);">
          <h3 class="card-title">${ICONS.truck} Daftar Faktur Pembelian Supplier (${items.length} data)</h3>
          <div class="lap-subfilter-bar no-print">
            <select id="sel-filter-bayar-beli" class="input input-sm lap-subfilter-full">
              <option value="">Semua Status</option>
              <option value="lunas" ${stateLaporan.filterPembelian.status_bayar === 'lunas' ? 'selected' : ''}>Lunas</option>
              <option value="sebagian" ${stateLaporan.filterPembelian.status_bayar === 'sebagian' ? 'selected' : ''}>Sebagian (Tempo)</option>
              <option value="hutang" ${stateLaporan.filterPembelian.status_bayar === 'hutang' ? 'selected' : ''}>Belum Dibayar</option>
              <option value="diretur" ${stateLaporan.filterPembelian.status_bayar === 'diretur' ? 'selected' : ''}>Pernah Diretur</option>
            </select>
          </div>
        </div>

        <div class="card-body" style="padding: 0;">
          <div class="table-wrap">
            <table class="table table-card-2col">
              <thead>
                <tr>
                  <th>No Faktur</th>
                  <th>No Ref Supplier</th>
                  <th>Tanggal</th>
                  <th>Nama Supplier</th>
                  <th>Status</th>
                  <th style="text-align: right;">Total Nilai</th>
                  <th style="text-align: right;">Dibayar</th>
                  <th style="text-align: right;">Sisa Hutang</th>
                  <th class="no-print" style="text-align: right; width: 165px;">Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${items.length === 0 ? `
                  <tr><td colspan="9" style="text-align: center; color: var(--text-muted); padding: var(--sp-6);">Tidak ada faktur pembelian sesuai filter</td></tr>
                ` : items.map((pb) => {
    const isRetPenuh = pb.status_retur === 'penuh';
    const isRetSebagian = pb.status_retur === 'sebagian';
    const adaRet = isRetPenuh || isRetSebagian;
    const noRetStr = Array.isArray(pb.daftar_no_retur) && pb.daftar_no_retur.length ? pb.daftar_no_retur.join(', ') : '';
    const totBersih = pb.total_bersih !== undefined ? pb.total_bersih : pb.total;
    return `
                  <tr style="${isRetPenuh ? 'opacity: 0.7; background: var(--bg-surface-variant);' : ''}">
                    <td data-label="No Faktur">
                      <div class="cell-stack" style="gap: 2px;">
                        <span style="font-family: var(--font-mono); font-weight: var(--fw-bold); white-space: nowrap; ${isRetPenuh ? 'text-decoration: line-through;' : ''}">${escapeHtml(pb.no_faktur)}</span>
                        ${noRetStr ? `<span class="text-2xs font-mono text-warning">Retur: ${escapeHtml(noRetStr)}</span>` : ''}
                      </div>
                    </td>
                    <td data-label="Ref Supplier"><span style="font-family: var(--font-mono); color: var(--text-muted);">${escapeHtml(pb.no_faktur_supplier || '-')}</span></td>
                    <td style="font-size: var(--fs-xs); color: var(--text-muted); white-space: nowrap;" data-label="Tanggal">${formatTanggal(pb.tanggal)}</td>
                    <td style="font-weight: var(--fw-medium);" data-label="Supplier">${escapeHtml(pb.supplier_nama)}</td>
                    <td data-label="Status">
                      <div class="cell-stack" style="gap: 3px; align-items: flex-start;">
                        ${isRetPenuh ? `<span class="badge badge-warning">Diretur Penuh</span>` : `
                          <span class="badge ${pb.status_bayar === 'lunas' ? 'badge-success' : (pb.status_bayar === 'sebagian' ? 'badge-warning' : 'badge-danger')}">
                            ${escapeHtml(formatLabelStatusBayar(pb.status_bayar))}
                          </span>
                          ${isRetSebagian ? `<span class="badge badge-warning badge-xs">Diretur Sebagian</span>` : ''}
                        `}
                      </div>
                    </td>
                    <td class="tabular" style="text-align: right; white-space: nowrap; font-weight: var(--fw-bold);" data-label="Total Nilai">
                      ${adaRet ? `
                        <div class="cell-stack" style="align-items: flex-end; gap: 1px;">
                          <span class="text-2xs text-muted" style="text-decoration: line-through; font-weight: var(--fw-normal);">${formatRupiah(pb.total)}</span>
                          <span>${formatRupiah(totBersih)}</span>
                          <span class="text-2xs text-danger" style="font-weight: var(--fw-normal);">Retur -${formatRupiah(pb.total_retur || 0)}</span>
                        </div>
                      ` : formatRupiah(pb.total)}
                    </td>
                    <td class="tabular" style="text-align: right; white-space: nowrap; color: var(--success);" data-label="Dibayar">${formatRupiah(pb.bayar)}</td>
                    <td class="tabular" style="text-align: right; white-space: nowrap; font-weight: var(--fw-bold); color: ${pb.sisa_hutang > 0 ? 'var(--danger)' : 'var(--text-muted)'};" data-label="Sisa Hutang">
                      ${formatRupiah(pb.sisa_hutang)}
                    </td>
                    <td class="no-print" style="text-align: right;" data-label="Aksi">
                      <div class="table-actions">
                        <button type="button" class="btn btn-sm btn-primary btn-cetak-laporan-beli" data-id="${pb.id}" title="Cetak Struk Faktur">
                          ${ICONS.printer}
                          <span>Cetak</span>
                        </button>
                        <button type="button" class="btn btn-sm btn-secondary btn-detail-laporan-beli" data-id="${pb.id}" title="Lihat Rincian Faktur Pembelian">
                          ${ICONS.eye}
                          <span>Rincian</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                `}).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;

  // Tombol Cetak Faktur Pembelian Langsung
  $$('.btn-cetak-laporan-beli', container).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      btn.disabled = true;
      try {
        const res = await kirimRequest('pembelian.detail', { id });
        if (!res || !res.ok) {
          showToast(res ? (res.error || res.message) : 'Gagal memuat rincian faktur pembelian', 'error');
          return;
        }
        bukaModalPilihanCetakPembelian(res.data);
      } catch (err) {
        showToast('Gagal memuat faktur pembelian: ' + err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });
  });

  // Tombol Rincian Faktur Pembelian (Panel Samping Drawer ERP)
  $$('.btn-detail-laporan-beli', container).forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      bukaDrawerDetailPembelianLaporan(id);
    });
  });

  const selBeli = $('#sel-filter-bayar-beli', container);
  if (selBeli) {
    selBeli.addEventListener('change', () => {
      stateLaporan.filterPembelian.status_bayar = selBeli.value;
      muatDataTabAktif(container.closest('#modul-laporan-root'));
    });
  }

  pasangPaginasiTabelLaporan(container, { perPage: 20, label: 'faktur pembelian', key: 'pembelian' });
}

/** Panel Samping ERP (Drawer) untuk melihat rincian faktur pembelian di Dashboard Laporan */
async function bukaDrawerDetailPembelianLaporan(pembelianId) {
  const drawer = showDrawer({
    title: 'Memuat Rincian Faktur Pembelian...',
    size: 'md',
    body: renderSkeleton(4),
    footer: `
      <div class="cluster" style="justify-content: space-between; width: 100%; gap: var(--sp-2);">
        <button type="button" class="btn btn-primary btn-sm" id="btn-drawer-cetak-beli-lap">
          ${ICONS.printer}
          <span>Cetak Faktur</span>
        </button>
        <button type="button" class="btn btn-secondary btn-sm btn-close-modal">Tutup</button>
      </div>
    `
  });

  try {
    const res = await kirimRequest('pembelian.detail', { id: pembelianId });
    if (!res || !res.ok || !res.data) {
      throw new Error((res && (res.error || res.message)) || 'Gagal memuat rincian faktur pembelian');
    }
    const d = res.data;
    const pb = d.pembelian || {};
    const sup = d.supplier || {};
    const items = d.items || [];

    const titleEl = drawer.el.querySelector('.dialog-title');
    if (titleEl) titleEl.textContent = `Faktur Pembelian: ${pb.no_faktur || '-'}`;

    drawer.el.querySelector('#btn-drawer-cetak-beli-lap')?.addEventListener('click', () => {
      bukaModalPilihanCetakPembelian(d);
    });

    const bodyEl = drawer.el.querySelector('.dialog-body');
    if (bodyEl) {
      bodyEl.innerHTML = `
        <div class="stack" style="gap: var(--sp-3);">
          <div class="cluster" style="justify-content: space-between; border-bottom: 1px solid var(--border); padding-bottom: var(--sp-2);">
            <div>
              <div class="fw-bold mono" style="font-size: var(--fs-lg);">${escapeHtml(pb.no_faktur || '-')}</div>
              <div class="text-xs text-muted">${formatTanggal(pb.tanggal)}${pb.no_faktur_supplier ? ` • Ref: <span class="mono">${escapeHtml(pb.no_faktur_supplier)}</span>` : ''}</div>
            </div>
            <span class="badge ${pb.status_bayar === 'lunas' ? 'badge-success' : (pb.status_bayar === 'sebagian' ? 'badge-warning' : 'badge-danger')}">
              ${escapeHtml(formatLabelStatusBayar(pb.status_bayar || 'lunas'))}
            </span>
          </div>

          <div class="text-sm" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: var(--sp-2);">
            <div>Supplier: <strong>${escapeHtml(sup.nama || pb.supplier_nama || '-')}</strong></div>
            <div>Metode: <strong>${escapeHtml(formatLabelMetodeBayar(pb.metode_bayar || 'tunai'))}</strong></div>
          </div>

          <div class="table-wrap">
            <table class="table table-sm">
              <thead>
                <tr>
                  <th>Item Barang</th>
                  <th style="text-align: right; white-space: nowrap;">Qty</th>
                  <th style="text-align: right; white-space: nowrap;">Harga Beli</th>
                  <th style="text-align: right; white-space: nowrap;">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                ${items.map((it) => `
                  <tr>
                    <td data-label="Item Barang">
                      <div class="fw-medium">${escapeHtml(it.nama || '-')}</div>
                    </td>
                    <td class="tabular" data-label="Qty" style="text-align: right; white-space: nowrap;">${formatQty(it.qty)} ${escapeHtml(it.satuan || '')}</td>
                    <td class="tabular" data-label="Harga Beli" style="text-align: right; white-space: nowrap;">${formatRupiah(it.harga_beli || 0)}</td>
                    <td class="tabular fw-semibold" data-label="Subtotal" style="text-align: right; white-space: nowrap;">${formatRupiah(it.subtotal || 0)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>

          <div style="border-top: 1px solid var(--border); padding-top: var(--sp-2);">
            <div class="cluster" style="justify-content: space-between; font-weight: var(--fw-bold); font-size: var(--fs-base);">
              <span>TOTAL FAKTUR:</span><span class="tabular" style="color: var(--primary);">${formatRupiah(pb.total || 0)}</span>
            </div>
            <div class="cluster" style="justify-content: space-between; font-size: var(--fs-sm); color: var(--success); margin-top: 4px;">
              <span>Sudah Dibayar:</span><span class="tabular fw-semibold">${formatRupiah(pb.bayar || 0)}</span>
            </div>
            ${Number(pb.sisa_hutang || 0) > 0 ? `
              <div class="cluster" style="justify-content: space-between; font-size: var(--fs-sm); color: var(--danger); margin-top: 2px;">
                <span>Sisa Hutang:</span><span class="tabular fw-bold">${formatRupiah(pb.sisa_hutang)}</span>
              </div>
            ` : ''}
          </div>
        </div>
      `;
    }
  } catch (err) {
    const bodyEl = drawer.el.querySelector('.dialog-body');
    if (bodyEl) {
      bodyEl.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message || 'Gagal memuat rincian faktur')}</div>`;
    }
  }
}

/* ========================================================================== */
/* 4. RENDER TAB: BUKU ARUS KAS                                               */
/* ========================================================================== */
function renderTabArusKas(container, data) {
  const r = data.ringkasan || {};
  const masuk = data.rincian_masuk || {};
  const keluar = data.rincian_keluar || {};

  // Visualisasi Arus Kas: Perbandingan Masuk vs Keluar + 2 Diagram Donat Komposisi
  const compareKasHtml = renderComparisonBars({
    leftLabel: 'Total Kas Masuk (Penerimaan)',
    leftValue: r.total_kas_masuk || 0,
    leftColor: 'var(--success)',
    rightLabel: 'Total Kas Keluar (Pengeluaran)',
    rightValue: r.total_kas_keluar || 0,
    rightColor: 'var(--danger)',
    netLabel: 'Status Arus Kas Periode Ini'
  });

  const donutKasMasukHtml = renderDonutChart({
    items: [
      { label: 'Penjualan Tunai', value: Number(masuk.penjualan_tunai || 0), color: 'var(--success)' },
      { label: 'Penjualan Transfer', value: Number(masuk.penjualan_transfer || 0), color: 'var(--primary)' },
      { label: 'Penjualan QRIS', value: Number(masuk.penjualan_qris || 0), color: 'var(--info)' },
      { label: 'Pelunasan Piutang', value: Number(masuk.piutang_tunai || 0) + Number(masuk.piutang_transfer || 0) + Number(masuk.piutang_qris || 0), color: 'var(--warning)' },
      { label: 'Bayar Kasbon Pegawai', value: Number(masuk.kasbon_bayar_tunai || 0) + Number(masuk.kasbon_bayar_bank || 0), color: 'var(--success-text)' },
      { label: 'Deposit & Refund Supplier', value: Number(masuk.deposit_masuk_tunai || 0) + Number(masuk.deposit_masuk_bank || 0) + Number(masuk.refund_retur_beli_tunai || 0) + Number(masuk.refund_retur_beli_bank || 0), color: 'var(--slate-500)' }
    ],
    centerLabel: 'Kas Masuk',
    centerValue: singkatNominalChart(r.total_kas_masuk || 0),
    emptyText: 'Belum ada penerimaan kas di periode ini'
  });

  const donutKasKeluarHtml = renderDonutChart({
    items: [
      { label: 'Pembelian Stok', value: Number(keluar.pembelian_tunai || 0) + Number(keluar.pembelian_transfer || 0), color: 'var(--warning)' },
      { label: 'Bayar Hutang Supplier', value: Number(keluar.hutang_tunai || 0) + Number(keluar.hutang_transfer || 0), color: 'var(--primary)' },
      { label: 'Biaya Operasional', value: Number(keluar.biaya_operasional_tunai || 0) + Number(keluar.biaya_operasional_bank || 0), color: 'var(--danger)' },
      { label: 'Kasbon Pegawai', value: Number(keluar.kasbon_keluar_tunai || 0) + Number(keluar.kasbon_keluar_bank || 0), color: 'var(--info)' },
      { label: 'Refund & Tarik Deposit', value: Number(keluar.refund_retur_tunai || 0) + Number(keluar.refund_retur_bank || 0) + Number(keluar.deposit_tarik_tunai || 0) + Number(keluar.deposit_tarik_bank || 0), color: 'var(--slate-500)' }
    ],
    centerLabel: 'Kas Keluar',
    centerValue: singkatNominalChart(r.total_kas_keluar || 0),
    emptyText: 'Belum ada pengeluaran kas di periode ini'
  });

  const kasMasuk = Number(r.total_kas_masuk || 0);
  const kasKeluar = Number(r.total_kas_keluar || 0);
  const kasBersih = Number(r.arus_kas_bersih || 0);
  const insightArusKasHtml = renderInsightBox({
    icon: ICONS.wallet,
    title: 'Kesimpulan Arus Kas Toko',
    badge: kasMasuk === 0 && kasKeluar === 0
      ? 'Belum Ada Transaksi'
      : (kasBersih >= 0 ? 'Arus Kas Surplus' : 'Pengeluaran Lebih Besar'),
    badgeTone: kasMasuk === 0 && kasKeluar === 0 ? 'info' : (kasBersih >= 0 ? 'success' : 'warning'),
    summary: kasMasuk === 0 && kasKeluar === 0
      ? 'Belum ada aliran uang masuk maupun uang keluar pada rentang tanggal yang dipilih.'
      : (kasBersih >= 0
        ? `Uang masuk lebih besar ${formatRupiah(kasBersih)} dibanding uang keluar. Kondisi kas periode ini sehat (Tunai di laci: ${formatRupiah(r.saldo_tunai_kasir || 0)}, Bank/QRIS: ${formatRupiah(r.saldo_bank_non_tunai || 0)}).`
        : `Uang keluar lebih besar ${formatRupiah(Math.abs(kasBersih))} dibanding uang masuk. Periksa kembali belanja stok besar, pelunasan hutang supplier, atau biaya operasional periode ini.`)
  });

  container.innerHTML = `
    <div class="stack" style="gap: var(--sp-4);">
      <!-- Kesimpulan Cepat Arus Kas -->
      ${insightArusKasHtml}

      <!-- Kartu Ringkasan Arus Kas -->
      <div class="card-grid" style="grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));">
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Total Arus Kas Masuk</span>
            <div class="stat-card-icon icon-emerald">${ICONS.arrowDownLeft}</div>
          </div>
          <div class="stat-card-value" style="color: var(--success);">${formatRupiah(r.total_kas_masuk || 0)}</div>
          <div class="stat-card-desc">Penjualan bersih &amp; pelunasan piutang</div>
        </div>
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Total Arus Kas Keluar</span>
            <div class="stat-card-icon icon-rose">${ICONS.arrowUpRight}</div>
          </div>
          <div class="stat-card-value" style="color: var(--danger);">${formatRupiah(r.total_kas_keluar || 0)}</div>
          <div class="stat-card-desc">Pembelian, hutang, refund &amp; biaya</div>
        </div>
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Selisih Kas Bersih</span>
            <div class="stat-card-icon icon-blue">${ICONS.chart}</div>
          </div>
          <div class="stat-card-value" style="color: ${r.arus_kas_bersih >= 0 ? 'var(--primary)' : 'var(--danger)'};">
            ${formatRupiah(r.arus_kas_bersih || 0)}
          </div>
          <div class="stat-card-desc">Total uang masuk dikurangi uang keluar</div>
        </div>
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Kas Fisik Kasir (Tunai)</span>
            <div class="stat-card-icon icon-amber">${ICONS.wallet}</div>
          </div>
          <div class="stat-card-value" style="color: var(--text-main);">${formatRupiah(r.saldo_tunai_kasir || 0)}</div>
          <div class="stat-card-desc"><span class="badge badge-info">Tunai di Laci Kasir</span></div>
        </div>
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Bank &amp; QRIS (Non-Tunai)</span>
            <div class="stat-card-icon icon-purple">${ICONS.wallet}</div>
          </div>
          <div class="stat-card-value" style="color: var(--text-main);">${formatRupiah(r.saldo_bank_non_tunai || 0)}</div>
          <div class="stat-card-desc"><span class="badge badge-info">Rekening Toko</span></div>
        </div>
      </div>

      <!-- Visual Perbandingan Arus Kas -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${ICONS.chart} Grafik Perbandingan Kas Masuk vs Kas Keluar</h3>
        </div>
        <div class="card-body">${compareKasHtml}</div>
      </div>

      <!-- Diagram Donat Sumber Kas Masuk & Pos Kas Keluar -->
      <div class="card-grid" style="grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title" style="color: var(--success);">${ICONS.arrowDownLeft} Diagram Sumber Kas Masuk</h3>
          </div>
          <div class="card-body">${donutKasMasukHtml}</div>
        </div>
        <div class="card">
          <div class="card-header">
            <h3 class="card-title" style="color: var(--danger);">${ICONS.arrowUpRight} Diagram Pos Kas Keluar</h3>
          </div>
          <div class="card-body">${donutKasKeluarHtml}</div>
        </div>
      </div>

      <!-- Detail Rincian Kas Masuk & Kas Keluar -->
      <div class="card-grid" style="grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));">
        <!-- Rincian Kas Masuk -->
        <div class="card">
          <div class="card-header">
            <h3 class="card-title" style="color: var(--success);">${ICONS.arrowDownLeft || ICONS.wallet} Rincian Kas Masuk (Penerimaan)</h3>
          </div>
          <div class="card-body" style="padding: 0;">
            <div class="table-wrap keep-table">
              <table class="table">
                <tbody>
                  <tr>
                    <td>Penjualan Tunai Kasir</td>
                    <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--success);">${formatRupiah(masuk.penjualan_tunai || 0)}</td>
                  </tr>
                  <tr>
                    <td>Penjualan via Transfer Bank</td>
                    <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--success);">${formatRupiah(masuk.penjualan_transfer || 0)}</td>
                  </tr>
                  <tr>
                    <td>Penjualan via QRIS</td>
                    <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--success);">${formatRupiah(masuk.penjualan_qris || 0)}</td>
                  </tr>
                  <tr>
                    <td>Pelunasan Piutang (Tunai)</td>
                    <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--success);">${formatRupiah(masuk.piutang_tunai || 0)}</td>
                  </tr>
                  <tr>
                    <td>Pelunasan Piutang (Transfer / QRIS)</td>
                    <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--success);">${formatRupiah((masuk.piutang_transfer || 0) + (masuk.piutang_qris || 0))}</td>
                  </tr>
                  ${(masuk.deposit_masuk_tunai || 0) > 0 ? `
                    <tr>
                      <td>Titipan / Deposit Pelanggan (Tunai)</td>
                      <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--success);">${formatRupiah(masuk.deposit_masuk_tunai)}</td>
                    </tr>
                  ` : ''}
                  ${(masuk.deposit_masuk_bank || 0) > 0 ? `
                    <tr>
                      <td>Titipan / Deposit Pelanggan (Transfer / QRIS)</td>
                      <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--success);">${formatRupiah(masuk.deposit_masuk_bank)}</td>
                    </tr>
                  ` : ''}
                  ${(masuk.refund_retur_beli_tunai || 0) > 0 ? `
                    <tr>
                      <td>Refund Retur Pembelian dari Supplier (Tunai)</td>
                      <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--success);">${formatRupiah(masuk.refund_retur_beli_tunai)}</td>
                    </tr>
                  ` : ''}
                  ${(masuk.refund_retur_beli_bank || 0) > 0 ? `
                    <tr>
                      <td>Refund Retur Pembelian dari Supplier (Transfer)</td>
                      <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--success);">${formatRupiah(masuk.refund_retur_beli_bank)}</td>
                    </tr>
                  ` : ''}
                  ${(masuk.kasbon_bayar_tunai || 0) > 0 ? `
                    <tr>
                      <td>Pembayaran / Cicilan Kasbon Pegawai (Tunai)</td>
                      <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--success);">${formatRupiah(masuk.kasbon_bayar_tunai)}</td>
                    </tr>
                  ` : ''}
                  ${(masuk.kasbon_bayar_bank || 0) > 0 ? `
                    <tr>
                      <td>Pembayaran / Cicilan Kasbon Pegawai (Transfer)</td>
                      <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--success);">${formatRupiah(masuk.kasbon_bayar_bank)}</td>
                    </tr>
                  ` : ''}
                  <tr style="background: var(--bg-surface-variant); font-weight: var(--fw-bold);">
                    <td>TOTAL KAS MASUK</td>
                    <td style="text-align: right; color: var(--success);">${formatRupiah(r.total_kas_masuk || 0)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- Rincian Kas Keluar -->
        <div class="card">
          <div class="card-header">
            <h3 class="card-title" style="color: var(--danger);">${ICONS.arrowUpRight || ICONS.wallet} Rincian Kas Keluar (Pengeluaran)</h3>
          </div>
          <div class="card-body" style="padding: 0;">
            <div class="table-wrap keep-table">
              <table class="table">
                <tbody>
                  <tr>
                    <td>Pembelian Stok Barang (Tunai)</td>
                    <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--danger);">${formatRupiah(keluar.pembelian_tunai || 0)}</td>
                  </tr>
                  <tr>
                    <td>Pembelian Stok Barang (Transfer Bank)</td>
                    <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--danger);">${formatRupiah(keluar.pembelian_transfer || 0)}</td>
                  </tr>
                  <tr>
                    <td>Pembayaran Hutang Supplier (Tunai)</td>
                    <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--danger);">${formatRupiah(keluar.hutang_tunai || 0)}</td>
                  </tr>
                  <tr>
                    <td>Pembayaran Hutang Supplier (Transfer)</td>
                    <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--danger);">${formatRupiah(keluar.hutang_transfer || 0)}</td>
                  </tr>
                  <tr>
                    <td>Refund Retur Penjualan (Kas)</td>
                    <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--danger);">${formatRupiah(keluar.refund_retur_tunai || 0)}</td>
                  </tr>
                  ${(keluar.refund_retur_bank || 0) > 0 ? `
                    <tr>
                      <td>Refund Retur Penjualan (Transfer Bank)</td>
                      <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--danger);">${formatRupiah(keluar.refund_retur_bank)}</td>
                    </tr>
                  ` : ''}
                  <tr>
                    <td>Biaya Operasional Toko (Tunai Kasir / Toko)</td>
                    <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--danger);">${formatRupiah(keluar.biaya_operasional_tunai || 0)}</td>
                  </tr>
                  <tr>
                    <td>Biaya Operasional Toko (Transfer Bank)</td>
                    <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--danger);">${formatRupiah(keluar.biaya_operasional_bank || 0)}</td>
                  </tr>
                  ${(keluar.deposit_tarik_tunai || 0) > 0 ? `
                    <tr>
                      <td>Pengembalian Saldo Titipan Pelanggan (Tunai)</td>
                      <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--danger);">${formatRupiah(keluar.deposit_tarik_tunai)}</td>
                    </tr>
                  ` : ''}
                  ${(keluar.deposit_tarik_bank || 0) > 0 ? `
                    <tr>
                      <td>Pengembalian Saldo Titipan Pelanggan (Transfer)</td>
                      <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--danger);">${formatRupiah(keluar.deposit_tarik_bank)}</td>
                    </tr>
                  ` : ''}
                  ${(keluar.kasbon_keluar_tunai || 0) > 0 ? `
                    <tr>
                      <td>Kasbon Pegawai (Tunai Kasir / Toko)</td>
                      <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--danger);">${formatRupiah(keluar.kasbon_keluar_tunai)}</td>
                    </tr>
                  ` : ''}
                  ${(keluar.kasbon_keluar_bank || 0) > 0 ? `
                    <tr>
                      <td>Kasbon Pegawai (Transfer Bank)</td>
                      <td style="text-align: right; font-weight: var(--fw-semibold); color: var(--danger);">${formatRupiah(keluar.kasbon_keluar_bank)}</td>
                    </tr>
                  ` : ''}
                  <tr style="background: var(--bg-surface-variant); font-weight: var(--fw-bold);">
                    <td>TOTAL KAS KELUAR</td>
                    <td style="text-align: right; color: var(--danger);">${formatRupiah(r.total_kas_keluar || 0)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

/* ========================================================================== */
/* 5. RENDER TAB: LABA RUGI & MARGIN (KHUSUS OWNER)                           */
/* ========================================================================== */
function renderTabLabaRugi(container, data) {
  const r = data.ringkasan || {};
  const kategoriList = data.analisis_kategori || [];
  const produkMargin = data.produk_margin_teratas || [];
  const analisisBiaya = data.analisis_biaya || [];

  const omsetBersih = Number(r.omset_bersih || 0);
  const hppBersih = Math.max(0, Number(r.total_hpp || 0) - Number(r.total_retur_hpp || 0));
  const labaKotor = Number(r.laba_kotor_bersih || 0);
  const totalBiaya = Number(r.total_biaya_operasional || 0);
  const rugiRusak = Number(r.total_kerugian_rusak || 0);
  const labaBersih = Number(r.laba_bersih_riil || 0);
  const marginBersih = Number(r.margin_bersih_persen || 0);

  let statusMargin = 'Belum Ada Penjualan';
  let toneMargin = 'info';
  if (omsetBersih > 0) {
    if (marginBersih >= 20) { statusMargin = `Sangat Sehat (${marginBersih}%)`; toneMargin = 'success'; }
    else if (marginBersih >= 10) { statusMargin = `Sehat (${marginBersih}%)`; toneMargin = 'success'; }
    else if (marginBersih > 0) { statusMargin = `Margin Tipis (${marginBersih}%)`; toneMargin = 'warning'; }
    else { statusMargin = `Rugi (${marginBersih}%)`; toneMargin = 'danger'; }
  }

  const pnlBullets = [];
  if (omsetBersih > 0) {
    const rasioHpp = Math.round((hppBersih / omsetBersih) * 1000) / 10;
    const rasioBiaya = Math.round(((totalBiaya + rugiRusak) / omsetBersih) * 1000) / 10;
    pnlBullets.push(`Dari setiap <strong>Rp 100</strong> omset bersih: <strong>Rp ${rasioHpp}</strong> untuk modal barang (HPP), <strong>Rp ${rasioBiaya}</strong> untuk biaya operasional${rugiRusak > 0 ? ' & barang rusak' : ''}, dan <strong>Rp ${Math.max(0, marginBersih)}</strong> menjadi laba bersih.`);
    if (kategoriList.length > 0) {
      const topKat = [...kategoriList].sort((a, b) => Number(b.laba || 0) - Number(a.laba || 0))[0];
      pnlBullets.push(`Kategori penyumbang laba terbesar: <strong>${escapeHtml(topKat.kategori)}</strong> sebesar <strong>${formatRupiah(topKat.laba)}</strong> (margin ${topKat.margin_persen}%).`);
    }
    if (analisisBiaya.length > 0) {
      const topBiaya = analisisBiaya[0];
      pnlBullets.push(`Pos biaya terbesar: <strong>${escapeHtml(topBiaya.kategori)}</strong> sebesar <strong>${formatRupiah(topBiaya.nominal)}</strong> (${topBiaya.persen}% dari total biaya).`);
    }
  } else {
    pnlBullets.push('Belum ada transaksi penjualan pada periode ini untuk dianalisis keuntungannya.');
  }

  const insightPnlHtml = renderInsightBox({
    title: 'Diagnosa Kesehatan Laba & Margin',
    badge: statusMargin,
    badgeTone: toneMargin,
    bullets: pnlBullets
  });

  const donutStrukturPnlHtml = renderDonutChart({
    items: [
      { label: 'Modal Barang (HPP)', value: hppBersih, color: 'var(--warning)' },
      { label: 'Biaya Operasional', value: totalBiaya, color: 'var(--danger)' },
      ...(rugiRusak > 0 ? [{ label: 'Kerugian Barang Rusak', value: rugiRusak, color: 'var(--slate-500)' }] : []),
      ...(labaBersih > 0 ? [{ label: 'Laba Bersih Riil', value: labaBersih, color: 'var(--success)' }] : [])
    ],
    centerLabel: 'Omset Bersih',
    centerValue: singkatNominalChart(omsetBersih),
    emptyText: 'Belum ada omset untuk divisualisasikan'
  });

  const waterfallPnlHtml = renderWaterfallPnl({
    omsetBersih,
    hppBersih,
    labaKotor,
    totalBiaya,
    rugiRusak,
    labaBersih
  });

  const donutBiayaHtml = analisisBiaya.length > 0 ? renderDonutChart({
    items: analisisBiaya.slice(0, 6).map((b, idx) => ({
      label: b.kategori,
      value: Number(b.nominal || 0),
      color: CHART_PALETTE[idx % CHART_PALETTE.length]
    })),
    centerLabel: 'Total Biaya',
    centerValue: singkatNominalChart(totalBiaya),
    size: 136,
    thickness: 22
  }) : '';

  container.innerHTML = `
    <div class="stack" style="gap: var(--sp-4);">
      <!-- Diagnosa Kesehatan Margin Otomatis -->
      ${insightPnlHtml}

      <!-- Visualisasi Laba Rugi (Donat Struktur Omset + Grafik Alur Waterfall) -->
      <div class="card-grid" style="grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${ICONS.chart} Diagram Struktur Omset (HPP vs Biaya vs Laba)</h3>
          </div>
          <div class="card-body">${donutStrukturPnlHtml}</div>
        </div>
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${ICONS.award} Grafik Alur Laba Rugi (Waterfall)</h3>
          </div>
          <div class="card-body">${waterfallPnlHtml}</div>
        </div>
      </div>

      <!-- Ringkasan Laporan Laba Rugi Toko -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${ICONS.award} Laporan Laba Rugi Komprehensif</h3>
        </div>
        <div class="card-body">
          <div class="stack" style="gap: var(--sp-2); max-width: 650px; margin: 0 auto;">
            <div class="cluster" style="justify-content: space-between; font-size: var(--fs-base);">
              <span>Penjualan Kotor (Sebelum Diskon):</span>
              <span style="font-weight: var(--fw-semibold);">${formatRupiah(r.omset_kotor || 0)}</span>
            </div>
            <div class="cluster" style="justify-content: space-between; font-size: var(--fs-base); color: var(--warning);">
              <span>Potongan Diskon Penjualan:</span>
              <span style="font-weight: var(--fw-semibold);">- ${formatRupiah(r.total_diskon || 0)}</span>
            </div>
            ${Number(r.total_ongkir || 0) > 0 ? `
              <div class="cluster" style="justify-content: space-between; font-size: var(--fs-base); color: var(--info);">
                <span>Pendapatan Jasa Kirim (Ongkir):</span>
                <span style="font-weight: var(--fw-semibold);">+ ${formatRupiah(r.total_ongkir || 0)}</span>
              </div>
            ` : ''}
            ${Number(r.total_retur_penjualan || 0) > 0 ? `
              <div class="cluster" style="justify-content: space-between; font-size: var(--fs-base); color: var(--danger);">
                <span>Pengurang: Retur Penjualan Disetujui:</span>
                <span style="font-weight: var(--fw-semibold);">- ${formatRupiah(r.total_retur_penjualan || 0)}</span>
              </div>
            ` : ''}
            <div class="cluster" style="justify-content: space-between; font-size: var(--fs-lg); font-weight: var(--fw-bold); border-top: 1px solid var(--border); padding-top: var(--sp-2);">
              <span>Penjualan Bersih (Setelah Diskon &amp; Retur):</span>
              <span style="color: var(--primary);">${formatRupiah(r.omset_bersih || 0)}</span>
            </div>

            <div class="cluster" style="justify-content: space-between; font-size: var(--fs-base); color: var(--danger); margin-top: var(--sp-2);">
              <span>Total Modal Pokok Terjual (HPP):</span>
              <span style="font-weight: var(--fw-semibold);">- ${formatRupiah(r.total_hpp || 0)}</span>
            </div>
            ${Number(r.total_retur_hpp || 0) > 0 ? `
              <div class="cluster" style="justify-content: space-between; font-size: var(--fs-base); color: var(--success);">
                <span>Penambah: HPP Barang Retur Kembali ke Stok:</span>
                <span style="font-weight: var(--fw-semibold);">+ ${formatRupiah(r.total_retur_hpp || 0)}</span>
              </div>
            ` : ''}

            <div class="cluster" style="justify-content: space-between; font-size: var(--fs-lg); font-weight: var(--fw-bold); background: var(--bg-surface-variant); padding: var(--sp-3); border-radius: var(--radius-md); margin-top: var(--sp-2);">
              <span>Laba Kotor Bersih Produk:</span>
              <span style="color: var(--success);">${formatRupiah(r.laba_kotor_bersih || 0)} (${r.margin_persen || 0}%)</span>
            </div>

            <div class="cluster" style="justify-content: space-between; font-size: var(--fs-base); color: var(--danger); margin-top: var(--sp-1);">
              <span>Pengurang: Total Biaya Operasional:</span>
              <span style="font-weight: var(--fw-semibold);">- ${formatRupiah(r.total_biaya_operasional || 0)}</span>
            </div>
            ${Number(r.total_kerugian_rusak || 0) > 0 ? `
              <div class="cluster" style="justify-content: space-between; font-size: var(--fs-base); color: var(--danger);">
                <span>Pengurang: Kerugian Barang Rusak / Susut:</span>
                <span style="font-weight: var(--fw-semibold);">- ${formatRupiah(r.total_kerugian_rusak || 0)}</span>
              </div>
            ` : ''}

            <div class="cluster" style="justify-content: space-between; font-size: var(--fs-xl); font-weight: var(--fw-bold); background: var(--primary-soft); border: 2px solid var(--primary); padding: var(--sp-3); border-radius: var(--radius-md); margin-top: var(--sp-2);">
              <span style="color: var(--primary);">LABA BERSIH RIIL TOKO:</span>
              <span style="color: ${(r.laba_bersih_riil || 0) >= 0 ? 'var(--primary)' : 'var(--danger)'};">${formatRupiah(r.laba_bersih_riil || 0)} (${r.margin_bersih_persen || 0}%)</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Grid 2 Kolom Penuh Lebar (50/50 Desktop, 1 Kolom Mobile): Kategori Produk & Biaya Operasional -->
      <div class="lap-grid-2col">
        <!-- Laba & Margin per Kategori -->
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${ICONS.tag} Analisis Laba & Margin per Kategori</h3>
          </div>
          <div class="card-body card-table-body" style="padding: 0;">
            <div class="table-wrap">
              <table class="table">
                <thead>
                  <tr>
                    <th>Kategori Material</th>
                    <th style="text-align: right; white-space: nowrap;">Omset</th>
                    <th style="text-align: right; white-space: nowrap;">Laba Kotor</th>
                    <th style="text-align: right; white-space: nowrap;">Margin</th>
                  </tr>
                </thead>
                <tbody>
                  ${kategoriList.length === 0 ? `
                    <tr><td colspan="4" style="text-align: center; color: var(--text-muted); padding: var(--sp-4);">Belum ada data kategori</td></tr>
                  ` : kategoriList.map((k) => `
                    <tr>
                      <td data-label="Kategori Material" style="font-weight: var(--fw-medium);">${escapeHtml(k.kategori)}</td>
                      <td class="tabular" data-label="Omset" style="text-align: right; white-space: nowrap;">${formatRupiah(k.omset)}</td>
                      <td class="tabular" data-label="Laba Kotor" style="text-align: right; white-space: nowrap; font-weight: var(--fw-bold); color: var(--success);">${formatRupiah(k.laba)}</td>
                      <td data-label="Margin" style="text-align: right; white-space: nowrap;"><span class="badge badge-success">${k.margin_persen}%</span></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- Rincian Pengeluaran Biaya Operasional -->
        <div class="card">
          <div class="card-header">
            <h3 class="card-title" style="color: var(--danger);">${ICONS.calculator} Rincian Biaya Operasional per Kategori</h3>
          </div>
          ${donutBiayaHtml ? `<div class="card-body" style="border-bottom: 1px solid var(--border);">${donutBiayaHtml}</div>` : ''}
          <div class="card-body card-table-body" style="padding: 0;">
            <div class="table-wrap">
              <table class="table">
                <thead>
                  <tr>
                    <th>Kategori Pengeluaran</th>
                    <th style="text-align: right; white-space: nowrap;">Total Biaya</th>
                    <th style="text-align: right; white-space: nowrap;">Porsi</th>
                  </tr>
                </thead>
                <tbody>
                  ${analisisBiaya.length === 0 ? `
                    <tr><td colspan="3" style="text-align: center; color: var(--text-muted); padding: var(--sp-4);">Belum ada pengeluaran operasional</td></tr>
                  ` : analisisBiaya.map((b) => `
                    <tr>
                      <td data-label="Kategori Pengeluaran" style="font-weight: var(--fw-medium);">${escapeHtml(b.kategori)}</td>
                      <td class="tabular" data-label="Total Biaya" style="text-align: right; white-space: nowrap; font-weight: var(--fw-bold); color: var(--danger);">${formatRupiah(b.nominal)}</td>
                      <td data-label="Porsi" style="text-align: right; white-space: nowrap;"><span class="badge badge-secondary">${b.persen}%</span></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <!-- 10 Produk Kontribusi Laba Tertinggi (Penuh Lebar) -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${ICONS.award} 10 Produk Penyumbang Laba Terbesar</h3>
        </div>
        <div class="card-body card-table-body" style="padding: 0;">
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Produk Material</th>
                  <th style="text-align: right; white-space: nowrap;">Qty</th>
                  <th style="text-align: right; white-space: nowrap;">Total Laba</th>
                  <th style="text-align: right; white-space: nowrap;">Margin</th>
                </tr>
              </thead>
              <tbody>
                ${produkMargin.length === 0 ? `
                  <tr><td colspan="4" style="text-align: center; color: var(--text-muted); padding: var(--sp-4);">Belum ada data produk</td></tr>
                ` : produkMargin.map((p) => `
                  <tr>
                    <td data-label="Produk Material" style="font-weight: var(--fw-medium);">${escapeHtml(p.nama)}</td>
                    <td class="tabular" data-label="Qty Terjual" style="text-align: right; white-space: nowrap;">${formatAngka(p.qty)}</td>
                    <td class="tabular" data-label="Total Laba" style="text-align: right; white-space: nowrap; font-weight: var(--fw-bold); color: var(--success);">${formatRupiah(p.laba)}</td>
                    <td data-label="Margin" style="text-align: right; white-space: nowrap;"><span class="badge badge-info">${p.margin_persen}%</span></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;
}

/* ========================================================================== */
/* 6. RENDER TAB: VALUASI STOK                                                */
/* ========================================================================== */
function renderTabStokValuasi(container, data) {
  const user = store.get('user');
  const isOwner = user && user.role === 'owner';
  const r = data.ringkasan || {};
  const items = data.items || [];

  // Visualisasi Kesehatan Stok & Distribusi Modal/Unit per Kategori
  const totalItemAktif = Number(r.total_item || items.length || 0);
  const totalHabis = Number(r.total_habis || 0);
  const totalKritis = Number(r.total_kritis || 0);
  const totalAman = Math.max(0, totalItemAktif - totalHabis - totalKritis);

  const donutKesehatanStokHtml = renderDonutChart({
    items: [
      { label: 'Stok Aman', value: totalAman, color: 'var(--success)', sub: 'Di atas batas min' },
      { label: 'Stok Kritis (Menipis)', value: totalKritis, color: 'var(--warning)', sub: 'Segera restock' },
      { label: 'Stok Habis (0)', value: totalHabis, color: 'var(--danger)', sub: 'Kosong / perlu order' }
    ],
    centerLabel: 'Total Item',
    centerValue: `${formatAngka(totalItemAktif)}`,
    valueFormatter: (v) => `${formatAngka(v)} item`,
    emptyText: 'Belum ada item stok aktif'
  });

  const hasGudang = Number(r.total_unit_gudang || 0) > 0;
  const donutLokasiStokHtml = hasGudang ? renderDonutChart({
    items: [
      { label: 'Stok Etalase Toko', value: Number(r.total_unit_toko || 0), color: 'var(--primary)' },
      { label: 'Stok Gudang', value: Number(r.total_unit_gudang || 0), color: 'var(--info)' }
    ],
    centerLabel: 'Total Unit',
    centerValue: singkatNominalChart(r.total_unit_stok || 0),
    valueFormatter: (v) => `${formatAngka(v)} unit`
  }) : '';

  const katStokRows = Array.isArray(data?.ringkasan_kategori) && data.ringkasan_kategori.length > 0
    ? data.ringkasan_kategori.map((k) => ({
      label: k.label || 'Lainnya',
      value: isOwner ? Math.max(0, Number(k.nilai_aset || 0)) : Math.max(0, Number(k.total_stok || 0)),
      count: Number(k.count || 0)
    })).sort((a, b) => b.value - a.value)
    : (() => {
      const katStokMap = new Map();
      items.forEach((it) => {
        const namaKat = String(it.kategori || 'Lainnya').trim() || 'Lainnya';
        const cur = katStokMap.get(namaKat) || { label: namaKat, value: 0, count: 0 };
        cur.value += isOwner ? Math.max(0, Number(it.nilai_aset || 0)) : Math.max(0, Number(it.stok || 0));
        cur.count++;
        katStokMap.set(namaKat, cur);
      });
      return Array.from(katStokMap.values()).sort((a, b) => b.value - a.value);
    })();

  const barKatStokHtml = renderHorizontalBars({
    items: katStokRows
      .map((k, idx) => ({
        label: k.label,
        value: k.value,
        sub: `(${formatAngka(k.count)} item)`,
        color: CHART_PALETTE[idx % CHART_PALETTE.length]
      })),
    valueFormatter: isOwner ? formatRupiah : (v) => `${formatAngka(v)} unit`,
    emptyText: 'Belum ada data kategori stok',
    maxItems: 6
  });

  const totalPerluRestok = totalHabis + totalKritis;
  const insightStokHtml = renderInsightBox({
    icon: ICONS.box,
    title: 'Kesimpulan Kesehatan Stok Toko',
    badge: totalPerluRestok > 0 ? `${formatAngka(totalPerluRestok)} Item Perlu Restok` : 'Semua Stok Aman',
    badgeTone: totalHabis > 0 ? 'danger' : (totalKritis > 0 ? 'warning' : 'success'),
    summary: totalItemAktif === 0
      ? 'Belum ada produk aktif yang tercatat di katalog.'
      : (totalPerluRestok > 0
        ? `${isOwner ? `Total nilai modal stok tersimpan ${formatRupiah(r.total_nilai_aset || 0)} dari ${formatAngka(totalItemAktif)} barang aktif. ` : `Terdapat ${formatAngka(totalItemAktif)} barang aktif. `}Perhatian: ada ${formatAngka(totalHabis)} barang habis dan ${formatAngka(totalKritis)} barang menipis yang perlu segera diorder ulang.`
        : `${isOwner ? `Total nilai modal stok tersimpan ${formatRupiah(r.total_nilai_aset || 0)} dari ${formatAngka(totalItemAktif)} barang aktif. ` : ''}Seluruh ${formatAngka(totalItemAktif)} barang berada di atas batas minimum stok — siap melayani penjualan.`)
  });

  container.innerHTML = `
    <div class="stack" style="gap: var(--sp-4);">
      <!-- Kesimpulan Cepat Kesehatan Stok -->
      ${insightStokHtml}

      <!-- Kartu Ringkasan Nilai Aset Stok -->
      <div class="card-grid" style="grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));">
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Total Jenis Item Aktif</span>
            <div class="stat-card-icon icon-blue">${ICONS.box}</div>
          </div>
          <div class="stat-card-value" style="color: var(--primary);">${formatAngka(r.total_item || 0)}</div>
          <div class="stat-card-desc">Produk &amp; varian terdaftar aktif</div>
        </div>
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Total Kuantitas Fisik</span>
            <div class="stat-card-icon icon-purple">${ICONS.package}</div>
          </div>
          <div class="stat-card-value" style="color: var(--info);">${formatAngka(r.total_unit_stok || 0)} Unit</div>
          <div class="stat-card-desc">${Number(r.total_unit_gudang || 0) > 0 ? `Toko: ${formatAngka(r.total_unit_toko || 0)} • Gudang: ${formatAngka(r.total_unit_gudang || 0)}` : 'Akumulasi seluruh satuan dasar'}</div>
        </div>
        ${isOwner ? `
          <div class="stat-card-pro">
            <div class="stat-card-header">
              <span class="stat-card-title">Estimasi Nilai Modal Aset</span>
              <div class="stat-card-icon icon-emerald">${ICONS.award}</div>
            </div>
            <div class="stat-card-value" style="color: var(--success);">${formatRupiah(r.total_nilai_aset || 0)}</div>
            <div class="stat-card-desc"><span class="badge badge-success">Total Modal Stok (HPP)</span></div>
          </div>
        ` : ''}
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Stok Kosong / Habis</span>
            <div class="stat-card-icon icon-rose">${ICONS.alertTriangle}</div>
          </div>
          <div class="stat-card-value" style="color: ${r.total_habis > 0 ? 'var(--danger)' : 'var(--text-muted)'};">${formatAngka(r.total_habis || 0)}</div>
          <div class="stat-card-desc"><span class="badge ${r.total_habis > 0 ? 'badge-danger' : 'badge-success'}">${r.total_habis > 0 ? 'Perlu Restock' : 'Aman'}</span></div>
        </div>
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Stok Menipis (Kritis)</span>
            <div class="stat-card-icon icon-amber">${ICONS.alertTriangle}</div>
          </div>
          <div class="stat-card-value" style="color: ${r.total_kritis > 0 ? 'var(--warning)' : 'var(--text-muted)'};">${formatAngka(r.total_kritis || 0)}</div>
          <div class="stat-card-desc">Stok di bawah batas minimum</div>
        </div>
      </div>

      <!-- Visualisasi Kesehatan & Distribusi Modal Stok -->
      <div class="card-grid" style="grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${ICONS.chart} Diagram Kesehatan Stok</h3>
          </div>
          <div class="card-body">${donutKesehatanStokHtml}</div>
        </div>
        ${hasGudang ? `
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">${ICONS.box} Sebaran Stok Toko vs Gudang</h3>
            </div>
            <div class="card-body">${donutLokasiStokHtml}</div>
          </div>
        ` : ''}
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${ICONS.tag} ${isOwner ? 'Top Kategori Pemegang Modal Stok (HPP)' : 'Top Kategori Jumlah Unit Stok'}</h3>
          </div>
          <div class="card-body">${barKatStokHtml}</div>
        </div>
      </div>

      <!-- Tabel Daftar Valuasi Stok -->
      <div class="card">
        <div class="card-header" style="justify-content: space-between; align-items: center; flex-wrap: wrap; gap: var(--sp-2);">
          <h3 class="card-title">${ICONS.box} Daftar Persediaan Barang & Nilai Aset (${items.length} item)</h3>
          <div class="lap-subfilter-bar no-print">
            <input type="text" id="inp-cari-stok" class="input input-sm" placeholder="Cari nama / SKU..." value="${escapeHtml(stateLaporan.filterStok.q || '')}">
            <select id="sel-status-stok" class="input input-sm lap-subfilter-full">
              <option value="semua" ${stateLaporan.filterStok.status_stok === 'semua' ? 'selected' : ''}>Semua Status</option>
              <option value="kritis" ${stateLaporan.filterStok.status_stok === 'kritis' ? 'selected' : ''}>Kritis (Menipis)</option>
              <option value="habis" ${stateLaporan.filterStok.status_stok === 'habis' ? 'selected' : ''}>Habis (0)</option>
              <option value="aman" ${stateLaporan.filterStok.status_stok === 'aman' ? 'selected' : ''}>Aman</option>
            </select>
          </div>
        </div>

        <div class="card-body" style="padding: 0;">
          <div class="table-wrap">
            <table class="table table-card-2col">
              <thead>
                <tr>
                  <th style="white-space: nowrap;">SKU / Barcode</th>
                  <th>Nama Produk & Material</th>
                  <th>Kategori</th>
                  <th style="text-align: right; white-space: nowrap;">Stok Fisik</th>
                  <th style="text-align: right; white-space: nowrap;">Batas Min</th>
                  <th style="text-align: center; white-space: nowrap;">Status</th>
                  ${isOwner ? `<th style="text-align: right; white-space: nowrap;">HPP Satuan</th>` : ''}
                  ${isOwner ? `<th style="text-align: right; white-space: nowrap;">Nilai Aset</th>` : ''}
                </tr>
              </thead>
              <tbody>
                ${items.length === 0 ? `
                  <tr><td colspan="${isOwner ? 8 : 6}" style="text-align: center; color: var(--text-muted); padding: var(--sp-6);">Tidak ada data persediaan stok sesuai filter</td></tr>
                ` : items.map((it) => {
                  const stVal = String(it.status || it.status_stok || (Number(it.stok || 0) <= 0 ? 'habis' : 'aman')).toLowerCase();
                  return `
                  <tr>
                    <td data-label="SKU / Barcode">
                      <div class="cell-stack">
                        <div style="font-family: var(--font-mono); font-weight: var(--fw-medium); white-space: nowrap;">${escapeHtml(it.sku || '-')}</div>
                        ${it.barcode ? `<div style="font-size: var(--fs-xs); color: var(--text-muted); white-space: nowrap;">${escapeHtml(it.barcode)}</div>` : ''}
                      </div>
                    </td>
                    <td style="font-weight: var(--fw-medium);" data-label="Produk">${escapeHtml(it.nama)}</td>
                    <td data-label="Kategori"><span class="badge badge-info">${escapeHtml(it.kategori)}</span></td>
                    <td class="tabular" style="text-align: right; white-space: nowrap; font-weight: var(--fw-bold); color: ${it.stok <= 0 ? 'var(--danger)' : (stVal === 'kritis' ? 'var(--warning)' : 'var(--text-main)')};" data-label="Stok Fisik">
                      <div>${formatAngka(it.stok)} ${escapeHtml(it.satuan)}</div>
                      ${Number(it.stok_gudang || 0) > 0 ? `<div style="font-size: var(--fs-2xs); font-weight: var(--fw-normal); color: var(--text-muted);">T:${formatAngka(it.stok_toko || 0)} • G:${formatAngka(it.stok_gudang || 0)}</div>` : ''}
                    </td>
                    <td class="tabular" style="text-align: right; white-space: nowrap; color: var(--text-muted);" data-label="Batas Min">
                      ${formatAngka(it.stok_min)} ${escapeHtml(it.satuan)}
                    </td>
                    <td style="text-align: center; white-space: nowrap;" data-label="Status">
                      <span class="badge ${stVal === 'habis' ? 'badge-danger' : (stVal === 'kritis' ? 'badge-warning' : 'badge-success')}">
                        ${escapeHtml(stVal.toUpperCase())}
                      </span>
                    </td>
                    ${isOwner ? `<td class="tabular" style="text-align: right; white-space: nowrap;" data-label="HPP Satuan">${formatRupiah(it.hpp)}</td>` : ''}
                    ${isOwner ? `
                      <td class="tabular" style="text-align: right; white-space: nowrap; font-weight: var(--fw-bold); color: var(--success);" data-label="Nilai Aset">
                        ${formatRupiah(it.nilai_aset || 0)}
                      </td>
                    ` : ''}
                  </tr>
                `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;

  const selStatus = $('#sel-status-stok', container);
  const inpCari = $('#inp-cari-stok', container);

  if (selStatus) {
    selStatus.addEventListener('change', () => {
      stateLaporan.filterStok.status_stok = selStatus.value;
      muatDataTabAktif(container.closest('#modul-laporan-root'));
    });
  }

  let cariTimeout;
  if (inpCari) {
    inpCari.addEventListener('input', () => {
      clearTimeout(cariTimeout);
      cariTimeout = setTimeout(() => {
        stateLaporan.filterStok.q = inpCari.value;
        muatDataTabAktif(container.closest('#modul-laporan-root'));
      }, 400);
    });
  }

  pasangPaginasiTabelLaporan(container, { perPage: 20, label: 'item stok', key: 'stok' });
}

/* ========================================================================== */
/* EKSPOR EXCEL (.XLSX) ENGINE — RAPI, BERGARIS, FORMAT RUPIAH & TOTAL       */
/* ========================================================================== */
function jalankanEksporCsv() {
  const tab = stateLaporan.tabAktif;
  const tglStr = `${stateLaporan.dari}_sd_${stateLaporan.sampai}`;
  const namaToko = store.get('pengaturan')?.nama_toko || 'GAFFI DIGITAL POS';
  const periodeLabel = `Periode: ${formatTanggal(stateLaporan.dari)} s/d ${formatTanggal(stateLaporan.sampai)}`;

  if (tab === 'dashboard' || tab === 'penjualan') {
    const data = stateLaporan.dataPenjualan;
    if (!data || !data.items || data.items.length === 0) {
      showToast('Belum ada data penjualan untuk diekspor.', 'warning');
      return;
    }
    const columns = [
      { label: 'No Nota', type: 'text', width: 22 },
      { label: 'Tanggal', type: 'center', width: 18 },
      { label: 'Kasir', type: 'text', width: 18 },
      { label: 'Pelanggan', type: 'text', width: 24 },
      { label: 'Metode Bayar', type: 'center', width: 15 },
      { label: 'Status Bayar', type: 'center', width: 14 },
      { label: 'Subtotal (Rp)', type: 'rupiah', width: 18 },
      { label: 'Diskon (Rp)', type: 'rupiah', width: 16 },
      { label: 'Total (Rp)', type: 'rupiah', width: 18 }
    ];
    let totSub = 0; let totDisk = 0; let totNet = 0;
    const rows = data.items.map((j) => {
      const sub = Number(j.subtotal || 0);
      const disk = Number(j.diskon || 0);
      const tot = Number(j.total || 0);
      totSub += sub; totDisk += disk; totNet += tot;
      return [j.no_nota || '', j.tanggal || '', j.kasir_nama || '', j.pelanggan_nama || 'Umum', j.metode_bayar || '', String(j.status_bayar || '').toUpperCase(), sub, disk, tot];
    });
    unduhLaporanExcel(`laporan_penjualan_${tglStr}.xlsx`, [{
      name: 'Penjualan',
      title: `LAPORAN PENJUALAN — ${namaToko}`,
      subtitle: `${periodeLabel} • Total ${rows.length} transaksi`,
      columns,
      rows,
      summaryRows: [{ tone: 'total', cells: [`TOTAL (${rows.length} Transaksi)`, '', '', '', '', '', totSub, totDisk, totNet] }]
    }]);
  } else if (tab === 'pembelian') {
    const data = stateLaporan.dataPembelian;
    if (!data || !data.items || data.items.length === 0) {
      showToast('Belum ada data pembelian untuk diekspor.', 'warning');
      return;
    }
    const columns = [
      { label: 'No Faktur', type: 'text', width: 22 },
      { label: 'Ref Supplier', type: 'text', width: 20 },
      { label: 'Tanggal', type: 'center', width: 16 },
      { label: 'Supplier', type: 'text', width: 24 },
      { label: 'Status Bayar', type: 'center', width: 14 },
      { label: 'Subtotal (Rp)', type: 'rupiah', width: 18 },
      { label: 'Diskon (Rp)', type: 'rupiah', width: 16 },
      { label: 'Total (Rp)', type: 'rupiah', width: 18 },
      { label: 'Dibayar (Rp)', type: 'rupiah', width: 18 },
      { label: 'Sisa Hutang (Rp)', type: 'rupiah', width: 18 }
    ];
    let totSub = 0; let totDisk = 0; let totNet = 0; let totByr = 0; let totSisa = 0;
    const rows = data.items.map((pb) => {
      const sub = Number(pb.subtotal || 0);
      const disk = Number(pb.diskon || 0);
      const tot = Number(pb.total || 0);
      const byr = Number(pb.bayar || 0);
      const sisa = Number(pb.sisa_hutang || 0);
      totSub += sub; totDisk += disk; totNet += tot; totByr += byr; totSisa += sisa;
      return [pb.no_faktur || '', pb.no_faktur_supplier || '-', pb.tanggal || '', pb.supplier_nama || '', String(pb.status_bayar || '').toUpperCase(), sub, disk, tot, byr, sisa];
    });
    unduhLaporanExcel(`laporan_pembelian_${tglStr}.xlsx`, [{
      name: 'Pembelian',
      title: `LAPORAN PEMBELIAN STOK — ${namaToko}`,
      subtitle: `${periodeLabel} • Total ${rows.length} faktur pembelian`,
      columns,
      rows,
      summaryRows: [{ tone: 'total', cells: [`TOTAL (${rows.length} Faktur)`, '', '', '', '', totSub, totDisk, totNet, totByr, totSisa] }]
    }]);
  } else if (tab === 'aruskas') {
    const data = stateLaporan.dataArusKas;
    if (!data) {
      showToast('Belum ada data arus kas untuk diekspor.', 'warning');
      return;
    }
    const columns = [
      { label: 'Pos Arus Kas', type: 'text', width: 34 },
      { label: 'Jenis Aliran', type: 'center', width: 18 },
      { label: 'Nominal (Rp)', type: 'rupiah', width: 22 }
    ];
    const rows = [
      ['Penjualan Tunai Kasir', 'Kas Masuk', Number(data.rincian_masuk.penjualan_tunai || 0)],
      ['Penjualan Transfer Bank', 'Kas Masuk', Number(data.rincian_masuk.penjualan_transfer || 0)],
      ['Penjualan QRIS', 'Kas Masuk', Number(data.rincian_masuk.penjualan_qris || 0)],
      ['Pelunasan Piutang Pelanggan', 'Kas Masuk', Number((data.rincian_masuk.piutang_tunai || 0) + (data.rincian_masuk.piutang_transfer || 0) + (data.rincian_masuk.piutang_qris || 0))],
      ['Pembayaran Kasbon Pegawai', 'Kas Masuk', Number((data.rincian_masuk.kasbon_bayar_tunai || 0) + (data.rincian_masuk.kasbon_bayar_bank || 0))],
      { tone: 'total', cells: ['TOTAL KAS MASUK', 'Subtotal Masuk', Number(data.ringkasan.total_kas_masuk || 0)] },
      ['Pembelian Stok Tunai', 'Kas Keluar', Number(data.rincian_keluar.pembelian_tunai || 0)],
      ['Pembayaran Hutang Supplier', 'Kas Keluar', Number((data.rincian_keluar.hutang_tunai || 0) + (data.rincian_keluar.hutang_transfer || 0))],
      ['Biaya Operasional Toko', 'Kas Keluar', Number((data.rincian_keluar.biaya_operasional_tunai || 0) + (data.rincian_keluar.biaya_operasional_bank || 0))],
      ['Kasbon Pegawai Cair', 'Kas Keluar', Number((data.rincian_keluar.kasbon_keluar_tunai || 0) + (data.rincian_keluar.kasbon_keluar_bank || 0))],
      ['Refund Retur Tunai', 'Kas Keluar', Number(data.rincian_keluar.refund_retur_tunai || 0)],
      { tone: 'total', cells: ['TOTAL KAS KELUAR', 'Subtotal Keluar', Number(data.ringkasan.total_kas_keluar || 0)] }
    ];
    unduhLaporanExcel(`laporan_arus_kas_${tglStr}.xlsx`, [{
      name: 'Arus_Kas',
      title: `LAPORAN ARUS KAS — ${namaToko}`,
      subtitle: periodeLabel,
      columns,
      rows,
      summaryRows: [{ tone: 'highlight', cells: ['ARUS KAS BERSIH (MASUK - KELUAR)', 'Saldo Bersih', Number(data.ringkasan.arus_kas_bersih || 0)] }]
    }]);
  } else if (tab === 'labarugi') {
    const data = stateLaporan.dataLabaRugi;
    if (!data) {
      showToast('Belum ada data laba rugi untuk diekspor.', 'warning');
      return;
    }
    const columns = [
      { label: 'Komponen Laba Rugi', type: 'text', width: 32 },
      { label: 'Nilai (Rp)', type: 'rupiah', width: 22 },
      { label: 'Keterangan', type: 'text', width: 34 }
    ];
    const rows = [
      ['Penjualan Kotor', Number(data.ringkasan.omset_kotor || 0), 'Total penjualan sebelum potongan diskon'],
      ['Potongan Diskon', Number(data.ringkasan.total_diskon || 0), 'Diskon faktur dan per barang'],
      ['Penjualan Bersih', Number(data.ringkasan.omset_bersih || 0), 'Penjualan setelah dikurangi diskon'],
      ['Total Modal Pokok Terjual (HPP)', Number(data.ringkasan.total_hpp || 0), 'Harga modal barang saat transaksi'],
      ['Laba Kotor Sebelum Retur', Number(data.ringkasan.laba_kotor_sebelum_retur || 0), 'Keuntungan jual sebelum retur'],
      ['Retur Penjualan', Number(data.ringkasan.total_retur_penjualan || 0), 'Barang dikembalikan pelanggan'],
      { tone: 'total', cells: ['Laba Kotor Bersih Akhir', Number(data.ringkasan.laba_kotor_bersih || 0), `Margin Kotor: ${data.ringkasan.margin_persen || 0}%`] },
      ['Biaya Operasional', Number(data.ringkasan.total_biaya_operasional || 0), 'Pengeluaran operasional toko'],
      ['Kerugian Barang Rusak', Number(data.ringkasan.total_kerugian_rusak || 0), 'Barang rusak / susut disetujui']
    ];
    unduhLaporanExcel(`laporan_laba_rugi_${tglStr}.xlsx`, [{
      name: 'Laba_Rugi',
      title: `LAPORAN LABA RUGI — ${namaToko}`,
      subtitle: periodeLabel,
      columns,
      rows,
      summaryRows: [{ tone: 'highlight', cells: ['LABA BERSIH RIIL', Number(data.ringkasan.laba_bersih_riil || 0), `Margin Bersih: ${data.ringkasan.margin_bersih_persen || 0}%`] }]
    }]);
  } else if (tab === 'stok') {
    const data = stateLaporan.dataStokValuasi;
    if (!data || !data.items || data.items.length === 0) {
      showToast('Belum ada data stok untuk diekspor.', 'warning');
      return;
    }
    const columns = [
      { label: 'SKU', type: 'text', width: 18 },
      { label: 'Barcode', type: 'text', width: 18 },
      { label: 'Nama Barang', type: 'text', width: 34 },
      { label: 'Kategori', type: 'text', width: 20 },
      { label: 'Satuan', type: 'center', width: 10 },
      { label: 'Stok Toko', type: 'qty', width: 12 },
      { label: 'Stok Gudang', type: 'qty', width: 13 },
      { label: 'Stok Total', type: 'qty', width: 12 },
      { label: 'Stok Min', type: 'qty', width: 11 },
      { label: 'Status', type: 'center', width: 12 },
      { label: 'HPP (Rp)', type: 'rupiah', width: 16 },
      { label: 'Nilai Aset (Rp)', type: 'rupiah', width: 20 }
    ];
    let totStok = 0; let totAset = 0;
    const rows = data.items.map((it) => {
      const sToko = Number(it.stok_toko !== undefined ? it.stok_toko : (it.stok || 0));
      const sGdg = Number(it.stok_gudang || 0);
      const sTot = Number(it.stok || 0);
      const aset = Number(it.nilai_aset || 0);
      totStok += sTot; totAset += aset;
      return [
        it.sku || '',
        it.barcode || '',
        it.nama || '',
        it.kategori || '',
        it.satuan || '',
        sToko,
        sGdg,
        sTot,
        Number(it.stok_min || 0),
        String(it.status || it.status_stok || (sTot <= 0 ? 'habis' : 'aman')).toUpperCase(),
        it.hpp !== undefined && it.hpp !== null && it.hpp !== '' ? Number(it.hpp) : '',
        aset
      ];
    });
    unduhLaporanExcel(`valuasi_persediaan_stok_${tglStr}.xlsx`, [{
      name: 'Valuasi_Stok',
      title: `VALUASI PERSEDIAAN STOK — ${namaToko}`,
      subtitle: `${periodeLabel} • Total ${rows.length} item persediaan`,
      columns,
      rows,
      summaryRows: [{ tone: 'highlight', cells: [`TOTAL (${rows.length} Item)`, '', '', '', '', '', '', totStok, '', '', '', totAset] }]
    }]);
  } else if (tab === 'shift') {
    const data = stateLaporan.dataShift;
    if (!data || !data.items || data.items.length === 0) {
      showToast('Belum ada data shift kasir untuk diekspor.', 'warning');
      return;
    }
    const columns = [
      { label: 'No Shift', type: 'text', width: 20 },
      { label: 'Kasir', type: 'text', width: 18 },
      { label: 'Waktu Buka', type: 'center', width: 19 },
      { label: 'Waktu Tutup', type: 'center', width: 19 },
      { label: 'Status', type: 'center', width: 12 },
      { label: 'Modal Awal (Rp)', type: 'rupiah', width: 17 },
      { label: 'Jumlah Nota', type: 'qty', width: 13 },
      { label: 'Omset Shift (Rp)', type: 'rupiah', width: 18 },
      { label: 'Kas Sistem (Rp)', type: 'rupiah', width: 18 },
      { label: 'Kas Fisik (Rp)', type: 'rupiah', width: 18 },
      { label: 'Selisih (Rp)', type: 'rupiah', width: 16 },
      { label: 'Catatan Tutup', type: 'text', width: 26 }
    ];
    let totNota = 0; let totOmset = 0; let totSelisih = 0;
    const rows = data.items.map((sh) => {
      const nNota = Number(sh.total_transaksi || 0);
      const omset = Number(sh.total_penjualan || 0);
      const selisih = sh.status === 'ditutup' ? Number(sh.selisih || 0) : '';
      totNota += nNota; totOmset += omset;
      if (typeof selisih === 'number') totSelisih += selisih;
      return [
        sh.no_shift || '',
        sh.kasir_nama || '',
        sh.waktu_buka || '',
        sh.waktu_tutup || '-',
        String(sh.status || '').toUpperCase(),
        Number(sh.modal_awal || 0),
        nNota,
        omset,
        Number(sh.kas_sistem || 0),
        sh.status === 'ditutup' ? Number(sh.kas_fisik || 0) : '',
        selisih,
        sh.catatan_tutup || ''
      ];
    });
    unduhLaporanExcel(`laporan_shift_kasir_${tglStr}.xlsx`, [{
      name: 'Shift_Kasir',
      title: `LAPORAN AUDIT SHIFT KASIR — ${namaToko}`,
      subtitle: `${periodeLabel} • Total ${rows.length} shift`,
      columns,
      rows,
      summaryRows: [{ tone: 'total', cells: [`TOTAL (${rows.length} Shift)`, '', '', '', '', '', totNota, totOmset, '', '', totSelisih, ''] }]
    }]);
  } else if (tab === 'pengiriman') {
    const data = stateLaporan.dataPengiriman;
    if (!data || !data.items || data.items.length === 0) {
      showToast('Belum ada data antrean pengiriman untuk diekspor.', 'warning');
      return;
    }
    const labelStatusKirim = (st) => ({
      belum_dikirim: 'Menunggu Kirim',
      diantar: 'Sedang Diantar',
      sebagian: 'Kirim Sebagian',
      selesai: 'Selesai',
      diretur: 'Diretur Penuh'
    }[st] || String(st || '-'));
    const columns = [
      { label: 'No Nota', type: 'text', width: 22 },
      { label: 'Tanggal', type: 'center', width: 18 },
      { label: 'Pelanggan', type: 'text', width: 22 },
      { label: 'No HP', type: 'text', width: 16 },
      { label: 'Alamat Pengiriman', type: 'text', width: 32 },
      { label: 'Daftar Muatan Barang', type: 'text', width: 36 },
      { label: 'Sisa Kirim (Unit)', type: 'qty', width: 15 },
      { label: 'Status Kirim', type: 'center', width: 16 },
      { label: 'Ongkos Kirim (Rp)', type: 'rupiah', width: 18 },
      { label: 'Total Nota (Rp)', type: 'rupiah', width: 18 }
    ];
    let totOngkir = 0; let totNotaRp = 0; let totSisa = 0;
    const rows = data.items.map((k) => {
      const daftarMuatan = (k.items || [])
        .map((it) => `${it.nama || '-'} (${formatQty(it.qty || 0)} ${it.satuan || ''})`)
        .join('; ');
      const ongkir = Number(k.ongkir || 0);
      const totalRp = Number(k.total || 0);
      const sisaUnit = Number(k.total_qty_sisa || 0);
      totOngkir += ongkir; totNotaRp += totalRp; totSisa += sisaUnit;
      return [
        k.no_nota || '',
        k.tanggal || '',
        k.pelanggan_nama || 'Umum',
        k.pelanggan_hp || '-',
        k.alamat_kirim || '-',
        daftarMuatan || '-',
        sisaUnit,
        labelStatusKirim(k.status_antar),
        ongkir,
        totalRp
      ];
    });
    unduhLaporanExcel(`laporan_pengiriman_${tglStr}.xlsx`, [{
      name: 'Pengiriman',
      title: `REKAP ANTREAN PENGIRIMAN & SURAT JALAN — ${namaToko}`,
      subtitle: `${periodeLabel} • Total ${rows.length} nota pengiriman`,
      columns,
      rows,
      summaryRows: [{ tone: 'total', cells: [`TOTAL (${rows.length} Pengiriman)`, '', '', '', '', '', totSisa, '', totOngkir, totNotaRp] }]
    }]);
  }
}

/* ========================================================================== */
/* 7. RENDER TAB: RIWAYAT & AUDIT SHIFT KASIR (Z-REPORT)                      */
/* ========================================================================== */
function renderTabShiftKasir(container, data, rootContainer) {
  const r = (data && data.ringkasan) || {};
  const items = (data && Array.isArray(data.items)) ? data.items : [];
  const totalSelisih = Number(r.total_selisih || 0);
  const warnaSelisih = totalSelisih === 0 ? 'var(--success)' : (totalSelisih > 0 ? 'var(--info)' : 'var(--danger)');
  const iconClsSelisih = totalSelisih === 0 ? 'icon-emerald' : (totalSelisih > 0 ? 'icon-blue' : 'icon-rose');
  const teksSelisihTotal = totalSelisih === 0
    ? 'Rp 0 (Pas)'
    : (totalSelisih > 0 ? `+${formatRupiah(totalSelisih)}` : `-${formatRupiah(Math.abs(totalSelisih))}`);

  // Visualisasi Shift Kasir: Donat Disiplin Laci & Grafik Omset per Kasir
  const donutDisiplinShiftHtml = renderDonutChart({
    items: [
      { label: 'Pas (Rp 0)', value: Number(r.jumlah_pas || 0), color: 'var(--success)', sub: 'Sesuai sistem' },
      { label: 'Lebih (+)', value: Number(r.jumlah_lebih || 0), color: 'var(--info)', sub: 'Kas fisik > sistem' },
      { label: 'Kurang (-)', value: Number(r.jumlah_kurang || 0), color: 'var(--danger)', sub: 'Perlu cek kasir' },
      { label: 'Shift Aktif', value: Number(r.shift_aktif || 0), color: 'var(--warning)', sub: 'Belum ditutup' }
    ],
    centerLabel: 'Total Shift',
    centerValue: `${formatAngka(r.total_shift || items.length)}`,
    valueFormatter: (v) => `${formatAngka(v)} shift`,
    emptyText: 'Belum ada data shift pada periode ini'
  });

  const shiftKasirMap = new Map();
  items.forEach((sh) => {
    const nama = String(sh.kasir_nama || 'Kasir').trim() || 'Kasir';
    const cur = shiftKasirMap.get(nama) || { label: nama, value: 0, count: 0 };
    cur.value += Math.max(0, Number(sh.total_penjualan || 0));
    cur.count++;
    shiftKasirMap.set(nama, cur);
  });

  const barShiftKasirHtml = renderHorizontalBars({
    items: Array.from(shiftKasirMap.values())
      .sort((a, b) => b.value - a.value)
      .map((k, idx) => ({
        label: k.label,
        value: k.value,
        sub: `(${formatAngka(k.count)} shift)`,
        color: CHART_PALETTE[idx % CHART_PALETTE.length]
      })),
    emptyText: 'Belum ada omset shift untuk dibandingkan',
    maxItems: 6
  });

  container.innerHTML = `
    <div class="stack" style="gap: var(--sp-4);">
      <div class="card-grid stat-grid" style="grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));">
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Total Shift Kasir</span>
            <div class="stat-card-icon icon-blue">${ICONS.cashier}</div>
          </div>
          <div class="stat-card-value mono">${formatAngka(r.total_shift || 0)} Shift</div>
          <div class="stat-card-desc">${r.shift_aktif || 0} aktif • ${r.shift_ditutup || 0} ditutup</div>
        </div>

        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Total Omset Bersih Shift</span>
            <div class="stat-card-icon icon-purple">${ICONS.chart}</div>
          </div>
          <div class="stat-card-value mono" style="color: var(--primary);">${formatRupiah(r.total_omset || 0)}</div>
          <div class="stat-card-desc" style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
            <span>Akumulasi penjualan bersih shift</span>
            ${Number(r.total_retur_penjualan || 0) > 0 ? `<span class="badge badge-warning">Retur -${formatRupiah(r.total_retur_penjualan)}</span>` : ''}
          </div>
        </div>

        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Kas Fisik Disetor</span>
            <div class="stat-card-icon icon-emerald">${ICONS.wallet}</div>
          </div>
          <div class="stat-card-value mono">${formatRupiah(r.total_kas_fisik || 0)}</div>
          <div class="stat-card-desc">Dari ${r.shift_ditutup || 0} shift ditutup</div>
        </div>

        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Selisih Laci</span>
            <div class="stat-card-icon ${iconClsSelisih}">${ICONS.checkCircle}</div>
          </div>
          <div class="stat-card-value mono" style="color: ${warnaSelisih};">${teksSelisihTotal}</div>
          <div class="stat-card-desc">${r.jumlah_pas || 0} pas • ${r.jumlah_lebih || 0} lebih • ${r.jumlah_kurang || 0} kurang</div>
        </div>
      </div>

      <!-- Visualisasi Audit Shift Kasir -->
      <div class="card-grid" style="grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${ICONS.checkCircle} Diagram Disiplin Laci Shift</h3>
          </div>
          <div class="card-body">${donutDisiplinShiftHtml}</div>
        </div>
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${ICONS.users} Omset Shift per Kasir</h3>
          </div>
          <div class="card-body">${barShiftKasirHtml}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header" style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--sp-3);">
          <div>
            <h3 class="card-title" style="margin: 0;">${ICONS.cashier} Audit &amp; Riwayat Shift Kasir</h3>
            <p class="text-xs text-muted" style="margin: 2px 0 0;">Pantau modal awal, kas sistem, uang fisik disetor, dan selisih laci</p>
          </div>
          <div class="card-filter-inline no-print">
            <select id="sel-filter-status-shift" class="select select-sm">
              <option value="semua" ${stateLaporan.filterShift.status === 'semua' ? 'selected' : ''}>Semua Status</option>
              <option value="aktif" ${stateLaporan.filterShift.status === 'aktif' ? 'selected' : ''}>Shift Aktif</option>
              <option value="ditutup" ${stateLaporan.filterShift.status === 'ditutup' ? 'selected' : ''}>Sudah Ditutup</option>
            </select>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-csv-shift" style="display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0;">
              ${ICONS.download}
              <span>Excel</span>
            </button>
          </div>
        </div>

        <div class="card-body" style="padding: 0;">
          ${items.length === 0 ? `
            <div class="empty-state" style="padding: var(--sp-6);">
              ${ICONS.cashier}
              <p class="text-muted text-sm">Belum ada catatan buka/tutup shift pada periode ini.</p>
            </div>
          ` : `
            <div class="table-wrap">
              <table class="table table-card-2col">
                <thead>
                  <tr>
                    <th style="white-space: nowrap;">No. Shift</th>
                    <th>Kasir</th>
                    <th style="white-space: nowrap;">Waktu Shift</th>
                    <th class="text-right" style="white-space: nowrap;">Modal Awal</th>
                    <th class="text-right" style="white-space: nowrap;">Kas Sistem</th>
                    <th class="text-right" style="white-space: nowrap;">Kas Fisik</th>
                    <th class="text-right" style="white-space: nowrap;">Selisih</th>
                    <th style="white-space: nowrap;">Status</th>
                    <th class="text-right no-print" style="white-space: nowrap;">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  ${items.map((sh) => {
    const isAktif = sh.status === 'aktif';
    const sel = Number(sh.selisih || 0);
    const badgeSelisih = isAktif
      ? '<span class="text-muted text-xs">Berjalan</span>'
      : (sel === 0
        ? '<span class="badge badge-success mono">PAS Rp 0</span>'
        : (sel > 0
          ? `<span class="badge badge-info mono">+${formatRupiah(sel)}</span>`
          : `<span class="badge badge-danger mono">-${formatRupiah(Math.abs(sel))}</span>`));
    return `
                      <tr>
                        <td data-label="No. Shift">
                          <div class="cell-stack">
                            <div class="fw-bold mono text-sm" style="white-space: nowrap;">${escapeHtml(sh.no_shift)}</div>
                            <div class="text-xs text-muted">${sh.total_transaksi || 0} nota aktif • Omset ${formatRupiah(sh.total_penjualan || 0)}</div>
                            ${Number(sh.total_retur_penjualan || 0) > 0 ? `<div class="text-2xs text-danger">Retur -${formatRupiah(sh.total_retur_penjualan)}</div>` : ''}
                          </div>
                        </td>
                        <td data-label="Kasir">
                          <div class="cell-stack">
                            <div class="fw-semibold">${escapeHtml(sh.kasir_nama || '-')}</div>
                            ${sh.catatan_tutup ? `<div class="text-xs text-muted">${escapeHtml(sh.catatan_tutup)}</div>` : ''}
                          </div>
                        </td>
                        <td data-label="Waktu Shift">
                          <div class="cell-stack">
                            <div class="text-xs mono" style="white-space: nowrap;">Buka: ${escapeHtml(formatTanggal(sh.waktu_buka, true))}</div>
                            <div class="text-xs mono text-muted" style="white-space: nowrap;">Tutup: ${sh.waktu_tutup ? escapeHtml(formatTanggal(sh.waktu_tutup, true)) : '-'}</div>
                          </div>
                        </td>
                        <td data-label="Modal Awal" class="text-right mono tabular" style="white-space: nowrap;">${formatRupiah(sh.modal_awal || 0)}</td>
                        <td data-label="Kas Sistem" class="text-right mono tabular fw-semibold" style="white-space: nowrap;">${formatRupiah(sh.kas_sistem || 0)}</td>
                        <td data-label="Kas Fisik" class="text-right mono tabular fw-semibold" style="white-space: nowrap;">${isAktif ? '-' : formatRupiah(sh.kas_fisik || 0)}</td>
                        <td data-label="Selisih" class="text-right" style="white-space: nowrap;">${badgeSelisih}</td>
                        <td data-label="Status" style="white-space: nowrap;">
                          ${isAktif
        ? '<span class="badge badge-warning">Aktif</span>'
        : '<span class="badge badge-secondary">Ditutup</span>'}
                        </td>
                        <td data-label="Aksi" class="text-right no-print">
                          <div class="table-actions">
                            <button type="button" class="btn btn-secondary btn-sm btn-cetak-shift-lap" data-id="${escapeHtml(sh.id)}" title="Cetak Rekap Shift">
                              ${ICONS.printer}
                              <span>${isAktif ? 'Cetak X' : 'Cetak Z'}</span>
                            </button>
                            ${isAktif ? `
                              <button type="button" class="btn btn-primary btn-sm btn-tutup-paksa-shift" data-id="${escapeHtml(sh.id)}" title="Tutup Shift Kasir Ini">
                                Tutup Shift
                              </button>
                            ` : ''}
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
      </div>
    </div>
  `;

  $('#sel-filter-status-shift', container)?.addEventListener('change', (e) => {
    stateLaporan.filterShift.status = e.target.value;
    muatDataTabAktif(rootContainer);
  });

  $('#btn-csv-shift', container)?.addEventListener('click', () => jalankanEksporCsv());

  $$('.btn-cetak-shift-lap', container).forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const sh = items.find((x) => x.id === id);
      if (sh) {
        bukaModalPilihanCetakShift({
          ...sh,
          kasir: { id: sh.kasir_id, nama: sh.kasir_nama },
          tipe_laporan: sh.status === 'ditutup' ? 'Z-REPORT' : 'X-REPORT'
        });
      }
    });
  });

  $$('.btn-tutup-paksa-shift', container).forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const sh = items.find((x) => x.id === id);
      if (sh) bukaModalTutupShiftAdmin(sh, rootContainer);
    });
  });

  pasangPaginasiTabelLaporan(container, { perPage: 20, label: 'shift kasir', key: 'shift' });
}

function bukaModalTutupShiftAdmin(sh, rootContainer) {
  const kasSistem = Math.round(Number(sh.kas_sistem || 0));
  const modal = showModal({
    title: `Tutup Shift ${sh.no_shift}`,
    size: 'sm',
    body: `
      <div class="stack" style="gap: var(--sp-3);">
        <div style="background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius-md); padding: var(--sp-3);">
          <div class="text-xs text-muted">Kasir: <strong>${escapeHtml(sh.kasir_nama || '-')}</strong></div>
          <div class="text-xs text-muted">Waktu Buka: ${escapeHtml(formatTanggal(sh.waktu_buka, true))}</div>
          <div class="fw-bold mono" style="color: var(--primary); margin-top: 4px;">Kas Sistem: ${formatRupiah(kasSistem)}</div>
        </div>
        <div>
          <label class="form-label required text-xs fw-bold" for="inp-admin-kas-fisik">Uang Fisik di Laci (Rp)</label>
          <div class="input-prefix">
            <span>Rp</span>
            <input type="text" inputmode="numeric" data-rupiah="true" id="inp-admin-kas-fisik" class="input fw-bold mono" value="${formatRupiah(kasSistem).replace('Rp ', '')}" autocomplete="off" />
          </div>
        </div>
        <div>
          <label class="form-label text-xs fw-semibold" for="inp-admin-catatan-shift">Catatan Tutup Shift</label>
          <textarea id="inp-admin-catatan-shift" class="input" rows="2" placeholder="Wajib diisi bila terdapat selisih kas..."></textarea>
        </div>
      </div>
    `,
    footer: `
      <div class="row" style="width: 100%; justify-content: flex-end; gap: var(--sp-2);">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-batal-tutup-admin">Batal</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-simpan-tutup-admin">Tutup Shift</button>
      </div>
    `
  });

  const inpFisik = modal.el.querySelector('#inp-admin-kas-fisik');
  inpFisik?.addEventListener('input', () => {
    const raw = inpFisik.value.replace(/[^\d]/g, '');
    inpFisik.value = raw ? formatRupiah(parseInt(raw, 10)).replace('Rp ', '') : '';
  });

  modal.el.querySelector('#btn-batal-tutup-admin')?.addEventListener('click', () => modal.close());

  const btnSimpan = modal.el.querySelector('#btn-simpan-tutup-admin');
  btnSimpan?.addEventListener('click', async () => {
    const rawStr = (inpFisik?.value || '').replace(/[^\d]/g, '');
    if (!rawStr) {
      showToast('Uang fisik di laci wajib diisi.', 'warning');
      return;
    }
    const kasFisik = parseInt(rawStr, 10);
    const catatan = (modal.el.querySelector('#inp-admin-catatan-shift')?.value || '').trim();
    const sel = kasFisik - kasSistem;
    if (sel !== 0 && !catatan) {
      showToast('Terdapat selisih kas. Catatan wajib diisi.', 'warning');
      return;
    }
    const ok = await showConfirm({
      title: 'Konfirmasi Tutup Shift',
      message: `Tutup shift ${sh.no_shift} milik ${sh.kasir_nama} dengan kas fisik ${formatRupiah(kasFisik)}?`,
      confirmText: 'Ya, Tutup',
      danger: sel < 0
    });
    if (!ok) return;

    btnSimpan.disabled = true;
    btnSimpan.textContent = 'Menyimpan...';
    try {
      const res = await kirimRequest('shift.tutup', { id: sh.id, kas_fisik: kasFisik, catatan });
      if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal menutup shift');
      showToast(res.data?.pesan || 'Shift berhasil ditutup!', 'success');
      modal.close();
      muatDataTabAktif(rootContainer);
      if (res.data && res.data.ringkasan) {
        bukaModalPilihanCetakShift(res.data.ringkasan);
      }
    } catch (err) {
      showToast(err.message || 'Gagal menutup shift', 'error');
      btnSimpan.disabled = false;
      btnSimpan.textContent = 'Tutup Shift';
    }
  });
}

/* ========================================================================== */
/* 8. RENDER TAB: ANTREAN PENGIRIMAN, SURAT JALAN & KIRIM BERTAHAP            */
/* ========================================================================== */
function renderTabPengiriman(container, data, rootContainer) {
  const r = (data && data.ringkasan) || {};
  const items = (data && Array.isArray(data.items)) ? data.items : [];

  const badgeStatusAntar = (st) => {
    if (st === 'belum_dikirim') return '<span class="badge badge-warning">Menunggu Kirim</span>';
    if (st === 'diantar') return '<span class="badge badge-info">Sedang Diantar</span>';
    if (st === 'sebagian') return '<span class="badge badge-primary">Kirim Sebagian</span>';
    if (st === 'selesai') return '<span class="badge badge-success">Selesai</span>';
    if (st === 'diretur') return '<span class="badge badge-danger">Diretur Penuh</span>';
    return `<span class="badge badge-secondary">${escapeHtml(st || '-')}</span>`;
  };

  // Visualisasi Status Antrean Pengiriman
  const jmlDireturAntar = items.filter((k) => k.status_antar === 'diretur' || k.status_retur === 'penuh').length;
  const totalAntrean = Number(r.total_antrean || items.length || 0);
  const donutPengirimanHtml = renderDonutChart({
    items: [
      { label: 'Selesai Diterima', value: Number(r.selesai || 0), color: 'var(--success)' },
      { label: 'Sedang Diantar', value: Number(r.diantar || 0), color: 'var(--info)' },
      { label: 'Kirim Sebagian (Bon)', value: Number(r.sebagian || 0), color: 'var(--primary)' },
      { label: 'Menunggu Kirim', value: Number(r.belum_dikirim || 0), color: 'var(--warning)' },
      { label: 'Diretur Penuh', value: jmlDireturAntar, color: 'var(--danger)' }
    ],
    centerLabel: 'Pengiriman',
    centerValue: `${formatAngka(totalAntrean)} nota`,
    valueFormatter: (v) => `${formatAngka(v)} nota`,
    emptyText: 'Belum ada antrean pengiriman pada periode ini'
  });

  container.innerHTML = `
    <div class="stack" style="gap: var(--sp-4);">
      <div class="card-grid stat-grid" style="grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));">
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Menunggu Kirim</span>
            <div class="stat-card-icon icon-amber">${ICONS.package}</div>
          </div>
          <div class="stat-card-value mono" style="color: var(--warning);">${formatAngka(r.belum_dikirim || 0)} Nota</div>
          <div class="stat-card-desc">Siap muat &amp; Surat Jalan</div>
        </div>

        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Sedang Diantar</span>
            <div class="stat-card-icon icon-blue">${ICONS.truck}</div>
          </div>
          <div class="stat-card-value mono" style="color: var(--info);">${formatAngka(r.diantar || 0)} Nota</div>
          <div class="stat-card-desc">Dalam perjalanan proyek</div>
        </div>

        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Kirim Sebagian</span>
            <div class="stat-card-icon icon-purple">${ICONS.clipboard}</div>
          </div>
          <div class="stat-card-value mono" style="color: var(--primary);">${formatAngka(r.sebagian || 0)} Nota</div>
          <div class="stat-card-desc">Bon barang / sisa antar</div>
        </div>

        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Selesai Diterima</span>
            <div class="stat-card-icon icon-emerald">${ICONS.checkCircle}</div>
          </div>
          <div class="stat-card-value mono" style="color: var(--success);">${formatAngka(r.selesai || 0)} Nota</div>
          <div class="stat-card-desc">Total ${formatAngka(r.total_antrean || 0)} pengiriman</div>
        </div>
      </div>

      <!-- Visualisasi Progress Antrean Pengiriman -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${ICONS.truck} Diagram Status Pengiriman &amp; Penyelesaian</h3>
        </div>
        <div class="card-body">${donutPengirimanHtml}</div>
      </div>

      <div class="card">
        <div class="card-header" style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--sp-3);">
          <div>
            <h3 class="card-title" style="margin: 0;">${ICONS.truck} Antrean Pengiriman &amp; Surat Jalan</h3>
            <p class="text-xs text-muted" style="margin: 2px 0 0;">Cetak Surat Jalan tanpa harga, Faktur Besar A5, &amp; kirim bertahap</p>
          </div>
          <div class="card-filter-inline no-print">
            <select id="sel-filter-status-antar" class="select select-sm">
              <option value="semua" ${stateLaporan.filterPengiriman.status_antar === 'semua' ? 'selected' : ''}>Semua Status</option>
              <option value="belum_dikirim" ${stateLaporan.filterPengiriman.status_antar === 'belum_dikirim' ? 'selected' : ''}>Menunggu Kirim</option>
              <option value="diantar" ${stateLaporan.filterPengiriman.status_antar === 'diantar' ? 'selected' : ''}>Sedang Diantar</option>
              <option value="sebagian" ${stateLaporan.filterPengiriman.status_antar === 'sebagian' ? 'selected' : ''}>Kirim Sebagian (Bon)</option>
              <option value="selesai" ${stateLaporan.filterPengiriman.status_antar === 'selesai' ? 'selected' : ''}>Selesai</option>
              <option value="diretur" ${stateLaporan.filterPengiriman.status_antar === 'diretur' ? 'selected' : ''}>Diretur Penuh</option>
            </select>
          </div>
        </div>

        <div class="card-body" style="padding: 0;">
          ${items.length === 0 ? `
            <div class="empty-state" style="padding: var(--sp-6);">
              ${ICONS.truck}
              <p class="text-muted text-sm">Belum ada antrean pengiriman pada periode dan filter ini.</p>
            </div>
          ` : `
            <div class="table-wrap">
              <table class="table table-card-2col">
                <thead>
                  <tr>
                    <th>No. Nota</th>
                    <th>Pelanggan &amp; Alamat</th>
                    <th>Muatan Barang</th>
                    <th>Status</th>
                    <th class="text-right no-print">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  ${items.map((k) => {
    const isDireturPenuh = k.status_antar === 'diretur' || k.status_retur === 'penuh';
    const isDireturSebagian = !isDireturPenuh && k.status_retur === 'sebagian';
    const noReturStr = Array.isArray(k.daftar_no_retur) && k.daftar_no_retur.length ? k.daftar_no_retur.join(', ') : '';
    const semuaIt = k.items || [];
    const itBelumKirim = semuaIt.filter((it) => Number(it.sisa_kirim || 0) > 0);
    const jmlSudahBawa = semuaIt.length - itBelumKirim.length;
    const sumberTampil = itBelumKirim.length > 0 ? itBelumKirim : semuaIt;
    const ringkasItem = sumberTampil.slice(0, 2).map((it) => {
      const qShow = itBelumKirim.length > 0 ? it.sisa_kirim : it.qty;
      return `${escapeHtml(it.nama)} (${formatQty(qShow)} ${escapeHtml(it.satuan || '')})`;
    }).join(', ');
    const ekstraItem = sumberTampil.length > 2 ? ` +${sumberTampil.length - 2} lainnya` : '';
    return `
                      <tr style="${isDireturPenuh ? 'opacity: 0.65; background: var(--bg-surface-variant);' : ''}">
                        <td data-label="No. Nota">
                          <div class="cell-stack">
                            <div class="fw-bold mono text-sm" style="white-space: nowrap; ${isDireturPenuh ? 'text-decoration: line-through;' : ''}">${escapeHtml(k.no_nota)}</div>
                            ${noReturStr ? `<div class="text-2xs mono text-danger">Retur: ${escapeHtml(noReturStr)}</div>` : ''}
                            <div class="text-xs text-muted" style="white-space: nowrap;">${escapeHtml(formatTanggal(k.tanggal, true))}</div>
                          </div>
                        </td>
                        <td data-label="Pelanggan & Alamat">
                          <div class="cell-stack">
                            <div class="fw-semibold">${escapeHtml(k.pelanggan_nama || 'Umum')}${k.pelanggan_hp ? ` <span class="text-xs text-muted mono">(${escapeHtml(k.pelanggan_hp)})</span>` : ''}</div>
                            <div class="text-xs text-muted">${escapeHtml(k.alamat_kirim || '-')}</div>
                          </div>
                        </td>
                        <td data-label="Muatan Barang">
                          <div class="cell-stack">
                            <div class="text-xs" style="${isDireturPenuh ? 'text-decoration: line-through; color: var(--text-muted);' : ''}">${ringkasItem}${ekstraItem}</div>
                            ${isDireturPenuh ? `<div class="text-xs fw-semibold text-danger">Pengiriman dibatalkan karena retur penuh (0 unit dikirim)</div>` : (k.total_qty_sisa > 0 ? `<div class="text-xs fw-semibold text-warning">Sisa kirim: ${formatQty(k.total_qty_sisa)} unit${jmlSudahBawa > 0 ? ` (${jmlSudahBawa} item sudah dibawa)` : ''}</div>` : '')}
                          </div>
                        </td>
                        <td data-label="Status">
                          <div class="cell-stack" style="gap: 3px; align-items: flex-start;">
                            ${badgeStatusAntar(k.status_antar)}
                            ${isDireturSebagian ? `<span class="badge badge-warning badge-xs">Diretur Sebagian</span>` : ''}
                          </div>
                        </td>
                        <td data-label="Aksi" class="text-right no-print">
                          <div class="table-actions">
                            ${!isDireturPenuh ? `
                              <button type="button" class="btn btn-secondary btn-sm btn-sj-antrean" data-id="${escapeHtml(k.id)}" title="Cetak Surat Jalan (Tanpa Harga)">
                                ${ICONS.truck}
                                <span>Surat Jalan</span>
                              </button>
                            ` : ''}
                            <button type="button" class="btn btn-secondary btn-sm btn-faktur-antrean" data-id="${escapeHtml(k.id)}" title="Cetak Faktur Besar A5">
                              ${ICONS.clipboard}
                              <span>Faktur A5</span>
                            </button>
                            ${!isDireturPenuh ? `
                              <button type="button" class="btn btn-primary btn-sm btn-update-antrean" data-id="${escapeHtml(k.id)}" title="Update Status & Kirim Bertahap">
                                ${ICONS.edit}
                                <span>Update</span>
                              </button>
                            ` : ''}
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
      </div>
    </div>
  `;

  $('#sel-filter-status-antar', container)?.addEventListener('change', (e) => {
    stateLaporan.filterPengiriman.status_antar = e.target.value;
    muatDataTabAktif(rootContainer);
  });

  const ambilDetailDanJalankan = async (id, fn) => {
    try {
      const res = await kirimRequest('penjualan.detail', { id });
      if (!res || !res.ok || !res.data) throw new Error((res && res.error) || 'Gagal memuat detail nota');
      fn(res.data);
    } catch (err) {
      showToast(err.message || 'Gagal memuat detail nota', 'error');
    }
  };

  $$('.btn-sj-antrean', container).forEach((btn) => {
    btn.addEventListener('click', () => {
      ambilDetailDanJalankan(btn.getAttribute('data-id'), (d) => bukaModalCetakSuratJalan(d));
    });
  });

  $$('.btn-faktur-antrean', container).forEach((btn) => {
    btn.addEventListener('click', () => {
      ambilDetailDanJalankan(btn.getAttribute('data-id'), (d) => cetakFakturA5(d));
    });
  });

  $$('.btn-update-antrean', container).forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = items.find((x) => x.id === btn.getAttribute('data-id'));
      if (target) bukaModalUpdatePengiriman(target, rootContainer);
    });
  });

  pasangPaginasiTabelLaporan(container, { perPage: 20, label: 'antrean pengiriman', key: 'pengiriman' });
}

function bukaModalUpdatePengiriman(k, rootContainer) {
  const modal = showModal({
    title: `Update Pengiriman — ${k.no_nota}`,
    size: 'md',
    body: `
      <div class="stack" style="gap: var(--sp-3);">
        <div style="background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius-md); padding: var(--sp-3); font-size: var(--fs-xs);">
          <div><strong>Pelanggan:</strong> ${escapeHtml(k.pelanggan_nama || 'Umum')}</div>
          <div><strong>Alamat:</strong> ${escapeHtml(k.alamat_kirim || '-')}</div>
        </div>

        <div>
          <label class="form-label required text-xs fw-bold" for="sel-upd-status-antar">Status Pengiriman</label>
          <select id="sel-upd-status-antar" class="select w-full">
            <option value="belum_dikirim" ${k.status_antar === 'belum_dikirim' ? 'selected' : ''}>Menunggu Kirim</option>
            <option value="diantar" ${k.status_antar === 'diantar' ? 'selected' : ''}>Sedang Diantar (Dalam Perjalanan)</option>
            <option value="sebagian" ${k.status_antar === 'sebagian' ? 'selected' : ''}>Kirim Sebagian (Bon Barang / Bertahap)</option>
            <option value="selesai" ${k.status_antar === 'selesai' ? 'selected' : ''}>Selesai Diterima Penuh</option>
          </select>
        </div>

        <div id="box-qty-parsial" class="stack" style="gap: 6px; ${k.status_antar === 'sebagian' ? '' : 'display: none;'}">
          <div class="text-xs fw-bold">Atur Jumlah Barang Sudah Dikirim / Diambil:</div>
          ${(k.items || []).map((it) => {
      const qtyReturIt = Math.max(0, Number(it.qty_retur || 0));
      const qtyAktifIt = Math.max(0, Math.round((Number(it.qty || 0) - qtyReturIt) * 1000) / 1000);
      const qtyDibawaVal = Math.min(qtyAktifIt, Math.max(0, Number(it.qty_dibawa || 0)));
      return `
            <div class="row" style="justify-content: space-between; align-items: center; gap: 8px; background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 6px 10px;">
              <div style="flex: 1; min-width: 0;">
                <div class="text-xs fw-semibold">${escapeHtml(it.nama)}</div>
                <div class="text-xs text-muted">Pesan: ${formatQty(qtyAktifIt)} ${escapeHtml(it.satuan || '')}${qtyReturIt > 0 ? ` <span class="text-warning">(Retur: ${formatQty(qtyReturIt)})</span>` : ''}</div>
              </div>
              <div class="row" style="align-items: center; gap: 4px; flex-shrink: 0;">
                <span class="text-xs text-muted">Dikirim:</span>
                <input type="number" step="any" min="0" max="${qtyAktifIt}" class="input input-sm mono inp-qty-dibawa" data-item-id="${escapeHtml(it.id)}" value="${qtyDibawaVal}" style="width: 78px; text-align: right;" />
              </div>
            </div>
          `;
    }).join('')}
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--sp-2);">
          <div>
            <label class="form-label text-xs fw-semibold" for="inp-upd-sopir">Nama Sopir / Kurir</label>
            <input type="text" id="inp-upd-sopir" class="input input-sm" placeholder="Opsional" />
          </div>
          <div>
            <label class="form-label text-xs fw-semibold" for="inp-upd-cat-kirim">Catatan Kirim</label>
            <input type="text" id="inp-upd-cat-kirim" class="input input-sm" placeholder="Misal: Diterima mandor" />
          </div>
        </div>
      </div>
    `,
    footer: `
      <div class="row" style="width: 100%; justify-content: flex-end; gap: var(--sp-2);">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-batal-upd-kirim">Batal</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-simpan-upd-kirim">Simpan Status</button>
      </div>
    `
  });

  const selStatus = modal.el.querySelector('#sel-upd-status-antar');
  const boxParsial = modal.el.querySelector('#box-qty-parsial');
  selStatus?.addEventListener('change', () => {
    if (boxParsial) boxParsial.style.display = selStatus.value === 'sebagian' ? '' : 'none';
  });

  modal.el.querySelector('#btn-batal-upd-kirim')?.addEventListener('click', () => modal.close());

  const btnSimpan = modal.el.querySelector('#btn-simpan-upd-kirim');
  btnSimpan?.addEventListener('click', async () => {
    const statusAntar = selStatus?.value || 'belum_dikirim';
    const sopir = (modal.el.querySelector('#inp-upd-sopir')?.value || '').trim();
    const catatanKirim = (modal.el.querySelector('#inp-upd-cat-kirim')?.value || '').trim();
    const itemsKirim = [];
    if (statusAntar === 'sebagian') {
      modal.el.querySelectorAll('.inp-qty-dibawa').forEach((inp) => {
        itemsKirim.push({
          item_id: inp.getAttribute('data-item-id'),
          qty_dibawa: Number(inp.value || 0)
        });
      });
    }

    btnSimpan.disabled = true;
    btnSimpan.textContent = 'Menyimpan...';
    try {
      const res = await kirimRequest('pengiriman.updateStatus', {
        id: k.id,
        status_antar: statusAntar,
        sopir,
        catatan_kirim: catatanKirim,
        items_kirim: itemsKirim
      });
      if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal memperbarui status pengiriman');
      haptic.success();
      showToast(res.data?.pesan || 'Status pengiriman diperbarui!', 'success');
      modal.close();
      muatDataTabAktif(rootContainer);
    } catch (err) {
      showToast(err.message || 'Gagal memperbarui pengiriman', 'error');
      btnSimpan.disabled = false;
      btnSimpan.textContent = 'Simpan Status';
    }
  });
}

/**
 * TAB 9: TUTUP BUKU BULANAN, KUNCI PERIODE, & EVALUASI ANALISA (MoM + Slow-Moving + PDF A4)
 */
function renderTabTutupBuku(target, data, rootContainer) {
  const user = store.get('user');
  const isOwner = user && user.role === 'owner';
  const r = data?.ringkasan || {};
  const mom = data?.perbandingan_mom || {};
  const terkunci = data?.status_buku === 'terkunci';
  const labelBln = formatLabelBulan(data?.periode);
  const labelLalu = formatLabelBulan(mom.periode_lalu);

  const badgeMoM = (val, invertGood = false) => {
    const n = Number(val || 0);
    const sign = n > 0 ? '+' : '';
    const isGood = invertGood ? n <= 0 : n >= 0;
    const cls = n === 0 ? 'badge-neutral' : (isGood ? 'badge-success' : 'badge-danger');
    return `<span class="badge badge-xs ${cls} mono">${sign}${n.toFixed(1)}% vs ${escapeHtml(labelLalu)}</span>`;
  };

  const nowD = new Date();
  const ymIni = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, '0')}`;
  const prevD = new Date(nowD.getFullYear(), nowD.getMonth() - 1, 1);
  const ymLalu = `${prevD.getFullYear()}-${String(prevD.getMonth() + 1).padStart(2, '0')}`;

  // Visualisasi & Analisa Cerdas Evaluasi Tutup Buku Bulanan
  const tbOmset = Number(r.omset_bersih || 0);
  const tbLabaKotor = Number(r.laba_kotor || 0);
  const tbHpp = Math.max(0, Number(r.total_hpp !== undefined ? r.total_hpp : (tbOmset - tbLabaKotor)));
  const tbBiaya = Number(r.total_biaya || 0);
  const tbLabaBersih = Number(r.laba_bersih || 0);
  const tbMargin = tbOmset > 0 ? Math.round((tbLabaBersih / tbOmset) * 1000) / 10 : Number(r.margin_persen || 0);
  const tbValuasiStok = Number(r.valuasi_stok ?? r.total_nilai_aset_stok ?? 0);
  const tbSaldoPiutang = Number(r.saldo_piutang ?? r.total_piutang_aktif ?? 0);
  const tbSaldoHutang = Number(r.saldo_hutang ?? r.total_hutang_aktif ?? 0);
  const tbTotalShift = Number(r.total_shift ?? r.jumlah_shift ?? 0);
  const tbSlowVal = Math.min(tbValuasiStok, Math.max(0, Number(data?.nilai_slow_moving || 0)));
  const tbStokProduktif = Math.max(0, tbValuasiStok - tbSlowVal);
  const tbSlowPct = tbValuasiStok > 0 ? Math.round((tbSlowVal / tbValuasiStok) * 1000) / 10 : 0;
  const tbTopList = Array.isArray(data?.top_produk_terlaris) ? data.top_produk_terlaris : [];
  const tbMaxTopOmset = Math.max(...tbTopList.map((p) => Number(p.omset || 0)), 1);

  const tbBullets = [];
  if (tbOmset > 0) {
    const statusProf = tbMargin >= 20 ? 'Sangat Sehat' : (tbMargin >= 10 ? 'Sehat' : (tbMargin > 0 ? 'Tipis' : 'Rugi'));
    tbBullets.push(`Performa ${escapeHtml(labelBln)}: Omset bersih <strong>${formatRupiah(tbOmset)}</strong> (${formatAngka(r.total_transaksi || 0)} nota) menghasilkan laba bersih <strong>${formatRupiah(tbLabaBersih)}</strong> (margin bersih <strong>${tbMargin}%</strong> — ${statusProf}).`);
  } else {
    tbBullets.push(`Belum ada transaksi penjualan pada ${escapeHtml(labelBln)}.`);
  }
  const tbNetKas = Number(r.arus_kas_bersih || 0);
  if (tbNetKas < 0 && Number(r.total_pembelian || 0) > tbOmset) {
    tbBullets.push(`Arus kas bersih defisit <strong>${formatRupiah(Math.abs(tbNetKas))}</strong> terutama karena belanja restock barang (<strong>${formatRupiah(r.total_pembelian || 0)}</strong>) lebih tinggi dari omset bulan ini — modal berubah menjadi stok aset.`);
  } else if (Number(r.arus_kas_masuk || 0) > 0 || Number(r.arus_kas_keluar || 0) > 0) {
    tbBullets.push(`Arus kas bulan ini ${tbNetKas >= 0 ? 'surplus' : 'defisit'} <strong>${formatRupiah(Math.abs(tbNetKas))}</strong> (Masuk ${formatRupiah(r.arus_kas_masuk || 0)} vs Keluar ${formatRupiah(r.arus_kas_keluar || 0)}).`);
  }
  if (tbSlowVal > 0 && tbValuasiStok > 0) {
    tbBullets.push(`Sebesar <strong>${tbSlowPct}%</strong> dari total aset stok (<strong>${formatRupiah(tbSlowVal)}</strong> pada ${formatAngka(data?.total_slow_moving || 0)} item) belum bergerak terjual — jadikan prioritas promo / paket diskon.`);
  }
  if (tbSaldoPiutang > 0 || tbSaldoHutang > 0) {
    tbBullets.push(`Posisi tempo aktif: Piutang pelanggan <strong>${formatRupiah(tbSaldoPiutang)}</strong> berbanding Hutang supplier <strong>${formatRupiah(tbSaldoHutang)}</strong>.`);
  }

  const tbTone = tbOmset <= 0 ? 'info' : (tbMargin >= 10 ? 'success' : (tbMargin > 0 ? 'warning' : 'danger'));
  const tbBadge = tbOmset <= 0 ? `Evaluasi ${labelBln}` : `Margin Bersih ${tbMargin}%`;

  const insightTbHtml = renderInsightBox({
    title: `Evaluasi & Rekomendasi Eksekutif (${labelBln})`,
    badge: tbBadge,
    badgeTone: tbTone,
    bullets: tbBullets
  });

  const tbRusak = Math.max(0, Number(r.total_kerugian_rusak || 0));
  const donutStrukturTbHtml = renderDonutChart({
    items: [
      { label: 'Modal Barang (HPP)', value: tbHpp, color: 'var(--warning)' },
      { label: 'Biaya Operasional', value: tbBiaya, color: 'var(--danger)' },
      ...(tbRusak > 0 ? [{ label: 'Kerugian Barang Rusak', value: tbRusak, color: 'var(--slate-500)' }] : []),
      ...(tbLabaBersih > 0 ? [{ label: 'Laba Bersih Riil', value: tbLabaBersih, color: 'var(--success)' }] : [])
    ],
    centerLabel: 'Omset Bersih',
    centerValue: singkatNominalChart(tbOmset),
    emptyText: 'Belum ada omset pada bulan ini'
  });

  const donutStokTbHtml = renderDonutChart({
    items: [
      { label: 'Stok Produktif (Terjual)', value: tbStokProduktif, color: 'var(--success)', sub: 'Stok berputar aktif' },
      { label: 'Modal Barang Lambat Laku', value: tbSlowVal, color: 'var(--warning)', sub: `${formatAngka(data?.total_slow_moving || 0)} item (0 terjual)` }
    ],
    centerLabel: 'Aset Stok',
    centerValue: singkatNominalChart(tbValuasiStok),
    emptyText: 'Belum ada valuasi aset stok'
  });

  const compareKasTbHtml = renderComparisonBars({
    leftLabel: `Kas Masuk (${labelBln})`,
    leftValue: r.arus_kas_masuk || 0,
    leftColor: 'var(--success)',
    rightLabel: `Kas Keluar (${labelBln})`,
    rightValue: r.arus_kas_keluar || 0,
    rightColor: 'var(--danger)',
    netLabel: 'Saldo Arus Kas Bersih Bulanan'
  });

  const compareTempoTbHtml = renderComparisonBars({
    leftLabel: 'Piutang Pelanggan (Akan Masuk)',
    leftValue: r.saldo_piutang || 0,
    leftColor: 'var(--info)',
    rightLabel: 'Hutang Supplier (Kewajiban)',
    rightValue: r.saldo_hutang || 0,
    rightColor: 'var(--danger)',
    netLabel: 'Selisih Posisi Piutang vs Hutang'
  });

  target.innerHTML = `
    <div class="stack" style="gap: var(--sp-4);">
      <!-- Baris Kontrol Periode Bulan & Aksi Tutup Buku -->
      <div class="card card-body stack-sm" style="gap: var(--sp-3);">
        <div class="row-between items-center" style="flex-wrap: wrap; gap: var(--sp-2);">
          <div class="row items-center" style="gap: var(--sp-2); flex-wrap: wrap;">
            <label class="form-label text-xs fw-bold" for="inp-tb-bulan" style="margin: 0;">Pilih Bulan Evaluasi:</label>
            <input type="month" id="inp-tb-bulan" class="input input-sm" value="${escapeHtml(data?.periode || stateLaporan.periodeBulanan)}" style="width: 170px;">
            <button type="button" class="btn btn-xs ${data?.periode === ymIni ? 'btn-primary' : 'btn-secondary'}" id="btn-tb-bulan-ini">Bulan Ini</button>
            <button type="button" class="btn btn-xs ${data?.periode === ymLalu ? 'btn-primary' : 'btn-secondary'}" id="btn-tb-bulan-lalu">Bulan Lalu</button>
            <span class="badge ${terkunci ? 'badge-success' : 'badge-warning'}">${terkunci ? 'Terkunci (Sudah Tutup Buku)' : 'Periode Terbuka'}</span>
          </div>

          <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-tb-cetak-pdf" style="display: inline-flex; align-items: center; gap: 6px;">
              ${ICONS.printer}
              <span>Laporan PDF A4</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-tb-ekspor-excel" style="display: inline-flex; align-items: center; gap: 6px;">
              ${ICONS.fileSpreadsheet}
              <span>Excel Bulanan</span>
            </button>
            ${isOwner ? (terkunci ? `
              <button type="button" class="btn btn-outline-danger btn-sm" id="btn-tb-buka-kunci" style="display: inline-flex; align-items: center; gap: 6px;">
                ${ICONS.rotateCcw}
                <span>Buka Kunci Periode</span>
              </button>
            ` : `
              <button type="button" class="btn btn-primary btn-sm" id="btn-tb-tutup-bulanan" style="display: inline-flex; align-items: center; gap: 6px;">
                ${ICONS.checkCircle}
                <span>Tutup Buku &amp; Kunci ${escapeHtml(labelBln)}</span>
              </button>
            `) : ''}
          </div>
        </div>

        ${r.shift_aktif_count > 0 && !terkunci ? `
          <div class="alert alert-warning text-xs" style="margin: 0;">
            ${ICONS.alertTriangle}
            <div>Masih ada <strong>${r.shift_aktif_count} shift kasir aktif</strong> pada bulan ${escapeHtml(labelBln)}. Tutup semua shift kasir terlebih dahulu sebelum mengunci Tutup Buku Bulanan.</div>
          </div>
        ` : ''}

        ${terkunci && data?.arsip ? `
          <div class="alert alert-success text-xs" style="margin: 0;">
            ${ICONS.checkCircle}
            <div>Periode <strong>${escapeHtml(labelBln)}</strong> telah ditutup buku oleh <strong>${escapeHtml(data.arsip.ditutup_oleh_nama || 'Owner')}</strong> pada ${escapeHtml(formatTanggal(data.arsip.waktu_tutup, true))}. Seluruh transaksi pada bulan ini terkunci untuk menjaga integritas laporan.${data.arsip.catatan ? ` Catatan: <em>${escapeHtml(data.arsip.catatan)}</em>` : ''}</div>
          </div>
        ` : ''}
      </div>

      <!-- KPI Utama + Perbandingan MoM (Simetris 4x2 Desktop / 2x4 Mobile) -->
      <div class="tb-kpi-grid">
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Omset Bersih (${escapeHtml(labelBln)})</span>
            <div class="stat-card-icon icon-amber">${ICONS.shoppingBag}</div>
          </div>
          <div class="stat-card-value tabular text-primary">${formatRupiah(r.omset_bersih || 0)}</div>
          <div class="tb-kpi-desc">${badgeMoM(mom.omset_persen)} <span>${r.total_transaksi || 0} nota</span></div>
        </div>
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Laba Kotor &amp; Margin</span>
            <div class="stat-card-icon icon-emerald">${ICONS.award}</div>
          </div>
          <div class="stat-card-value tabular">${formatRupiah(r.laba_kotor || 0)}</div>
          <div class="tb-kpi-desc"><span>Margin <strong>${Number(r.margin_persen || 0).toFixed(1)}%</strong></span> ${badgeMoM(mom.laba_kotor_persen)}</div>
        </div>
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Biaya Operasional</span>
            <div class="stat-card-icon icon-rose">${ICONS.arrowUpRight}</div>
          </div>
          <div class="stat-card-value tabular text-danger">${formatRupiah(r.total_biaya || 0)}</div>
          <div class="tb-kpi-desc">${badgeMoM(mom.biaya_persen, true)}</div>
        </div>
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Laba Bersih Riil</span>
            <div class="stat-card-icon icon-emerald">${ICONS.chart}</div>
          </div>
          <div class="stat-card-value tabular ${Number(r.laba_bersih || 0) >= 0 ? 'text-success' : 'text-danger'}">${formatRupiah(r.laba_bersih || 0)}</div>
          <div class="tb-kpi-desc">${badgeMoM(mom.laba_bersih_persen)}</div>
        </div>
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Arus Kas Bersih</span>
            <div class="stat-card-icon icon-blue">${ICONS.wallet}</div>
          </div>
          <div class="stat-card-value tabular ${Number(r.arus_kas_bersih || 0) < 0 ? 'text-danger' : ''}">${formatRupiah(r.arus_kas_bersih || 0)}</div>
          <div class="tb-kpi-desc"><span>Masuk: ${formatRupiah(r.arus_kas_masuk || 0)}</span> <span>• Keluar: ${formatRupiah(r.arus_kas_keluar || 0)}</span></div>
        </div>
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Nilai Modal Aset Stok</span>
            <div class="stat-card-icon icon-purple">${ICONS.box}</div>
          </div>
          <div class="stat-card-value tabular">${formatRupiah(tbValuasiStok)}</div>
          <div class="tb-kpi-desc"><span>Pembelian bulan ini: <strong>${formatRupiah(r.total_pembelian || 0)}</strong></span></div>
        </div>
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Piutang &amp; Hutang</span>
            <div class="stat-card-icon icon-rose">${ICONS.clipboard}</div>
          </div>
          <div class="stat-card-value tabular">${formatRupiah(tbSaldoPiutang)}</div>
          <div class="tb-kpi-desc"><span>Piutang • Hutang Supplier: <strong>${formatRupiah(tbSaldoHutang)}</strong></span></div>
        </div>
        <div class="stat-card-pro">
          <div class="stat-card-header">
            <span class="stat-card-title">Disiplin Shift (${tbTotalShift} Shift)</span>
            <div class="stat-card-icon icon-blue">${ICONS.cashier}</div>
          </div>
          <div class="stat-card-value tabular ${Number(r.selisih_shift || 0) < 0 ? 'text-danger' : 'text-success'}">${Number(r.selisih_shift || 0) >= 0 ? '+' : ''}${formatRupiah(r.selisih_shift || 0)}</div>
          <div class="tb-kpi-desc"><span>Akumulasi selisih fisik laci kasir</span></div>
        </div>
      </div>

      <!-- Evaluasi Cerdas Bulanan -->
      ${insightTbHtml}

      <!-- Visualisasi Diagram Donat & Perbandingan Bulanan -->
      <div class="lap-grid-2col">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${ICONS.chart} Diagram Struktur Omset (${escapeHtml(labelBln)})</h3>
          </div>
          <div class="card-body">${donutStrukturTbHtml}</div>
        </div>
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${ICONS.box} Perputaran Modal Stok (Laku vs Belum Laku)</h3>
          </div>
          <div class="card-body">${donutStokTbHtml}</div>
        </div>
      </div>

      <div class="lap-grid-2col">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${ICONS.wallet} Perbandingan Arus Kas Bulanan</h3>
          </div>
          <div class="card-body">${compareKasTbHtml}</div>
        </div>
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${ICONS.clipboard} Posisi Piutang Pelanggan vs Hutang Supplier</h3>
          </div>
          <div class="card-body">${compareTempoTbHtml}</div>
        </div>
      </div>

      <!-- Top 10 Produk Terlaris & Barang Slow-Moving (Native Ranking List — Bebas Terpotong) -->
      <div class="lap-grid-2col">
        <div class="card">
          <div class="card-header" style="justify-content: space-between; align-items: center; gap: var(--sp-2);">
            <h3 class="card-title">${ICONS.award} Top 10 Produk Terlaris (${escapeHtml(labelBln)})</h3>
            <span class="badge badge-info badge-sm">Top ${tbTopList.length}</span>
          </div>
          <div class="dash-list">
            ${tbTopList.length ? tbTopList.map((p, idx) => {
    const barPct = Math.max(6, Math.round((Number(p.omset || 0) / tbMaxTopOmset) * 100));
    return `
              <div class="dash-row">
                <div class="dash-rank ${idx < 3 ? `rank-${idx + 1}` : ''}">${idx + 1}</div>
                <div class="dash-row-main">
                  <div class="dash-row-title" title="${escapeHtml(p.nama)}">${escapeHtml(p.nama)}</div>
                  <div class="dash-row-sub">
                    <span>Terjual <b>${formatQty(p.qty)}</b></span>
                    <span>•</span>
                    <span>Laba <b class="text-success">${formatRupiah(p.laba)}</b></span>
                  </div>
                  <div class="dash-mini-bar"><div class="dash-mini-bar-fill" style="width: ${barPct}%;"></div></div>
                </div>
                <div class="dash-row-right">
                  <div class="dash-row-val text-primary">${formatRupiah(p.omset)}</div>
                  <div class="text-2xs text-muted">Omset</div>
                </div>
              </div>
            `;
  }).join('') : '<div class="text-xs text-muted text-center" style="padding: var(--sp-5);">Belum ada penjualan pada bulan ini.</div>'}
          </div>
        </div>

        <div class="card">
          <div class="card-header" style="justify-content: space-between; align-items: center; flex-wrap: wrap; gap: var(--sp-2);">
            <h3 class="card-title">${ICONS.alertTriangle} Barang Lambat Laku (0 Terjual)</h3>
            <span class="badge badge-warning badge-sm mono">${data?.total_slow_moving || 0} item • Modal ${formatRupiah(data?.nilai_slow_moving || 0)}</span>
          </div>
          <div class="text-xs text-muted" style="padding: var(--sp-2) var(--sp-4); background: var(--surface-2); border-bottom: 1px solid var(--border);">
            Produk aktif berstok yang belum terjual sama sekali di ${escapeHtml(labelBln)} — bahan evaluasi promo / cuci gudang.
          </div>
          <div class="dash-list" style="max-height: 640px; overflow-y: auto;">
            ${(data?.slow_moving || []).length ? data.slow_moving.map((d) => `
              <div class="dash-row">
                <div class="dash-row-main">
                  <div class="dash-row-title" title="${escapeHtml(d.nama)}">${escapeHtml(d.nama)}</div>
                  <div class="dash-row-sub">
                    <span class="mono">${escapeHtml(d.sku || '-')}</span>
                    <span>•</span>
                    <span>Stok <b>${formatQty(d.stok)} ${escapeHtml(d.satuan || '')}</b></span>
                  </div>
                </div>
                <div class="dash-row-right">
                  <div class="dash-row-val text-warning">${formatRupiah(d.nilai_modal)}</div>
                  <div class="text-2xs text-muted">Modal tertahan</div>
                </div>
              </div>
            `).join('') : '<div class="text-xs text-success text-center" style="padding: var(--sp-5);">Luar biasa! Semua produk berstok bergerak terjual di bulan ini.</div>'}
          </div>
        </div>
      </div>

      <!-- Riwayat Arsip Tutup Buku Multi-Bulan -->
      <div class="card card-body stack-sm">
        <div class="fw-bold text-sm">Arsip Perbandingan Tutup Buku Bulanan (Multi-Bulan)</div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Periode</th>
                <th>Status</th>
                <th class="text-right">Nota</th>
                <th class="text-right">Omset Bersih</th>
                <th class="text-right">Laba Kotor</th>
                <th class="text-right">Biaya</th>
                <th class="text-right">Laba Bersih</th>
                <th class="text-right">Selisih Shift</th>
              </tr>
            </thead>
            <tbody>
              ${(data?.riwayat_bulanan || []).length ? data.riwayat_bulanan.map((tb) => `
                <tr>
                  <td data-label="Periode" class="fw-bold mono text-xs">${escapeHtml(formatLabelBulan(tb.periode))}</td>
                  <td data-label="Status"><span class="badge ${tb.status === 'terkunci' ? 'badge-success' : 'badge-warning'} text-xs">${tb.status === 'terkunci' ? 'Terkunci' : 'Dibuka'}</span></td>
                  <td data-label="Nota" class="text-right mono text-xs">${tb.total_transaksi || 0}</td>
                  <td data-label="Omset Bersih" class="text-right mono text-xs">${formatRupiah(tb.omset_bersih || 0)}</td>
                  <td data-label="Laba Kotor" class="text-right mono text-xs">${formatRupiah(tb.laba_kotor || 0)}</td>
                  <td data-label="Biaya" class="text-right mono text-xs text-danger">${formatRupiah(tb.total_biaya || 0)}</td>
                  <td data-label="Laba Bersih" class="text-right mono text-xs fw-bold ${Number(tb.laba_bersih || 0) >= 0 ? 'text-success' : 'text-danger'}">${formatRupiah(tb.laba_bersih || 0)}</td>
                  <td data-label="Selisih Shift" class="text-right mono text-xs">${formatRupiah(tb.selisih_shift || 0)}</td>
                </tr>
              `).join('') : '<tr><td colspan="8" class="text-center text-muted text-xs">Belum ada arsip Tutup Buku Bulanan tersimpan. Klik "Tutup Buku &amp; Kunci" di akhir bulan untuk menyimpan rekam evaluasi permanen.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  // Event ganti bulan
  const muatBulan = (ym) => {
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return;
    stateLaporan.periodeBulanan = ym;
    muatDataTabAktif(rootContainer);
  };
  target.querySelector('#inp-tb-bulan')?.addEventListener('change', (e) => muatBulan(e.target.value));
  target.querySelector('#btn-tb-bulan-ini')?.addEventListener('click', () => muatBulan(ymIni));
  target.querySelector('#btn-tb-bulan-lalu')?.addEventListener('click', () => muatBulan(ymLalu));

  // Event PDF & Excel
  target.querySelector('#btn-tb-cetak-pdf')?.addEventListener('click', () => {
    showToast('Menyiapkan Laporan Evaluasi Bulanan PDF A4...', 'info', 2500);
    cetakLaporanEvaluasiBulananPdf(data);
  });
  target.querySelector('#btn-tb-ekspor-excel')?.addEventListener('click', () => {
    eksporEvaluasiBulananExcel(data);
    showToast(`Workbook Excel Evaluasi ${labelBln} berhasil diunduh!`, 'success');
  });

  // Event Tutup Buku & Kunci Bulanan (Owner)
  target.querySelector('#btn-tb-tutup-bulanan')?.addEventListener('click', () => {
    const mTutup = showModal({
      title: `Tutup Buku & Kunci Periode ${labelBln}`,
      size: 'sm',
      body: `
        <div class="stack-sm">
          <div class="alert alert-warning text-xs" style="margin: 0;">
            ${ICONS.alertTriangle}
            <div>Setelah ditutup buku, seluruh transaksi penjualan, pembelian, void, dan biaya pada bulan <strong>${escapeHtml(labelBln)}</strong> akan <strong>terkunci</strong> agar angka evaluasi tidak berubah. Owner tetap dapat membuka kunci sewaktu-waktu bila ada koreksi darurat.</div>
          </div>
          <div class="detail-kv-card">
            <div class="detail-kv-row"><span class="text-muted">Omset Bersih</span><span class="fw-bold mono">${formatRupiah(r.omset_bersih || 0)}</span></div>
            <div class="detail-kv-row"><span class="text-muted">Laba Bersih Riil</span><span class="fw-bold mono text-success">${formatRupiah(r.laba_bersih || 0)}</span></div>
          </div>
          <div class="field">
            <label class="field-label text-xs" for="inp-cat-tutup-bulanan">Catatan Evaluasi Owner (Opsional)</label>
            <textarea id="inp-cat-tutup-bulanan" class="textarea" rows="2" placeholder="Cth: Target omset tercapai, fokus promo barang lambat laku bulan depan"></textarea>
          </div>
        </div>
      `,
      footer: `
        <button type="button" class="btn btn-outline btn-sm btn-cancel">Batal</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-ok-tutup-bulanan">Ya, Tutup &amp; Kunci Bulan Ini</button>
      `
    });
    const btnOk = mTutup.el.querySelector('#btn-ok-tutup-bulanan');
    btnOk?.addEventListener('click', async () => {
      const cat = (mTutup.el.querySelector('#inp-cat-tutup-bulanan')?.value || '').trim();
      btnOk.disabled = true;
      btnOk.textContent = 'Mengunci Periode...';
      try {
        const res = await kirimRequest('tutupBuku.tutupBulanan', { periode: data.periode, catatan: cat });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal menutup buku bulanan');
        haptic.success();
        showToast(res.data?.pesan || `Tutup Buku ${labelBln} berhasil!`, 'success', 4000);
        mTutup.close();
        muatDataTabAktif(rootContainer);
      } catch (err) {
        showToast(err.message, 'error', 4500);
        btnOk.disabled = false;
        btnOk.textContent = 'Ya, Tutup & Kunci Bulan Ini';
      }
    });
  });

  // Event Buka Kunci Periode (Owner)
  target.querySelector('#btn-tb-buka-kunci')?.addEventListener('click', () => {
    const mBuka = showModal({
      title: `Buka Kunci Periode ${labelBln}`,
      size: 'sm',
      body: `
        <div class="stack-sm">
          <div class="text-xs text-muted">Masukkan alasan pembukaan kunci periode <strong>${escapeHtml(labelBln)}</strong> (akan tercatat di Log Audit):</div>
          <div class="field">
            <label class="field-label text-xs" for="inp-alasan-buka-kunci">Alasan Buka Kunci <span class="wajib">*</span></label>
            <input type="text" id="inp-alasan-buka-kunci" class="input" placeholder="Cth: Koreksi input biaya listrik bulan lalu">
          </div>
        </div>
      `,
      footer: `
        <button type="button" class="btn btn-outline btn-sm btn-cancel">Batal</button>
        <button type="button" class="btn btn-danger btn-sm" id="btn-ok-buka-kunci">Buka Kunci</button>
      `
    });
    const btnOk = mBuka.el.querySelector('#btn-ok-buka-kunci');
    btnOk?.addEventListener('click', async () => {
      const alasan = (mBuka.el.querySelector('#inp-alasan-buka-kunci')?.value || '').trim();
      if (alasan.length < 4) {
        showToast('Alasan pembukaan kunci wajib minimal 4 karakter.', 'warning');
        return;
      }
      btnOk.disabled = true;
      btnOk.textContent = 'Membuka Kunci...';
      try {
        const res = await kirimRequest('tutupBuku.bukaKunci', { periode: data.periode, alasan });
        if (!res || !res.ok) throw new Error((res && res.error) || 'Gagal membuka kunci periode');
        showToast(res.data?.pesan || 'Kunci periode berhasil dibuka!', 'success');
        mBuka.close();
        muatDataTabAktif(rootContainer);
      } catch (err) {
        showToast(err.message, 'error', 4500);
        btnOk.disabled = false;
        btnOk.textContent = 'Buka Kunci';
      }
    });
  });
}

/** Helper Unduh Workbook Excel Asli (.xlsx) rapi & bergaris */
function unduhLaporanExcel(namaFile, sheets) {
  const { namaFile: finalName } = eksporWorkbookXlsx(namaFile, sheets);
  if (!(typeof window !== 'undefined' && window.AndroidApp && typeof window.AndroidApp.saveAndShareFile === 'function')) {
    showToast(`Berhasil mengunduh ${finalName}`, 'success');
  }
}
