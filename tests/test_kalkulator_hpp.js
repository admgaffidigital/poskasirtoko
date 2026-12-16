/**
 * Test Otomatis: Kalkulator HPP Presisi & Pembulatan Bebas Pecahan
 * Menguji:
 * 1. Pembagian dasar & pembulatan bebas pecahan (Rp 1, Rp 50, Rp 100, Rp 500, Rp 1.000)
 * 2. Mode pembulatan Ke Atas (ceil / aman margin) vs Terdekat (round)
 * 3. Proteksi floating-point epsilon (hasil bulat pas tidak melonjak)
 * 4. Diskon tunggal & diskon bertingkat ala distributor (cth: 10+5 -> efektif 14.5%)
 * 5. Kombinasi lengkap Landed Cost: Diskon Bertingkat + PPN 11% + Ongkir + Bonus Barang Gratis
 * 6. Edge case input kosong/nol/negatif/string aneh (bebas NaN & Infinity)
 * 7. Integrasi UI pada Modal Tambah/Edit Produk, Modal Edit Cepat, SW cache, & CSS
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const {
  parseDiskonBertingkat,
  bulatkanHpp,
  hitungHppPresisi,
  hitungHargaDariMargin,
  hitungMarginDariHarga,
  formatBadgeMarginMeta
} = require('../frontend/js/utils/hpp-calculator.js');

console.log('🧪 Memulai Pengujian Kalkulator HPP Presisi & Pembulatan...');

let total = 0;
let lulus = 0;

function tes(nama, fn) {
  total++;
  fn();
  lulus++;
  console.log(`  ✔ [PASS] ${total}. ${nama}`);
}

// 1. Pembagian pecahan 100.000 / 12 = 8.333,333...
tes('Pembulatan bebas pecahan (Rp 100.000 ÷ 12 = 8.333,33) di seluruh kelipatan', () => {
  const r1Ceil = hitungHppPresisi({ hargaTotal: 100000, qty: 12, kelipatanBulat: 1, modeBulat: 'ceil' });
  assert.strictEqual(r1Ceil.valid, true);
  assert.strictEqual(Number.isInteger(r1Ceil.hppFinal), true);
  assert.strictEqual(r1Ceil.hppFinal, 8334);

  const r1Round = hitungHppPresisi({ hargaTotal: 100000, qty: 12, kelipatanBulat: 1, modeBulat: 'round' });
  assert.strictEqual(r1Round.hppFinal, 8333);

  const r50 = hitungHppPresisi({ hargaTotal: 100000, qty: 12, kelipatanBulat: 50, modeBulat: 'ceil' });
  assert.strictEqual(r50.hppFinal, 8350);

  const r100 = hitungHppPresisi({ hargaTotal: 100000, qty: 12, kelipatanBulat: 100, modeBulat: 'ceil' });
  assert.strictEqual(r100.hppFinal, 8400);

  const r500 = hitungHppPresisi({ hargaTotal: 100000, qty: 12, kelipatanBulat: 500, modeBulat: 'ceil' });
  assert.strictEqual(r500.hppFinal, 8500);

  const r1000 = hitungHppPresisi({ hargaTotal: 100000, qty: 12, kelipatanBulat: 1000, modeBulat: 'ceil' });
  assert.strictEqual(r1000.hppFinal, 9000);
});

// 2. Hasil bagi pas tidak melonjak kelipatan (proteksi epsilon IEEE-754)
tes('Proteksi epsilon IEEE-754: hasil pas tidak melonjak saat pembulatan ke atas', () => {
  const kabel = hitungHppPresisi({ hargaTotal: 400000, qty: 50, kelipatanBulat: 100, modeBulat: 'ceil' });
  assert.strictEqual(kabel.hppFinal, 8000);
  assert.strictEqual(kabel.selisihBulat, 0);

  // Kasus IEEE-754 terkenal: 100000 * 0.855 / 10 = 8550.000000000002
  const klem = hitungHppPresisi({ hargaTotal: 100000, qty: 10, diskonStr: '10+5', kelipatanBulat: 50, modeBulat: 'ceil' });
  assert.strictEqual(klem.hppFinal, 8550);

  assert.strictEqual(bulatkanHpp(8000.000000000001, 100, 'ceil'), 8000);
});

// 3. Parsing & perhitungan diskon bertingkat ala distributor bahan bangunan
tes('Diskon bertingkat (10+5 -> efektif 14.5%, bukan 15%) akurat presisi', () => {
  assert.deepStrictEqual(parseDiskonBertingkat('10+5'), [10, 5]);
  assert.deepStrictEqual(parseDiskonBertingkat('15 + 5 + 2,5%'), [15, 5, 2.5]);
  assert.deepStrictEqual(parseDiskonBertingkat(''), []);

  const res = hitungHppPresisi({ hargaTotal: 100000, qty: 10, diskonStr: '10+5', kelipatanBulat: 1, modeBulat: 'ceil' });
  assert.ok(Math.abs(res.hargaSetelahDiskon - 85500) < 1e-6);
  assert.ok(Math.abs(res.diskonEfektifPersen - 14.5) < 1e-6);
  assert.strictEqual(res.hppFinal, 8550);
});

// 4. Kombinasi lengkap Landed Cost: Diskon bertingkat + PPN 11% + Ongkir + Bonus Gratis
tes('Kombinasi penuh Landed Cost (Diskon 10+5% + PPN 11% + Ongkir + Bonus 5 pcs)', () => {
  // Harga 100.000 -> Diskon 10+5% = 85.500 -> PPN 11% (+9.405) = 94.905 -> + Ongkir 5.095 = 100.000
  // Qty 100 + Bonus 5 = 105 pcs -> 100.000 / 105 = 952,38095...
  const res = hitungHppPresisi({
    hargaTotal: 100000,
    qty: 100,
    diskonStr: '10+5',
    ppnPersen: 11,
    ongkir: 5095,
    qtyBonus: 5,
    kelipatanBulat: 50,
    modeBulat: 'ceil'
  });
  assert.strictEqual(res.valid, true);
  assert.strictEqual(res.totalQty, 105);
  assert.ok(Math.abs(res.totalModal - 100000) < 1e-6);
  assert.ok(Math.abs(res.hppEksak - (100000 / 105)) < 1e-6);
  assert.strictEqual(res.hppFinal, 1000); // 952.38 ke atas Rp 50 -> 1.000
  assert.strictEqual(Number.isInteger(res.hppFinal), true);
});

// 5. Edge case aman (0, negatif, NaN)
tes('Edge case input nol/kosong/negatif aman dari NaN & Infinity', () => {
  const kosong = hitungHppPresisi({ hargaTotal: 0, qty: 0 });
  assert.strictEqual(kosong.valid, false);
  assert.strictEqual(kosong.hppFinal, 0);

  const qtyNol = hitungHppPresisi({ hargaTotal: 50000, qty: 0 });
  assert.strictEqual(qtyNol.valid, false);
  assert.strictEqual(qtyNol.hppFinal, 0);

  const negatif = hitungHppPresisi({ hargaTotal: -10000, qty: -5 });
  assert.strictEqual(negatif.valid, false);
  assert.strictEqual(negatif.hppFinal, 0);
});

// 6. Integrasi frontend (produk.js, ui.js, components.css, sw.js)
tes('Integrasi Kalkulator HPP di Form Produk, Quick Edit, UI Icons, CSS, & Service Worker', () => {
  const prdJs = fs.readFileSync(path.join(__dirname, '../frontend/js/modules/produk.js'), 'utf8');
  const uiJs = fs.readFileSync(path.join(__dirname, '../frontend/js/utils/ui.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '../frontend/css/components.css'), 'utf8');
  const swJs = fs.readFileSync(path.join(__dirname, '../frontend/sw.js'), 'utf8');

  assert.ok(uiJs.includes('calculator:'), 'ui.js wajib memiliki ICONS.calculator');
  assert.ok(prdJs.includes("renderKalkulatorHppToggle('prd')"), 'Modal Tambah/Edit Produk wajib memiliki toggle Kalkulator HPP');
  assert.ok(prdJs.includes("renderKalkulatorHppPanel('prd'"), 'Modal Tambah/Edit Produk wajib memiliki panel Kalkulator HPP');
  assert.ok(prdJs.includes("renderKalkulatorHppToggle('qe')"), 'Modal Edit Cepat wajib memiliki toggle Kalkulator HPP');
  assert.ok(prdJs.includes("renderKalkulatorHppPanel('qe'"), 'Modal Edit Cepat wajib memiliki panel Kalkulator HPP');
  assert.ok(css.includes('.hpp-calc-panel'), 'components.css wajib memuat gaya .hpp-calc-panel');
  assert.ok(swJs.includes('./js/utils/hpp-calculator.js'), 'sw.js wajib meng-cache hpp-calculator.js');
});

// 7. Kalkulator Margin 2-Arah Presisi (Induk, Varian, & Konversi Satuan)
tes('hitungHargaDariMargin & hitungMarginDariHarga bekerja presisi untuk HPP besar maupun kecil', () => {
  // HPP standar Rp 50.000 + margin 20% = Rp 60.000
  assert.strictEqual(hitungHargaDariMargin(50000, 20), 60000);
  // HPP Rp 12.000 + margin 12.5% = Rp 13.500
  assert.strictEqual(hitungHargaDariMargin(12000, 12.5), 13500);
  // Barang eceran kecil HPP Rp 90 + 20% = 108 -> adaptif Rp 10 -> Rp 110 (tidak tergerus atau melonjak)
  assert.strictEqual(hitungHargaDariMargin(90, 20), 110);
  // Proteksi margin positif kecil: Rp 1.000 + 3% = 1.030 -> tidak boleh turun menjadi Rp 1.000 (laba 0)
  assert.strictEqual(hitungHargaDariMargin(1000, 3), 1100);
  assert.strictEqual(hitungHargaDariMargin(0, 20), 0);

  const profitInfo = hitungMarginDariHarga(50000, 62500);
  assert.strictEqual(profitInfo.status, 'profit');
  assert.strictEqual(profitInfo.laba, 12500);
  assert.ok(Math.abs(profitInfo.marginPct - 25) < 1e-6);

  const lossInfo = hitungMarginDariHarga(50000, 45000);
  assert.strictEqual(lossInfo.status, 'loss');
  assert.strictEqual(lossInfo.laba, -5000);
  assert.ok(Math.abs(lossInfo.marginPct - (-10)) < 1e-6);

  const impasInfo = hitungMarginDariHarga(50000, 50000);
  assert.strictEqual(impasInfo.status, 'breakeven');

  const noHppInfo = hitungMarginDariHarga(0, 15000);
  assert.strictEqual(noHppInfo.status, 'no_hpp');

  const bProfit = formatBadgeMarginMeta(profitInfo);
  assert.ok(bProfit.className.includes('badge-success') && bProfit.text.includes('+25.0%'));
  const bLoss = formatBadgeMarginMeta(lossInfo);
  assert.ok(bLoss.className.includes('badge-danger') && bLoss.text.includes('RUGI'));
  const bIkut = formatBadgeMarginMeta(profitInfo, { isGrosir: true, ikutRitel: true });
  assert.ok(bIkut.className.includes('badge-warning') && bIkut.text.includes('Ikut Ritel'));
});

// 8. Integrasi UI Kalkulator Margin Varian & Satuan Kemasan di produk.js & components.css
tes('Integrasi Kalkulator Margin Varian, Sinkronisasi Serentak, & Margin Kemasan', () => {
  const prdJs = fs.readFileSync(path.join(__dirname, '../frontend/js/modules/produk.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '../frontend/css/components.css'), 'utf8');

  assert.ok(prdJs.includes('btn-terapkan-margin-semua-varian'), 'produk.js wajib memiliki tombol terapkan margin ke semua varian');
  assert.ok(prdJs.includes('btn-samakan-margin-induk'), 'produk.js wajib memiliki tombol ikut margin induk');
  assert.ok(prdJs.includes('var-margin-ritel') && prdJs.includes('var-margin-grosir'), 'Baris varian wajib memiliki input margin ritel & grosir 2-arah');
  assert.ok(prdJs.includes('btn-chip-var-ritel') && prdJs.includes('btn-chip-var-grosir'), 'Baris varian wajib memiliki chip preset margin cepat');
  assert.ok(prdJs.includes('_syncDariHppInduk'), 'Baris varian wajib tersinkron saat HPP induk berubah');
  assert.ok(prdJs.includes('sat-margin') && prdJs.includes('btn-sat-kali-ritel'), 'Baris satuan kemasan wajib memiliki kalkulator margin & shortcut kali ritel');
  assert.ok(css.includes('.var-bulk-sync-bar') && css.includes('.var-price-grid'), 'components.css wajib memuat gaya .var-bulk-sync-bar & .var-price-grid');
});

console.log('\n=============================================');
console.log(`TOTAL UJI KALKULATOR HPP: ${total} | LULUS: ${lulus} | GAGAL: 0`);
console.log('=============================================\n');
