/**
 * evaluasi-pdf.js — Generator Laporan Evaluasi & Tutup Buku Bulanan (PDF A4 & Excel Multi-Sheet)
 * Khusus Owner & Admin untuk arsip evaluasi kinerja bulanan Toko Bangunan.
 */

import { formatRupiah, formatQty, formatTanggal, escapeHtml } from './format.js';
import { cetakHtmlPintar } from './native.js';
import { eksporWorkbookXlsx } from './excel.js';
import { store } from '../state.js';

const NAMA_BULAN_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export function formatLabelBulan(ymStr) {
  const parts = String(ymStr || '').split('-');
  const y = parts[0] || '';
  const m = parseInt(parts[1], 10);
  if (m >= 1 && m <= 12) return `${NAMA_BULAN_ID[m - 1]} ${y}`;
  return ymStr || '-';
}

function formatDeltaPersen(val) {
  const n = Number(val || 0);
  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toFixed(1)}%`;
}

/** Susun dokumen HTML A4 siap cetak / Save as PDF untuk Laporan Evaluasi Bulanan */
export function buatHtmlEvaluasiBulananA4(data) {
  const toko = data?.toko || { nama: 'TOKO BANGUNAN', alamat: '', hp: '' };
  const logoToko = store.getLogoCetak ? store.getLogoCetak('dokumen') : (toko.logo || (store.getLogoToko ? store.getLogoToko() : ''));
  const r = data?.ringkasan || {};
  const mom = data?.perbandingan_mom || {};
  const lalu = mom.ringkasan_lalu || {};
  const labelBulan = formatLabelBulan(data?.periode);
  const labelLalu = formatLabelBulan(mom.periode_lalu);
  const statusLabel = data?.status_buku === 'terkunci'
    ? 'ARSIP RESMI — PERIODE TERKUNCI'
    : 'PRATINJAU EVALUASI BULANAN (PERIODE TERBUKA)';

  const topProduk = Array.isArray(data?.top_produk_terlaris) ? data.top_produk_terlaris : [];
  const slowMoving = Array.isArray(data?.slow_moving) ? data.slow_moving.slice(0, 15) : [];
  const kategoriList = Array.isArray(data?.analisis_kategori) ? data.analisis_kategori.slice(0, 10) : [];
  const biayaList = Array.isArray(data?.analisis_biaya) ? data.analisis_biaya : [];

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<title>Laporan Evaluasi Bulanan ${escapeHtml(labelBulan)} - ${escapeHtml(toko.nama)}</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  * { box-sizing: border-box; }
  html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; color: #111827; font-size: 11px; line-height: 1.45; margin: 0; background: #ffffff; }
  .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f766e; padding-bottom: 8px; margin-bottom: 12px; }
  .hdr h1 { margin: 0; font-size: 16px; color: #0f766e; text-transform: uppercase; letter-spacing: 0.4px; }
  .hdr .sub { font-size: 10px; color: #4b5563; margin-top: 2px; }
  .badge { display: inline-block; padding: 3px 8px; border-radius: 4px; font-size: 9.5px; font-weight: 700; border: 1px solid #0f766e; color: #0f766e; background: #f0fdfa; }
  .sec-title { font-size: 12px; font-weight: 700; color: #0f766e; margin: 14px 0 6px; padding-bottom: 3px; border-bottom: 1px solid #cbd5e1; text-transform: uppercase; letter-spacing: 0.3px; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 10px; page-break-inside: avoid; break-inside: avoid; }
  .kpi { border: 1px solid #d1d5db; border-radius: 6px; padding: 8px; background: #f9fafb; }
  .kpi-lbl { font-size: 9.5px; color: #6b7280; text-transform: uppercase; }
  .kpi-val { font-size: 13px; font-weight: 700; margin-top: 3px; font-variant-numeric: tabular-nums; }
  .kpi-sub { font-size: 9px; color: #4b5563; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 4px; font-size: 10.5px; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; break-inside: avoid; }
  th, td { border: 1px solid #d1d5db; padding: 5px 7px; text-align: left; }
  th { background: #f1f5f9; font-weight: 700; color: #1e293b; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .pos { color: #047857; font-weight: 700; }
  .neg { color: #b91c1c; font-weight: 700; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .ttd { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 24px; page-break-inside: avoid; }
  .ttd-box { text-align: center; }
  .ttd-space { height: 52px; }
  .ttd-line { border-top: 1px solid #374151; width: 170px; margin: 0 auto; padding-top: 4px; font-weight: 600; }
  .foot { margin-top: 14px; font-size: 9px; color: #6b7280; text-align: center; border-top: 1px dashed #cbd5e1; padding-top: 6px; }
</style>
</head>
<body>
  <div class="hdr">
    <div style="display: flex; align-items: flex-start; gap: 10px;">
      ${logoToko ? `<img src="${escapeHtml(logoToko)}" alt="Logo" style="width: 44px; height: 44px; object-fit: contain; border-radius: 6px; flex-shrink: 0;">` : ''}
      <div>
        <h1>${escapeHtml(toko.nama)}</h1>
        ${toko.alamat ? `<div class="sub">${escapeHtml(toko.alamat)}</div>` : ''}
        ${toko.hp ? `<div class="sub">Telp/WA: ${escapeHtml(toko.hp)}</div>` : ''}
      </div>
    </div>
    <div style="text-align: right;">
      <div style="font-size: 13px; font-weight: 700;">LAPORAN EVALUASI &amp; TUTUP BUKU BULANAN</div>
      <div class="sub">Periode: <strong>${escapeHtml(labelBulan)}</strong> (${escapeHtml(data?.rentang?.dari || '')} s/d ${escapeHtml(data?.rentang?.sampai || '')})</div>
      <div style="margin-top: 4px;"><span class="badge">${escapeHtml(statusLabel)}</span></div>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi">
      <div class="kpi-lbl">Omset Bersih</div>
      <div class="kpi-val">${formatRupiah(r.omset_bersih || 0)}</div>
      <div class="kpi-sub">vs ${escapeHtml(labelLalu)}: <span class="${Number(mom.omset_persen) >= 0 ? 'pos' : 'neg'}">${formatDeltaPersen(mom.omset_persen)}</span></div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Laba Kotor (Margin)</div>
      <div class="kpi-val">${formatRupiah(r.laba_kotor || 0)}</div>
      <div class="kpi-sub">Margin: <strong>${Number(r.margin_persen || 0).toFixed(1)}%</strong></div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Biaya Operasional</div>
      <div class="kpi-val">${formatRupiah(r.total_biaya || 0)}</div>
      <div class="kpi-sub">vs Bulan Lalu: ${formatDeltaPersen(mom.biaya_persen)}</div>
    </div>
    <div class="kpi">
      <div class="kpi-lbl">Laba Bersih Riil</div>
      <div class="kpi-val ${Number(r.laba_bersih || 0) >= 0 ? 'pos' : 'neg'}">${formatRupiah(r.laba_bersih || 0)}</div>
      <div class="kpi-sub">vs Bulan Lalu: <span class="${Number(mom.laba_bersih_persen) >= 0 ? 'pos' : 'neg'}">${formatDeltaPersen(mom.laba_bersih_persen)}</span></div>
    </div>
  </div>

  <div class="sec-title">1. Ringkasan Keuangan &amp; Perbandingan Bulan Lalu (${escapeHtml(labelLalu)})</div>
  <table>
    <thead>
      <tr>
        <th>Indikator Keuangan</th>
        <th class="num">${escapeHtml(labelBulan)}</th>
        <th class="num">${escapeHtml(labelLalu)}</th>
        <th class="num">Banding Bulan Lalu</th>
      </tr>
    </thead>
    <tbody>
      <tr><td>Total Transaksi Final</td><td class="num">${r.total_transaksi || 0} Nota</td><td class="num">${lalu.total_transaksi || 0} Nota</td><td class="num">${formatDeltaPersen(mom.transaksi_persen)}</td></tr>
      <tr><td>Omset Penjualan Bersih</td><td class="num">${formatRupiah(r.omset_bersih || 0)}</td><td class="num">${formatRupiah(lalu.omset_bersih || 0)}</td><td class="num">${formatDeltaPersen(mom.omset_persen)}</td></tr>
      <tr><td>Total HPP (Modal Barang)</td><td class="num">${formatRupiah(r.total_hpp || 0)}</td><td class="num">-</td><td class="num">-</td></tr>
      <tr><td>Laba Kotor Bersih</td><td class="num">${formatRupiah(r.laba_kotor || 0)}</td><td class="num">${formatRupiah(lalu.laba_kotor || 0)}</td><td class="num">${formatDeltaPersen(mom.laba_kotor_persen)}</td></tr>
      <tr><td>Total Biaya Operasional</td><td class="num">${formatRupiah(r.total_biaya || 0)}</td><td class="num">${formatRupiah(lalu.total_biaya || 0)}</td><td class="num">${formatDeltaPersen(mom.biaya_persen)}</td></tr>
      <tr><td>Kerugian Barang Rusak (Write-Off)</td><td class="num">${formatRupiah(r.total_kerugian_rusak || 0)}</td><td class="num">${formatRupiah(lalu.total_kerugian_rusak || 0)}</td><td class="num">-</td></tr>
      <tr><td><strong>Laba Bersih Riil</strong></td><td class="num"><strong>${formatRupiah(r.laba_bersih || 0)}</strong></td><td class="num"><strong>${formatRupiah(lalu.laba_bersih || 0)}</strong></td><td class="num"><strong>${formatDeltaPersen(mom.laba_bersih_persen)}</strong></td></tr>
      <tr><td>Arus Kas Bersih (Masuk - Keluar)</td><td class="num">${formatRupiah(r.arus_kas_bersih || 0)}</td><td class="num">${formatRupiah(lalu.arus_kas_bersih || 0)}</td><td class="num">-</td></tr>
      <tr><td>Total Pembelian Stok Masuk</td><td class="num">${formatRupiah(r.total_pembelian || 0)}</td><td class="num">-</td><td class="num">-</td></tr>
      <tr><td>Posisi Piutang / Hutang Akhir Bulan</td><td class="num">Piutang: ${formatRupiah(r.saldo_piutang || 0)}</td><td class="num">Hutang: ${formatRupiah(r.saldo_hutang || 0)}</td><td class="num">Stok: ${formatRupiah(r.valuasi_stok || 0)}</td></tr>
      <tr><td>Rekap Shift Kasir (${r.total_shift || 0} Shift)</td><td class="num" colspan="2">Akumulasi Selisih Laci Shift</td><td class="num ${Number(r.selisih_shift || 0) < 0 ? 'neg' : 'pos'}">${formatRupiah(r.selisih_shift || 0)}</td></tr>
    </tbody>
  </table>

  <div class="sec-title">2. Top 10 Produk Terlaris Bulan ${escapeHtml(labelBulan)}</div>
  <table>
    <thead>
      <tr>
        <th style="width: 28px;">#</th>
        <th>Nama Produk</th>
        <th class="num">Qty Terjual</th>
        <th class="num">Total Omset</th>
        <th class="num">Estimasi Laba</th>
      </tr>
    </thead>
    <tbody>
      ${topProduk.length ? topProduk.map((p, i) => `
        <tr>
          <td>${i + 1}</td>
          <td>${escapeHtml(p.nama)}</td>
          <td class="num">${formatQty(p.qty)}</td>
          <td class="num">${formatRupiah(p.omset)}</td>
          <td class="num">${formatRupiah(p.laba)}</td>
        </tr>
      `).join('') : '<tr><td colspan="5" style="text-align:center;color:#6b7280;">Belum ada penjualan pada bulan ini.</td></tr>'}
    </tbody>
  </table>

  <div class="two-col">
    <div>
      <div class="sec-title">3. Performa Kategori</div>
      <table>
        <thead><tr><th>Kategori</th><th class="num">Omset</th><th class="num">Laba</th></tr></thead>
        <tbody>
          ${kategoriList.length ? kategoriList.map((k) => `
            <tr><td>${escapeHtml(k.kategori || k.nama || '-')}</td><td class="num">${formatRupiah(k.omset)}</td><td class="num">${formatRupiah(k.laba)}</td></tr>
          `).join('') : '<tr><td colspan="3" style="text-align:center;color:#6b7280;">Belum ada data kategori.</td></tr>'}
        </tbody>
      </table>
    </div>
    <div>
      <div class="sec-title">4. Rincian Biaya Operasional</div>
      <table>
        <thead><tr><th>Kategori Biaya</th><th class="num">Nominal</th><th class="num">Porsi</th></tr></thead>
        <tbody>
          ${biayaList.length ? biayaList.map((b) => `
            <tr><td>${escapeHtml(b.kategori)}</td><td class="num">${formatRupiah(b.nominal)}</td><td class="num">${b.persen}%</td></tr>
          `).join('') : '<tr><td colspan="3" style="text-align:center;color:#6b7280;">Tidak ada biaya operasional.</td></tr>'}
        </tbody>
      </table>
    </div>
  </div>

  <div class="sec-title">5. Evaluasi Barang Lambat Laku / Belum Terjual (0 Penjualan Bulan Ini — ${data?.total_slow_moving || 0} Item, Modal Tertahan: ${formatRupiah(data?.nilai_slow_moving || 0)})</div>
  <table>
    <thead>
      <tr>
        <th>SKU</th>
        <th>Nama Produk</th>
        <th class="num">Stok</th>
        <th class="num">HPP</th>
        <th class="num">Nilai Modal Tertahan</th>
      </tr>
    </thead>
    <tbody>
      ${slowMoving.length ? slowMoving.map((d) => `
        <tr>
          <td>${escapeHtml(d.sku)}</td>
          <td>${escapeHtml(d.nama)}</td>
          <td class="num">${formatQty(d.stok)} ${escapeHtml(d.satuan)}</td>
          <td class="num">${formatRupiah(d.hpp)}</td>
          <td class="num">${formatRupiah(d.nilai_modal)}</td>
        </tr>
      `).join('') : '<tr><td colspan="5" style="text-align:center;color:#047857;">Seluruh produk berstok aktif bergerak terjual pada bulan ini!</td></tr>'}
    </tbody>
  </table>

  ${data?.arsip?.catatan ? `<div style="margin-top:10px;padding:6px 8px;border:1px dashed #9ca3af;border-radius:4px;"><strong>Catatan Tutup Buku:</strong> ${escapeHtml(data.arsip.catatan)}</div>` : ''}

  <div class="ttd">
    <div class="ttd-box">
      <div>Disiapkan Oleh</div>
      <div class="ttd-space"></div>
      <div class="ttd-line">${escapeHtml(data?.arsip?.ditutup_oleh_nama || 'Admin / Kasir')}</div>
    </div>
    <div class="ttd-box">
      <div>Disetujui Oleh (Owner)</div>
      <div class="ttd-space"></div>
      <div class="ttd-line">Pemilik Toko</div>
    </div>
  </div>

  <div class="foot">Dicetak pada ${escapeHtml(formatTanggal(new Date(), true))} • ${escapeHtml((store.isPro && !store.isPro()) ? 'GAFFI DIGITAL POS (www.gaffidigitalpos.com)' : (toko.nama || 'Arsip Evaluasi Bulanan'))}</div>
</body>
</html>`;
}

/** Cetak / Simpan Laporan Evaluasi Bulanan sebagai PDF A4 melalui iframe cetak bersih */
export function cetakLaporanEvaluasiBulananPdf(data) {
  const html = buatHtmlEvaluasiBulananA4(data);
  if (cetakHtmlPintar(html, `Evaluasi Bulanan ${data?.periode || 'POS'}`)) {
    return;
  }
  const oldFrame = document.getElementById('gaffi-print-eval-frame');
  if (oldFrame) oldFrame.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'gaffi-print-eval-frame';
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
  doc.write(html);
  doc.close();

  const bersih = () => { if (iframe.parentNode) iframe.remove(); };
  const jalankanPrint = () => {
    try {
      iframe.contentWindow.addEventListener('afterprint', bersih, { once: true });
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } catch (_) { }
    setTimeout(bersih, 60000);
  };

  setTimeout(() => {
    const imgs = Array.from(doc.querySelectorAll('img'));
    if (!imgs.length) { jalankanPrint(); return; }
    let done = false;
    const go = () => { if (done) return; done = true; clearTimeout(t); jalankanPrint(); };
    const t = setTimeout(go, 2500);
    let sisa = imgs.length;
    const tick = () => { if (--sisa <= 0) go(); };
    imgs.forEach((im) => im.complete ? tick() : (im.addEventListener('load', tick, { once: true }), im.addEventListener('error', tick, { once: true })));
  }, 150);
}

/** Ekspor Laporan Evaluasi Bulanan ke Workbook Microsoft Excel Asli Multi-Sheet (.xlsx) */
export function eksporEvaluasiBulananExcel(data) {
  const r = data?.ringkasan || {};
  const mom = data?.perbandingan_mom || {};
  const lalu = mom.ringkasan_lalu || {};
  const namaToko = store.get('pengaturan')?.nama_toko || 'GAFFI DIGITAL POS';
  const labelBln = formatLabelBulan(data?.periode || '');
  const labelLalu = mom.periode_lalu ? formatLabelBulan(mom.periode_lalu) : 'Bulan Lalu';

  const topRows = (data?.top_produk_terlaris || []).map((p) => [
    p.nama || '',
    Number(p.qty || 0),
    Number(p.omset || 0),
    Number(p.hpp || 0),
    Number(p.laba || 0)
  ]);

  const slowRows = (data?.slow_moving || []).map((d) => [
    d.sku || '',
    d.nama || '',
    d.satuan || '',
    Number(d.stok || 0),
    Number(d.hpp || 0),
    Number(d.nilai_modal || 0)
  ]);

  const biayaRows = (data?.analisis_biaya || []).map((b) => [
    b.kategori || '',
    Number(b.nominal || 0),
    Number(b.persen || 0)
  ]);

  const harianRows = (data?.riwayat_harian || []).map((h) => [
    h.periode || '',
    Number(h.total_transaksi || 0),
    Number(h.omset_bersih || 0),
    Number(h.laba_bersih || 0),
    Number(h.selisih_shift || 0),
    Number(h.setoran_owner || 0),
    Number(h.sisa_modal_besok || 0)
  ]);

  eksporWorkbookXlsx(`evaluasi-bulanan-${data?.periode || 'pos'}.xlsx`, [
    {
      name: 'Ringkasan_Bulanan',
      title: `EVALUASI & TUTUP BUKU BULANAN — ${namaToko}`,
      subtitle: `Periode: ${labelBln} dibandingkan dengan ${labelLalu}`,
      columns: [
        { label: 'Indikator Kinerja', type: 'text', width: 32 },
        { label: `${labelBln} (Rp/Qty)`, type: 'rupiah', width: 22 },
        { label: `${labelLalu} (Rp/Qty)`, type: 'rupiah', width: 22 },
        { label: 'Banding Bulan Lalu (%)', type: 'percent', width: 22 }
      ],
      rows: [
        ['Total Transaksi (Nota)', Number(r.total_transaksi || 0), Number(lalu.total_transaksi || 0), Number(mom.transaksi_persen || 0)],
        ['Omset Kotor', Number(r.omset_kotor || 0), 0, 0],
        ['Total Diskon', Number(r.total_diskon || 0), 0, 0],
        ['Omset Bersih', Number(r.omset_bersih || 0), Number(lalu.omset_bersih || 0), Number(mom.omset_persen || 0)],
        ['Total HPP', Number(r.total_hpp || 0), 0, 0],
        { tone: 'total', cells: ['Laba Kotor', Number(r.laba_kotor || 0), Number(lalu.laba_kotor || 0), Number(mom.laba_kotor_persen || 0)] },
        ['Margin Kotor (%)', Number(r.margin_persen || 0), 0, 0],
        ['Biaya Operasional', Number(r.total_biaya || 0), Number(lalu.total_biaya || 0), Number(mom.biaya_persen || 0)],
        ['Kerugian Barang Rusak', Number(r.total_kerugian_rusak || 0), Number(lalu.total_kerugian_rusak || 0), 0],
        { tone: 'highlight', cells: ['Laba Bersih Riil', Number(r.laba_bersih || 0), Number(lalu.laba_bersih || 0), Number(mom.laba_bersih_persen || 0)] },
        ['Arus Kas Bersih', Number(r.arus_kas_bersih || 0), Number(lalu.arus_kas_bersih || 0), 0],
        ['Total Pembelian Stok', Number(r.total_pembelian || 0), 0, 0],
        ['Saldo Piutang Akhir', Number(r.saldo_piutang || 0), 0, 0],
        ['Saldo Hutang Akhir', Number(r.saldo_hutang || 0), 0, 0],
        ['Nilai Modal Stok Akhir', Number(r.valuasi_stok || 0), 0, 0],
        ['Selisih Laci Shift', Number(r.selisih_shift || 0), 0, 0]
      ]
    },
    {
      name: 'Top_Produk',
      title: `TOP PRODUK TERLARIS — ${labelBln}`,
      subtitle: `${namaToko} • Daftar barang kontributor omset dan laba terbesar`,
      columns: [
        { label: 'Nama Produk', type: 'text', width: 34 },
        { label: 'Qty Terjual', type: 'qty', width: 14 },
        { label: 'Omset (Rp)', type: 'rupiah', width: 20 },
        { label: 'HPP (Rp)', type: 'rupiah', width: 20 },
        { label: 'Laba (Rp)', type: 'rupiah', width: 20 }
      ],
      rows: topRows
    },
    {
      name: 'Barang_Lambat_Laku',
      title: `ANALISIS BARANG LAMBAT LAKU (0 TERJUAL) — ${labelBln}`,
      subtitle: `${namaToko} • Barang aktif berstok yang belum terjual & modal tertahan`,
      columns: [
        { label: 'SKU', type: 'text', width: 18 },
        { label: 'Nama Produk', type: 'text', width: 34 },
        { label: 'Satuan', type: 'center', width: 11 },
        { label: 'Stok', type: 'qty', width: 12 },
        { label: 'HPP (Rp)', type: 'rupiah', width: 18 },
        { label: 'Nilai Modal Tertahan (Rp)', type: 'rupiah', width: 24 }
      ],
      rows: slowRows
    },
    {
      name: 'Biaya_Operasional',
      title: `RINCIAN BIAYA OPERASIONAL — ${labelBln}`,
      subtitle: `${namaToko} • Distribusi biaya per kategori`,
      columns: [
        { label: 'Kategori Biaya', type: 'text', width: 30 },
        { label: 'Nominal (Rp)', type: 'rupiah', width: 22 },
        { label: 'Porsi (%)', type: 'percent', width: 15 }
      ],
      rows: biayaRows
    },
    {
      name: 'Tutup_Harian',
      title: `RIWAYAT TUTUP KASIR HARIAN — ${labelBln}`,
      subtitle: `${namaToko} • Rekap harian omset, laba, selisih, dan setoran`,
      columns: [
        { label: 'Tanggal', type: 'center', width: 16 },
        { label: 'Transaksi', type: 'qty', width: 13 },
        { label: 'Omset Bersih (Rp)', type: 'rupiah', width: 20 },
        { label: 'Laba Bersih (Rp)', type: 'rupiah', width: 20 },
        { label: 'Selisih Shift (Rp)', type: 'rupiah', width: 18 },
        { label: 'Setoran Owner (Rp)', type: 'rupiah', width: 20 },
        { label: 'Sisa Modal Besok (Rp)', type: 'rupiah', width: 20 }
      ],
      rows: harianRows
    }
  ]);
}
