/**
/**
 * printer.js — Utilitas Cetak Struk POS (Thermal ESC/POS 58mm & 80mm)
 * Mendukung 3 jalur cetak (README bagian 2 & 10):
 * 1. Web Bluetooth (Direct BLE thermal printer)
 * 2. RawBT (Aplikasi Android intent rawbt:data:base64)
 * 3. Browser Print (Fallback modal pratinjau thermal + window.print)
 * + Kirim Struk Digital via WhatsApp
 */

import { formatRupiah, formatQty, formatTanggal, escapeHtml } from './format.js';
import { showToast, showModal, ICONS } from './ui.js';
import { store } from '../state.js';
import { apiCall } from '../api.js';
import { cetakHtmlPintar, bukaTautanEksternal } from './native.js';

/** Lebar kolom karakter printer thermal standar */
export const LEBAR_KERTAS = {
  '58': 32, // Lebar 58mm: 32 karakter per baris font standard
  '80': 48  // Lebar 80mm: 48 karakter per baris font standard
};

/**
 * Format teks dua kolom rata kiri-kanan (cth: "Subtotal" di kiri, "Rp 150.000" di kanan)
 * @param {string} kiri
 * @param {string} kanan
 * @param {number} lebar
 * @returns {string}
 */
export function formatDuaKolom(kiri, kanan, lebar) {
  const k = String(kiri || '');
  const r = String(kanan || '');
  const sisa = lebar - k.length - r.length;
  if (sisa <= 0) {
    // Jika terlalu panjang, potong teks kiri
    const kPotong = k.substring(0, Math.max(1, lebar - r.length - 1)) + ' ';
    return kPotong + r;
  }
  return k + ' '.repeat(sisa) + r;
}

/**
 * Buat baris garis pemisah horizontal
 * @param {number} lebar
 * @param {string} [karakter='-']
 * @returns {string}
 */
export function buatGaris(lebar, karakter = '-') {
  return karakter.repeat(lebar);
}

/**
 * Format teks di tengah (center aligned) dengan word-wrap otomatis agar alamat/judul panjang tidak terpotong
 * @param {string} teks
 * @param {number} lebar
 * @returns {string}
 */
export function formatTengah(teks, lebar) {
  const t = String(teks || '').trim();
  if (!t) return '';

  const rataSatuBaris = (str) => {
    const s = str.trim();
    if (s.length >= lebar) return s.substring(0, lebar);
    const spasiKiri = Math.floor((lebar - s.length) / 2);
    const spasiKanan = lebar - s.length - spasiKiri;
    return ' '.repeat(spasiKiri) + s + ' '.repeat(spasiKanan);
  };

  if (t.length <= lebar) return rataSatuBaris(t);

  const kataList = t.split(/\s+/);
  const hasilBaris = [];
  let barisAktif = '';

  kataList.forEach((kata) => {
    if (!barisAktif) {
      if (kata.length <= lebar) {
        barisAktif = kata;
      } else {
        // Pecah kata yang lebih panjang dari lebar kertas
        let sisa = kata;
        while (sisa.length > lebar) {
          hasilBaris.push(rataSatuBaris(sisa.substring(0, lebar)));
          sisa = sisa.substring(lebar);
        }
        barisAktif = sisa;
      }
    } else if ((barisAktif.length + 1 + kata.length) <= lebar) {
      barisAktif += ' ' + kata;
    } else {
      hasilBaris.push(rataSatuBaris(barisAktif));
      if (kata.length <= lebar) {
        barisAktif = kata;
      } else {
        let sisa = kata;
        while (sisa.length > lebar) {
          hasilBaris.push(rataSatuBaris(sisa.substring(0, lebar)));
          sisa = sisa.substring(lebar);
        }
        barisAktif = sisa;
      }
    }
  });

  if (barisAktif) hasilBaris.push(rataSatuBaris(barisAktif));
  return hasilBaris.join('\n');
}

/**
 * Bungkus teks panjang menjadi array baris maksimal `lebar` karakter agar rata & presisi di kertas 58/80mm.
 * @param {string} teks
 * @param {number} lebar
 * @param {number} [indent=0]
 * @returns {string[]}
 */
export function bungkusTeksLebar(teks, lebar, indent = 0) {
  const str = String(teks || '').trim();
  if (!str) return [''];
  if (str.length <= lebar) return [str];
  const prefix = indent > 0 ? ' '.repeat(indent) : '';
  const maxLen = Math.max(8, lebar - indent);
  const hasil = [];
  let sisa = str;
  let pertama = true;
  while (sisa.length > 0) {
    const batas = pertama ? lebar : maxLen;
    if (sisa.length <= batas) {
      hasil.push((pertama ? '' : prefix) + sisa);
      break;
    }
    let potong = sisa.lastIndexOf(' ', batas);
    if (potong <= 0) potong = batas;
    hasil.push((pertama ? '' : prefix) + sisa.slice(0, potong).trimEnd());
    sisa = sisa.slice(potong).trimStart();
    pertama = false;
  }
  return hasil;
}

/**
 * Helper konsisten: hitung ringkasan pembayaran riil, cicilan piutang, sisa tagihan,
 * dan status retur agar Struk Thermal, Faktur A5, dan WhatsApp 100% sinkron & bebas korupsi bayar.
 */
function hitungRingkasanBayarDokumen(data) {
  const pj = data.penjualan || {};
  const pembayaran = Array.isArray(data.pembayaran) ? data.pembayaran : [];
  const piutang = data.piutang || null;
  const cicilan = Array.isArray(data.cicilan_piutang) ? data.cicilan_piutang : [];
  const total = Math.round(Number(pj.total || 0));
  const totalRetur = Math.min(total, Math.round(Number(data.total_retur || pj.total_retur || 0)));
  const totalBersih = Math.max(0, total - totalRetur);
  const statusRetur = data.status_retur || pj.status_retur || (totalRetur <= 0 ? '' : (total > 0 && totalRetur >= total ? 'penuh' : 'sebagian'));

  // Hitung pembayaran riil (tidak menghitung porsi tempo sebagai uang masuk)
  const nonTempoAwal = pembayaran
    .filter((b) => String(b.metode || '').toLowerCase() !== 'tempo')
    .reduce((s, b) => s + (Number(b.jumlah) || 0), 0);
  const totalCicilan = cicilan.reduce((s, c) => s + (Number(c.jumlah) || 0), 0);

  let bayarRiil = 0;
  let sisaTagihan = 0;
  let kembalian = Number(pj.kembalian || 0);
  let jatuhTempo = pj.jatuh_tempo || (piutang ? (piutang.jatuh_tempo || '') : '');

  if (statusRetur === 'penuh') {
    bayarRiil = 0;
    sisaTagihan = 0;
    kembalian = 0;
  } else if (piutang) {
    const dpAwal = Math.max(0, total - (Number(piutang.total) || 0));
    const terbayarPiutang = Number(piutang.terbayar || totalCicilan || 0);
    bayarRiil = Math.min(total, Math.round(dpAwal + terbayarPiutang));
    sisaTagihan = piutang.status === 'lunas' ? 0 : Math.max(0, Math.round(Number(piutang.sisa || 0)));
    kembalian = 0;
  } else if (data.sisa_tagihan !== undefined || pj.sisa_tagihan !== undefined) {
    sisaTagihan = Math.max(0, Math.round(Number(data.sisa_tagihan !== undefined ? data.sisa_tagihan : pj.sisa_tagihan)));
    bayarRiil = sisaTagihan > 0
      ? Math.max(0, total - sisaTagihan)
      : Math.round(Number(pj.bayar || nonTempoAwal || total));
    if (sisaTagihan > 0) kembalian = 0;
  } else {
    const adaTempo = pembayaran.some((b) => String(b.metode || '').toLowerCase() === 'tempo');
    if (adaTempo) {
      const porsiTempo = pembayaran
        .filter((b) => String(b.metode || '').toLowerCase() === 'tempo')
        .reduce((s, b) => s + (Number(b.jumlah) || 0), 0);
      bayarRiil = Math.min(total, Math.round(nonTempoAwal + totalCicilan));
      sisaTagihan = Math.max(0, Math.round(porsiTempo - totalCicilan));
      kembalian = 0;
    } else {
      const rawBayar = Math.round(Number(pj.bayar || nonTempoAwal || 0));
      bayarRiil = (kembalian <= 0 && rawBayar > total && total > 0) ? total : rawBayar;
      sisaTagihan = 0;
    }
  }

  return {
    total,
    totalRetur,
    totalBersih,
    statusRetur,
    bayarRiil,
    kembalian,
    sisaTagihan,
    jatuhTempo,
    cicilan,
    pakaiDeposit: String(pj.metode_bayar || '').toLowerCase() === 'deposit' ||
      pembayaran.some((b) => String(b.metode || '').toLowerCase() === 'deposit')
  };
}

const DEFAULT_FOOTER_TOKO = 'Terima kasih atas kunjungan Anda.\nBarang yang sudah dibeli dapat diretur sesuai ketentuan toko.';

/**
 * Cek apakah tenant aktif berada di paket Bisnis Pro (termasuk Trial Pro 3 Bulan aktif).
 * Paket Bisnis Pro 100% White-Label: seluruh faktur, katalog, & struk thermal bebas watermark aplikasi.
 */
function adalahPaketProWhiteLabel() {
  return typeof store.isPro === 'function' ? Boolean(store.isPro()) : true;
}

/**
 * Saring footer nota agar pada Paket Bisnis Pro (White-Label) tidak pernah tercetak
 * teks promosi aktivasi sisa template demo lama (mis. "Hubungi WA ... untuk aktivasi toko").
 */
function bersihkanFooterWhiteLabel(rawFooter, fallback = DEFAULT_FOOTER_TOKO) {
  const txt = String(rawFooter || '').trim();
  if (!txt) return fallback;
  if (!adalahPaketProWhiteLabel()) return txt;
  const barisBersih = txt
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !/(?:aktivasi\s+toko|mencoba\s+gaffi\s+pos|powered\s+by\s+gaffi)/i.test(line));
  return barisBersih.length ? barisBersih.join('\n') : fallback;
}

/** Watermark halus khusus Paket Basic (Gratis); selalu kosong ('') pada Paket Bisnis Pro (White-Label). */
function ambilWatermarkBasicThermal() {
  return adalahPaketProWhiteLabel() ? '' : 'GAFFI POS • gaffidigitalpos.com';
}

function ambilWatermarkBasicDokumen() {
  return adalahPaketProWhiteLabel() ? '' : 'Dicetak dengan GAFFI DIGITAL POS • www.gaffidigitalpos.com';
}

/**
 * Susun teks polos nota lengkap siap cetak atau salin
 * @param {Object} data  Data struk { penjualan, items, pembayaran, pelanggan, kasir, toko }
 * @param {'58'|'80'} [ukuran='58']
 * @returns {string}
 */
export function susunTeksStruk(data, ukuran = '58') {
  const lebar = LEBAR_KERTAS[ukuran] || 32;
  const pj = data.penjualan || {};
  const items = data.items || [];
  const pembayaran = data.pembayaran || [];
  const namaFallback = store.getNamaToko ? store.getNamaToko() : 'TOKO';
  const toko = data.toko || store.get('toko') || {
    nama: namaFallback,
    alamat: store.get('pengaturan')?.toko_alamat || '',
    hp: store.get('pengaturan')?.toko_hp || '',
    nota_footer: store.get('pengaturan')?.nota_footer || ''
  };
  const kasir = data.kasir || { nama: pj.kasir_nama || 'Kasir' };
  const pelanggan = data.pelanggan || (pj.pelanggan_nama ? { nama: pj.pelanggan_nama } : null);

  const baris = [];

  // Header Toko
  baris.push(formatTengah((toko.nama || namaFallback).toUpperCase(), lebar));
  if (toko.alamat) {
    const alamatPecah = toko.alamat.split('\n');
    alamatPecah.forEach((al) => baris.push(formatTengah(al, lebar)));
  }
  if (toko.hp) {
    baris.push(formatTengah('Telp/WA: ' + toko.hp, lebar));
  }
  baris.push(buatGaris(lebar, '='));

  // Metadata Nota
  baris.push(formatDuaKolom('No. Nota : ' + (pj.no_nota || '-'), '', lebar));
  baris.push(formatDuaKolom('Tanggal  : ' + formatTanggal(pj.tanggal, true), '', lebar));
  baris.push(formatDuaKolom('Kasir    : ' + (kasir.nama || 'Kasir'), '', lebar));
  baris.push(formatDuaKolom('Pelanggan: ' + (pelanggan ? pelanggan.nama : 'Umum'), '', lebar));

  if (pj.pengiriman === 'dikirim') {
    baris.push(formatDuaKolom('Kirim    : Dikirim Toko', '', lebar));
    if (pj.alamat_kirim) {
      baris.push('Alamat: ' + pj.alamat_kirim.substring(0, lebar - 8));
    }
  }

  baris.push(buatGaris(lebar, '-'));

  // Daftar Item
  items.forEach((it) => {
    // Baris 1: Nama barang
    let namaLengkap = it.nama || 'Barang';
    if (it.satuan) namaLengkap += ` (${it.satuan})`;
    baris.push(namaLengkap);

    // Baris 2: Qty x Harga Satuan ... Subtotal
    const hargaSatuan = formatRupiah(it.harga, false);
    const qtyStr = `${formatQty(it.qty)} x ${hargaSatuan}`;
    const subtotalStr = formatRupiah(it.subtotal);
    baris.push(formatDuaKolom('  ' + qtyStr, subtotalStr, lebar));

    // Catatan diskon item jika ada
    if (it.diskon > 0) {
      const diskonKet = it.diskon_tipe === 'persen' ? `(Diskon ${it.diskon_nilai}%)` : `(Potongan)`;
      baris.push(formatDuaKolom('  ' + diskonKet, '-' + formatRupiah(it.diskon), lebar));
    }

    // Status pengiriman / barang dibawa duluan vs dikirim menyusul
    if (pj.pengiriman === 'dikirim' && it.qty_dibawa !== undefined) {
      const qTot = Number(it.qty || 0);
      const qBawa = Math.min(qTot, Math.max(0, Number(it.qty_dibawa)));
      const sisaAntar = Math.round(Math.max(0, qTot - qBawa) * 1000) / 1000;
      if (sisaAntar <= 0) {
        baris.push('  [Sudah Dibawa Pembeli]');
      } else if (qBawa <= 0) {
        baris.push(`  [Dikirim Toko: ${formatQty(sisaAntar)} ${it.satuan || ''}]`);
      } else {
        baris.push(`  [Dibawa: ${formatQty(qBawa)}, Kirim: ${formatQty(sisaAntar)}]`);
      }
    }
  });

  baris.push(buatGaris(lebar, '-'));

  // Ringkasan Pembayaran
  baris.push(formatDuaKolom('Subtotal', formatRupiah(pj.subtotal), lebar));

  if (pj.diskon > 0) {
    const diskonKet = pj.diskon_tipe === 'persen' ? `Diskon (${pj.diskon_nilai}%)` : 'Diskon';
    baris.push(formatDuaKolom(diskonKet, '-' + formatRupiah(pj.diskon), lebar));
  }

  if (pj.pajak > 0) {
    baris.push(formatDuaKolom('PPN', formatRupiah(pj.pajak), lebar));
  }

  if (Number(pj.ongkir) > 0) {
    baris.push(formatDuaKolom('Ongkos Kirim', formatRupiah(pj.ongkir), lebar));
  }

  if (Number(pj.pembulatan || 0) !== 0) {
    baris.push(formatDuaKolom('Pembulatan', formatRupiah(pj.pembulatan), lebar));
  }

  baris.push(buatGaris(lebar, '='));
  baris.push(formatDuaKolom('TOTAL', formatRupiah(pj.total), lebar));

  const ringBayar = hitungRingkasanBayarDokumen(data);
  if (ringBayar.totalRetur > 0) {
    baris.push(formatDuaKolom('Retur Disetujui', '-' + formatRupiah(ringBayar.totalRetur), lebar));
    baris.push(formatDuaKolom('TOTAL BERSIH', formatRupiah(ringBayar.totalBersih), lebar));
  }
  baris.push(buatGaris(lebar, '-'));

  // Rincian Metode Bayar & Cicilan Piutang
  pembayaran.forEach((byr) => {
    const mLow = String(byr.metode || 'tunai').toLowerCase();
    const labelMetode = mLow === 'deposit' ? 'SALDO TITIPAN' : mLow.toUpperCase();
    const prefix = mLow === 'tempo' ? 'Tempo Awal' : `Bayar (${labelMetode})`;
    baris.push(formatDuaKolom(prefix, formatRupiah(byr.jumlah), lebar));
  });
  ringBayar.cicilan.forEach((c, idx) => {
    const mLow = String(c.metode || 'tunai').toLowerCase();
    baris.push(formatDuaKolom(`Cicilan ${idx + 1} (${mLow.toUpperCase()})`, formatRupiah(c.jumlah), lebar));
  });

  if (ringBayar.bayarRiil > 0 && (ringBayar.sisaTagihan > 0 || ringBayar.cicilan.length > 0)) {
    baris.push(formatDuaKolom('Total Dibayar', formatRupiah(ringBayar.bayarRiil), lebar));
  }
  if (ringBayar.sisaTagihan > 0) {
    baris.push(formatDuaKolom('SISA TAGIHAN', formatRupiah(ringBayar.sisaTagihan), lebar));
    if (ringBayar.jatuhTempo) {
      baris.push(formatDuaKolom('Jatuh Tempo', formatTanggal(ringBayar.jatuhTempo), lebar));
    }
  }
  if (ringBayar.kembalian > 0) {
    baris.push(formatDuaKolom('Kembalian', formatRupiah(ringBayar.kembalian), lebar));
  }

  // Sisa Saldo Titipan / Deposit jika transaksi menggunakan saldo deposit
  if (ringBayar.pakaiDeposit && pelanggan && pelanggan.saldo_deposit !== undefined) {
    baris.push(formatDuaKolom('Sisa Saldo Titipan', formatRupiah(pelanggan.saldo_deposit), lebar));
  }

  // Poin yang didapat jika ada
  if (pj.poin_didapat > 0 && pelanggan) {
    baris.push(buatGaris(lebar, '-'));
    baris.push(formatDuaKolom('Poin Didapat', `+${pj.poin_didapat} Poin`, lebar));
    if (pelanggan.poin !== undefined) {
      baris.push(formatDuaKolom('Total Saldo Poin', `${pelanggan.poin} Poin`, lebar));
    }
  }

  // Footer Nota (100% White-Label untuk Paket Bisnis Pro; watermark halus hanya untuk Paket Basic Gratis)
  baris.push(buatGaris(lebar, '='));
  const footerText = bersihkanFooterWhiteLabel(toko.nota_footer, DEFAULT_FOOTER_TOKO);
  footerText.split('\n').forEach((f) => baris.push(formatTengah(f, lebar)));
  const wmBasic = ambilWatermarkBasicThermal();
  if (wmBasic) {
    baris.push(buatGaris(lebar, '-'));
    baris.push(formatTengah(wmBasic, lebar));
  }

  baris.push('');
  baris.push('');

  return baris.join('\n');
}

/**
 * Hasilkan perintah biner ESC/POS untuk printer thermal 58mm & 80mm
 * Mendukung BOLD + Double Height nama toko, BOLD otomatis pada baris TOTAL/judul, auto-cut, & buka laci kasir (ESC p)
 * @param {string} teksStruk
 * @param {Object} [opsi={}] { bukaLaci?: boolean, autoCut?: boolean }
 * @returns {Uint8Array}
 */
export function teksKeEscPos(teksStruk, opsi = {}) {
  const bytes = [];

  // Inisialisasi printer: ESC @ (1B 40)
  bytes.push(0x1b, 0x40);

  // Set character code table ke PC437 (Standar)
  bytes.push(0x1b, 0x74, 0x00);

  // Buka laci kasir (Cash Drawer Kick: ESC p 0 25 250) jika diminta
  if (opsi && opsi.bukaLaci) {
    bytes.push(0x1b, 0x70, 0x00, 0x19, 0xfa);
  }

  // Cetak logo raster ESC/POS (GS v 0) di posisi tengah atas jika tersedia
  if (opsi && opsi.logoBytes && opsi.logoBytes.length > 0) {
    for (let i = 0; i < opsi.logoBytes.length; i++) {
      bytes.push(opsi.logoBytes[i]);
    }
  }

  // Parse baris demi baris teks
  const baris = String(teksStruk || '').split('\n');
  let barisNamaTokoSudah = false;

  baris.forEach((line) => {
    const trimmed = line.trim();
    const isHeaderToko = !barisNamaTokoSudah && trimmed.length > 0;
    const isBarisTebal = !isHeaderToko && (
      /^(TOTAL|GRAND TOTAL|TOTAL TAGIHAN|TOTAL OMSET|UANG FISIK LACI)\b/i.test(trimmed) ||
      /^(REKAP SHIFT|LAPORAN TUTUP SHIFT|SURAT JALAN BARANG|FAKTUR PEMBELIAN|REKONSILIASI FISIK LACI)/i.test(trimmed)
    );

    if (isHeaderToko) {
      barisNamaTokoSudah = true;
      // Bold + Double Height agar nama toko tajam & gagah tanpa meluber lebar kolom
      bytes.push(0x1b, 0x21, 0x18);
      bytes.push(0x1b, 0x45, 0x01);
    } else if (isBarisTebal) {
      bytes.push(0x1b, 0x21, 0x08);
      bytes.push(0x1b, 0x45, 0x01);
    } else {
      bytes.push(0x1b, 0x21, 0x00);
      bytes.push(0x1b, 0x45, 0x00);
    }

    // Encode string ke ASCII bytes
    for (let i = 0; i < line.length; i++) {
      const code = line.charCodeAt(i);
      bytes.push(code > 127 ? 63 : code); // replace non-ASCII dengan '?'
    }
    // Line Feed (0A)
    bytes.push(0x0a);
  });

  // Reset style normal
  bytes.push(0x1b, 0x21, 0x00, 0x1b, 0x45, 0x00);

  // Feed 4 baris & Partial Cut paper: GS V 66 0 (1D 56 42 00) — kompatibel luas Epson/Xprinter/Eppos/Panda/POS-80
  bytes.push(0x0a, 0x0a, 0x0a, 0x0a);
  if (opsi.autoCut !== false) {
    bytes.push(0x1d, 0x56, 0x42, 0x00);
  }

  return new Uint8Array(bytes);
}

/** Cache perangkat printer Web Bluetooth yang sedang terhubung */
let bluetoothDevice = null;
let bluetoothCharacteristic = null;

/** Cache port printer Web Serial (USB / Bluetooth COM Desktop) */
let serialPortAktif = null;

/** Cache perangkat printer WebUSB (Direct USB ESC/POS Desktop) */
let webUsbDeviceAktif = null;
let webUsbEndpointOut = null;

const KEY_KALIBRASI_THERMAL = 'pos_thermal_web_cal_v1';

/** Cache bitmap ESC/POS logo agar cetak berulang 0 ms */
const _cacheLogoEscPos = new Map();

/**
 * Ambil pengaturan kalibrasi cetak thermal web, Direct USB Desktop, & Logo Cetak
 */
export function ambilKalibrasiThermal() {
  const cfg = store.get('pengaturan') || {};
  const def = {
    lebar58Mm: 48,   // Area cetak riil kertas 58mm (head thermal 48mm)
    lebar80Mm: 72,   // Area cetak riil kertas 80mm (head thermal 72mm)
    ukuranFont: 'normal', // 'kecil' | 'normal' | 'besar'
    feedBawahMm: 10, // Ruang aman potong/sobek kertas di bawah struk
    baudRate: 9600,
    usbBridgeUrl: 'http://127.0.0.1:9199',
    usbPrinterName: '',
    usbMode: 'bridge', // 'bridge' | 'webusb' | 'serial'
    bukaLaciOtomatis: false,
    cetakLogoThermal: typeof cfg.printer_cetak_logo_thermal === 'boolean' ? cfg.printer_cetak_logo_thermal : true,
    cetakLogoDokumen: typeof cfg.printer_cetak_logo_dokumen === 'boolean' ? cfg.printer_cetak_logo_dokumen : true,
    logoUkuran: ['kecil', 'sedang', 'besar'].includes(cfg.printer_logo_ukuran) ? cfg.printer_logo_ukuran : 'sedang',
    logoKontras: Number.isFinite(Number(cfg.printer_logo_kontras)) ? Math.max(100, Math.min(220, Math.round(Number(cfg.printer_logo_kontras)))) : 160
  };
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY_KALIBRASI_THERMAL) : null;
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    return {
      lebar58Mm: Number(parsed.lebar58Mm) || def.lebar58Mm,
      lebar80Mm: Number(parsed.lebar80Mm) || def.lebar80Mm,
      ukuranFont: ['kecil', 'normal', 'besar'].includes(parsed.ukuranFont) ? parsed.ukuranFont : def.ukuranFont,
      feedBawahMm: Number.isFinite(Number(parsed.feedBawahMm)) ? Number(parsed.feedBawahMm) : def.feedBawahMm,
      baudRate: Number(parsed.baudRate) || def.baudRate,
      usbBridgeUrl: String(parsed.usbBridgeUrl || def.usbBridgeUrl).replace(/\/+$/, ''),
      usbPrinterName: String(parsed.usbPrinterName || ''),
      usbMode: ['bridge', 'webusb', 'serial'].includes(parsed.usbMode) ? parsed.usbMode : def.usbMode,
      bukaLaciOtomatis: Boolean(parsed.bukaLaciOtomatis),
      cetakLogoThermal: typeof parsed.cetakLogoThermal === 'boolean' ? parsed.cetakLogoThermal : def.cetakLogoThermal,
      cetakLogoDokumen: typeof parsed.cetakLogoDokumen === 'boolean' ? parsed.cetakLogoDokumen : def.cetakLogoDokumen,
      logoUkuran: ['kecil', 'sedang', 'besar'].includes(parsed.logoUkuran) ? parsed.logoUkuran : def.logoUkuran,
      logoKontras: Number.isFinite(Number(parsed.logoKontras)) ? Math.max(100, Math.min(220, Math.round(Number(parsed.logoKontras)))) : def.logoKontras
    };
  } catch (_) {
    return def;
  }
}

/**
 * Simpan pengaturan kalibrasi cetak thermal web & Direct USB Desktop untuk perangkat ini
 */
export function simpanKalibrasiThermal(patch) {
  const cur = ambilKalibrasiThermal();
  const next = { ...cur, ...(patch || {}) };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(KEY_KALIBRASI_THERMAL, JSON.stringify(next));
    }
  } catch (_) { }
  return next;
}

/**
 * Simpan pengaturan logo cetak ke lokal + memori store + sinkron Cloud Pengaturan (jika Owner)
 */
export function simpanPengaturanLogoCetak(patch) {
  const next = simpanKalibrasiThermal(patch);
  const cfg = store.get('pengaturan') || {};
  const cloudPatch = {
    printer_cetak_logo_thermal: Boolean(next.cetakLogoThermal),
    printer_cetak_logo_dokumen: Boolean(next.cetakLogoDokumen),
    printer_logo_ukuran: next.logoUkuran,
    printer_logo_kontras: next.logoKontras
  };
  store.set('pengaturan', { ...cfg, ...cloudPatch });
  const user = store.get('user');
  if (user && user.role === 'owner') {
    apiCall('pengaturan.set', cloudPatch, { silent: true }).catch(() => {});
  }
  return next;
}

/**
 * Konversi logo bisnis (URL HTTPS / Data URL base64) menjadi perintah raster ESC/POS `GS v 0`
 * (monokrom 1-bit tajam, latar putih bersih, di-cache lokal agar cetak berikutnya 0 ms).
 */
async function konversiLogoKeEscPosBytes(logoUrl, ukuran = '58', kalibrasi = null) {
  const url = String(logoUrl || '').trim();
  if (!url || typeof document === 'undefined' || typeof Image === 'undefined') return null;

  const cal = kalibrasi || ambilKalibrasiThermal();
  if (!cal.cetakLogoThermal) return null;

  const is80 = String(ukuran) === '80';
  const uk = cal.logoUkuran || 'sedang';
  const threshold = Math.max(100, Math.min(220, Number(cal.logoKontras) || 160));
  const cacheKey = `${url}|${is80 ? '80' : '58'}|${uk}|${threshold}`;
  if (_cacheLogoEscPos.has(cacheKey)) {
    return _cacheLogoEscPos.get(cacheKey);
  }

  const maxWidthMap = is80
    ? { kecil: 192, sedang: 272, besar: 368 }
    : { kecil: 144, sedang: 208, besar: 280 };
  const maxHeightMap = is80
    ? { kecil: 112, sedang: 152, besar: 200 }
    : { kecil: 88, sedang: 128, besar: 168 };

  const targetMaxW = maxWidthMap[uk] || maxWidthMap.sedang;
  const targetMaxH = maxHeightMap[uk] || maxHeightMap.sedang;

  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      if (!url.startsWith('data:')) el.crossOrigin = 'anonymous';
      const timer = setTimeout(() => reject(new Error('timeout')), 2500);
      el.onload = () => { clearTimeout(timer); resolve(el); };
      el.onerror = () => { clearTimeout(timer); reject(new Error('load_error')); };
      el.src = url;
    });

    const natW = img.naturalWidth || img.width || 0;
    const natH = img.naturalHeight || img.height || 0;
    if (!natW || !natH) return null;

    // Auto-crop margin putih / transparan berlebih agar logo tercetak tajam, proporsional & tidak mengecil
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = natW;
    srcCanvas.height = natH;
    const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
    if (!srcCtx) return null;
    srcCtx.fillStyle = '#ffffff';
    srcCtx.fillRect(0, 0, natW, natH);
    srcCtx.drawImage(img, 0, 0, natW, natH);
    const srcPixels = srcCtx.getImageData(0, 0, natW, natH).data;

    let minX = natW, minY = natH, maxX = -1, maxY = -1;
    for (let y = 0; y < natH; y++) {
      for (let x = 0; x < natW; x++) {
        const i4 = (y * natW + x) * 4;
        if (srcPixels[i4] < 246 || srcPixels[i4 + 1] < 246 || srcPixels[i4 + 2] < 246) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    const cropX = maxX >= minX ? Math.max(0, minX - 2) : 0;
    const cropY = maxY >= minY ? Math.max(0, minY - 2) : 0;
    const cropW = maxX >= minX ? Math.min(natW - cropX, (maxX - minX) + 5) : natW;
    const cropH = maxY >= minY ? Math.min(natH - cropY, (maxY - minY) + 5) : natH;

    const ratio = Math.min(targetMaxW / cropW, targetMaxH / cropH, 1);
    const rawW = Math.max(16, Math.round(cropW * ratio));
    const width = Math.max(16, Math.floor(rawW / 8) * 8);
    const height = Math.max(16, Math.round(cropH * (width / cropW)));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx2d = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx2d) return null;

    // Isi latar putih agar logo PNG transparan tidak tercetak blok hitam
    ctx2d.fillStyle = '#ffffff';
    ctx2d.fillRect(0, 0, width, height);
    ctx2d.imageSmoothingEnabled = true;
    ctx2d.imageSmoothingQuality = 'high';
    ctx2d.drawImage(srcCanvas, cropX, cropY, cropW, cropH, 0, 0, width, height);

    const imgData = ctx2d.getImageData(0, 0, width, height).data;
    const widthBytes = width / 8;
    const out = [
      0x1b, 0x61, 0x01, // ESC a 1 (Rata tengah)
      0x1d, 0x76, 0x30, 0x00, // GS v 0 m=0 (Normal raster bit image)
      widthBytes & 0xff, (widthBytes >> 8) & 0xff,
      height & 0xff, (height >> 8) & 0xff
    ];

    for (let y = 0; y < height; y++) {
      for (let xb = 0; xb < widthBytes; xb++) {
        let byte = 0;
        for (let bit = 0; bit < 8; bit++) {
          const x = xb * 8 + bit;
          const idx = (y * width + x) * 4;
          const alpha = imgData[idx + 3] / 255;
          const r = imgData[idx] * alpha + 255 * (1 - alpha);
          const g = imgData[idx + 1] * alpha + 255 * (1 - alpha);
          const b = imgData[idx + 2] * alpha + 255 * (1 - alpha);
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (lum < threshold) {
            byte |= (0x80 >> bit);
          }
        }
        out.push(byte);
      }
    }

    // Baris kosong tipis di bawah logo + kembalikan rata kiri
    out.push(0x0a, 0x1b, 0x61, 0x00);

    const result = new Uint8Array(out);
    if (_cacheLogoEscPos.size > 16) _cacheLogoEscPos.clear();
    _cacheLogoEscPos.set(cacheKey, result);
    return result;
  } catch (_) {
    // Fallback aman: cetak teks struk normal tanpa error bila offline / CORS
    return null;
  }
}

/**
 * Susun byte ESC/POS lengkap dengan logo bisnis raster (bila pengaturan logo thermal ON & toko punya logo).
 */
export async function teksKeEscPosDenganLogo(teksStruk, opsi = {}) {
  const cal = ambilKalibrasiThermal();
  const logoUrl = cal.cetakLogoThermal ? (opsi.logoUrl || (store.getLogoToko ? store.getLogoToko() : '')) : '';
  const logoBytes = logoUrl ? await konversiLogoKeEscPosBytes(logoUrl, opsi.ukuran || '58', cal) : null;
  return teksKeEscPos(teksStruk, { ...opsi, logoBytes });
}

/** Konversi Uint8Array ke Base64 secara aman */
function bytesKeBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/** Cek dukungan Web Serial API (Chrome/Edge Desktop) */
export function dukungWebSerial() {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

/** Cek dukungan WebUSB API (Chrome/Edge Desktop) */
export function dukungWebUsb() {
  return typeof navigator !== 'undefined' && 'usb' in navigator;
}

/**
 * Cek status POS USB Bridge Windows lokal (http://127.0.0.1:9199/status)
 * @returns {Promise<{aktif: boolean, printers: string[], default_printer: string, url: string}>}
 */
export async function cekStatusUsbBridge(timeoutMs = 1400) {
  const cal = ambilKalibrasiThermal();
  const url = cal.usbBridgeUrl || 'http://127.0.0.1:9199';
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(`${url}/status`, {
      method: 'GET',
      mode: 'cors',
      signal: controller ? controller.signal : undefined
    });
    if (timer) clearTimeout(timer);
    if (!res.ok) return { aktif: false, printers: [], default_printer: '', url };
    const data = await res.json();
    return {
      aktif: Boolean(data && data.ok),
      printers: Array.isArray(data?.printers) ? data.printers : [],
      default_printer: String(data?.default_printer || ''),
      url
    };
  } catch (_) {
    if (timer) clearTimeout(timer);
    return { aktif: false, printers: [], default_printer: '', url };
  }
}

/**
 * Kirim bytes RAW ESC/POS ke POS USB Bridge Windows lokal (winspool.drv RAW mode)
 * 100% kompatibel semua printer thermal USB Windows tanpa perlu ganti driver.
 */
export async function kirimEscPosKeUsbBridge(escposBytes, namaPrinter = '', docName = 'POS Kasir ESC/POS') {
  const cal = ambilKalibrasiThermal();
  const url = cal.usbBridgeUrl || 'http://127.0.0.1:9199';
  const targetPrinter = namaPrinter || cal.usbPrinterName || '';
  const res = await fetch(`${url}/print`, {
    method: 'POST',
    mode: 'cors',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      printer: targetPrinter,
      doc_name: docName,
      data_base64: bytesKeBase64(escposBytes)
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

/**
 * Kirim bytes RAW ESC/POS langsung lewat WebUSB API (Chrome/Edge Desktop)
 * Cocok untuk printer thermal USB mode WinUSB / Linux / macOS.
 */
export async function kirimEscPosKeWebUsb(escposBytes) {
  if (!dukungWebUsb()) {
    showToast('WebUSB hanya didukung di Chrome / Edge Desktop.', 'warning', 4000);
    return false;
  }
  try {
    if (!webUsbDeviceAktif || !webUsbDeviceAktif.opened) {
      showToast('Pilih printer thermal USB pada dialog perangkat browser...', 'info', 3000);
      webUsbDeviceAktif = await navigator.usb.requestDevice({
        filters: [{ classCode: 7 }, { classCode: 255 }]
      });
      await webUsbDeviceAktif.open();
      if (webUsbDeviceAktif.configuration === null) {
        await webUsbDeviceAktif.selectConfiguration(1);
      }
      let claimed = false;
      let epOut = null;
      for (const iface of webUsbDeviceAktif.configuration.interfaces) {
        for (const alt of iface.alternates) {
          const outEp = (alt.endpoints || []).find((ep) => ep.direction === 'out' && ep.type === 'bulk');
          if (outEp) {
            await webUsbDeviceAktif.claimInterface(iface.interfaceNumber);
            if (alt.alternateSetting !== 0) {
              await webUsbDeviceAktif.selectAlternateInterface(iface.interfaceNumber, alt.alternateSetting);
            }
            epOut = outEp.endpointNumber;
            claimed = true;
            break;
          }
        }
        if (claimed) break;
      }
      if (!claimed || epOut === null) {
        throw new Error('Endpoint cetak USB (Bulk OUT) tidak ditemukan pada perangkat ini.');
      }
      webUsbEndpointOut = epOut;
    }

    const CHUNK = 512;
    for (let i = 0; i < escposBytes.length; i += CHUNK) {
      await webUsbDeviceAktif.transferOut(webUsbEndpointOut, escposBytes.slice(i, i + CHUNK));
    }
    showToast(`Struk terkirim langsung ke USB (${webUsbDeviceAktif.productName || 'POS USB'}).`, 'success');
    return true;
  } catch (err) {
    if (err && err.name === 'NotFoundError') return false;
    webUsbDeviceAktif = null;
    webUsbEndpointOut = null;
    const msg = String(err?.message || err || '');
    if (/access denied|claim|protected/i.test(msg)) {
      showToast('Driver Windows sedang memakai port USB. Gunakan POS USB Bridge Windows agar tidak perlu ganti driver!', 'warning', 6000);
    } else {
      showToast('Gagal cetak WebUSB: ' + msg, 'error', 4500);
    }
    return false;
  }
}

/**
 * Router pintar cetak Direct ESC/POS USB dari Desktop:
 * 1) Mode Bridge Windows (paling stabil & 1-klik tanpa ganti driver)
 * 2) Mode WebUSB (navigator.usb)
 * 3) Mode Web Serial COM (navigator.serial)
 */
export async function cetakDirectUsbDesktop(escposBytes, labelDokumen = 'struk') {
  const cal = ambilKalibrasiThermal();

  if (cal.usbMode === 'webusb') {
    return await kirimEscPosKeWebUsb(escposBytes);
  }
  if (cal.usbMode === 'serial') {
    return await kirimEscPosKeSerial(escposBytes);
  }

  // Default: POS USB Bridge Windows (http://127.0.0.1:9199)
  try {
    const res = await kirimEscPosKeUsbBridge(escposBytes, cal.usbPrinterName, `POS Kasir - ${labelDokumen}`);
    showToast(`Cetak ESC/POS OK → ${res.printer || 'Printer USB'}`, 'success', 2500);
    return true;
  } catch (err) {
    // Jika bridge belum berjalan, cek apakah user sudah punya koneksi WebUSB/Serial aktif
    if (webUsbDeviceAktif && webUsbDeviceAktif.opened) {
      return await kirimEscPosKeWebUsb(escposBytes);
    }
    if (serialPortAktif && serialPortAktif.writable) {
      return await kirimEscPosKeSerial(escposBytes);
    }
    showToast('POS USB Bridge Windows belum aktif. Membuka pengaturan & unduh Bridge 1-klik...', 'warning', 4500);
    tampilkanModalKoneksiPrinter();
    return false;
  }
}

/**
 * Kirim sinyal buka laci kasir (Cash Drawer Kick: ESC p 0 25 250) ke printer thermal USB Desktop
 */
export async function bukaLaciKasirUsb() {
  const bytes = new Uint8Array([0x1b, 0x40, 0x1b, 0x70, 0x00, 0x19, 0xfa]);
  return await cetakDirectUsbDesktop(bytes, 'Buka Laci Kasir');
}

/** Cetak Struk Penjualan langsung ke Printer POS USB Desktop (Direct ESC/POS) */
export async function cetakUsbDirect(dataStruk, ukuran = '58') {
  const cal = ambilKalibrasiThermal();
  const pj = dataStruk?.penjualan || {};
  const isTunai = String(pj.metode_bayar || 'tunai').toLowerCase() === 'tunai' || (Array.isArray(dataStruk?.pembayaran) && dataStruk.pembayaran.some((b) => String(b.metode || '').toLowerCase() === 'tunai'));
  const teksStruk = susunTeksStruk(dataStruk, ukuran);
  const bytes = await teksKeEscPosDenganLogo(teksStruk, { ukuran, bukaLaci: cal.bukaLaciOtomatis && isTunai });
  return await cetakDirectUsbDesktop(bytes, pj.no_nota || 'Nota Penjualan');
}

/** Cetak Faktur Pembelian langsung ke Printer POS USB Desktop (Direct ESC/POS) */
export async function cetakUsbDirectPembelian(dataPembelian, ukuran = '58') {
  const teksStruk = susunTeksStrukPembelian(dataPembelian, ukuran);
  const bytes = await teksKeEscPosDenganLogo(teksStruk, { ukuran });
  return await cetakDirectUsbDesktop(bytes, dataPembelian?.pembelian?.no_faktur || 'Faktur Pembelian');
}

/** Cetak Rekap Shift (X/Z-Report) langsung ke Printer POS USB Desktop (Direct ESC/POS) */
export async function cetakUsbDirectShift(dataReport, ukuran = '58') {
  const teksStruk = susunTeksXReport(dataReport, ukuran);
  const bytes = await teksKeEscPosDenganLogo(teksStruk, { ukuran });
  return await cetakDirectUsbDesktop(bytes, dataReport?.no_shift || 'Rekap Shift');
}

/** Cetak Surat Jalan langsung ke Printer POS USB Desktop (Direct ESC/POS) */
export async function cetakUsbDirectSuratJalan(dataStruk, ukuran = '58', opsi = {}) {
  const teksStruk = susunTeksSuratJalan(dataStruk, ukuran, opsi);
  const bytes = await teksKeEscPosDenganLogo(teksStruk, { ukuran });
  return await cetakDirectUsbDesktop(bytes, dataStruk?.penjualan?.no_nota || 'Surat Jalan');
}

/**
 * Kirim buffer biner ESC/POS langsung ke printer thermal USB/COM (Web Serial API)
 * Hasil 100% tajam native hardware, panjang eksak, auto-cut aktif, tanpa dialog Chrome.
 * @param {Uint8Array} escposBytes
 * @returns {Promise<boolean>}
 */
export async function kirimEscPosKeSerial(escposBytes) {
  if (!dukungWebSerial()) {
    showToast('Direct USB Serial hanya didukung di Chrome / Edge Desktop.', 'warning', 4000);
    return false;
  }
  const cal = ambilKalibrasiThermal();
  try {
    if (!serialPortAktif) {
      showToast('Pilih port USB/COM printer thermal pada dialog browser...', 'info', 3000);
      serialPortAktif = await navigator.serial.requestPort();
    }
    if (!serialPortAktif.readable && !serialPortAktif.writable) {
      await serialPortAktif.open({ baudRate: cal.baudRate || 9600 });
    }
    const writer = serialPortAktif.writable.getWriter();
    try {
      const CHUNK = 256;
      for (let i = 0; i < escposBytes.length; i += CHUNK) {
        await writer.write(escposBytes.slice(i, i + CHUNK));
      }
    } finally {
      writer.releaseLock();
    }
    showToast('Struk berhasil dikirim langsung ke printer USB/Serial (ESC/POS).', 'success');
    return true;
  } catch (err) {
    if (err && err.name === 'NotFoundError') {
      return false;
    }
    // Reset port jika terputus agar pemilihan berikutnya bersih
    try {
      if (serialPortAktif) await serialPortAktif.close();
    } catch (_) { }
    serialPortAktif = null;
    showToast('Gagal kirim ke printer USB Serial: ' + (err?.message || 'Port sibuk/terputus'), 'error', 4500);
    return false;
  }
}

/**
 * Susun CSS khusus cetak thermal 203 DPI hitam pekat (#000) & tajam anti-buram
 */
function buatCssThermal203Dpi(ukuran = '58', kalibrasi = null, tinggiPageMm = null) {
  const cal = kalibrasi || ambilKalibrasiThermal();
  const is80 = String(ukuran) === '80';
  const lebarKertasMm = is80 ? 80 : 58;
  const lebarCetakMm = is80 ? cal.lebar80Mm : cal.lebar58Mm;
  const fontMap = {
    kecil: is80 ? 9.2 : 8.2,
    normal: is80 ? 10.2 : 9.2,
    besar: is80 ? 11.2 : 10.0
  };
  const basePt = fontMap[cal.ukuranFont] || fontMap.normal;
  const headPt = Number((basePt + 2.0).toFixed(1));
  const subPt = Number(Math.max(7.4, basePt - 1.0).toFixed(1));
  const totalPt = Number((basePt + 1.4).toFixed(1));
  const feedMm = Math.max(2, Number(cal.feedBawahMm ?? 10));
  const logoHeightMap = is80
    ? { kecil: 10, sedang: 14, besar: 19 }
    : { kecil: 8.5, sedang: 12, besar: 16 };
  const logoMm = logoHeightMap[cal.logoUkuran] || logoHeightMap.sedang;
  const kontrasVal = Number(cal.logoKontras) || 160;
  const logoContrastPct = Math.round(105 + ((kontrasVal - 100) / 120) * 90);
  const tampilLogoCss = cal.cetakLogoThermal ? 'flex' : 'none';

  const pageRule = tinggiPageMm
    ? `@page { size: ${lebarKertasMm}mm ${tinggiPageMm}mm; margin: 0; }`
    : `@page { size: ${lebarKertasMm}mm auto; margin: 0; }`;

  return `
    ${pageRule}
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      width: 100%;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      -webkit-font-smoothing: none;
      text-rendering: geometricPrecision;
    }
    body {
      font-family: 'Segoe UI', 'Roboto', 'Arial', 'Helvetica Neue', sans-serif;
      font-size: ${basePt}pt;
      font-weight: 600;
      line-height: 1.32;
      padding: 1.5mm 0 ${feedMm}mm 0;
      overflow-wrap: break-word;
      word-break: break-word;
    }
    .rcpt-root { width: ${lebarCetakMm}mm; max-width: 100%; margin: 0 auto; padding: 0 0.8mm; }
    .rcpt-pre { margin: 0; white-space: pre-wrap; word-break: break-word; font-family: 'Courier New', Courier, ui-monospace, monospace; font-size: inherit; line-height: 1.32; }
    .rcpt-center { text-align: center; }
    .rcpt-logo-wrap { display: ${tampilLogoCss}; justify-content: center; align-items: center; margin: 0 0 3px 0; }
    .rcpt-logo { max-height: ${logoMm}mm; max-width: 78%; width: auto; height: auto; object-fit: contain; filter: grayscale(100%) contrast(${logoContrastPct}%); }
    .rcpt-toko { font-size: ${headPt}pt; font-weight: 800; letter-spacing: 0.2px; line-height: 1.2; text-transform: uppercase; }
    .rcpt-sub { font-size: ${subPt}pt; font-weight: 600; line-height: 1.28; margin-top: 1px; }
    .rcpt-title { font-size: ${basePt}pt; font-weight: 800; text-align: center; letter-spacing: 0.3px; margin: 2px 0; text-transform: uppercase; }
    .rcpt-hr-solid { border: 0; border-top: 1.5px solid #000000; margin: 4px 0; }
    .rcpt-hr-dash { border: 0; border-top: 1px dashed #000000; margin: 4px 0; }
    .rcpt-hr-dot { border: 0; border-top: 1px dotted #000000; margin: 3px 0; }
    .rcpt-row { display: flex; justify-content: space-between; align-items: baseline; gap: 4px; margin: 1.5px 0; }
    .rcpt-row-label { flex: 1 1 auto; min-width: 0; }
    .rcpt-row-val { flex: 0 0 auto; text-align: right; font-variant-numeric: tabular-nums; font-weight: 700; white-space: nowrap; }
    .rcpt-meta { font-size: ${subPt}pt; }
    .rcpt-meta .rcpt-row-label { font-weight: 600; }
    .rcpt-meta .rcpt-row-val { font-weight: 700; white-space: normal; text-align: right; max-width: 64%; }
    .rcpt-item { margin: 3.5px 0; }
    .rcpt-item-nama { font-weight: 700; line-height: 1.25; }
    .rcpt-item-detail { display: flex; justify-content: space-between; align-items: baseline; gap: 4px; padding-left: 6px; font-size: ${subPt}pt; }
    .rcpt-item-qty { font-variant-numeric: tabular-nums; font-weight: 600; }
    .rcpt-item-sub { font-variant-numeric: tabular-nums; font-weight: 700; white-space: nowrap; }
    .rcpt-item-tag { padding-left: 6px; font-size: ${subPt}pt; font-weight: 700; }
    .rcpt-total-row { display: flex; justify-content: space-between; align-items: baseline; gap: 4px; font-size: ${totalPt}pt; font-weight: 800; margin: 3px 0; }
    .rcpt-total-row .rcpt-row-val { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .rcpt-footer { text-align: center; font-size: ${subPt}pt; font-weight: 600; line-height: 1.3; margin-top: 4px; white-space: pre-line; }
    .rcpt-wm { text-align: center; font-size: ${Math.max(6.5, subPt - 1).toFixed(1)}pt; font-weight: 500; opacity: 0.72; margin-top: 4px; padding-top: 3px; border-top: 1px dotted #000000; }
    .rcpt-note { font-size: ${subPt}pt; font-weight: 600; margin: 3px 0; }
    .rcpt-ttd { display: flex; justify-content: space-between; gap: 8px; margin-top: 10px; text-align: center; font-size: ${subPt}pt; font-weight: 700; }
    .rcpt-ttd-col { flex: 1; }
    .rcpt-ttd-sp { height: 26px; }
    .rcpt-ttd-ln { border-top: 1px dashed #000000; padding-top: 2px; }
  `;
}

/** Bungkus isi struk HTML menjadi dokumen cetak thermal lengkap */
function bungkusDokumenThermalHtml(judul, bodyHtml, ukuran = '58', kalibrasi = null, tinggiPageMm = null) {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(judul || 'Struk Thermal')}</title>
  <style>${buatCssThermal203Dpi(ukuran, kalibrasi, tinggiPageMm)}</style>
</head>
<body>
  <div class="rcpt-root">${bodyHtml}</div>
</body>
</html>`;
}

/**
 * Tunggu seluruh <img> (termasuk logo toko dari Cloud) selesai dimuat di iframe cetak
 * sebelum mengukur tinggi struk atau memicu window.print() (aman offline dengan timeout).
 */
function tungguGambarIframe(doc, maxMs = 2500) {
  return new Promise((resolve) => {
    try {
      const imgs = Array.from(doc.querySelectorAll('img'));
      if (!imgs.length) {
        resolve();
        return;
      }
      let selesai = false;
      const done = () => {
        if (selesai) return;
        selesai = true;
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, maxMs);
      let sisa = imgs.length;
      const tick = () => {
        sisa--;
        if (sisa <= 0) done();
      };
      imgs.forEach((im) => {
        if (im.complete) {
          tick();
        } else {
          im.addEventListener('load', tick, { once: true });
          im.addEventListener('error', tick, { once: true });
        }
      });
    } catch (_) {
      resolve();
    }
  });
}

/**
 * Cetak dokumen thermal HTML ke printer browser dengan pengukuran tinggi halaman EXACT (mm)
 * sehingga panjang kertas berhenti presisi di akhir struk (tidak keluar kertas kosong panjang).
 */
function cetakHtmlThermalAutoHeight(judul, bodyHtml, ukuran = '58', kalibrasi = null) {
  const cal = kalibrasi || ambilKalibrasiThermal();
  const is80 = String(ukuran) === '80';
  const lebarKertasMm = is80 ? 80 : 58;
  const fullHtml = bungkusDokumenThermalHtml(judul, bodyHtml, ukuran, cal, null);

  if (cetakHtmlPintar(fullHtml, judul || 'Struk Thermal POS')) {
    return;
  }

  const oldFrame = document.getElementById('gaffi-print-thermal-frame');
  if (oldFrame) oldFrame.remove();

  const printFrame = document.createElement('iframe');
  printFrame.id = 'gaffi-print-thermal-frame';
  printFrame.style.position = 'fixed';
  printFrame.style.left = '-9999px';
  printFrame.style.top = '0';
  printFrame.style.width = `${lebarKertasMm}mm`;
  printFrame.style.height = '1000mm';
  printFrame.style.border = '0';
  printFrame.style.visibility = 'hidden';
  document.body.appendChild(printFrame);

  const doc = printFrame.contentWindow.document;
  doc.open();
  doc.write(fullHtml);
  doc.close();

  const bersihFrame = () => {
    if (printFrame.parentElement) printFrame.remove();
  };

  setTimeout(async () => {
    await tungguGambarIframe(doc, 2500);
    try {
      const rootEl = doc.querySelector('.rcpt-root') || doc.body;
      const bodyStyle = printFrame.contentWindow.getComputedStyle(doc.body);
      const padTop = parseFloat(bodyStyle.paddingTop) || 0;
      const padBottom = parseFloat(bodyStyle.paddingBottom) || 0;
      const kontenPx = Math.ceil((rootEl.getBoundingClientRect().height || rootEl.scrollHeight || 200) + padTop + padBottom);
      // Konversi presisi CSS px (96 dpi) ke mm (25.4 mm/inch) + margin pengaman 3mm
      const tinggiExactMm = Math.max(45, Math.ceil((kontenPx * 25.4) / 96) + 3);

      // Suntikkan @page size exact (lebar x tinggi mm) agar Chrome/Edge memotong kertas pas di akhir struk
      const styleExact = doc.createElement('style');
      styleExact.textContent = `@page { size: ${lebarKertasMm}mm ${tinggiExactMm}mm; margin: 0; }`;
      doc.head.appendChild(styleExact);
    } catch (_) { }

    setTimeout(() => {
      try {
        printFrame.contentWindow.addEventListener('afterprint', bersihFrame, { once: true });
        printFrame.contentWindow.focus();
        printFrame.contentWindow.print();
      } catch (_) { }
      setTimeout(bersihFrame, 60000);
    }, 80);
  }, 120);
}

/** Susun blok HTML logo thermal (visibilitas & ukuran dikontrol dinamis via CSS 203 DPI) */
function buatBlokLogoThermalHtml(toko) {
  const url = String(toko?.logoRaw || (store.getLogoToko ? store.getLogoToko() : '') || '').trim();
  if (!url) return '';
  return `<div class="rcpt-logo-wrap"><img class="rcpt-logo" src="${escapeHtml(url)}" alt="Logo"></div>`;
}

/** Susun HTML thermal 203 DPI untuk Struk Penjualan */
function buatHtmlThermalPenjualan(data) {
  const pj = data.penjualan || {};
  const items = data.items || [];
  const pembayaran = data.pembayaran || [];
  const toko = ambilInfoTokoDokumen(data);
  const kasir = data.kasir || { nama: pj.kasir_nama || 'Kasir' };
  const pelanggan = data.pelanggan || null;

  const ringBayar = hitungRingkasanBayarDokumen(data);
  const bayarHtml = [
    ...pembayaran.map((byr) => {
      const mLow = String(byr.metode || 'tunai').toLowerCase();
      const labelMetode = mLow === 'deposit' ? 'SALDO TITIPAN' : mLow.toUpperCase();
      const judul = mLow === 'tempo' ? 'Tempo Awal' : `Bayar (${labelMetode})`;
      return `<div class="rcpt-row"><span class="rcpt-row-label">${escapeHtml(judul)}</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(byr.jumlah))}</span></div>`;
    }),
    ...ringBayar.cicilan.map((c, idx) => {
      const mLow = String(c.metode || 'tunai').toLowerCase();
      return `<div class="rcpt-row"><span class="rcpt-row-label">Cicilan ${idx + 1} (${escapeHtml(mLow.toUpperCase())})</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(c.jumlah))}</span></div>`;
    })
  ].join('');

  const itemsHtml = items.map((it) => {
    let namaLengkap = it.nama || 'Barang';
    if (it.satuan) namaLengkap += ` (${it.satuan})`;
    const diskonHtml = Number(it.diskon || 0) > 0
      ? `<div class="rcpt-item-detail"><span>${it.diskon_tipe === 'persen' ? `(Diskon ${it.diskon_nilai}%)` : '(Potongan)'}</span><span class="rcpt-item-sub">-${escapeHtml(formatRupiah(it.diskon))}</span></div>`
      : '';
    let tagKirim = '';
    if (pj.pengiriman === 'dikirim' && it.qty_dibawa !== undefined) {
      const qTot = Number(it.qty || 0);
      const qBawa = Math.min(qTot, Math.max(0, Number(it.qty_dibawa)));
      const sisa = Math.round(Math.max(0, qTot - qBawa) * 1000) / 1000;
      if (sisa <= 0) tagKirim = `<div class="rcpt-item-tag">[Sudah Dibawa Pembeli]</div>`;
      else if (qBawa <= 0) tagKirim = `<div class="rcpt-item-tag">[Dikirim Toko: ${escapeHtml(formatQty(sisa))} ${escapeHtml(it.satuan || '')}]</div>`;
      else tagKirim = `<div class="rcpt-item-tag">[Dibawa: ${escapeHtml(formatQty(qBawa))}, Kirim: ${escapeHtml(formatQty(sisa))}]</div>`;
    }
    return `
      <div class="rcpt-item">
        <div class="rcpt-item-nama">${escapeHtml(namaLengkap)}</div>
        <div class="rcpt-item-detail">
          <span class="rcpt-item-qty">${escapeHtml(formatQty(it.qty))} x ${escapeHtml(formatRupiah(it.harga, false))}</span>
          <span class="rcpt-item-sub">${escapeHtml(formatRupiah(it.subtotal))}</span>
        </div>
        ${diskonHtml}
        ${tagKirim}
      </div>
    `;
  }).join('');

  const footerText = bersihkanFooterWhiteLabel(toko.nota_footer, DEFAULT_FOOTER_TOKO);
  const wmBasic = ambilWatermarkBasicThermal();

  return `
    <div class="rcpt-center">
      ${buatBlokLogoThermalHtml(toko)}
      <div class="rcpt-toko">${escapeHtml(toko.nama || 'TOKO')}</div>
      ${toko.alamat ? `<div class="rcpt-sub">${escapeHtml(toko.alamat)}</div>` : ''}
      ${toko.hp ? `<div class="rcpt-sub">Telp/WA: ${escapeHtml(toko.hp)}</div>` : ''}
    </div>
    <hr class="rcpt-hr-solid">
    <div class="rcpt-meta">
      <div class="rcpt-row"><span class="rcpt-row-label">No. Nota</span><span class="rcpt-row-val">${escapeHtml(pj.no_nota || '-')}</span></div>
      <div class="rcpt-row"><span class="rcpt-row-label">Tanggal</span><span class="rcpt-row-val">${escapeHtml(formatTanggal(pj.tanggal, true))}</span></div>
      <div class="rcpt-row"><span class="rcpt-row-label">Kasir</span><span class="rcpt-row-val">${escapeHtml(kasir.nama || 'Kasir')}</span></div>
      <div class="rcpt-row"><span class="rcpt-row-label">Pelanggan</span><span class="rcpt-row-val">${escapeHtml(pelanggan ? pelanggan.nama : (pj.pelanggan_nama || 'Umum'))}</span></div>
      ${pj.pengiriman === 'dikirim' ? `<div class="rcpt-row"><span class="rcpt-row-label">Pengiriman</span><span class="rcpt-row-val">Dikirim Toko</span></div>` : ''}
      ${pj.pengiriman === 'dikirim' && pj.alamat_kirim ? `<div class="rcpt-note">Alamat: ${escapeHtml(pj.alamat_kirim)}</div>` : ''}
    </div>
    <hr class="rcpt-hr-dash">
    ${itemsHtml}
    <hr class="rcpt-hr-dash">
    <div class="rcpt-row"><span class="rcpt-row-label">Subtotal</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(pj.subtotal))}</span></div>
    ${Number(pj.diskon || 0) > 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">${pj.diskon_tipe === 'persen' ? `Diskon (${pj.diskon_nilai}%)` : 'Diskon'}</span><span class="rcpt-row-val">-${escapeHtml(formatRupiah(pj.diskon))}</span></div>` : ''}
    ${Number(pj.pajak || 0) > 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">PPN</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(pj.pajak))}</span></div>` : ''}
    ${Number(pj.ongkir || 0) > 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">Ongkos Kirim</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(pj.ongkir))}</span></div>` : ''}
    ${Number(pj.pembulatan || 0) !== 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">Pembulatan</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(pj.pembulatan))}</span></div>` : ''}
    <hr class="rcpt-hr-solid">
    <div class="rcpt-total-row"><span>TOTAL</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(pj.total))}</span></div>
    ${ringBayar.totalRetur > 0 ? `
      <div class="rcpt-row"><span class="rcpt-row-label">Retur Disetujui</span><span class="rcpt-row-val">-${escapeHtml(formatRupiah(ringBayar.totalRetur))}</span></div>
      <div class="rcpt-total-row"><span>TOTAL BERSIH</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(ringBayar.totalBersih))}</span></div>
    ` : ''}
    <hr class="rcpt-hr-dash">
    ${bayarHtml}
    ${ringBayar.bayarRiil > 0 && (ringBayar.sisaTagihan > 0 || ringBayar.cicilan.length > 0) ? `<div class="rcpt-row"><span class="rcpt-row-label">Total Dibayar</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(ringBayar.bayarRiil))}</span></div>` : ''}
    ${ringBayar.sisaTagihan > 0 ? `
      <div class="rcpt-total-row"><span>SISA TAGIHAN</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(ringBayar.sisaTagihan))}</span></div>
      ${ringBayar.jatuhTempo ? `<div class="rcpt-row"><span class="rcpt-row-label">Jatuh Tempo</span><span class="rcpt-row-val">${escapeHtml(formatTanggal(ringBayar.jatuhTempo))}</span></div>` : ''}
    ` : ''}
    ${ringBayar.kembalian > 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">Kembalian</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(ringBayar.kembalian))}</span></div>` : ''}
    ${ringBayar.pakaiDeposit && pelanggan && pelanggan.saldo_deposit !== undefined ? `<div class="rcpt-row"><span class="rcpt-row-label">Sisa Saldo Titipan</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(pelanggan.saldo_deposit))}</span></div>` : ''}
    ${Number(pj.poin_didapat || 0) > 0 && pelanggan ? `
      <hr class="rcpt-hr-dot">
      <div class="rcpt-row"><span class="rcpt-row-label">Poin Didapat</span><span class="rcpt-row-val">+${escapeHtml(String(pj.poin_didapat))} Poin</span></div>
      ${pelanggan.poin !== undefined ? `<div class="rcpt-row"><span class="rcpt-row-label">Total Saldo Poin</span><span class="rcpt-row-val">${escapeHtml(String(pelanggan.poin))} Poin</span></div>` : ''}
    ` : ''}
    <hr class="rcpt-hr-solid">
    <div class="rcpt-footer">${escapeHtml(footerText)}</div>
    ${wmBasic ? `<div class="rcpt-wm">${escapeHtml(wmBasic)}</div>` : ''}
  `;
}

/** Susun HTML thermal 203 DPI untuk Faktur Pembelian */
function buatHtmlThermalPembelian(data) {
  const pb = data.pembelian || {};
  const items = data.items || [];
  const sup = data.supplier || { nama: 'Supplier Umum' };
  const hutang = data.hutang || null;
  const toko = ambilInfoTokoDokumen(data);
  const petugas = data.petugas || store.get('user') || { nama: 'Petugas' };
  const sisaHutang = hutang ? hutang.sisa : Math.max(0, Number(pb.total || 0) - Number(pb.bayar || 0));
  const jatuhTempoTgl = pb.jatuh_tempo || (hutang ? hutang.jatuh_tempo : '');

  const itemsHtml = items.map((it) => {
    let namaBarang = it.nama || 'Barang';
    if (it.satuan) namaBarang += ` (${it.satuan})`;
    const adaDiskon = Number(it.diskon_persen) > 0 || Number(it.diskon_item) > 0;
    const diskonRp = Number(it.diskon_item) || Math.round(Number(it.qty || 0) * Number(it.harga_beli || 0) * (Number(it.diskon_persen || 0) / 100));
    return `
      <div class="rcpt-item">
        <div class="rcpt-item-nama">${escapeHtml(namaBarang)}</div>
        <div class="rcpt-item-detail">
          <span class="rcpt-item-qty">${escapeHtml(formatQty(it.qty))} x ${escapeHtml(formatRupiah(it.harga_beli, false))}</span>
          <span class="rcpt-item-sub">${escapeHtml(formatRupiah(it.subtotal))}</span>
        </div>
        ${adaDiskon ? `<div class="rcpt-item-detail"><span>${Number(it.diskon_persen) > 0 ? `(Disk ${formatQty(it.diskon_persen)}%)` : '(Potongan)'}</span><span class="rcpt-item-sub">-${escapeHtml(formatRupiah(diskonRp))}</span></div>` : ''}
      </div>
    `;
  }).join('');

  return `
    <div class="rcpt-center">
      ${buatBlokLogoThermalHtml(toko)}
      <div class="rcpt-toko">${escapeHtml(toko.nama || 'TOKO')}</div>
      ${toko.alamat ? `<div class="rcpt-sub">${escapeHtml(toko.alamat)}</div>` : ''}
      ${toko.hp ? `<div class="rcpt-sub">Telp/WA: ${escapeHtml(toko.hp)}</div>` : ''}
    </div>
    <hr class="rcpt-hr-solid">
    <div class="rcpt-title">FAKTUR PEMBELIAN / BARANG MASUK</div>
    <hr class="rcpt-hr-dash">
    <div class="rcpt-meta">
      <div class="rcpt-row"><span class="rcpt-row-label">No. Faktur</span><span class="rcpt-row-val">${escapeHtml(pb.no_faktur || '-')}</span></div>
      <div class="rcpt-row"><span class="rcpt-row-label">Tanggal</span><span class="rcpt-row-val">${escapeHtml(formatTanggal(pb.tanggal, true))}</span></div>
      <div class="rcpt-row"><span class="rcpt-row-label">Supplier</span><span class="rcpt-row-val">${escapeHtml(sup.nama || '-')}</span></div>
      ${pb.no_faktur_supplier ? `<div class="rcpt-row"><span class="rcpt-row-label">Ref Asli</span><span class="rcpt-row-val">${escapeHtml(pb.no_faktur_supplier)}</span></div>` : ''}
      <div class="rcpt-row"><span class="rcpt-row-label">Petugas</span><span class="rcpt-row-val">${escapeHtml(petugas.nama || 'Petugas')}</span></div>
    </div>
    <hr class="rcpt-hr-dash">
    ${itemsHtml}
    <hr class="rcpt-hr-dash">
    <div class="rcpt-row"><span class="rcpt-row-label">Subtotal Kotor</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(pb.subtotal))}</span></div>
    ${Number(pb.diskon_item || 0) > 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">Diskon Supplier</span><span class="rcpt-row-val">-${escapeHtml(formatRupiah(pb.diskon_item))}</span></div>` : ''}
    ${Number(pb.diskon || 0) > 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">Diskon Faktur</span><span class="rcpt-row-val">-${escapeHtml(formatRupiah(pb.diskon))}</span></div>` : ''}
    ${Number(pb.ongkir || 0) > 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">${pb.biaya_masuk_hutang === false ? 'Ongkir (Terpisah)' : 'Ongkos Kirim'}</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(pb.ongkir))}</span></div>` : ''}
    ${Number(pb.biaya_bongkar || 0) > 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">${pb.biaya_masuk_hutang === false ? 'Bongkar (Terpisah)' : 'Biaya Bongkar'}</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(pb.biaya_bongkar))}</span></div>` : ''}
    <hr class="rcpt-hr-solid">
    <div class="rcpt-total-row"><span>TOTAL TAGIHAN</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(pb.total))}</span></div>
    <hr class="rcpt-hr-dash">
    <div class="rcpt-row"><span class="rcpt-row-label">Dibayar</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(pb.bayar || 0))}</span></div>
    <div class="rcpt-row"><span class="rcpt-row-label">Status Bayar</span><span class="rcpt-row-val">${escapeHtml(String(pb.status_bayar || 'lunas').toUpperCase())}</span></div>
    ${sisaHutang > 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">Sisa Hutang</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(sisaHutang))}</span></div>` : ''}
    ${sisaHutang > 0 && jatuhTempoTgl ? `<div class="rcpt-row"><span class="rcpt-row-label">Jatuh Tempo</span><span class="rcpt-row-val">${escapeHtml(formatTanggal(jatuhTempoTgl))}</span></div>` : ''}
    ${pb.catatan ? `<hr class="rcpt-hr-dot"><div class="rcpt-note">Catatan: ${escapeHtml(pb.catatan)}</div>` : ''}
    <hr class="rcpt-hr-solid">
    <div class="rcpt-footer">Bukti Sah Verifikasi Stok Masuk\nTerima kasih atas kerja samanya</div>
  `;
}

/** Susun HTML thermal 203 DPI untuk Rekap Shift Kasir (X-Report / Z-Report) */
function buatHtmlThermalShift(data) {
  const toko = ambilInfoTokoDokumen(data);
  const kasir = data.kasir || { nama: data.kasir_nama || 'Kasir' };
  const isZReport = data.status === 'ditutup' || data.tipe_laporan === 'Z-REPORT';
  const modalAwal = Number(data.modal_awal || 0);
  const totalTransaksi = Number(data.total_transaksi || 0);
  const totalTunai = Number(data.total_tunai || 0);
  const totalTransfer = Number(data.total_transfer || 0);
  const totalTempo = Number(data.total_tempo || 0);
  const totalDepositPakai = Number(data.total_deposit_pakai || 0);
  const totalPenjualan = Number(data.total_penjualan || 0);
  const totalPiutangTunai = Number(data.total_piutang_tunai || 0);
  const totalDepositTunai = Number(data.total_deposit_tunai || 0);
  const totalTarikDepositTunai = Number(data.total_tarik_deposit_tunai || 0);
  const totalRefundTunai = Number(data.total_refund_tunai || 0);
  const totalBiayaKasir = Number(data.total_biaya_kasir || 0);
  const totalKasbonMasuk = Number(data.total_kasbon_masuk || 0);
  const totalKasbonKeluar = Number(data.total_kasbon_keluar || 0);
  const kasSistem = Number(data.kas_sistem !== undefined ? data.kas_sistem : (data.total_laci !== undefined ? data.total_laci : Math.max(0, modalAwal + totalTunai + totalPiutangTunai + totalDepositTunai + totalKasbonMasuk - totalBiayaKasir - totalRefundTunai - totalTarikDepositTunai - totalKasbonKeluar)));
  const kasFisik = Number(data.kas_fisik || 0);
  const selisih = Number(data.selisih !== undefined ? data.selisih : (kasFisik - kasSistem));
  const teksSelisih = selisih === 0 ? 'PAS (Rp 0)' : (selisih > 0 ? 'LEBIH +' + formatRupiah(selisih) : 'KURANG -' + formatRupiah(Math.abs(selisih)));

  const rincianBiayaHtml = (totalBiayaKasir > 0 && Array.isArray(data.rincian_biaya_kasir))
    ? data.rincian_biaya_kasir.map((rb) => `<div class="rcpt-item-detail"><span>${escapeHtml(rb.kategori + (rb.keterangan ? ' ' + rb.keterangan : ''))}</span><span class="rcpt-item-sub">-${escapeHtml(formatRupiah(rb.nominal))}</span></div>`).join('')
    : '';

  return `
    <div class="rcpt-center">
      ${buatBlokLogoThermalHtml(toko)}
      <div class="rcpt-toko">${escapeHtml(toko.nama || 'TOKO')}</div>
      ${toko.alamat ? `<div class="rcpt-sub">${escapeHtml(toko.alamat)}</div>` : ''}
      ${toko.hp ? `<div class="rcpt-sub">Telp/WA: ${escapeHtml(toko.hp)}</div>` : ''}
    </div>
    <hr class="rcpt-hr-solid">
    <div class="rcpt-title">${isZReport ? 'LAPORAN TUTUP SHIFT (Z-REPORT)' : 'REKAP SHIFT KASIR (X-REPORT)'}</div>
    <hr class="rcpt-hr-dash">
    <div class="rcpt-meta">
      ${data.no_shift ? `<div class="rcpt-row"><span class="rcpt-row-label">No. Shift</span><span class="rcpt-row-val">${escapeHtml(data.no_shift)}</span></div>` : ''}
      <div class="rcpt-row"><span class="rcpt-row-label">Petugas/Kasir</span><span class="rcpt-row-val">${escapeHtml(kasir.nama || kasir.username || 'Kasir')}</span></div>
      <div class="rcpt-row"><span class="rcpt-row-label">${data.waktu_buka ? 'Waktu Buka' : 'Tanggal Shift'}</span><span class="rcpt-row-val">${escapeHtml(data.waktu_buka ? formatTanggal(data.waktu_buka, true) : (data.tanggal || formatTanggal(new Date()).substring(0, 10)))}</span></div>
      <div class="rcpt-row"><span class="rcpt-row-label">${isZReport && data.waktu_tutup ? 'Waktu Tutup' : 'Waktu Cetak'}</span><span class="rcpt-row-val">${escapeHtml(isZReport && data.waktu_tutup ? formatTanggal(data.waktu_tutup, true) : formatTanggal(new Date(), true))}</span></div>
    </div>
    <hr class="rcpt-hr-dash">
    <div class="rcpt-row"><span class="rcpt-row-label">Modal Awal Laci</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(modalAwal))}</span></div>
    <div class="rcpt-row"><span class="rcpt-row-label">Total Transaksi</span><span class="rcpt-row-val">${escapeHtml(`${totalTransaksi} Nota`)}</span></div>
    <hr class="rcpt-hr-dot">
    <div class="rcpt-row"><span class="rcpt-row-label">Penerimaan Tunai</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(totalTunai))}</span></div>
    ${totalPiutangTunai > 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">(+) Piutang Tunai</span><span class="rcpt-row-val">+${escapeHtml(formatRupiah(totalPiutangTunai))}</span></div>` : ''}
    ${totalDepositTunai > 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">(+) Titipan Tunai</span><span class="rcpt-row-val">+${escapeHtml(formatRupiah(totalDepositTunai))}</span></div>` : ''}
    ${totalKasbonMasuk > 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">(+) Bayar Kasbon</span><span class="rcpt-row-val">+${escapeHtml(formatRupiah(totalKasbonMasuk))}</span></div>` : ''}
    <div class="rcpt-row"><span class="rcpt-row-label">Non-Tunai (QRIS/Bank)</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(totalTransfer))}</span></div>
    ${totalDepositPakai > 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">Pakai Saldo Titipan</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(totalDepositPakai))}</span></div>` : ''}
    ${totalTempo > 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">Piutang (Tempo Bon)</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(totalTempo))}</span></div>` : ''}
    ${totalTarikDepositTunai > 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">(-) Tarik Titipan</span><span class="rcpt-row-val">-${escapeHtml(formatRupiah(totalTarikDepositTunai))}</span></div>` : ''}
    ${totalKasbonKeluar > 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">(-) Kasbon Pegawai</span><span class="rcpt-row-val">-${escapeHtml(formatRupiah(totalKasbonKeluar))}</span></div>` : ''}
    ${totalRefundTunai > 0 ? `<div class="rcpt-row"><span class="rcpt-row-label">(-) Refund Retur</span><span class="rcpt-row-val">-${escapeHtml(formatRupiah(totalRefundTunai))}</span></div>` : ''}
    ${totalBiayaKasir > 0 ? `<hr class="rcpt-hr-dot"><div class="rcpt-row"><span class="rcpt-row-label">(-) Kas Keluar Kasir</span><span class="rcpt-row-val">-${escapeHtml(formatRupiah(totalBiayaKasir))}</span></div>${rincianBiayaHtml}` : ''}
    <hr class="rcpt-hr-dash">
    <div class="rcpt-total-row"><span>TOTAL OMSET</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(totalPenjualan))}</span></div>
    <hr class="rcpt-hr-solid">
    ${isZReport ? `
      <div class="rcpt-title">REKONSILIASI FISIK LACI</div>
      <div class="rcpt-row"><span class="rcpt-row-label">Kas Menurut Sistem</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(kasSistem))}</span></div>
      <div class="rcpt-row"><span class="rcpt-row-label">Kas Fisik Dihitung</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(kasFisik))}</span></div>
      <div class="rcpt-row"><span class="rcpt-row-label">Selisih Laci</span><span class="rcpt-row-val">${escapeHtml(teksSelisih)}</span></div>
      ${data.catatan_tutup ? `<hr class="rcpt-hr-dot"><div class="rcpt-note">Catatan: ${escapeHtml(data.catatan_tutup)}</div>` : ''}
      ${data.ditutup_oleh_nama && data.ditutup_oleh_nama !== (kasir.nama || '') ? `<div class="rcpt-row"><span class="rcpt-row-label">Ditutup Oleh</span><span class="rcpt-row-val">${escapeHtml(data.ditutup_oleh_nama)}</span></div>` : ''}
    ` : `
      <div class="rcpt-total-row"><span>UANG FISIK LACI</span><span class="rcpt-row-val">${escapeHtml(formatRupiah(kasSistem))}</span></div>
      <div class="rcpt-center rcpt-sub">${totalBiayaKasir > 0 ? '(Modal + Tunai - Kas Keluar)' : '(Modal Awal + Kas Tunai)'}</div>
    `}
    <hr class="rcpt-hr-solid">
    <div class="rcpt-ttd">
      <div class="rcpt-ttd-col"><div>Kasir</div><div class="rcpt-ttd-sp"></div><div class="rcpt-ttd-ln">${escapeHtml(kasir.nama || '')}</div></div>
      <div class="rcpt-ttd-col"><div>Supervisor</div><div class="rcpt-ttd-sp"></div><div class="rcpt-ttd-ln">Penerima</div></div>
    </div>
    <hr class="rcpt-hr-dash">
    <div class="rcpt-footer">${escapeHtml(adalahPaketProWhiteLabel() ? (toko.nama || 'LAPORAN SHIFT KASIR') : ambilWatermarkBasicThermal())}</div>
  `;
}

/** Susun HTML thermal 203 DPI untuk Surat Jalan (TANPA HARGA — khusus sopir/kuli) */
function buatHtmlThermalSuratJalan(data, opsi = {}) {
  const pj = data.penjualan || {};
  const items = data.items || [];
  const pel = data.pelanggan || null;
  const toko = ambilInfoTokoDokumen(data);
  const noSj = String(pj.no_nota || '-').replace(/^INV-/, 'SJ-');
  const hasilSaring = saringItemSuratJalan(items, !!opsi.sertakanSudahDibawa);
  const daftarMuat = hasilSaring.daftarTampil;
  const hpPel = (pel && pel.hp) || pj.pelanggan_hp || '';
  const alamat = pj.alamat_kirim || (pel && pel.alamat) || '';

  let totalUnitKirim = 0;
  const itemsHtml = daftarMuat.map((it, idx) => {
    const qtyMuat = hasilSaring.adaSisa ? it._sisa : it._qty;
    totalUnitKirim += qtyMuat;
    let detailHtml = '';
    if (hasilSaring.adaSisa && it._sisa <= 0) {
      detailHtml = `<div class="rcpt-item-detail"><span>(Sudah dibawa pembeli)</span><span class="rcpt-item-sub">${escapeHtml(formatQty(it._qty))} ${escapeHtml(it.satuan || '')}</span></div>`;
    } else if (it._dibawa > 0 && it._sisa > 0) {
      detailHtml = `<div class="rcpt-item-detail"><span>[ ] KIRIM: ${escapeHtml(formatQty(it._sisa))} ${escapeHtml(it.satuan || '')}</span><span class="rcpt-item-sub">Bawa: ${escapeHtml(formatQty(it._dibawa))}</span></div>`;
    } else {
      detailHtml = `<div class="rcpt-item-detail"><span>[ ] KIRIM: ${escapeHtml(formatQty(qtyMuat))} ${escapeHtml(it.satuan || '')}</span><span class="rcpt-item-sub">OK</span></div>`;
    }
    return `
      <div class="rcpt-item">
        <div class="rcpt-item-nama">${idx + 1}. ${escapeHtml(it.nama || 'Barang')}</div>
        ${detailHtml}
      </div>
    `;
  }).join('');

  return `
    <div class="rcpt-center">
      ${buatBlokLogoThermalHtml(toko)}
      <div class="rcpt-toko">${escapeHtml(toko.nama || 'TOKO')}</div>
      ${toko.alamat ? `<div class="rcpt-sub">${escapeHtml(toko.alamat)}</div>` : ''}
      ${toko.hp ? `<div class="rcpt-sub">Telp/WA: ${escapeHtml(toko.hp)}</div>` : ''}
    </div>
    <hr class="rcpt-hr-solid">
    <div class="rcpt-title">SURAT JALAN BARANG</div>
    <div class="rcpt-center rcpt-sub">(TANPA HARGA / CEK MUATAN)</div>
    <hr class="rcpt-hr-dash">
    <div class="rcpt-meta">
      <div class="rcpt-row"><span class="rcpt-row-label">No. SJ</span><span class="rcpt-row-val">${escapeHtml(noSj)}</span></div>
      <div class="rcpt-row"><span class="rcpt-row-label">Ref Nota</span><span class="rcpt-row-val">${escapeHtml(pj.no_nota || '-')}</span></div>
      <div class="rcpt-row"><span class="rcpt-row-label">Tanggal</span><span class="rcpt-row-val">${escapeHtml(formatTanggal(pj.tanggal || new Date(), true))}</span></div>
      <div class="rcpt-row"><span class="rcpt-row-label">Penerima</span><span class="rcpt-row-val">${escapeHtml(pel ? pel.nama : (pj.pelanggan_nama || 'Umum'))}</span></div>
      ${hpPel ? `<div class="rcpt-row"><span class="rcpt-row-label">HP/WA</span><span class="rcpt-row-val">${escapeHtml(hpPel)}</span></div>` : ''}
      ${opsi.sopir ? `<div class="rcpt-row"><span class="rcpt-row-label">Sopir</span><span class="rcpt-row-val">${escapeHtml(opsi.sopir)}</span></div>` : ''}
      ${opsi.noPlat ? `<div class="rcpt-row"><span class="rcpt-row-label">Armada</span><span class="rcpt-row-val">${escapeHtml(opsi.noPlat)}</span></div>` : ''}
      ${alamat ? `<div class="rcpt-note">Alamat Kirim: ${escapeHtml(alamat)}</div>` : ''}
    </div>
    <hr class="rcpt-hr-dash">
    ${itemsHtml}
    <hr class="rcpt-hr-dash">
    <div class="rcpt-row"><span class="rcpt-row-label">Total Jenis Muat</span><span class="rcpt-row-val">${daftarMuat.length} Jenis</span></div>
    <div class="rcpt-row"><span class="rcpt-row-label">Total Unit Kirim</span><span class="rcpt-row-val">${escapeHtml(formatQty(totalUnitKirim))}</span></div>
    ${!opsi.sertakanSudahDibawa && hasilSaring.sudahDibawaList.length > 0 && hasilSaring.adaSisa ? `<hr class="rcpt-hr-dot"><div class="rcpt-note">Info: ${hasilSaring.sudahDibawaList.length} item lain di nota ini sudah dibawa pembeli.</div>` : ''}
    ${(opsi.catatan || pj.catatan) ? `<hr class="rcpt-hr-dot"><div class="rcpt-note">Catatan: ${escapeHtml(opsi.catatan || pj.catatan)}</div>` : ''}
    <hr class="rcpt-hr-solid">
    <div class="rcpt-center rcpt-sub">Barang diterima dalam kondisi baik</div>
    <div class="rcpt-ttd">
      <div class="rcpt-ttd-col"><div>Pengirim</div><div class="rcpt-ttd-sp"></div><div class="rcpt-ttd-ln">Gudang/Sopir</div></div>
      <div class="rcpt-ttd-col"><div>Penerima</div><div class="rcpt-ttd-sp"></div><div class="rcpt-ttd-ln">Pembeli</div></div>
    </div>
  `;
}

/**
 * Modal Pratinjau & Cetak Thermal Web Presisi (203 DPI + Auto-Height + Kalibrasi + Direct USB Serial)
 */
function bukaModalPratinjauThermalWeb({ judulModal, judulDokumen, bodyHtml, ukuranAwal = '58', ambilTeksEscPos = null }) {
  let ukuranAktif = String(ukuranAwal) === '80' ? '80' : '58';
  let cal = ambilKalibrasiThermal();
  const adaDirectUsb = !adalahPerangkatAndroid() && typeof ambilTeksEscPos === 'function';
  const punyaLogoToko = Boolean(store.getLogoToko ? store.getLogoToko() : '');

  const lebarOpsiHtml = (uk, aktifVal) => {
    const daftar = uk === '80' ? [68, 70, 72, 74, 76, 78] : [44, 46, 48, 50, 52, 54];
    return daftar.map((v) => `<option value="${v}" ${Number(aktifVal) === v ? 'selected' : ''}>${v} mm${(uk === '80' ? v === 72 : v === 48) ? ' (Std)' : ''}</option>`).join('');
  };

  const modal = showModal({
    title: judulModal || 'Pratinjau Cetak Thermal Presisi',
    size: 'md',
    body: `
      <div class="stack" style="gap: var(--sp-3);">
        <div class="thermal-cal-bar">
          <div>
            <label class="field-label" for="cal-th-kertas">Kertas</label>
            <select id="cal-th-kertas" class="select input-sm">
              <option value="58" ${ukuranAktif === '58' ? 'selected' : ''}>58 mm</option>
              <option value="80" ${ukuranAktif === '80' ? 'selected' : ''}>80 mm</option>
            </select>
          </div>
          <div>
            <label class="field-label" for="cal-th-lebar">Lebar Cetak</label>
            <select id="cal-th-lebar" class="select input-sm">
              ${lebarOpsiHtml(ukuranAktif, ukuranAktif === '80' ? cal.lebar80Mm : cal.lebar58Mm)}
            </select>
          </div>
          <div>
            <label class="field-label" for="cal-th-font">Ukuran Huruf</label>
            <select id="cal-th-font" class="select input-sm">
              <option value="kecil" ${cal.ukuranFont === 'kecil' ? 'selected' : ''}>Kecil</option>
              <option value="normal" ${cal.ukuranFont === 'normal' ? 'selected' : ''}>Normal (Tajam)</option>
              <option value="besar" ${cal.ukuranFont === 'besar' ? 'selected' : ''}>Besar (Tebal)</option>
            </select>
          </div>
          <div>
            <label class="field-label" for="cal-th-feed">Sisa Potong</label>
            <select id="cal-th-feed" class="select input-sm">
              ${[4, 8, 10, 14, 18].map((v) => `<option value="${v}" ${cal.feedBawahMm === v ? 'selected' : ''}>${v} mm${v === 10 ? ' (Std)' : ''}</option>`).join('')}
            </select>
          </div>
        </div>

        ${punyaLogoToko ? `
          <div class="row-between items-center" style="gap: var(--sp-2); flex-wrap: wrap; padding: 6px 10px; border-radius: var(--radius-md); background: var(--surface-2); border: 1px solid var(--border);">
            <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer;" class="text-xs fw-semibold">
              <input type="checkbox" id="cal-th-logo-on" ${cal.cetakLogoThermal ? 'checked' : ''} style="accent-color: var(--primary);">
              <span>Tampilkan Logo Bisnis di Struk</span>
            </label>
            <div class="row items-center" style="gap: 6px;">
              <label class="text-2xs text-muted" for="cal-th-logo-sz">Ukuran:</label>
              <select id="cal-th-logo-sz" class="select input-sm" style="width: auto; min-width: 96px;" ${cal.cetakLogoThermal ? '' : 'disabled'}>
                <option value="kecil" ${cal.logoUkuran === 'kecil' ? 'selected' : ''}>Kecil</option>
                <option value="sedang" ${cal.logoUkuran === 'sedang' ? 'selected' : ''}>Sedang</option>
                <option value="besar" ${cal.logoUkuran === 'besar' ? 'selected' : ''}>Besar</option>
              </select>
            </div>
          </div>
        ` : ''}

        <div class="thermal-preview-stage">
          <iframe id="iframe-preview-thermal" class="thermal-wysiwyg-frame" title="Pratinjau Struk Thermal"></iframe>
        </div>

        <div class="alert alert-info text-xs" style="padding: var(--sp-2) var(--sp-3);">
          ${ICONS.info}
          <div>
            <strong>Tips Cetak Presisi dari Browser:</strong> Di dialog Print Chrome/Edge, pastikan <strong>Margins: None</strong>, <strong>Scale: 100%</strong>, dan matikan <strong>Headers &amp; footers</strong>. Panjang kertas otomatis disesuaikan persis dengan isi struk.
          </div>
        </div>
      </div>
    `,
    footer: `
      <div class="row-between" style="width: 100%; gap: var(--sp-2); flex-wrap: wrap;">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-tutup-pratinjau-th">Tutup</button>
        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
          ${adaDirectUsb ? `
            <button type="button" class="btn btn-primary btn-sm" id="btn-cetak-serial-th" style="display: inline-flex; align-items: center; gap: 6px;">
              ${ICONS.zap}
              <span>Direct POS USB (ESC/POS)</span>
            </button>
          ` : ''}
          <button type="button" class="btn ${adaDirectUsb ? 'btn-secondary' : 'btn-primary'} btn-sm" id="btn-eksekusi-cetak-th" style="display: inline-flex; align-items: center; gap: 6px;">
            ${ICONS.printer}
            <span>Cetak Browser (${ukuranAktif}mm)</span>
          </button>
        </div>
      </div>
    `
  });

  const iframe = modal.el.querySelector('#iframe-preview-thermal');
  const selKertas = modal.el.querySelector('#cal-th-kertas');
  const selLebar = modal.el.querySelector('#cal-th-lebar');
  const selFont = modal.el.querySelector('#cal-th-font');
  const selFeed = modal.el.querySelector('#cal-th-feed');
  const chkLogoOn = modal.el.querySelector('#cal-th-logo-on');
  const selLogoSz = modal.el.querySelector('#cal-th-logo-sz');
  const btnCetak = modal.el.querySelector('#btn-eksekusi-cetak-th');

  const sesuaikanTinggiIframe = () => {
    try {
      const doc = iframe.contentWindow?.document;
      if (!doc || !doc.body) return;
      const h = Math.ceil((doc.body.scrollHeight || 300) + 10);
      iframe.style.height = `${Math.max(180, Math.min(h, 720))}px`;
    } catch (_) { }
  };

  const renderPratinjau = () => {
    const lebarCetakMm = ukuranAktif === '80' ? cal.lebar80Mm : cal.lebar58Mm;
    const lebarPx = Math.round((lebarCetakMm * 96) / 25.4) + 12;
    iframe.style.width = `${lebarPx}px`;
    iframe.style.height = '320px';
    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(bungkusDokumenThermalHtml(judulDokumen, bodyHtml, ukuranAktif, cal, null));
    doc.close();
    setTimeout(sesuaikanTinggiIframe, 60);
    setTimeout(sesuaikanTinggiIframe, 280);
    try {
      doc.querySelectorAll('img').forEach((im) => {
        im.addEventListener('load', sesuaikanTinggiIframe, { once: true });
      });
    } catch (_) { }
    if (btnCetak) {
      btnCetak.innerHTML = `${ICONS.printer} <span>Cetak Browser (${ukuranAktif}mm)</span>`;
    }
  };

  renderPratinjau();

  selKertas?.addEventListener('change', () => {
    ukuranAktif = selKertas.value === '80' ? '80' : '58';
    selLebar.innerHTML = lebarOpsiHtml(ukuranAktif, ukuranAktif === '80' ? cal.lebar80Mm : cal.lebar58Mm);
    renderPratinjau();
  });

  selLebar?.addEventListener('change', () => {
    const val = Number(selLebar.value) || (ukuranAktif === '80' ? 72 : 48);
    cal = simpanKalibrasiThermal(ukuranAktif === '80' ? { lebar80Mm: val } : { lebar58Mm: val });
    renderPratinjau();
  });

  selFont?.addEventListener('change', () => {
    cal = simpanKalibrasiThermal({ ukuranFont: selFont.value });
    renderPratinjau();
  });

  selFeed?.addEventListener('change', () => {
    cal = simpanKalibrasiThermal({ feedBawahMm: Number(selFeed.value) });
    renderPratinjau();
  });

  chkLogoOn?.addEventListener('change', () => {
    cal = simpanPengaturanLogoCetak({ cetakLogoThermal: Boolean(chkLogoOn.checked) });
    if (selLogoSz) selLogoSz.disabled = !cal.cetakLogoThermal;
    renderPratinjau();
  });

  selLogoSz?.addEventListener('change', () => {
    cal = simpanPengaturanLogoCetak({ logoUkuran: selLogoSz.value });
    renderPratinjau();
  });

  btnCetak?.addEventListener('click', () => {
    cetakHtmlThermalAutoHeight(judulDokumen, bodyHtml, ukuranAktif, cal);
  });

  modal.el.querySelector('#btn-cetak-serial-th')?.addEventListener('click', async () => {
    if (typeof ambilTeksEscPos === 'function') {
      const teks = ambilTeksEscPos(ukuranAktif);
      const bytes = await teksKeEscPosDenganLogo(teks, { ukuran: ukuranAktif });
      await cetakDirectUsbDesktop(bytes, judulDokumen || 'Struk Thermal');
    }
  });

  modal.el.querySelector('#btn-tutup-pratinjau-th')?.addEventListener('click', () => modal.close());
}

/**
 * Kirim buffer bytes ESC/POS ke printer Web Bluetooth
 * @param {Uint8Array} escposBytes
 * @returns {Promise<boolean>}
 */
async function kirimBytesKeBluetooth(escposBytes) {
  if (!navigator.bluetooth) {
    showToast('Web Bluetooth tidak didukung di browser ini. Gunakan RawBT atau Cetak Browser.', 'warning', 4500);
    return false;
  }

  try {
    showToast('Mencari printer Bluetooth...', 'info', 2000);

    // Hubungkan atau pakai koneksi lama jika masih aktif
    if (!bluetoothDevice || !bluetoothDevice.gatt.connected || !bluetoothCharacteristic) {
      bluetoothDevice = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [
          '000018f0-0000-1000-8000-00805f9b34fb', // Standar thermal printer BLE
          '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC Transparent service
          'e7810a71-73ae-499d-8c15-faa9aef0c3f2', // Pos-58 common
          '0000ffe0-0000-1000-8000-00805f9b34fb'  // HM-10 / generic serial
        ]
      });

      const server = await bluetoothDevice.gatt.connect();

      // Iterasi seluruh primary services agar printer BLE multi-service selalu menemukan karakteristik writable
      const services = await server.getPrimaryServices();
      bluetoothCharacteristic = null;
      for (const svc of services) {
        try {
          const chars = await svc.getCharacteristics();
          const found = chars.find((c) => c.properties?.write || c.properties?.writeWithoutResponse);
          if (found) {
            bluetoothCharacteristic = found;
            break;
          }
        } catch (_) {
          // Lanjut cek service berikutnya
        }
      }

      if (!bluetoothCharacteristic) {
        throw new Error('Karakteristik write Bluetooth tidak ditemukan.');
      }
    }

    // BLE writeWithoutResponse dibatasi ATT_MTU-3 (aman 20 byte di BLE 4.x); writeWithResponse boleh 128 byte
    const useWithoutResp = Boolean(
      bluetoothCharacteristic.properties?.writeWithoutResponse &&
      typeof bluetoothCharacteristic.writeValueWithoutResponse === 'function'
    );
    const chunkSize = useWithoutResp ? 20 : 128;
    for (let i = 0; i < escposBytes.length; i += chunkSize) {
      const chunk = escposBytes.slice(i, i + chunkSize);
      if (useWithoutResp) {
        await bluetoothCharacteristic.writeValueWithoutResponse(chunk);
        await new Promise((r) => setTimeout(r, 8));
      } else if (typeof bluetoothCharacteristic.writeValueWithResponse === 'function') {
        await bluetoothCharacteristic.writeValueWithResponse(chunk);
      } else {
        await bluetoothCharacteristic.writeValue(chunk);
      }
    }

    showToast('Struk berhasil dicetak via Bluetooth.', 'success', 3000);
    return true;
  } catch (err) {
    bluetoothCharacteristic = null;
    if (err && err.name === 'NotFoundError') {
      showToast('Pencarian perangkat Bluetooth dibatalkan.', 'info', 2200);
    } else {
      console.error('Gagal cetak Bluetooth:', err);
      showToast('Gagal cetak Bluetooth: ' + (err?.message || 'Koneksi terputus'), 'error', 4500);
    }
    return false;
  }
}

/**
 * 1. Cetak via Web Bluetooth Direct BLE (Chrome / Android / Desktop)
 * @param {Object} dataStruk
 * @param {'58'|'80'} [ukuran='58']
 * @returns {Promise<boolean>}
 */
export async function cetakBluetooth(dataStruk, ukuran = '58') {
  const teksStruk = susunTeksStruk(dataStruk, ukuran);
  const escposBytes = await teksKeEscPosDenganLogo(teksStruk, { ukuran });
  return await kirimBytesKeBluetooth(escposBytes);
}

/**
 * Helper internal: konversi Uint8Array ESC/POS ke string Base64
 * @param {Uint8Array} escposBytes
 * @returns {string}
 */
function escPosKeBase64(escposBytes) {
  let binary = '';
  const len = escposBytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(escposBytes[i]);
  }
  return window.btoa(binary);
}

/**
 * Helper internal: deteksi apakah berjalan di Android (APK Native atau Browser Android)
 * @returns {boolean}
 */
function adalahPerangkatAndroid() {
  return Boolean(window.AndroidRawBT) || /android/i.test(navigator.userAgent || '');
}

/**
 * Helper internal terpusat: kirim perintah ESC/POS ke RawBT Android.
 * Prioritas:
 * 1. Native Android APK Bridge (`window.AndroidRawBT.printBase64`) — instan, stabil, bebas ERR_UNKNOWN_URL_SCHEME
 * 2. Chrome Android Intent URL (`intent:base64,...#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;...`)
 * @param {Uint8Array} escposBytes
 * @param {string} [label='struk']
 * @returns {boolean}
 */
function kirimEscPosKeRawBT(escposBytes, label = 'struk') {
  let base64Data = '';
  try {
    base64Data = escPosKeBase64(escposBytes);

    // Jalur 1: Native Android APK Bridge (Capacitor MainActivity.java)
    if (window.AndroidRawBT && typeof window.AndroidRawBT.printBase64 === 'function') {
      const hasil = window.AndroidRawBT.printBase64(base64Data);
      if (hasil === 'OK') {
        showToast(`Mengirim ${label} ke printer via RawBT...`, 'success', 2400);
        return true;
      }
      if (hasil === 'NOT_INSTALLED') {
        showToast('Aplikasi RawBT belum terpasang di HP ini. Membuka Google Play Store...', 'warning', 4500);
        return false;
      }
    }

    // Jalur 2: Intent URL resmi Android (Chrome PWA / Browser Android)
    const intentUri = `intent:base64,${base64Data}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;S.browser_fallback_url=https%3A%2F%2Fplay.google.com%2Fstore%2Fapps%2Fdetails%3Fid%3Dru.a402d.rawbtprinter;end;`;
    const a = document.createElement('a');
    a.href = intentUri;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 150);

    showToast(`Mengirim ${label} ke printer via RawBT...`, 'info', 2500);
    return true;
  } catch (err) {
    try {
      if (!base64Data) throw err;
      window.location.href = `rawbt:base64,${base64Data}`;
      return true;
    } catch (e2) {
      console.error('Gagal cetak RawBT:', err);
      showToast(`Gagal memproses ${label} untuk RawBT: ` + (err?.message || ''), 'error', 3500);
      return false;
    }
  }
}

/**
 * Buka Pengaturan Bluetooth Android secara langsung (khusus APK Android Native)
 */
export function bukaPengaturanBluetoothHP() {
  if (window.AndroidRawBT && typeof window.AndroidRawBT.openBluetoothSettings === 'function') {
    window.AndroidRawBT.openBluetoothSettings();
    showToast('Membuka Pengaturan Bluetooth HP...', 'info', 2000);
    return true;
  }
  showToast('Buka menu Setelan (Settings) > Bluetooth di HP Anda lalu pasangkan (pair) printer thermal.', 'info', 4000);
  return false;
}

/**
 * Buka aplikasi RawBT di Android, atau buka Google Play Store jika belum terpasang
 * @returns {boolean}
 */
export function bukaAplikasiRawBT() {
  if (!adalahPerangkatAndroid()) {
    showToast('Aplikasi RawBT khusus untuk perangkat Android. Pada komputer/laptop, gunakan dialog Cetak Browser atau Web Bluetooth.', 'warning', 4500);
    return false;
  }

  // Jalur 1: Native Android APK Bridge (langsung buka RawBT tanpa error WebView)
  if (window.AndroidRawBT && typeof window.AndroidRawBT.openRawBT === 'function') {
    const hasil = window.AndroidRawBT.openRawBT();
    if (hasil === 'OK') {
      showToast('Membuka aplikasi RawBT...', 'success', 2000);
      return true;
    }
    if (hasil === 'NOT_INSTALLED') {
      showToast('Aplikasi RawBT belum terpasang. Membuka Google Play Store...', 'warning', 4000);
      return false;
    }
  }

  try {
    // Jalur 2: Intent URL launcher resmi Android dengan fallback ke Play Store
    const intentUri = 'intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=ru.a402d.rawbtprinter;S.browser_fallback_url=https%3A%2F%2Fplay.google.com%2Fstore%2Fapps%2Fdetails%3Fid%3Dru.a402d.rawbtprinter;end;';
    const a = document.createElement('a');
    a.href = intentUri;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 150);
    showToast('Membuka aplikasi RawBT...', 'info', 2000);
    return true;
  } catch (err) {
    window.location.href = 'rawbt:';
    return true;
  }
}

/**
 * Buka halaman Google Play Store untuk mengunduh aplikasi RawBT
 */
export function pasangAplikasiRawBT() {
  if (window.AndroidRawBT && typeof window.AndroidRawBT.openPlayStoreRawBT === 'function') {
    window.AndroidRawBT.openPlayStoreRawBT();
    showToast('Membuka RawBT di Google Play Store...', 'info', 2000);
    return;
  }
  const url = 'https://play.google.com/store/apps/details?id=ru.a402d.rawbtprinter';
  bukaTautanEksternal(url);
}

/**
 * Buat data struk uji/test untuk pengujian printer thermal
 * @param {'58'|'80'} [ukuran='58']
 * @returns {Object}
 */
export function buatDataStrukUji(ukuran = '58') {
  const namaFallback = store.getNamaToko ? store.getNamaToko() : 'TOKO';
  const cfg = store.get('pengaturan') || {};
  return {
    toko: {
      nama: namaFallback,
      alamat: cfg.toko_alamat || 'Alamat Toko',
      hp: cfg.toko_hp || '',
      nota_footer: '*** UJI KONEKSI PRINTER BERHASIL ***\nPrinter Bluetooth siap mencetak nota kasir!'
    },
    penjualan: {
      no_nota: 'TEST-PRINTER',
      tanggal: new Date(),
      subtotal: 75000,
      diskon: 5000,
      diskon_tipe: 'persen',
      diskon_nilai: 10,
      pajak: 0,
      pembulatan: 0,
      total: 70000,
      kembalian: 30000,
      poin_didapat: 7
    },
    items: [
      { nama: 'Item Tes Uji 1 (58/80mm)', satuan: 'Pcs', qty: 1, harga: 50000, subtotal: 50000, diskon: 0 },
      { nama: 'Item Tes Uji 2 (Diskon)', satuan: 'Btg', qty: 1, harga: 25000, subtotal: 20000, diskon: 5000, diskon_tipe: 'persen', diskon_nilai: 20 }
    ],
    pembayaran: [
      { metode: 'tunai', jumlah: 100000 }
    ],
    kasir: { nama: store.get('user')?.nama || 'Operator' },
    pelanggan: { nama: 'Pelanggan Uji', poin: 50 }
  };
}

/**
 * Eksekusi uji cetak struk (Test Print)
 * @param {'rawbt'|'bluetooth'|'browser'|'usb_direct'|'webusb'|'serial'} [jalur='rawbt']
 * @param {'58'|'80'} [ukuran='58']
 */
export async function cetakUjiStruk(jalur = 'rawbt', ukuran = '58') {
  const data = buatDataStrukUji(ukuran);
  if (jalur === 'usb_direct') {
    return await cetakUsbDirect(data, ukuran);
  } else if (jalur === 'webusb') {
    const teks = susunTeksStruk(data, ukuran);
    return await kirimEscPosKeWebUsb(await teksKeEscPosDenganLogo(teks, { ukuran }));
  } else if (jalur === 'serial') {
    const teks = susunTeksStruk(data, ukuran);
    return await kirimEscPosKeSerial(await teksKeEscPosDenganLogo(teks, { ukuran }));
  } else if (jalur === 'bluetooth') {
    return await cetakBluetooth(data, ukuran);
  } else if (jalur === 'browser') {
    return cetakBrowser(data, ukuran);
  } else {
    return await cetakRawBT(data, ukuran);
  }
}

/**
 * 2. Cetak via RawBT Android App
 * Membuka aplikasi RawBT melalui URI intent rawbt:data:base64
 * @param {Object} dataStruk
 * @param {'58'|'80'} [ukuran='58']
 */
export async function cetakRawBT(dataStruk, ukuran = '58') {
  if (!adalahPerangkatAndroid()) {
    showToast('RawBT khusus Android. Dialihkan ke dialog Cetak Browser komputer...', 'info', 3000);
    return cetakBrowser(dataStruk, ukuran);
  }

  const teksStruk = susunTeksStruk(dataStruk, ukuran);
  const escposBytes = await teksKeEscPosDenganLogo(teksStruk, { ukuran });
  return kirimEscPosKeRawBT(escposBytes, 'struk penjualan');
}

/**
 * Tampilkan modal panduan & koneksi printer thermal (Direct POS USB Desktop & RawBT Bluetooth Android)
 */
export function tampilkanModalKoneksiPrinter() {
  const cfg = store.get('pengaturan') || {};
  let ukuranKertas = cfg.printer_ukuran === '80' ? '80' : '58';
  let cal = ambilKalibrasiThermal();
  const isAndroid = adalahPerangkatAndroid();

  const hasNativeBridge = Boolean(window.AndroidRawBT);
  let rawbtInstalled = null;
  let btEnabled = null;
  if (hasNativeBridge) {
    try {
      rawbtInstalled = typeof window.AndroidRawBT.isRawBTInstalled === 'function' ? Boolean(window.AndroidRawBT.isRawBTInstalled()) : null;
      btEnabled = typeof window.AndroidRawBT.isBluetoothEnabled === 'function' ? Boolean(window.AndroidRawBT.isBluetoothEnabled()) : null;
    } catch (_) { }
  }

  const statusBadgesHtml = hasNativeBridge ? `
    <div class="row" style="gap: 6px; flex-wrap: wrap; margin-top: 8px;">
      ${rawbtInstalled === true
      ? '<span class="badge badge-success badge-dot">RawBT Terpasang &amp; Siap</span>'
      : '<span class="badge badge-warning badge-dot">RawBT Belum Terpasang</span>'}
      ${btEnabled === true
      ? '<span class="badge badge-success badge-dot">Bluetooth HP Aktif</span>'
      : (btEnabled === false ? '<span class="badge badge-danger badge-dot">Bluetooth HP Mati</span>' : '')}
    </div>
  ` : '';

  const panelDesktopUsbHtml = `
    <div class="card card-body stack-sm" style="background: var(--primary-soft); border: 1.5px solid var(--border-strong);">
      <div class="row-between" style="align-items: flex-start; gap: var(--sp-2); flex-wrap: wrap;">
        <div class="row" style="align-items: flex-start; gap: var(--sp-2); flex: 1; min-width: 220px;">
          <div style="background: var(--primary); color: var(--text-on-primary); width: 38px; height: 38px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
            ${ICONS.zap}
          </div>
          <div style="flex: 1; min-width: 0;">
            <div class="fw-bold text-sm" style="color: var(--text);">Direct POS USB / ESC-POS (Desktop PC)</div>
            <div class="text-xs text-muted" style="margin-top: 2px; line-height: 1.4;">
              Cetak <strong>RAW ESC/POS asli</strong> langsung ke printer thermal USB 58/80mm (Eppos, Panda, Xprinter, Epson, POS-58/80) — <strong>1 klik, 100% tajam, auto-cut, tanpa dialog Chrome!</strong>
            </div>
          </div>
        </div>
        <span class="badge badge-neutral" id="badge-status-usb-bridge">Bridge Opsional (Klik Cek)</span>
      </div>

      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: var(--sp-2); margin-top: 4px;">
        <div>
          <label class="field-label text-xs fw-semibold" for="sel-usb-mode" style="margin-bottom: 4px;">Jalur Direct USB PC</label>
          <select id="sel-usb-mode" class="select input-sm">
            <option value="bridge" ${cal.usbMode === 'bridge' ? 'selected' : ''}>POS USB Bridge Windows (Rekomendasi)</option>
            <option value="webusb" ${cal.usbMode === 'webusb' ? 'selected' : ''}>Direct WebUSB (Tanpa Bridge / WinUSB)</option>
            <option value="serial" ${cal.usbMode === 'serial' ? 'selected' : ''}>Direct USB Serial / COM Port</option>
          </select>
        </div>
        <div id="wrap-usb-bridge-printer">
          <label class="field-label text-xs fw-semibold" for="sel-usb-printer-name" style="margin-bottom: 4px;">Printer USB Windows</label>
          <div style="display: flex; flex-wrap: nowrap; align-items: center; gap: 6px;">
            <select id="sel-usb-printer-name" class="select input-sm" style="flex: 1; min-width: 0; width: auto;">
              <option value="${escapeHtml(cal.usbPrinterName)}">${cal.usbPrinterName ? escapeHtml(cal.usbPrinterName) : '(Default Printer Windows)'}</option>
            </select>
            <button type="button" class="btn btn-secondary btn-sm btn-icon" id="btn-refresh-usb-bridge" title="Segarkan daftar printer Windows" style="flex-shrink: 0;">${ICONS.refresh}</button>
          </div>
        </div>
      </div>

      <label class="text-xs" style="display: flex; flex-wrap: nowrap; gap: 8px; cursor: pointer; align-items: center; margin-top: 2px;">
        <input type="checkbox" id="chk-usb-buka-laci" ${cal.bukaLaciOtomatis ? 'checked' : ''} style="width: 15px; height: 15px; flex-shrink: 0; accent-color: var(--primary);">
        <span>Buka Laci Kasir (Cash Drawer) otomatis saat cetak struk tunai</span>
      </label>

      <div class="row" style="gap: var(--sp-2); flex-wrap: wrap; margin-top: 4px;">
        <button type="button" class="btn btn-primary btn-sm grow" id="btn-modal-test-usb-direct" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
          ${ICONS.zap}
          <span id="lbl-btn-test-usb">Uji Cetak Direct POS USB (${ukuranKertas}mm)</span>
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-modal-test-laci" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
          ${ICONS.wallet}
          <span>Tes Buka Laci</span>
        </button>
        <a href="./download/POS-Kasir-USB-Bridge.bat" download="POS-Kasir-USB-Bridge.bat" class="btn btn-secondary btn-sm" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px; text-decoration: none;">
          ${ICONS.download}
          <span>Unduh Bridge Windows</span>
        </a>
      </div>

      <div class="text-xs text-muted" style="line-height: 1.45; border-top: 1px dashed var(--border-strong); padding-top: 6px;">
        <strong>Cara Pakai di Windows (30 Detik, Tanpa Install Driver Baru):</strong>
        1) Klik <strong>Unduh Bridge Windows</strong> (atau jalankan <code>tools/pos-usb-bridge/jalankan-bridge.bat</code>), 2) Klik 2× file <code>POS-Kasir-USB-Bridge.bat</code>, 3) Tekan tombol segarkan lalu pilih nama printer thermal Anda &amp; klik <strong>Uji Cetak Direct POS USB</strong>!
      </div>
    </div>
  `;

  const modal = showModal({
    title: isAndroid ? 'Koneksi Printer Bluetooth (RawBT)' : 'Koneksi Printer Thermal (Direct POS USB & Bluetooth)',
    size: isAndroid ? 'md' : 'lg',
    body: `
      <div class="stack" style="gap: var(--sp-3);">
        <!-- Pilih Ukuran Kertas Cepat -->
        <div class="row-between items-center" style="gap: var(--sp-2); flex-wrap: wrap; padding: 8px 12px; border-radius: var(--radius-md); background: var(--surface-2); border: 1px solid var(--border);">
          <span class="text-xs fw-semibold text-muted">Ukuran Kertas Uji Cetak:</span>
          <div class="row" style="gap: 6px;" id="modal-printer-size-toggle">
            <button type="button" class="btn btn-xs ${ukuranKertas === '58' ? 'btn-primary' : 'btn-secondary'}" data-paper-size="58">58 mm (32 Kolom)</button>
            <button type="button" class="btn btn-xs ${ukuranKertas === '80' ? 'btn-primary' : 'btn-secondary'}" data-paper-size="80">80 mm (48 Kolom)</button>
          </div>
        </div>

        <!-- Pengaturan Logo Bisnis pada Struk & Dokumen -->
        <div class="card card-body stack-sm" style="background: var(--surface-2); border: 1px solid var(--border);">
          <div class="row-between items-center" style="gap: var(--sp-2); flex-wrap: wrap;">
            <div class="row items-center" style="gap: 10px; min-width: 0;">
              <div style="width: 40px; height: 40px; border-radius: var(--radius-md); background: var(--surface); border: 1px solid var(--border); display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0;">
                ${(store.getLogoToko && store.getLogoToko())
                  ? `<img src="${escapeHtml(store.getLogoToko())}" alt="Logo" style="width: 100%; height: 100%; object-fit: contain; padding: 3px;">`
                  : `<span style="color: var(--text-muted); display: inline-flex;">${ICONS.image}</span>`}
              </div>
              <div style="min-width: 0;">
                <div class="fw-bold text-sm" style="color: var(--text);">Logo Bisnis pada Struk &amp; Dokumen Cetak</div>
                <div class="text-xs text-muted">${(store.getLogoToko && store.getLogoToko())
                  ? 'Logo aktif — atur tampil/sembunyi untuk struk thermal maupun faktur &amp; katalog.'
                  : 'Belum ada logo toko. Unggah logo terlebih dahulu di Pengaturan → Profil Toko.'}</div>
              </div>
            </div>
            ${!(store.getLogoToko && store.getLogoToko()) ? `
              <button type="button" class="btn btn-secondary btn-xs" id="btn-modal-unggah-logo">Unggah Logo</button>
            ` : ''}
          </div>

          <div class="stack-sm" style="margin-top: 2px;">
            <label class="text-xs" style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
              <input type="checkbox" id="chk-prn-logo-thermal" ${cal.cetakLogoThermal ? 'checked' : ''} style="width: 15px; height: 15px; flex-shrink: 0; accent-color: var(--primary);">
              <span><strong>Tampilkan Logo di Struk Thermal (58/80mm)</strong> — Browser, Direct USB, Bluetooth &amp; RawBT</span>
            </label>
            <label class="text-xs" style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
              <input type="checkbox" id="chk-prn-logo-dokumen" ${cal.cetakLogoDokumen ? 'checked' : ''} style="width: 15px; height: 15px; flex-shrink: 0; accent-color: var(--primary);">
              <span><strong>Tampilkan Logo di Semua Faktur, Katalog &amp; Dokumen A4/A5</strong> (Faktur, Surat Jalan, RAB, Opname, Laporan)</span>
            </label>
          </div>

          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: var(--sp-2); margin-top: 2px;">
            <div>
              <label class="field-label text-xs fw-semibold" for="sel-prn-logo-ukuran" style="margin-bottom: 4px;">Ukuran Logo Thermal</label>
              <select id="sel-prn-logo-ukuran" class="select input-sm" ${cal.cetakLogoThermal ? '' : 'disabled'}>
                <option value="kecil" ${cal.logoUkuran === 'kecil' ? 'selected' : ''}>Kecil (Hemat Kertas)</option>
                <option value="sedang" ${cal.logoUkuran === 'sedang' ? 'selected' : ''}>Sedang (Standar)</option>
                <option value="besar" ${cal.logoUkuran === 'besar' ? 'selected' : ''}>Besar (Menonjol)</option>
              </select>
            </div>
            <div>
              <label class="field-label text-xs fw-semibold" for="sel-prn-logo-kontras" style="margin-bottom: 4px;">Kontras Hitam-Putih Thermal</label>
              <select id="sel-prn-logo-kontras" class="select input-sm" ${cal.cetakLogoThermal ? '' : 'disabled'}>
                <option value="130" ${Number(cal.logoKontras) <= 140 ? 'selected' : ''}>Halus (Untuk Logo Gelap)</option>
                <option value="160" ${Number(cal.logoKontras) > 140 && Number(cal.logoKontras) < 180 ? 'selected' : ''}>Standar (Seimbang)</option>
                <option value="195" ${Number(cal.logoKontras) >= 180 ? 'selected' : ''}>Pekat (Untuk Logo Terang/Tipis)</option>
              </select>
            </div>
          </div>
        </div>

        ${!isAndroid ? panelDesktopUsbHtml : ''}

        <div class="card card-body" style="background: ${isAndroid ? 'var(--primary-soft)' : 'var(--surface-2)'}; border: 1.5px solid var(--border);">
          <div class="row" style="align-items: flex-start; gap: var(--sp-3);">
            <div style="background: var(--primary); color: var(--text-on-primary); width: 40px; height: 40px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
              ${ICONS.printer}
            </div>
            <div class="stack-sm" style="flex: 1; min-width: 0;">
              <div class="fw-bold text-sm" style="color: var(--text);">Printer Bluetooth Android (RawBT) &amp; Jalur Alternatif</div>
              <p class="text-xs text-muted" style="margin: 0; line-height: 1.45;">
                Untuk HP/Tablet Android, gunakan <strong>RawBT Print Service</strong> agar cetak nota kasir instan lewat Bluetooth.
              </p>
              ${statusBadgesHtml}
            </div>
          </div>
        </div>

        <!-- Tombol Aksi Cepat -->
        <div class="stack-sm">
          <div class="fw-bold text-xs text-muted" style="text-transform: uppercase; letter-spacing: 0.5px;">Aksi Cepat &amp; Uji Jalur Lain:</div>
          <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
            ${rawbtInstalled === false ? `
              <button type="button" class="btn ${isAndroid ? 'btn-primary' : 'btn-secondary'} btn-sm grow" id="btn-modal-install-rawbt-top" style="min-width: 150px; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
                ${ICONS.download}
                <span>Pasang RawBT (Play Store)</span>
              </button>
            ` : `
              <button type="button" class="btn ${isAndroid ? 'btn-primary' : 'btn-secondary'} btn-sm grow" id="btn-modal-test-rawbt" style="min-width: 150px; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
                ${ICONS.printer}
                <span id="lbl-btn-test-rawbt">Uji Cetak RawBT (${ukuranKertas}mm)</span>
              </button>
            `}
            <button type="button" class="btn btn-secondary btn-sm grow" id="btn-modal-open-rawbt" style="min-width: 140px; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.smartphone}
              <span>Buka Aplikasi RawBT</span>
            </button>
          </div>
          <div class="row" style="gap: var(--sp-2); flex-wrap: wrap; margin-top: 2px;">
            <button type="button" class="btn btn-secondary btn-sm grow" id="btn-modal-open-bt-settings" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.bluetooth}
              <span>Bluetooth HP</span>
            </button>
            <button type="button" class="btn btn-ghost btn-sm grow" id="btn-modal-test-ble" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.bluetooth}
              <span>Uji Web Bluetooth</span>
            </button>
            <button type="button" class="btn btn-ghost btn-sm grow" id="btn-modal-test-browser" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.printer}
              <span>Uji Cetak Browser</span>
            </button>
          </div>
        </div>

        ${isAndroid ? `
        <div class="divider" style="margin: var(--sp-1) 0;"></div>
        <div class="stack-sm">
          <div class="fw-bold text-sm" style="color: var(--text);">4 Langkah Mudah Menyambungkan Printer Android:</div>
          <div class="stack" style="gap: var(--sp-2); margin-top: 4px;">
            <div class="row text-sm" style="align-items: flex-start; gap: 10px;">
              <span class="badge badge-primary" style="border-radius: 50%; width: 22px; height: 22px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; padding: 0;">1</span>
              <div>
                <strong>Pasang Aplikasi RawBT</strong> dari Google Play Store di HP/Tablet Android Anda.
                <div style="margin-top: 4px;">
                  <button type="button" class="btn btn-ghost btn-xs text-primary" id="btn-modal-download-rawbt" style="padding: 2px 8px; border: 1px solid var(--border-strong); display: inline-flex; align-items: center; gap: 4px;">
                    ${ICONS.download}
                    <span>Unduh RawBT di Google Play Store</span>
                  </button>
                </div>
              </div>
            </div>
            <div class="row text-sm" style="align-items: flex-start; gap: 10px;">
              <span class="badge badge-primary" style="border-radius: 50%; width: 22px; height: 22px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; padding: 0;">2</span>
              <div><strong>Nyalakan Printer &amp; Bluetooth</strong> lalu pairing nama printer (PIN: <code>0000</code> atau <code>1234</code>).</div>
            </div>
            <div class="row text-sm" style="align-items: flex-start; gap: 10px;">
              <span class="badge badge-primary" style="border-radius: 50%; width: 22px; height: 22px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; padding: 0;">3</span>
              <div><strong>Pilih Printer di RawBT</strong>: Buka RawBT &gt; Settings &gt; Bluetooth &gt; Pilih Printer Anda.</div>
            </div>
            <div class="row text-sm" style="align-items: flex-start; gap: 10px;">
              <span class="badge badge-primary" style="border-radius: 50%; width: 22px; height: 22px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; padding: 0;">4</span>
              <div><strong>Tekan Uji Cetak RawBT</strong> — jika kertas keluar, printer siap dipakai kasir!</div>
            </div>
          </div>
        </div>
        ` : ''}
      </div>
    `,
    footer: `
      <div class="row-between" style="width: 100%;">
        <button type="button" class="btn btn-ghost btn-sm" id="btn-modal-ke-pengaturan" style="display: inline-flex; align-items: center; gap: 6px;">
          ${ICONS.settings}
          <span>Pengaturan Nota &amp; Kertas</span>
        </button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-modal-tutup-koneksi">
          Selesai / Tutup
        </button>
      </div>
    `
  });

  const segarkanBridgeStatus = async () => {
    const badge = modal.el.querySelector('#badge-status-usb-bridge');
    const selPrn = modal.el.querySelector('#sel-usb-printer-name');
    if (!badge) return;
    badge.className = 'badge badge-neutral';
    badge.textContent = 'Mengecek Bridge...';
    const st = await cekStatusUsbBridge();
    if (st.aktif) {
      try { localStorage.setItem('pos_usb_bridge_aktif', '1'); } catch (_) {}
      badge.className = 'badge badge-success badge-dot';
      badge.textContent = `Bridge Aktif (${st.printers.length} Printer)`;
      if (selPrn) {
        const curName = cal.usbPrinterName || '';
        const opsi = [`<option value="">(Default: ${escapeHtml(st.default_printer || 'Otomatis')})</option>`];
        st.printers.forEach((pName) => {
          opsi.push(`<option value="${escapeHtml(pName)}" ${curName === pName ? 'selected' : ''}>${escapeHtml(pName)}</option>`);
        });
        selPrn.innerHTML = opsi.join('');
      }
    } else {
      try { localStorage.removeItem('pos_usb_bridge_aktif'); } catch (_) {}
      badge.className = 'badge badge-warning badge-dot';
      badge.textContent = 'Bridge Belum Aktif';
    }
  };

  if (!isAndroid) {
    const selMode = modal.el.querySelector('#sel-usb-mode');
    const wrapPrn = modal.el.querySelector('#wrap-usb-bridge-printer');
    const syncModeUi = () => {
      if (wrapPrn) wrapPrn.style.display = (selMode?.value || 'bridge') === 'bridge' ? '' : 'none';
    };
    syncModeUi();
    let bridgePernahAktif = false;
    try { bridgePernahAktif = localStorage.getItem('pos_usb_bridge_aktif') === '1'; } catch (_) {}
    if ((selMode?.value || cal.usbMode || 'bridge') === 'bridge' && bridgePernahAktif) {
      segarkanBridgeStatus();
    }
    selMode?.addEventListener('change', () => {
      cal = simpanKalibrasiThermal({ usbMode: selMode.value });
      syncModeUi();
    });
    modal.el.querySelector('#sel-usb-printer-name')?.addEventListener('change', (e) => {
      cal = simpanKalibrasiThermal({ usbPrinterName: e.target.value });
      showToast(`Printer USB dipilih: ${e.target.value || 'Default Windows'}`, 'success', 2000);
    });
    modal.el.querySelector('#chk-usb-buka-laci')?.addEventListener('change', (e) => {
      cal = simpanKalibrasiThermal({ bukaLaciOtomatis: Boolean(e.target.checked) });
    });
    modal.el.querySelector('#btn-refresh-usb-bridge')?.addEventListener('click', segarkanBridgeStatus);
    modal.el.querySelector('#btn-modal-test-usb-direct')?.addEventListener('click', () => {
      cetakUjiStruk('usb_direct', ukuranKertas);
    });
    modal.el.querySelector('#btn-modal-test-laci')?.addEventListener('click', () => {
      bukaLaciKasirUsb();
    });
  }

  modal.el.querySelectorAll('[data-paper-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ukuranKertas = btn.getAttribute('data-paper-size') === '80' ? '80' : '58';
      modal.el.querySelectorAll('[data-paper-size]').forEach((b) => {
        b.className = `btn btn-xs ${b === btn ? 'btn-primary' : 'btn-secondary'}`;
      });
      const lbl = modal.el.querySelector('#lbl-btn-test-rawbt');
      if (lbl) lbl.textContent = `Uji Cetak RawBT (${ukuranKertas}mm)`;
      const lblUsb = modal.el.querySelector('#lbl-btn-test-usb');
      if (lblUsb) lblUsb.textContent = `Uji Cetak Direct POS USB (${ukuranKertas}mm)`;
    });
  });

  // Event Pengaturan Logo Cetak (Struk Thermal & Dokumen A4/A5/Katalog)
  const chkLogoTh = modal.el.querySelector('#chk-prn-logo-thermal');
  const chkLogoDok = modal.el.querySelector('#chk-prn-logo-dokumen');
  const selLogoUk = modal.el.querySelector('#sel-prn-logo-ukuran');
  const selLogoKt = modal.el.querySelector('#sel-prn-logo-kontras');

  chkLogoTh?.addEventListener('change', () => {
    cal = simpanPengaturanLogoCetak({ cetakLogoThermal: Boolean(chkLogoTh.checked) });
    if (selLogoUk) selLogoUk.disabled = !cal.cetakLogoThermal;
    if (selLogoKt) selLogoKt.disabled = !cal.cetakLogoThermal;
    showToast(cal.cetakLogoThermal ? 'Logo pada Struk Thermal diaktifkan.' : 'Logo pada Struk Thermal dinonaktifkan.', 'info', 2000);
  });

  chkLogoDok?.addEventListener('change', () => {
    cal = simpanPengaturanLogoCetak({ cetakLogoDokumen: Boolean(chkLogoDok.checked) });
    showToast(cal.cetakLogoDokumen ? 'Logo pada Faktur, Katalog & Dokumen A4/A5 diaktifkan.' : 'Logo pada Faktur, Katalog & Dokumen A4/A5 dinonaktifkan.', 'info', 2000);
  });

  selLogoUk?.addEventListener('change', () => {
    cal = simpanPengaturanLogoCetak({ logoUkuran: selLogoUk.value });
  });

  selLogoKt?.addEventListener('change', () => {
    cal = simpanPengaturanLogoCetak({ logoKontras: Number(selLogoKt.value) || 160 });
  });

  modal.el.querySelector('#btn-modal-unggah-logo')?.addEventListener('click', () => {
    modal.close();
    if (typeof window.__posNavigate === 'function') window.__posNavigate('#/pengaturan');
    else window.location.hash = '#/pengaturan';
  });

  modal.el.querySelector('#btn-modal-open-rawbt')?.addEventListener('click', () => {
    bukaAplikasiRawBT();
  });

  modal.el.querySelector('#btn-modal-open-bt-settings')?.addEventListener('click', () => {
    bukaPengaturanBluetoothHP();
  });

  modal.el.querySelector('#btn-modal-install-rawbt-top')?.addEventListener('click', () => {
    pasangAplikasiRawBT();
  });

  modal.el.querySelector('#btn-modal-download-rawbt')?.addEventListener('click', () => {
    pasangAplikasiRawBT();
  });

  modal.el.querySelector('#btn-modal-test-rawbt')?.addEventListener('click', () => {
    cetakUjiStruk('rawbt', ukuranKertas);
  });

  modal.el.querySelector('#btn-modal-test-ble')?.addEventListener('click', () => {
    cetakUjiStruk('bluetooth', ukuranKertas);
  });

  modal.el.querySelector('#btn-modal-test-browser')?.addEventListener('click', () => {
    cetakUjiStruk('browser', ukuranKertas);
  });

  modal.el.querySelector('#btn-modal-ke-pengaturan')?.addEventListener('click', () => {
    modal.close();
    if (typeof window.__posNavigate === 'function') {
      window.__posNavigate('#/pengaturan');
    } else {
      window.location.hash = '#/pengaturan';
    }
  });

  modal.el.querySelector('#btn-modal-tutup-koneksi')?.addEventListener('click', () => {
    modal.close();
  });
}

/**
 * 3. Cetak Struk via Browser (Thermal Preview Modal + window.print)
 * Bekerja di semua perangkat termasuk iPhone, desktop, dan tablet tanpa printer thermal fisik
 * @param {Object} dataStruk
 * @param {'58'|'80'} [ukuran='58']
 */
export function cetakBrowser(dataStruk, ukuran = '58') {
  const htmlBody = buatHtmlThermalPenjualan(dataStruk);
  bukaModalPratinjauThermalWeb({
    judulModal: `Pratinjau Cetak Thermal — ${dataStruk.penjualan?.no_nota || 'Nota'}`,
    judulDokumen: `Cetak Nota ${dataStruk.penjualan?.no_nota || ''}`,
    bodyHtml: htmlBody,
    ukuranAwal: ukuran,
    ambilTeksEscPos: (uk) => susunTeksStruk(dataStruk, uk)
  });
}

/**
 * 4. Buat URL WhatsApp untuk kirim struk digital ke pelanggan
 * @param {Object} dataStruk
 * @param {string} [nomorHp='']
 * @returns {string}
 */
export function buatTautanWhatsApp(dataStruk, nomorHp = '') {
  const pj = dataStruk.penjualan || {};
  const namaFallback = store.getNamaToko ? store.getNamaToko() : 'TOKO';
  const toko = dataStruk.toko || store.get('toko') || { nama: namaFallback };
  const items = dataStruk.items || [];

  let pesan = `*STRUK PENJUALAN - ${(toko.nama || namaFallback).toUpperCase()}*\n`;
  pesan += `No. Nota: *${pj.no_nota || '-'}*\n`;
  pesan += `Tanggal : ${formatTanggal(pj.tanggal, true)}\n`;
  pesan += `--------------------------------\n`;

  const adaCampuranKirim = pj.pengiriman === 'dikirim' && items.some((it) => Number(it.qty_dibawa || 0) > 0);
  items.forEach((it) => {
    let ketWa = '';
    if (adaCampuranKirim && it.qty_dibawa !== undefined) {
      const qTot = Number(it.qty || 0);
      const qBawa = Math.min(qTot, Math.max(0, Number(it.qty_dibawa)));
      const qSisa = Math.round(Math.max(0, qTot - qBawa) * 1000) / 1000;
      if (qSisa <= 0) ketWa = ' _[Sudah Dibawa]_';
      else if (qBawa <= 0) ketWa = ' _[Dikirim Toko]_';
      else ketWa = ` _[Dibawa: ${formatQty(qBawa)}, Kirim: ${formatQty(qSisa)}]_`;
    }
    pesan += `• ${it.nama} (${formatQty(it.qty)} ${it.satuan})${ketWa}\n`;
    pesan += `  ${formatRupiah(it.subtotal)}\n`;
  });

  pesan += `--------------------------------\n`;
  if (Number(pj.diskon || 0) > 0) pesan += `Diskon: -${formatRupiah(pj.diskon)}\n`;
  if (Number(pj.pajak || 0) > 0) pesan += `PPN: ${formatRupiah(pj.pajak)}\n`;
  if (Number(pj.ongkir || 0) > 0) pesan += `Ongkos Kirim: ${formatRupiah(pj.ongkir)}\n`;
  if (Number(pj.pembulatan || 0) !== 0) pesan += `Pembulatan: ${formatRupiah(pj.pembulatan)}\n`;
  const metodeBayarWaRaw = String(pj.metode_bayar || '').trim().toLowerCase();
  const byrArrWa = Array.isArray(dataStruk.pembayaran) ? dataStruk.pembayaran.filter((b) => Number(b.jumlah || 0) > 0) : [];
  const metodeUnikWa = Array.from(new Set(byrArrWa.map((b) => String(b.metode || 'tunai').toLowerCase())));
  const metodeBayarWa = metodeBayarWaRaw || (metodeUnikWa.length > 1 ? 'kombinasi' : (metodeUnikWa[0] || 'tunai'));
  const ringBayarWa = hitungRingkasanBayarDokumen(dataStruk);
  const pelWa = dataStruk.pelanggan || null;
  pesan += `*TOTAL : ${formatRupiah(pj.total)}*\n`;
  if (ringBayarWa.totalRetur > 0) {
    pesan += `Retur Disetujui : -${formatRupiah(ringBayarWa.totalRetur)}\n`;
    pesan += `*TOTAL BERSIH : ${formatRupiah(ringBayarWa.totalBersih)}*\n`;
  }
  pesan += `Metode : ${metodeBayarWa === 'deposit' ? 'SALDO TITIPAN' : metodeBayarWa.toUpperCase()}\n`;
  pesan += `Status : ${ringBayarWa.statusRetur === 'penuh' ? 'DIRETUR PENUH' : String(pj.status_bayar || 'lunas').toUpperCase()}\n`;
  if (ringBayarWa.bayarRiil > 0 && ringBayarWa.sisaTagihan > 0) {
    pesan += `Sudah Dibayar : ${formatRupiah(ringBayarWa.bayarRiil)}\n`;
    pesan += `*Sisa Tagihan : ${formatRupiah(ringBayarWa.sisaTagihan)}*\n`;
  }
  if (ringBayarWa.pakaiDeposit && pelWa && pelWa.saldo_deposit !== undefined) {
    pesan += `Sisa Saldo Titipan : ${formatRupiah(pelWa.saldo_deposit)}\n`;
  }
  pesan += `\n${bersihkanFooterWhiteLabel(toko.nota_footer, 'Terima kasih atas kunjungan Anda.')}`;
  const wmWa = ambilWatermarkBasicThermal();
  if (wmWa) pesan += `\n_${wmWa}_`;

  // Bersihkan format nomor HP (ganti 08... jadi 628...)
  let hpBersih = String(nomorHp || '').replace(/[^0-9]/g, '');
  if (hpBersih.startsWith('0')) {
    hpBersih = '62' + hpBersih.substring(1);
  }

  const encoded = encodeURIComponent(pesan);
  return hpBersih ? `https://wa.me/${hpBersih}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

/**
 * Buka dialog modal pilihan cetak struk penjualan (RawBT, Web Bluetooth, Browser, WA)
 * @param {Object} dataStruk { penjualan, items, pembayaran, pelanggan, kasir, toko }
 * @param {Object} [options={}] { isNewTransaction: boolean, onNewTransaction: Function }
 */
export function bukaModalPilihanCetakPenjualan(dataStruk, options = {}) {
  const cfg = store.get('pengaturan') || {};
  const tokoData = store.get('toko') || {};
  const namaFallback = store.getNamaToko ? store.getNamaToko() : 'TOKO';

  dataStruk.toko = dataStruk.toko || {
    nama: cfg.toko_nama || tokoData.nama || namaFallback,
    alamat: cfg.toko_alamat || tokoData.alamat || '',
    hp: cfg.toko_hp || tokoData.hp || '',
    nota_footer: cfg.nota_footer || tokoData.nota_footer || ''
  };

  const ukuran = cfg.printer_ukuran || '58';
  const jalurUtama = cfg.printer_jalur || 'rawbt';
  const isRawBtUtama = jalurUtama === 'rawbt' || jalurUtama === 'otomatis';

  const pj = dataStruk.penjualan || {};
  const pel = dataStruk.pelanggan || null;
  const items = dataStruk.items || [];
  const kembalian = Number(pj.kembalian || 0);

  const modal = showModal({
    title: options.isNewTransaction ? 'Transaksi Berhasil!' : 'Cetak Struk Penjualan',
    size: 'sm',
    body: `
      <div class="stack" style="gap: var(--sp-3); text-align: center;">
        <div style="display: flex; justify-content: center; align-items: center; color: ${options.isNewTransaction ? 'var(--success)' : 'var(--primary)'};">
          <div style="width: 44px; height: 44px;">
            ${options.isNewTransaction ? ICONS.checkCircle : ICONS.printer}
          </div>
        </div>
        <div>
          <div class="text-xs text-muted">NOMOR NOTA PENJUALAN</div>
          <div class="fw-bold mono text-lg">${escapeHtml(pj.no_nota || '-')}</div>
          <div class="text-sm text-muted" style="margin-top: 4px;">
            Pelanggan: <strong>${escapeHtml(pel ? pel.nama : (pj.pelanggan_nama || 'Pelanggan Umum'))}</strong>
          </div>
          <div class="text-sm fw-bold text-primary" style="margin-top: 2px;">
            Total: ${formatRupiah(pj.total)} (${String(pj.status_bayar || 'lunas').toUpperCase()})
          </div>
          ${options.isNewTransaction && kembalian > 0 ? `
            <div class="badge badge-success text-sm" style="margin-top: 6px;">
              Kembalian: ${formatRupiah(kembalian)}
            </div>
          ` : ''}
        </div>

        <div class="divider"></div>

        <div class="stack" style="gap: var(--sp-2);">
          <div class="row-between">
            <span class="fw-bold text-xs text-muted">PILIHAN CETAK STRUK:</span>
            <button type="button" class="btn btn-ghost btn-xs text-primary" id="btn-panduan-printer-modal-jual" style="padding: 2px 6px; display: inline-flex; align-items: center; gap: 4px;">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
              <span>Atur Printer</span>
            </button>
          </div>
          <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
            ${!adalahPerangkatAndroid() ? `
              <button type="button" class="btn btn-primary btn-sm" id="btn-print-jual-usb-direct" style="width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
                ${ICONS.zap}
                <span>Direct POS USB / ESC-POS (${ukuran}mm)</span>
              </button>
            ` : `
              <button type="button" class="btn ${isRawBtUtama ? 'btn-primary' : 'btn-secondary'} btn-sm grow" id="btn-print-jual-rawbt" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
                ${ICONS.smartphone}
                <span>RawBT Android (${ukuran}mm)</span>
              </button>
            `}
            <button type="button" class="btn btn-secondary btn-sm grow" id="btn-print-jual-bt" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.bluetooth}
              <span>Bluetooth Direct</span>
            </button>
          </div>
          <div class="row" style="gap: var(--sp-2);">
            <button type="button" class="btn btn-secondary btn-sm grow" id="btn-print-jual-browser" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.printer}
              <span>Thermal Browser</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm grow" id="btn-share-jual-wa" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.messageCircle}
              <span>WhatsApp</span>
            </button>
          </div>
          <div class="divider" style="margin: 2px 0;"></div>
          <div class="fw-bold text-xs text-muted" style="text-align: left;">DOKUMEN PROYEK & PENGIRIMAN:</div>
          <div class="row" style="gap: var(--sp-2);">
            <button type="button" class="btn btn-secondary btn-sm grow" id="btn-print-jual-faktur-a5" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.clipboard}
              <span>Faktur Besar (A5)</span>
            </button>
            <button type="button" class="btn ${pj.pengiriman === 'dikirim' ? 'btn-primary' : 'btn-secondary'} btn-sm grow" id="btn-print-jual-surat-jalan" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.truck}
              <span>Surat Jalan</span>
            </button>
          </div>
        </div>
      </div>
    `,
    footer: `
      <div class="row" style="width: 100%; justify-content: ${options.isNewTransaction ? 'space-between' : 'flex-end'};">
        ${options.isNewTransaction ? `
          <button type="button" class="btn btn-secondary btn-sm" id="btn-tutup-modal-cetak-jual">Tutup</button>
          <button type="button" class="btn btn-primary btn-sm fw-semibold" id="btn-transaksi-baru-modal">
            Transaksi Baru
          </button>
        ` : `
          <button type="button" class="btn btn-secondary btn-sm" id="btn-tutup-modal-cetak-jual">Tutup</button>
        `}
      </div>
    `
  });

  modal.el.querySelector('#btn-print-jual-usb-direct')?.addEventListener('click', () => {
    cetakUsbDirect(dataStruk, ukuran);
  });

  modal.el.querySelector('#btn-print-jual-rawbt')?.addEventListener('click', () => {
    cetakRawBT(dataStruk, ukuran);
  });

  modal.el.querySelector('#btn-print-jual-bt')?.addEventListener('click', () => {
    cetakBluetooth(dataStruk, ukuran);
  });

  modal.el.querySelector('#btn-print-jual-browser')?.addEventListener('click', () => {
    cetakBrowser(dataStruk, ukuran);
  });

  modal.el.querySelector('#btn-panduan-printer-modal-jual')?.addEventListener('click', () => {
    tampilkanModalKoneksiPrinter();
  });

  modal.el.querySelector('#btn-share-jual-wa')?.addEventListener('click', () => {
    const noHp = pel ? pel.hp : (dataStruk.pelanggan_hp || '');
    const urlWa = buatTautanWhatsApp(dataStruk, noHp);
    bukaTautanEksternal(urlWa);
  });

  modal.el.querySelector('#btn-print-jual-faktur-a5')?.addEventListener('click', () => {
    cetakFakturA5(dataStruk);
  });

  modal.el.querySelector('#btn-print-jual-surat-jalan')?.addEventListener('click', () => {
    bukaModalCetakSuratJalan(dataStruk);
  });

  modal.el.querySelector('#btn-tutup-modal-cetak-jual')?.addEventListener('click', () => {
    modal.close();
  });

  if (options.isNewTransaction) {
    modal.el.querySelector('#btn-transaksi-baru-modal')?.addEventListener('click', () => {
      modal.close();
      if (typeof options.onNewTransaction === 'function') {
        options.onNewTransaction();
      }
    });
  }
}

/* ========================================================================== */
/* MODUL CETAK STRUK PEMBELIAN & BARANG MASUK KE SUPPLIER                     */
/* ========================================================================== */

/**
 * Susun teks nota pembelian / barang masuk (Thermal 58mm & 80mm)
 * @param {Object} data  { pembelian, items, supplier, hutang, toko, petugas }
 * @param {'58'|'80'} [ukuran='58']
 * @returns {string}
 */
export function susunTeksStrukPembelian(data, ukuran = '58') {
  const lebar = LEBAR_KERTAS[ukuran] || 32;
  const pb = data.pembelian || {};
  const items = data.items || [];
  const sup = data.supplier || { nama: 'Supplier Umum' };
  const hutang = data.hutang || null;
  const namaFallback = store.getNamaToko ? store.getNamaToko() : 'TOKO';
  const cfg = store.get('pengaturan') || {};
  const toko = data.toko || store.get('toko') || {
    nama: namaFallback,
    alamat: cfg.toko_alamat || '',
    hp: cfg.toko_hp || '',
    nota_footer: cfg.nota_footer || ''
  };
  const petugas = data.petugas || store.get('user') || { nama: 'Petugas' };

  const baris = [];

  // Header Toko
  baris.push(formatTengah((toko.nama || namaFallback).toUpperCase(), lebar));
  if (toko.alamat) {
    const alamatPecah = toko.alamat.split('\n');
    alamatPecah.forEach((al) => baris.push(formatTengah(al, lebar)));
  }
  if (toko.hp) {
    baris.push(formatTengah('Telp/WA: ' + toko.hp, lebar));
  }
  baris.push(buatGaris(lebar, '='));
  baris.push(formatTengah('FAKTUR PEMBELIAN / BARANG MASUK', lebar));
  baris.push(buatGaris(lebar, '-'));

  // Metadata Faktur
  baris.push(formatDuaKolom('No. Faktur : ' + (pb.no_faktur || '-'), '', lebar));
  baris.push(formatDuaKolom('Tanggal    : ' + formatTanggal(pb.tanggal, true), '', lebar));
  baris.push(formatDuaKolom('Supplier   : ' + (sup.nama || '-'), '', lebar));
  if (pb.no_faktur_supplier) {
    baris.push(formatDuaKolom('Ref Asli   : ' + pb.no_faktur_supplier, '', lebar));
  }
  baris.push(formatDuaKolom('Petugas    : ' + (petugas.nama || 'Petugas'), '', lebar));

  baris.push(buatGaris(lebar, '-'));

  // Daftar Barang Masuk
  items.forEach((it) => {
    let namaBarang = it.nama || 'Barang';
    if (it.satuan) namaBarang += ` (${it.satuan})`;
    baris.push(namaBarang);

    const hargaSatuan = formatRupiah(it.harga_beli, false);
    const qtyStr = `${formatQty(it.qty)} x ${hargaSatuan}`;
    const subtotalStr = formatRupiah(it.subtotal);
    baris.push(formatDuaKolom('  ' + qtyStr, subtotalStr, lebar));

    if (Number(it.diskon_persen) > 0 || Number(it.diskon_item) > 0) {
      const diskonKet = Number(it.diskon_persen) > 0 ? `(Disk ${formatQty(it.diskon_persen)}%)` : `(Potongan)`;
      const diskonRp = Number(it.diskon_item) || Math.round(Number(it.qty || 0) * Number(it.harga_beli || 0) * (Number(it.diskon_persen) / 100));
      baris.push(formatDuaKolom('  ' + diskonKet, '-' + formatRupiah(diskonRp), lebar));
    }
  });

  baris.push(buatGaris(lebar, '-'));

  // Ringkasan Keuangan
  baris.push(formatDuaKolom('Subtotal Kotor', formatRupiah(pb.subtotal), lebar));

  if (Number(pb.diskon_item) > 0) {
    baris.push(formatDuaKolom('Diskon Supplier', '-' + formatRupiah(pb.diskon_item), lebar));
  }
  if (Number(pb.diskon) > 0) {
    baris.push(formatDuaKolom('Diskon Faktur', '-' + formatRupiah(pb.diskon), lebar));
  }
  if (Number(pb.ongkir) > 0) {
    baris.push(formatDuaKolom(pb.biaya_masuk_hutang === false ? 'Ongkir (Terpisah)' : 'Ongkos Kirim', formatRupiah(pb.ongkir), lebar));
  }
  if (Number(pb.biaya_bongkar) > 0) {
    baris.push(formatDuaKolom(pb.biaya_masuk_hutang === false ? 'Bongkar (Terpisah)' : 'Biaya Bongkar', formatRupiah(pb.biaya_bongkar), lebar));
  }

  baris.push(buatGaris(lebar, '='));
  baris.push(formatDuaKolom('TOTAL TAGIHAN', formatRupiah(pb.total), lebar));
  baris.push(buatGaris(lebar, '-'));

  baris.push(formatDuaKolom('Dibayar', formatRupiah(pb.bayar || 0), lebar));
  const statusStr = String(pb.status_bayar || 'lunas').toUpperCase();
  baris.push(formatDuaKolom('Status Bayar', statusStr, lebar));

  const sisaHutang = hutang ? hutang.sisa : Math.max(0, Number(pb.total || 0) - Number(pb.bayar || 0));
  if (sisaHutang > 0) {
    baris.push(formatDuaKolom('Sisa Hutang', formatRupiah(sisaHutang), lebar));
    const jatuhTempoTgl = pb.jatuh_tempo || (hutang ? hutang.jatuh_tempo : '');
    if (jatuhTempoTgl) {
      baris.push(formatDuaKolom('Jatuh Tempo', formatTanggal(jatuhTempoTgl), lebar));
    }
  }

  if (pb.catatan) {
    baris.push(buatGaris(lebar, '-'));
    baris.push('Catatan: ' + pb.catatan.substring(0, lebar * 2));
  }

  baris.push(buatGaris(lebar, '='));
  baris.push(formatTengah('Bukti Sah Verifikasi Stok Masuk', lebar));
  baris.push(formatTengah('Terima kasih atas kerja samanya', lebar));

  baris.push('');
  baris.push('');

  return baris.join('\n');
}

/**
 * Cetak struk pembelian via RawBT Android
 * @param {Object} dataPembelian
 * @param {'58'|'80'} [ukuran='58']
 * @returns {boolean}
 */
export async function cetakRawBTPembelian(dataPembelian, ukuran = '58') {
  if (!adalahPerangkatAndroid()) {
    showToast('RawBT khusus Android. Dialihkan ke dialog Cetak Browser komputer...', 'info', 3000);
    return cetakBrowserPembelian(dataPembelian, ukuran);
  }

  const teksStruk = susunTeksStrukPembelian(dataPembelian, ukuran);
  const escposBytes = await teksKeEscPosDenganLogo(teksStruk, { ukuran });
  return kirimEscPosKeRawBT(escposBytes, 'faktur pembelian');
}

/**
 * Cetak struk pembelian via Web Bluetooth BLE
 * @param {Object} dataPembelian
 * @param {'58'|'80'} [ukuran='58']
 * @returns {Promise<boolean>}
 */
export async function cetakBluetoothPembelian(dataPembelian, ukuran = '58') {
  const teksStruk = susunTeksStrukPembelian(dataPembelian, ukuran);
  const escposBytes = await teksKeEscPosDenganLogo(teksStruk, { ukuran });
  return await kirimBytesKeBluetooth(escposBytes);
}

/**
 * Cetak struk pembelian via dialog cetak browser / preview modal
 * @param {Object} dataPembelian
 * @param {'58'|'80'} [ukuran='58']
 */
export function cetakBrowserPembelian(dataPembelian, ukuran = '58') {
  const pb = dataPembelian.pembelian || {};
  const htmlBody = buatHtmlThermalPembelian(dataPembelian);
  bukaModalPratinjauThermalWeb({
    judulModal: `Pratinjau Faktur Pembelian — ${pb.no_faktur || ''}`,
    judulDokumen: `Faktur Pembelian ${pb.no_faktur || ''}`,
    bodyHtml: htmlBody,
    ukuranAwal: ukuran,
    ambilTeksEscPos: (uk) => susunTeksStrukPembelian(dataPembelian, uk)
  });
}

/**
 * Buka dialog modal pilihan cetak faktur pembelian (RawBT, Web Bluetooth, Browser, WA)
 * @param {Object} dataPembelian { pembelian, items, supplier, hutang }
 */
export function bukaModalPilihanCetakPembelian(dataPembelian) {
  const cfg = store.get('pengaturan') || {};
  const ukuran = cfg.printer_ukuran || '58';
  const jalurUtama = cfg.printer_jalur || 'rawbt';
  const isRawBtUtama = jalurUtama === 'rawbt' || jalurUtama === 'otomatis';

  const pb = dataPembelian.pembelian || {};
  const sup = dataPembelian.supplier || {};

  const modal = showModal({
    title: 'Cetak Faktur Pembelian',
    size: 'sm',
    body: `
      <div class="stack" style="gap: var(--sp-3); text-align: center;">
        <div style="display: flex; justify-content: center; align-items: center; color: var(--primary);">
          <div style="width: 44px; height: 44px;">
            ${ICONS.printer}
          </div>
        </div>
        <div>
          <div class="text-xs text-muted">FAKTUR PEMBELIAN / BARANG MASUK</div>
          <div class="fw-bold mono text-lg">${escapeHtml(pb.no_faktur || '-')}</div>
          <div class="text-sm text-muted" style="margin-top: 4px;">
            Supplier: <strong>${escapeHtml(sup.nama || '-')}</strong>
          </div>
          <div class="text-sm fw-bold text-primary" style="margin-top: 2px;">
            Total: ${formatRupiah(pb.total)} (${String(pb.status_bayar || 'lunas').toUpperCase()})
          </div>
        </div>

        <div class="divider"></div>

        <div class="stack" style="gap: var(--sp-2);">
          <div class="row-between">
            <span class="fw-bold text-xs text-muted">PILIHAN JALUR CETAK:</span>
            <button type="button" class="btn btn-ghost btn-xs text-primary" id="btn-panduan-printer-modal-beli" style="padding: 2px 6px; display: inline-flex; align-items: center; gap: 4px;">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
              <span>Atur Printer</span>
            </button>
          </div>
          <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
            ${!adalahPerangkatAndroid() ? `
              <button type="button" class="btn btn-primary btn-sm" id="btn-print-beli-usb-direct" style="width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
                ${ICONS.zap}
                <span>Direct POS USB / ESC-POS (${ukuran}mm)</span>
              </button>
            ` : `
              <button type="button" class="btn ${isRawBtUtama ? 'btn-primary' : 'btn-secondary'} btn-sm grow" id="btn-print-beli-rawbt" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
                ${ICONS.smartphone}
                <span>RawBT Android (${ukuran}mm)</span>
              </button>
            `}
            <button type="button" class="btn btn-secondary btn-sm grow" id="btn-print-beli-bt" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.bluetooth}
              <span>Bluetooth Direct</span>
            </button>
          </div>
          <div class="row" style="gap: var(--sp-2);">
            <button type="button" class="btn btn-secondary btn-sm grow" id="btn-print-beli-browser" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.printer}
              <span>Cetak / Browser</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm grow" id="btn-share-beli-wa" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.messageCircle}
              <span>WhatsApp</span>
            </button>
          </div>
        </div>
      </div>
    `,
    footer: `
      <div class="row" style="width: 100%; justify-content: flex-end;">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-tutup-modal-cetak-beli">Tutup</button>
      </div>
    `
  });

  modal.el.querySelector('#btn-print-beli-usb-direct')?.addEventListener('click', () => {
    cetakUsbDirectPembelian(dataPembelian, ukuran);
  });

  modal.el.querySelector('#btn-print-beli-rawbt')?.addEventListener('click', () => {
    cetakRawBTPembelian(dataPembelian, ukuran);
  });

  modal.el.querySelector('#btn-print-beli-bt')?.addEventListener('click', () => {
    cetakBluetoothPembelian(dataPembelian, ukuran);
  });

  modal.el.querySelector('#btn-print-beli-browser')?.addEventListener('click', () => {
    cetakBrowserPembelian(dataPembelian, ukuran);
  });

  modal.el.querySelector('#btn-panduan-printer-modal-beli')?.addEventListener('click', () => {
    tampilkanModalKoneksiPrinter();
  });

  modal.el.querySelector('#btn-share-beli-wa')?.addEventListener('click', () => {
    const noHp = sup.hp || '';
    const urlWa = buatTautanWhatsAppPembelian(dataPembelian, noHp);
    bukaTautanEksternal(urlWa);
  });

  modal.el.querySelector('#btn-tutup-modal-cetak-beli')?.addEventListener('click', () => {
    modal.close();
  });
}

/**
 * Buat URL WhatsApp untuk kirim konfirmasi penerimaan barang/faktur pembelian ke supplier
 * @param {Object} dataPembelian
 * @param {string} [nomorHp='']
 * @returns {string}
 */
export function buatTautanWhatsAppPembelian(dataPembelian, nomorHp = '') {
  const pb = dataPembelian.pembelian || {};
  const sup = dataPembelian.supplier || {};
  const items = dataPembelian.items || [];
  const namaFallback = store.getNamaToko ? store.getNamaToko() : 'TOKO';
  const toko = dataPembelian.toko || store.get('toko') || { nama: namaFallback };

  let pesan = `*BUKTI PEMBELIAN & PENERIMAAN BARANG*\n`;
  pesan += `Toko: *${(toko.nama || namaFallback).toUpperCase()}*\n`;
  pesan += `No. Faktur: *${pb.no_faktur || '-'}*\n`;
  if (pb.no_faktur_supplier) pesan += `Ref Asli  : ${pb.no_faktur_supplier}\n`;
  pesan += `Tanggal   : ${formatTanggal(pb.tanggal, true)}\n`;
  pesan += `Supplier  : ${sup.nama || '-'}\n`;
  pesan += `--------------------------------\n`;

  items.forEach((it) => {
    pesan += `• ${it.nama} (${formatQty(it.qty)} ${it.satuan})\n`;
    pesan += `  @ ${formatRupiah(it.harga_beli)}`;
    if (Number(it.diskon_persen) > 0) pesan += ` (Disk ${formatQty(it.diskon_persen)}%)`;
    pesan += ` = ${formatRupiah(it.subtotal)}\n`;
  });

  pesan += `--------------------------------\n`;
  if (Number(pb.diskon_item) > 0) pesan += `Diskon Supplier: -${formatRupiah(pb.diskon_item)}\n`;
  if (Number(pb.diskon) > 0) pesan += `Diskon Faktur  : -${formatRupiah(pb.diskon)}\n`;
  if (Number(pb.ongkir) > 0) pesan += `Ongkos Kirim   : ${formatRupiah(pb.ongkir)}${pb.biaya_masuk_hutang === false ? ' (Bayar Terpisah → HPP)' : ''}\n`;
  if (Number(pb.biaya_bongkar) > 0) pesan += `Biaya Bongkar  : ${formatRupiah(pb.biaya_bongkar)}${pb.biaya_masuk_hutang === false ? ' (Bayar Terpisah → HPP)' : ''}\n`;
  pesan += `*TOTAL TAGIHAN : ${formatRupiah(pb.total)}*\n`;
  pesan += `Dibayar       : ${formatRupiah(pb.bayar || 0)}\n`;
  pesan += `Status Bayar  : ${String(pb.status_bayar || 'lunas').toUpperCase()}\n`;

  const sisa = Number(pb.total || 0) - Number(pb.bayar || 0);
  if (sisa > 0) {
    pesan += `Sisa Hutang   : ${formatRupiah(sisa)}\n`;
    if (pb.jatuh_tempo) pesan += `Jatuh Tempo   : ${formatTanggal(pb.jatuh_tempo)}\n`;
  }

  let hpBersih = String(nomorHp || '').replace(/[^0-9]/g, '');
  if (hpBersih.startsWith('0')) {
    hpBersih = '62' + hpBersih.substring(1);
  }

  const encoded = encodeURIComponent(pesan);
  return hpBersih ? `https://wa.me/${hpBersih}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

/* ========================================================================== */
/* MODUL CETAK REKAPITULASI SHIFT KASIR (X-REPORT)                            */
/* ========================================================================== */

/**
 * Susun teks struk rekapitulasi kas shift kasir / X-Report (Thermal 58mm & 80mm)
 * @param {Object} data  { toko, kasir, tanggal, modal_awal, total_transaksi, total_penjualan, total_tunai, total_transfer, total_tempo, total_laci }
 * @param {'58'|'80'} [ukuran='58']
 * @returns {string}
 */
export function susunTeksXReport(data, ukuran = '58') {
  const lebar = LEBAR_KERTAS[ukuran] || 32;
  const namaFallback = store.getNamaToko ? store.getNamaToko() : 'TOKO';
  const toko = data.toko || store.get('toko') || {
    nama: namaFallback,
    alamat: store.get('pengaturan')?.toko_alamat || '',
    hp: store.get('pengaturan')?.toko_hp || ''
  };
  const kasir = data.kasir || { nama: data.kasir_nama || 'Kasir' };
  const isZReport = data.status === 'ditutup' || data.tipe_laporan === 'Z-REPORT';
  const modalAwal = Number(data.modal_awal || 0);
  const totalTransaksi = Number(data.total_transaksi || 0);
  const totalTunai = Number(data.total_tunai || 0);
  const totalTransfer = Number(data.total_transfer || 0);
  const totalTempo = Number(data.total_tempo || 0);
  const totalDepositPakai = Number(data.total_deposit_pakai || 0);
  const totalPenjualan = Number(data.total_penjualan || 0);
  const totalPiutangTunai = Number(data.total_piutang_tunai || 0);
  const totalDepositTunai = Number(data.total_deposit_tunai || 0);
  const totalTarikDepositTunai = Number(data.total_tarik_deposit_tunai || 0);
  const totalRefundTunai = Number(data.total_refund_tunai || 0);
  const totalBiayaKasir = Number(data.total_biaya_kasir || 0);
  const totalKasbonMasuk = Number(data.total_kasbon_masuk || 0);
  const totalKasbonKeluar = Number(data.total_kasbon_keluar || 0);
  const kasSistem = Number(data.kas_sistem !== undefined ? data.kas_sistem : (data.total_laci !== undefined ? data.total_laci : Math.max(0, modalAwal + totalTunai + totalPiutangTunai + totalDepositTunai + totalKasbonMasuk - totalBiayaKasir - totalRefundTunai - totalTarikDepositTunai - totalKasbonKeluar)));
  const kasFisik = Number(data.kas_fisik || 0);
  const selisih = Number(data.selisih !== undefined ? data.selisih : (kasFisik - kasSistem));

  const baris = [];

  // Header Toko
  baris.push(formatTengah((toko.nama || namaFallback).toUpperCase(), lebar));
  if (toko.alamat) {
    const alamatPecah = toko.alamat.split('\n');
    alamatPecah.forEach((al) => baris.push(formatTengah(al, lebar)));
  }
  if (toko.hp) {
    baris.push(formatTengah('Telp/WA: ' + toko.hp, lebar));
  }
  baris.push(buatGaris(lebar, '='));
  baris.push(formatTengah(isZReport ? 'LAPORAN TUTUP SHIFT (Z-REPORT)' : 'REKAP SHIFT KASIR (X-REPORT)', lebar));
  baris.push(buatGaris(lebar, '-'));

  // Info Petugas & Waktu
  if (data.no_shift) {
    baris.push(formatDuaKolom('No. Shift', data.no_shift, lebar));
  }
  baris.push(formatDuaKolom('Petugas/Kasir', (kasir.nama || kasir.username || 'Kasir'), lebar));
  if (data.waktu_buka) {
    baris.push(formatDuaKolom('Waktu Buka', formatTanggal(data.waktu_buka, true), lebar));
  } else {
    baris.push(formatDuaKolom('Tanggal Shift', data.tanggal || formatTanggal(new Date()).substring(0, 10), lebar));
  }
  if (isZReport && data.waktu_tutup) {
    baris.push(formatDuaKolom('Waktu Tutup', formatTanggal(data.waktu_tutup, true), lebar));
  } else {
    baris.push(formatDuaKolom('Waktu Cetak', formatTanggal(new Date(), true), lebar));
  }
  baris.push(buatGaris(lebar, '-'));

  // Rincian Kas & Transaksi
  baris.push(formatDuaKolom('Modal Awal Laci', formatRupiah(modalAwal), lebar));
  baris.push(formatDuaKolom('Total Transaksi', `${totalTransaksi} Nota`, lebar));
  baris.push(buatGaris(lebar, '.'));

  baris.push(formatDuaKolom('Penerimaan Tunai', formatRupiah(totalTunai), lebar));
  if (totalPiutangTunai > 0) {
    baris.push(formatDuaKolom('(+) Piutang Tunai', '+' + formatRupiah(totalPiutangTunai), lebar));
  }
  if (totalDepositTunai > 0) {
    baris.push(formatDuaKolom('(+) Titipan Tunai', '+' + formatRupiah(totalDepositTunai), lebar));
  }
  if (totalKasbonMasuk > 0) {
    baris.push(formatDuaKolom('(+) Bayar Kasbon', '+' + formatRupiah(totalKasbonMasuk), lebar));
  }
  baris.push(formatDuaKolom('Non-Tunai (QRIS/Bank)', formatRupiah(totalTransfer), lebar));
  if (totalDepositPakai > 0) {
    baris.push(formatDuaKolom('Pakai Saldo Titipan', formatRupiah(totalDepositPakai), lebar));
  }
  if (totalTempo > 0) {
    baris.push(formatDuaKolom('Piutang (Tempo Bon)', formatRupiah(totalTempo), lebar));
  }
  if (totalTarikDepositTunai > 0) {
    baris.push(formatDuaKolom('(-) Tarik Titipan', '-' + formatRupiah(totalTarikDepositTunai), lebar));
  }
  if (totalKasbonKeluar > 0) {
    baris.push(formatDuaKolom('(-) Kasbon Pegawai', '-' + formatRupiah(totalKasbonKeluar), lebar));
  }
  if (totalRefundTunai > 0) {
    baris.push(formatDuaKolom('(-) Refund Retur', '-' + formatRupiah(totalRefundTunai), lebar));
  }
  if (totalBiayaKasir > 0) {
    baris.push(buatGaris(lebar, '.'));
    baris.push(formatDuaKolom('(-) Kas Keluar Kasir', '-' + formatRupiah(totalBiayaKasir), lebar));
    if (Array.isArray(data.rincian_biaya_kasir)) {
      data.rincian_biaya_kasir.forEach((rb) => {
        const ket = rb.kategori + (rb.keterangan ? ' ' + rb.keterangan : '');
        baris.push(formatDuaKolom('  ' + ket.substring(0, Math.floor(lebar * 0.55)), '-' + formatRupiah(rb.nominal), lebar));
      });
    }
  }
  baris.push(buatGaris(lebar, '-'));
  baris.push(formatDuaKolom('TOTAL OMSET SHIFT', formatRupiah(totalPenjualan), lebar));
  baris.push(buatGaris(lebar, '='));

  // Saldo Akhir & Rekonsiliasi Fisik Laci
  if (isZReport) {
    baris.push(formatTengah('REKONSILIASI FISIK LACI', lebar));
    baris.push(formatDuaKolom('Kas Menurut Sistem', formatRupiah(kasSistem), lebar));
    baris.push(formatDuaKolom('Kas Fisik Dihitung', formatRupiah(kasFisik), lebar));
    const teksSelisih = selisih === 0
      ? 'PAS (Rp 0)'
      : (selisih > 0 ? 'LEBIH +' + formatRupiah(selisih) : 'KURANG -' + formatRupiah(Math.abs(selisih)));
    baris.push(formatDuaKolom('Selisih Laci', teksSelisih, lebar));
    if (data.catatan_tutup) {
      baris.push(buatGaris(lebar, '.'));
      baris.push('Catatan: ' + String(data.catatan_tutup));
    }
    if (data.ditutup_oleh_nama && data.ditutup_oleh_nama !== (kasir.nama || '')) {
      baris.push(formatDuaKolom('Ditutup Oleh', data.ditutup_oleh_nama, lebar));
    }
  } else {
    baris.push(formatDuaKolom('UANG FISIK LACI', formatRupiah(kasSistem), lebar));
    baris.push(formatTengah(totalBiayaKasir > 0 ? '(Modal + Tunai - Kas Keluar)' : '(Modal Awal + Kas Tunai)', lebar));
  }
  baris.push(buatGaris(lebar, '='));

  // Tanda Tangan Serah Terima
  baris.push('');
  baris.push(formatDuaKolom('   ( Kasir )', '( Supervisor )  ', lebar));
  baris.push('');
  baris.push('');
  baris.push(formatDuaKolom('   .........', '..............  ', lebar));
  baris.push(buatGaris(lebar, '-'));
  baris.push(formatTengah(adalahPaketProWhiteLabel() ? String(toko.nama || 'LAPORAN SHIFT KASIR').toUpperCase() : ambilWatermarkBasicThermal(), lebar));

  return baris.join('\n');
}

/**
 * Cetak X-Report shift via aplikasi RawBT (Android)
 */
export async function cetakRawBTShift(dataReport, ukuran = '58') {
  if (!adalahPerangkatAndroid()) {
    showToast('RawBT khusus Android. Dialihkan ke dialog Cetak Browser komputer...', 'info', 3000);
    return cetakBrowserShift(dataReport, ukuran);
  }

  const teks = susunTeksXReport(dataReport, ukuran);
  const escposBytes = await teksKeEscPosDenganLogo(teks, { ukuran });
  return kirimEscPosKeRawBT(escposBytes, 'rekap shift');
}

/**
 * Cetak X-Report shift via Web Bluetooth
 */
export async function cetakBluetoothShift(dataReport, ukuran = '58') {
  const teks = susunTeksXReport(dataReport, ukuran);
  const escposBytes = await teksKeEscPosDenganLogo(teks, { ukuran });
  return await kirimBytesKeBluetooth(escposBytes);
}

/**
 * Cetak X-Report / Z-Report shift via browser print dialog (HTML 203 DPI Presisi + Auto-Height)
 */
export function cetakBrowserShift(dataReport, ukuran = '58') {
  const isZReport = dataReport && (dataReport.status === 'ditutup' || dataReport.tipe_laporan === 'Z-REPORT');
  const htmlBody = buatHtmlThermalShift(dataReport);
  bukaModalPratinjauThermalWeb({
    judulModal: isZReport ? 'Pratinjau Z-Report (Thermal Presisi)' : 'Pratinjau X-Report (Thermal Presisi)',
    judulDokumen: isZReport ? 'Laporan Tutup Shift (Z-Report)' : 'Rekap Shift (X-Report)',
    bodyHtml: htmlBody,
    ukuranAwal: ukuran,
    ambilTeksEscPos: (uk) => susunTeksXReport(dataReport, uk)
  });
}

/**
 * Buat tautan WhatsApp rekap shift kasir (X-Report / Z-Report) untuk dikirim ke Owner/Supervisor
 * @param {Object} dataReport
 * @param {string} [nomorTujuan=''] Nomor HP/WA Owner (opsional; otomatis dinormalisasi ke 62...)
 */
export function buatTautanWhatsAppShift(dataReport, nomorTujuan = '') {
  const cfg = store.get('pengaturan') || {};
  const toko = store.get('toko') || {};
  const namaToko = cfg.toko_nama || toko.nama || 'Toko Bangunan';
  const teks = susunTeksXReport(dataReport, '58');
  const isZReport = dataReport && (dataReport.status === 'ditutup' || dataReport.tipe_laporan === 'Z-REPORT');
  const judul = isZReport ? `*LAPORAN TUTUP SHIFT (Z-REPORT) — ${namaToko}*` : `*REKAP SHIFT KASIR (X-REPORT) — ${namaToko}*`;
  const kasirObj = (dataReport?.kasir && typeof dataReport.kasir === 'object') ? dataReport.kasir : null;
  const kasirNama = dataReport?.kasir_nama || kasirObj?.nama || kasirObj?.username || (typeof dataReport?.kasir === 'string' ? dataReport.kasir : '-');
  const omset = formatRupiah(dataReport?.total_penjualan || dataReport?.omset_bersih || 0);
  const tunai = formatRupiah(dataReport?.total_tunai || 0);
  const transfer = formatRupiah(dataReport?.total_transfer || 0);
  const tempo = formatRupiah(dataReport?.total_tempo || 0);
  const kasSistem = formatRupiah(dataReport?.kas_sistem ?? dataReport?.total_laci ?? 0);
  const kasbonKeluar = Number(dataReport?.total_kasbon_keluar || 0);
  const kasbonMasuk = Number(dataReport?.total_kasbon_masuk || 0);
  const barisRingkas = [
    judul,
    `Kasir: *${kasirNama}* | Nota: *${dataReport?.total_transaksi || 0}*`,
    `Omset: *${omset}* (Tunai: ${tunai} | Non-Tunai: ${transfer} | Tempo: ${tempo})`,
    `Kas Laci Sistem: *${kasSistem}*`
  ];
  if (kasbonKeluar > 0 || kasbonMasuk > 0) {
    const kbParts = [];
    if (kasbonKeluar > 0) kbParts.push(`Keluar: -${formatRupiah(kasbonKeluar)}`);
    if (kasbonMasuk > 0) kbParts.push(`Bayar Masuk: +${formatRupiah(kasbonMasuk)}`);
    barisRingkas.push(`Kasbon Laci: ${kbParts.join(' | ')}`);
  }
  if (isZReport && dataReport?.kas_fisik !== undefined) {
    const sel = Number(dataReport?.selisih || 0);
    const labelSel = sel === 0 ? 'PAS (Rp 0)' : (sel > 0 ? `+${formatRupiah(sel)} (Lebih)` : `${formatRupiah(sel)} (Kurang)`);
    barisRingkas.push(`Kas Fisik: *${formatRupiah(dataReport.kas_fisik)}* | Selisih: *${labelSel}*`);
  }
  const pesan = `${barisRingkas.join('\n')}\n\n\`\`\`\n${teks}\n\`\`\``;
  const digits = String(nomorTujuan || '').replace(/\D/g, '');
  const waNum = digits ? (digits.startsWith('62') ? digits : (digits.startsWith('0') ? '62' + digits.slice(1) : (digits.startsWith('8') ? '62' + digits : digits))) : '';
  return waNum
    ? `https://wa.me/${waNum}?text=${encodeURIComponent(pesan)}`
    : `https://wa.me/?text=${encodeURIComponent(pesan)}`;
}

/**
 * Dialog pilihan cetak struk rekap shift (RawBT / Bluetooth / Browser / WhatsApp Owner 1-Klik)
 * @param {Object} dataReport
 */
export function bukaModalPilihanCetakShift(dataReport) {
  const cfg = store.get('pengaturan') || {};
  const toko = store.get('toko') || {};
  const hpOwner = String(cfg.toko_hp || toko.hp || '').trim();
  const ukuran = (cfg.printer_ukuran === '80' || cfg.printer_lebar === '80') ? '80' : '58';
  const isZReport = dataReport && (dataReport.status === 'ditutup' || dataReport.tipe_laporan === 'Z-REPORT');
  const teksStruk = susunTeksXReport(dataReport, ukuran);

  const modal = showModal({
    title: isZReport ? 'Cetak Laporan Tutup Shift (Z-Report)' : 'Cetak Rekap Shift (X-Report)',
    body: `
      <div class="stack" style="gap: var(--sp-3);">
        <div class="alert ${isZReport ? 'alert-success' : 'alert-info'}">
          ${ICONS.printer}
          <div>
            <strong>${isZReport ? 'Laporan Tutup Shift (Z-Report) Siap Dicetak' : 'Rekap Shift Kasir Siap Dicetak'}</strong><br>
            Pilih jalur pencetakan thermal (${ukuran}mm) atau kirim rekap ke WhatsApp.
          </div>
        </div>

        <div>
          <div class="row-between" style="margin-bottom: var(--sp-1);">
            <label class="form-label text-xs fw-semibold" style="margin: 0;">Pratinjau Struk ${isZReport ? 'Z-Report' : 'X-Report'} (${ukuran}mm)</label>
            <span class="badge badge-neutral">${LEBAR_KERTAS[ukuran] || 32} kolom</span>
          </div>
          <div class="thermal-preview-stage">
            <pre class="thermal-preview-paper mono">${escapeHtml(teksStruk)}</pre>
          </div>
        </div>

        <div class="stack" style="gap: var(--sp-2);">
          ${!adalahPerangkatAndroid() ? `
            <button type="button" class="btn btn-primary btn-sm" id="btn-print-shift-usb-direct" style="width: 100%; justify-content: center; gap: 8px;">
              ${ICONS.zap}
              <span>Direct POS USB / ESC-POS (${ukuran}mm)</span>
            </button>
          ` : `
            <button type="button" class="btn btn-primary btn-sm" id="btn-print-shift-rawbt" style="width: 100%; justify-content: center; gap: 8px;">
              ${ICONS.printer}
              <span>Cetak via RawBT Printer (Android)</span>
            </button>
          `}
          ${hpOwner ? `
            <button type="button" class="btn btn-secondary btn-sm" id="btn-share-shift-wa-owner" style="width: 100%; justify-content: center; gap: 8px; border-color: var(--success); color: var(--success);">
              ${ICONS.messageCircle}
              <span>Kirim Rekap Shift ke WA Owner (${escapeHtml(hpOwner)})</span>
            </button>
          ` : ''}
          <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
            <button type="button" class="btn btn-secondary btn-sm grow" id="btn-print-shift-bt" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.bluetooth || ICONS.printer}
              <span>Web Bluetooth</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm grow" id="btn-print-shift-browser" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.printer}
              <span>Browser / PDF</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm grow" id="btn-share-shift-wa" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.messageCircle}
              <span>Pilih Kontak WA</span>
            </button>
          </div>
        </div>
      </div>
    `,
    footer: `
      <div class="row" style="width: 100%; justify-content: flex-end;">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-tutup-modal-cetak-shift">Tutup</button>
      </div>
    `
  });

  modal.el.querySelector('#btn-print-shift-usb-direct')?.addEventListener('click', () => {
    cetakUsbDirectShift(dataReport, ukuran);
  });

  modal.el.querySelector('#btn-print-shift-rawbt')?.addEventListener('click', () => {
    cetakRawBTShift(dataReport, ukuran);
  });

  modal.el.querySelector('#btn-print-shift-bt')?.addEventListener('click', () => {
    cetakBluetoothShift(dataReport, ukuran);
  });

  modal.el.querySelector('#btn-print-shift-browser')?.addEventListener('click', () => {
    cetakBrowserShift(dataReport, ukuran);
  });

  modal.el.querySelector('#btn-share-shift-wa-owner')?.addEventListener('click', () => {
    bukaTautanEksternal(buatTautanWhatsAppShift(dataReport, hpOwner));
  });

  modal.el.querySelector('#btn-share-shift-wa')?.addEventListener('click', () => {
    bukaTautanEksternal(buatTautanWhatsAppShift(dataReport));
  });

  modal.el.querySelector('#btn-tutup-modal-cetak-shift')?.addEventListener('click', () => {
    modal.close();
  });
}

/* ========================================================================== */
/* MODUL SURAT JALAN (TANPA HARGA) & FAKTUR BESAR A5 (PROYEK / KONTRAKTOR)    */
/* ========================================================================== */

/** Helper cetak dokumen HTML via iframe tersembunyi (menunggu logo/gambar termuat penuh, anti-popup blocker) */
function cetakHtmlViaIframe(htmlDoc, jobName = 'Dokumen POS Kasir') {
  if (cetakHtmlPintar(htmlDoc, jobName)) {
    return;
  }
  const oldFrame = document.getElementById('gaffi-print-doc-frame');
  if (oldFrame) oldFrame.remove();

  const printFrame = document.createElement('iframe');
  printFrame.id = 'gaffi-print-doc-frame';
  printFrame.style.position = 'fixed';
  printFrame.style.right = '0';
  printFrame.style.bottom = '0';
  printFrame.style.width = '0';
  printFrame.style.height = '0';
  printFrame.style.border = '0';
  printFrame.style.visibility = 'hidden';
  document.body.appendChild(printFrame);

  const doc = printFrame.contentWindow.document;
  doc.open();
  doc.write(htmlDoc);
  doc.close();

  const bersihFrame = () => {
    if (printFrame.parentElement) printFrame.remove();
  };

  setTimeout(async () => {
    await tungguGambarIframe(doc, 2500);
    try {
      printFrame.contentWindow.addEventListener('afterprint', bersihFrame, { once: true });
      printFrame.contentWindow.focus();
      printFrame.contentWindow.print();
    } catch (_) { }
    setTimeout(bersihFrame, 60000);
  }, 150);
}

/** Helper ambil profil toko untuk dokumen A5/Surat Jalan (logo mematuhi pengaturan cetak logo dokumen) */
function ambilInfoTokoDokumen(data) {
  const cfg = store.get('pengaturan') || {};
  const tokoStore = store.get('toko') || {};
  const namaFallback = store.getNamaToko ? store.getNamaToko() : 'TOKO BANGUNAN';
  const base = (data && data.toko) || {};
  const cal = ambilKalibrasiThermal();
  const logoRaw = base.logo || cfg.toko_logo_url || tokoStore.logo || '';
  return {
    nama: base.nama || cfg.toko_nama || tokoStore.nama || namaFallback,
    alamat: base.alamat || cfg.toko_alamat || tokoStore.alamat || '',
    hp: base.hp || cfg.toko_hp || tokoStore.hp || '',
    logo: cal.cetakLogoDokumen ? logoRaw : '',
    logoRaw,
    nota_footer: bersihkanFooterWhiteLabel(base.nota_footer || cfg.nota_footer || tokoStore.nota_footer || '', '')
  };
}

/**
 * Saring item untuk Surat Jalan agar sopir/kuli HANYA memuat barang yang harus dikirim (anti kirim ganda barang yang sudah dibawa duluan).
 */
function saringItemSuratJalan(items, sertakanSudahDibawa = false) {
  const normal = (items || []).map((it) => {
    const qty = Number(it.qty || 0);
    const dibawa = it.qty_dibawa !== undefined ? Math.min(qty, Math.max(0, Number(it.qty_dibawa))) : 0;
    const sisa = Math.round(Math.max(0, qty - dibawa) * 1000) / 1000;
    return { ...it, _qty: qty, _dibawa: dibawa, _sisa: sisa };
  });
  const hanyaSisa = normal.filter((it) => it._sisa > 0);
  const sudahDibawaList = normal.filter((it) => it._sisa <= 0);
  const adaSisa = hanyaSisa.length > 0;
  return {
    daftarTampil: (!sertakanSudahDibawa && adaSisa) ? hanyaSisa : normal,
    hanyaSisa,
    sudahDibawaList,
    adaSisa,
    adaCampuran: adaSisa && (sudahDibawaList.length > 0 || hanyaSisa.some((it) => it._dibawa > 0))
  };
}

/**
 * Susun teks Surat Jalan Thermal 58mm/80mm (100% TANPA HARGA — khusus sopir/kuli & penerima)
 * @param {Object} data
 * @param {'58'|'80'} [ukuran='58']
 * @param {Object} [opsi={}] { sopir, noPlat, catatan, sertakanSudahDibawa }
 */
export function susunTeksSuratJalan(data, ukuran = '58', opsi = {}) {
  const lebar = LEBAR_KERTAS[ukuran] || 32;
  const pj = data.penjualan || {};
  const items = data.items || [];
  const pel = data.pelanggan || null;
  const toko = ambilInfoTokoDokumen(data);
  const noSj = String(pj.no_nota || '-').replace(/^INV-/, 'SJ-');
  const hasilSaring = saringItemSuratJalan(items, !!opsi.sertakanSudahDibawa);
  const daftarMuat = hasilSaring.daftarTampil;

  const baris = [];
  baris.push(formatTengah((toko.nama || 'TOKO').toUpperCase(), lebar));
  if (toko.alamat) {
    toko.alamat.split('\n').forEach((al) => baris.push(formatTengah(al, lebar)));
  }
  if (toko.hp) baris.push(formatTengah('Telp/WA: ' + toko.hp, lebar));
  baris.push(buatGaris(lebar, '='));
  baris.push(formatTengah('SURAT JALAN BARANG', lebar));
  baris.push(formatTengah('(TANPA HARGA / CEK MUATAN)', lebar));
  baris.push(buatGaris(lebar, '-'));

  baris.push(formatDuaKolom('No. SJ', noSj, lebar));
  baris.push(formatDuaKolom('Ref Nota', pj.no_nota || '-', lebar));
  baris.push(formatDuaKolom('Tanggal', formatTanggal(pj.tanggal || new Date(), true), lebar));
  baris.push(formatDuaKolom('Penerima', (pel ? pel.nama : (pj.pelanggan_nama || 'Umum')), lebar));
  const hpPel = (pel && pel.hp) || pj.pelanggan_hp || '';
  if (hpPel) baris.push(formatDuaKolom('HP/WA', hpPel, lebar));
  const alamat = pj.alamat_kirim || (pel && pel.alamat) || '';
  if (alamat) {
    baris.push('Alamat Kirim:');
    baris.push('  ' + alamat);
  }
  if (opsi.sopir) baris.push(formatDuaKolom('Sopir', opsi.sopir, lebar));
  if (opsi.noPlat) baris.push(formatDuaKolom('Armada', opsi.noPlat, lebar));
  baris.push(buatGaris(lebar, '-'));

  let totalUnitKirim = 0;
  daftarMuat.forEach((it, idx) => {
    const qtyMuat = hasilSaring.adaSisa ? it._sisa : it._qty;
    totalUnitKirim += qtyMuat;
    baris.push(`${idx + 1}. ${it.nama || 'Barang'}`);
    if (hasilSaring.adaSisa && it._sisa <= 0) {
      baris.push(formatDuaKolom(`   (Sudah dibawa pembeli)`, `${formatQty(it._qty)} ${it.satuan || ''}`, lebar));
    } else if (it._dibawa > 0 && it._sisa > 0) {
      baris.push(formatDuaKolom(`   [ ] KIRIM: ${formatQty(it._sisa)} ${it.satuan || ''}`, `(Bawa:${formatQty(it._dibawa)})`, lebar));
    } else {
      baris.push(formatDuaKolom(`   [ ] KIRIM: ${formatQty(qtyMuat)} ${it.satuan || ''}`, 'OK', lebar));
    }
  });

  baris.push(buatGaris(lebar, '-'));
  baris.push(formatDuaKolom('Total Jenis Muat', `${daftarMuat.length} Jenis`, lebar));
  baris.push(formatDuaKolom('Total Unit Kirim', formatQty(totalUnitKirim), lebar));
  if (!opsi.sertakanSudahDibawa && hasilSaring.sudahDibawaList.length > 0 && hasilSaring.adaSisa) {
    baris.push(buatGaris(lebar, '.'));
    baris.push(`Info: ${hasilSaring.sudahDibawaList.length} item lain di nota ini sudah dibawa pembeli.`);
  }
  if (opsi.catatan || pj.catatan) {
    baris.push(buatGaris(lebar, '.'));
    baris.push('Catatan: ' + String(opsi.catatan || pj.catatan));
  }
  baris.push(buatGaris(lebar, '='));
  baris.push(formatTengah('Barang diterima dlm kondisi baik', lebar));
  baris.push('');
  baris.push(formatDuaKolom(' ( Pengirim )', '( Penerima ) ', lebar));
  baris.push('');
  baris.push('');
  baris.push(formatDuaKolom('  ..........', '..........  ', lebar));
  baris.push(buatGaris(lebar, '-'));

  return baris.join('\n');
}

/** Buat tautan WhatsApp Surat Jalan tanpa harga (siap kirim ke sopir / kuli / penerima proyek) */
export function buatTautanWhatsAppSuratJalan(data, opsi = {}) {
  const pj = data.penjualan || {};
  const items = data.items || [];
  const pel = data.pelanggan || null;
  const toko = ambilInfoTokoDokumen(data);
  const noSj = String(pj.no_nota || '-').replace(/^INV-/, 'SJ-');
  const alamat = pj.alamat_kirim || (pel && pel.alamat) || '-';
  const hpPel = (pel && pel.hp) || pj.pelanggan_hp || '';
  const hasilSaring = saringItemSuratJalan(items, !!opsi.sertakanSudahDibawa);
  const daftarMuat = hasilSaring.daftarTampil;

  let pesan = `*SURAT JALAN - ${(toko.nama || 'TOKO').toUpperCase()}*\n`;
  pesan += `No. SJ   : *${noSj}* (Ref: ${pj.no_nota || '-'})\n`;
  pesan += `Tanggal  : ${formatTanggal(pj.tanggal || new Date(), true)}\n`;
  pesan += `Penerima : *${pel ? pel.nama : (pj.pelanggan_nama || 'Pelanggan Umum')}*${hpPel ? ` (${hpPel})` : ''}\n`;
  pesan += `Alamat   : ${alamat}\n`;
  if (opsi.sopir) pesan += `Sopir    : ${opsi.sopir}${opsi.noPlat ? ` (${opsi.noPlat})` : ''}\n`;
  pesan += `--------------------------------\n`;
  pesan += `*DAFTAR BARANG DIKIRIM:*\n`;
  daftarMuat.forEach((it, idx) => {
    const qtyMuat = hasilSaring.adaSisa ? it._sisa : it._qty;
    if (hasilSaring.adaSisa && it._sisa <= 0) {
      pesan += `${idx + 1}. ${it.nama} — _Sudah dibawa pembeli (${formatQty(it._qty)} ${it.satuan || ''})_\n`;
    } else if (it._dibawa > 0 && it._sisa > 0) {
      pesan += `${idx + 1}. ${it.nama} — *KIRIM ${formatQty(it._sisa)} ${it.satuan || ''}* (dari total ${formatQty(it._qty)}, sudah dibawa ${formatQty(it._dibawa)})\n`;
    } else {
      pesan += `${idx + 1}. ${it.nama} — *${formatQty(qtyMuat)} ${it.satuan || ''}*\n`;
    }
  });
  pesan += `--------------------------------\n`;
  if (!opsi.sertakanSudahDibawa && hasilSaring.sudahDibawaList.length > 0 && hasilSaring.adaSisa) {
    pesan += `_Catatan: ${hasilSaring.sudahDibawaList.length} barang lain pada nota ini sudah dibawa langsung oleh pembeli (tidak perlu dimuat)._\n`;
  }
  if (opsi.catatan || pj.catatan) {
    pesan += `Catatan: ${opsi.catatan || pj.catatan}\n`;
  }
  pesan += `Mohon dicek jumlah & kondisi barang saat diterima.`;
  return `https://wa.me/?text=${encodeURIComponent(pesan)}`;
}

/** Susun HTML dokumen resmi Surat Jalan A5 Landscape (100% Tanpa Harga) */
function buatHtmlSuratJalanA5(data, opsi = {}) {
  const pj = data.penjualan || {};
  const items = data.items || [];
  const pel = data.pelanggan || null;
  const toko = ambilInfoTokoDokumen(data);
  const noSj = String(pj.no_nota || '-').replace(/^INV-/, 'SJ-');
  const alamat = pj.alamat_kirim || (pel && pel.alamat) || '-';
  const hpPel = (pel && pel.hp) || pj.pelanggan_hp || '-';
  const hasilSaring = saringItemSuratJalan(items, !!opsi.sertakanSudahDibawa);
  const daftarMuat = hasilSaring.daftarTampil;
  const tampilKolomBawa = hasilSaring.adaCampuran;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>Surat Jalan ${escapeHtml(noSj)}</title>
  <style>
    @page { size: A5 landscape; margin: 8mm; }
    * { box-sizing: border-box; }
    html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: Arial, Helvetica, sans-serif; color: #111827; margin: 0; padding: 0; font-size: 11px; line-height: 1.4; background: #ffffff; }
    .doc { width: 100%; max-width: 194mm; margin: 0 auto; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111827; padding-bottom: 8px; margin-bottom: 10px; }
    .toko-brand-row { display: flex; align-items: flex-start; gap: 8px; }
    .toko-logo-doc { width: 42px; height: 42px; object-fit: contain; border-radius: 4px; flex-shrink: 0; }
    .toko-nama { font-size: 16px; font-weight: 800; letter-spacing: 0.3px; }
    .toko-sub { font-size: 10px; color: #374151; max-width: 95mm; white-space: pre-line; }
    .doc-badge { text-align: right; }
    .doc-title { font-size: 17px; font-weight: 800; letter-spacing: 1px; border: 2px solid #111827; padding: 3px 10px; display: inline-block; }
    .doc-no { font-family: 'Courier New', monospace; font-size: 11px; font-weight: 700; margin-top: 4px; }
    .meta-grid { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 10px; font-size: 10.5px; }
    .meta-box { flex: 1; border: 1px solid #d1d5db; border-radius: 4px; padding: 6px 8px; }
    .meta-row { display: flex; gap: 6px; margin-bottom: 2px; }
    .meta-lbl { width: 72px; color: #4b5563; flex-shrink: 0; }
    .meta-val { font-weight: 600; flex: 1; word-break: break-word; }
    table.keep-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 10.5px; }
    table.keep-table thead { display: table-header-group; }
    table.keep-table tr { page-break-inside: avoid; break-inside: avoid; }
    table.keep-table th { background: #f3f4f6; border: 1px solid #374151; padding: 5px 6px; text-align: left; font-weight: 700; }
    table.keep-table td { border: 1px solid #9ca3af; padding: 5px 6px; vertical-align: top; word-break: break-word; }
    .c { text-align: center; }
    .r { text-align: right; font-family: 'Courier New', monospace; font-weight: 700; white-space: nowrap; }
    .note-box { border: 1px dashed #6b7280; padding: 5px 8px; font-size: 10px; margin-bottom: 10px; page-break-inside: avoid; break-inside: avoid; }
    .ttd-grid { display: flex; justify-content: space-between; gap: 16px; margin-top: 12px; text-align: center; font-size: 10.5px; page-break-inside: avoid; break-inside: avoid; }
    .ttd-col { flex: 1; }
    .ttd-space { height: 42px; }
    .ttd-line { border-top: 1px solid #111827; padding-top: 3px; font-weight: 600; }
    .foot { margin-top: 10px; font-size: 9px; color: #4b5563; border-top: 1px solid #d1d5db; padding-top: 4px; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="doc">
    <div class="hdr">
      <div class="toko-brand-row">
        ${toko.logo ? `<img class="toko-logo-doc" src="${escapeHtml(toko.logo)}" alt="Logo">` : ''}
        <div>
          <div class="toko-nama">${escapeHtml((toko.nama || 'TOKO BANGUNAN').toUpperCase())}</div>
          ${toko.alamat ? `<div class="toko-sub">${escapeHtml(toko.alamat)}</div>` : ''}
          ${toko.hp ? `<div class="toko-sub">Telp / WA: ${escapeHtml(toko.hp)}</div>` : ''}
        </div>
      </div>
      <div class="doc-badge">
        <div class="doc-title">SURAT JALAN</div>
        <div class="doc-no">${escapeHtml(noSj)}</div>
        <div style="font-size: 9.5px; color: #4b5563;">Ref. Nota: ${escapeHtml(pj.no_nota || '-')}</div>
      </div>
    </div>

    <div class="meta-grid">
      <div class="meta-box">
        <div class="meta-row"><span class="meta-lbl">Kepada Yth</span><span class="meta-val">${escapeHtml(pel ? pel.nama : (pj.pelanggan_nama || 'Pelanggan Umum'))}</span></div>
        <div class="meta-row"><span class="meta-lbl">Telp / WA</span><span class="meta-val">${escapeHtml(hpPel)}</span></div>
        <div class="meta-row"><span class="meta-lbl">Alamat Kirim</span><span class="meta-val">${escapeHtml(alamat)}</span></div>
      </div>
      <div class="meta-box">
        <div class="meta-row"><span class="meta-lbl">Tanggal</span><span class="meta-val">${escapeHtml(formatTanggal(pj.tanggal || new Date(), true))}</span></div>
        <div class="meta-row"><span class="meta-lbl">Sopir / Kurir</span><span class="meta-val">${escapeHtml(opsi.sopir || '...........................')}</span></div>
        <div class="meta-row"><span class="meta-lbl">Armada / Plat</span><span class="meta-val">${escapeHtml(opsi.noPlat || '...........................')}</span></div>
      </div>
    </div>

    <table class="keep-table">
      <thead>
        <tr>
          <th class="c" style="width: 28px;">No</th>
          <th>Nama Barang / Material</th>
          <th class="c" style="width: 60px;">Satuan</th>
          ${tampilKolomBawa ? `<th class="r" style="width: 62px;">Pesan</th><th class="r" style="width: 66px;">Dibawa</th>` : ''}
          <th class="r" style="width: 72px;">Qty Kirim</th>
          <th class="c" style="width: 55px;">Cek</th>
        </tr>
      </thead>
      <tbody>
        ${daftarMuat.map((it, i) => {
    const qtyMuat = hasilSaring.adaSisa ? it._sisa : it._qty;
    const sudahBawaPenuh = hasilSaring.adaSisa && it._sisa <= 0;
    return `
            <tr style="${sudahBawaPenuh ? 'color: #6b7280;' : ''}">
              <td class="c">${i + 1}</td>
              <td><strong>${escapeHtml(it.nama || 'Barang')}</strong>${sudahBawaPenuh ? ' <em>(Sudah dibawa pembeli)</em>' : ''}</td>
              <td class="c">${escapeHtml(it.satuan || '-')}</td>
              ${tampilKolomBawa ? `<td class="r">${formatQty(it._qty)}</td><td class="r">${formatQty(it._dibawa)}</td>` : ''}
              <td class="r">${sudahBawaPenuh ? '0' : formatQty(qtyMuat)}</td>
              <td class="c">${sudahBawaPenuh ? 'OK' : '[ &nbsp;&nbsp; ]'}</td>
            </tr>
          `;
  }).join('')}
      </tbody>
    </table>

    ${(!opsi.sertakanSudahDibawa && hasilSaring.sudahDibawaList.length > 0 && hasilSaring.adaSisa) ? `
      <div class="note-box"><strong>Info Muatan:</strong> ${hasilSaring.sudahDibawaList.length} jenis barang lain pada nota ${escapeHtml(pj.no_nota || '')} sudah dibawa langsung oleh pembeli dan tidak termasuk muatan sopir.</div>
    ` : ''}

    ${(opsi.catatan || pj.catatan) ? `<div class="note-box"><strong>Catatan Pengiriman:</strong> ${escapeHtml(opsi.catatan || pj.catatan)}</div>` : ''}

    <div class="ttd-grid">
      <div class="ttd-col">
        <div>Hormat Kami (Gudang / Admin)</div>
        <div class="ttd-space"></div>
        <div class="ttd-line">( .................................... )</div>
      </div>
      <div class="ttd-col">
        <div>Pengirim / Sopir</div>
        <div class="ttd-space"></div>
        <div class="ttd-line">( ${opsi.sopir ? escapeHtml(opsi.sopir) : '....................................'} )</div>
      </div>
      <div class="ttd-col">
        <div>Penerima Barang</div>
        <div class="ttd-space"></div>
        <div class="ttd-line">( Nama Terang &amp; Stempel )</div>
      </div>
    </div>

    <div class="foot">
      <span>Mohon periksa jumlah &amp; kondisi barang saat diterima. Barang yang sudah ditandatangani dianggap lengkap &amp; baik.</span>
      <span>Dokumen Pengiriman (Tanpa Harga)</span>
    </div>
  </div>
</body>
</html>`;
}

/** Cetak Surat Jalan Thermal Web (58/80mm Presisi 203 DPI + Auto-Height) */
export function cetakSuratJalanThermalBrowser(dataStruk, ukuran = '58', opsi = {}) {
  const noSj = String(dataStruk?.penjualan?.no_nota || '-').replace(/^INV-/, 'SJ-');
  const htmlBody = buatHtmlThermalSuratJalan(dataStruk, opsi);
  bukaModalPratinjauThermalWeb({
    judulModal: `Surat Jalan Thermal — ${noSj}`,
    judulDokumen: `Surat Jalan ${noSj}`,
    bodyHtml: htmlBody,
    ukuranAwal: ukuran,
    ambilTeksEscPos: (uk) => susunTeksSuratJalan(dataStruk, uk, opsi)
  });
}

/** Cetak langsung Surat Jalan A5 (Printer Biasa / PDF) */
export function cetakSuratJalanA5(dataStruk, opsi = {}) {
  const htmlDoc = buatHtmlSuratJalanA5(dataStruk, opsi);
  cetakHtmlViaIframe(htmlDoc);
}

/** Dialog Cetak Surat Jalan (Isi Sopir/Armada opsional -> A5 / Thermal RawBT / Bluetooth / WA Sopir) */
export function bukaModalCetakSuratJalan(dataStruk) {
  const cfg = store.get('pengaturan') || {};
  const ukuran = (cfg.printer_ukuran === '80' || cfg.printer_lebar === '80') ? '80' : '58';
  const pj = dataStruk.penjualan || {};
  const pel = dataStruk.pelanggan || null;
  const items = dataStruk.items || [];
  const noSj = String(pj.no_nota || '-').replace(/^INV-/, 'SJ-');
  const infoSaring = saringItemSuratJalan(items, false);
  const jmlKirimJenis = infoSaring.adaSisa ? infoSaring.hanyaSisa.length : items.length;
  const jmlKirimUnit = infoSaring.adaSisa
    ? infoSaring.hanyaSisa.reduce((s, x) => s + x._sisa, 0)
    : items.reduce((s, x) => s + Number(x.qty || 0), 0);

  const modal = showModal({
    title: `Surat Jalan — ${noSj}`,
    size: 'md',
    body: `
      <div class="stack" style="gap: var(--sp-3);">
        <div class="alert alert-info" style="font-size: var(--fs-xs); margin: 0; padding: 8px 12px;">
          ${ICONS.truck}
          <div><strong>Surat Jalan Tanpa Harga</strong> — Khusus sopir, kuli muat, dan tanda terima barang di lokasi proyek.</div>
        </div>

        <div style="background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius-md); padding: var(--sp-3); font-size: var(--fs-xs);">
          <div><strong>Penerima:</strong> ${escapeHtml(pel ? pel.nama : (pj.pelanggan_nama || 'Pelanggan Umum'))}</div>
          <div><strong>Alamat:</strong> ${escapeHtml(pj.alamat_kirim || (pel && pel.alamat) || '-')}</div>
          <div><strong>Muatan Dikirim:</strong> <strong style="color: var(--primary);">${jmlKirimJenis} jenis barang (${formatQty(jmlKirimUnit)} unit)</strong></div>
          ${(infoSaring.sudahDibawaList.length > 0 && infoSaring.adaSisa) ? `
            <div class="text-success" style="margin-top: 2px;"><strong>Sudah Dibawa Pembeli:</strong> ${infoSaring.sudahDibawaList.length} jenis barang (otomatis tidak ikut muatan sopir)</div>
          ` : ''}
        </div>

        ${(infoSaring.sudahDibawaList.length > 0 && infoSaring.adaSisa) ? `
          <label style="display: flex; align-items: center; gap: 8px; font-size: var(--fs-xs); cursor: pointer;">
            <input type="checkbox" id="chk-sj-sertakan-dibawa" style="width: 16px; height: 16px; accent-color: var(--primary);">
            <span>Sertakan juga barang yang sudah dibawa pembeli (sebagai info di Surat Jalan)</span>
          </label>
        ` : ''}

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: var(--sp-2);">
          <div>
            <label class="form-label text-xs fw-semibold" for="inp-sj-sopir">Nama Sopir / Kurir (Opsional)</label>
            <input type="text" id="inp-sj-sopir" class="input input-sm" placeholder="Contoh: Pak Budi" />
          </div>
          <div>
            <label class="form-label text-xs fw-semibold" for="inp-sj-plat">Armada / No. Plat (Opsional)</label>
            <input type="text" id="inp-sj-plat" class="input input-sm" placeholder="Contoh: Pickup L300" />
          </div>
        </div>

        <div>
          <label class="form-label text-xs fw-semibold" for="inp-sj-catatan">Catatan Untuk Sopir / Penerima (Opsional)</label>
          <input type="text" id="inp-sj-catatan" class="input input-sm" value="${escapeHtml(pj.catatan || '')}" placeholder="Contoh: Turunkan di dekat pagar proyek" />
        </div>

        <div class="stack" style="gap: var(--sp-2);">
          <button type="button" class="btn btn-primary btn-sm" id="btn-sj-cetak-a5" style="width: 100%; justify-content: center; gap: 6px;">
            ${ICONS.printer}
            <span>Cetak Surat Jalan Resmi (A5 / PDF)</span>
          </button>
          <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
            ${!adalahPerangkatAndroid() ? `
              <button type="button" class="btn btn-secondary btn-sm grow" id="btn-sj-usb-direct" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
                ${ICONS.zap}
                <span>Direct POS USB (${ukuran}mm)</span>
              </button>
            ` : `
              <button type="button" class="btn btn-secondary btn-sm grow" id="btn-sj-rawbt" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
                ${ICONS.smartphone}
                <span>RawBT (${ukuran}mm)</span>
              </button>
            `}
            <button type="button" class="btn btn-secondary btn-sm grow" id="btn-sj-thermal-web" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.printer}
              <span>Thermal Web (${ukuran}mm)</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm grow" id="btn-sj-bt" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.bluetooth}
              <span>Bluetooth</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm grow" id="btn-sj-wa" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${ICONS.messageCircle}
              <span>Kirim WA Sopir</span>
            </button>
          </div>
        </div>
      </div>
    `,
    footer: `
      <div class="row" style="width: 100%; justify-content: flex-end;">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-tutup-modal-sj">Tutup</button>
      </div>
    `
  });

  const ambilOpsi = () => ({
    sopir: (modal.el.querySelector('#inp-sj-sopir')?.value || '').trim(),
    noPlat: (modal.el.querySelector('#inp-sj-plat')?.value || '').trim(),
    catatan: (modal.el.querySelector('#inp-sj-catatan')?.value || '').trim(),
    sertakanSudahDibawa: Boolean(modal.el.querySelector('#chk-sj-sertakan-dibawa')?.checked)
  });

  modal.el.querySelector('#btn-sj-cetak-a5')?.addEventListener('click', () => {
    cetakSuratJalanA5(dataStruk, ambilOpsi());
  });
  modal.el.querySelector('#btn-sj-usb-direct')?.addEventListener('click', () => {
    cetakUsbDirectSuratJalan(dataStruk, ukuran, ambilOpsi());
  });
  modal.el.querySelector('#btn-sj-thermal-web')?.addEventListener('click', () => {
    cetakSuratJalanThermalBrowser(dataStruk, ukuran, ambilOpsi());
  });
  modal.el.querySelector('#btn-sj-rawbt')?.addEventListener('click', async () => {
    const teks = susunTeksSuratJalan(dataStruk, ukuran, ambilOpsi());
    if (!adalahPerangkatAndroid()) {
      showToast('RawBT khusus Android. Membuka cetak Thermal Web presisi...', 'info', 2500);
      cetakSuratJalanThermalBrowser(dataStruk, ukuran, ambilOpsi());
      return;
    }
    kirimEscPosKeRawBT(await teksKeEscPosDenganLogo(teks, { ukuran }), 'surat jalan');
  });
  modal.el.querySelector('#btn-sj-bt')?.addEventListener('click', async () => {
    const teks = susunTeksSuratJalan(dataStruk, ukuran, ambilOpsi());
    await kirimBytesKeBluetooth(await teksKeEscPosDenganLogo(teks, { ukuran }));
  });
  modal.el.querySelector('#btn-sj-wa')?.addEventListener('click', () => {
    bukaTautanEksternal(buatTautanWhatsAppSuratJalan(dataStruk, ambilOpsi()));
  });
  modal.el.querySelector('#btn-tutup-modal-sj')?.addEventListener('click', () => modal.close());
}

/** Susun HTML Faktur / Nota Besar Resmi ukuran A5 Landscape (untuk Proyek, Kontraktor, & Instansi) */
function buatHtmlFakturA5(data) {
  const pj = data.penjualan || {};
  const items = data.items || [];
  const pembayaran = Array.isArray(data.pembayaran) ? data.pembayaran : [];
  const pel = data.pelanggan || null;
  const kasir = data.kasir || { nama: pj.kasir_nama || 'Kasir' };
  const toko = ambilInfoTokoDokumen(data);

  const ringBayar = hitungRingkasanBayarDokumen(data);
  const statusBayar = String(pj.status_bayar || 'lunas').toLowerCase();
  const labelStatus = ringBayar.statusRetur === 'penuh'
    ? 'DIRETUR PENUH'
    : (statusBayar === 'lunas' ? 'LUNAS' : (statusBayar === 'sebagian' ? 'BAYAR SEBAGIAN' : 'BELUM LUNAS / TEMPO'));
  const subtotal = Number(pj.subtotal || items.reduce((s, x) => s + Number(x.subtotal || 0), 0));
  const diskon = Number(pj.diskon || 0);
  const pajak = Number(pj.pajak || 0);
  const ongkir = Number(pj.ongkir || 0);
  const pembulatan = Number(pj.pembulatan || 0);
  const total = ringBayar.total;
  const bayar = ringBayar.bayarRiil;
  const kembalian = ringBayar.kembalian;
  const sisaTagihan = ringBayar.sisaTagihan;
  const pakaiDeposit = ringBayar.pakaiDeposit;

  const bagianMetode = [];
  if (pembayaran.length > 0) {
    pembayaran.forEach((b) => {
      const mUp = String(b.metode || 'tunai').toUpperCase();
      bagianMetode.push(`${mUp === 'DEPOSIT' ? 'SALDO TITIPAN' : mUp} (${formatRupiah(b.jumlah)})`);
    });
  } else {
    bagianMetode.push(String(pj.metode_bayar || 'TUNAI').toUpperCase());
  }
  const labelMetode = bagianMetode.join(', ');
  const labelCicilan = ringBayar.cicilan.length > 0
    ? ringBayar.cicilan.map((c, idx) => `Cicilan ${idx + 1}: ${String(c.metode || 'tunai').toUpperCase()} ${formatRupiah(c.jumlah)} (${formatTanggal(c.tanggal)})`).join(' • ')
    : '';

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>Faktur ${escapeHtml(pj.no_nota || '')}</title>
  <style>
    @page { size: A5 landscape; margin: 8mm; }
    * { box-sizing: border-box; }
    html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: Arial, Helvetica, sans-serif; color: #111827; margin: 0; padding: 0; font-size: 10.5px; line-height: 1.38; background: #ffffff; }
    .doc { width: 100%; max-width: 194mm; margin: 0 auto; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111827; padding-bottom: 7px; margin-bottom: 8px; }
    .toko-brand-row { display: flex; align-items: flex-start; gap: 8px; }
    .toko-logo-doc { width: 42px; height: 42px; object-fit: contain; border-radius: 4px; flex-shrink: 0; }
    .toko-nama { font-size: 16px; font-weight: 800; }
    .toko-sub { font-size: 9.5px; color: #374151; max-width: 95mm; white-space: pre-line; }
    .faktur-hdr { text-align: right; }
    .faktur-title { font-size: 15px; font-weight: 800; letter-spacing: 0.6px; }
    .faktur-no { font-family: 'Courier New', monospace; font-weight: 700; font-size: 11px; margin-top: 2px; }
    .st-badge { display: inline-block; margin-top: 3px; padding: 2px 8px; border: 1.5px solid #111827; font-size: 9.5px; font-weight: 800; letter-spacing: 0.5px; }
    .meta-row-wrap { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 8px; font-size: 10px; }
    .meta-col { flex: 1; }
    .meta-item { display: flex; gap: 6px; margin-bottom: 2px; }
    .meta-lbl { width: 68px; color: #4b5563; flex-shrink: 0; }
    .meta-val { font-weight: 600; flex: 1; word-break: break-word; }
    table.keep-table { width: 100%; border-collapse: collapse; margin-bottom: 8px; font-size: 10px; }
    table.keep-table thead { display: table-header-group; }
    table.keep-table tr { page-break-inside: avoid; break-inside: avoid; }
    table.keep-table th { background: #f3f4f6; border: 1px solid #374151; padding: 4px 6px; text-align: left; font-weight: 700; }
    table.keep-table td { border: 1px solid #9ca3af; padding: 4px 6px; vertical-align: top; word-break: break-word; }
    .c { text-align: center; }
    .r { text-align: right; font-family: 'Courier New', monospace; white-space: nowrap; }
    .bottom-wrap { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; page-break-inside: avoid; break-inside: avoid; }
    .left-block { flex: 1.15; font-size: 9.5px; }
    .right-block { flex: 1; min-width: 62mm; }
    .sum-row { display: flex; justify-content: space-between; gap: 10px; padding: 2px 0; font-size: 10px; white-space: nowrap; }
    .sum-total { display: flex; justify-content: space-between; gap: 10px; padding: 5px 0; margin-top: 3px; border-top: 2px solid #111827; border-bottom: 2px solid #111827; font-size: 12px; font-weight: 800; white-space: nowrap; }
    .ttd-wrap { display: flex; justify-content: space-between; gap: 16px; margin-top: 14px; text-align: center; }
    .ttd-box { flex: 1; }
    .ttd-sp { height: 36px; }
    .ttd-ln { border-top: 1px solid #111827; padding-top: 2px; font-weight: 600; }
    .foot-note { margin-top: 6px; color: #4b5563; font-size: 9px; white-space: pre-line; }
  </style>
</head>
<body>
  <div class="doc">
    <div class="hdr">
      <div class="toko-brand-row">
        ${toko.logo ? `<img class="toko-logo-doc" src="${escapeHtml(toko.logo)}" alt="Logo">` : ''}
        <div>
          <div class="toko-nama">${escapeHtml((toko.nama || 'TOKO BANGUNAN').toUpperCase())}</div>
          ${toko.alamat ? `<div class="toko-sub">${escapeHtml(toko.alamat)}</div>` : ''}
          ${toko.hp ? `<div class="toko-sub">Telp / WA: ${escapeHtml(toko.hp)}</div>` : ''}
        </div>
      </div>
      <div class="faktur-hdr">
        <div class="faktur-title">FAKTUR PENJUALAN</div>
        <div class="faktur-no">${escapeHtml(pj.no_nota || '-')}</div>
        <div class="st-badge">${escapeHtml(labelStatus)}</div>
      </div>
    </div>

    <div class="meta-row-wrap">
      <div class="meta-col">
        <div class="meta-item"><span class="meta-lbl">Pelanggan</span><span class="meta-val">${escapeHtml(pel ? pel.nama : (pj.pelanggan_nama || 'Pelanggan Umum'))}</span></div>
        ${((pel && pel.hp) || pj.pelanggan_hp) ? `<div class="meta-item"><span class="meta-lbl">Telp / WA</span><span class="meta-val">${escapeHtml((pel && pel.hp) || pj.pelanggan_hp)}</span></div>` : ''}
        ${(pj.alamat_kirim || (pel && pel.alamat)) ? `<div class="meta-item"><span class="meta-lbl">Alamat</span><span class="meta-val">${escapeHtml(pj.alamat_kirim || (pel && pel.alamat))}</span></div>` : ''}
      </div>
      <div class="meta-col">
        <div class="meta-item"><span class="meta-lbl">Tanggal</span><span class="meta-val">${escapeHtml(formatTanggal(pj.tanggal || new Date(), true))}</span></div>
        <div class="meta-item"><span class="meta-lbl">Kasir</span><span class="meta-val">${escapeHtml(kasir.nama || 'Kasir')}</span></div>
        <div class="meta-item"><span class="meta-lbl">Pengiriman</span><span class="meta-val">${pj.pengiriman === 'dikirim' ? 'Dikirim Toko' : 'Ambil di Toko'}</span></div>
      </div>
    </div>

    <table class="keep-table">
      <thead>
        <tr>
          <th class="c" style="width: 26px;">No</th>
          <th>Nama Barang</th>
          <th class="r" style="width: 52px;">Qty</th>
          <th class="c" style="width: 55px;">Satuan</th>
          <th class="r" style="width: 82px;">Harga</th>
          <th class="r" style="width: 65px;">Diskon</th>
          <th class="r" style="width: 90px;">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        ${items.map((it, idx) => {
    let ketKirimHtml = '';
    if (pj.pengiriman === 'dikirim' && it.qty_dibawa !== undefined) {
      const qTot = Number(it.qty || 0);
      const qBawa = Math.min(qTot, Math.max(0, Number(it.qty_dibawa)));
      const qSisa = Math.round(Math.max(0, qTot - qBawa) * 1000) / 1000;
      if (qSisa <= 0) ketKirimHtml = `<div style="font-size: 8.5px; color: #374151;">[Sudah Dibawa Pembeli]</div>`;
      else if (qBawa <= 0) ketKirimHtml = `<div style="font-size: 8.5px; color: #374151;">[Dikirim Toko]</div>`;
      else ketKirimHtml = `<div style="font-size: 8.5px; color: #374151;">[Dibawa: ${formatQty(qBawa)}, Kirim: ${formatQty(qSisa)}]</div>`;
    }
    return `
          <tr>
            <td class="c">${idx + 1}</td>
            <td><strong>${escapeHtml(it.nama || 'Barang')}</strong>${ketKirimHtml}</td>
            <td class="r">${formatQty(it.qty || 0)}</td>
            <td class="c">${escapeHtml(it.satuan || '-')}</td>
            <td class="r">${formatRupiah(it.harga || 0)}</td>
            <td class="r">${Number(it.diskon || 0) > 0 ? '-' + formatRupiah(it.diskon) : '-'}</td>
            <td class="r"><strong>${formatRupiah(it.subtotal || 0)}</strong></td>
          </tr>
        `;
  }).join('')}
      </tbody>
    </table>

    <div class="bottom-wrap">
      <div class="left-block">
        <div><strong>Pembayaran:</strong> ${escapeHtml(labelMetode)}</div>
        ${labelCicilan ? `<div><strong>Riwayat Cicilan:</strong> ${escapeHtml(labelCicilan)}</div>` : ''}
        ${sisaTagihan > 0 && ringBayar.jatuhTempo ? `<div><strong>Jatuh Tempo:</strong> ${escapeHtml(formatTanggal(ringBayar.jatuhTempo))}</div>` : ''}
        ${pakaiDeposit && pel && pel.saldo_deposit !== undefined ? `<div><strong>Sisa Saldo Titipan:</strong> ${formatRupiah(pel.saldo_deposit)}</div>` : ''}
        ${pj.catatan ? `<div><strong>Catatan:</strong> ${escapeHtml(pj.catatan)}</div>` : ''}
        <div class="ttd-wrap">
          <div class="ttd-box">
            <div>Penerima / Pembeli</div>
            <div class="ttd-sp"></div>
            <div class="ttd-ln">( ........................... )</div>
          </div>
          <div class="ttd-box">
            <div>Hormat Kami</div>
            <div class="ttd-sp"></div>
            <div class="ttd-ln">( ${escapeHtml(toko.nama || 'Toko')} )</div>
          </div>
        </div>
        ${toko.nota_footer ? `<div class="foot-note">${escapeHtml(bersihkanFooterWhiteLabel(toko.nota_footer, ''))}</div>` : ''}
        ${ambilWatermarkBasicDokumen() ? `<div class="foot-note" style="font-size: 8px; opacity: 0.72; margin-top: 4px;">${escapeHtml(ambilWatermarkBasicDokumen())}</div>` : ''}
      </div>

      <div class="right-block">
        <div class="sum-row"><span>Subtotal</span><span class="r">${formatRupiah(subtotal)}</span></div>
        ${diskon > 0 ? `<div class="sum-row"><span>Total Diskon</span><span class="r">-${formatRupiah(diskon)}</span></div>` : ''}
        ${pajak > 0 ? `<div class="sum-row"><span>PPN / Pajak</span><span class="r">${formatRupiah(pajak)}</span></div>` : ''}
        ${ongkir > 0 ? `<div class="sum-row"><span>Ongkos Kirim</span><span class="r">${formatRupiah(ongkir)}</span></div>` : ''}
        ${pembulatan !== 0 ? `<div class="sum-row"><span>Pembulatan</span><span class="r">${formatRupiah(pembulatan)}</span></div>` : ''}
        <div class="sum-total"><span>GRAND TOTAL</span><span class="r">${formatRupiah(total)}</span></div>
        ${ringBayar.totalRetur > 0 ? `<div class="sum-row"><span>Retur Disetujui</span><span class="r">-${formatRupiah(ringBayar.totalRetur)}</span></div><div class="sum-row" style="font-weight:700;"><span>TOTAL BERSIH</span><span class="r">${formatRupiah(ringBayar.totalBersih)}</span></div>` : ''}
        ${bayar > 0 ? `<div class="sum-row"><span>${sisaTagihan > 0 || ringBayar.cicilan.length > 0 ? 'Dibayar / Cicilan' : 'Dibayar'}</span><span class="r">${formatRupiah(bayar)}</span></div>` : ''}
        ${sisaTagihan > 0 ? `<div class="sum-row" style="font-weight: 800; border-top: 1px dashed #111827; padding-top: 3px; margin-top: 2px;"><span>SISA TAGIHAN</span><span class="r">${formatRupiah(sisaTagihan)}</span></div>` : ''}
        ${kembalian > 0 ? `<div class="sum-row"><span>Kembalian</span><span class="r">${formatRupiah(kembalian)}</span></div>` : ''}
      </div>
    </div>
  </div>
</body>
</html>`;
}

/** Helper pasang pratinjau dokumen A5 Landscape dengan skala otomatis proporsional (bebas kepotong di layar HP) */
function pasangPreviewA5Proporsional(modalEl, viewportSelector, iframeSelector, htmlDoc) {
  const viewport = modalEl.querySelector(viewportSelector);
  const iframe = modalEl.querySelector(iframeSelector);
  if (!viewport || !iframe) return;

  const baseW = 760;
  const baseH = 540;
  iframe.srcdoc = htmlDoc;

  const sesuaikanSkala = () => {
    const availW = viewport.clientWidth || 320;
    const scale = Math.min(1, availW / baseW);
    iframe.style.width = `${baseW}px`;
    iframe.style.height = `${baseH}px`;
    iframe.style.transform = `scale(${scale})`;
    viewport.style.height = `${Math.ceil(baseH * scale)}px`;
  };

  requestAnimationFrame(sesuaikanSkala);
  setTimeout(sesuaikanSkala, 120);
}

/**
 * Susun teks Faktur 80 kolom untuk printer Dot-Matrix (Epson LX-310 / LQ-310 / Continuous Form 9.5" x 5.5")
 * Format ringkas rata kolom ASCII agar menembus kertas rangkap NCR dengan cepat dan sejajar.
 */
export function susunTeksFakturDotMatrix(data, lebar = 80) {
  const pj = data.penjualan || {};
  const items = Array.isArray(data.items) ? data.items : [];
  const pembayaran = Array.isArray(data.pembayaran) ? data.pembayaran : [];
  const pel = data.pelanggan || null;
  const kasir = data.kasir || { nama: pj.kasir_nama || 'Kasir' };
  const toko = ambilInfoTokoDokumen(data);
  const ringBayar = hitungRingkasanBayarDokumen(data);

  const statusBayar = String(pj.status_bayar || 'lunas').toLowerCase();
  const labelStatus = ringBayar.statusRetur === 'penuh'
    ? 'DIRETUR PENUH'
    : (statusBayar === 'lunas' ? 'LUNAS' : (statusBayar === 'sebagian' ? 'BAYAR SEBAGIAN' : 'BELUM LUNAS / TEMPO'));

  const subtotal = Number(pj.subtotal || items.reduce((s, x) => s + Number(x.subtotal || 0), 0));
  const diskon = Number(pj.diskon || 0);
  const pajak = Number(pj.pajak || 0);
  const ongkir = Number(pj.ongkir || 0);
  const pembulatan = Number(pj.pembulatan || 0);
  const total = ringBayar.total;
  const bayar = ringBayar.bayarRiil;
  const kembalian = ringBayar.kembalian;
  const sisaTagihan = ringBayar.sisaTagihan;

  const bagianMetode = [];
  if (pembayaran.length > 0) {
    pembayaran.forEach((b) => {
      const mUp = String(b.metode || 'tunai').toUpperCase();
      bagianMetode.push(`${mUp === 'DEPOSIT' ? 'SALDO TITIPAN' : mUp} (${formatRupiah(b.jumlah)})`);
    });
  } else {
    bagianMetode.push(String(pj.metode_bayar || 'TUNAI').toUpperCase());
  }

  const potongPadKanan = (txt, w) => {
    const s = String(txt || '');
    return s.length >= w ? s.substring(0, w) : s + ' '.repeat(w - s.length);
  };
  const potongPadKiri = (txt, w) => {
    const s = String(txt || '');
    return s.length >= w ? s.substring(0, w) : ' '.repeat(w - s.length) + s;
  };
  const bungkus = (teks, w) => {
    const kata = String(teks || '').split(/\s+/).filter(Boolean);
    if (!kata.length) return [''];
    const out = [];
    let cur = '';
    kata.forEach((k) => {
      if (!cur) cur = k;
      else if (cur.length + 1 + k.length <= w) cur += ' ' + k;
      else { out.push(cur); cur = k; }
    });
    if (cur) out.push(cur);
    return out;
  };

  const lines = [];
  lines.push(formatDuaKolom((toko.nama || 'TOKO BANGUNAN').toUpperCase(), 'FAKTUR PENJUALAN', lebar));
  lines.push(formatDuaKolom(toko.alamat || '-', `No. Nota : ${pj.no_nota || '-'}`, lebar));
  lines.push(formatDuaKolom(toko.hp ? `Telp/WA: ${toko.hp}` : '', `Status   : [${labelStatus}]`, lebar));
  lines.push(buatGaris(lebar, '='));

  const pelNama = pel ? pel.nama : (pj.pelanggan_nama || 'Pelanggan Umum');
  const tglStr = formatTanggal(pj.tanggal || new Date(), true);
  lines.push(formatDuaKolom(`Pelanggan : ${pelNama}`, `Tanggal  : ${tglStr}`, lebar));
  lines.push(formatDuaKolom(`Telp/WA   : ${(pel && pel.hp) || pj.pelanggan_hp || '-'}`, `Kasir    : ${kasir.nama || 'Kasir'}`, lebar));
  const alamatPel = pj.alamat_kirim || (pel && pel.alamat) || '';
  if (alamatPel) {
    lines.push(`Alamat    : ${alamatPel}`.substring(0, lebar));
  }
  lines.push(buatGaris(lebar, '-'));

  // Kolom 80: No(3) + Sp(1) + Nama(29) + Sp(1) + Qty(11) + Sp(1) + Harga(12) + Sp(1) + Disk(9) + Sp(1) + Sub(11) = 80
  lines.push(
    potongPadKanan('No', 3) + ' ' +
    potongPadKanan('Nama Barang', 29) + ' ' +
    potongPadKiri('Qty/Sat', 11) + ' ' +
    potongPadKiri('Harga', 12) + ' ' +
    potongPadKiri('Diskon', 9) + ' ' +
    potongPadKiri('Subtotal', 11)
  );
  lines.push(buatGaris(lebar, '-'));

  items.forEach((it, idx) => {
    const namaLines = bungkus(it.nama || 'Barang', 29);
    const qtySat = `${formatQty(it.qty || 0)} ${String(it.satuan || '').substring(0, 4)}`.trim();
    const hrgStr = formatRupiah(it.harga || 0, false);
    const dskStr = Number(it.diskon || 0) > 0 ? '-' + formatRupiah(it.diskon, false) : '-';
    const subStr = formatRupiah(it.subtotal || 0, false);

    lines.push(
      potongPadKanan(String(idx + 1) + '.', 3) + ' ' +
      potongPadKanan(namaLines[0], 29) + ' ' +
      potongPadKiri(qtySat, 11) + ' ' +
      potongPadKiri(hrgStr, 12) + ' ' +
      potongPadKiri(dskStr, 9) + ' ' +
      potongPadKiri(subStr, 11)
    );
    for (let j = 1; j < namaLines.length; j++) {
      lines.push('    ' + namaLines[j]);
    }
    if (pj.pengiriman === 'dikirim' && it.qty_dibawa !== undefined) {
      const qTot = Number(it.qty || 0);
      const qBawa = Math.min(qTot, Math.max(0, Number(it.qty_dibawa)));
      const qSisa = Math.round(Math.max(0, qTot - qBawa) * 1000) / 1000;
      const ket = qSisa <= 0 ? '[Sudah Dibawa]' : (qBawa <= 0 ? '[Dikirim Toko]' : `[Bawa:${formatQty(qBawa)} Kirim:${formatQty(qSisa)}]`);
      lines.push('    ' + ket);
    }
  });

  lines.push(buatGaris(lebar, '-'));
  lines.push(formatDuaKolom(`Pembayaran: ${bagianMetode.join(', ')}`.substring(0, 45), formatDuaKolom('Subtotal', formatRupiah(subtotal), 32), lebar));
  if (diskon > 0) lines.push(formatDuaKolom('', formatDuaKolom('Total Diskon', '-' + formatRupiah(diskon), 32), lebar));
  if (pajak > 0) lines.push(formatDuaKolom('', formatDuaKolom('PPN / Pajak', formatRupiah(pajak), 32), lebar));
  if (ongkir > 0) lines.push(formatDuaKolom('', formatDuaKolom('Ongkos Kirim', formatRupiah(ongkir), 32), lebar));
  if (pembulatan !== 0) lines.push(formatDuaKolom('', formatDuaKolom('Pembulatan', formatRupiah(pembulatan), 32), lebar));

  const jtStr = sisaTagihan > 0 && ringBayar.jatuhTempo ? `Jatuh Tempo: ${formatTanggal(ringBayar.jatuhTempo)}` : '';
  lines.push(formatDuaKolom(jtStr, formatDuaKolom('GRAND TOTAL', formatRupiah(total), 32), lebar));
  if (ringBayar.totalRetur > 0) {
    lines.push(formatDuaKolom('', formatDuaKolom('Retur Disetujui', '-' + formatRupiah(ringBayar.totalRetur), 32), lebar));
    lines.push(formatDuaKolom('', formatDuaKolom('TOTAL BERSIH', formatRupiah(ringBayar.totalBersih), 32), lebar));
  }
  if (bayar > 0) lines.push(formatDuaKolom('', formatDuaKolom('Dibayar', formatRupiah(bayar), 32), lebar));
  if (sisaTagihan > 0) lines.push(formatDuaKolom('', formatDuaKolom('SISA TAGIHAN', formatRupiah(sisaTagihan), 32), lebar));
  if (kembalian > 0) lines.push(formatDuaKolom('', formatDuaKolom('Kembalian', formatRupiah(kembalian), 32), lebar));
  if (pj.catatan) lines.push(`Catatan: ${pj.catatan}`.substring(0, lebar));

  lines.push('');
  lines.push(formatDuaKolom('   Penerima / Pembeli', 'Hormat Kami   ', lebar));
  lines.push('');
  lines.push('');
  lines.push(formatDuaKolom(' ( ...................... )', `( ${String(toko.nama || 'Toko').substring(0, 22)} )`, lebar));
  const footerDot = bersihkanFooterWhiteLabel(toko.nota_footer, '');
  if (footerDot) {
    lines.push(buatGaris(lebar, '-'));
    String(footerDot).split('\n').forEach((f) => lines.push(f.substring(0, lebar)));
  }
  const wmDot = ambilWatermarkBasicDokumen();
  if (wmDot) {
    lines.push(wmDot.substring(0, lebar));
  }
  return lines.join('\n');
}

/**
 * Konversi teks faktur 80 kolom ke perintah biner Epson ESC/P (LX-310 / LQ-310 / Continuous Form 5.5 inch)
 */
export function teksKeEscPDotMatrix(teksFaktur, opsi = {}) {
  const bytes = [];
  // ESC @ (Reset), ESC 2 (1/6" line spacing), ESC P (10 CPI Draft), ESC C 33 (panjang halaman 5.5 inch = 33 baris)
  bytes.push(0x1b, 0x40, 0x1b, 0x32, 0x1b, 0x50, 0x1b, 0x43, 33);

  const baris = String(teksFaktur || '').split('\n');
  baris.forEach((line, idx) => {
    const trimmed = line.trim();
    const isBold = idx === 0 || /^(GRAND TOTAL|SISA TAGIHAN|TOTAL BERSIH)\b/i.test(trimmed) || trimmed.includes('GRAND TOTAL');
    if (isBold) bytes.push(0x1b, 0x45); // Bold ON
    for (let i = 0; i < line.length; i++) {
      const code = line.charCodeAt(i);
      bytes.push(code > 127 ? 63 : code);
    }
    if (isBold) bytes.push(0x1b, 0x46); // Bold OFF
    bytes.push(0x0d, 0x0a); // CRLF
  });

  if (opsi.formFeed !== false) {
    bytes.push(0x0c); // Form Feed (FF) maju tepat ke sobekan kertas continuous berikutnya
  }
  return new Uint8Array(bytes);
}

/** Cetak Faktur ke Printer Dot-Matrix USB (Draft Cepat ESC/P 80 Kolom) */
export async function cetakFakturDotMatrixUsb(dataStruk) {
  const teks = susunTeksFakturDotMatrix(dataStruk, 80);
  const bytes = teksKeEscPDotMatrix(teks, { formFeed: true });
  return await cetakDirectUsbDesktop(bytes, `${dataStruk?.penjualan?.no_nota || 'Faktur'} (Dot-Matrix)`);
}

/** Buka pratinjau & cetak Faktur Besar A5 (Proyek / Kontraktor / PDF / Dot-Matrix) */
export function cetakFakturA5(dataStruk) {
  const htmlDoc = buatHtmlFakturA5(dataStruk);
  const pj = dataStruk.penjualan || {};

  const modal = showModal({
    title: `Faktur Besar A5 — ${pj.no_nota || ''}`,
    size: 'lg',
    body: `
      <div class="stack" style="gap: var(--sp-3);">
        <div class="alert alert-info" style="font-size: var(--fs-xs); margin: 0; padding: 8px 12px;">
          ${ICONS.clipboard}
          <div>Format <strong>Faktur Resmi A5 Landscape</strong> siap dicetak grafis (Inkjet/Laser/PDF) atau mode cepat <strong>Draft ESC/P Dot-Matrix (Continuous Form)</strong> via USB Desktop.</div>
        </div>
        <div class="a5-preview-stage">
          <div class="a5-preview-viewport" id="vp-preview-faktur-a5">
            <iframe id="iframe-preview-faktur-a5" title="Pratinjau Faktur A5"></iframe>
          </div>
        </div>
      </div>
    `,
    footer: `
      <div class="row" style="width: 100%; justify-content: space-between; align-items: center; gap: var(--sp-2); flex-wrap: wrap;">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-tutup-faktur-a5">Tutup</button>
        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap; justify-content: flex-end; flex: 1;">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-print-faktur-dotmatrix" title="Cetak teks cepat Draft ESC/P 80 kolom (Epson LX-310 / LQ-310 Continuous Form)">
            ${ICONS.printer}
            <span>Dot-Matrix Draft (ESC/P)</span>
          </button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-print-faktur-a5-now" style="justify-content: center; gap: 6px;">
            ${ICONS.printer}
            <span>Cetak Grafis / PDF (A5)</span>
          </button>
        </div>
      </div>
    `
  });

  pasangPreviewA5Proporsional(modal.el, '#vp-preview-faktur-a5', '#iframe-preview-faktur-a5', htmlDoc);

  modal.el.querySelector('#btn-tutup-faktur-a5')?.addEventListener('click', () => modal.close());
  modal.el.querySelector('#btn-print-faktur-dotmatrix')?.addEventListener('click', async () => {
    await cetakFakturDotMatrixUsb(dataStruk);
  });
  modal.el.querySelector('#btn-print-faktur-a5-now')?.addEventListener('click', () => {
    cetakHtmlViaIframe(htmlDoc);
  });
}

/* ========================================================================== */
/* MODUL PENAWARAN HARGA / ESTIMASI RAB (A5 LANDSCAPE & WHATSAPP)             */
/* ========================================================================== */

/** Buat tautan WhatsApp rincian Penawaran Harga / Estimasi RAB ke pelanggan / mandor */
export function buatTautanWhatsAppPenawaran(rab, nomorHp = '') {
  const toko = ambilInfoTokoDokumen(rab);
  const items = Array.isArray(rab.items) ? rab.items : (Array.isArray(rab.items_json) ? rab.items_json : []);
  const berlakuTgl = rab.berlaku_sampai ? formatTanggal(rab.berlaku_sampai) : '-';

  let pesan = `*PENAWARAN HARGA / ESTIMASI RAB*\n`;
  pesan += `*${(toko.nama || 'TOKO BANGUNAN').toUpperCase()}*\n`;
  pesan += `No. RAB  : *${rab.no_penawaran || '-'}*\n`;
  if (rab.judul_proyek) pesan += `Proyek   : *${rab.judul_proyek}*\n`;
  pesan += `Kepada   : ${rab.pelanggan_nama || 'Bpk/Ibu Pelanggan'}\n`;
  pesan += `Tanggal  : ${formatTanggal(rab.tanggal || new Date())}\n`;
  pesan += `Berlaku  : s/d ${berlakuTgl}\n`;
  pesan += `--------------------------------\n`;

  items.forEach((it, idx) => {
    pesan += `${idx + 1}. ${it.nama}\n`;
    pesan += `   ${formatQty(it.qty)} ${it.satuan || ''} x ${formatRupiah(it.harga)} = *${formatRupiah(it.subtotal)}*\n`;
  });

  pesan += `--------------------------------\n`;
  if (Number(rab.diskon || 0) > 0) pesan += `Diskon       : -${formatRupiah(rab.diskon)}\n`;
  if (Number(rab.ongkir || 0) > 0) pesan += `Est. Ongkir  : ${formatRupiah(rab.ongkir)}\n`;
  pesan += `*ESTIMASI TOTAL : ${formatRupiah(rab.total || 0)}*\n`;
  if (rab.catatan) pesan += `\nCatatan: ${rab.catatan}\n`;
  pesan += `\n_Harga berlaku s/d ${berlakuTgl} dan dapat berubah sewaktu-waktu. Apabila setuju, silakan konfirmasi agar segera kami proses._`;
  if (toko.hp) pesan += `\nInfo & Order: ${toko.hp}`;

  let hpBersih = String(nomorHp || rab.pelanggan_hp || '').replace(/[^0-9]/g, '');
  if (hpBersih.startsWith('0')) hpBersih = '62' + hpBersih.substring(1);
  const encoded = encodeURIComponent(pesan);
  return hpBersih ? `https://wa.me/${hpBersih}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

/** Susun HTML Dokumen Penawaran Harga / Estimasi RAB ukuran A5 Landscape */
function buatHtmlPenawaranA5(rab) {
  const toko = ambilInfoTokoDokumen(rab);
  const items = Array.isArray(rab.items) ? rab.items : (Array.isArray(rab.items_json) ? rab.items_json : []);
  const subtotal = Number(rab.subtotal || items.reduce((s, x) => s + Number(x.subtotal || 0), 0));
  const diskon = Number(rab.diskon || 0);
  const ongkir = Number(rab.ongkir || 0);
  const total = Number(rab.total || 0);
  const berlakuTgl = rab.berlaku_sampai ? formatTanggal(rab.berlaku_sampai) : '-';

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>Penawaran Harga ${escapeHtml(rab.no_penawaran || '')}</title>
  <style>
    @page { size: A5 landscape; margin: 8mm; }
    * { box-sizing: border-box; }
    html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: Arial, Helvetica, sans-serif; color: #111827; margin: 0; padding: 0; font-size: 10.5px; line-height: 1.38; background: #ffffff; }
    .doc { width: 100%; max-width: 194mm; margin: 0 auto; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111827; padding-bottom: 7px; margin-bottom: 8px; }
    .toko-brand-row { display: flex; align-items: flex-start; gap: 8px; }
    .toko-logo-doc { width: 42px; height: 42px; object-fit: contain; border-radius: 4px; flex-shrink: 0; }
    .toko-nama { font-size: 16px; font-weight: 800; }
    .toko-sub { font-size: 9.5px; color: #374151; max-width: 95mm; white-space: pre-line; }
    .rab-hdr { text-align: right; }
    .rab-title { font-size: 15px; font-weight: 800; letter-spacing: 0.6px; }
    .rab-no { font-family: 'Courier New', monospace; font-weight: 700; font-size: 11px; margin-top: 2px; }
    .rab-badge { display: inline-block; margin-top: 3px; padding: 2px 8px; border: 1.5px solid #111827; font-size: 9px; font-weight: 800; }
    .meta-row-wrap { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 8px; font-size: 10px; }
    .meta-col { flex: 1; }
    .meta-item { display: flex; gap: 6px; margin-bottom: 2px; }
    .meta-lbl { width: 76px; color: #4b5563; flex-shrink: 0; }
    .meta-val { font-weight: 600; flex: 1; word-break: break-word; }
    table.keep-table { width: 100%; border-collapse: collapse; margin-bottom: 8px; font-size: 10px; }
    table.keep-table thead { display: table-header-group; }
    table.keep-table tr { page-break-inside: avoid; break-inside: avoid; }
    table.keep-table th { background: #f3f4f6; border: 1px solid #374151; padding: 4px 6px; text-align: left; font-weight: 700; }
    table.keep-table td { border: 1px solid #9ca3af; padding: 4px 6px; vertical-align: top; word-break: break-word; }
    .c { text-align: center; }
    .r { text-align: right; font-family: 'Courier New', monospace; white-space: nowrap; }
    .bottom-wrap { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; page-break-inside: avoid; break-inside: avoid; }
    .left-block { flex: 1.2; font-size: 9.5px; }
    .right-block { flex: 1; min-width: 62mm; }
    .sum-row { display: flex; justify-content: space-between; gap: 10px; padding: 2px 0; font-size: 10px; white-space: nowrap; }
    .sum-total { display: flex; justify-content: space-between; gap: 10px; padding: 5px 0; margin-top: 3px; border-top: 2px solid #111827; border-bottom: 2px solid #111827; font-size: 12px; font-weight: 800; white-space: nowrap; }
    .ttd-wrap { display: flex; justify-content: flex-start; gap: 24px; margin-top: 12px; text-align: center; }
    .ttd-box { width: 42mm; }
    .ttd-sp { height: 34px; }
    .ttd-ln { border-top: 1px solid #111827; padding-top: 2px; font-weight: 600; }
    .syarat { margin-top: 6px; font-size: 9px; color: #4b5563; border-left: 2px solid #9ca3af; padding-left: 6px; }
  </style>
</head>
<body>
  <div class="doc">
    <div class="hdr">
      <div class="toko-brand-row">
        ${toko.logo ? `<img class="toko-logo-doc" src="${escapeHtml(toko.logo)}" alt="Logo">` : ''}
        <div>
          <div class="toko-nama">${escapeHtml((toko.nama || 'TOKO BANGUNAN').toUpperCase())}</div>
          ${toko.alamat ? `<div class="toko-sub">${escapeHtml(toko.alamat)}</div>` : ''}
          ${toko.hp ? `<div class="toko-sub">Telp / WA: ${escapeHtml(toko.hp)}</div>` : ''}
        </div>
      </div>
      <div class="rab-hdr">
        <div class="rab-title">PENAWARAN HARGA / RAB</div>
        <div class="rab-no">${escapeHtml(rab.no_penawaran || '-')}</div>
        <div class="rab-badge">BERLAKU S/D ${escapeHtml(berlakuTgl.toUpperCase())}</div>
      </div>
    </div>

    <div class="meta-row-wrap">
      <div class="meta-col">
        <div class="meta-item"><span class="meta-lbl">Kepada Yth</span><span class="meta-val">${escapeHtml(rab.pelanggan_nama || 'Pelanggan Umum')}</span></div>
        ${rab.judul_proyek ? `<div class="meta-item"><span class="meta-lbl">Proyek / RAB</span><span class="meta-val">${escapeHtml(rab.judul_proyek)}</span></div>` : ''}
        ${rab.alamat_kirim ? `<div class="meta-item"><span class="meta-lbl">Alamat</span><span class="meta-val">${escapeHtml(rab.alamat_kirim)}</span></div>` : ''}
      </div>
      <div class="meta-col">
        <div class="meta-item"><span class="meta-lbl">Tanggal</span><span class="meta-val">${escapeHtml(formatTanggal(rab.tanggal || new Date()))}</span></div>
        <div class="meta-item"><span class="meta-lbl">Petugas</span><span class="meta-val">${escapeHtml(rab.kasir_nama || 'Admin')}</span></div>
        ${rab.pelanggan_hp ? `<div class="meta-item"><span class="meta-lbl">Telp / WA</span><span class="meta-val">${escapeHtml(rab.pelanggan_hp)}</span></div>` : ''}
      </div>
    </div>

    <table class="keep-table">
      <thead>
        <tr>
          <th class="c" style="width: 26px;">No</th>
          <th>Nama Barang / Material</th>
          <th class="r" style="width: 52px;">Qty</th>
          <th class="c" style="width: 55px;">Satuan</th>
          <th class="r" style="width: 82px;">Harga Satuan</th>
          <th class="r" style="width: 65px;">Diskon</th>
          <th class="r" style="width: 90px;">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        ${items.map((it, idx) => `
          <tr>
            <td class="c">${idx + 1}</td>
            <td><strong>${escapeHtml(it.nama || 'Barang')}</strong></td>
            <td class="r">${formatQty(it.qty || 0)}</td>
            <td class="c">${escapeHtml(it.satuan || '-')}</td>
            <td class="r">${formatRupiah(it.harga || 0)}</td>
            <td class="r">${Number(it.diskon || 0) > 0 ? '-' + formatRupiah(it.diskon) : '-'}</td>
            <td class="r"><strong>${formatRupiah(it.subtotal || 0)}</strong></td>
          </tr>
        `).join('')}
      </tbody>
    </table>

    <div class="bottom-wrap">
      <div class="left-block">
        ${rab.catatan ? `<div><strong>Catatan:</strong> ${escapeHtml(rab.catatan)}</div>` : ''}
        <div class="syarat">
          Penawaran harga ini bukan bukti pembayaran &amp; belum memotong stok.<br>
          Harga berlaku hingga <strong>${escapeHtml(berlakuTgl)}</strong> dan sewaktu-waktu dapat berubah mengikuti harga bahan bangunan.
        </div>
        <div class="ttd-wrap">
          <div class="ttd-box">
            <div>Hormat Kami,</div>
            <div class="ttd-sp"></div>
            <div class="ttd-ln">${escapeHtml(toko.nama || 'Toko')}</div>
          </div>
        </div>
      </div>

      <div class="right-block">
        <div class="sum-row"><span>Subtotal Estimasi</span><span class="r">${formatRupiah(subtotal)}</span></div>
        ${diskon > 0 ? `<div class="sum-row"><span>Diskon</span><span class="r">-${formatRupiah(diskon)}</span></div>` : ''}
        ${ongkir > 0 ? `<div class="sum-row"><span>Estimasi Ongkir</span><span class="r">${formatRupiah(ongkir)}</span></div>` : ''}
        <div class="sum-total"><span>TOTAL ESTIMASI</span><span class="r">${formatRupiah(total)}</span></div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

/** Buka pratinjau & cetak Penawaran Harga / Estimasi RAB A5 */
export function cetakPenawaranA5(rab) {
  const htmlDoc = buatHtmlPenawaranA5(rab);
  const modal = showModal({
    title: `Penawaran Harga A5 — ${rab.no_penawaran || ''}`,
    size: 'lg',
    body: `
      <div class="stack" style="gap: var(--sp-3);">
        <div class="alert alert-info" style="font-size: var(--fs-xs); margin: 0; padding: 8px 12px;">
          ${ICONS.clipboard}
          <div>Dokumen <strong>Penawaran Harga / RAB (A5 Landscape)</strong> siap dicetak atau disimpan menjadi file PDF untuk dikirim ke kontraktor/proyek.</div>
        </div>
        <div class="a5-preview-stage">
          <div class="a5-preview-viewport" id="vp-preview-rab-a5">
            <iframe id="iframe-preview-rab-a5" title="Pratinjau Penawaran A5"></iframe>
          </div>
        </div>
      </div>
    `,
    footer: `
      <div class="row" style="width: 100%; justify-content: space-between; align-items: center; gap: var(--sp-2);">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-tutup-rab-a5">Tutup</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-print-rab-a5-now" style="flex: 1; max-width: 240px; justify-content: center; gap: 6px;">
          ${ICONS.printer}
          <span>Cetak / Simpan PDF (A5)</span>
        </button>
      </div>
    `
  });

  pasangPreviewA5Proporsional(modal.el, '#vp-preview-rab-a5', '#iframe-preview-rab-a5', htmlDoc);

  modal.el.querySelector('#btn-tutup-rab-a5')?.addEventListener('click', () => modal.close());
  modal.el.querySelector('#btn-print-rab-a5-now')?.addEventListener('click', () => cetakHtmlViaIframe(htmlDoc));
}

/** Modal hasil setelah membuat Penawaran Harga / RAB (langsung bisa Cetak A5 atau Kirim WA) */
export function bukaModalHasilPenawaran(rab) {
  const modal = showModal({
    title: 'Penawaran Harga / RAB Tersimpan!',
    size: 'sm',
    body: `
      <div class="stack" style="gap: var(--sp-3); text-align: center;">
        <div style="display: flex; justify-content: center; color: var(--success);">
          <div style="width: 42px; height: 42px;">${ICONS.checkCircle}</div>
        </div>
        <div>
          <div class="text-xs text-muted">NOMOR PENAWARAN HARGA</div>
          <div class="fw-bold mono text-lg">${escapeHtml(rab.no_penawaran || '-')}</div>
          ${rab.judul_proyek ? `<div class="text-sm fw-semibold" style="margin-top: 2px;">${escapeHtml(rab.judul_proyek)}</div>` : ''}
          <div class="text-xs text-muted" style="margin-top: 2px;">Kepada: <strong>${escapeHtml(rab.pelanggan_nama || 'Pelanggan Umum')}</strong></div>
          <div class="text-sm fw-bold mono" style="color: var(--primary); margin-top: 4px;">Estimasi: ${formatRupiah(rab.total || 0)}</div>
          <div class="text-xs text-muted">Stok tidak dipotong • Bisa dikonversi 1-klik ke kasir di menu Pending/RAB</div>
        </div>
        <div class="stack" style="gap: var(--sp-2);">
          <button type="button" class="btn btn-primary btn-sm" id="btn-rab-hasil-a5" style="width: 100%; justify-content: center; gap: 6px;">
            ${ICONS.printer}
            <span>Cetak / Simpan PDF Penawaran (A5)</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-rab-hasil-wa" style="width: 100%; justify-content: center; gap: 6px;">
            ${ICONS.messageCircle}
            <span>Kirim Penawaran via WhatsApp</span>
          </button>
        </div>
      </div>
    `,
    footer: `
      <div class="row" style="width: 100%; justify-content: flex-end;">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-rab-hasil-tutup">Selesai</button>
      </div>
    `
  });

  modal.el.querySelector('#btn-rab-hasil-a5')?.addEventListener('click', () => cetakPenawaranA5(rab));
  modal.el.querySelector('#btn-rab-hasil-wa')?.addEventListener('click', () => {
    bukaTautanEksternal(buatTautanWhatsAppPenawaran(rab, rab.pelanggan_hp || ''));
  });
  modal.el.querySelector('#btn-rab-hasil-tutup')?.addEventListener('click', () => modal.close());
}

/**
 * Susun teks polos Bon Pengambilan / Mutasi Stok Gudang (58mm / 80mm)
 * @param {Object} mutasi
 * @param {'58'|'80'} [ukuran='58']
 * @returns {string}
 */
export function susunTeksBonMutasiGudang(mutasi, ukuran = '58') {
  const lebar = LEBAR_KERTAS[ukuran] || 32;
  const toko = ambilInfoTokoDokumen({});
  const items = Array.isArray(mutasi?.items) ? mutasi.items : (Array.isArray(mutasi?.items_json) ? mutasi.items_json : []);
  const labelArah = mutasi?.arah === 'toko_ke_gudang' ? 'TOKO -> GUDANG' : 'GUDANG -> TOKO';

  const baris = [];
  baris.push(formatTengah((toko.nama || 'TOKO').toUpperCase(), lebar));
  baris.push(buatGaris(lebar, '='));
  baris.push(formatTengah('BON PENGAMBILAN / MUTASI STOK', lebar));
  baris.push(formatTengah(labelArah, lebar));
  baris.push(buatGaris(lebar, '-'));
  baris.push(...bungkusTeksLebar('No Mutasi: ' + (mutasi?.no_mutasi || '-'), lebar, 2));
  baris.push(...bungkusTeksLebar('Tanggal  : ' + formatTanggal(mutasi?.tanggal, true), lebar, 2));
  baris.push(...bungkusTeksLebar('Petugas  : ' + (mutasi?.petugas_nama || store.get('user')?.nama || 'Petugas'), lebar, 2));
  if (mutasi?.pembawa) baris.push(...bungkusTeksLebar('Pembawa  : ' + mutasi.pembawa, lebar, 2));
  baris.push(buatGaris(lebar, '-'));

  items.forEach((it, i) => {
    baris.push(...bungkusTeksLebar(`${i + 1}. ${it.nama || 'Barang'}`, lebar, 3));
    const qtyLabel = `${formatQty(it.qty)} ${it.satuan || ''}`;
    const infoDasar = Number(it.faktor || 1) > 1 ? `(${formatQty(it.qty_dasar)} ${it.satuan_dasar || ''})` : '';
    baris.push(formatDuaKolom('   Ambil: ' + qtyLabel, infoDasar, lebar));
  });

  baris.push(buatGaris(lebar, '-'));
  baris.push(formatDuaKolom('Total Jenis', `${items.length} barang`, lebar));
  baris.push(formatDuaKolom('Total Unit Dasar', `${formatQty(mutasi?.total_qty_dasar || 0)}`, lebar));
  if (mutasi?.catatan) {
    baris.push(buatGaris(lebar, '-'));
    baris.push(...bungkusTeksLebar('Catatan: ' + mutasi.catatan, lebar, 2));
  }
  baris.push(buatGaris(lebar, '='));
  baris.push(formatDuaKolom('Petugas Gudang', 'Penerima/Kasir', lebar));
  baris.push('');
  baris.push(formatDuaKolom('(............)', '(............)', lebar));
  baris.push('');
  return baris.join('\n');
}

/**
 * Buka pratinjau & cetak Bon Pengambilan / Mutasi Stok Gudang (58mm / 80mm / Direct USB)
 * @param {Object} mutasi
 */
export function cetakBonMutasiGudang(mutasi) {
  const ukuranDefault = String(store.get('pengaturan')?.printer_ukuran || '58') === '80' ? '80' : '58';
  let ukuranAktif = ukuranDefault;

  const buatBodyBon = (uk) => {
    const teks = susunTeksBonMutasiGudang(mutasi, uk);
    const logoHtml = buatBlokLogoThermalHtml(ambilInfoTokoDokumen({}));
    return `${logoHtml}<pre class="rcpt-pre">${escapeHtml(teks)}</pre>`;
  };

  const modal = showModal({
    title: `Bon Pengambilan Gudang — ${mutasi?.no_mutasi || ''}`,
    size: 'md',
    body: `
      <div class="stack" style="gap: var(--sp-3);">
        <div class="row-between items-center" style="gap: var(--sp-2); flex-wrap: wrap;">
          <div class="row items-center" style="gap: var(--sp-2);">
            <span class="text-xs text-muted">Lebar Kertas Thermal:</span>
            <span class="badge badge-neutral text-2xs font-mono" id="badge-kolom-bon">${LEBAR_KERTAS[ukuranAktif] || 32} kolom</span>
          </div>
          <div class="row" style="gap: 4px;">
            <button type="button" class="btn btn-xs ${ukuranAktif === '58' ? 'btn-primary' : 'btn-secondary'} btn-uk-bon" data-uk="58">58mm</button>
            <button type="button" class="btn btn-xs ${ukuranAktif === '80' ? 'btn-primary' : 'btn-secondary'} btn-uk-bon" data-uk="80">80mm</button>
          </div>
        </div>
        <div class="thermal-preview-stage">
          <pre id="pre-bon-gudang" class="thermal-preview-paper mono">${escapeHtml(susunTeksBonMutasiGudang(mutasi, ukuranAktif))}</pre>
        </div>
      </div>
    `,
    footer: `
      <div class="row-between" style="width: 100%; gap: var(--sp-2); flex-wrap: wrap;">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-bon-tutup">Tutup</button>
        <div class="row" style="gap: 6px;">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-bon-usb" title="Cetak Direct USB ESC/POS">USB Direct</button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-bon-print" style="display: inline-flex; align-items: center; gap: 6px;">
            ${ICONS.printer}
            <span>Cetak Bon</span>
          </button>
        </div>
      </div>
    `
  });

  const preEl = modal.el.querySelector('#pre-bon-gudang');
  const badgeKolom = modal.el.querySelector('#badge-kolom-bon');
  modal.el.querySelectorAll('.btn-uk-bon').forEach((btn) => {
    btn.addEventListener('click', () => {
      ukuranAktif = btn.getAttribute('data-uk') || '58';
      modal.el.querySelectorAll('.btn-uk-bon').forEach((b) => {
        b.className = `btn btn-xs ${b.getAttribute('data-uk') === ukuranAktif ? 'btn-primary' : 'btn-secondary'} btn-uk-bon`;
      });
      if (badgeKolom) badgeKolom.textContent = `${LEBAR_KERTAS[ukuranAktif] || 32} kolom`;
      if (preEl) preEl.textContent = susunTeksBonMutasiGudang(mutasi, ukuranAktif);
    });
  });

  modal.el.querySelector('#btn-bon-tutup')?.addEventListener('click', () => modal.close());
  modal.el.querySelector('#btn-bon-print')?.addEventListener('click', () => {
    cetakHtmlThermalAutoHeight(`Bon Gudang ${mutasi?.no_mutasi || ''}`, buatBodyBon(ukuranAktif), ukuranAktif);
  });
  modal.el.querySelector('#btn-bon-usb')?.addEventListener('click', async () => {
    const bytes = await teksKeEscPosDenganLogo(susunTeksBonMutasiGudang(mutasi, ukuranAktif), { ukuran: ukuranAktif });
    await cetakDirectUsbDesktop(bytes, mutasi?.no_mutasi || 'Bon Gudang');
  });
}

/* ========================================================================== */
/* SLIP GAJI PEGAWAI (THERMAL 58/80mm, PDF A5 FORMAL, & WHATSAPP 1-KLIK)      */
/* ========================================================================== */

function formatLabelSkemaGaji_(skema) {
  const s = String(skema || 'harian').toLowerCase();
  if (s === 'bulanan') return 'Bulanan';
  if (s === 'mingguan') return 'Mingguan';
  return 'Harian';
}

function formatLabelSumberKasGaji_(sumber) {
  const s = String(sumber || 'kas_toko').toLowerCase();
  if (s === 'kas_kasir') return 'Kas Laci Kasir';
  if (s === 'bank') return 'Transfer Bank';
  return 'Kas Utama Toko';
}

/**
 * Susun teks polos Slip Gaji Pegawai untuk printer thermal 58mm / 80mm.
 */
export function susunTeksSlipGaji(slip, ukuran = '58') {
  const lebar = LEBAR_KERTAS[ukuran] || 32;
  const toko = ambilInfoTokoDokumen({});
  const bonusList = Array.isArray(slip?.bonus_list)
    ? slip.bonus_list
    : (Array.isArray(slip?.bonus_json) ? slip.bonus_json : []);
  const potonganList = Array.isArray(slip?.potongan_list)
    ? slip.potongan_list
    : (Array.isArray(slip?.potongan_json) ? slip.potongan_json : []);

  const baris = [];
  baris.push(formatTengah((toko.nama || 'TOKO BANGUNAN').toUpperCase(), lebar));
  if (toko.alamat) baris.push(formatTengah(toko.alamat, lebar));
  baris.push(buatGaris(lebar, '='));
  baris.push(formatTengah('SLIP GAJI PEGAWAI', lebar));
  baris.push(buatGaris(lebar, '-'));
  baris.push(...bungkusTeksLebar('No Slip : ' + (slip?.no_slip || '-'), lebar, 10));
  baris.push(...bungkusTeksLebar('Nama    : ' + (slip?.pegawai_nama || '-'), lebar, 10));
  baris.push(...bungkusTeksLebar('Jabatan : ' + (slip?.jabatan || '-'), lebar, 10));
  baris.push(...bungkusTeksLebar('Periode : ' + (slip?.periode_label || '-'), lebar, 10));
  baris.push(...bungkusTeksLebar('Skema   : ' + formatLabelSkemaGaji_(slip?.periode_tipe || slip?.skema_gaji), lebar, 10));
  baris.push('Status  : ' + (slip?.status_bayar === 'lunas' ? 'LUNAS' : 'DRAFT'));
  baris.push(buatGaris(lebar, '-'));
  baris.push('REKAP KEHADIRAN:');
  baris.push(formatDuaKolom('Hadir / 1/2 Hari', `${slip?.hari_hadir || 0} hr / ${slip?.hari_setengah || 0} hr`, lebar));
  baris.push(formatDuaKolom('Terlambat', `${slip?.hari_terlambat || 0}x (${slip?.total_telat_menit || 0} mnt)`, lebar));
  baris.push(formatDuaKolom('Izin/Sakit/Alpha', `${slip?.hari_izin || 0}/${slip?.hari_sakit || 0}/${slip?.hari_alpha || 0} hr`, lebar));
  if ((Number(slip?.total_lembur_jam) || 0) > 0) {
    baris.push(formatDuaKolom('Total Lembur', `${slip.total_lembur_jam} jam`, lebar));
  }
  baris.push(buatGaris(lebar, '-'));
  baris.push('PENGHASILAN:');
  baris.push(formatDuaKolom('Gaji Pokok', formatRupiah(slip?.gaji_pokok || 0), lebar));
  if ((Number(slip?.uang_makan) || 0) > 0) {
    baris.push(formatDuaKolom('Uang Makan', formatRupiah(slip.uang_makan), lebar));
  }
  if ((Number(slip?.lembur_nominal) || 0) > 0) {
    baris.push(formatDuaKolom('Upah Lembur', formatRupiah(slip.lembur_nominal), lebar));
  }
  bonusList.forEach((b) => {
    baris.push(formatDuaKolom('+ ' + String(b.nama || 'Bonus').slice(0, lebar - 14), formatRupiah(b.nominal || 0), lebar));
  });
  baris.push(formatDuaKolom('Total Kotor', formatRupiah(slip?.total_kotor || 0), lebar));

  const kasbonPotongList = Array.isArray(slip?.kasbon_potong_list)
    ? slip.kasbon_potong_list
    : (Array.isArray(slip?.kasbon_potong_json) ? slip.kasbon_potong_json : []);
  if (potonganList.length > 0 || kasbonPotongList.length > 0 || (Number(slip?.potongan_total) || 0) > 0) {
    baris.push(buatGaris(lebar, '-'));
    baris.push('POTONGAN / KASBON:');
    kasbonPotongList.forEach((kb) => {
      const lblKb = 'Kasbon ' + String(kb.no_kasbon || '').slice(-9);
      baris.push(formatDuaKolom('- ' + lblKb.slice(0, lebar - 14), formatRupiah(kb.nominal || 0), lebar));
    });
    potonganList.forEach((pt) => {
      baris.push(formatDuaKolom('- ' + String(pt.nama || 'Potongan').slice(0, lebar - 14), formatRupiah(pt.nominal || 0), lebar));
    });
    if (potonganList.length === 0 && kasbonPotongList.length === 0) {
      baris.push(formatDuaKolom('Total Potongan', formatRupiah(slip.potongan_total), lebar));
    }
  }

  baris.push(buatGaris(lebar, '='));
  baris.push(formatDuaKolom('TERIMA BERSIH', formatRupiah(slip?.total_bersih || 0), lebar));
  baris.push(buatGaris(lebar, '='));
  if (slip?.status_bayar === 'lunas') {
    baris.push(...bungkusTeksLebar('Dibayar : ' + formatTanggal(slip?.tanggal_bayar || slip?.created_at, true), lebar, 10));
    baris.push(...bungkusTeksLebar('Sumber  : ' + formatLabelSumberKasGaji_(slip?.sumber_dana), lebar, 10));
  }
  if (slip?.catatan) baris.push(...bungkusTeksLebar('Catatan : ' + slip.catatan, lebar, 10));
  baris.push('');
  baris.push(formatDuaKolom('Penerima', 'Owner/Toko', lebar));
  baris.push('');
  baris.push(formatDuaKolom('(..........)', '(..........)', lebar));
  baris.push('');
  return baris.join('\n');
}

/**
 * Buat tautan WhatsApp Slip Gaji siap kirim ke HP pegawai.
 */
export function buatTautanWhatsAppSlipGaji(slip, nomorHp = '') {
  const toko = ambilInfoTokoDokumen({});
  const bonusList = Array.isArray(slip?.bonus_list)
    ? slip.bonus_list
    : (Array.isArray(slip?.bonus_json) ? slip.bonus_json : []);
  const potonganList = Array.isArray(slip?.potongan_list)
    ? slip.potongan_list
    : (Array.isArray(slip?.potongan_json) ? slip.potongan_json : []);

  const lines = [
    `*SLIP GAJI PEGAWAI — ${toko.nama || 'TOKO BANGUNAN'}*`,
    `No. Slip: ${slip?.no_slip || '-'}`,
    `Nama: *${slip?.pegawai_nama || '-'}* (${slip?.jabatan || '-'})`,
    `Periode: ${slip?.periode_label || '-'} (${formatLabelSkemaGaji_(slip?.periode_tipe || slip?.skema_gaji)})`,
    `Kehadiran: Hadir ${slip?.hari_hadir || 0} hr, 1/2 Hari ${slip?.hari_setengah || 0} hr, Telat ${slip?.hari_terlambat || 0}x, Lembur ${slip?.total_lembur_jam || 0} jam`,
    '',
    '*Rincian Penghasilan:*',
    `- Gaji Pokok: ${formatRupiah(slip?.gaji_pokok || 0)}`
  ];
  if ((Number(slip?.uang_makan) || 0) > 0) lines.push(`- Uang Makan: ${formatRupiah(slip.uang_makan)}`);
  if ((Number(slip?.lembur_nominal) || 0) > 0) lines.push(`- Upah Lembur: ${formatRupiah(slip.lembur_nominal)}`);
  bonusList.forEach((b) => lines.push(`- Bonus (${b.nama}): ${formatRupiah(b.nominal || 0)}`));
  const kasbonPotongList = Array.isArray(slip?.kasbon_potong_list)
    ? slip.kasbon_potong_list
    : (Array.isArray(slip?.kasbon_potong_json) ? slip.kasbon_potong_json : []);
  if (potonganList.length > 0 || kasbonPotongList.length > 0) {
    lines.push('', '*Potongan / Kasbon:*');
    kasbonPotongList.forEach((kb) => lines.push(`- Potong Kasbon (${kb.no_kasbon || 'Kasbon'}): -${formatRupiah(kb.nominal || 0)}`));
    potonganList.forEach((pt) => lines.push(`- ${pt.nama}: -${formatRupiah(pt.nominal || 0)}`));
  }
  lines.push(
    '',
    `*TOTAL DITERIMA: ${formatRupiah(slip?.total_bersih || 0)}*`,
    `Status: ${slip?.status_bayar === 'lunas' ? 'LUNAS DIBAYAR' : 'DRAFT'}`
  );
  if (slip?.catatan) lines.push(`Catatan: ${slip.catatan}`);
  lines.push('', 'Terima kasih atas kerja keras dan dedikasinya!');

  let hpClean = String(nomorHp || slip?.pegawai_hp || '').replace(/\D/g, '');
  if (hpClean.startsWith('0')) hpClean = '62' + hpClean.slice(1);
  else if (hpClean.startsWith('8')) hpClean = '62' + hpClean;
  const base = hpClean ? `https://wa.me/${hpClean}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(lines.join('\n'))}`;
}

/**
 * Bangun dokumen HTML formal Slip Gaji A5 siap cetak / simpan PDF.
 */
function buatHtmlSlipGajiA5(slip) {
  const toko = ambilInfoTokoDokumen({});
  const bonusList = Array.isArray(slip?.bonus_list)
    ? slip.bonus_list
    : (Array.isArray(slip?.bonus_json) ? slip.bonus_json : []);
  const potonganList = Array.isArray(slip?.potongan_list)
    ? slip.potongan_list
    : (Array.isArray(slip?.potongan_json) ? slip.potongan_json : []);

  const rowsPenghasilan = [
    `<tr><td>Gaji Pokok (${formatLabelSkemaGaji_(slip?.periode_tipe || slip?.skema_gaji)})</td><td class="num">${formatRupiah(slip?.gaji_pokok || 0)}</td></tr>`
  ];
  if ((Number(slip?.uang_makan) || 0) > 0) {
    rowsPenghasilan.push(`<tr><td>Uang Makan (${(slip?.hari_hadir || 0) + (slip?.hari_setengah || 0)} hari masuk)</td><td class="num">${formatRupiah(slip.uang_makan)}</td></tr>`);
  }
  if ((Number(slip?.lembur_nominal) || 0) > 0) {
    rowsPenghasilan.push(`<tr><td>Upah Lembur (${slip?.total_lembur_jam || 0} jam)</td><td class="num">${formatRupiah(slip.lembur_nominal)}</td></tr>`);
  }
  bonusList.forEach((b) => {
    rowsPenghasilan.push(`<tr><td>Bonus — ${escapeHtml(b.nama || 'Bonus')}</td><td class="num">${formatRupiah(b.nominal || 0)}</td></tr>`);
  });

  const kasbonPotongList = Array.isArray(slip?.kasbon_potong_list)
    ? slip.kasbon_potong_list
    : (Array.isArray(slip?.kasbon_potong_json) ? slip.kasbon_potong_json : []);

  const rowsPotonganArr = [];
  kasbonPotongList.forEach((kb) => {
    rowsPotonganArr.push(`<tr><td>Potong Kasbon (${escapeHtml(kb.no_kasbon || 'Kasbon')})</td><td class="num neg">- ${formatRupiah(kb.nominal || 0)}</td></tr>`);
  });
  potonganList.forEach((pt) => {
    rowsPotonganArr.push(`<tr><td>${escapeHtml(pt.nama || 'Potongan')}</td><td class="num neg">- ${formatRupiah(pt.nominal || 0)}</td></tr>`);
  });
  const rowsPotongan = rowsPotonganArr.length > 0
    ? rowsPotonganArr.join('')
    : `<tr><td class="muted">Tidak ada potongan / kasbon</td><td class="num muted">Rp 0</td></tr>`;

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>Slip Gaji ${escapeHtml(slip?.no_slip || '')}</title>
<style>
  @page { size: A5 portrait; margin: 10mm; }
  * { box-sizing: border-box; }
  html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; font-size: 11px; line-height: 1.45; background: #fff; }
  .sheet { max-width: 128mm; margin: 0 auto; border: 1.5px solid #cbd5e1; border-radius: 6px; padding: 14px 16px; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 10px; gap: 10px; }
  .brand { display: flex; align-items: center; gap: 10px; }
  .brand img { width: 42px; height: 42px; border-radius: 6px; object-fit: contain; border: 1px solid #e2e8f0; flex-shrink: 0; }
  .brand h1 { margin: 0; font-size: 14px; text-transform: uppercase; letter-spacing: 0.02em; }
  .brand p { margin: 2px 0 0; font-size: 9.5px; color: #475569; }
  .doc-tag { text-align: right; flex-shrink: 0; }
  .doc-tag .title { font-size: 13px; font-weight: 700; color: #c2410c; letter-spacing: 0.04em; }
  .doc-tag .no { font-family: monospace; font-size: 10px; color: #334155; margin-top: 2px; }
  .pill { display: inline-block; margin-top: 4px; padding: 2px 8px; border-radius: 999px; font-size: 9px; font-weight: 700; background: ${slip?.status_bayar === 'lunas' ? '#dcfce7' : '#fef3c7'}; color: ${slip?.status_bayar === 'lunas' ? '#166534' : '#92400e'}; }
  .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 5px; padding: 8px 10px; margin-bottom: 10px; }
  .meta-row { display: flex; justify-content: space-between; gap: 8px; font-size: 10.5px; }
  .meta-row span { color: #64748b; }
  .absen-bar { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
  .absen-chip { border: 1px solid #cbd5e1; border-radius: 4px; padding: 3px 7px; font-size: 9.5px; background: #fff; }
  .sec-title { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #475569; margin: 10px 0 4px; }
  table { width: 100%; border-collapse: collapse; }
  tr { page-break-inside: avoid; break-inside: avoid; }
  td { padding: 5px 6px; border-bottom: 1px solid #e2e8f0; }
  td.num { text-align: right; font-family: monospace; font-weight: 600; white-space: nowrap; }
  td.neg { color: #dc2626; }
  td.muted { color: #94a3b8; font-weight: 400; }
  .total-box { margin-top: 12px; padding: 10px 12px; background: #fff4e6; border: 1.5px solid #c2410c; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; page-break-inside: avoid; break-inside: avoid; }
  .total-box .lbl { font-size: 11px; font-weight: 700; color: #7c2d12; text-transform: uppercase; }
  .total-box .val { font-size: 16px; font-weight: 700; font-family: monospace; color: #c2410c; }
  .note { margin-top: 8px; font-size: 10px; color: #475569; }
  .sign { margin-top: 22px; display: grid; grid-template-columns: 1fr 1fr; gap: 20px; text-align: center; page-break-inside: avoid; break-inside: avoid; }
  .sign-line { margin-top: 42px; border-top: 1px solid #64748b; padding-top: 4px; font-weight: 600; font-size: 10.5px; }
</style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <div class="brand">
        ${toko.logo ? `<img src="${escapeHtml(toko.logo)}" alt="Logo">` : ''}
        <div>
          <h1>${escapeHtml(toko.nama || 'Toko Bangunan')}</h1>
          ${toko.alamat ? `<p>${escapeHtml(toko.alamat)}</p>` : ''}
          ${toko.hp ? `<p>Telp/WA: ${escapeHtml(toko.hp)}</p>` : ''}
        </div>
      </div>
      <div class="doc-tag">
        <div class="title">SLIP GAJI PEGAWAI</div>
        <div class="no">${escapeHtml(slip?.no_slip || '-')}</div>
        <span class="pill">${slip?.status_bayar === 'lunas' ? 'LUNAS DIBAYAR' : 'DRAFT'}</span>
      </div>
    </div>

    <div class="meta">
      <div class="meta-row"><span>Nama Pegawai</span><strong>${escapeHtml(slip?.pegawai_nama || '-')}</strong></div>
      <div class="meta-row"><span>Periode</span><strong>${escapeHtml(slip?.periode_label || '-')}</strong></div>
      <div class="meta-row"><span>Jabatan</span><strong>${escapeHtml(slip?.jabatan || '-')}</strong></div>
      <div class="meta-row"><span>Skema Gaji</span><strong>${escapeHtml(formatLabelSkemaGaji_(slip?.periode_tipe || slip?.skema_gaji))}</strong></div>
      <div class="meta-row"><span>Rentang Tanggal</span><strong>${escapeHtml(slip?.tgl_mulai || '-')} s/d ${escapeHtml(slip?.tgl_selesai || '-')}</strong></div>
      <div class="meta-row"><span>Sumber Dana</span><strong>${escapeHtml(formatLabelSumberKasGaji_(slip?.sumber_dana))}</strong></div>
    </div>

    <div class="absen-bar">
      <span class="absen-chip">Hadir: <strong>${slip?.hari_hadir || 0} hr</strong></span>
      <span class="absen-chip">1/2 Hari: <strong>${slip?.hari_setengah || 0} hr</strong></span>
      <span class="absen-chip">Terlambat: <strong>${slip?.hari_terlambat || 0}x (${slip?.total_telat_menit || 0} mnt)</strong></span>
      <span class="absen-chip">Izin/Sakit/Alpha: <strong>${slip?.hari_izin || 0}/${slip?.hari_sakit || 0}/${slip?.hari_alpha || 0}</strong></span>
      <span class="absen-chip">Lembur: <strong>${slip?.total_lembur_jam || 0} jam</strong></span>
    </div>

    <div class="sec-title">A. Rincian Penghasilan &amp; Bonus</div>
    <table>
      ${rowsPenghasilan.join('')}
      <tr><td><strong>Total Penghasilan Kotor</strong></td><td class="num"><strong>${formatRupiah(slip?.total_kotor || 0)}</strong></td></tr>
    </table>

    <div class="sec-title">B. Rincian Potongan &amp; Kasbon</div>
    <table>
      ${rowsPotongan}
      <tr><td><strong>Total Potongan</strong></td><td class="num neg"><strong>- ${formatRupiah(slip?.potongan_total || 0)}</strong></td></tr>
    </table>

    <div class="total-box">
      <div class="lbl">Total Gaji Diterima (Take Home Pay)</div>
      <div class="val">${formatRupiah(slip?.total_bersih || 0)}</div>
    </div>

    ${slip?.catatan ? `<div class="note"><strong>Catatan:</strong> ${escapeHtml(slip.catatan)}</div>` : ''}

    <div class="sign">
      <div>
        <div style="color:#64748b;font-size:10px;">Diterima Oleh,</div>
        <div class="sign-line">${escapeHtml(slip?.pegawai_nama || 'Pegawai')}</div>
      </div>
      <div>
        <div style="color:#64748b;font-size:10px;">Disetujui / Dibayar Oleh,</div>
        <div class="sign-line">${escapeHtml(toko.nama || 'Owner Toko')}</div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Cetak / simpan Slip Gaji format PDF A5 formal.
 */
export function cetakSlipGajiA5(slip) {
  cetakHtmlViaIframe(buatHtmlSlipGajiA5(slip), `Slip-Gaji-${slip?.no_slip || 'Pegawai'}`);
}

/**
 * Modal Pilihan Cetak & Kirim Slip Gaji (PDF A5, Thermal 58/80mm USB/RawBT/BT, & WhatsApp).
 */
export function bukaModalCetakSlipGaji(slip) {
  const ukuranDefault = String(store.get('pengaturan')?.printer_ukuran || '58') === '80' ? '80' : '58';
  let ukuranAktif = ukuranDefault;

  const buatBodyThermalSlip = (uk) => {
    const teks = susunTeksSlipGaji(slip, uk);
    const logoHtml = buatBlokLogoThermalHtml(ambilInfoTokoDokumen({}));
    return `${logoHtml}<pre class="rcpt-pre">${escapeHtml(teks)}</pre>`;
  };

  const modal = showModal({
    title: `Slip Gaji — ${slip?.pegawai_nama || ''}`,
    size: 'md',
    body: `
      <div class="stack" style="gap: var(--sp-3);">
        <div class="row-between items-center" style="gap: var(--sp-2); flex-wrap: wrap;">
          <div class="text-xs text-muted">
            No. <strong class="mono">${escapeHtml(slip?.no_slip || '-')}</strong> • Terima Bersih: <strong class="mono" style="color: var(--primary);">${formatRupiah(slip?.total_bersih || 0)}</strong>
          </div>
          <div class="row items-center" style="gap: 4px;">
            <span class="badge badge-neutral text-2xs font-mono" id="badge-kolom-slip">${LEBAR_KERTAS[ukuranAktif] || 32} kolom</span>
            <button type="button" class="btn btn-xs ${ukuranAktif === '58' ? 'btn-primary' : 'btn-secondary'} btn-uk-slip" data-uk="58">58mm</button>
            <button type="button" class="btn btn-xs ${ukuranAktif === '80' ? 'btn-primary' : 'btn-secondary'} btn-uk-slip" data-uk="80">80mm</button>
          </div>
        </div>
        <div class="thermal-preview-stage">
          <pre id="pre-slip-gaji" class="thermal-preview-paper mono">${escapeHtml(susunTeksSlipGaji(slip, ukuranAktif))}</pre>
        </div>
        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
          <button type="button" class="btn btn-primary btn-sm grow" id="btn-slip-pdf-a5" style="justify-content: center; gap: 6px;">
            ${ICONS.clipboard}
            <span>Cetak / PDF A5 Formal</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm grow" id="btn-slip-wa" style="justify-content: center; gap: 6px;">
            ${ICONS.messageCircle}
            <span>Kirim WA Pegawai</span>
          </button>
        </div>
        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
          <button type="button" class="btn btn-secondary btn-sm grow" id="btn-slip-thermal-web" style="justify-content: center; gap: 6px;">
            ${ICONS.printer}
            <span>Thermal Browser</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm grow" id="btn-slip-thermal-usb" style="justify-content: center; gap: 6px;">
            ${ICONS.zap}
            <span>Direct USB PC</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm grow" id="btn-slip-thermal-rawbt" style="justify-content: center; gap: 6px;">
            ${ICONS.smartphone}
            <span>RawBT Android</span>
          </button>
        </div>
      </div>
    `,
    footer: `
      <div class="row" style="width: 100%; justify-content: flex-end;">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-slip-tutup">Tutup</button>
      </div>
    `
  });

  const preEl = modal.el.querySelector('#pre-slip-gaji');
  const badgeKolom = modal.el.querySelector('#badge-kolom-slip');
  modal.el.querySelectorAll('.btn-uk-slip').forEach((btn) => {
    btn.addEventListener('click', () => {
      ukuranAktif = btn.getAttribute('data-uk') || '58';
      modal.el.querySelectorAll('.btn-uk-slip').forEach((b) => {
        b.className = `btn btn-xs ${b.getAttribute('data-uk') === ukuranAktif ? 'btn-primary' : 'btn-secondary'} btn-uk-slip`;
      });
      if (badgeKolom) badgeKolom.textContent = `${LEBAR_KERTAS[ukuranAktif] || 32} kolom`;
      if (preEl) preEl.textContent = susunTeksSlipGaji(slip, ukuranAktif);
    });
  });

  modal.el.querySelector('#btn-slip-tutup')?.addEventListener('click', () => modal.close());
  modal.el.querySelector('#btn-slip-pdf-a5')?.addEventListener('click', () => cetakSlipGajiA5(slip));
  modal.el.querySelector('#btn-slip-wa')?.addEventListener('click', () => {
    bukaTautanEksternal(buatTautanWhatsAppSlipGaji(slip, slip?.pegawai_hp || ''));
  });
  modal.el.querySelector('#btn-slip-thermal-web')?.addEventListener('click', () => {
    cetakHtmlThermalAutoHeight(`Slip-Thermal-${slip?.no_slip || ''}`, buatBodyThermalSlip(ukuranAktif), ukuranAktif);
  });
  modal.el.querySelector('#btn-slip-thermal-usb')?.addEventListener('click', async () => {
    const bytes = await teksKeEscPosDenganLogo(susunTeksSlipGaji(slip, ukuranAktif), { ukuran: ukuranAktif });
    await cetakDirectUsbDesktop(bytes, slip?.no_slip || 'Slip Gaji');
  });
  modal.el.querySelector('#btn-slip-thermal-rawbt')?.addEventListener('click', async () => {
    if (!adalahPerangkatAndroid()) {
      showToast('RawBT khusus Android. Dialihkan ke Thermal Browser...', 'info', 2600);
      cetakHtmlThermalAutoHeight(`Slip-Thermal-${slip?.no_slip || ''}`, buatBodyThermalSlip(ukuranAktif), ukuranAktif);
      return;
    }
    const bytes = await teksKeEscPosDenganLogo(susunTeksSlipGaji(slip, ukuranAktif), { ukuran: ukuranAktif });
    await kirimEscPosKeRawBT(bytes, 'slip gaji');
  });
}

/* ========================================================================== */
/* BUKTI KASBON & PEMBAYARAN BON PEGAWAI (THERMAL 58/80mm & WHATSAPP)         */
/* ========================================================================== */

function labelStatusKasbon_(st) {
  const s = String(st || 'belum').toLowerCase();
  if (s === 'lunas') return 'LUNAS';
  if (s === 'sebagian') return 'CICIL SEBAGIAN';
  return 'BELUM LUNAS';
}

export function susunTeksBuktiKasbon(kasbon, ukuran = '58') {
  const lebar = String(ukuran) === '80' ? 48 : 32;
  const toko = ambilInfoTokoDokumen({});
  const riwayat = Array.isArray(kasbon?.riwayat_bayar) ? kasbon.riwayat_bayar : [];

  const baris = [];
  baris.push(formatTengah((toko.nama || 'TOKO BANGUNAN').toUpperCase(), lebar));
  if (toko.alamat) baris.push(formatTengah(toko.alamat, lebar));
  baris.push(buatGaris(lebar, '='));
  baris.push(formatTengah('BUKTI KASBON PEGAWAI', lebar));
  baris.push(buatGaris(lebar, '-'));
  baris.push(...bungkusTeksLebar('No Bon  : ' + (kasbon?.no_kasbon || '-'), lebar, 10));
  baris.push(...bungkusTeksLebar('Tanggal : ' + formatTanggal(kasbon?.tanggal, true), lebar, 10));
  baris.push(...bungkusTeksLebar('Pegawai : ' + (kasbon?.pegawai_nama || '-'), lebar, 10));
  if (kasbon?.jabatan) baris.push(...bungkusTeksLebar('Jabatan : ' + kasbon.jabatan, lebar, 10));
  baris.push(...bungkusTeksLebar('Sumber  : ' + formatLabelSumberKasGaji_(kasbon?.sumber_dana), lebar, 10));
  baris.push('Status  : ' + labelStatusKasbon_(kasbon?.status));
  if (kasbon?.jatuh_tempo) baris.push('Tempo   : ' + formatTanggal(kasbon.jatuh_tempo));
  baris.push(buatGaris(lebar, '-'));
  baris.push(formatDuaKolom('Nominal Kasbon', formatRupiah(kasbon?.jumlah || 0), lebar));
  baris.push(formatDuaKolom('Sudah Dibayar', formatRupiah(kasbon?.terbayar || 0), lebar));
  baris.push(buatGaris(lebar, '='));
  baris.push(formatDuaKolom('SISA KASBON', formatRupiah(kasbon?.sisa || 0), lebar));
  baris.push(buatGaris(lebar, '='));
  if (kasbon?.keterangan) baris.push(...bungkusTeksLebar('Ket     : ' + kasbon.keterangan, lebar, 10));
  if (riwayat.length > 0) {
    baris.push(buatGaris(lebar, '-'));
    baris.push('RIWAYAT PEMBAYARAN:');
    riwayat.slice(0, 6).forEach((r) => {
      const m = r.metode === 'potong_gaji' ? 'Pot.Gaji' : (r.metode === 'transfer' ? 'Transfer' : 'Tunai');
      baris.push(formatDuaKolom(`${formatTanggal(r.tanggal)} (${m})`, formatRupiah(r.jumlah || 0), lebar));
    });
  }
  baris.push('');
  baris.push(formatDuaKolom('Peminjam', 'Petugas', lebar));
  baris.push('');
  baris.push(formatDuaKolom('(..........)', '(..........)', lebar));
  baris.push('');
  return baris.join('\n');
}

export function buatTautanWhatsAppKasbon(kasbon, nomorHp = '') {
  const toko = ambilInfoTokoDokumen({});
  const lines = [
    `*BUKTI KASBON PEGAWAI — ${toko.nama || 'TOKO BANGUNAN'}*`,
    `No. Bon: ${kasbon?.no_kasbon || '-'}`,
    `Tanggal: ${formatTanggal(kasbon?.tanggal, true)}`,
    `Nama: *${kasbon?.pegawai_nama || '-'}*${kasbon?.jabatan ? ` (${kasbon.jabatan})` : ''}`,
    `Keterangan: ${kasbon?.keterangan || '-'}`,
    '',
    `Nominal Kasbon: ${formatRupiah(kasbon?.jumlah || 0)}`,
    `Sudah Dibayar: ${formatRupiah(kasbon?.terbayar || 0)}`,
    `*Sisa Kasbon: ${formatRupiah(kasbon?.sisa || 0)}*`,
    `Status: ${labelStatusKasbon_(kasbon?.status)}`
  ];
  if (kasbon?.jatuh_tempo) lines.push(`Target Lunas: ${formatTanggal(kasbon.jatuh_tempo)}`);

  let hpClean = String(nomorHp || kasbon?.pegawai_hp || '').replace(/\D/g, '');
  if (hpClean.startsWith('0')) hpClean = '62' + hpClean.slice(1);
  else if (hpClean.startsWith('8')) hpClean = '62' + hpClean;
  const base = hpClean ? `https://wa.me/${hpClean}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function bukaModalCetakBuktiKasbon(kasbon) {
  const ukuranDefault = String(store.get('pengaturan')?.printer_ukuran || '58') === '80' ? '80' : '58';
  let ukuranAktif = ukuranDefault;

  const buatBodyThermalKasbon = (uk) => {
    const teks = susunTeksBuktiKasbon(kasbon, uk);
    const logoHtml = buatBlokLogoThermalHtml(ambilInfoTokoDokumen({}));
    return `${logoHtml}<pre class="rcpt-pre">${escapeHtml(teks)}</pre>`;
  };

  const modal = showModal({
    title: `Bukti Kasbon — ${kasbon?.pegawai_nama || ''}`,
    size: 'md',
    body: `
      <div class="stack" style="gap: var(--sp-3);">
        <div class="row-between items-center" style="gap: var(--sp-2); flex-wrap: wrap;">
          <div class="text-xs text-muted">
            No. <strong class="mono">${escapeHtml(kasbon?.no_kasbon || '-')}</strong> • Sisa: <strong class="mono" style="color: ${Number(kasbon?.sisa) > 0 ? 'var(--danger-text)' : 'var(--success-text)'};">${formatRupiah(kasbon?.sisa || 0)}</strong>
          </div>
          <div class="row items-center" style="gap: 4px;">
            <span class="badge badge-neutral text-2xs font-mono" id="badge-kolom-kasbon">${LEBAR_KERTAS[ukuranAktif] || 32} kolom</span>
            <button type="button" class="btn btn-xs ${ukuranAktif === '58' ? 'btn-primary' : 'btn-secondary'} btn-uk-kasbon" data-uk="58">58mm</button>
            <button type="button" class="btn btn-xs ${ukuranAktif === '80' ? 'btn-primary' : 'btn-secondary'} btn-uk-kasbon" data-uk="80">80mm</button>
          </div>
        </div>
        <div class="thermal-preview-stage">
          <pre id="pre-bukti-kasbon" class="thermal-preview-paper mono">${escapeHtml(susunTeksBuktiKasbon(kasbon, ukuranAktif))}</pre>
        </div>
        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
          <button type="button" class="btn btn-primary btn-sm grow" id="btn-kbn-wa" style="justify-content: center; gap: 6px;">
            ${ICONS.messageCircle}
            <span>Kirim WA Pegawai</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm grow" id="btn-kbn-thermal-web" style="justify-content: center; gap: 6px;">
            ${ICONS.printer}
            <span>Cetak Browser</span>
          </button>
        </div>
        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
          <button type="button" class="btn btn-secondary btn-sm grow" id="btn-kbn-thermal-usb" style="justify-content: center; gap: 6px;">
            ${ICONS.zap}
            <span>Direct USB PC</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm grow" id="btn-kbn-thermal-rawbt" style="justify-content: center; gap: 6px;">
            ${ICONS.smartphone}
            <span>RawBT Android</span>
          </button>
        </div>
      </div>
    `,
    footer: `
      <div class="row" style="width: 100%; justify-content: flex-end;">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-kbn-tutup">Tutup</button>
      </div>
    `
  });

  const preEl = modal.el.querySelector('#pre-bukti-kasbon');
  const badgeKolom = modal.el.querySelector('#badge-kolom-kasbon');
  modal.el.querySelectorAll('.btn-uk-kasbon').forEach((btn) => {
    btn.addEventListener('click', () => {
      ukuranAktif = btn.getAttribute('data-uk') || '58';
      modal.el.querySelectorAll('.btn-uk-kasbon').forEach((b) => {
        b.className = `btn btn-xs ${b.getAttribute('data-uk') === ukuranAktif ? 'btn-primary' : 'btn-secondary'} btn-uk-kasbon`;
      });
      if (badgeKolom) badgeKolom.textContent = `${LEBAR_KERTAS[ukuranAktif] || 32} kolom`;
      if (preEl) preEl.textContent = susunTeksBuktiKasbon(kasbon, ukuranAktif);
    });
  });

  modal.el.querySelector('#btn-kbn-tutup')?.addEventListener('click', () => modal.close());
  modal.el.querySelector('#btn-kbn-wa')?.addEventListener('click', () => {
    bukaTautanEksternal(buatTautanWhatsAppKasbon(kasbon, kasbon?.pegawai_hp || ''));
  });
  modal.el.querySelector('#btn-kbn-thermal-web')?.addEventListener('click', () => {
    cetakHtmlThermalAutoHeight(`Bukti-Kasbon-${kasbon?.no_kasbon || ''}`, buatBodyThermalKasbon(ukuranAktif), ukuranAktif);
  });
  modal.el.querySelector('#btn-kbn-thermal-usb')?.addEventListener('click', async () => {
    const bytes = await teksKeEscPosDenganLogo(susunTeksBuktiKasbon(kasbon, ukuranAktif), { ukuran: ukuranAktif });
    await cetakDirectUsbDesktop(bytes, kasbon?.no_kasbon || 'Bukti Kasbon');
  });
  modal.el.querySelector('#btn-kbn-thermal-rawbt')?.addEventListener('click', async () => {
    if (!adalahPerangkatAndroid()) {
      showToast('RawBT khusus Android. Dialihkan ke Cetak Browser...', 'info', 2600);
      cetakHtmlThermalAutoHeight(`Bukti-Kasbon-${kasbon?.no_kasbon || ''}`, buatBodyThermalKasbon(ukuranAktif), ukuranAktif);
      return;
    }
    const bytes = await teksKeEscPosDenganLogo(susunTeksBuktiKasbon(kasbon, ukuranAktif), { ukuran: ukuranAktif });
    await kirimEscPosKeRawBT(bytes, 'bukti kasbon');
  });
}

/* ========================================================================== */
/* BUKTI PENUKARAN HADIAH / POIN LOYALITAS MEMBER (THERMAL 58/80mm & WA)      */
/* ========================================================================== */

export function susunTeksBuktiTukarPoin(data, ukuran = '58') {
  const lebar = String(ukuran) === '80' ? 48 : 32;
  const toko = ambilInfoTokoDokumen({});

  const baris = [];
  baris.push(formatTengah((toko.nama || 'TOKO BANGUNAN').toUpperCase(), lebar));
  if (toko.alamat) baris.push(formatTengah(toko.alamat, lebar));
  baris.push(buatGaris(lebar, '='));
  baris.push(formatTengah('BUKTI PENUKARAN POIN', lebar));
  baris.push(buatGaris(lebar, '-'));
  baris.push(...bungkusTeksLebar('No Bukti: ' + (data?.no_tukar || '-'), lebar, 10));
  baris.push(...bungkusTeksLebar('Tanggal : ' + formatTanggal(data?.tanggal || new Date(), true), lebar, 10));
  baris.push(...bungkusTeksLebar('Member  : ' + (data?.pelanggan_nama || '-'), lebar, 10));
  if (data?.pelanggan_kode) baris.push(...bungkusTeksLebar('Kode    : ' + data.pelanggan_kode + (data?.pelanggan_level ? ' (' + data.pelanggan_level + ')' : ''), lebar, 10));
  if (data?.petugas_nama) baris.push(...bungkusTeksLebar('Petugas : ' + data.petugas_nama, lebar, 10));
  baris.push(buatGaris(lebar, '-'));
  baris.push('HADIAH DITUKARKAN:');
  baris.push(...bungkusTeksLebar(String(data?.hadiah_nama || 'Hadiah'), lebar, 2));
  baris.push(formatDuaKolom(`Qty: ${data?.qty || 1} unit`, `-${Number(data?.poin_ditukar || 0).toLocaleString('id-ID')} Poin`, lebar));
  baris.push(buatGaris(lebar, '='));
  baris.push(formatDuaKolom('SISA POIN MEMBER', `${Number(data?.sisa_poin || 0).toLocaleString('id-ID')} Poin`, lebar));
  baris.push(buatGaris(lebar, '='));
  if (data?.catatan) baris.push(...bungkusTeksLebar('Catatan : ' + data.catatan, lebar, 10));
  baris.push('');
  baris.push(formatTengah('Terima kasih atas loyalitas', lebar));
  baris.push(formatTengah('Anda sebagai Member setia!', lebar));
  baris.push('');
  return baris.join('\n');
}

export function buatTautanWhatsAppTukarPoin(data, nomorHp = '') {
  const toko = ambilInfoTokoDokumen({});
  const lines = [
    `*BUKTI PENUKARAN POIN MEMBER — ${toko.nama || 'TOKO BANGUNAN'}*`,
    `No. Bukti: ${data?.no_tukar || '-'}`,
    `Tanggal: ${formatTanggal(data?.tanggal || new Date(), true)}`,
    `Member: *${data?.pelanggan_nama || '-'}*${data?.pelanggan_level ? ` (${data.pelanggan_level})` : ''}`,
    '',
    `Hadiah: *${data?.qty || 1}x ${data?.hadiah_nama || 'Hadiah'}*`,
    `Poin Ditukar: -${Number(data?.poin_ditukar || 0).toLocaleString('id-ID')} Poin`,
    `*Sisa Poin Member: ${Number(data?.sisa_poin || 0).toLocaleString('id-ID')} Poin*`
  ];
  if (data?.catatan) lines.push(`Catatan: ${data.catatan}`);
  lines.push('', 'Terima kasih telah menjadi pelanggan setia kami!');

  let hpClean = String(nomorHp || data?.pelanggan_hp || '').replace(/\D/g, '');
  if (hpClean.startsWith('0')) hpClean = '62' + hpClean.slice(1);
  else if (hpClean.startsWith('8')) hpClean = '62' + hpClean;
  const base = hpClean ? `https://wa.me/${hpClean}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function bukaModalCetakBuktiTukarPoin(data) {
  const ukuranDefault = String(store.get('pengaturan')?.printer_ukuran || '58') === '80' ? '80' : '58';
  let ukuranAktif = ukuranDefault;

  const buatBodyThermalTukar = (uk) => {
    const teks = susunTeksBuktiTukarPoin(data, uk);
    const logoHtml = buatBlokLogoThermalHtml(ambilInfoTokoDokumen({}));
    return `${logoHtml}<pre class="rcpt-pre">${escapeHtml(teks)}</pre>`;
  };

  const modal = showModal({
    title: `Bukti Tukar Poin — ${data?.pelanggan_nama || ''}`,
    size: 'md',
    body: `
      <div class="stack" style="gap: var(--sp-3);">
        <div class="row-between items-center" style="gap: var(--sp-2); flex-wrap: wrap;">
          <div class="text-xs text-muted">
            No. <strong class="mono">${escapeHtml(data?.no_tukar || '-')}</strong> • Sisa Poin: <strong class="mono" style="color: var(--primary);">${Number(data?.sisa_poin || 0).toLocaleString('id-ID')} Poin</strong>
          </div>
          <div class="row items-center" style="gap: 4px;">
            <span class="badge badge-neutral text-2xs font-mono" id="badge-kolom-tukar">${LEBAR_KERTAS[ukuranAktif] || 32} kolom</span>
            <button type="button" class="btn btn-xs ${ukuranAktif === '58' ? 'btn-primary' : 'btn-secondary'} btn-uk-tukar" data-uk="58">58mm</button>
            <button type="button" class="btn btn-xs ${ukuranAktif === '80' ? 'btn-primary' : 'btn-secondary'} btn-uk-tukar" data-uk="80">80mm</button>
          </div>
        </div>
        <div class="thermal-preview-stage">
          <pre id="pre-bukti-tukar" class="thermal-preview-paper mono">${escapeHtml(susunTeksBuktiTukarPoin(data, ukuranAktif))}</pre>
        </div>
        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
          <button type="button" class="btn btn-primary btn-sm grow" id="btn-tk-wa" style="justify-content: center; gap: 6px;">
            ${ICONS.messageCircle}
            <span>Kirim WA Member</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm grow" id="btn-tk-thermal-web" style="justify-content: center; gap: 6px;">
            ${ICONS.printer}
            <span>Cetak Browser</span>
          </button>
        </div>
        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
          <button type="button" class="btn btn-secondary btn-sm grow" id="btn-tk-thermal-usb" style="justify-content: center; gap: 6px;">
            ${ICONS.zap}
            <span>Direct USB PC</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm grow" id="btn-tk-thermal-rawbt" style="justify-content: center; gap: 6px;">
            ${ICONS.smartphone}
            <span>RawBT Android</span>
          </button>
        </div>
      </div>
    `,
    footer: `
      <div class="row" style="width: 100%; justify-content: flex-end;">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-tk-tutup">Tutup</button>
      </div>
    `
  });

  const preEl = modal.el.querySelector('#pre-bukti-tukar');
  const badgeKolom = modal.el.querySelector('#badge-kolom-tukar');
  modal.el.querySelectorAll('.btn-uk-tukar').forEach((btn) => {
    btn.addEventListener('click', () => {
      ukuranAktif = btn.getAttribute('data-uk') || '58';
      modal.el.querySelectorAll('.btn-uk-tukar').forEach((b) => {
        b.className = `btn btn-xs ${b.getAttribute('data-uk') === ukuranAktif ? 'btn-primary' : 'btn-secondary'} btn-uk-tukar`;
      });
      if (badgeKolom) badgeKolom.textContent = `${LEBAR_KERTAS[ukuranAktif] || 32} kolom`;
      if (preEl) preEl.textContent = susunTeksBuktiTukarPoin(data, ukuranAktif);
    });
  });

  modal.el.querySelector('#btn-tk-tutup')?.addEventListener('click', () => modal.close());
  modal.el.querySelector('#btn-tk-wa')?.addEventListener('click', () => {
    bukaTautanEksternal(buatTautanWhatsAppTukarPoin(data, data?.pelanggan_hp || ''));
  });
  modal.el.querySelector('#btn-tk-thermal-web')?.addEventListener('click', () => {
    cetakHtmlThermalAutoHeight(`Bukti-Tukar-Poin-${data?.no_tukar || ''}`, buatBodyThermalTukar(ukuranAktif), ukuranAktif);
  });
  modal.el.querySelector('#btn-tk-thermal-usb')?.addEventListener('click', async () => {
    const bytes = await teksKeEscPosDenganLogo(susunTeksBuktiTukarPoin(data, ukuranAktif), { ukuran: ukuranAktif });
    await cetakDirectUsbDesktop(bytes, data?.no_tukar || 'Bukti Tukar Poin');
  });
  modal.el.querySelector('#btn-tk-thermal-rawbt')?.addEventListener('click', async () => {
    if (!adalahPerangkatAndroid()) {
      showToast('RawBT khusus Android. Dialihkan ke Cetak Browser...', 'info', 2600);
      cetakHtmlThermalAutoHeight(`Bukti-Tukar-Poin-${data?.no_tukar || ''}`, buatBodyThermalTukar(ukuranAktif), ukuranAktif);
      return;
    }
    const bytes = await teksKeEscPosDenganLogo(susunTeksBuktiTukarPoin(data, ukuranAktif), { ukuran: ukuranAktif });
    await kirimEscPosKeRawBT(bytes, 'bukti tukar poin');
  });
}

