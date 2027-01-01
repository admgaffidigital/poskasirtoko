/**
 * opname-pdf.js — Generator Formulir Cetak Stok Opname Manual (A4 Siap Cetak / PDF & Excel CSV)
 * Dirancang untuk perhitungan fisik di lapangan / gudang menggunakan papan jalan & pulpen,
 * lalu hasilnya diinput kembali ke menu Stok Opname pada aplikasi.
 */

import { apiCall, ambilSemuaProdukLokalAktif } from '../api.js';
import { store } from '../state.js';
import { escapeHtml, formatQty, formatTanggal } from './format.js';
import { showModal, showToast, ICONS } from './ui.js';
import { cetakHtmlPintar } from './native.js';
import { eksporWorkbookXlsx } from './excel.js';

function ambilDaftarVarianAktif(prd) {
  if (!prd || !prd.punya_varian || !Array.isArray(prd.varian)) return [];
  return prd.varian.filter((v) => v && !v.deleted && v.aktif !== false);
}

function ambilStokLokasi(obj, lokasi) {
  const sTot = Number(obj?.stok || 0);
  const sToko = obj?.stok_toko !== undefined ? Number(obj.stok_toko || 0) : sTot;
  const sGudang = obj?.stok_gudang !== undefined ? Number(obj.stok_gudang || 0) : 0;
  if (lokasi === 'gudang') return sGudang;
  if (lokasi === 'toko') return sToko;
  return sTot;
}

/** Muat 100% seluruh produk aktif & daftar kategori (instan dari cache lokal bila tersedia) */
async function muatSemuaProdukDanKategori() {
  const [katRes, lokalProduk] = await Promise.all([
    apiCall('kategori.list', { limit: 500 }).catch(() => ({ items: [] })),
    Promise.resolve(ambilSemuaProdukLokalAktif())
  ]);

  const daftarKategori = Array.isArray(katRes?.items) ? katRes.items.filter((k) => k && !k.deleted) : [];
  let semuaProduk = Array.isArray(lokalProduk) ? lokalProduk : null;

  if (!semuaProduk) {
    semuaProduk = [];
    let page = 1;
    let total = Infinity;
    while (semuaProduk.length < total && page <= 12) {
      const res = await apiCall('produk.list', { aktif_saja: true, page, limit: 500 });
      const batch = Array.isArray(res?.items) ? res.items : [];
      semuaProduk.push(...batch);
      total = Number(res?.total ?? semuaProduk.length);
      if (batch.length < 500) break;
      page++;
    }
  }

  return { semuaProduk, daftarKategori };
}

/** Ratakan daftar produk & varian menjadi baris-baris item opname sesuai filter */
function susunBarisOpname(semuaProduk, petaKategori, daftarKategori, opsi) {
  const lokasi = opsi.lokasi || 'toko';
  const filterStok = opsi.filterStok || 'semua';
  const q = String(opsi.q || '').trim().toLowerCase();

  let targetKatIds = null;
  if (opsi.kategoriId) {
    targetKatIds = new Set([opsi.kategoriId]);
    daftarKategori.forEach((k) => {
      if (k && k.parent_id === opsi.kategoriId) targetKatIds.add(k.id);
    });
  }

  const rows = [];
  for (const pr of semuaProduk) {
    if (!pr || pr.deleted || pr.aktif === false) continue;
    if (targetKatIds && !targetKatIds.has(pr.kategori_id)) continue;

    const katNama = petaKategori.get(pr.kategori_id) || pr.kategori_nama || 'Tanpa Kategori';
    const satuan = String(pr.satuan_dasar || 'PCS').trim() || 'PCS';
    const stokMin = Number(pr.stok_min || 0);
    const varianAktif = ambilDaftarVarianAktif(pr);

    if (pr.punya_varian && varianAktif.length > 0) {
      for (const v of varianAktif) {
        const sToko = v.stok_toko !== undefined ? Number(v.stok_toko || 0) : Number(v.stok || 0);
        const sGudang = Number(v.stok_gudang || 0);
        const sLok = ambilStokLokasi(v, lokasi);
        const sku = String(v.sku || pr.sku || '').trim();
        const barcode = String(v.barcode || pr.barcode || '').trim();
        const nama = `${pr.nama || 'Produk'} — ${v.nama_varian || v.nama || 'Varian'}`;

        if (!lolosFilterItem({ nama, sku, barcode, katNama, sLok, stokMin }, filterStok, q)) continue;
        rows.push({
          kategori: katNama,
          sku,
          barcode,
          nama,
          satuan,
          stok_toko: sToko,
          stok_gudang: sGudang,
          stok_lokasi: sLok,
          stok_min: stokMin
        });
      }
    } else {
      const sToko = pr.stok_toko !== undefined ? Number(pr.stok_toko || 0) : Number(pr.stok || 0);
      const sGudang = Number(pr.stok_gudang || 0);
      const sLok = ambilStokLokasi(pr, lokasi);
      const sku = String(pr.sku || '').trim();
      const barcode = String(pr.barcode || '').trim();
      const nama = String(pr.nama || 'Produk');

      if (!lolosFilterItem({ nama, sku, barcode, katNama, sLok, stokMin }, filterStok, q)) continue;
      rows.push({
        kategori: katNama,
        sku,
        barcode,
        nama,
        satuan,
        stok_toko: sToko,
        stok_gudang: sGudang,
        stok_lokasi: sLok,
        stok_min: stokMin
      });
    }
  }

  rows.sort((a, b) => {
    if (opsi.groupByCategory) {
      const cmpKat = a.kategori.localeCompare(b.kategori, 'id');
      if (cmpKat !== 0) return cmpKat;
    }
    return a.nama.localeCompare(b.nama, 'id');
  });

  return rows;
}

function lolosFilterItem(item, filterStok, q) {
  if (filterStok === 'ada_stok' && item.sLok <= 0) return false;
  if (filterStok === 'kritis' && item.sLok > item.stokMin) return false;
  if (filterStok === 'habis' && item.sLok > 0) return false;
  if (q) {
    const hay = `${item.nama} ${item.sku} ${item.barcode} ${item.katNama}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

function labelLokasiOpname(lokasi) {
  if (lokasi === 'gudang') return 'Stok Gudang';
  if (lokasi === 'semua') return 'Toko (Etalase) & Gudang';
  return 'Stok Toko (Etalase)';
}

/** Susun dokumen HTML A4 Hitam-Putih tajam siap cetak / Save as PDF */
export function buatHtmlFormOpnameA4(rows, opsi = {}) {
  const cfg = store.get('pengaturan') || {};
  const tokoNama = String(cfg.toko_nama || 'TOKO BANGUNAN').trim();
  const tokoAlamat = String(cfg.toko_alamat || '').trim();
  const tokoHp = String(cfg.toko_hp || '').trim();
  const logoToko = store.getLogoCetak ? store.getLogoCetak('dokumen') : (store.getLogoToko ? store.getLogoToko() : String(cfg.toko_logo_url || ''));

  const lokasi = opsi.lokasi || 'toko';
  const isGabungan = lokasi === 'semua';
  const tampilSistem = Boolean(opsi.tampilSistem);
  const groupByCategory = Boolean(opsi.groupByCategory);
  const barisKosong = Math.max(0, Math.min(20, parseInt(String(opsi.barisKosong ?? 5), 10) || 0));
  const areaRak = String(opsi.areaRak || '').trim();
  const namaPetugas = String(opsi.namaPetugas || '').trim();
  const kategoriLabel = String(opsi.kategoriLabel || 'Semua Kategori');

  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const kodeForm = `FSO-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const tglCetak = formatTanggal(now.toISOString());

  let colCount = 6;
  let theadCols = '';
  if (isGabungan) {
    if (tampilSistem) {
      colCount = 9;
      theadCols = `
        <th style="width: 28px; text-align: center;">No</th>
        <th style="width: 96px;">SKU / Kode</th>
        <th>Nama Produk &amp; Varian</th>
        <th style="width: 44px; text-align: center;">Sat</th>
        <th style="width: 54px; text-align: right;">Sis. Toko</th>
        <th style="width: 54px; text-align: right;">Sis. Gdg</th>
        <th style="width: 66px; text-align: center;">Fisik Toko</th>
        <th style="width: 66px; text-align: center;">Fisik Gdg</th>
        <th style="width: 115px;">Catatan / Kondisi</th>
      `;
    } else {
      colCount = 7;
      theadCols = `
        <th style="width: 28px; text-align: center;">No</th>
        <th style="width: 102px;">SKU / Kode</th>
        <th>Nama Produk &amp; Varian</th>
        <th style="width: 46px; text-align: center;">Sat</th>
        <th style="width: 78px; text-align: center;">Fisik Toko</th>
        <th style="width: 78px; text-align: center;">Fisik Gudang</th>
        <th style="width: 135px;">Catatan / Kondisi</th>
      `;
    }
  } else if (tampilSistem) {
    colCount = 8;
    theadCols = `
      <th style="width: 28px; text-align: center;">No</th>
      <th style="width: 100px;">SKU / Kode</th>
      <th>Nama Produk &amp; Varian</th>
      <th style="width: 46px; text-align: center;">Sat</th>
      <th style="width: 62px; text-align: right;">Sistem</th>
      <th style="width: 74px; text-align: center;">Fisik Riil</th>
      <th style="width: 58px; text-align: center;">Selisih</th>
      <th style="width: 125px;">Catatan / Alasan</th>
    `;
  } else {
    colCount = 6;
    theadCols = `
      <th style="width: 28px; text-align: center;">No</th>
      <th style="width: 108px;">SKU / Kode</th>
      <th>Nama Produk &amp; Varian</th>
      <th style="width: 48px; text-align: center;">Sat</th>
      <th style="width: 92px; text-align: center;">Hasil Hitung Fisik</th>
      <th style="width: 165px;">Catatan / Kondisi Barang</th>
    `;
  }

  let bodyRowsHtml = '';
  let lastKat = null;
  let noUrut = 0;

  for (const r of rows) {
    if (groupByCategory && r.kategori !== lastKat) {
      lastKat = r.kategori;
      bodyRowsHtml += `
        <tr class="kat-row">
          <td colspan="${colCount}">${escapeHtml(r.kategori)}</td>
        </tr>
      `;
    }
    noUrut++;
    const skuHtml = r.sku
      ? `<div class="mono fw-b">${escapeHtml(r.sku)}</div>${r.barcode && r.barcode !== r.sku ? `<div class="mono sub-code">${escapeHtml(r.barcode)}</div>` : ''}`
      : (r.barcode ? `<div class="mono">${escapeHtml(r.barcode)}</div>` : '<span class="muted">-</span>');

    if (isGabungan) {
      bodyRowsHtml += `
        <tr>
          <td class="tc">${noUrut}</td>
          <td>${skuHtml}</td>
          <td class="nama-cell">${escapeHtml(r.nama)}</td>
          <td class="tc">${escapeHtml(r.satuan)}</td>
          ${tampilSistem ? `<td class="tr mono">${formatQty(r.stok_toko)}</td><td class="tr mono">${formatQty(r.stok_gudang)}</td>` : ''}
          <td class="write-box"></td>
          <td class="write-box"></td>
          <td class="write-box"></td>
        </tr>
      `;
    } else {
      bodyRowsHtml += `
        <tr>
          <td class="tc">${noUrut}</td>
          <td>${skuHtml}</td>
          <td class="nama-cell">${escapeHtml(r.nama)}</td>
          <td class="tc">${escapeHtml(r.satuan)}</td>
          ${tampilSistem ? `<td class="tr mono">${formatQty(r.stok_lokasi)}</td>` : ''}
          <td class="write-box"></td>
          ${tampilSistem ? `<td class="write-box"></td>` : ''}
          <td class="write-box"></td>
        </tr>
      `;
    }
  }

  if (barisKosong > 0) {
    bodyRowsHtml += `
      <tr class="kat-row">
        <td colspan="${colCount}">TEMUAN TAMBAHAN DI LAPANGAN (BELUM TERDAFTAR / CATATAN MANUAL)</td>
      </tr>
    `;
    for (let i = 0; i < barisKosong; i++) {
      noUrut++;
      bodyRowsHtml += `
        <tr class="extra-row">
          <td class="tc">${noUrut}</td>
          <td class="write-box"></td>
          <td class="write-box"></td>
          <td class="write-box"></td>
          ${isGabungan && tampilSistem ? '<td class="write-box"></td><td class="write-box"></td>' : ''}
          ${!isGabungan && tampilSistem ? '<td class="write-box"></td>' : ''}
          <td class="write-box"></td>
          ${isGabungan || tampilSistem ? '<td class="write-box"></td>' : ''}
          <td class="write-box"></td>
        </tr>
      `;
    }
  }

  const modeBadge = tampilSistem ? 'MODE AUDIT (DENGAN STOK SISTEM)' : 'BLIND COUNT (TANPA STOK SISTEM)';

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<title>Form Stok Opname Manual - ${escapeHtml(tokoNama)}</title>
<style>
  @page { size: A4 portrait; margin: 10mm 11mm; }
  * { box-sizing: border-box; }
  html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
    color: #0f172a;
    font-size: 9pt;
    line-height: 1.35;
    margin: 0;
    padding: 14px 16px;
    background: #ffffff;
  }
  @media print {
    body { padding: 0; }
  }
  .kop {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    border-bottom: 2px solid #0f172a;
    padding-bottom: 8px;
    margin-bottom: 10px;
  }
  .kop-left { display: flex; align-items: flex-start; gap: 10px; }
  .kop-logo { width: 42px; height: 42px; object-fit: contain; border-radius: 4px; flex-shrink: 0; }
  .kop h1 { margin: 0; font-size: 13pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.3px; }
  .kop .sub { font-size: 8pt; color: #475569; margin-top: 2px; }
  .kop-right { text-align: right; flex-shrink: 0; }
  .doc-title { font-size: 11.5pt; font-weight: bold; letter-spacing: 0.3px; text-transform: uppercase; }
  .doc-badge {
    display: inline-block;
    margin-top: 4px;
    padding: 2px 7px;
    border: 1px solid #334155;
    border-radius: 3px;
    font-size: 7.5pt;
    font-weight: bold;
    background: #f8fafc;
  }
  .meta-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 6px 14px;
    border: 1px solid #94a3b8;
    border-radius: 4px;
    padding: 7px 10px;
    margin-bottom: 10px;
    background: #f8fafc;
    font-size: 8.5pt;
  }
  .meta-row { display: flex; gap: 6px; align-items: baseline; }
  .meta-lbl { font-weight: bold; color: #334155; min-width: 92px; flex-shrink: 0; }
  .meta-val { flex: 1; border-bottom: 1px dotted #64748b; min-height: 14px; padding-bottom: 1px; }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 8.5pt;
  }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  th, td {
    border: 1px solid #475569;
    padding: 5px 6px;
    vertical-align: middle;
  }
  th {
    background: #e2e8f0;
    color: #0f172a;
    font-weight: bold;
    text-align: left;
    font-size: 8pt;
    text-transform: uppercase;
  }
  .kat-row td {
    background: #f1f5f9;
    font-weight: bold;
    font-size: 8pt;
    text-transform: uppercase;
    letter-spacing: 0.25px;
    padding: 4px 6px;
    color: #1e293b;
  }
  .nama-cell { font-weight: bold; }
  .write-box { height: 26px; background: #ffffff; }
  .extra-row td { height: 26px; }
  .tc { text-align: center; }
  .tr { text-align: right; }
  .mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 8pt; }
  .fw-b { font-weight: bold; }
  .sub-code { font-size: 7pt; color: #64748b; }
  .muted { color: #64748b; }
  .ttd-wrap {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 18px;
    margin-top: 18px;
    page-break-inside: avoid;
  }
  .ttd-box { text-align: center; font-size: 8.5pt; }
  .ttd-title { font-weight: bold; color: #1e293b; }
  .ttd-space { height: 48px; }
  .ttd-line {
    border-top: 1px solid #334155;
    width: 150px;
    margin: 0 auto;
    padding-top: 3px;
    font-size: 8pt;
    color: #475569;
  }
  .foot-note {
    margin-top: 12px;
    padding-top: 6px;
    border-top: 1px dashed #94a3b8;
    font-size: 7.5pt;
    color: #475569;
    display: flex;
    justify-content: space-between;
    gap: 8px;
  }
</style>
</head>
<body>
  <div class="kop">
    <div class="kop-left">
      ${logoToko ? `<img class="kop-logo" src="${escapeHtml(logoToko)}" alt="Logo">` : ''}
      <div>
        <h1>${escapeHtml(tokoNama)}</h1>
        ${tokoAlamat ? `<div class="sub">${escapeHtml(tokoAlamat)}</div>` : ''}
        ${tokoHp ? `<div class="sub">Telp/WA: ${escapeHtml(tokoHp)}</div>` : ''}
      </div>
    </div>
    <div class="kop-right">
      <div class="doc-title">Formulir Stok Opname Manual</div>
      <div class="sub">No. Ref: <strong>${escapeHtml(kodeForm)}</strong> • Cetak: ${escapeHtml(tglCetak)}</div>
      <div><span class="doc-badge">${escapeHtml(modeBadge)}</span></div>
    </div>
  </div>

  <div class="meta-grid">
    <div class="meta-row">
      <span class="meta-lbl">Lokasi Opname</span>
      <span class="meta-val"><strong>${escapeHtml(labelLokasiOpname(lokasi))}</strong></span>
    </div>
    <div class="meta-row">
      <span class="meta-lbl">Tanggal Hitung</span>
      <span class="meta-val">&nbsp;</span>
    </div>
    <div class="meta-row">
      <span class="meta-lbl">Kategori / Rak</span>
      <span class="meta-val">${escapeHtml(kategoriLabel)}${areaRak ? ` — ${escapeHtml(areaRak)}` : ''}</span>
    </div>
    <div class="meta-row">
      <span class="meta-lbl">Petugas Hitung</span>
      <span class="meta-val">${namaPetugas ? escapeHtml(namaPetugas) : '&nbsp;'}</span>
    </div>
  </div>

  <table>
    <thead>
      <tr>${theadCols}</tr>
    </thead>
    <tbody>
      ${bodyRowsHtml || `<tr><td colspan="${colCount}" class="tc muted" style="padding: 18px;">Tidak ada item produk sesuai filter.</td></tr>`}
    </tbody>
  </table>

  <div class="ttd-wrap">
    <div class="ttd-box">
      <div class="ttd-title">Petugas Hitung Lapangan</div>
      <div class="ttd-space"></div>
      <div class="ttd-line">${namaPetugas ? escapeHtml(namaPetugas) : '( .................................. )'}</div>
    </div>
    <div class="ttd-box">
      <div class="ttd-title">Diperiksa Oleh (Admin / Gudang)</div>
      <div class="ttd-space"></div>
      <div class="ttd-line">( .................................. )</div>
    </div>
    <div class="ttd-box">
      <div class="ttd-title">Disetujui Oleh (Pemilik Toko)</div>
      <div class="ttd-space"></div>
      <div class="ttd-line">( .................................. )</div>
    </div>
  </div>

  <div class="foot-note">
    <span>Total: <strong>${rows.length} item</strong>${barisKosong > 0 ? ` (+${barisKosong} baris kosong)` : ''} • Setelah selesai hitung di lapangan, input hasil fisik ke menu <strong>Stok Opname</strong> aplikasi.</span>
    <span>${escapeHtml(kodeForm)}</span>
  </div>
</body>
</html>`;
}

/** Ekspor lembar kerja opname manual ke Workbook Excel asli (.xlsx) rapi dengan kolom isi berwarna lembut */
function eksporCsvFormOpname(rows, opsi) {
  const lokasi = opsi.lokasi || 'toko';
  const isGabungan = lokasi === 'semua';
  const tampilSistem = Boolean(opsi.tampilSistem);
  const namaToko = store.get('pengaturan')?.nama_toko || 'GAFFI DIGITAL POS';

  const columns = isGabungan
    ? (tampilSistem
      ? [
        { label: 'No', type: 'center', width: 7 },
        { label: 'Kategori', type: 'text', width: 18 },
        { label: 'SKU', type: 'text', width: 16 },
        { label: 'Barcode', type: 'text', width: 18 },
        { label: 'Nama Produk & Varian', type: 'text', width: 34 },
        { label: 'Satuan', type: 'center', width: 10 },
        { label: 'Sistem Toko', type: 'qty', width: 13, headerStyle: 'slate' },
        { label: 'Sistem Gudang', type: 'qty', width: 14, headerStyle: 'slate' },
        { label: 'Fisik Toko (Isi)', type: 'center', width: 15, editable: true },
        { label: 'Fisik Gudang (Isi)', type: 'center', width: 16, editable: true },
        { label: 'Catatan / Kondisi', type: 'text', width: 24, editable: true }
      ]
      : [
        { label: 'No', type: 'center', width: 7 },
        { label: 'Kategori', type: 'text', width: 18 },
        { label: 'SKU', type: 'text', width: 16 },
        { label: 'Barcode', type: 'text', width: 18 },
        { label: 'Nama Produk & Varian', type: 'text', width: 34 },
        { label: 'Satuan', type: 'center', width: 10 },
        { label: 'Fisik Toko (Isi)', type: 'center', width: 15, editable: true },
        { label: 'Fisik Gudang (Isi)', type: 'center', width: 16, editable: true },
        { label: 'Catatan / Kondisi', type: 'text', width: 26, editable: true }
      ])
    : (tampilSistem
      ? [
        { label: 'No', type: 'center', width: 7 },
        { label: 'Kategori', type: 'text', width: 18 },
        { label: 'SKU', type: 'text', width: 16 },
        { label: 'Barcode', type: 'text', width: 18 },
        { label: 'Nama Produk & Varian', type: 'text', width: 34 },
        { label: 'Satuan', type: 'center', width: 10 },
        { label: 'Lokasi', type: 'center', width: 14 },
        { label: 'Stok Sistem', type: 'qty', width: 13, headerStyle: 'slate' },
        { label: 'Stok Fisik (Isi)', type: 'center', width: 15, editable: true },
        { label: 'Selisih', type: 'center', width: 12, editable: true },
        { label: 'Catatan / Alasan', type: 'text', width: 24, editable: true }
      ]
      : [
        { label: 'No', type: 'center', width: 7 },
        { label: 'Kategori', type: 'text', width: 18 },
        { label: 'SKU', type: 'text', width: 16 },
        { label: 'Barcode', type: 'text', width: 18 },
        { label: 'Nama Produk & Varian', type: 'text', width: 34 },
        { label: 'Satuan', type: 'center', width: 10 },
        { label: 'Lokasi', type: 'center', width: 14 },
        { label: 'Stok Fisik (Isi)', type: 'center', width: 15, editable: true },
        { label: 'Catatan / Kondisi', type: 'text', width: 26, editable: true }
      ]);

  const dataRows = rows.map((r, idx) => (isGabungan
    ? (tampilSistem
      ? [idx + 1, r.kategori || '', r.sku || '', r.barcode || '', r.nama || '', r.satuan || '', Number(r.stok_toko || 0), Number(r.stok_gudang || 0), '', '', '']
      : [idx + 1, r.kategori || '', r.sku || '', r.barcode || '', r.nama || '', r.satuan || '', '', '', ''])
    : (tampilSistem
      ? [idx + 1, r.kategori || '', r.sku || '', r.barcode || '', r.nama || '', r.satuan || '', labelLokasiOpname(lokasi), Number(r.stok_lokasi || 0), '', '', '']
      : [idx + 1, r.kategori || '', r.sku || '', r.barcode || '', r.nama || '', r.satuan || '', labelLokasiOpname(lokasi), '', ''])));

  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const namaFile = `form_stok_opname_${lokasi}_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}.xlsx`;
  const tglCetak = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;

  eksporWorkbookXlsx(namaFile, [{
    name: 'Form_Stok_Opname',
    title: `FORMULIR STOK OPNAME MANUAL — ${namaToko}`,
    subtitle: `Lokasi: ${labelLokasiOpname(lokasi)} • Tanggal: ${tglCetak} • Total ${dataRows.length} item • Isi hasil hitung fisik pada kolom berwarna krem.`,
    columns,
    rows: dataRows
  }]);
}

/** Cetak HTML dokumen A4 (Native Android PrintManager atau iframe Web) */
function cetakDokumenHtmlA4(htmlDoc, jobName) {
  if (cetakHtmlPintar(htmlDoc, jobName)) return;

  const oldFrame = document.getElementById('gaffi-print-opname-frame');
  if (oldFrame) oldFrame.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'gaffi-print-opname-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(htmlDoc);
  doc.close();

  const bersih = () => { if (iframe.parentNode) iframe.remove(); };
  const mulaiPrint = () => {
    try {
      iframe.contentWindow.addEventListener('afterprint', bersih, { once: true });
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } catch (err) {
      showToast('Gagal membuka dialog cetak browser: ' + err.message, 'error');
    }
    setTimeout(bersih, 60000);
  };

  setTimeout(() => {
    const imgs = Array.from(doc.querySelectorAll('img'));
    if (!imgs.length) { mulaiPrint(); return; }
    let done = false;
    const go = () => { if (done) return; done = true; clearTimeout(t); mulaiPrint(); };
    const t = setTimeout(go, 2500);
    let sisa = imgs.length;
    const tick = () => { if (--sisa <= 0) go(); };
    imgs.forEach((im) => im.complete ? tick() : (im.addEventListener('load', tick, { once: true }), im.addEventListener('error', tick, { once: true })));
  }, 140);
}

/** Buka Modal Cetak Formulir Stok Opname Manual (dengan filter & pratinjau live A4 terpusat) */
export async function bukaModalCetakFormOpname() {
  let cleanupResize = null;

  const modal = showModal({
    title: 'Cetak Form Stok Opname Manual (A4)',
    size: 'xl',
    onClose: () => {
      if (cleanupResize) cleanupResize();
    },
    body: `
      <div class="stack" style="gap: var(--sp-3);">
        <div class="alert alert-info" style="margin: 0;">
          ${ICONS.info}
          <div class="text-xs">
            Cetak kertas formulir ini untuk pencatatan hitung fisik manual di gudang/toko (papan jalan &amp; pulpen), lalu input hasilnya ke menu <strong>Stok Opname</strong>. Gunakan mode <strong>Blind Count</strong> agar petugas menghitung fisik jujur tanpa melihat angka sistem.
          </div>
        </div>

        <div class="card card-body" style="padding: var(--sp-3); background: var(--surface-2);">
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: var(--sp-2);">
            <div class="field" style="margin: 0;">
              <label class="field-label" for="fop-lokasi">Lokasi Opname</label>
              <select class="input input-sm" id="fop-lokasi">
                <option value="toko">Stok Toko (Etalase)</option>
                <option value="gudang">Stok Gudang</option>
                <option value="semua">Toko &amp; Gudang (2 Kolom)</option>
              </select>
            </div>
            <div class="field" style="margin: 0;">
              <label class="field-label" for="fop-kategori">Kategori Produk</label>
              <select class="input input-sm" id="fop-kategori">
                <option value="">Semua Kategori</option>
              </select>
            </div>
            <div class="field" style="margin: 0;">
              <label class="field-label" for="fop-filter-stok">Filter Barang</label>
              <select class="input input-sm" id="fop-filter-stok">
                <option value="semua">Semua Produk Aktif</option>
                <option value="ada_stok">Hanya Yang Ada Stok (&gt; 0)</option>
                <option value="kritis">Stok Menipis / Habis</option>
                <option value="habis">Stok Kosong (0)</option>
              </select>
            </div>
            <div class="field" style="margin: 0;">
              <label class="field-label" for="fop-mode">Mode Kolom Stok</label>
              <select class="input input-sm" id="fop-mode">
                <option value="blind">Blind Count (Tanpa Stok Sistem)</option>
                <option value="audit">Mode Audit (Tampilkan Stok Sistem)</option>
              </select>
            </div>
            <div class="field" style="margin: 0;">
              <label class="field-label" for="fop-cari">Filter Kata Kunci</label>
              <input type="search" class="input input-sm" id="fop-cari" placeholder="Cth: semen, pipa, cat...">
            </div>
            <div class="field" style="margin: 0;">
              <label class="field-label" for="fop-area">Area / Lorong Rak (Opsional)</label>
              <input type="text" class="input input-sm" id="fop-area" placeholder="Cth: Gudang Belakang / Rak A">
            </div>
            <div class="field" style="margin: 0;">
              <label class="field-label" for="fop-petugas">Nama Petugas Hitung (Opsional)</label>
              <input type="text" class="input input-sm" id="fop-petugas" placeholder="Kosongkan jika diisi pulpen">
            </div>
            <div class="field" style="margin: 0;">
              <label class="field-label" for="fop-kosong">Baris Kosong Tambahan</label>
              <select class="input input-sm" id="fop-kosong">
                <option value="0">Tanpa baris kosong</option>
                <option value="5" selected>+5 baris kosong</option>
                <option value="10">+10 baris kosong</option>
              </select>
            </div>
          </div>

          <div class="row-between items-center" style="margin-top: var(--sp-2); gap: var(--sp-2); flex-wrap: wrap;">
            <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer;" class="text-xs fw-medium">
              <input type="checkbox" id="fop-grup-kat" checked style="accent-color: var(--primary);">
              <span>Kelompokkan &amp; urutkan berdasarkan Kategori</span>
            </label>
            <span class="badge badge-info" id="fop-counter-badge">Memuat daftar produk...</span>
          </div>
        </div>

        <div class="katalog-a4-stage" id="fop-a4-stage">
          <div class="katalog-a4-viewport" id="fop-a4-viewport">
            <iframe id="fop-a4-iframe" title="Pratinjau Form Stok Opname A4"></iframe>
          </div>
        </div>
      </div>
    `,
    footer: `
      <div class="row-between items-center" style="width: 100%; gap: var(--sp-2); flex-wrap: wrap;">
        <button type="button" class="btn btn-ghost btn-sm" id="btn-fop-tutup">Tutup</button>
        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-fop-csv" disabled>
            ${ICONS.fileSpreadsheet}
            <span>Unduh Excel (.xlsx)</span>
          </button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-fop-cetak" disabled>
            ${ICONS.printer}
            <span>Cetak / Simpan PDF (A4)</span>
          </button>
        </div>
      </div>
    `
  });

  const elLokasi = modal.el.querySelector('#fop-lokasi');
  const elKat = modal.el.querySelector('#fop-kategori');
  const elFilterStok = modal.el.querySelector('#fop-filter-stok');
  const elMode = modal.el.querySelector('#fop-mode');
  const elCari = modal.el.querySelector('#fop-cari');
  const elArea = modal.el.querySelector('#fop-area');
  const elPetugas = modal.el.querySelector('#fop-petugas');
  const elKosong = modal.el.querySelector('#fop-kosong');
  const elGrupKat = modal.el.querySelector('#fop-grup-kat');
  const elCounter = modal.el.querySelector('#fop-counter-badge');
  const stageA4 = modal.el.querySelector('#fop-a4-stage');
  const viewportA4 = modal.el.querySelector('#fop-a4-viewport');
  const iframeA4 = modal.el.querySelector('#fop-a4-iframe');
  const btnCetak = modal.el.querySelector('#btn-fop-cetak');
  const btnCsv = modal.el.querySelector('#btn-fop-csv');

  modal.el.querySelector('#btn-fop-tutup')?.addEventListener('click', () => modal.close());

  let semuaProduk = [];
  let daftarKategori = [];
  let petaKategori = new Map();
  let barisAktif = [];
  let htmlAktif = '';

  const bacaOpsi = () => {
    const katId = elKat?.value || '';
    const katOpt = elKat?.selectedOptions?.[0];
    return {
      lokasi: elLokasi?.value || 'toko',
      kategoriId: katId,
      kategoriLabel: katId ? (katOpt?.textContent || 'Kategori Terpilih') : 'Semua Kategori',
      filterStok: elFilterStok?.value || 'semua',
      tampilSistem: elMode?.value === 'audit',
      q: elCari?.value || '',
      areaRak: elArea?.value || '',
      namaPetugas: elPetugas?.value || '',
      barisKosong: parseInt(elKosong?.value || '5', 10) || 0,
      groupByCategory: Boolean(elGrupKat?.checked)
    };
  };

  const sesuaikanSkala = () => {
    if (!stageA4 || !viewportA4 || !iframeA4) return;
    const lebarStage = Math.max(240, (stageA4.clientWidth || 320) - 18);
    const lebarA4 = 794;
    const scale = Math.min(1, lebarStage / lebarA4);
    let tinggi = 560;
    try {
      const doc = iframeA4.contentWindow?.document;
      if (doc && doc.body) {
        tinggi = Math.max(460, Math.ceil((doc.documentElement?.scrollHeight || doc.body.scrollHeight || 560) + 16));
      }
    } catch (_) { }
    iframeA4.style.width = `${lebarA4}px`;
    iframeA4.style.height = `${tinggi}px`;
    iframeA4.style.transform = `scale(${scale.toFixed(4)})`;
    viewportA4.style.width = `${Math.round(lebarA4 * scale)}px`;
    viewportA4.style.height = `${Math.round(tinggi * scale)}px`;
  };

  let resizeObs = null;
  if (typeof ResizeObserver !== 'undefined' && stageA4) {
    resizeObs = new ResizeObserver(sesuaikanSkala);
    resizeObs.observe(stageA4);
  }
  window.addEventListener('resize', sesuaikanSkala);
  cleanupResize = () => {
    if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }
    window.removeEventListener('resize', sesuaikanSkala);
  };

  const renderPreview = () => {
    const opsi = bacaOpsi();
    barisAktif = susunBarisOpname(semuaProduk, petaKategori, daftarKategori, opsi);
    htmlAktif = buatHtmlFormOpnameA4(barisAktif, opsi);

    const estHalaman = Math.max(1, Math.ceil((barisAktif.length + opsi.barisKosong + 4) / 26));
    if (elCounter) {
      elCounter.textContent = `${barisAktif.length} item siap cetak • ~${estHalaman} hal A4`;
    }
    if (btnCetak) btnCetak.disabled = (barisAktif.length === 0 && opsi.barisKosong === 0);
    if (btnCsv) btnCsv.disabled = barisAktif.length === 0;

    if (iframeA4) {
      const doc = iframeA4.contentWindow.document;
      doc.open();
      doc.write(htmlAktif);
      doc.close();
      setTimeout(sesuaikanSkala, 50);
      setTimeout(sesuaikanSkala, 250);
    }
  };

  // Bind semua filter ke pratinjau live
  [elLokasi, elKat, elFilterStok, elMode, elKosong, elGrupKat].forEach((el) => {
    el?.addEventListener('change', renderPreview);
  });
  let tCari = null;
  [elCari, elArea, elPetugas].forEach((el) => {
    el?.addEventListener('input', () => {
      clearTimeout(tCari);
      tCari = setTimeout(renderPreview, 180);
    });
  });

  btnCetak?.addEventListener('click', () => {
    if (!htmlAktif) return;
    cetakDokumenHtmlA4(htmlAktif, 'Form Stok Opname Manual');
  });

  btnCsv?.addEventListener('click', () => {
    if (!barisAktif.length) {
      showToast('Tidak ada data item untuk diekspor.', 'warning');
      return;
    }
    eksporCsvFormOpname(barisAktif, bacaOpsi());
    showToast(`Formulir CSV (${barisAktif.length} item) berhasil diunduh.`, 'success');
  });

  // Muat data produk & kategori
  try {
    const res = await muatSemuaProdukDanKategori();
    semuaProduk = res.semuaProduk;
    daftarKategori = res.daftarKategori;
    petaKategori = new Map(daftarKategori.map((k) => [k.id, k.nama]));

    if (elKat) {
      const sortedKat = [...daftarKategori].sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || ''), 'id'));
      elKat.innerHTML = `<option value="">Semua Kategori (${sortedKat.length})</option>` + sortedKat.map((k) =>
        `<option value="${escapeHtml(k.id)}">${escapeHtml(k.nama)}</option>`
      ).join('');
    }
    renderPreview();
  } catch (err) {
    if (elCounter) elCounter.textContent = 'Gagal memuat produk';
    showToast('Gagal memuat daftar produk untuk formulir opname: ' + err.message, 'error', 4500);
  }
}
