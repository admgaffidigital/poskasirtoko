/**
 * pricetag.js — Modul Cetak Price Tag & Label Rak Material Toko Bangunan
 * Sesuai Fase 5 Roadmap POS Kasir Toko Bangunan
 */

import { apiCall, ambilSemuaProdukLokalAktif } from '../api.js';
import { store } from '../state.js';
import { ICONS, showToast } from '../utils/ui.js';
import { $, renderSkeleton } from '../utils/dom.js';
import { escapeHtml, formatRupiah, formatTanggal, formatQty } from '../utils/format.js';
import { generateBarcodeSvg } from '../utils/barcode.js';
import { cetakHtmlPintar } from '../utils/native.js';
import { cetakDirectUsbDesktop } from '../utils/printer.js';

export async function renderPriceTagModule(container) {
  container.innerHTML = `
    <div class="stack no-print">
      <div class="page-header">
        <div>
          <h2>Cetak Price Tag & Label Rak</h2>
          <p>Pembuat label harga rak material bangunan dengan barcode, satuan jual, dan harga grosir</p>
        </div>
        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
          <button type="button" class="btn btn-secondary" id="btn-cetak-label-tspl" style="display: none;" title="Cetak langsung ke printer label barcode thermal USB (TSPL)">
            ${ICONS.printer}
            <span>Cetak Label Roll USB (TSPL)</span>
          </button>
          <button type="button" class="btn btn-primary" id="btn-cetak-label-semua">
            ${ICONS.printer}
            <span>Cetak Label Terpilih</span>
          </button>
        </div>
      </div>

      <div class="grid grid-2" style="gap: var(--sp-4); align-items: stretch;">
        <!-- Kolom Kiri: Pemilihan Produk & Format -->
        <div class="card card-body stack">
          <h3 style="margin-bottom: var(--sp-1);">1. Pilih Produk & Pengaturan Label</h3>
          
          <div class="field">
            <label class="field-label" for="search-ptag-produk">Cari Produk / SKU</label>
            <div class="input-group">
              <span class="input-icon">${ICONS.search}</span>
              <input type="search" class="input" id="search-ptag-produk" placeholder="Cari nama semen, besi, cat, keramik, SKU...">
            </div>
          </div>

          <div class="row" style="gap: var(--sp-2); align-items: center; justify-content: space-between; border-bottom: 1px solid var(--border); padding-bottom: var(--sp-2);">
            <div class="row" style="gap: var(--sp-2); align-items: center;">
              <button type="button" class="btn btn-xs btn-secondary" id="btn-pilih-semua-ptag">Pilih Semua</button>
              <button type="button" class="btn btn-xs btn-outline-secondary" id="btn-batal-semua-ptag">Kosongkan</button>
            </div>
            <span class="text-xs text-muted fw-semibold" id="label-terpilih-count">0 produk dipilih</span>
          </div>

          <!-- Daftar Produk dengan Checkbox -->
          <div id="area-list-produk-ptag" style="max-height: min(460px, 55vh); overflow-y: auto; border: 1px solid var(--border); border-radius: var(--radius-md); padding: var(--sp-2);">
            ${renderSkeleton(4)}
          </div>

          <div class="card card-body stack" style="background: var(--surface-2); padding: var(--sp-3); margin-top: var(--sp-2); gap: var(--sp-2);">
            <span class="fw-semibold text-xs text-muted uppercase">2. TEMPLATE UKURAN & TAMPILAN LABEL</span>
            
            <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
              <div class="field grow" style="min-width: 180px;">
                <label class="field-label" for="select-template-label">Ukuran Kertas / Label Rak</label>
                <select class="select" id="select-template-label">
                  <optgroup label="Kertas Lembar A4 (Printer Biasa / Inkjet / Laser)">
                    <option value="a4" selected>Kertas HVS A4 Grid (24 Label — 3x8)</option>
                    <option value="standar">Lembar A4 Standar (60 x 40 mm — 3x6)</option>
                    <option value="kompak">Lembar A4 Kompak (70 x 30 mm — 2x9)</option>
                    <option value="display">Lembar A4 Display (100 x 60 mm — 2x4)</option>
                  </optgroup>
                  <optgroup label="Printer Stiker Roll Khusus (1 Label per Potong)">
                    <option value="roll_50x30">Stiker Roll 50 x 30 mm (1 Label/Baris)</option>
                    <option value="roll_58x40">Stiker Roll 58 x 40 mm (1 Label/Baris)</option>
                    <option value="roll_60x40">Stiker Roll 60 x 40 mm (1 Label/Baris)</option>
                    <option value="roll_70x30">Stiker Roll 70 x 30 mm (1 Label/Baris)</option>
                    <option value="roll_100x60">Stiker Roll 100 x 60 mm (1 Label/Baris)</option>
                  </optgroup>
                </select>
              </div>

              <div class="field" style="width: 115px;">
                <label class="field-label" for="input-jumlah-salinan">Salinan / Item</label>
                <input type="number" class="input input-num fw-bold" id="input-jumlah-salinan" min="1" max="100" value="1">
              </div>
            </div>

            <div class="field" style="margin-bottom: 0;">
              <label class="field-label" for="select-gaya-label">Gaya Warna Label</label>
              <select class="select select-sm" id="select-gaya-label">
                <option value="retail" selected>Klasik Retail (Header Hitam + Harga Merah Tajam)</option>
                <option value="brand">Warna Aksen Toko (Serasi Tema Aplikasi)</option>
                <option value="mono">Hitam Putih Hemat Tinta (Printer Laser / Thermal)</option>
              </select>
            </div>

            <div class="stack" style="gap: var(--sp-2); margin-top: var(--sp-1);">
              <label style="display: flex; align-items: center; gap: 10px; font-size: var(--fs-xs); cursor: pointer; user-select: none;">
                <input type="checkbox" id="check-show-barcode" style="width: 18px; height: 18px; accent-color: var(--primary);">
                <span class="fw-medium">Tampilkan Barcode SVG di Bawah Harga</span>
              </label>
              <label style="display: flex; align-items: center; gap: 10px; font-size: var(--fs-xs); cursor: pointer; user-select: none;">
                <input type="checkbox" id="check-show-grosir" checked style="width: 18px; height: 18px; accent-color: var(--primary);">
                <span class="fw-medium">Tampilkan Harga Grosir (di bawah harga ritel)</span>
              </label>
              <label style="display: flex; align-items: center; gap: 10px; font-size: var(--fs-xs); cursor: pointer; user-select: none;">
                <input type="checkbox" id="check-show-toko" checked style="width: 18px; height: 18px; accent-color: var(--primary);">
                <span class="fw-medium">Tampilkan Header Nama Toko</span>
              </label>
            </div>
          </div>
        </div>

        <!-- Kolom Kanan: Live Preview Pratinjau Price Tag Presisi -->
        <div class="card card-body stack ptag-preview-sticky">
          <div class="row" style="justify-content: space-between; align-items: center; gap: var(--sp-2); flex-wrap: wrap; margin-bottom: var(--sp-1);">
            <div>
              <h3 style="margin: 0;">Pratinjau Lembar Cetak</h3>
              <div class="text-xs text-muted" id="ptag-summary-info" style="margin-top: 2px;">Pilih produk di sebelah kiri untuk melihat tata letak</div>
            </div>
            <span class="badge badge-info text-xs" id="badge-template-aktif">A4 Grid (3 x 8)</span>
          </div>

          <div id="area-preview-ptag" class="ptag-preview-box">
            <div class="empty-state" style="margin: auto 0;">
              ${ICONS.printer}
              <p class="text-xs text-muted">Centang produk untuk melihat pratinjau label harga rak</p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Area Khusus Cetak (Hanya tampil saat print) -->
    <div id="print-area-ptag" class="only-print"></div>
  `;

  // Suntikkan / perbarui style print khusus Price Tag presisi milimeter A4 atau Stiker Roll
  const perbaruiStylePrintPtag = (meta) => {
    const existingStyle = document.getElementById('style-pricetag-print');
    if (existingStyle) existingStyle.remove();
    const isRoll = Boolean(meta && meta.isRoll);
    const pageRule = isRoll
      ? `@page { size: ${meta.wMm}mm ${meta.hMm}mm; margin: 1.5mm; }`
      : '@page { size: A4 portrait; margin: 7mm; }';
    const styleEl = document.createElement('style');
    styleEl.id = 'style-pricetag-print';
    styleEl.innerHTML = `
    @media screen {
      .only-print { display: none !important; }
    }
    @media print {
      ${pageRule}
      body { background: #ffffff !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      body * { visibility: hidden; }
      .no-print, .sidebar, .topbar, .bottomnav, .bottom-nav { display: none !important; }
      #print-area-ptag, #print-area-ptag * { visibility: visible; }
      #print-area-ptag {
        position: absolute;
        left: 0;
        top: 0;
        width: 100%;
        display: block !important;
        background: #ffffff !important;
      }
      #print-area-ptag .ptag-print-page {
        display: grid;
        width: 100%;
        page-break-after: always;
        break-after: page;
        margin: 0;
        padding: 0;
      }
      #print-area-ptag .ptag-print-page:last-child {
        page-break-after: auto;
        break-after: auto;
      }
      #print-area-ptag .ptag-print-page.is-a4 {
        grid-template-columns: repeat(3, 1fr);
        gap: 3mm;
      }
      #print-area-ptag .ptag-print-page.is-standar {
        grid-template-columns: repeat(3, 60mm);
        gap: 4mm;
        justify-content: center;
      }
      #print-area-ptag .ptag-print-page.is-kompak {
        grid-template-columns: repeat(2, 70mm);
        gap: 3.5mm;
        justify-content: center;
      }
      #print-area-ptag .ptag-print-page.is-display {
        grid-template-columns: repeat(2, 92mm);
        gap: 5mm;
        justify-content: center;
      }
      #print-area-ptag .ptag-print-page.is-roll {
        grid-template-columns: 1fr;
        gap: 0;
      }
      #print-area-ptag .ptag-print-page.is-roll .ptag-label {
        width: 100%;
        height: ${isRoll ? Math.max(20, meta.hMm - 3.5) : 36}mm;
      }
      #print-area-ptag .ptag-label {
        box-shadow: none !important;
        page-break-inside: avoid;
        break-inside: avoid;
      }
    }
  `;
    document.head.appendChild(styleEl);
  };

  const TEMPLATE_META = {
    a4: { label: 'A4 Grid (3 x 8 = 24 Label)', perPage: 24, gridClass: 'is-a4', sizeClass: 'size-a4', barcodeH: 26, isRoll: false },
    standar: { label: 'Standar 60 x 40 mm (18 / A4)', perPage: 18, gridClass: 'is-standar', sizeClass: 'size-standar', barcodeH: 30, isRoll: false },
    kompak: { label: 'Kompak 70 x 30 mm (18 / A4)', perPage: 18, gridClass: 'is-kompak', sizeClass: 'size-kompak', barcodeH: 24, isRoll: false },
    display: { label: 'Display 100 x 60 mm (8 / A4)', perPage: 8, gridClass: 'is-display', sizeClass: 'size-display', barcodeH: 36, isRoll: false },
    roll_50x30: { label: 'Roll 50 x 30 mm (1/baris)', perPage: 1, gridClass: 'is-roll', sizeClass: 'size-kompak', barcodeH: 24, isRoll: true, wMm: 50, hMm: 30 },
    roll_58x40: { label: 'Roll 58 x 40 mm (1/baris)', perPage: 1, gridClass: 'is-roll', sizeClass: 'size-standar', barcodeH: 28, isRoll: true, wMm: 58, hMm: 40 },
    roll_60x40: { label: 'Roll 60 x 40 mm (1/baris)', perPage: 1, gridClass: 'is-roll', sizeClass: 'size-standar', barcodeH: 30, isRoll: true, wMm: 60, hMm: 40 },
    roll_70x30: { label: 'Roll 70 x 30 mm (1/baris)', perPage: 1, gridClass: 'is-roll', sizeClass: 'size-kompak', barcodeH: 24, isRoll: true, wMm: 70, hMm: 30 },
    roll_100x60: { label: 'Roll 100 x 60 mm (1/baris)', perPage: 1, gridClass: 'is-roll', sizeClass: 'size-display', barcodeH: 38, isRoll: true, wMm: 100, hMm: 60 }
  };
  perbaruiStylePrintPtag(TEMPLATE_META.a4);

  let semuaProduk = [];
  const terpilihIds = new Set();

  const areaList = $('#area-list-produk-ptag', container);
  const areaPreview = $('#area-preview-ptag', container);
  const printArea = $('#print-area-ptag', container);
  const lblCount = $('#label-terpilih-count', container);
  const lblSummary = $('#ptag-summary-info', container);

  const selTemplate = $('#select-template-label', container);
  const selGaya = $('#select-gaya-label', container);
  const inputSalinan = $('#input-jumlah-salinan', container);
  const chkBarcode = $('#check-show-barcode', container);
  const chkGrosir = $('#check-show-grosir', container);
  const chkToko = $('#check-show-toko', container);
  const btnCetakTspl = $('#btn-cetak-label-tspl', container);

  // Fungsi Render Pratinjau Lembar Presisi & Print Area WYSIWYG
  const updatePreview = () => {
    lblCount.textContent = `${terpilihIds.size} produk dipilih`;
    if (terpilihIds.size === 0) {
      if (lblSummary) lblSummary.textContent = 'Pilih produk di sebelah kiri untuk melihat tata letak';
      areaPreview.innerHTML = `
        <div class="empty-state" style="margin: auto 0;">
          ${ICONS.printer}
          <p class="text-xs text-muted">Centang produk untuk melihat pratinjau label harga rak</p>
        </div>
      `;
      printArea.innerHTML = '';
      return;
    }

    const tpl = selTemplate.value in TEMPLATE_META ? selTemplate.value : 'a4';
    const meta = TEMPLATE_META[tpl];
    perbaruiStylePrintPtag(meta);
    if (btnCetakTspl) btnCetakTspl.style.display = meta.isRoll ? 'inline-flex' : 'none';
    const gaya = selGaya?.value || 'retail';
    const toneClass = gaya === 'brand' ? 'tone-brand' : (gaya === 'mono' ? 'tone-mono' : 'tone-retail');
    const showBarcode = chkBarcode.checked;
    const showGrosir = chkGrosir.checked;
    const showToko = chkToko.checked;
    const salinanParsed = parseInt(inputSalinan.value, 10);
    const salinan = Math.max(1, Math.min(100, Number.isFinite(salinanParsed) ? salinanParsed : 1));

    const namaToko = (store.getNamaToko ? store.getNamaToko() : (store.get('toko')?.nama || 'TOKO')).toUpperCase();
    const tglHariIni = formatTanggal(new Date());

    $('#badge-template-aktif', container).textContent = meta.label;

    const cardsHtml = [];
    terpilihIds.forEach((id) => {
      const prod = semuaProduk.find((p) => p.id === id);
      if (!prod) return;

      const barcodeValue = prod.barcode || prod.sku || prod.id.substring(0, 8);
      const barcodeSvg = showBarcode ? generateBarcodeSvg(barcodeValue, { height: meta.barcodeH, showText: true }) : '';
      const rawSku = String(prod.sku || '').trim();
      const skuText = !rawSku || rawSku === '-' ? '-' : rawSku;
      const satuan = (prod.satuan_dasar || 'PCS').toUpperCase();
      const hargaRitelNum = Number(prod.harga_ritel) || 0;
      const hargaGrosirNum = Number(prod.harga_grosir) || 0;
      const minGrosir = Number(prod.min_grosir_qty) || 0;
      const tampilkanGrosir = showGrosir && hargaGrosirNum > 0 && hargaGrosirNum !== hargaRitelNum;
      const angkaRitel = formatRupiah(hargaRitelNum, false);
      const labelGrosir = minGrosir > 0
        ? `Grosir ${formatRupiah(hargaGrosirNum)} (min ${formatQty(minGrosir)})`
        : `Grosir ${formatRupiah(hargaGrosirNum)}`;

      const card = `
        <div class="ptag-label ${meta.sizeClass} ${toneClass}">
          ${showToko ? `
            <div class="ptag-label-head">
              <span class="ptag-label-head-name">${escapeHtml(namaToko)}</span>
              <span class="ptag-label-head-date">${escapeHtml(tglHariIni)}</span>
            </div>
          ` : ''}
          <div class="ptag-label-body">
            <div class="ptag-label-title" title="${escapeHtml(prod.nama)}">${escapeHtml(prod.nama)}</div>

            <div class="ptag-label-price-band">
              <div class="ptag-label-price-main">
                <span class="ptag-label-rp">Rp</span>
                <span class="ptag-label-num">${escapeHtml(angkaRitel)}</span>
                <span class="ptag-label-unit">/ ${escapeHtml(satuan)}</span>
              </div>
              ${tampilkanGrosir ? `<div class="ptag-label-grosir">${escapeHtml(labelGrosir)}</div>` : ''}
            </div>

            ${showBarcode ? `<div class="ptag-label-barcode">${barcodeSvg}</div>` : ''}

            <div class="ptag-label-meta">
              <span class="ptag-label-sku">${escapeHtml(skuText)}</span>
              <span class="ptag-label-sat-pill">${escapeHtml(satuan)}</span>
            </div>
          </div>
        </div>
      `;

      for (let s = 0; s < salinan; s++) {
        cardsHtml.push(card);
      }
    });

    const totalLabel = cardsHtml.length;
    const totalHalaman = Math.max(1, Math.ceil(totalLabel / meta.perPage));
    if (lblSummary) {
      lblSummary.textContent = meta.isRoll
        ? `${totalLabel} stiker roll siap cetak (${meta.wMm} × ${meta.hMm} mm • 1 label/baris)`
        : `${totalLabel} label siap cetak • ${totalHalaman} lembar kertas A4`;
    }

    // Bagi ke dalam halaman-halaman presisi (WYSIWYG sama persis dengan hasil cetak A4 atau Stiker Roll)
    const previewPages = [];
    const printPages = [];
    for (let pIdx = 0; pIdx < totalHalaman; pIdx++) {
      const slice = cardsHtml.slice(pIdx * meta.perPage, (pIdx + 1) * meta.perPage).join('');
      previewPages.push(`
        <div class="ptag-sheet-wrap">
          <div class="ptag-sheet-meta">
            <span class="fw-semibold">${meta.isRoll ? `Stiker Roll #${pIdx + 1} dari ${totalHalaman} (${meta.wMm}×${meta.hMm} mm)` : `Lembar A4 #${pIdx + 1} dari ${totalHalaman}`}</span>
            <span>${Math.min(meta.perPage, totalLabel - pIdx * meta.perPage)} label</span>
          </div>
          <div class="ptag-paper">
            <div class="ptag-grid ${meta.gridClass}">${slice}</div>
          </div>
        </div>
      `);
      printPages.push(`<div class="ptag-print-page ${meta.gridClass}">${slice}</div>`);
    }

    areaPreview.innerHTML = previewPages.join('');
    printArea.innerHTML = printPages.join('');
  };

  // Muat daftar produk dari indeks lokal (0ms) atau fallback ke backend
  try {
    const localProds = ambilSemuaProdukLokalAktif();
    const resP = localProds
      ? { items: localProds }
      : await apiCall('produk.list', { limit: 250, aktif_saja: true });
    semuaProduk = resP.items || [];

    // Terima produk bertanda yang dikirim dari halaman Manajemen Produk (Mode Tandai & Pilih)
    try {
      const preRaw = sessionStorage.getItem('pos_pricetag_preselect');
      if (preRaw) {
        sessionStorage.removeItem('pos_pricetag_preselect');
        const preIds = JSON.parse(preRaw);
        if (Array.isArray(preIds) && preIds.length > 0) {
          const validIds = new Set(semuaProduk.map((p) => p.id));
          preIds.forEach((id) => {
            if (validIds.has(id)) terpilihIds.add(id);
          });
          if (terpilihIds.size > 0) {
            showToast(`${terpilihIds.size} produk terpilih dari Katalog siap dicetak Price Tag.`, 'success', 2600);
          }
        }
      }
    } catch (_) { }

    const renderDaftarChecklist = (list) => {
      if (list.length === 0) {
        areaList.innerHTML = '<div class="text-xs text-muted" style="padding: var(--sp-2);">Produk tidak ditemukan</div>';
        return;
      }

      areaList.innerHTML = list.map((p) => {
        const isChecked = terpilihIds.has(p.id);
        const stok = Number(p.stok || 0);
        const rawSku = String(p.sku || '').trim();
        const skuBadgeText = rawSku && rawSku !== '-' ? (/^sku[\s:-]/i.test(rawSku) ? rawSku : `SKU: ${rawSku}`) : '';
        return `
          <label class="ptag-prod-item ${isChecked ? 'is-selected' : ''}">
            <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
              <input type="checkbox" class="cb-ptag-item" data-id="${escapeHtml(p.id)}" ${isChecked ? 'checked' : ''} style="width: 18px; height: 18px; accent-color: var(--primary);">
              <div style="min-width: 0;">
                <div class="fw-semibold text-sm" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(p.nama)}</div>
                <div class="text-xs text-muted" style="display: flex; gap: 6px; align-items: center; margin-top: 2px; flex-wrap: wrap;">
                  ${skuBadgeText ? `<span class="badge badge-secondary badge-sm">${escapeHtml(skuBadgeText)}</span>` : ''}
                  <span>${escapeHtml(p.satuan_dasar || '')}</span>
                  <span class="badge ${stok > 0 ? 'badge-success' : 'badge-danger'} badge-sm">Stok: ${formatQty(stok)}</span>
                </div>
              </div>
            </div>
            <div class="fw-bold mono text-sm" style="color: var(--primary); white-space: nowrap;">${formatRupiah(p.harga_ritel)}</div>
          </label>
        `;
      }).join('');

      areaList.querySelectorAll('.cb-ptag-item').forEach((cb) => {
        cb.addEventListener('change', () => {
          const id = cb.getAttribute('data-id');
          const parentLabel = cb.closest('.ptag-prod-item');
          if (cb.checked) {
            terpilihIds.add(id);
            if (parentLabel) parentLabel.classList.add('is-selected');
          } else {
            terpilihIds.delete(id);
            if (parentLabel) parentLabel.classList.remove('is-selected');
          }
          updatePreview();
        });
      });
    };

    renderDaftarChecklist(semuaProduk);
    if (terpilihIds.size > 0) {
      updatePreview();
    }

    // Filter Pencarian (debounce 120ms agar mulus untuk ratusan produk)
    const inputSearch = $('#search-ptag-produk', container);
    let searchTimerPtag = null;
    inputSearch?.addEventListener('input', () => {
      if (searchTimerPtag) clearTimeout(searchTimerPtag);
      searchTimerPtag = setTimeout(() => {
        const q = inputSearch.value.trim().toLowerCase();
        const filtered = semuaProduk.filter((p) => {
          return String(p.nama || '').toLowerCase().includes(q) ||
            (p.sku && String(p.sku).toLowerCase().includes(q)) ||
            (p.barcode && String(p.barcode).toLowerCase().includes(q));
        });
        renderDaftarChecklist(filtered);
      }, 120);
    });

    const ambilProdukTersaring = () => {
      const q = (inputSearch?.value || '').trim().toLowerCase();
      if (!q) return semuaProduk;
      return semuaProduk.filter((p) =>
        String(p.nama || '').toLowerCase().includes(q) ||
        (p.sku && String(p.sku).toLowerCase().includes(q)) ||
        (p.barcode && String(p.barcode).toLowerCase().includes(q))
      );
    };

    // Tombol Pilih Semua / Kosongkan (menghormati filter pencarian aktif)
    $('#btn-pilih-semua-ptag', container)?.addEventListener('click', () => {
      const targetList = ambilProdukTersaring();
      targetList.forEach((p) => terpilihIds.add(p.id));
      renderDaftarChecklist(targetList);
      updatePreview();
    });

    $('#btn-batal-semua-ptag', container)?.addEventListener('click', () => {
      const targetList = ambilProdukTersaring();
      if ((inputSearch?.value || '').trim()) {
        targetList.forEach((p) => terpilihIds.delete(p.id));
      } else {
        terpilihIds.clear();
      }
      renderDaftarChecklist(targetList);
      updatePreview();
    });

    // Pilihan Template, Gaya & Opsi
    selTemplate?.addEventListener('change', updatePreview);
    selGaya?.addEventListener('change', updatePreview);
    inputSalinan?.addEventListener('input', updatePreview);
    chkBarcode?.addEventListener('change', updatePreview);
    chkGrosir?.addEventListener('change', updatePreview);
    chkToko?.addEventListener('change', updatePreview);

    // Susun perintah biner TSPL untuk printer label stiker roll barcode (Xprinter XP-360B/420B, Gprinter, TSC)
    const susunPerintahTspl = () => {
      const tpl = selTemplate.value in TEMPLATE_META ? selTemplate.value : 'roll_50x30';
      const meta = TEMPLATE_META[tpl];
      const wMm = meta.wMm || 50;
      const hMm = meta.hMm || 30;
      const dotW = Math.round(wMm * 8); // 203 DPI = 8 dots/mm
      const salinanParsed = parseInt(inputSalinan.value, 10);
      const salinan = Math.max(1, Math.min(100, Number.isFinite(salinanParsed) ? salinanParsed : 1));
      const showBarcode = chkBarcode.checked;
      const showGrosir = chkGrosir.checked;
      const showToko = chkToko.checked;
      const namaToko = (store.getNamaToko ? store.getNamaToko() : (store.get('toko')?.nama || 'TOKO')).toUpperCase();
      const bersihTspl = (s) => String(s || '').replace(/"/g, "'").replace(/[^\x20-\x7E]/g, ' ').trim();

      const cmds = [];
      terpilihIds.forEach((id) => {
        const prod = semuaProduk.find((p) => p.id === id);
        if (!prod) return;
        const nama = bersihTspl(prod.nama || 'PRODUK').toUpperCase();
        const maksKarakter = wMm >= 90 ? 34 : (wMm >= 65 ? 26 : 22);
        const baris1 = nama.slice(0, maksKarakter);
        const baris2 = nama.slice(maksKarakter, maksKarakter * 2);
        const satuan = bersihTspl((prod.satuan_dasar || 'PCS').toUpperCase());
        const hargaRitelNum = Number(prod.harga_ritel) || 0;
        const hargaGrosirNum = Number(prod.harga_grosir) || 0;
        const minGrosir = Number(prod.min_grosir_qty) || 0;
        const hargaTeks = bersihTspl(`Rp ${formatRupiah(hargaRitelNum, false)} /${satuan}`);
        const grosirTeks = (showGrosir && hargaGrosirNum > 0 && hargaGrosirNum !== hargaRitelNum)
          ? bersihTspl(minGrosir > 0 ? `Grosir Rp ${formatRupiah(hargaGrosirNum, false)} (min ${formatQty(minGrosir)})` : `Grosir Rp ${formatRupiah(hargaGrosirNum, false)}`)
          : '';
        const kodeBc = bersihTspl(prod.barcode || prod.sku || prod.id.substring(0, 8)).replace(/[^A-Za-z0-9\-_]/g, '') || '000000';

        cmds.push(`SIZE ${wMm} mm,${hMm} mm`);
        cmds.push('GAP 2 mm,0 mm');
        cmds.push('DIRECTION 1');
        cmds.push('CLS');
        let y = 12;
        if (showToko) {
          cmds.push(`TEXT 14,${y},"1",0,1,1,"${bersihTspl(namaToko).slice(0, maksKarakter)}"`);
          y += 18;
        }
        cmds.push(`TEXT 14,${y},"2",0,1,1,"${baris1}"`);
        y += 24;
        if (baris2) {
          cmds.push(`TEXT 14,${y},"2",0,1,1,"${baris2}"`);
          y += 22;
        }
        const scaleHarga = wMm >= 90 ? '2' : '1';
        cmds.push(`TEXT 14,${y},"3",0,${scaleHarga},${scaleHarga},"${hargaTeks}"`);
        y += wMm >= 90 ? 44 : 28;
        if (grosirTeks && y + 18 < Math.round(hMm * 8)) {
          cmds.push(`TEXT 14,${y},"1",0,1,1,"${grosirTeks}"`);
          y += 18;
        }
        if (showBarcode && y + 40 < Math.round(hMm * 8)) {
          const hBar = Math.max(24, Math.min(48, Math.round(hMm * 8) - y - 22));
          cmds.push(`BARCODE ${Math.max(14, Math.min(24, Math.floor(dotW * 0.04)))},${y},"128",${hBar},1,0,2,2,"${kodeBc}"`);
        }
        cmds.push(`PRINT ${salinan},1`);
      });

      const teks = cmds.join('\r\n') + '\r\n';
      const arr = new Uint8Array(teks.length);
      for (let i = 0; i < teks.length; i++) arr[i] = teks.charCodeAt(i) & 0x7f;
      return arr;
    };

    btnCetakTspl?.addEventListener('click', async () => {
      if (terpilihIds.size === 0) {
        showToast('Pilih minimal satu produk untuk dicetak label harganya', 'warning');
        return;
      }
      const bytes = susunPerintahTspl();
      await cetakDirectUsbDesktop(bytes, 'Price Tag TSPL Roll');
    });

    // Tombol Cetak Presisi A4 / Roll (Android Native Print & Browser Print)
    $('#btn-cetak-label-semua', container)?.addEventListener('click', () => {
      if (terpilihIds.size === 0) {
        showToast('Pilih minimal satu produk untuk dicetak label harganya', 'warning');
        return;
      }
      const tpl = selTemplate.value in TEMPLATE_META ? selTemplate.value : 'a4';
      const meta = TEMPLATE_META[tpl];
      if (printArea && window.AndroidApp && typeof window.AndroidApp.printHtml === 'function') {
        const primaryColor = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#1e293b';
        const pageRuleAndroid = meta.isRoll
          ? `@page { size: ${meta.wMm}mm ${meta.hMm}mm; margin: 1.5mm; }`
          : '@page { size: A4 portrait; margin: 7mm; }';
        const htmlLabel = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Price Tag POS</title><style>
          ${pageRuleAndroid}
          * { box-sizing: border-box; }
          body { margin: 0; font-family: Arial, Helvetica, sans-serif; background: #ffffff; color: #111827; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .ptag-print-page { display: grid; width: 100%; page-break-after: always; break-after: page; }
          .ptag-print-page:last-child { page-break-after: auto; break-after: auto; }
          .ptag-print-page.is-a4 { grid-template-columns: repeat(3, 1fr); gap: 3mm; }
          .ptag-print-page.is-standar { grid-template-columns: repeat(3, 60mm); gap: 4mm; justify-content: center; }
          .ptag-print-page.is-kompak { grid-template-columns: repeat(2, 70mm); gap: 3.5mm; justify-content: center; }
          .ptag-print-page.is-display { grid-template-columns: repeat(2, 92mm); gap: 5mm; justify-content: center; }
          .ptag-print-page.is-roll { grid-template-columns: 1fr; gap: 0; }
          .ptag-print-page.is-roll .ptag-label { width: 100%; height: ${meta.isRoll ? Math.max(20, meta.hMm - 3.5) : 36}mm; }
          .ptag-label { background: #fff; border: 1.5px solid #111827; border-radius: 4px; overflow: hidden; display: flex; flex-direction: column; page-break-inside: avoid; break-inside: avoid; }
          .ptag-label.tone-brand { border-color: ${primaryColor}; }
          .ptag-label-head { display: flex; justify-content: space-between; align-items: center; padding: 3px 6px; background: #111827; color: #fff; font-size: 8px; font-weight: 700; text-transform: uppercase; }
          .ptag-label.tone-brand .ptag-label-head { background: ${primaryColor}; }
          .ptag-label-body { padding: 5px 7px; display: flex; flex-direction: column; gap: 4px; flex: 1; justify-content: space-between; }
          .ptag-label-title { font-size: 10.5px; font-weight: 800; line-height: 1.25; text-transform: uppercase; }
          .ptag-label.size-display .ptag-label-title { font-size: 14px; }
          .ptag-label-price-band { background: #f3f4f6; border: 1px solid #d1d5db; border-radius: 3px; padding: 4px 5px; text-align: center; }
          .ptag-label-price-main { display: flex; align-items: baseline; justify-content: center; gap: 3px; line-height: 1; color: #b91c1c; font-family: monospace; }
          .ptag-label.tone-brand .ptag-label-price-main { color: ${primaryColor}; }
          .ptag-label.tone-mono .ptag-label-price-main { color: #111827; }
          .ptag-label-rp { font-size: 9px; font-weight: 700; }
          .ptag-label-num { font-size: 17px; font-weight: 900; }
          .ptag-label.size-display .ptag-label-num { font-size: 26px; }
          .ptag-label-unit { font-size: 8.5px; font-weight: 700; color: #4b5563; font-family: Arial, sans-serif; }
          .ptag-label-grosir { display: inline-block; margin-top: 2px; font-size: 8.5px; font-weight: 700; color: #1d4ed8; background: #fff; border: 1px solid #cbd5e1; border-radius: 99px; padding: 1px 6px; }
          .ptag-label.tone-mono .ptag-label-grosir { color: #111827; }
          .ptag-label-meta { display: flex; justify-content: space-between; font-size: 8px; color: #4b5563; border-top: 1px dashed #cbd5e1; padding-top: 2px; }
          .ptag-label-barcode { text-align: center; }
          .ptag-label-barcode svg { max-width: 100%; height: auto; }
        </style></head><body>${printArea.innerHTML}</body></html>`;
        if (cetakHtmlPintar(htmlLabel, 'Price Tag POS Kasir')) return;
      }
      window.print();
    });

  } catch (err) {
    areaList.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message || 'Gagal memuat katalog produk')}</div>`;
  }

  return () => {
    document.getElementById('style-pricetag-print')?.remove();
  };
}

