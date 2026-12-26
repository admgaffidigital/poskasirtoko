/**
 * seed-akun-demo.js — Generator Data Dummy Realistis untuk Akun Demo (TB-AKUNDEMO)
 *
 * PENGAMAN KETAT:
 * - Hanya menargetkan endpoint Web App GAS milik TB-AKUNDEMO.
 * - Tidak pernah menyentuh Toko Utama / produksi.
 * - Menggunakan akun demo (username: demo, pin: 123456) melalui API resmi.
 * - Idempoten untuk master data (cek eksisting sebelum buat) & mendukung resume penjualan.
 *
 * Pemakaian:
 *   node scripts/seed-akun-demo.js --smoke     (uji coba kecil: 2 produk, 2 transaksi)
 *   node scripts/seed-akun-demo.js             (preset sedang penuh: ~150 produk, 40 pelanggan, 10 supplier, 300 penjualan)
 *   node scripts/seed-akun-demo.js --sales=100 (custom target total penjualan)
 */

'use strict';

const fs = require('fs');
const path = require('path');

const DEMO_URL = 'https://script.google.com/macros/s/AKfycbwq7fOmrtAjyhKeJoniWRfUKPUWIW6_Ww5ret82ijzZA5h2f-kPCSsXNmZe2ikWPKrNkQ/exec';
const DEMO_USER = 'demo';
const DEMO_PIN = '123456';

// Guard keras agar tidak mungkin diarahkan ke Toko Utama
if (!DEMO_URL.includes('AKfycbwq7fOmrtAjyhKeJoniWRfUKPUWIW6_Ww5ret82ijzZA5h2f-kPCSsXNmZe2ikWPKrNkQ')) {
  console.error('ABORT: Endpoint bukan TB-AKUNDEMO!');
  process.exit(1);
}

const args = process.argv.slice(2);
const IS_SMOKE = args.includes('--smoke');
const SALES_ARG = args.find((a) => a.startsWith('--sales='));
const OWNER_PIN_ARG = args.find((a) => a.startsWith('--owner-pin='));
const OWNER_PIN = OWNER_PIN_ARG ? OWNER_PIN_ARG.split('=')[1].trim() : (process.env.DEMO_OWNER_PIN || '');
const TARGET_SALES = IS_SMOKE ? 3 : (SALES_ARG ? Math.max(1, parseInt(SALES_ARG.split('=')[1], 10) || 300) : 300);

// PRNG deterministik agar dataset rapi & konsisten
let _seed = 20261202;
function rand() {
  _seed = (_seed * 1664525 + 1013904223) >>> 0;
  return _seed / 4294967296;
}
function randInt(min, max) {
  return Math.floor(rand() * (max - min + 1)) + min;
}
function pick(arr) {
  return arr[Math.floor(rand() * arr.length)];
}
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function pad2(n) {
  return String(n).padStart(2, '0');
}
function formatDateOffset(daysAgo, hour = 9, min = 30) {
  const d = new Date(Date.now() - daysAgo * 86400000);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(hour)}:${pad2(min)}:00`;
}
function formatYmdOffset(daysOffset) {
  const d = new Date(Date.now() + daysOffset * 86400000);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

let activeToken = '';

async function api(action, payload = {}, opts = {}) {
  const maxTry = opts.retries ?? 6;
  for (let attempt = 1; attempt <= maxTry; attempt++) {
    try {
      const ctrl = new AbortController();
      const tmo = setTimeout(() => ctrl.abort(), opts.timeoutMs || 55000);
      const res = await fetch(DEMO_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, token: activeToken, payload }),
        redirect: 'follow',
        signal: ctrl.signal
      });
      clearTimeout(tmo);
      const text = await res.text();
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error(`Non-JSON (${res.status}): ${text.slice(0, 140)}`);
      }
      if (json.ok) {
        if (!action.endsWith('.list') && action !== 'pengaturan.get' && action !== 'shift.aktif') {
          await sleep(180);
        }
        return json.data;
      }

      const code = String(json.code || json.error?.code || '');
      const msg = String(typeof json.error === 'string' ? json.error : (json.error?.message || JSON.stringify(json)));
      // Retry otomatis jika terkena lock sementara atau rate limit
      if ((code === 'LOCK_TIMEOUT' || /sibuk|lock|timeout|limit|terlalu banyak/i.test(msg)) && attempt < maxTry) {
        await sleep(1800 * attempt);
        continue;
      }
      // Refresh token jika sesi habis di tengah jalan
      if ((code === 'AUTH_INVALID' || code === 'TOKEN_EXPIRED') && action !== 'auth.login' && attempt < maxTry) {
        const relogin = await api('auth.login', { username: DEMO_USER, pin: DEMO_PIN }, { retries: 3 });
        activeToken = relogin.token;
        continue;
      }
      const err = new Error(`[${action}] ${code}: ${msg}`);
      err.code = code;
      throw err;
    } catch (e) {
      if (attempt < maxTry && (!e.code || e.name === 'AbortError' || /fetch|network|Non-JSON|ECONN|socket/i.test(e.message))) {
        await sleep(2000 * attempt);
        continue;
      }
      throw e;
    }
  }
}

async function fetchAllProduk() {
  const res = await api('produk.list', { semua_aktif: true, limit: 2500 });
  return (res.items || []).filter((p) => !p.deleted && p.aktif !== false);
}

// ============================================================================
// MASTER DATA REALISTIS TOKO BANGUNAN
// ============================================================================

const KATEGORI_TREE = [
  { nama: 'Semen & Mortar', sub: ['Semen Portland', 'Mortar Instan'] },
  { nama: 'Besi & Baja Ringan', sub: ['Besi Beton SNI', 'Baja Ringan & Hollow'] },
  { nama: 'Cat & Pelapis', sub: ['Cat Tembok', 'Cat Kayu & Besi'] },
  { nama: 'Pipa & Sanitasi', sub: ['Pipa PVC & Fitting', 'Kran & Sanitasi'] },
  { nama: 'Keramik & Granit', sub: ['Keramik Lantai', 'Granit & Nat'] },
  { nama: 'Kayu & Triplek', sub: [] },
  { nama: 'Atap & Seng', sub: [] },
  { nama: 'Paku, Baut & Mur', sub: [] },
  { nama: 'Kelistrikan', sub: [] },
  { nama: 'Perkakas & Alat Tukang', sub: [] },
  { nama: 'Kunci & Engsel', sub: [] },
  { nama: 'Pasir, Bata & Material Alam', sub: [] }
];

const SUPPLIER_LIST = [
  { nama: 'PT Semen Nusantara Sejahtera', kontak: 'Pak Darmaji', hp: '081231001001', alamat: 'Jl. Raya Industri No. 12, Gresik', catatan: 'BCA 8820112233 a.n PT Semen Nusantara' },
  { nama: 'CV Baja Makmur Abadi', kontak: 'Bu Ratih', hp: '081231001002', alamat: 'Kawasan Pergudangan Margomulyo Blok C-8, Surabaya', catatan: 'Mandiri 1400099887766 a.n CV Baja Makmur' },
  { nama: 'PT Warna Indah Paintindo', kontak: 'Pak Hendro', hp: '081231001003', alamat: 'Jl. Rungkut Industri III No. 45, Surabaya', catatan: 'BCA 5120889900 a.n PT Warna Indah' },
  { nama: 'UD Pipa Jaya Utama', kontak: 'Pak Gunawan', hp: '081231001004', alamat: 'Jl. Ahmad Yani No. 210, Kediri', catatan: 'BRI 003301009988501 a.n Gunawan' },
  { nama: 'PT Keramik Sentosa Abadi', kontak: 'Bu Melani', hp: '081231001005', alamat: 'Jl. Raya Krian KM 26, Sidoarjo', catatan: 'BNI 0299887766 a.n PT Keramik Sentosa' },
  { nama: 'CV Kayu & Atap Lestari', kontak: 'Pak Slamet', hp: '081231001006', alamat: 'Jl. Soekarno Hatta No. 88, Tulungagung', catatan: 'BRI 011001022334509 a.n CV Kayu Lestari' },
  { nama: 'UD Baut & Perkakas Teknik', kontak: 'Pak Rudi', hp: '081231001007', alamat: 'Jl. Raden Saleh No. 19, Kediri', catatan: 'BCA 0332114455 a.n Rudi Santoso' },
  { nama: 'PT Listrik Prima Mandiri', kontak: 'Bu Dewi', hp: '081231001008', alamat: 'Jl. Diponegoro No. 67, Malang', catatan: 'Mandiri 1440011223344 a.n PT Listrik Prima' }
];

const PELANGGAN_LIST = [
  // Member kontraktor / proyek / tukang langganan (22)
  { nama: 'CV Karya Mandiri Konstruksi', hp: '081330100001', alamat: 'Jl. Joyoboyo No. 14, Kediri', tipe: 'member', level: 'Platinum', limit_kredit: 50000000, tempo_hari: 45 },
  { nama: 'PT Bangun Persada Properti', hp: '081330100002', alamat: 'Perum Graha Kota Blok A-1, Kediri', tipe: 'member', level: 'Platinum', limit_kredit: 45000000, tempo_hari: 30 },
  { nama: 'Mandor Sugeng Proyek', hp: '081330100003', alamat: 'Ds. Gurah RT 02 RW 01, Kediri', tipe: 'member', level: 'Gold', limit_kredit: 20000000, tempo_hari: 30 },
  { nama: 'CV Cipta Griya Sejahtera', hp: '081330100004', alamat: 'Jl. Kilisuci No. 55, Kediri', tipe: 'member', level: 'Gold', limit_kredit: 25000000, tempo_hari: 30 },
  { nama: 'Pak H. Sholeh (Pemborong)', hp: '081330100005', alamat: 'Ds. Ngasem RT 04 RW 02, Kediri', tipe: 'member', level: 'Gold', limit_kredit: 18000000, tempo_hari: 30 },
  { nama: 'Pak Wahyu Renovasi', hp: '081330100006', alamat: 'Jl. Penanggungan No. 32, Kediri', tipe: 'member', level: 'Silver', limit_kredit: 12000000, tempo_hari: 21 },
  { nama: 'Bengkel Las Sinar Baja', hp: '081330100007', alamat: 'Jl. Raya Pare KM 7, Kediri', tipe: 'member', level: 'Silver', limit_kredit: 15000000, tempo_hari: 30 },
  { nama: 'UD Mebel Jati Makmur', hp: '081330100008', alamat: 'Ds. Wates RT 01 RW 03, Kediri', tipe: 'member', level: 'Silver', limit_kredit: 10000000, tempo_hari: 21 },
  { nama: 'Mandor Karno', hp: '081330100009', alamat: 'Ds. Banyuanyar RT 05 RW 02, Gurah', tipe: 'member', level: 'Silver', limit_kredit: 8000000, tempo_hari: 14 },
  { nama: 'Bu Hj. Aminah (Kost Putri)', hp: '081330100010', alamat: 'Jl. Veteran No. 18, Kediri', tipe: 'member', level: 'Silver', limit_kredit: 10000000, tempo_hari: 30 },
  { nama: 'Pak Bambang Tukang', hp: '081330100011', alamat: 'Ds. Sukorejo RT 03 RW 01, Kediri', tipe: 'member', level: 'Reguler', limit_kredit: 5000000, tempo_hari: 14 },
  { nama: 'Pak Agus Kanopi', hp: '081330100012', alamat: 'Jl. Suparjan MW No. 9, Kediri', tipe: 'member', level: 'Silver', limit_kredit: 12000000, tempo_hari: 21 },
  { nama: 'Koperasi Pondok Pesantren Al-Huda', hp: '081330100013', alamat: 'Jl. KH. Wachid Hasyim No. 70, Kediri', tipe: 'member', level: 'Gold', limit_kredit: 20000000, tempo_hari: 30 },
  { nama: 'Pak Yanto Plafon Gypsum', hp: '081330100014', alamat: 'Ds. Tugurejo RT 02 RW 04, Ngasem', tipe: 'member', level: 'Reguler', limit_kredit: 6000000, tempo_hari: 14 },
  { nama: 'Pak Eko Instalasi Listrik', hp: '081330100015', alamat: 'Jl. Letjen Sutoyo No. 23, Kediri', tipe: 'member', level: 'Reguler', limit_kredit: 5000000, tempo_hari: 14 },
  { nama: 'Bu Lestari (Proyek Ruko)', hp: '081330100016', alamat: 'Jl. Dhoho No. 102, Kediri', tipe: 'member', level: 'Gold', limit_kredit: 25000000, tempo_hari: 30 },
  { nama: 'Pak Supriadi Tukang Cat', hp: '081330100017', alamat: 'Ds. Pesantren RT 06 RW 02, Kediri', tipe: 'member', level: 'Reguler', limit_kredit: 4000000, tempo_hari: 14 },
  { nama: 'CV Griya Asri Developer', hp: '081330100018', alamat: 'Perum Asri Residence Blok B-2, Kediri', tipe: 'member', level: 'Platinum', limit_kredit: 40000000, tempo_hari: 30 },
  { nama: 'Pak Mulyono (Tukang Batu)', hp: '081330100019', alamat: 'Ds. Adan-Adan RT 01 RW 02, Gurah', tipe: 'member', level: 'Reguler', limit_kredit: 3500000, tempo_hari: 14 },
  { nama: 'Pak Dedi Kusen Aluminium', hp: '081330100020', alamat: 'Jl. Pemuda No. 41, Pare', tipe: 'member', level: 'Silver', limit_kredit: 9000000, tempo_hari: 21 },
  { nama: 'Mas Arif Servis AC & Plumbing', hp: '081330100021', alamat: 'Jl. Brawijaya No. 15, Kediri', tipe: 'member', level: 'Reguler', limit_kredit: 3000000, tempo_hari: 14 },
  { nama: 'Panitia Pembangunan Masjid Al-Ikhlas', hp: '081330100022', alamat: 'Ds. Banyuanyar RT 04 RW 01, Gurah', tipe: 'member', level: 'Gold', limit_kredit: 15000000, tempo_hari: 30 },
  // Pelanggan umum (16)
  { nama: 'Pak Hendra Wijaya', hp: '085640200001', alamat: 'Perum Mojoroto Indah Blok D-4', tipe: 'umum' },
  { nama: 'Bu Siti Rahayu', hp: '085640200002', alamat: 'Jl. Pattimura No. 27, Kediri', tipe: 'umum' },
  { nama: 'Mas Rizki Pratama', hp: '085640200003', alamat: 'Ds. Gogorante RT 02 RW 01', tipe: 'umum' },
  { nama: 'Pak Joko Susilo', hp: '085640200004', alamat: 'Jl. Hayam Wuruk No. 89', tipe: 'umum' },
  { nama: 'Bu Rina Kusuma', hp: '085640200005', alamat: 'Perum Wilis Indah II Blok F-12', tipe: 'umum' },
  { nama: 'Pak Slamet Riyadi', hp: '085640200006', alamat: 'Ds. Paron RT 01 RW 03', tipe: 'umum' },
  { nama: 'Bu Endang Sulastri', hp: '085640200007', alamat: 'Jl. Ahmad Dahlan No. 11', tipe: 'umum' },
  { nama: 'Mas Dimas Saputra', hp: '085640200008', alamat: 'Ds. Doko RT 04 RW 02', tipe: 'umum' },
  { nama: 'Pak Purnomo', hp: '085640200009', alamat: 'Jl. Mauni No. 63, Pesantren', tipe: 'umum' },
  { nama: 'Bu Dewi Anggraini', hp: '085640200010', alamat: 'Perum Permata Biru Blok C-7', tipe: 'umum' },
  { nama: 'Pak Haris Setiawan', hp: '085640200011', alamat: 'Ds. Kranggan RT 03 RW 01', tipe: 'umum' },
  { nama: 'Mas Fajar Nugroho', hp: '085640200012', alamat: 'Jl. Urip Sumoharjo No. 48', tipe: 'umum' },
  { nama: 'Bu Yuni Astuti', hp: '085640200013', alamat: 'Ds. Turus RT 02 RW 02, Gurah', tipe: 'umum' },
  { nama: 'Pak Sutrisno', hp: '085640200014', alamat: 'Jl. Sersan Bahrun No. 35', tipe: 'umum' },
  { nama: 'Bu Kartini', hp: '085640200015', alamat: 'Perum Kediri Permai Blok H-3', tipe: 'umum' },
  { nama: 'Mas Bagus Kurniawan', hp: '085640200016', alamat: 'Ds. Sukorejo RT 05 RW 02', tipe: 'umum' }
];

const HADIAH_LIST = [
  { nama: 'Topi Proyek GAFFI', deskripsi: 'Topi kanvas nyaman untuk tukang & mandor', poin_dibutuhkan: 25, stok: 40 },
  { nama: 'Kaos Kerja Toko Bangunan', deskripsi: 'Kaos katun lengan panjang anti panas', poin_dibutuhkan: 50, stok: 35 },
  { nama: 'Meteran Gulung 5 Meter', deskripsi: 'Meteran karet tahan banting 5M', poin_dibutuhkan: 75, stok: 25 },
  { nama: 'Voucher Belanja Rp 50.000', deskripsi: 'Potongan langsung belanja material', poin_dibutuhkan: 100, stok: 50 },
  { nama: 'Jaket Kontraktor Waterproof', deskripsi: 'Jaket kerja lapangan tahan hujan', poin_dibutuhkan: 250, stok: 15 },
  { nama: 'Bor Listrik Cordless 12V', deskripsi: 'Hadiah utama member loyal', poin_dibutuhkan: 1000, stok: 5 }
];

// 130 Produk standar (di-import 1 batch super cepat via produk.importMassal)
// Format: [sku, nama, kategori, satuan, hpp, ritel, grosir, minGrosir, stok, stokMin]
const PRODUK_IMPORT_LIST = [
  // Semen & Mortar (12)
  ['SMN-001', 'Semen Gresik 50Kg', 'Semen Portland', 'SAK', 63000, 72000, 69000, 20, 420, 40],
  ['SMN-002', 'Semen Tiga Roda 40Kg', 'Semen Portland', 'SAK', 53000, 61000, 58500, 20, 350, 35],
  ['SMN-003', 'Semen Tiga Roda 50Kg', 'Semen Portland', 'SAK', 64500, 74000, 71000, 20, 280, 30],
  ['SMN-004', 'Semen Dynamix 40Kg', 'Semen Portland', 'SAK', 50500, 58000, 55500, 20, 310, 30],
  ['SMN-005', 'Semen Merah Putih 40Kg', 'Semen Portland', 'SAK', 49000, 56000, 53500, 20, 260, 25],
  ['SMN-006', 'Semen Putih Tiga Roda 40Kg', 'Semen Portland', 'SAK', 102000, 120000, 114000, 10, 95, 15],
  ['SMN-007', 'Semen Putih Eceran 1Kg', 'Semen Portland', 'KG', 3200, 4500, 4000, 10, 240, 25],
  ['SMN-008', 'Mortar MU-380 Perekat Bata Ringan 40Kg', 'Mortar Instan', 'SAK', 86000, 102000, 97000, 10, 180, 20],
  ['SMN-009', 'Mortar MU-200 Acian Plester 40Kg', 'Mortar Instan', 'SAK', 132000, 155000, 148000, 10, 120, 15],
  ['SMN-010', 'Mortar MU-301 Pasangan Bata 40Kg', 'Mortar Instan', 'SAK', 66000, 78000, 74000, 10, 140, 15],
  ['SMN-011', 'Mortar MU-400 Perekat Keramik 25Kg', 'Mortar Instan', 'SAK', 88000, 105000, 99000, 10, 110, 15],
  ['SMN-012', 'SikaTop 107 Seal Waterproofing Set 4Kg', 'Mortar Instan', 'SET', 98000, 118000, 112000, 5, 75, 10],

  // Besi & Baja Ringan (14)
  ['BSI-001', 'Besi Beton Polos 6mm SNI 12M', 'Besi Beton SNI', 'BTG', 29000, 35000, 33000, 25, 340, 30],
  ['BSI-002', 'Besi Beton Ulir 10mm SNI 12M', 'Besi Beton SNI', 'BTG', 76000, 89000, 85000, 20, 290, 25],
  ['BSI-003', 'Besi Beton Ulir 13mm SNI 12M', 'Besi Beton SNI', 'BTG', 124000, 145000, 139000, 15, 210, 20],
  ['BSI-004', 'Besi Beton Ulir 16mm SNI 12M', 'Besi Beton SNI', 'BTG', 188000, 218000, 210000, 10, 140, 15],
  ['BSI-005', 'Besi Cakar Ayam 60x60 Besi 10mm', 'Besi Beton SNI', 'PCS', 92000, 112000, 105000, 10, 85, 10],
  ['BSI-006', 'Besi Begel / Cincin 8x12cm', 'Besi Beton SNI', 'PCS', 2400, 3500, 3100, 50, 600, 100],
  ['BSI-007', 'Wiremesh M6 Lembaran 2.1x5.4M', 'Besi Beton SNI', 'LBR', 315000, 365000, 350000, 5, 45, 8],
  ['BSI-008', 'Baja Ringan Kanal C 75.75 (6M)', 'Baja Ringan & Hollow', 'BTG', 78000, 92000, 88000, 20, 320, 30],
  ['BSI-009', 'Baja Ringan Kanal C 75.65 (6M)', 'Baja Ringan & Hollow', 'BTG', 68000, 80000, 76500, 20, 290, 25],
  ['BSI-010', 'Reng Baja Ringan 30.45 (6M)', 'Baja Ringan & Hollow', 'BTG', 33000, 40000, 38000, 25, 360, 35],
  ['BSI-011', 'Besi Hollow Galvalum 2x4 (4M)', 'Baja Ringan & Hollow', 'BTG', 22000, 27500, 25500, 20, 310, 30],
  ['BSI-012', 'Besi Hollow Galvalum 4x4 (4M)', 'Baja Ringan & Hollow', 'BTG', 29000, 36000, 33500, 20, 280, 25],
  ['BSI-013', 'Besi Hollow Hitam 4x4 Tebal 1.4mm (6M)', 'Baja Ringan & Hollow', 'BTG', 112000, 132000, 126000, 10, 95, 12],
  ['BSI-014', 'Besi Siku 40x40 Tebal 3mm (6M)', 'Baja Ringan & Hollow', 'BTG', 98000, 116000, 110000, 10, 80, 12],

  // Cat & Pelapis (14)
  ['CAT-001', 'Cat Tembok Nippon Vinilex 5Kg Putih', 'Cat Tembok', 'GALON', 135000, 158000, 152000, 5, 125, 15],
  ['CAT-002', 'Cat Tembok Nippon Vinilex 25Kg Putih', 'Cat Tembok', 'PAIL', 610000, 710000, 685000, 3, 45, 6],
  ['CAT-003', 'Cat Tembok Dulux Catylac Interior 5Kg', 'Cat Tembok', 'GALON', 152000, 178000, 170000, 5, 110, 12],
  ['CAT-004', 'Cat Tembok Dulux Weathershield 2.5L', 'Cat Tembok', 'GALON', 255000, 298000, 286000, 4, 65, 8],
  ['CAT-005', 'Cat Tembok Avitex 25Kg Putih', 'Cat Tembok', 'PAIL', 520000, 605000, 580000, 3, 55, 8],
  ['CAT-006', 'Cat Tembok Aries Gold 5Kg Putih', 'Cat Tembok', 'GALON', 68000, 82000, 78000, 6, 160, 20],
  ['CAT-007', 'Cat Dasar Alkali Sealer Nippon 2.5L', 'Cat Tembok', 'GALON', 138000, 162000, 155000, 4, 70, 10],
  ['CAT-008', 'Cat Anti Bocor No Drop 4Kg Abu-Abu', 'Cat Tembok', 'GALON', 195000, 228000, 218000, 4, 95, 12],
  ['CAT-009', 'Cat Anti Bocor Aquaproof 4Kg Transparan', 'Cat Tembok', 'GALON', 210000, 245000, 235000, 4, 80, 10],
  ['CAT-010', 'Cat Anti Bocor No Drop 20Kg Abu-Abu', 'Cat Tembok', 'PAIL', 890000, 1020000, 985000, 2, 22, 4],
  ['CAT-011', 'Thinner A Special Impala 1 Liter', 'Cat Kayu & Besi', 'KLG', 29000, 36000, 34000, 12, 180, 20],
  ['CAT-012', 'Thinner ND Super 5 Liter', 'Cat Kayu & Besi', 'JRG', 128000, 152000, 145000, 4, 60, 8],
  ['CAT-013', 'Cat Besi Anti Karat Zinc Chromate 1Kg', 'Cat Kayu & Besi', 'KLG', 54000, 66000, 62000, 6, 95, 12],
  ['CAT-014', 'Politur Kayu Boyo Vernis 1Kg', 'Cat Kayu & Besi', 'KLG', 66000, 79000, 75000, 6, 85, 10],

  // Pipa & Sanitasi (15)
  ['PIP-001', 'Pipa PVC Rucika AW 1.5 Inch (4M)', 'Pipa PVC & Fitting', 'BTG', 54000, 66000, 62500, 15, 160, 20],
  ['PIP-002', 'Pipa PVC Rucika AW 2 Inch (4M)', 'Pipa PVC & Fitting', 'BTG', 68000, 82000, 78000, 15, 150, 20],
  ['PIP-003', 'Pipa PVC Rucika D 2.5 Inch (4M)', 'Pipa PVC & Fitting', 'BTG', 62000, 75000, 71000, 15, 130, 15],
  ['PIP-004', 'Pipa PVC Rucika D 3 Inch (4M)', 'Pipa PVC & Fitting', 'BTG', 82000, 98000, 94000, 10, 140, 15],
  ['PIP-005', 'Pipa PVC Rucika D 4 Inch (4M)', 'Pipa PVC & Fitting', 'BTG', 124000, 148000, 142000, 10, 120, 15],
  ['PIP-006', 'Knee / Elbow PVC Rucika AW 1/2 Inch', 'Pipa PVC & Fitting', 'PCS', 2200, 3500, 3000, 25, 480, 50],
  ['PIP-007', 'Knee / Elbow PVC Rucika AW 3/4 Inch', 'Pipa PVC & Fitting', 'PCS', 3100, 4500, 4000, 25, 420, 50],
  ['PIP-008', 'Tee PVC Rucika AW 3/4 Inch', 'Pipa PVC & Fitting', 'PCS', 3800, 5500, 5000, 25, 360, 40],
  ['PIP-009', 'Sok Drat Dalam PVC 1/2 Inch', 'Pipa PVC & Fitting', 'PCS', 2500, 4000, 3500, 25, 350, 40],
  ['PIP-010', 'Stop Kran PVC 3/4 Inch Onda', 'Kran & Sanitasi', 'PCS', 18000, 25000, 22500, 12, 140, 15],
  ['PIP-011', 'Kran Air Tembok Onda 1/2 Inch', 'Kran & Sanitasi', 'PCS', 28000, 38000, 35000, 12, 165, 20],
  ['PIP-012', 'Kran Angsa Cuci Piring Fleksibel', 'Kran & Sanitasi', 'PCS', 62000, 82000, 76000, 6, 70, 10],
  ['PIP-013', 'Floor Drain Stainless 4 Inch Anti Kecoa', 'Kran & Sanitasi', 'PCS', 34000, 46000, 42000, 10, 95, 12],
  ['PIP-014', 'Kloset Jongkok Toto CE7 Putih', 'Kran & Sanitasi', 'UNIT', 415000, 485000, 465000, 3, 24, 4],
  ['PIP-015', 'Tandon Air Penguin 1050 Liter', 'Kran & Sanitasi', 'UNIT', 1620000, 1890000, 1820000, 2, 12, 2],

  // Keramik & Granit (10)
  ['KRM-001', 'Keramik Dinding 25x40 Mulia Putih Glossy', 'Keramik Lantai', 'DUS', 54000, 65000, 62000, 15, 220, 25],
  ['KRM-002', 'Keramik Lantai 25x25 Kasar Kamar Mandi', 'Keramik Lantai', 'DUS', 56000, 68000, 64500, 15, 190, 20],
  ['KRM-003', 'Keramik Lantai 40x40 Motif Kayu KW1', 'Keramik Lantai', 'DUS', 62000, 75000, 71000, 15, 210, 20],
  ['KRM-004', 'Keramik Teras 40x40 Batu Alam Kasar', 'Keramik Lantai', 'DUS', 64000, 78000, 74000, 15, 175, 20],
  ['KRM-005', 'Granit Lantai 60x60 Cream Polos Polished', 'Granit & Nat', 'DUS', 128000, 155000, 148000, 10, 190, 20],
  ['KRM-006', 'Granit Lantai 60x60 Motif Carrara White', 'Granit & Nat', 'DUS', 142000, 172000, 164000, 10, 165, 20],
  ['KRM-007', 'Granit Lantai 60x60 Abu Matte Outdoor', 'Granit & Nat', 'DUS', 135000, 165000, 158000, 10, 130, 15],
  ['KRM-008', 'Nat Keramik AM 50 Super Grout 1Kg Putih', 'Granit & Nat', 'BKS', 13500, 18000, 16500, 20, 260, 30],
  ['KRM-009', 'Nat Keramik AM 50 Super Grout 1Kg Cream', 'Granit & Nat', 'BKS', 13500, 18000, 16500, 20, 230, 25],
  ['KRM-010', 'Tile Spacer Nat Keramik 2mm (Isi 100)', 'Granit & Nat', 'BKS', 9000, 14000, 12500, 10, 140, 15],

  // Kayu & Triplek (10)
  ['KYU-001', 'Triplek Sengon 3mm (122x244cm)', 'Kayu & Triplek', 'LBR', 52000, 63000, 59500, 10, 180, 20],
  ['KYU-002', 'Triplek Meranti 6mm (122x244cm)', 'Kayu & Triplek', 'LBR', 84000, 99000, 95000, 10, 140, 15],
  ['KYU-003', 'Triplek Meranti 9mm (122x244cm)', 'Kayu & Triplek', 'LBR', 118000, 138000, 132000, 10, 120, 15],
  ['KYU-004', 'Triplek Meranti 12mm (122x244cm)', 'Kayu & Triplek', 'LBR', 155000, 182000, 175000, 8, 95, 12],
  ['KYU-005', 'Triplek Phenolic Film Cor 18mm', 'Kayu & Triplek', 'LBR', 248000, 288000, 278000, 5, 65, 10],
  ['KYU-006', 'Papan Gypsum Jayaboard 9mm (120x240)', 'Kayu & Triplek', 'LBR', 66000, 79000, 75000, 15, 220, 25],
  ['KYU-007', 'Papan GRC Board 4mm (120x240)', 'Kayu & Triplek', 'LBR', 58000, 70000, 66500, 15, 195, 20],
  ['KYU-008', 'Kayu Kaso Meranti 4x6 (4M)', 'Kayu & Triplek', 'BTG', 46000, 56000, 53000, 20, 240, 25],
  ['KYU-009', 'Kayu Kaso Meranti 5x7 (4M)', 'Kayu & Triplek', 'BTG', 62000, 75000, 71000, 20, 190, 20],
  ['KYU-010', 'Papan Cor Bekisting Sengon 2x20 (3M)', 'Kayu & Triplek', 'LBR', 26000, 33000, 31000, 25, 280, 30],

  // Atap & Seng (8)
  ['ATP-001', 'Atap Spandek Galvalum 0.30mm (3M)', 'Atap & Seng', 'LBR', 118000, 138000, 132000, 10, 150, 15],
  ['ATP-002', 'Atap Spandek Galvalum 0.30mm (4M)', 'Atap & Seng', 'LBR', 156000, 182000, 175000, 10, 130, 15],
  ['ATP-003', 'Atap Spandek Pasir 0.35mm (3M)', 'Atap & Seng', 'LBR', 162000, 190000, 182000, 10, 95, 12],
  ['ATP-004', 'Atap UPVC Alderon Twinwall 83cm (4M)', 'Atap & Seng', 'LBR', 540000, 635000, 610000, 5, 42, 6],
  ['ATP-005', 'Genteng Metal Pasir 2x4 Merah Maroon', 'Atap & Seng', 'LBR', 34000, 42000, 39500, 25, 320, 30],
  ['ATP-006', 'Nok / Wuwung Genteng Metal Pasir', 'Atap & Seng', 'PCS', 24000, 31000, 29000, 15, 160, 20],
  ['ATP-007', 'Seng Gelombang BJLS 0.20 (180cm)', 'Atap & Seng', 'LBR', 48000, 58000, 55000, 15, 180, 20],
  ['ATP-008', 'Talang Galvalum Lebar 60cm (Meteran)', 'Atap & Seng', 'MTR', 24000, 32000, 29500, 15, 210, 25],

  // Paku, Baut & Mur (9)
  ['PKU-001', 'Paku Kayu 7cm (3 Inch) Eceran', 'Paku, Baut & Mur', 'KG', 17500, 23000, 21000, 10, 260, 30],
  ['PKU-002', 'Paku Kayu 10cm (4 Inch) Eceran', 'Paku, Baut & Mur', 'KG', 17500, 23000, 21000, 10, 240, 30],
  ['PKU-003', 'Paku Beton Hitam 5cm Marabu', 'Paku, Baut & Mur', 'BOX', 22000, 29000, 27000, 10, 160, 20],
  ['PKU-004', 'Paku Beton Putih 7cm', 'Paku, Baut & Mur', 'BOX', 26000, 34000, 31500, 10, 140, 15],
  ['PKU-005', 'Paku Payung Seng 7cm', 'Paku, Baut & Mur', 'KG', 24000, 32000, 29500, 10, 130, 15],
  ['PKU-006', 'Baut Roofing 5cm Karet Anti Bocor', 'Paku, Baut & Mur', 'PCS', 350, 600, 500, 100, 2500, 300],
  ['PKU-007', 'Dynabolt 10x77mm Besi Kuning', 'Paku, Baut & Mur', 'PCS', 2200, 3500, 3000, 50, 480, 50],
  ['PKU-008', 'Fisher S6 + Sekrup (Isi 100)', 'Paku, Baut & Mur', 'BOX', 18000, 25000, 23000, 10, 120, 15],
  ['PKU-009', 'Baut Mur Hex M10x50 Galvanis', 'Paku, Baut & Mur', 'PCS', 1800, 3000, 2500, 50, 520, 60],

  // Kelistrikan (11)
  ['LST-001', 'Kabel Eterna NYM 3x2.5mm (50M)', 'Kelistrikan', 'ROLL', 625000, 725000, 695000, 3, 32, 5],
  ['LST-002', 'Saklar Tunggal Broco Galleo', 'Kelistrikan', 'PCS', 13500, 19000, 17500, 12, 210, 25],
  ['LST-003', 'Saklar Seri / Ganda Broco Galleo', 'Kelistrikan', 'PCS', 19500, 27000, 25000, 12, 195, 20],
  ['LST-004', 'Stop Kontak Tanam Broco Galleo', 'Kelistrikan', 'PCS', 15500, 22000, 20000, 12, 230, 25],
  ['LST-005', 'Stop Kontak 4 Lubang + Kabel 3M Uticon', 'Kelistrikan', 'PCS', 58000, 74000, 69000, 6, 85, 10],
  ['LST-006', 'MCB Schneider Domae 10A 1P', 'Kelistrikan', 'PCS', 52000, 66000, 62000, 10, 110, 15],
  ['LST-007', 'MCB Schneider Domae 16A 1P', 'Kelistrikan', 'PCS', 54000, 68000, 64000, 10, 105, 15],
  ['LST-008', 'Lampu LED Philips 12W Putih', 'Kelistrikan', 'PCS', 38000, 49000, 46000, 12, 190, 20],
  ['LST-009', 'Lampu LED Philips 19W Putih', 'Kelistrikan', 'PCS', 58000, 74000, 69000, 10, 140, 15],
  ['LST-010', 'Isolasi Listrik 3M National Hitam', 'Kelistrikan', 'PCS', 6500, 10000, 9000, 20, 320, 35],
  ['LST-011', 'Pipa Conduit Listrik 20mm Boss (2.9M)', 'Kelistrikan', 'BTG', 9500, 13500, 12000, 25, 290, 30],

  // Perkakas & Alat Tukang (12)
  ['PRK-001', 'Palu Kambing 16oz Gagang Fiber Tekiro', 'Perkakas & Alat Tukang', 'PCS', 54000, 72000, 67000, 6, 75, 10],
  ['PRK-002', 'Meteran Gulung 5M Karet Tekiro', 'Perkakas & Alat Tukang', 'PCS', 28000, 39000, 36000, 10, 130, 15],
  ['PRK-003', 'Meteran Gulung 7.5M Karet Tekiro', 'Perkakas & Alat Tukang', 'PCS', 38000, 52000, 48000, 10, 95, 12],
  ['PRK-004', 'Cetok / Sendok Semen Gagang Kayu 7"', 'Perkakas & Alat Tukang', 'PCS', 18000, 26000, 23500, 12, 160, 20],
  ['PRK-005', 'Waterpass Aluminium 60cm Magnet', 'Perkakas & Alat Tukang', 'PCS', 48000, 65000, 60000, 6, 65, 10],
  ['PRK-006', 'Gergaji Kayu 18 Inch Stanley', 'Perkakas & Alat Tukang', 'PCS', 72000, 95000, 89000, 5, 55, 8],
  ['PRK-007', 'Tang Kombinasi 7 Inch Tekiro', 'Perkakas & Alat Tukang', 'PCS', 44000, 59000, 55000, 6, 85, 10],
  ['PRK-008', 'Obeng Set Bolak-Balik Plus Minus', 'Perkakas & Alat Tukang', 'PCS', 16000, 24000, 21500, 12, 140, 15],
  ['PRK-009', 'Roll Cat Ace Oldfields 9 Inch + Gagang', 'Perkakas & Alat Tukang', 'PCS', 24000, 34000, 31000, 12, 150, 15],
  ['PRK-010', 'Bak Cat Plastik Tebal 9 Inch', 'Perkakas & Alat Tukang', 'PCS', 11000, 17000, 15000, 12, 130, 15],
  ['PRK-011', 'Ember Cor Hitam Anti Pecah No. 16', 'Perkakas & Alat Tukang', 'PCS', 7500, 12000, 10500, 20, 260, 30],
  ['PRK-012', 'Sekop Pasir Gagang Besi Cap Mata', 'Perkakas & Alat Tukang', 'PCS', 68000, 88000, 82000, 5, 60, 8],

  // Kunci & Engsel (8)
  ['KNC-001', 'Engsel Pintu Stainless 4 Inch (Sepasang)', 'Kunci & Engsel', 'PSG', 24000, 34000, 31000, 12, 180, 20],
  ['KNC-002', 'Engsel Jendela Stainless 3 Inch (Sepasang)', 'Kunci & Engsel', 'PSG', 16000, 23000, 21000, 12, 195, 20],
  ['KNC-003', 'Gembok Kuningan 50mm Leher Pendek', 'Kunci & Engsel', 'PCS', 34000, 48000, 44000, 10, 110, 12],
  ['KNC-004', 'Gembok Kuningan 60mm Leher Panjang', 'Kunci & Engsel', 'PCS', 44000, 62000, 57000, 10, 85, 10],
  ['KNC-005', 'Grendel Pintu Stainless 4 Inch', 'Kunci & Engsel', 'PCS', 14000, 21000, 19000, 12, 170, 20],
  ['KNC-006', 'Hak Angin Jendela Stainless 8 Inch', 'Kunci & Engsel', 'PCS', 15000, 22000, 20000, 12, 160, 20],
  ['KNC-007', 'Door Closer Penutup Pintu Otomatis', 'Kunci & Engsel', 'SET', 145000, 185000, 175000, 4, 38, 6],
  ['KNC-008', 'Silinder Kunci Pintu 60mm Kuningan', 'Kunci & Engsel', 'PCS', 42000, 58000, 54000, 6, 75, 10],

  // Pasir, Bata & Material Alam (7) — termasuk 2 item sengaja stok tipis untuk demo alert stok minimum!
  ['ALM-001', 'Pasir Lumajang Cor / Pasang (1 Pick Up)', 'Pasir, Bata & Material Alam', 'RIT', 285000, 360000, 340000, 3, 60, 8],
  ['ALM-002', 'Pasir Beton Muntilan (1 Dumptruk 6m3)', 'Pasir, Bata & Material Alam', 'TRUK', 1450000, 1750000, 1680000, 2, 18, 3],
  ['ALM-003', 'Batu Split / Koral Cor 1/2 (1 Pick Up)', 'Pasir, Bata & Material Alam', 'RIT', 310000, 390000, 370000, 3, 45, 6],
  ['ALM-004', 'Bata Merah Press Mojokerto', 'Pasir, Bata & Material Alam', 'PCS', 650, 900, 820, 1000, 18000, 2000],
  ['ALM-005', 'Batako Press Abu-Abu Standar', 'Pasir, Bata & Material Alam', 'PCS', 2600, 3500, 3200, 200, 4500, 500],
  ['ALM-006', 'Kalsium / Gamping Bubuk 20Kg', 'Pasir, Bata & Material Alam', 'SAK', 24000, 32000, 29500, 10, 6, 15], // stok menipis!
  ['ALM-007', 'Batu Kali Pondasi Belah (1 Pick Up)', 'Pasir, Bata & Material Alam', 'RIT', 240000, 315000, 295000, 3, 4, 10] // stok menipis!
];

// 10 Produk Multi-Varian (dibuat via produk.create, dengan stok toko + stok gudang!)
const PRODUK_VARIAN_LIST = [
  {
    sku: 'VAR-001', nama: 'Cat Tembok Avitex 5Kg', kategori: 'Cat Tembok', satuan_dasar: 'GALON',
    hpp: 112000, harga_ritel: 135000, harga_grosir: 129000, min_grosir_qty: 5, stok_min: 10, punya_varian: true,
    varian: [
      { nama_varian: 'Putih (SW)', sku: 'VAR-001-PTH', hpp: 112000, harga_ritel: 135000, harga_grosir: 129000, stok_toko: 40, stok_gudang: 60 },
      { nama_varian: 'Cream (710)', sku: 'VAR-001-CRM', hpp: 114000, harga_ritel: 138000, harga_grosir: 132000, stok_toko: 30, stok_gudang: 45 },
      { nama_varian: 'Abu Muda (760)', sku: 'VAR-001-ABU', hpp: 114000, harga_ritel: 138000, harga_grosir: 132000, stok_toko: 25, stok_gudang: 35 },
      { nama_varian: 'Biru Langit (735)', sku: 'VAR-001-BRU', hpp: 116000, harga_ritel: 140000, harga_grosir: 134000, stok_toko: 20, stok_gudang: 25 }
    ]
  },
  {
    sku: 'VAR-002', nama: 'Cat Kayu & Besi Avian 1Kg', kategori: 'Cat Kayu & Besi', satuan_dasar: 'KLG',
    hpp: 59000, harga_ritel: 72000, harga_grosir: 68500, min_grosir_qty: 6, stok_min: 8, punya_varian: true,
    varian: [
      { nama_varian: 'Putih Gloss', sku: 'VAR-002-PTH', hpp: 59000, harga_ritel: 72000, harga_grosir: 68500, stok_toko: 35, stok_gudang: 40 },
      { nama_varian: 'Hitam Gloss', sku: 'VAR-002-HTM', hpp: 59000, harga_ritel: 72000, harga_grosir: 68500, stok_toko: 35, stok_gudang: 40 },
      { nama_varian: 'Coklat Kayu (194)', sku: 'VAR-002-CKL', hpp: 60000, harga_ritel: 74000, harga_grosir: 70000, stok_toko: 25, stok_gudang: 30 },
      { nama_varian: 'Hijau Daun', sku: 'VAR-002-HJU', hpp: 60000, harga_ritel: 74000, harga_grosir: 70000, stok_toko: 20, stok_gudang: 25 }
    ]
  },
  {
    sku: 'VAR-003', nama: 'Besi Beton Polos SNI (12M)', kategori: 'Besi Beton SNI', satuan_dasar: 'BTG',
    hpp: 48000, harga_ritel: 58000, harga_grosir: 55000, min_grosir_qty: 20, stok_min: 20, punya_varian: true,
    varian: [
      { nama_varian: 'Diameter 8mm', sku: 'VAR-003-8MM', hpp: 48000, harga_ritel: 58000, harga_grosir: 55000, stok_toko: 90, stok_gudang: 180 },
      { nama_varian: 'Diameter 10mm', sku: 'VAR-003-10MM', hpp: 72000, harga_ritel: 85000, harga_grosir: 81000, stok_toko: 80, stok_gudang: 160 },
      { nama_varian: 'Diameter 12mm', sku: 'VAR-003-12MM', hpp: 104000, harga_ritel: 122000, harga_grosir: 117000, stok_toko: 60, stok_gudang: 140 }
    ]
  },
  {
    sku: 'VAR-004', nama: 'Pipa PVC Rucika AW (4M)', kategori: 'Pipa PVC & Fitting', satuan_dasar: 'BTG',
    hpp: 23000, harga_ritel: 29000, harga_grosir: 27000, min_grosir_qty: 20, stok_min: 15, punya_varian: true,
    varian: [
      { nama_varian: 'Ukuran 1/2 Inch', sku: 'VAR-004-05', hpp: 23000, harga_ritel: 29000, harga_grosir: 27000, stok_toko: 90, stok_gudang: 150 },
      { nama_varian: 'Ukuran 3/4 Inch', sku: 'VAR-004-075', hpp: 31000, harga_ritel: 39000, harga_grosir: 36500, stok_toko: 80, stok_gudang: 140 },
      { nama_varian: 'Ukuran 1 Inch', sku: 'VAR-004-10', hpp: 42000, harga_ritel: 52000, harga_grosir: 49000, stok_toko: 65, stok_gudang: 110 }
    ]
  },
  {
    sku: 'VAR-005', nama: 'Keramik Lantai Mulia 40x40', kategori: 'Keramik Lantai', satuan_dasar: 'DUS',
    hpp: 54000, harga_ritel: 66000, harga_grosir: 62500, min_grosir_qty: 15, stok_min: 15, punya_varian: true,
    varian: [
      { nama_varian: 'Putih Polos Glossy', sku: 'VAR-005-PTH', hpp: 54000, harga_ritel: 66000, harga_grosir: 62500, stok_toko: 60, stok_gudang: 120 },
      { nama_varian: 'Cream Marmer', sku: 'VAR-005-CRM', hpp: 58000, harga_ritel: 71000, harga_grosir: 67500, stok_toko: 55, stok_gudang: 100 },
      { nama_varian: 'Abu Kasar Anti Slip', sku: 'VAR-005-ABU', hpp: 60000, harga_ritel: 73000, harga_grosir: 69500, stok_toko: 45, stok_gudang: 90 }
    ]
  },
  {
    sku: 'VAR-006', nama: 'Kuas Cat Eterna Gagang Kayu', kategori: 'Perkakas & Alat Tukang', satuan_dasar: 'PCS',
    hpp: 4500, harga_ritel: 7000, harga_grosir: 6000, min_grosir_qty: 12, stok_min: 15, punya_varian: true,
    varian: [
      { nama_varian: 'Ukuran 1 Inch', sku: 'VAR-006-1', hpp: 4500, harga_ritel: 7000, harga_grosir: 6000, stok_toko: 100, stok_gudang: 80 },
      { nama_varian: 'Ukuran 2 Inch', sku: 'VAR-006-2', hpp: 7500, harga_ritel: 11500, harga_grosir: 10000, stok_toko: 95, stok_gudang: 80 },
      { nama_varian: 'Ukuran 3 Inch', sku: 'VAR-006-3', hpp: 12000, harga_ritel: 18000, harga_grosir: 16000, stok_toko: 80, stok_gudang: 60 },
      { nama_varian: 'Ukuran 4 Inch', sku: 'VAR-006-4', hpp: 16500, harga_ritel: 24000, harga_grosir: 21500, stok_toko: 60, stok_gudang: 50 }
    ]
  },
  {
    sku: 'VAR-007', nama: 'Mata Gerinda Potong 4 Inch', kategori: 'Perkakas & Alat Tukang', satuan_dasar: 'PCS',
    hpp: 4200, harga_ritel: 7000, harga_grosir: 6000, min_grosir_qty: 20, stok_min: 20, punya_varian: true,
    varian: [
      { nama_varian: 'Potong Besi Tipis WD', sku: 'VAR-007-BSI', hpp: 4200, harga_ritel: 7000, harga_grosir: 6000, stok_toko: 180, stok_gudang: 200 },
      { nama_varian: 'Potong Keramik Diamond', sku: 'VAR-007-KRM', hpp: 26000, harga_ritel: 38000, harga_grosir: 34000, stok_toko: 70, stok_gudang: 60 },
      { nama_varian: 'Poles / Amplas Flap 80', sku: 'VAR-007-FLP', hpp: 7500, harga_ritel: 12000, harga_grosir: 10500, stok_toko: 90, stok_gudang: 80 }
    ]
  },
  {
    sku: 'VAR-008', nama: 'Handle Kunci Pintu Bellucci Set', kategori: 'Kunci & Engsel', satuan_dasar: 'SET',
    hpp: 118000, harga_ritel: 155000, harga_grosir: 145000, min_grosir_qty: 4, stok_min: 5, punya_varian: true,
    varian: [
      { nama_varian: 'Silver Satin', sku: 'VAR-008-SLV', hpp: 118000, harga_ritel: 155000, harga_grosir: 145000, stok_toko: 30, stok_gudang: 35 },
      { nama_varian: 'Hitam Matte Minimalis', sku: 'VAR-008-BLK', hpp: 132000, harga_ritel: 175000, harga_grosir: 165000, stok_toko: 25, stok_gudang: 30 }
    ]
  },
  {
    sku: 'VAR-009', nama: 'Kabel Eterna NYM 2x1.5mm', kategori: 'Kelistrikan', satuan_dasar: 'ROLL',
    hpp: 335000, harga_ritel: 395000, harga_grosir: 378000, min_grosir_qty: 3, stok_min: 5, punya_varian: true,
    varian: [
      { nama_varian: 'Panjang 50 Meter', sku: 'VAR-009-50', hpp: 335000, harga_ritel: 395000, harga_grosir: 378000, stok_toko: 25, stok_gudang: 30 },
      { nama_varian: 'Panjang 100 Meter', sku: 'VAR-009-100', hpp: 660000, harga_ritel: 770000, harga_grosir: 740000, stok_toko: 15, stok_gudang: 20 }
    ]
  },
  {
    sku: 'VAR-010', nama: 'Sekrup Baja Ringan SDS (Box 1000)', kategori: 'Paku, Baut & Mur', satuan_dasar: 'BOX',
    hpp: 68000, harga_ritel: 85000, harga_grosir: 79000, min_grosir_qty: 5, stok_min: 10, punya_varian: true,
    varian: [
      { nama_varian: 'Ukuran 10x16mm (Kanal C)', sku: 'VAR-010-16', hpp: 68000, harga_ritel: 85000, harga_grosir: 79000, stok_toko: 45, stok_gudang: 60 },
      { nama_varian: 'Ukuran 12x20mm (Reng)', sku: 'VAR-010-20', hpp: 74000, harga_ritel: 92000, harga_grosir: 86000, stok_toko: 40, stok_gudang: 55 }
    ]
  }
];

// 10 Produk Multi-Satuan Konversi (dibuat via produk.create, dengan stok toko + stok gudang!)
const PRODUK_MULTISATUAN_LIST = [
  {
    sku: 'MS-001', nama: 'Semen Gresik 40Kg', kategori: 'Semen Portland', satuan_dasar: 'SAK',
    hpp: 51500, harga_ritel: 59000, harga_grosir: 56500, min_grosir_qty: 20, stok_toko: 240, stok_gudang: 600, stok_min: 50,
    satuan_konversi: [
      { satuan: 'RIT', faktor: 50, harga_ritel: 2825000, harga_grosir: 2775000 },
      { satuan: 'DO', faktor: 200, harga_ritel: 11000000, harga_grosir: 10800000 }
    ]
  },
  {
    sku: 'MS-002', nama: 'Paku Kayu 5cm (2 Inch)', kategori: 'Paku, Baut & Mur', satuan_dasar: 'KG',
    hpp: 17500, harga_ritel: 23000, harga_grosir: 21000, min_grosir_qty: 10, stok_toko: 180, stok_gudang: 350, stok_min: 30,
    satuan_konversi: [
      { satuan: 'DUS', faktor: 25, harga_ritel: 510000, harga_grosir: 490000 }
    ]
  },
  {
    sku: 'MS-003', nama: 'Kawat Bendrat / Beton', kategori: 'Besi Beton SNI', satuan_dasar: 'KG',
    hpp: 18500, harga_ritel: 24000, harga_grosir: 22000, min_grosir_qty: 10, stok_toko: 160, stok_gudang: 300, stok_min: 25,
    satuan_konversi: [
      { satuan: 'ROLL', faktor: 20, harga_ritel: 430000, harga_grosir: 410000 }
    ]
  },
  {
    sku: 'MS-004', nama: 'Kabel NYA 1.5mm Eterna', kategori: 'Kelistrikan', satuan_dasar: 'MTR',
    hpp: 2600, harga_ritel: 4000, harga_grosir: 3500, min_grosir_qty: 25, stok_toko: 600, stok_gudang: 1000, stok_min: 100,
    satuan_konversi: [
      { satuan: 'ROLL', faktor: 100, harga_ritel: 325000, harga_grosir: 310000 }
    ]
  },
  {
    sku: 'MS-005', nama: 'Lem Pipa PVC Isarplas Tube 45g', kategori: 'Pipa PVC & Fitting', satuan_dasar: 'PCS',
    hpp: 8500, harga_ritel: 12500, harga_grosir: 11000, min_grosir_qty: 12, stok_toko: 180, stok_gudang: 240, stok_min: 24,
    satuan_konversi: [
      { satuan: 'LUSIN', faktor: 12, harga_ritel: 132000, harga_grosir: 124000 }
    ]
  },
  {
    sku: 'MS-006', nama: 'Amplas Meteran Kain Grid 120', kategori: 'Perkakas & Alat Tukang', satuan_dasar: 'MTR',
    hpp: 6500, harga_ritel: 10000, harga_grosir: 9000, min_grosir_qty: 10, stok_toko: 250, stok_gudang: 400, stok_min: 30,
    satuan_konversi: [
      { satuan: 'ROLL', faktor: 50, harga_ritel: 410000, harga_grosir: 390000 }
    ]
  },
  {
    sku: 'MS-007', nama: 'Sekrup Gypsum Hitam 1 Inch', kategori: 'Paku, Baut & Mur', satuan_dasar: 'PCS',
    hpp: 90, harga_ritel: 200, harga_grosir: 150, min_grosir_qty: 100, stok_toko: 4000, stok_gudang: 8000, stok_min: 500,
    satuan_konversi: [
      { satuan: 'BOX', faktor: 500, harga_ritel: 68000, harga_grosir: 62000 }
    ]
  },
  {
    sku: 'MS-008', nama: 'Bata Ringan Hebel 10cm (60x20x10)', kategori: 'Pasir, Bata & Material Alam', satuan_dasar: 'PCS',
    hpp: 7400, harga_ritel: 9500, harga_grosir: 8800, min_grosir_qty: 83, stok_toko: 1200, stok_gudang: 4000, stok_min: 200,
    satuan_konversi: [
      { satuan: 'KUBIK', faktor: 83, harga_ritel: 720000, harga_grosir: 695000 }
    ]
  },
  {
    sku: 'MS-009', nama: 'Plamir Tembok Matex Putty', kategori: 'Cat Tembok', satuan_dasar: 'KG',
    hpp: 15500, harga_ritel: 21000, harga_grosir: 19500, min_grosir_qty: 10, stok_toko: 150, stok_gudang: 250, stok_min: 25,
    satuan_konversi: [
      { satuan: 'PAIL', faktor: 25, harga_ritel: 465000, harga_grosir: 445000 }
    ]
  },
  {
    sku: 'MS-010', nama: 'Seal Tape Pipa Onda 12mm', kategori: 'Pipa PVC & Fitting', satuan_dasar: 'PCS',
    hpp: 2800, harga_ritel: 5000, harga_grosir: 4200, min_grosir_qty: 12, stok_toko: 240, stok_gudang: 360, stok_min: 30,
    satuan_konversi: [
      { satuan: 'LUSIN', faktor: 12, harga_ritel: 48000, harga_grosir: 44000 }
    ]
  }
];

const BIAYA_TEMPLATE = [
  { kategori: 'Listrik & Air', nominal: 485000, keterangan: 'Tagihan listrik PLN toko & gudang bulan berjalan', sumber_dana: 'kas_toko' },
  { kategori: 'BBM & Transportasi', nominal: 250000, keterangan: 'Isi solar truk engkel kirim material proyek', sumber_dana: 'kas_kasir' },
  { kategori: 'BBM & Transportasi', nominal: 175000, keterangan: 'BBM pick up L300 antar pesanan semen & besi', sumber_dana: 'kas_kasir' },
  { kategori: 'Konsumsi & Karyawan', nominal: 140000, keterangan: 'Makan siang & kopi kuli bongkar truk semen', sumber_dana: 'kas_kasir' },
  { kategori: 'Internet & Komunikasi', nominal: 350000, keterangan: 'Langganan WiFi Indihome kasir & kuota admin WA', sumber_dana: 'bank' },
  { kategori: 'ATK & Perlengkapan', nominal: 125000, keterangan: 'Kertas struk thermal 58mm (20 roll) & nota rangkap', sumber_dana: 'kas_kasir' },
  { kategori: 'Perawatan & Servis', nominal: 320000, keterangan: 'Ganti oli & servis rem pick up pengantaran', sumber_dana: 'kas_toko' },
  { kategori: 'Perlengkapan Gudang', nominal: 165000, keterangan: 'Tali tampar, terpal tutup pasir & sarung tangan kerja', sumber_dana: 'kas_toko' },
  { kategori: 'Keamanan & Kebersihan', nominal: 150000, keterangan: 'Iuran kebersihan & keamanan ruko bulanan', sumber_dana: 'kas_toko' },
  { kategori: 'Bongkar Muat', nominal: 220000, keterangan: 'Upah kuli bongkar keramik & granit 250 dus', sumber_dana: 'kas_kasir' },
  { kategori: 'Promosi & Pemasaran', nominal: 275000, keterangan: 'Cetak spanduk promo & brosur daftar harga tukang', sumber_dana: 'bank' },
  { kategori: 'Lain-lain', nominal: 95000, keterangan: 'Air galon, tisu, & perlengkapan meja kasir', sumber_dana: 'kas_kasir' }
];

// Hitung grandTotal persis seperti backend aksiPenjualanCreate_
function hitungGrandTotal(items, diskonTransTipe, diskonTransNilai, ongkir, pengaturan) {
  let subtotalKotor = 0;
  let totalDiskonItem = 0;
  for (const it of items) {
    const kotor = Math.round(it.harga * it.qty);
    let disk = 0;
    if (it.diskon_tipe === 'persen') disk = Math.round(kotor * (Number(it.diskon_nilai || 0) / 100));
    else if (it.diskon_tipe === 'nominal') disk = Math.min(Math.round(Number(it.diskon_nilai || 0)), kotor);
    subtotalKotor += kotor;
    totalDiskonItem += disk;
  }
  const subStlhItem = subtotalKotor - totalDiskonItem;
  let diskTrans = 0;
  if (diskonTransTipe === 'persen') diskTrans = Math.round(subStlhItem * (Number(diskonTransNilai || 0) / 100));
  else if (diskonTransTipe === 'nominal') diskTrans = Math.min(Math.round(Number(diskonTransNilai || 0)), subStlhItem);

  const net = subStlhItem - diskTrans;
  let pajak = 0;
  if (pengaturan.pajak_aktif) {
    const pct = Number(pengaturan.pajak_persen ?? 11);
    pajak = Math.round(net * (pct / 100));
  }
  let pembulatan = 0;
  if (pengaturan.pembulatan_aktif) {
    const kel = Number(pengaturan.pembulatan_kelipatan) || 100;
    const dasar = net + pajak;
    const sisa = dasar % kel;
    if (sisa !== 0) pembulatan = kel - sisa;
  }
  const totalBarangNet = Math.round(net + pajak + pembulatan);
  return Math.round(totalBarangNet + (ongkir || 0));
}

async function main() {
  const mulai = Date.now();
  console.log(`=== SEED AKUN DEMO (TB-AKUNDEMO) — mode=${IS_SMOKE ? 'SMOKE' : 'SEDANG'}, target_sales=${TARGET_SALES} ===`);

  // 1. Login (gunakan owner jika --owner-pin diberikan agar modul Owner seperti Gaji & Tutup Buku juga bisa di-seed)
  let activeRole = 'admin';
  if (OWNER_PIN) {
    try {
      const loginOwner = await api('auth.login', { username: 'owner', pin: OWNER_PIN });
      activeToken = loginOwner.token;
      activeRole = loginOwner.user?.role || 'owner';
      console.log(`[1/16] Login Owner OK: ${loginOwner.user?.nama} (${activeRole})`);
    } catch (e) {
      console.log(`[1/16] Login Owner gagal (${e.message}), fallback ke demo admin...`);
    }
  }
  if (!activeToken) {
    const login = await api('auth.login', { username: DEMO_USER, pin: DEMO_PIN });
    activeToken = login.token;
    activeRole = login.user?.role || 'admin';
    console.log(`[1/16] Login OK: ${login.user?.nama} (${activeRole})`);
  }

  const pengRes = await api('pengaturan.get');
  const pengaturan = pengRes.pengaturan || {};

  // 2. Kategori & Sub-Kategori
  const katExisting = (await api('kategori.list')).items || [];
  const katByNama = new Map();
  for (const k of katExisting) {
    if (!k.deleted) katByNama.set(String(k.nama).trim().toLowerCase(), k);
  }
  const katToProcess = IS_SMOKE ? KATEGORI_TREE.slice(0, 2) : KATEGORI_TREE;
  let katCreated = 0;
  for (let i = 0; i < katToProcess.length; i++) {
    const g = katToProcess[i];
    let induk = katByNama.get(g.nama.toLowerCase());
    if (!induk) {
      induk = await api('kategori.create', { nama: g.nama, parent_id: '', urutan: i + 1 });
      katByNama.set(g.nama.toLowerCase(), induk);
      katCreated++;
    }
    for (let j = 0; j < g.sub.length; j++) {
      const subNama = g.sub[j];
      if (!katByNama.has(subNama.toLowerCase())) {
        const sub = await api('kategori.create', { nama: subNama, parent_id: induk.id, urutan: j + 1 });
        katByNama.set(subNama.toLowerCase(), sub);
        katCreated++;
      }
    }
  }
  console.log(`[2/11] Kategori siap: ${katByNama.size} total (${katCreated} baru)`);

  // 3. Produk (Import Massal 130 standar + 10 Multi-Varian + 10 Multi-Satuan = 150)
  const prdInit = await fetchAllProduk();
  const prdSkuSet = new Set(prdInit.map((p) => String(p.sku || '').toLowerCase()));

  const importSource = IS_SMOKE ? PRODUK_IMPORT_LIST.slice(0, 4) : PRODUK_IMPORT_LIST;
  const itemsToImport = [];
  for (const row of importSource) {
    const [sku, nama, katNama, satuan, hpp, ritel, grosir, minGrosir, stok, stokMin] = row;
    if (prdSkuSet.has(sku.toLowerCase())) continue;
    const katObj = katByNama.get(katNama.toLowerCase());
    itemsToImport.push({
      tipe: 'produk',
      sku,
      nama,
      kategori_id: katObj ? katObj.id : '',
      kategori: katNama,
      satuan_dasar: satuan,
      hpp,
      harga_ritel: ritel,
      harga_grosir: grosir,
      min_grosir_qty: minGrosir,
      stok,
      stok_min: stokMin,
      aktif: true
    });
  }
  if (itemsToImport.length > 0) {
    const impRes = await api('produk.importMassal', {
      items: itemsToImport,
      opsi: { perbarui_harga: true, perbarui_info: true, perbarui_stok: true, buat_kategori_otomatis: true }
    }, { timeoutMs: 90000 });
    console.log(`[3a/11] Import massal produk standar: ditambah=${impRes.ditambah}, gagal=${(impRes.gagal || []).length}`);
    if (impRes.gagal && impRes.gagal.length) {
      console.log('   Contoh gagal import:', impRes.gagal.slice(0, 3));
    }
  } else {
    console.log(`[3a/11] Produk standar sudah ada semua (skip import).`);
  }

  // Produk Multi-Varian
  const varSource = IS_SMOKE ? PRODUK_VARIAN_LIST.slice(0, 1) : PRODUK_VARIAN_LIST;
  let varCreated = 0;
  for (const pv of varSource) {
    if (prdSkuSet.has(pv.sku.toLowerCase())) continue;
    const katObj = katByNama.get(pv.kategori.toLowerCase());
    await api('produk.create', {
      sku: pv.sku,
      nama: pv.nama,
      kategori_id: katObj ? katObj.id : '',
      satuan_dasar: pv.satuan_dasar,
      hpp: pv.hpp,
      harga_ritel: pv.harga_ritel,
      harga_grosir: pv.harga_grosir,
      min_grosir_qty: pv.min_grosir_qty,
      stok_min: pv.stok_min,
      punya_varian: true,
      varian: pv.varian,
      aktif: true
    });
    varCreated++;
  }

  // Produk Multi-Satuan
  const msSource = IS_SMOKE ? PRODUK_MULTISATUAN_LIST.slice(0, 1) : PRODUK_MULTISATUAN_LIST;
  let msCreated = 0;
  for (const pm of msSource) {
    if (prdSkuSet.has(pm.sku.toLowerCase())) continue;
    const katObj = katByNama.get(pm.kategori.toLowerCase());
    await api('produk.create', {
      sku: pm.sku,
      nama: pm.nama,
      kategori_id: katObj ? katObj.id : '',
      satuan_dasar: pm.satuan_dasar,
      hpp: pm.hpp,
      harga_ritel: pm.harga_ritel,
      harga_grosir: pm.harga_grosir,
      min_grosir_qty: pm.min_grosir_qty,
      stok_toko: pm.stok_toko,
      stok_gudang: pm.stok_gudang,
      stok_min: pm.stok_min,
      punya_varian: false,
      satuan_konversi: pm.satuan_konversi,
      aktif: true
    });
    msCreated++;
  }

  const allProducts = await fetchAllProduk();
  console.log(`[3b/11] Produk total aktif: ${allProducts.length} (varian baru=${varCreated}, multi-satuan baru=${msCreated})`);

  // 4. Supplier
  const supInit = (await api('supplier.list', { limit: 200 })).items || [];
  const supNamaSet = new Set(supInit.map((s) => String(s.nama || '').trim().toLowerCase()));
  const supSource = IS_SMOKE ? SUPPLIER_LIST.slice(0, 1) : SUPPLIER_LIST;
  let supCreated = 0;
  for (const s of supSource) {
    if (supNamaSet.has(s.nama.toLowerCase())) continue;
    await api('supplier.create', s);
    supCreated++;
  }
  const allSuppliers = (await api('supplier.list', { limit: 200 })).items || [];
  console.log(`[4/11] Supplier total: ${allSuppliers.length} (${supCreated} baru)`);

  // 5. Pelanggan + Deposit + Hadiah Loyalti
  const pelInit = (await api('pelanggan.list', { limit: 200 })).items || [];
  const pelNamaSet = new Set(pelInit.map((p) => String(p.nama || '').trim().toLowerCase()));
  const pelSource = IS_SMOKE ? PELANGGAN_LIST.slice(0, 2) : PELANGGAN_LIST;
  let pelCreated = 0;
  for (const pl of pelSource) {
    if (pelNamaSet.has(pl.nama.toLowerCase())) continue;
    try {
      await api('pelanggan.create', pl);
      pelCreated++;
    } catch (e) {
      if (e.code !== 'CONFLICT') throw e;
    }
  }
  const allPelanggan = (await api('pelanggan.list', { limit: 200 })).items || [];
  const members = allPelanggan.filter((p) => p.tipe === 'member' && p.aktif !== false);
  const umumPel = allPelanggan.filter((p) => p.tipe !== 'member' && p.aktif !== false);
  console.log(`[5a/11] Pelanggan total: ${allPelanggan.length} (member=${members.length}, umum=${umumPel.length}, baru=${pelCreated})`);

  // Tambah Deposit untuk 6 member pertama jika saldo_deposit == 0
  const depositTargets = members.filter((m) => Number(m.saldo_deposit || 0) === 0).slice(0, IS_SMOKE ? 1 : 6);
  for (const m of depositTargets) {
    const nom = pick([2000000, 3500000, 5000000, 7500000, 10000000]);
    await api('deposit.tambah', {
      pelanggan_id: m.id,
      jumlah: nom,
      metode: pick(['transfer', 'tunai']),
      catatan: 'Saldo titipan proyek material (Demo)'
    });
    m.saldo_deposit = nom;
  }

  // Hadiah Loyalti
  const hadInit = (await api('hadiah.list')).items || [];
  const hadNamaSet = new Set(hadInit.map((h) => String(h.nama || '').trim().toLowerCase()));
  const hadSource = IS_SMOKE ? HADIAH_LIST.slice(0, 1) : HADIAH_LIST;
  let hadCreated = 0;
  for (const h of hadSource) {
    if (hadNamaSet.has(h.nama.toLowerCase())) continue;
    await api('hadiah.create', h);
    hadCreated++;
  }
  console.log(`[5b/11] Deposit ditambah: ${depositTargets.length} member | Hadiah loyalti baru: ${hadCreated}`);

  // 6. Pembelian / Kulakan (24 faktur historis + min 4 faktur pada bulan berjalan!) + sebagian bayar hutang
  const beliInit = (await api('pembelian.list', { limit: 250 })).items || [];
  const nowRef = new Date();
  const ymNow = `${nowRef.getFullYear()}-${pad2(nowRef.getMonth() + 1)}`;
  const prevRef = new Date(nowRef.getFullYear(), nowRef.getMonth() - 1, 1);
  const ymLalu = `${prevRef.getFullYear()}-${pad2(prevRef.getMonth() + 1)}`;
  const beliBulanIni = beliInit.filter((b) => String(b.tanggal || b.created_at || '').startsWith(ymNow)).length;

  const targetBeli = IS_SMOKE ? 1 : 24;
  const needHistBeli = Math.max(0, targetBeli - beliInit.length);
  const needBulanIniBeli = IS_SMOKE ? 0 : Math.max(0, 4 - beliBulanIni);
  const needBeli = Math.max(needHistBeli, needBulanIniBeli);
  const prodNonVar = allProducts.filter((p) => !p.punya_varian && Number(p.hpp || 0) > 0 && p.sku !== 'ALM-006' && p.sku !== 'ALM-007');
  const prodWithVar = allProducts.filter((p) => p.punya_varian && Array.isArray(p.varian) && p.varian.length > 0);
  let beliCreated = 0;

  for (let i = 0; i < needBeli; i++) {
    const sup = allSuppliers[i % allSuppliers.length];
    const paksaBulanIni = i < needBulanIniBeli;
    const maxHariDiBulan = Math.max(1, nowRef.getDate() - 1);
    const daysAgo = IS_SMOKE
      ? 2
      : (paksaBulanIni
        ? randInt(0, Math.min(12, maxHariDiBulan))
        : Math.max(1, Math.round(58 - (i * 56) / Math.max(1, needBeli - 1))));
    const itemCount = randInt(2, 4);
    const pickedIds = new Set();
    const items = [];
    let estTotal = 0;

    for (let k = 0; k < itemCount; k++) {
      const useVar = prodWithVar.length > 0 && rand() < 0.25;
      if (useVar) {
        const pr = pick(prodWithVar);
        const vr = pick(pr.varian);
        const key = `${pr.id}:${vr.id}`;
        if (pickedIds.has(key)) continue;
        pickedIds.add(key);
        const qty = randInt(10, 35);
        const hargaBeli = Math.max(1000, Number(vr.hpp || pr.hpp || 10000));
        const lokasiMasuk = pick(['toko', 'gudang', 'split']);
        const qToko = lokasiMasuk === 'split' ? Math.floor(qty * 0.4) : (lokasiMasuk === 'toko' ? qty : 0);
        const qGdg = qty - qToko;
        items.push({
          produk_id: pr.id,
          varian_id: vr.id,
          nama: `${pr.nama} - ${vr.nama_varian}`,
          satuan: pr.satuan_dasar,
          faktor: 1,
          qty,
          harga_beli: hargaBeli,
          diskon_persen: pick([0, 0, 2, 5]),
          lokasi_masuk: lokasiMasuk,
          qty_toko: qToko,
          qty_gudang: qGdg
        });
        estTotal += qty * hargaBeli;
      } else {
        const pr = pick(prodNonVar);
        if (pickedIds.has(pr.id)) continue;
        pickedIds.add(pr.id);
        const qty = Number(pr.hpp) > 200000 ? randInt(3, 12) : randInt(15, 60);
        const hargaBeli = Math.max(100, Number(pr.hpp || 5000));
        const lokasiMasuk = pick(['toko', 'gudang', 'split']);
        const qToko = lokasiMasuk === 'split' ? Math.floor(qty * 0.45) : (lokasiMasuk === 'toko' ? qty : 0);
        const qGdg = qty - qToko;
        items.push({
          produk_id: pr.id,
          nama: pr.nama,
          satuan: pr.satuan_dasar,
          faktor: 1,
          qty,
          harga_beli: hargaBeli,
          diskon_persen: pick([0, 0, 0, 2.5, 5]),
          lokasi_masuk: lokasiMasuk,
          qty_toko: qToko,
          qty_gudang: qGdg
        });
        estTotal += qty * hargaBeli;
      }
    }
    if (!items.length) continue;

    const ongkir = pick([0, 50000, 100000, 150000]);
    const bongkar = pick([0, 25000, 50000]);
    // 55% lunas, 25% DP sebagian, 20% hutang penuh
    const r = rand();
    const bayar = r < 0.55 ? Math.round(estTotal + ongkir + bongkar + 500000) : (r < 0.80 ? Math.round(estTotal * 0.4) : 0);
    await api('pembelian.create', {
      supplier_id: sup.id,
      no_faktur_supplier: `SUP-${2026}${pad2(randInt(10, 12))}-${String(1000 + i)}`,
      tanggal: formatDateOffset(daysAgo, randInt(8, 15), randInt(10, 55)),
      jatuh_tempo: formatYmdOffset(Math.max(3, 30 - daysAgo)),
      ongkir,
      biaya_bongkar: bongkar,
      biaya_masuk_hutang: true,
      metode_alokasi_biaya: 'proporsional',
      bayar,
      catatan: 'Kulakan rutin stok toko & gudang (Demo)',
      items
    });
    beliCreated++;
  }

  // Bayar cicilan/pelunasan untuk maks 4 hutang supplier
  let hutangPaid = 0;
  if (!IS_SMOKE) {
    const hutRes = await api('hutang.list');
    const hutAktif = (hutRes.items || []).filter((h) => h.status !== 'lunas' && Number(h.sisa || 0) > 0);
    for (let i = 0; i < Math.min(4, hutAktif.length); i++) {
      const h = hutAktif[i];
      const sisa = Number(h.sisa);
      const bayar = i < 2 ? sisa : Math.max(50000, Math.round(sisa * 0.5));
      await api('hutang.bayar', {
        id: h.id,
        jumlah: Math.min(sisa, bayar),
        metode: pick(['transfer', 'tunai']),
        catatan: i < 2 ? 'Pelunasan faktur supplier (Demo)' : 'Cicilan termin 1 supplier (Demo)'
      });
      hutangPaid++;
    }
  }
  console.log(`[6/11] Pembelian baru: ${beliCreated} (total=${beliInit.length + beliCreated}) | Bayar hutang: ${hutangPaid}`);

  // Segarkan master produk supaya stok toko/gudang terbaru akurat
  const freshProducts = await fetchAllProduk();

  // 7. Transfer Gudang (5 transaksi)
  const trInit = (await api('gudang.transferList')).items || [];
  let trCreated = 0;
  if (!IS_SMOKE && trInit.length < 5) {
    const canFromGudang = freshProducts.filter((p) => !p.punya_varian && Number(p.stok_gudang || 0) >= 15);
    const needTr = 5 - trInit.length;
    for (let i = 0; i < needTr && i < canFromGudang.length; i++) {
      const pr = canFromGudang[i];
      const qtyMove = Math.min(10, Math.floor(Number(pr.stok_gudang) * 0.25));
      if (qtyMove < 1) continue;
      await api('gudang.transfer', {
        arah: 'gudang_ke_toko',
        pembawa: pick(['EKO', 'Pak Slamet', 'Mas Budi']),
        catatan: 'Restok rak display toko dari gudang belakang (Demo)',
        items: [{ produk_id: pr.id, satuan: pr.satuan_dasar, qty: qtyMove }]
      });
      trCreated++;
    }
  }
  console.log(`[7/11] Transfer gudang baru: ${trCreated}`);

  // 8. Penawaran / RAB Proyek (6 dokumen)
  const rabInit = (await api('penawaran.list')).items || [];
  const targetRab = IS_SMOKE ? 1 : 6;
  const rabJudul = [
    'RAB Renovasi Dapur & Kamar Mandi',
    'Penawaran Material Ruko 2 Lantai Jl. Dhoho',
    'RAB Pengecatan & Plafon Masjid Al-Ikhlas',
    'Penawaran Atap Baja Ringan & Spandek 120m2',
    'RAB Pasangan Hebel & Plester Kost Putri',
    'Penawaran Instalasi Pipa & Listrik Rumah Baru'
  ];
  let rabCreated = 0;
  const poolStandar = freshProducts.filter((p) => !p.punya_varian && Number(p.harga_ritel || 0) > 0);
  for (let i = rabInit.length; i < targetRab; i++) {
    const pel = members[i % members.length] || allPelanggan[0];
    const items = [];
    for (let k = 0; k < randInt(3, 5); k++) {
      const pr = pick(poolStandar);
      const qty = randInt(5, 30);
      items.push({
        produk_id: pr.id,
        nama: pr.nama,
        satuan: pr.satuan_dasar,
        faktor: 1,
        qty,
        harga: Number(pr.harga_grosir || pr.harga_ritel),
        harga_asli: Number(pr.harga_ritel),
        hpp: Number(pr.hpp || 0),
        tipe_harga: 'grosir'
      });
    }
    await api('penawaran.create', {
      pelanggan_id: pel ? pel.id : '',
      judul_proyek: rabJudul[i % rabJudul.length],
      berlaku_hari: 14,
      catatan: 'Harga mengikat 14 hari, pengiriman gratis area kota (Demo)',
      items
    });
    rabCreated++;
  }
  console.log(`[8/11] Penawaran/RAB baru: ${rabCreated}`);

  // 9. Biaya Operasional (12 catatan) & Pegawai + Kasbon Pegawai
  const biayaInit = (await api('biaya.list')).items || [];
  const biayaBulanIni = biayaInit.filter((b) => String(b.tanggal || b.created_at || '').startsWith(ymNow)).length;
  const targetBiaya = IS_SMOKE ? 1 : BIAYA_TEMPLATE.length;
  let biayaCreated = 0;
  for (let i = biayaInit.length; i < targetBiaya; i++) {
    await api('biaya.create', BIAYA_TEMPLATE[i]);
    biayaCreated++;
  }
  if (!IS_SMOKE && biayaBulanIni === 0 && biayaInit.length >= targetBiaya) {
    for (let i = 0; i < 3; i++) {
      await api('biaya.create', BIAYA_TEMPLATE[i % BIAYA_TEMPLATE.length]);
      biayaCreated++;
    }
  }

  let pgwList = (await api('pegawai.list')).items || [];
  let pgwCreated = 0;
  if (!IS_SMOKE && pgwList.length < 3 && activeRole === 'owner') {
    const pgwTemplates = [
      { nama: 'EKO', jabatan: 'Staf Gudang & Kirim', hp: '081234500101', skema_gaji: 'harian', gaji_pokok: 110000, uang_makan: 20000, tarif_lembur: 18000, pin_absen: '1122' },
      { nama: 'PUTRI', jabatan: 'Kasir', hp: '081234500102', skema_gaji: 'harian', gaji_pokok: 100000, uang_makan: 20000, tarif_lembur: 15000, pin_absen: '2233' },
      { nama: 'BUDI SANTOSO', jabatan: 'Sopir Armada', hp: '081234500103', skema_gaji: 'harian', gaji_pokok: 120000, uang_makan: 25000, tarif_lembur: 20000, pin_absen: '3344' }
    ];
    const pgwNamaSet = new Set(pgwList.map((p) => String(p.nama || '').trim().toUpperCase()));
    for (const pt of pgwTemplates) {
      if (pgwList.length + pgwCreated >= 3) break;
      if (pgwNamaSet.has(pt.nama.toUpperCase())) continue;
      try {
        await api('pegawai.create', pt);
        pgwCreated++;
      } catch (e) {
        console.log('   [warn pegawai.create]', e.message);
        break;
      }
    }
    if (pgwCreated > 0) pgwList = (await api('pegawai.list')).items || [];
  }
  const kasbonInit = (await api('kasbon.list')).items || [];
  let kasbonCreated = 0;
  const targetKasbon = IS_SMOKE ? 0 : 4;
  if (pgwList.length && kasbonInit.length < targetKasbon) {
    const kasbonSample = [
      { idx: 0, jumlah: 300000, daysAgo: 12, ket: 'Kasbon servis motor harian (Demo)' },
      { idx: 1, jumlah: 250000, daysAgo: 8, ket: 'Kasbon kebutuhan sekolah anak (Demo)' },
      { idx: 0, jumlah: 500000, daysAgo: 4, ket: 'Kasbon berobat keluarga (Demo)' },
      { idx: 1, jumlah: 200000, daysAgo: 1, ket: 'Kasbon pulsa & transport (Demo)' }
    ];
    for (let i = kasbonInit.length; i < targetKasbon; i++) {
      const ks = kasbonSample[i];
      const pgw = pgwList[ks.idx % pgwList.length];
      await api('kasbon.create', {
        pegawai_id: pgw.id,
        jumlah: ks.jumlah,
        sumber_dana: 'kas_toko',
        tanggal: formatYmdOffset(-ks.daysAgo),
        jatuh_tempo: formatYmdOffset(14),
        keterangan: ks.ket
      });
      kasbonCreated++;
    }
  }
  console.log(`[9/16] Biaya operasional baru: ${biayaCreated} | Pegawai baru: ${pgwCreated} | Kasbon baru: ${kasbonCreated}`);

  // 10. Buka Shift Kasir + Penjualan (target 300 nota realistis)
  let shiftAktif = (await api('shift.aktif')).shift;
  if (!shiftAktif) {
    const shRes = await api('shift.buka', { modal_awal: 1500000, catatan: 'Shift pagi operasional toko bangunan (Demo)' });
    shiftAktif = shRes.shift;
    console.log(`   Shift dibuka: ${shiftAktif.no_shift}`);
  }

  // Segarkan produk & stok persis sebelum loop penjualan, simpan tracker stok lokal agar 0 stok kurang
  const jualProducts = (await fetchAllProduk()).filter((p) => p.sku !== 'ALM-006' && p.sku !== 'ALM-007');
  const stokTokoMap = new Map();
  const stokGudangMap = new Map();
  for (const p of jualProducts) {
    if (p.punya_varian && Array.isArray(p.varian)) {
      for (const v of p.varian) {
        stokTokoMap.set(`${p.id}:${v.id}`, Number(v.stok_toko ?? v.stok ?? 0));
        stokGudangMap.set(`${p.id}:${v.id}`, Number(v.stok_gudang ?? 0));
      }
    } else {
      stokTokoMap.set(p.id, Number(p.stok_toko ?? p.stok ?? 0));
      stokGudangMap.set(p.id, Number(p.stok_gudang ?? 0));
    }
  }

  // Refresh pelanggan agar piutang & deposit akurat
  const pelFresh = (await api('pelanggan.list', { limit: 200 })).items || [];
  const memberFresh = pelFresh.filter((p) => p.tipe === 'member' && p.aktif !== false);
  const umumFresh = pelFresh.filter((p) => p.tipe !== 'member' && p.aktif !== false);
  const memberSisaLimit = new Map(memberFresh.map((m) => [m.id, Number(m.sisa_limit ?? m.limit_kredit ?? 0)]));
  const memberDeposit = new Map(memberFresh.map((m) => [m.id, Number(m.saldo_deposit ?? 0)]));

  const existingSalesRes = await api('penjualan.list', { limit: 500 });
  const existingSalesItems = existingSalesRes.items || [];
  const existingSalesCount = Number(existingSalesRes.total ?? existingSalesItems.length);
  const salesBulanIni = existingSalesItems.filter((s) => String(s.tanggal || s.created_at || '').startsWith(ymNow)).length;
  const minBulanIniSales = (IS_SMOKE || SALES_ARG) ? 0 : Math.max(0, 15 - salesBulanIni);
  const needSales = Math.max(Math.max(0, TARGET_SALES - existingSalesCount), minBulanIniSales);
  console.log(`[10/16] Penjualan eksisting=${existingSalesCount} (bulan ini=${salesBulanIni}), akan dibuat=${needSales} nota...`);

  const createdSales = [];
  let salesFailed = 0;
  let didCloseFirstShift = IS_SMOKE || existingSalesCount >= 100;
  const closeShiftAt = Math.min(80, Math.floor(needSales * 0.3));

  for (let i = 0; i < needSales; i++) {
    // Tutup shift pertama setelah ~80 transaksi lalu buka shift siang agar Z-Report terisi!
    if (!didCloseFirstShift && i > 0 && i === closeShiftAt) {
      try {
        const shNow = await api('shift.aktif');
        if (shNow.shift && shNow.ringkasan) {
          const kasSistem = Math.round(Number(shNow.ringkasan.total_laci || 0));
          await api('shift.tutup', {
            id: shNow.shift.id,
            kas_fisik: kasSistem,
            catatan: 'Tutup shift pagi (kas pas sesuai sistem — Demo)'
          });
          const sh2 = await api('shift.buka', {
            modal_awal: 1000000,
            catatan: 'Shift siang operasional kasir (Demo)'
          });
          console.log(`   Z-Report shift pagi ditutup & buka shift baru: ${sh2.shift?.no_shift}`);
        }
      } catch (e) {
        console.log('   Catatan rotasi shift:', e.message);
      }
      didCloseFirstShift = true;
    }

    const itemCount = randInt(1, 4);
    const items = [];
    const usedKey = new Set();

    for (let k = 0; k < itemCount * 2 && items.length < itemCount; k++) {
      const pr = pick(jualProducts);
      if (pr.punya_varian && Array.isArray(pr.varian) && pr.varian.length) {
        const vr = pick(pr.varian);
        const key = `${pr.id}:${vr.id}`;
        if (usedKey.has(key)) continue;
        const stToko = stokTokoMap.get(key) || 0;
        const stGdg = stokGudangMap.get(key) || 0;
        const lok = stToko >= 4 ? 'toko' : (stGdg >= 4 ? 'gudang' : '');
        if (!lok) continue;
        const avail = lok === 'toko' ? stToko : stGdg;
        const qty = Math.min(randInt(1, 4), Math.floor(avail));
        if (qty < 1) continue;
        usedKey.add(key);
        const hRitel = Number(vr.harga_ritel || pr.harga_ritel);
        const hGrosir = Number(vr.harga_grosir || hRitel);
        const isGrosir = qty >= Number(pr.min_grosir_qty || 999);
        items.push({
          produk_id: pr.id,
          varian_id: vr.id,
          satuan: pr.satuan_dasar,
          qty,
          harga_asli: hRitel,
          harga: isGrosir ? hGrosir : hRitel,
          tipe_harga: isGrosir ? 'grosir' : 'ritel',
          lokasi_stok: lok,
          _key: key,
          _qtyDasar: qty
        });
      } else {
        const key = pr.id;
        if (usedKey.has(key)) continue;
        const stToko = stokTokoMap.get(key) || 0;
        const stGdg = stokGudangMap.get(key) || 0;
        const satKonvList = Array.isArray(pr.satuan_konversi) ? pr.satuan_konversi.filter((s) => !s.deleted) : [];
        let sat = pr.satuan_dasar;
        let faktor = 1;
        let hRitel = Number(pr.harga_ritel);
        let hGrosir = Number(pr.harga_grosir || hRitel);

        // 25% peluang pakai satuan konversi jika tersedia & stok cukup
        if (satKonvList.length && rand() < 0.25) {
          const sk = satKonvList[0];
          const f = Number(sk.faktor) || 1;
          if (stToko >= f || stGdg >= f) {
            sat = sk.satuan;
            faktor = f;
            hRitel = Number(sk.harga_ritel);
            hGrosir = Number(sk.harga_grosir || hRitel);
          }
        }
        const lok = stToko >= faktor * 2 ? 'toko' : (stGdg >= faktor * 2 ? 'gudang' : (stToko >= faktor ? 'toko' : (stGdg >= faktor ? 'gudang' : '')));
        if (!lok) continue;
        const avail = lok === 'toko' ? stToko : stGdg;
        const maxQty = Math.max(1, Math.min(faktor > 1 ? 2 : 6, Math.floor(avail / faktor)));
        const qty = randInt(1, maxQty);
        usedKey.add(key);
        const isGrosir = faktor === 1 && qty >= Number(pr.min_grosir_qty || 999);
        items.push({
          produk_id: pr.id,
          satuan: sat,
          qty,
          harga_asli: hRitel,
          harga: isGrosir ? hGrosir : hRitel,
          tipe_harga: isGrosir ? 'grosir' : 'ritel',
          lokasi_stok: lok,
          _key: key,
          _qtyDasar: qty * faktor
        });
      }
    }
    if (!items.length) continue;

    // Pilih pelanggan: 55% member, 25% umum terdaftar, 20% pembeli langsung (walk-in)
    const rPel = rand();
    let pel = null;
    if (rPel < 0.55 && memberFresh.length) pel = pick(memberFresh);
    else if (rPel < 0.80 && umumFresh.length) pel = pick(umumFresh);

    // Pengiriman: 18% dikirim (+ ongkir), sebagian bon barang (qty_dibawa < qty)
    const isKirim = rand() < 0.18;
    const ongkir = isKirim ? pick([0, 25000, 50000, 75000]) : 0;
    const statusAntar = isKirim ? pick(['belum_dikirim', 'belum_dikirim', 'selesai']) : 'selesai';
    if (isKirim && rand() < 0.35 && items[0].qty >= 2) {
      items[0].qty_dibawa = Math.floor(items[0].qty / 2);
    }

    // Diskon nota kecil (15% peluang, maks 3% agar selalu jauh di atas HPP)
    const pakaiDiskon = rand() < 0.15;
    const diskonTipe = pakaiDiskon ? 'persen' : '';
    const diskonNilai = pakaiDiskon ? pick([2, 3]) : 0;

    const grandTotal = hitungGrandTotal(items, diskonTipe, diskonNilai, ongkir, pengaturan);

    // Tentukan metode bayar
    let pembayaran = [];
    const rPay = rand();
    const isMember = pel && pel.tipe === 'member';
    const sisaLim = isMember ? (memberSisaLimit.get(pel.id) || 0) : 0;
    const saldoDep = isMember ? (memberDeposit.get(pel.id) || 0) : 0;

    if (isMember && rPay < 0.16 && sisaLim >= grandTotal) {
      // Tempo penuh atau DP 30% + Tempo
      if (rand() < 0.5 && grandTotal >= 200000) {
        const dp = Math.round((grandTotal * 0.3) / 1000) * 1000;
        const tempo = grandTotal - dp;
        pembayaran = [
          { metode: pick(['tunai', 'transfer']), jumlah: dp, referensi: 'DP Proyek' },
          { metode: 'tempo', jumlah: tempo, referensi: '' }
        ];
        memberSisaLimit.set(pel.id, sisaLim - tempo);
      } else {
        pembayaran = [{ metode: 'tempo', jumlah: grandTotal, referensi: '' }];
        memberSisaLimit.set(pel.id, sisaLim - grandTotal);
      }
    } else if (isMember && rPay >= 0.16 && rPay < 0.22 && saldoDep >= grandTotal) {
      pembayaran = [{ metode: 'deposit', jumlah: grandTotal, referensi: 'Potong Saldo Titipan' }];
      memberDeposit.set(pel.id, saldoDep - grandTotal);
    } else if (rPay < 0.68) {
      const bayarTunai = Math.ceil(grandTotal / 10000) * 10000;
      pembayaran = [{ metode: 'tunai', jumlah: Math.max(grandTotal, bayarTunai), referensi: '' }];
    } else if (rPay < 0.86) {
      pembayaran = [{ metode: 'transfer', jumlah: grandTotal, referensi: pick(['BCA', 'BRI', 'Mandiri']) }];
    } else if (rPay < 0.96) {
      pembayaran = [{ metode: 'qris', jumlah: grandTotal, referensi: 'QRIS Toko' }];
    } else {
      const half = Math.round((grandTotal * 0.5) / 1000) * 1000;
      pembayaran = [
        { metode: 'tunai', jumlah: half, referensi: '' },
        { metode: 'transfer', jumlah: grandTotal - half, referensi: 'BCA' }
      ];
    }

    const cleanItems = items.map(({ _key, _qtyDasar, ...rest }) => rest);
    try {
      const res = await api('penjualan.create', {
        pelanggan_id: pel ? pel.id : '',
        items: cleanItems,
        diskon_tipe: diskonTipe,
        diskon_nilai: diskonNilai,
        pengiriman: isKirim ? 'dikirim' : 'ambil',
        alamat_kirim: isKirim ? (pel?.alamat || 'Area Kota Kediri') : '',
        status_antar: statusAntar,
        ongkir,
        pembayaran,
        catatan: isKirim ? 'Kirim armada toko (Demo)' : ''
      });
      // Kurangi tracker stok lokal
      for (const it of items) {
        if (it.lokasi_stok === 'gudang') stokGudangMap.set(it._key, (stokGudangMap.get(it._key) || 0) - it._qtyDasar);
        else stokTokoMap.set(it._key, (stokTokoMap.get(it._key) || 0) - it._qtyDasar);
      }
      createdSales.push(res.penjualan || res);
    } catch (e) {
      salesFailed++;
      if (salesFailed <= 5) console.log(`   [warn sale #${i + 1}] ${e.message}`);
    }

    if ((i + 1) % 10 === 0 || i + 1 === needSales) {
      const elapsed = Math.round((Date.now() - mulai) / 1000);
      console.log(`   Progress penjualan: ${i + 1}/${needSales} (ok=${createdSales.length}, gagal=${salesFailed}, ${elapsed}s)`);
    }
  }

  // 11. Bayar sebagian piutang (maks 8) & 3 Retur penjualan
  let piutangPaid = 0;
  let returDone = 0;
  if (!IS_SMOKE) {
    const ptRes = await api('piutang.list');
    const ptAktif = (ptRes.items || []).filter((p) => p.status !== 'lunas' && Number(p.sisa || 0) > 0);
    for (let i = 0; i < Math.min(8, ptAktif.length); i++) {
      const pt = ptAktif[i];
      const sisa = Number(pt.sisa);
      const nom = i < 3 ? sisa : Math.max(25000, Math.round((sisa * 0.5) / 1000) * 1000);
      try {
        await api('piutang.bayar', {
          id: pt.id,
          jumlah: Math.min(sisa, nom),
          metode: pick(['tunai', 'transfer', 'qris']),
          catatan: i < 3 ? 'Pelunasan piutang proyek (Demo)' : 'Cicilan angsuran piutang (Demo)'
        });
        piutangPaid++;
      } catch (e) {
        console.log('   [warn piutang.bayar]', e.message);
      }
    }

    // Buat 3 retur penjualan (admin langsung otomatis disetujui oleh backend)
    const retInit = (await api('retur.list')).items || [];
    if (retInit.length < 3) {
      const salesPool = createdSales.length ? createdSales : (existingSalesRes.items || []);
      const lunasSales = salesPool.filter((s) => s && s.id && s.status_bayar === 'lunas').slice(0, 3 - retInit.length);
      for (const sl of lunasSales) {
        try {
          const det = await api('penjualan.detail', { id: sl.id });
          const firstItem = (det.items || [])[0];
          if (!firstItem) continue;
          await api('retur.create', {
            tipe: 'jual',
            ref_id: sl.id,
            alasan: 'Kelebihan beli material proyek — retur kondisi baik (Demo)',
            metode_refund: 'kas',
            items: [{
              ref_item_id: firstItem.id,
              produk_id: firstItem.produk_id,
              varian_id: firstItem.varian_id || '',
              nama: firstItem.nama || 'Barang',
              satuan: firstItem.satuan || 'PCS',
              faktor: Number(firstItem.faktor || 1),
              qty: Math.min(1, Number(firstItem.qty || 1)),
              harga: Number(firstItem.harga || 0),
              kondisi: 'baik'
            }]
          });
          returDone++;
        } catch (e) {
          console.log('   [warn retur]', e.message);
        }
      }
    }
  }

  let opnameCreated = 0;
  let rusakCreated = 0;
  let kirimUpdated = 0;
  let tukarDone = 0;
  let absensiCreated = 0;
  let gajiCreated = 0;
  let tutupBulanDone = false;

  if (!IS_SMOKE) {
    // 12. Stok Opname (2 disetujui + 1 menunggu persetujuan)
    const opInit = (await api('opname.list')).items || [];
    if (opInit.length < 3) {
      const opPool = (await fetchAllProduk()).filter((p) => !p.punya_varian && Number(p.stok_toko || 0) >= 20);
      for (let i = opInit.length; i < 3 && i < opPool.length; i++) {
        const pr = opPool[i + 2] || opPool[i];
        const stToko = Number(pr.stok_toko || 0);
        const selisih = i === 0 ? -1 : (i === 1 ? 2 : -1);
        const disetujui = i < 2;
        try {
          await api('opname.create', {
            produk_id: pr.id,
            lokasi: 'toko',
            qty_fisik: Math.max(0, stToko + selisih),
            alasan: i === 0 ? 'Audit rak rutin — selisih hitung fisik (Demo)' : (i === 1 ? 'Temuan barang terselip di rak belakang (Demo)' : 'Draft opname mingguan menunggu ACC (Demo)'),
            langsung_setuju: disetujui
          });
          opnameCreated++;
        } catch (e) {
          console.log('   [warn opname.create]', e.message);
        }
      }
    }

    // 13. Barang Rusak (3 laporan: write-off & klaim supplier)
    const rskInit = (await api('rusak.list')).items || [];
    if (rskInit.length < 3) {
      const rskPool = (await fetchAllProduk()).filter((p) => !p.punya_varian && Number(p.stok_toko || 0) >= 15 && p.sku !== 'ALM-006' && p.sku !== 'ALM-007');
      const rskSpecs = [
        { kat: 'Semen Membatu / Lembap', tindak: 'write_off', ket: 'Kemasan robek & mengeras kena rembesan hujan (Demo)' },
        { kat: 'Pecah / Retak Pengiriman', tindak: 'klaim_supplier', ket: 'Sudut retak saat bongkar muat gudang — klaim retur supplier (Demo)' },
        { kat: 'Kemasan Penyok / Bocor', tindak: 'klaim_supplier', ket: 'Kaleng penyok & tutup rembes dari ekspedisi supplier (Demo)' }
      ];
      for (let i = rskInit.length; i < 3 && i < rskPool.length; i++) {
        const pr = rskPool[i + 5] || rskPool[i];
        const sp = rskSpecs[i % rskSpecs.length];
        try {
          await api('rusak.create', {
            produk_id: pr.id,
            lokasi: 'toko',
            qty: 1,
            satuan: pr.satuan_dasar,
            kategori_rusak: sp.kat,
            tindak_lanjut: sp.tindak,
            keterangan: sp.ket
          });
          rusakCreated++;
        } catch (e) {
          console.log('   [warn rusak.create]', e.message);
        }
      }
    }

    // 14. Status Pengiriman "diantar" agar antrean armada tidak hanya belum_dikirim / selesai
    try {
      const krmRes = await api('pengiriman.list', { limit: 150 });
      const krmItems = krmRes.items || [];
      const adaDiantar = krmItems.some((k) => k.status_antar === 'diantar');
      if (!adaDiantar) {
        const belumList = krmItems.filter((k) => k.status_antar === 'belum_dikirim').slice(0, 2);
        for (let i = 0; i < belumList.length; i++) {
          const k = belumList[i];
          await api('pengiriman.updateStatus', {
            id: k.id,
            status_antar: 'diantar',
            sopir: i === 0 ? 'Pak Budi (Truk Engkel)' : 'Mas Eko (Pick Up L300)',
            catatan_kirim: 'Armada sedang dalam perjalanan menuju lokasi proyek (Demo)'
          });
          kirimUpdated++;
        }
      }
    } catch (e) {
      console.log('   [warn pengiriman.updateStatus]', e.message);
    }

    // 15. Penukaran Hadiah Loyalti Member (maks 2 riwayat)
    try {
      const tukarInit = (await api('member.riwayatTukar', { limit: 50 })).items || [];
      if (tukarInit.length < 2) {
        const hadList = ((await api('hadiah.list')).items || []).filter((h) => h.aktif !== false && Number(h.stok || 0) >= 1).sort((a, b) => Number(a.poin_dibutuhkan) - Number(b.poin_dibutuhkan));
        const pelPoin = ((await api('pelanggan.list', { limit: 200 })).items || []).filter((p) => p.tipe === 'member' && p.aktif !== false && Number(p.poin || 0) >= 25).sort((a, b) => Number(b.poin) - Number(a.poin));
        for (let i = tukarInit.length; i < 2 && i < pelPoin.length; i++) {
          const m = pelPoin[i];
          const cocokHad = hadList.find((h) => Number(h.poin_dibutuhkan || 0) <= Number(m.poin || 0));
          if (!cocokHad) continue;
          await api('member.tukarPoin', {
            pelanggan_id: m.id,
            hadiah_id: cocokHad.id,
            qty: 1,
            catatan: 'Apresiasi poin belanja material member (Demo)'
          });
          tukarDone++;
        }
      }
    } catch (e) {
      console.log('   [warn member.tukarPoin]', e.message);
    }

    // 16. Absensi Harian (bulan berjalan) & Slip Gaji Pegawai
    if (pgwList.length > 0) {
      try {
        const absRec = await api('absensi.rekapBulanan', { bulan: ymNow });
        const absAda = new Set((absRec.items || []).map((a) => `${a.pegawai_id}:${String(a.tanggal || '').substring(0, 10)}`));
        const maxDay = Math.min(8, Math.max(1, nowRef.getDate() - 1));
        for (let dOff = 1; dOff <= maxDay; dOff++) {
          const tgl = `${ymNow}-${pad2(nowRef.getDate() - dOff)}`;
          for (let j = 0; j < pgwList.length; j++) {
            const pgw = pgwList[j];
            if (absAda.has(`${pgw.id}:${tgl}`)) continue;
            const st = (dOff === 4 && j === 1) ? 'izin' : ((dOff === 6 && j === 2) ? 'setengah_hari' : 'hadir');
            await api('absensi.simpanManual', {
              pegawai_id: pgw.id,
              tanggal: tgl,
              status: st,
              jam_masuk: st === 'izin' ? '' : (dOff === 2 && j === 0 ? '07:50' : '07:28'),
              jam_pulang: st === 'izin' ? '' : (st === 'setengah_hari' ? '12:00' : '16:35'),
              lembur_jam: (st === 'hadir' && dOff % 3 === 0) ? 1.5 : 0,
              catatan: st === 'izin' ? 'Izin keperluan keluarga (Demo)' : 'Rekap absensi harian toko (Demo)'
            });
            absensiCreated++;
          }
        }
      } catch (e) {
        console.log('   [warn absensi.simpanManual]', e.message);
      }

      if (activeRole === 'owner') {
        try {
          const gajiInit = (await api('gaji.list')).items || [];
          if (gajiInit.length < 2) {
            const tglAkhir = formatYmdOffset(-1);
            const tglAwal = `${ymNow}-01`;
            for (let i = gajiInit.length; i < 2 && i < pgwList.length; i++) {
              const pgw = pgwList[i];
              const draft = await api('gaji.hitungDraft', {
                pegawai_id: pgw.id,
                tgl_mulai: tglAwal,
                tgl_selesai: tglAkhir,
                periode_tipe: pgw.skema_gaji || 'harian'
              });
              const rekapG = draft.rekap || draft;
              if (Number(rekapG.gaji_pokok || 0) <= 0) continue;
              await api('gaji.create', {
                pegawai_id: pgw.id,
                periode_tipe: pgw.skema_gaji || 'harian',
                tgl_mulai: tglAwal,
                tgl_selesai: tglAkhir,
                periode_label: `Periode ${ymNow} (Demo)`,
                bonus_list: i === 0 ? [{ nama: 'Bonus Kerajinan & Target Kirim', nominal: 100000 }] : [],
                potongan_list: [],
                kasbon_potong_list: [],
                langsung_bayar: i === 0,
                sumber_dana: 'kas_toko',
                catatan: i === 0 ? 'Slip gaji sudah dibayar lunas (Demo)' : 'Draft slip gaji siap verifikasi & bayar (Demo)'
              });
              gajiCreated++;
            }
          }
        } catch (e) {
          console.log('   [warn gaji.create]', e.message);
        }
      } else {
        console.log('   [skip gaji.create] Membutuhkan role owner (gunakan --owner-pin=PIN jika ingin mengisi Slip Gaji).');
      }
    }

    // 17. Arsip Tutup Buku Bulan Sebelumnya jika punya aktivitas dan belum dikunci
    if (activeRole === 'owner') {
      try {
        const evalLalu = await api('tutupBuku.evaluasiBulanan', { periode: ymLalu });
        const rl = evalLalu.ringkasan || {};
        const adaAktivitas = Number(rl.omset_bersih || 0) > 0 || Number(rl.total_pembelian || 0) > 0 || Number(rl.total_biaya || 0) > 0;
        if (evalLalu.status_buku !== 'terkunci' && Number(rl.shift_aktif_count || 0) === 0 && adaAktivitas) {
          await api('tutupBuku.tutupBulanan', {
            periode: ymLalu,
            catatan: 'Arsip evaluasi bulanan otomatis untuk perbandingan multi-bulan (Demo)'
          });
          tutupBulanDone = true;
        }
      } catch (e) {
        console.log('   [warn tutupBuku.tutupBulanan]', e.message);
      }
    } else {
      console.log('   [skip tutupBuku.tutupBulanan] Membutuhkan role owner (gunakan --owner-pin=PIN jika ingin mengunci arsip bulan lalu).');
    }
  }

  const totalSec = Math.round((Date.now() - mulai) / 1000);
  console.log(`\n=== SELESAI DALAM ${totalSec} DETIK ===`);
  console.log(JSON.stringify({
    mode: IS_SMOKE ? 'SMOKE' : 'SEDANG',
    kategori: katByNama.size,
    produk: allProducts.length,
    supplier: allSuppliers.length,
    pelanggan: allPelanggan.length,
    pembelian_baru: beliCreated,
    hutang_dibayar: hutangPaid,
    transfer_gudang_baru: trCreated,
    penawaran_baru: rabCreated,
    biaya_baru: biayaCreated,
    pegawai_baru: pgwCreated,
    kasbon_baru: kasbonCreated,
    penjualan_baru: createdSales.length,
    penjualan_gagal: salesFailed,
    piutang_dibayar: piutangPaid,
    retur_selesai: returDone,
    opname_baru: opnameCreated,
    barang_rusak_baru: rusakCreated,
    pengiriman_diantar_baru: kirimUpdated,
    tukar_hadiah_baru: tukarDone,
    absensi_baru: absensiCreated,
    slip_gaji_baru: gajiCreated,
    arsip_tutup_bulan_lalu: tutupBulanDone
  }, null, 2));
}

main().catch((err) => {
  console.error('FATAL:', err.message);
  process.exit(1);
});
