/**
 * promo.js — Landing Page Promosi Publik POS Kasir Toko Bangunan (/promo)
 * Tanpa login, super cepat (0 panggilan API), 100% Solid Flat & CSS tokens,
 * siap dibagikan ke WhatsApp, Facebook, TikTok, dan grup pemilik toko bangunan.
 */

import { CONFIG } from './config.js';
import { saasCall } from './api.js';
import { ICONS, showToast, showModal } from './utils/ui.js';
import { escapeHtml, formatRupiah } from './utils/format.js';
import { REKENING_UPGRADE_PRO } from './utils/lisensi.js';

const THEME_STORAGE_KEY = 'promo_theme';
const WA_ADMIN = String(CONFIG.SUPPORT_WA || '6285733242474').replace(/\D/g, '');
const DEV_INFO = {
  nama: 'Novan Restu Utomo',
  toko: 'TB. PUTRI UTAMA TEKNIK',
  alamat: 'Jl. Pakem RT 005 / RW 003, Ds. Banyuanyar, Kec. Gurah, Kab. Kediri'
};
const DEMO_INFO = {
  kode: 'TB-AKUNDEMO',
  namaToko: 'TB. DEMO POS KASIR',
  username: 'demo',
  pin: '123456'
};

const KPI_PROMO = [
  { judul: 'Pilar Operasional', nilai: '8 Pilar', ikon: 'grid', ket: 'Kasir, Gudang, Kulakan, Piutang, Loyalitas, SDM, Laporan & Katalog' },
  { judul: 'Database Cloud SQL', nilai: 'PostgreSQL', ikon: 'database', ket: 'Supabase PostgreSQL cepat, terisolasi aman per Kode Toko' },
  { judul: 'Jalur Cetak & WA', nilai: '5 Mode', ikon: 'printer', ket: 'Direct USB PC (tanpa dialog), RawBT, BLE, PDF A4/A5 & WA' },
  { judul: 'Mulai Gratis', nilai: 'Rp 0', ikon: 'zap', ket: 'Daftar mandiri Paket Basic Gratis, atau Trial Pro 3 Bulan via Sales' }
];

const GALERI_APLIKASI = [
  {
    no: '01',
    baseName: '01-pos-kasir',
    badge: 'POS Kasir',
    ikon: 'cashier',
    judul: 'Layar Kasir POS Turbo (0 ms)',
    deskripsi: 'Katalog produk berfoto dengan indikator stok Toko & Gudang (T / G), multi-satuan & multi-varian, harga grosir otomatis, RAB/Tahan, dan keranjang kanan siap scan barcode.',
    sorotan: ['Cari 0 ms', 'Multi-Satuan & Varian', 'Stok Toko & Gudang'],
    demoTarget: 'pos'
  },
  {
    no: '02',
    baseName: '02-dashboard-laporan',
    badge: 'Ringkasan Eksekutif',
    ikon: 'chart',
    judul: 'Dashboard Laba Bersih & Tindakan Cepat',
    deskripsi: 'Pantau Laba Bersih Riil, omset, piutang aktif, hutang supplier, tren harian, produk terlaris, pelanggan terbesar, metode bayar, dan stok kritis dalam satu layar.',
    sorotan: ['9 Tab Laporan', 'Analisa Otomatis', 'PO Restock 1-Klik'],
    demoTarget: 'pos'
  },
  {
    no: '03',
    baseName: '03-tutup-bulanan',
    badge: 'Tutup Buku Bulanan',
    ikon: 'award',
    judul: 'Evaluasi Tutup Buku & Produktivitas Stok',
    deskripsi: 'Laporan evaluasi bulanan lengkap dengan grafik struktur omset, rasio stok produktif vs slow-moving, arus kas, piutang vs hutang, Top 10 Terlaris, & ekspor PDF A4/Excel.',
    sorotan: ['Kunci Periode', 'PDF A4 & Excel', 'Deteksi Slow-Moving'],
    demoTarget: 'pos'
  },
  {
    no: '04',
    baseName: '04-katalog-produk',
    badge: 'Mode Rapat ERP',
    ikon: 'package',
    judul: 'Manajemen Katalog & Stok Multi-Lokasi',
    deskripsi: 'Tabel padat ala ERP (Mode Rapat) dengan foto produk, SKU/barcode, HPP, harga ritel & grosir, rincian stok Toko vs Gudang, import Excel, dan katalog PDF.',
    sorotan: ['Compact ERP', 'HPP & Grosir', 'Import Excel & PDF'],
    demoTarget: 'pos'
  },
  {
    no: '05',
    baseName: '05-pricetag-rak',
    badge: 'Label Rak A4',
    ikon: 'printer',
    judul: 'Cetak Price Tag & Label Harga Rak A4',
    deskripsi: 'Cetak ratusan label harga rak material dalam grid A4 (24 label/lembar) lengkap dengan nama toko, harga ritel tajam, harga grosir minimum, dan opsi barcode SVG.',
    sorotan: ['A4 Grid 24 Label', 'Harga Grosir', 'Siap Cetak Massal'],
    demoTarget: 'pos'
  },
  {
    no: '06',
    baseName: '06-katalog-online',
    badge: 'Etalase Publik',
    ikon: 'store',
    judul: 'Etalase Katalog Online Publik (/katalog)',
    deskripsi: 'Bagikan link katalog produk toko ke Bio WhatsApp & Google Maps. Pembeli bisa filter kategori, pilih satuan/varian, dan kirim keranjang pesanan langsung ke WA toko.',
    sorotan: ['Tanpa Login', 'Order ke WA', 'HPP Aman Terjaga'],
    demoTarget: 'katalog'
  }
];

const LANGKAH_AKTIVASI = [
  {
    no: '01',
    ikon: 'cashier',
    judul: 'Daftar Usaha Gratis (30 Detik)',
    deskripsi: 'Buka aplikasi web atau APK Android, pilih tab Daftar Usaha Gratis, isi nama toko, username, & PIN 6 digit. Langsung dapat Kode Toko unik Anda.'
  },
  {
    no: '02',
    ikon: 'sparkles',
    judul: 'Masukkan Kode Sales (Opsional Trial 3 Bulan)',
    deskripsi: 'Jika didaftarkan melalui kunjungan tim sales di toko Anda, masukkan kode promo sales untuk langsung menikmati Trial Bisnis Pro 3 Bulan (90 Hari) GRATIS.'
  },
  {
    no: '03',
    ikon: 'store',
    judul: 'Langsung Jualan di PC & HP Android',
    deskripsi: 'Masuk memakai Kode Toko Anda di komputer kasir, tablet, & APK Android. Paket Basic gratis selamanya, atau upgrade Bisnis Pro Rp 100.000/bulan kapan saja.'
  }
];

const MASALAH_UMUM = [
  'Kasir bingung jual paku kiloan (2,5 kg) atau kabel meteran (12,75 m) karena POS biasa hanya bisa angka bulat.',
  'Stok toko & stok gudang bercampur, barang sering selisih tanpa tahu siapa yang mengeluarkan.',
  'Ongkir ekspedisi & biaya bongkar tidak masuk HPP, akhirnya margin terlihat besar padahal sebenarnya tipis.',
  'Catatan piutang tukang/kontraktor tercecer di buku tulis, lupa jatuh tempo dan susah ditagih.',
  'Kasbon & potongan gaji karyawan sering salah hitung dan tidak terhubung ke arus kas & laba rugi.',
  'Data tersandera di server penyedia POS — berhenti langganan, seluruh histori stok & harga hilang.'
];

const SOLUSI_KAMI = [
  'Qty desimal 3 angka di belakang koma, multi-satuan konversi (sak/dus/roll), multi-varian, & harga grosir otomatis.',
  'Stok terpisah rapi antara Toko & Gudang lengkap dengan Transfer Stok, Opname per lokasi, & Kartu Stok.',
  'HPP Moving Average otomatis membagi proporsional Landed Cost (ongkir & bongkar) + pelindung jual di bawah modal.',
  'Kontrol limit kredit, jatuh tempo, Deposit Kontraktor, & tombol Tagih Piutang WhatsApp 1-klik siap kirim.',
  'Absensi harian, Kasbon Pegawai, & Slip Gaji potong bon otomatis (bebas double-count di Arus Kas & Laba Rugi).',
  'Database Cloud PostgreSQL (Supabase) terisolasi aman per Kode Toko — cepat, stabil, & data tetap aman meski kembali ke Paket Basic.'
];

const PILAR_RINGKAS = [
  {
    no: '01', ikon: 'cashier', judul: 'POS Kasir Cepat & Mode Offline',
    poin: [
      'Scan barcode kamera HP & scanner USB/Bluetooth, pencarian lokal 0 ms, & shortcut F2–F9.',
      'Pembayaran Tunai, QRIS, Transfer, Tempo Member, Saldo Deposit, hingga Bayar Kombinasi.',
      'Hold Cart, Penawaran Harga / RAB A5, Pengiriman + Surat Jalan tanpa harga, & Antrean Offline.'
    ]
  },
  {
    no: '02', ikon: 'package', judul: 'Produk, Multi-Gudang & Price Tag A4',
    poin: [
      'Foto produk tersimpan ringan (WebP) di Cloud Storage, multi-varian, & multi-satuan konversi.',
      'Stok terpisah Toko & Gudang, Transfer Stok double-entry, Opname, & klaim Barang Rusak.',
      'Cetak Price Tag rak A4 ber-barcode SVG, Katalog PDF A4, & Import/Export Excel massal.'
    ]
  },
  {
    no: '03', ikon: 'shoppingBag', judul: 'Pembelian Kulakan & Asisten Restock PO',
    poin: [
      'Faktur pembelian distributor, diskon bertingkat, & pembagian ongkir/bongkar otomatis ke HPP.',
      'Asisten Restock memindai barang menipis/habis + estimasi modal, lalu 1-klik kirim PO ke WA Supplier.',
      'Retur Penjualan & Retur Pembelian otomatis menyinkronkan stok, kas, hutang/piutang, & poin.'
    ]
  },
  {
    no: '04', ikon: 'award', judul: 'Piutang Proyek, Deposit & Loyalitas Poin',
    poin: [
      'Limit kredit & jatuh tempo otomatis per member, buku cicilan, & Tagih Piutang WA 1-klik.',
      'Buku Deposit / Saldo Titipan Kontraktor lengkap dengan cetak bukti mutasi keluar-masuk.',
      '4 Level Member kustom (Reguler–Platinum), tukar hadiah + bukti cetak/WA, batal tukar, & bonus poin.'
    ]
  },
  {
    no: '05', ikon: 'userCheck', judul: 'Pegawai, Absensi, Kasbon & Slip Gaji',
    poin: [
      'Absensi masuk/pulang real-time, deteksi terlambat & lembur otomatis, serta rekap bulanan.',
      'Catat pencairan & cicilan Kasbon Pegawai terhubung ke laci Shift Kasir + bukti thermal/WA.',
      'Slip Gaji otomatis memotong kasbon aktif & masuk Biaya/Laba Rugi tanpa double-count.'
    ]
  },
  {
    no: '06', ikon: 'chart', judul: 'Shift Kasir, Biaya & 9 Tab Laporan Grafik',
    poin: [
      'Wajib Buka & Tutup Shift (X/Z-Report), hitung fisik laci kasir, deteksi selisih, & kirim WA Owner.',
      'Pencatatan Biaya Operasional & Tutup Buku Bulanan dengan Kunci Periode (Period Lock).',
      '9 Tab Laporan Grafik Pure SVG: Ringkasan, Jual, Beli, Arus Kas, Laba Rugi, Aset Stok, Shift, Kirim, Tutup Buku.'
    ]
  },
  {
    no: '07', ikon: 'printer', judul: 'Etalase Katalog Online (/katalog) & 5 Jalur Cetak',
    poin: [
      'Link Katalog Online tanpa login untuk Bio WA & Google Maps dengan keranjang order langsung ke WA toko.',
      'Privasi aman: HPP & jumlah stok rahasia tidak pernah tampil di halaman katalog publik.',
      'Direct POS USB PC (1 klik tanpa dialog Chrome), RawBT Android, Web Bluetooth, PDF A5/A4, & WA.'
    ]
  },
  {
    no: '08', ikon: 'database', judul: 'Multi-Perangkat, 3 Peran PIN & APK Android',
    poin: [
      'Jalan serentak di banyak PC Kasir, HP Owner, & Tablet — auto-sync otomatis & anti bentrok stok.',
      '3 Peran (Owner, Admin, Kasir) ber-PIN terenkripsi, batas diskon kasir, & Log Audit lengkap.',
      'Web PWA + APK Android Hybrid OTA, 3 Mode Tema, 6 Warna Aksen, 6 Pilihan Font, & Mode Rapat (Compact ERP).'
    ]
  }
];

const PAKET_HARGA = [
  {
    id: 'basic',
    nama: 'Paket Basic (Gratis)',
    badge: 'Gratis Selamanya',
    harga: 'Rp 0',
    periode: 'selamanya • daftar langsung',
    featured: false,
    cta: 'Daftar Gratis Sekarang',
    directApp: true,
    poin: [
      'Daftar mandiri langsung dari web atau APK dalam 30 detik',
      'Hingga 150 produk aktif + kasir POS cepat (Tunai/QRIS/Transfer)',
      '1 Akun Owner + cetak struk thermal USB/Bluetooth & PDF',
      'Data pelanggan umum, biaya operasional, & riwayat 30 hari',
      'Database cloud PostgreSQL cepat & aman — data tidak pernah dihapus'
    ]
  },
  {
    id: 'trial_offline',
    nama: 'Trial Bisnis Pro 3 Bulan',
    badge: 'Khusus Kunjungan Toko Offline',
    harga: 'Rp 0',
    periode: 'selama 90 hari (3 bulan penuh)',
    featured: false,
    cta: 'Minta Kunjungan / Kode Sales WA',
    poin: [
      'Terbuka otomatis 90 hari dengan Kode Promo kunjungan sales',
      'Seluruh 8 pilar fitur Bisnis Pro aktif penuh tanpa batasan',
      'Bantu onboarding langsung di toko & uji printer thermal kasir',
      'Setelah 3 bulan bebas lanjut Bisnis Pro atau turun ke Basic Gratis',
      'Data tetap 100% aman walau masa trial berakhir'
    ]
  },
  {
    id: 'pro',
    nama: 'Paket Bisnis Pro',
    badge: 'Paling Lengkap • Tanpa Batas',
    harga: 'Rp 100.000',
    periode: '/ bulan • tanpa potongan transaksi',
    featured: true,
    cta: 'Berlangganan Bisnis Pro via WA',
    poin: [
      'Produk, transaksi & riwayat laporan tanpa batas',
      'Multi-User (Owner, Admin, Kasir) & Multi-Perangkat serentak',
      'Multi-Varian, Multi-Satuan, Upload Foto Cloud, & Price Tag A4',
      'Pembelian Kulakan, HPP Landed Cost, Multi-Gudang, Opname & Retur',
      'Piutang Tempo, Hutang, Deposit, Loyalti, Absensi/Kasbon/Gaji & Katalog Online'
    ]
  }
];

const DAFTAR_FAQ = [
  {
    tanya: 'Apakah data barang & transaksi saya aman jika suatu saat berhenti langganan Bisnis Pro?',
    jawab: '100% aman! Seluruh data produk, harga, stok, pelanggan, piutang, dan transaksi tersimpan rapi di database cloud PostgreSQL (Supabase) terisolasi khusus Kode Toko Anda. Jika masa Bisnis Pro atau Trial 3 Bulan berakhir, akun kembali ke Paket Basic Gratis tanpa menghapus data lama.'
  },
  {
    tanya: 'Apakah bisa dipakai di komputer kasir dan dipantau dari HP Owner secara bersamaan?',
    jawab: 'Bisa! Anda bisa membuka aplikasi di 1 atau lebih PC kasir, tablet gudang, sekaligus HP Owner bersamaan. Transaksi divalidasi real-time di server sehingga stok & nomor nota tidak mungkin bentrok, dan tampilan otomatis tersinkron.'
  },
  {
    tanya: 'Apakah saya juga bisa membeli printer thermal, kertas struk, dan perangkat kasir di sini?',
    jawab: 'Bisa sekali! Di menu Add-On & Perlengkapan Kasir (tersedia langsung di beranda ini maupun di dalam aplikasi POS), Anda dapat memesan kertas struk thermal 58mm, printer Bluetooth/USB siap pakai, barcode scanner, laci uang, hingga paket tablet kasir dengan harga spesial bagi member Bisnis Pro.'
  },
  {
    tanya: 'Bagaimana kalau internet atau WiFi di toko sedang mati?',
    jawab: 'Kasir tetap bisa melayani pembeli! Berkat Mode Turbo IndexedDB + Antrean Transaksi Offline, katalog tetap terbuka cepat, transaksi tersimpan aman di perangkat, struk tetap bisa dicetak, lalu otomatis terkirim ke Cloud saat sinyal kembali.'
  },
  {
    tanya: 'Apakah ada potongan biaya per transaksi atau biaya tambahan per kasir?',
    jawab: 'Tidak ada potongan per transaksi dan tidak ada biaya tersembunyi. Paket Basic Gratis selamanya (Rp 0), atau Bisnis Pro flat Rp 100.000/bulan untuk multi-kasir tanpa batas.'
  },
  {
    tanya: 'Berapa lama proses pendaftaran sampai toko saya siap dipakai jualan?',
    jawab: 'Hanya 30 detik! Klik Daftar Usaha Gratis, isi nama toko, username & PIN 6 digit — Kode Toko Anda langsung aktif saat itu juga. Jika didaftarkan lewat kunjungan tim sales, masukkan kode sales untuk langsung aktif Trial Bisnis Pro 3 Bulan (90 Hari) GRATIS.'
  }
];

function buatLinkWa(pesan) {
  return `https://wa.me/${WA_ADMIN}?text=${encodeURIComponent(pesan)}`;
}

function terapkanTemaPromo(theme) {
  const valid = ['warm', 'light', 'dark'].includes(theme) ? theme : 'warm';
  document.documentElement.setAttribute('data-theme', valid);
  try { localStorage.setItem(THEME_STORAGE_KEY, valid); } catch (_) { }
  const btn = document.getElementById('btn-promo-theme');
  if (btn) {
    const label = valid === 'dark' ? 'Gelap' : (valid === 'light' ? 'Terang' : 'Hangat');
    btn.innerHTML = `${valid === 'dark' ? ICONS.moon : ICONS.sun}<span class="promo-theme-label">${label}</span>`;
    btn.setAttribute('aria-label', `Mode tampilan: ${label}`);
  }
}

function initPromoPage() {
  const root = document.getElementById('promo-app');
  if (!root) return;

  const versi = escapeHtml(CONFIG.VERSION || '1.0.201');
  const rawOrigin = (typeof window !== 'undefined' && window.location && window.location.origin) ? window.location.origin : '';
  const isPublik = /^https?:\/\//i.test(rawOrigin) && !/^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(rawOrigin);
  const origin = isPublik ? rawOrigin : (CONFIG.LIVE_APP_URL || 'https://admgaffidigital-poskasirtoko.vercel.app');
  const urlPromo = `${origin}/`;
  const urlLoginApp = '/app';
  const urlDaftarApp = '/app?tab=daftar';
  const urlDemoPos = `/app?kode=${encodeURIComponent(DEMO_INFO.kode)}`;
  const urlDemoKatalog = `/katalog?kode=${encodeURIComponent(DEMO_INFO.kode)}`;

  const waTanyaUmum = buatLinkWa(
    `Halo Mas ${DEV_INFO.nama}, saya tertarik dengan *GAFFI POS Digital* (lihat dari halaman ${urlPromo}). Boleh minta info Paket Bisnis Pro Rp 100.000/bulan atau kode Trial 3 Bulan kunjungan toko?`
  );

  root.innerHTML = `
    <!-- TOPBAR -->
    <header class="promo-nav">
      <div class="promo-nav-inner">
        <a href="#top" class="promo-brand">
          <span class="promo-brand-logo">
            <img src="/assets/icon-192.png" alt="GAFFI DIGITAL">
          </span>
          <div class="promo-brand-text">
            <div class="promo-brand-title">
              <span class="promo-brand-desktop">GAFFI DIGITAL — Mitra Kasir Toko Bangunan</span>
              <span class="promo-brand-mobile">GAFFI DIGITAL</span>
            </div>
            <div class="promo-brand-sub">
              <span class="promo-brand-desktop">v${versi} • Web PWA &amp; APK Android</span>
              <span class="promo-brand-mobile">Toko Bangunan</span>
            </div>
          </div>
        </a>

        <nav class="promo-nav-links" aria-label="Navigasi Halaman Utama">
          <a href="#addon">Add-On &amp; Alat Kasir</a>
          <a href="#galeri">Galeri</a>
          <a href="#fitur">8 Pilar Fitur</a>
          <a href="#harga">Paket Harga</a>
          <a href="#faq">FAQ</a>
        </nav>

        <div class="promo-nav-actions">
          <button type="button" class="btn btn-secondary btn-xs promo-theme-btn" id="btn-promo-theme" title="Ganti Mode Tampilan">
            ${ICONS.sun}
            <span class="promo-theme-label">Tema</span>
          </button>
          <a href="${urlLoginApp}" class="btn btn-secondary btn-xs promo-nav-login" style="text-decoration: none;">
            ${ICONS.userCheck}
            <span>Masuk Kasir</span>
          </a>
          <a href="${urlDaftarApp}" class="btn btn-primary btn-xs promo-nav-wa" style="text-decoration: none;">
            ${ICONS.sparkles}
            <span>Daftar Gratis</span>
          </a>
        </div>
      </div>
    </header>

    <main class="promo-main" id="top">
      <!-- 1. HERO -->
      <section class="promo-hero">
        <div class="row-between" style="flex-wrap: wrap; gap: var(--sp-2); align-items: center;">
          <span class="badge badge-primary" style="display: inline-flex; align-items: center; gap: 6px; white-space: normal; height: auto; padding: 5px 12px;">
            ${ICONS.sparkles}
            <span>Asli Dibangun &amp; Dipakai Harian oleh Owner Toko Bangunan (${escapeHtml(DEV_INFO.toko)})</span>
          </span>
          <span class="badge badge-neutral mono text-xs">Rilis v${versi}</span>
        </div>

        <h1 class="promo-hero-title">
          Kelola Toko Bangunan Tanpa Pusing Stok Bocor, Salah Modal HPP, &amp; Piutang Proyek
        </h1>

        <p class="promo-hero-lead">
          Satu ekosistem kasir modern lengkap — dari <strong>Aplikasi POS Cloud PostgreSQL</strong> (kiloan/meteran desimal, multi-satuan, stok Toko &amp; Gudang, HPP, piutang proyek, kasbon &amp; slip gaji, Katalog WA) hingga <strong>Add-On Perlengkapan Kasir</strong> (kertas struk thermal, printer Bluetooth, barcode scanner, laci uang &amp; tablet siap pakai).
        </p>

        <div class="promo-hero-cta">
          <a href="${urlDaftarApp}" class="btn btn-primary" style="text-decoration: none; display: inline-flex; align-items: center; gap: 8px;">
            ${ICONS.sparkles}
            <span>Daftar Usaha Gratis Sekarang</span>
          </a>
          <a href="${urlLoginApp}" class="btn btn-secondary" style="text-decoration: none; display: inline-flex; align-items: center; gap: 8px;">
            ${ICONS.cashier}
            <span>Masuk Panel Kasir</span>
          </a>
          <a href="#addon" class="btn btn-secondary" style="text-decoration: none; display: inline-flex; align-items: center; gap: 8px;">
            ${ICONS.shoppingBag}
            <span>Beli Alat Kasir &amp; Kertas Struk</span>
          </a>
          <a href="${escapeHtml(CONFIG.APK_DOWNLOAD_URL)}?v=${encodeURIComponent(CONFIG.VERSION || '')}" class="btn btn-ghost btn-sm" style="text-decoration: none; display: inline-flex; align-items: center; gap: 8px;">
            ${ICONS.download}
            <span>Unduh APK Android</span>
          </a>
          <button type="button" class="btn btn-ghost btn-sm" id="btn-promo-copy-url" style="display: inline-flex; align-items: center; gap: 6px;">
            ${ICONS.copy}
            <span>Salin Link</span>
          </button>
        </div>
      </section>

      <!-- 2. 4 KPI STAT-CARD-PRO -->
      <section class="about-kpi-grid" aria-label="Ringkasan Kapabilitas">
        ${KPI_PROMO.map((k) => `
          <div class="stat-card-pro">
            <div class="stat-card-header">
              <span class="stat-card-title">${escapeHtml(k.judul)}</span>
              <span class="stat-card-icon">${ICONS[k.ikon] || ICONS.info}</span>
            </div>
            <div class="stat-card-value">${escapeHtml(k.nilai)}</div>
            <div class="stat-card-desc">${escapeHtml(k.ket)}</div>
          </div>
        `).join('')}
      </section>

      <!-- 2B. COBA AKUN DEMO LANGSUNG -->
      <section id="demo" class="promo-demo-card" aria-label="Coba Akun Demo Langsung">
        <div class="stack" style="gap: var(--sp-3); min-width: 0;">
          <div>
            <span class="badge badge-primary text-2xs" style="display: inline-flex; align-items: center; gap: 5px;">
              ${ICONS.zap}
              <span>Coba Langsung Tanpa Daftar</span>
            </span>
          </div>
          <h2 style="margin: 0; font-size: clamp(var(--fs-xl), 2.2vw, var(--fs-2xl)); line-height: 1.25;">
            Tes Sendiri POS Kasir &amp; Katalog Online di Akun Demo
          </h2>
          <p class="text-sm text-muted" style="margin: 0; line-height: 1.65;">
            Ingin lihat kecepatan kasir 0 ms, pilih varian barang, cetak struk, Mode Rapat ERP, dan Etalase Katalog WA sebelum berlangganan? Langsung masuk ke toko simulasi terisolasi <strong>${escapeHtml(DEMO_INFO.namaToko)}</strong> — sudah terisi <strong>150 produk material, 300 transaksi, piutang, shift &amp; laporan grafik siap uji</strong>.
          </p>
          <div class="row" style="gap: var(--sp-2); flex-wrap: wrap; margin-top: var(--sp-1);">
            <a href="${urlDemoPos}" target="_blank" rel="noopener" class="btn btn-primary" style="text-decoration: none; display: inline-flex; align-items: center; gap: 8px;">
              ${ICONS.cashier}
              <span>Buka Demo POS Kasir</span>
            </a>
            <a href="${urlDemoKatalog}" target="_blank" rel="noopener" class="btn btn-secondary" style="text-decoration: none; display: inline-flex; align-items: center; gap: 8px;">
              ${ICONS.store}
              <span>Lihat Katalog Online Demo</span>
            </a>
          </div>
        </div>

        <div class="promo-demo-creds">
          <div class="row-between items-center" style="gap: 8px;">
            <span class="text-xs fw-bold uppercase" style="letter-spacing: 0.05em; color: var(--primary);">Akses Login Akun Demo</span>
            <span class="badge badge-success text-2xs">Aktif 24 Jam</span>
          </div>

          <div class="promo-cred-list">
            <div class="promo-cred-row">
              <div>
                <div class="text-2xs text-muted">Kode Toko (Web otomatis / untuk APK)</div>
                <div class="fw-bold mono text-sm">${escapeHtml(DEMO_INFO.kode)}</div>
              </div>
              <button type="button" class="btn btn-ghost btn-xs btn-copy-demo" data-copy="${escapeHtml(DEMO_INFO.kode)}" data-label="Kode Toko">
                ${ICONS.copy}
                <span>Salin</span>
              </button>
            </div>

            <div class="promo-cred-row">
              <div>
                <div class="text-2xs text-muted">Username Login</div>
                <div class="fw-bold mono text-sm">${escapeHtml(DEMO_INFO.username)}</div>
              </div>
              <button type="button" class="btn btn-ghost btn-xs btn-copy-demo" data-copy="${escapeHtml(DEMO_INFO.username)}" data-label="Username">
                ${ICONS.copy}
                <span>Salin</span>
              </button>
            </div>

            <div class="promo-cred-row">
              <div>
                <div class="text-2xs text-muted">PIN Login (6 Digit)</div>
                <div class="fw-bold mono text-sm">${escapeHtml(DEMO_INFO.pin)}</div>
              </div>
              <button type="button" class="btn btn-ghost btn-xs btn-copy-demo" data-copy="${escapeHtml(DEMO_INFO.pin)}" data-label="PIN Demo">
                ${ICONS.copy}
                <span>Salin</span>
              </button>
            </div>
          </div>

          <div class="text-2xs text-muted" style="line-height: 1.5;">
            Di Web Browser cukup klik <strong>Buka Demo POS Kasir</strong> lalu masukkan Username &amp; PIN di atas. Di APK Android, klik <em>Aktivasi Kode Toko</em> lalu ketik <strong class="mono">${escapeHtml(DEMO_INFO.kode)}</strong>.
          </div>
        </div>
      </section>

      <!-- 2C. GALERI TAMPILAN APLIKASI -->
      <section id="galeri" aria-label="Galeri Tampilan Aplikasi">
        <div class="promo-section-head">
          <h2>Gambaran Tampilan Asli Aplikasi</h2>
          <p>Intip antarmuka bersih ala ERP untuk kasir harian, stok gudang, laporan grafik, hingga etalase katalog publik. Klik gambar untuk memperbesar.</p>
        </div>
        <div class="promo-gallery-grid" id="promo-gallery-grid">
          ${GALERI_APLIKASI.map((g, idx) => {
            const hrefDemo = g.demoTarget === 'katalog' ? urlDemoKatalog : urlDemoPos;
            return `
              <article class="promo-gallery-card" data-gallery-idx="${idx}">
                <div class="promo-gallery-media is-fallback" data-gallery-media="${idx}">
                  <img
                    class="promo-gallery-img"
                    src="/assets/promo/${escapeHtml(g.baseName)}.jpg"
                    alt="${escapeHtml(g.judul)} — GAFFI DIGITAL"
                    loading="lazy"
                    decoding="async"
                    data-base="${escapeHtml(g.baseName)}"
                    data-ext-step="0"
                  >
                  <div class="promo-gallery-fallback" aria-hidden="true">
                    <div class="promo-gallery-fb-head">
                      <span class="promo-gallery-fb-icon">${ICONS[g.ikon] || ICONS.image}</span>
                      <span class="badge badge-primary text-2xs">${escapeHtml(g.badge)}</span>
                    </div>
                    <div class="promo-gallery-fb-title">${escapeHtml(g.judul)}</div>
                    <div class="promo-gallery-fb-wire" aria-hidden="true">
                      <span class="wire-bar w-70"></span>
                      <span class="wire-bar w-90"></span>
                      <span class="wire-bar w-55"></span>
                    </div>
                    <a href="${hrefDemo}" target="_blank" rel="noopener" class="btn btn-secondary btn-xs promo-gallery-fb-btn" style="text-decoration: none;">
                      ${ICONS.eye}
                      <span>Lihat Langsung di Demo</span>
                    </a>
                  </div>
                  <button type="button" class="promo-gallery-zoom-btn" data-zoom-idx="${idx}" title="Perbesar Tampilan" aria-label="Perbesar ${escapeHtml(g.judul)}">
                    ${ICONS.eye}
                    <span>Perbesar</span>
                  </button>
                </div>
                <div class="promo-gallery-body">
                  <div class="row-between items-center" style="gap: 6px;">
                    <span class="badge badge-neutral text-2xs">${escapeHtml(g.badge)}</span>
                    <span class="text-2xs mono text-muted">#${escapeHtml(g.no)}</span>
                  </div>
                  <h3 class="promo-gallery-title">${escapeHtml(g.judul)}</h3>
                  <p class="promo-gallery-desc">${escapeHtml(g.deskripsi)}</p>
                  <div class="promo-gallery-tags">
                    ${g.sorotan.map((tag) => `<span class="promo-gallery-tag">${escapeHtml(tag)}</span>`).join('')}
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      </section>

      <!-- 3. PERBANDINGAN MASALAH VS SOLUSI -->
      <section id="banding">
        <div class="promo-section-head">
          <h2>Kenapa Aplikasi Kasir Biasa Tidak Cocok untuk Toko Bangunan?</h2>
          <p>Lihat perbedaan nyata antara pembukuan manual / POS kafe biasa dengan sistem yang lahir langsung dari meja kasir toko material.</p>
        </div>
        <div class="promo-compare-grid">
          <article class="promo-compare-card is-bad">
            <div class="row-between items-center">
              <h3 class="text-md fw-bold" style="margin: 0;">Cara Lama / POS Umum</h3>
              <span class="badge badge-danger text-2xs">Rentan Bocor</span>
            </div>
            <ul class="promo-list">
              ${MASALAH_UMUM.map((m) => `
                <li>
                  <span class="promo-dot is-bad">${ICONS.x}</span>
                  <span>${escapeHtml(m)}</span>
                </li>
              `).join('')}
            </ul>
          </article>

          <article class="promo-compare-card is-good">
            <div class="row-between items-center">
              <h3 class="text-md fw-bold" style="margin: 0;">GAFFI DIGITAL</h3>
              <span class="badge badge-success text-2xs">Terkendali &amp; Rapi</span>
            </div>
            <ul class="promo-list">
              ${SOLUSI_KAMI.map((s) => `
                <li>
                  <span class="promo-dot is-good">${ICONS.check}</span>
                  <span>${escapeHtml(s)}</span>
                </li>
              `).join('')}
            </ul>
          </article>
        </div>
      </section>

      <!-- 4. 8 PILAR FITUR LENGKAP -->
      <section id="fitur">
        <div class="promo-section-head">
          <h2>8 Pilar Fitur Lengkap dari Meja Kasir hingga Laporan Laba Bersih</h2>
          <p>Semua kebutuhan operasional harian toko bangunan &amp; teknik sudah menyatu tanpa perlu aplikasi tambahan.</p>
        </div>
        <div class="about-features-grid">
          ${PILAR_RINGKAS.map((p) => `
            <article class="card card-body about-feature-card">
              <div class="about-feature-head">
                <div class="about-feature-icon">${ICONS[p.ikon] || ICONS.checkCircle}</div>
                <div class="grow" style="min-width: 0;">
                  <div class="text-2xs fw-bold uppercase" style="color: var(--primary); letter-spacing: 0.06em;">Pilar ${escapeHtml(p.no)}</div>
                  <h3 class="text-md fw-bold" style="margin-top: 2px;">${escapeHtml(p.judul)}</h3>
                </div>
              </div>
              <ul class="about-feature-list" style="margin-top: var(--sp-3);">
                ${p.poin.map((t) => `
                  <li>
                    <span class="about-check-dot">${ICONS.check}</span>
                    <span>${escapeHtml(t)}</span>
                  </li>
                `).join('')}
              </ul>
            </article>
          `).join('')}
        </div>
      </section>

      <!-- 4B. 3 LANGKAH MULAI DALAM 5 MENIT -->
      <section id="cara-mulai" aria-label="Cara Mulai dalam 5 Menit">
        <div class="promo-section-head">
          <h2>Mulai Pakai di Toko Anda Hanya dalam 3 Langkah (~5 Menit)</h2>
          <p>Tidak perlu server sendiri, tidak perlu keahlian IT — kami pandu sampai kasir dan printer siap jalan.</p>
        </div>
        <div class="promo-steps-grid">
          ${LANGKAH_AKTIVASI.map((st) => `
            <article class="promo-step-card">
              <div class="row-between items-center" style="gap: 8px;">
                <span class="promo-step-icon">${ICONS[st.ikon] || ICONS.checkCircle}</span>
                <span class="promo-step-num mono">LANGKAH ${escapeHtml(st.no)}</span>
              </div>
              <h3 class="text-md fw-bold" style="margin: 0;">${escapeHtml(st.judul)}</h3>
              <p class="text-sm text-muted" style="margin: 0; line-height: 1.6;">${escapeHtml(st.deskripsi)}</p>
            </article>
          `).join('')}
        </div>
      </section>

      <!-- 4C. ETALASE ADD-ON & PERLENGKAPAN ALAT KASIR (LIVE SUPABASE) -->
      <section id="addon" aria-label="Add-On Perlengkapan dan Alat Kasir">
        <div class="promo-section-head">
          <div class="row-between items-center" style="gap: var(--sp-2); flex-wrap: wrap;">
            <div>
              <span class="badge badge-primary text-2xs" style="margin-bottom: 6px;">One-Stop Ekosistem Kasir</span>
              <h2>Add-On Perlengkapan, Perangkat Kasir &amp; ATK Operasional</h2>
              <p>Tidak cuma aplikasinya — lengkapi langsung kebutuhan kertas struk thermal, printer Bluetooth/USB siap cetak, barcode scanner, cash drawer, hingga paket tablet kasir dengan harga spesial bagi member Bisnis Pro.</p>
            </div>
          </div>
        </div>

        <div class="card card-body stack" style="gap: var(--sp-3);" id="promo-addon-wrap">
          <div class="row items-center" style="gap: var(--sp-2); padding: var(--sp-4); justify-content: center;">
            <div class="spinner" aria-hidden="true"></div>
            <span class="text-sm text-muted">Memuat katalog perlengkapan &amp; alat kasir terbaru...</span>
          </div>
        </div>
      </section>

      <!-- 5. PAKET HARGA -->
      <section id="harga">
        <div class="promo-section-head">
          <h2>Pilihan Paket SaaS Transparan — Mulai Gratis, Upgrade Kapan Saja</h2>
          <p>Semua toko bisa mendaftar mandiri gratis di Paket Basic, coba Trial Bisnis Pro 3 Bulan lewat kunjungan sales offline, atau berlangganan Bisnis Pro hanya Rp 100.000/bulan.</p>
        </div>
        <div class="promo-pricing-grid">
          ${PAKET_HARGA.map((pk) => {
            const linkWaPaket = buatLinkWa(
              `Halo Mas ${DEV_INFO.nama}, saya tertarik dengan *${pk.nama}* (${pk.harga} ${pk.periode}) di GAFFI POS Digital. Mohon infonya!`
            );
            const hrefTarget = pk.directApp ? urlDaftarApp : linkWaPaket;
            const targetAttr = pk.directApp ? '' : 'target="_blank" rel="noopener"';
            return `
              <article class="promo-price-card ${pk.featured ? 'is-featured' : ''}">
                <div class="row-between items-center" style="gap: 8px; flex-wrap: wrap;">
                  <h3 class="text-md fw-bold" style="margin: 0;">${escapeHtml(pk.nama)}</h3>
                  <span class="badge ${pk.featured ? 'badge-primary' : 'badge-neutral'} text-2xs">${escapeHtml(pk.badge)}</span>
                </div>
                <div>
                  <div class="promo-price-amount mono">${escapeHtml(pk.harga)}</div>
                  <div class="text-xs text-muted">${escapeHtml(pk.periode)}</div>
                </div>
                <ul class="about-feature-list grow">
                  ${pk.poin.map((t) => `
                    <li>
                      <span class="about-check-dot">${ICONS.check}</span>
                      <span>${escapeHtml(t)}</span>
                    </li>
                  `).join('')}
                </ul>
                <a href="${hrefTarget}" ${targetAttr} class="btn ${pk.featured ? 'btn-primary' : 'btn-secondary'} btn-block" style="text-decoration: none; margin-top: var(--sp-2); display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
                  ${pk.directApp ? ICONS.sparkles : ICONS.messageCircle}
                  <span>${escapeHtml(pk.cta)}</span>
                </a>
              </article>
            `;
          }).join('')}
        </div>
      </section>

      <!-- 6. PROFIL & JAMINAN PENGEMBANG -->
      <section class="card card-body about-founder-card">
        <div class="about-founder-head">
          <div class="about-founder-avatar has-img">
            <img src="/assets/icon-192.png" alt="${escapeHtml(DEV_INFO.toko)}">
          </div>
          <div class="grow" style="min-width: 0;">
            <span class="badge badge-primary text-2xs" style="margin-bottom: 4px;">Dari Sesama Pemilik Toko Bangunan</span>
            <h2 style="font-size: var(--fs-lg); line-height: 1.25;">${escapeHtml(DEV_INFO.nama)}</h2>
            <div class="text-xs fw-semibold" style="color: var(--primary); margin-top: 2px;">Owner ${escapeHtml(DEV_INFO.toko)} &amp; Pengembang Sistem</div>
            <div class="text-xs text-muted" style="margin-top: 2px;">${escapeHtml(DEV_INFO.alamat)}</div>
          </div>
        </div>
        <div class="about-founder-message">
          <p style="margin: 0;">
            "Aplikasi ini saya bangun bukan dari teori kantor, melainkan dari pengalaman nyata mengelola <strong>${escapeHtml(DEV_INFO.toko)}</strong> setiap hari — menghadapi pembeli kiloan, harga kulakan yang naik-turun, stok gudang, piutang proyek, hingga kasbon karyawan. Tujuannya satu: agar sesama pemilik toko bangunan bisa punya pembukuan yang rapi, jujur, dan menenangkan hati tanpa biaya selangit."
          </p>
        </div>
      </section>

      <!-- 7. FAQ INTERAKTIF -->
      <section id="faq">
        <div class="promo-section-head">
          <h2>Pertanyaan yang Sering Ditanyakan (FAQ)</h2>
          <p>Jawaban singkat atas hal-hal yang paling sering ditanyakan pemilik toko bangunan sebelum bergabung.</p>
        </div>
        <div class="promo-faq-list" id="promo-faq-list">
          ${DAFTAR_FAQ.map((f, idx) => `
            <div class="promo-faq-item ${idx === 0 ? 'is-open' : ''}">
              <button type="button" class="promo-faq-btn" aria-expanded="${idx === 0 ? 'true' : 'false'}">
                <span>${escapeHtml(f.tanya)}</span>
                <span class="promo-faq-chevron">${ICONS.chevronDown}</span>
              </button>
              <div class="promo-faq-ans">${escapeHtml(f.jawab)}</div>
            </div>
          `).join('')}
        </div>
      </section>

      <!-- 8. CTA PENUTUP -->
      <section class="promo-cta-final">
        <span class="badge badge-primary text-xs">Daftar Mandiri 30 Detik • Gratis Selamanya</span>
        <h2 style="margin: 0; font-size: clamp(var(--fs-xl), 2.4vw, var(--fs-3xl));">Siap Bikin Toko Bangunan Anda Jauh Lebih Rapi &amp; Terkendali?</h2>
        <p class="text-sm text-muted" style="max-width: 620px; margin: 0;">
          Mulai gratis dengan <strong>Paket Basic (Rp 0)</strong>, nikmati <strong>Trial Bisnis Pro 3 Bulan</strong> saat kunjungan sales, atau konsultasikan paket aplikasi + perangkat kasir langsung via WhatsApp.
        </p>
        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap; justify-content: center; margin-top: var(--sp-1);">
          <a href="${urlDaftarApp}" class="btn btn-primary" style="text-decoration: none; display: inline-flex; align-items: center; gap: 8px;">
            ${ICONS.sparkles}
            <span>Daftar Usaha Gratis</span>
          </a>
          <a href="${urlLoginApp}" class="btn btn-secondary" style="text-decoration: none; display: inline-flex; align-items: center; gap: 8px;">
            ${ICONS.cashier}
            <span>Masuk Panel Kasir</span>
          </a>
          <a href="${waTanyaUmum}" target="_blank" rel="noopener" class="btn btn-secondary" style="text-decoration: none; display: inline-flex; align-items: center; gap: 8px;">
            ${ICONS.messageCircle}
            <span>Chat WhatsApp Pengembang</span>
          </a>
        </div>
      </section>
    </main>

    <footer class="promo-footer">
      <strong>GAFFI DIGITAL</strong> • Versi <span class="mono">v${versi}</span> • Dikembangkan oleh <strong>${escapeHtml(DEV_INFO.nama)} (${escapeHtml(DEV_INFO.toko)})</strong>
    </footer>
  `;

  // Sync tombol tema awal
  const curTheme = document.documentElement.getAttribute('data-theme') || 'warm';
  terapkanTemaPromo(curTheme);

  document.getElementById('btn-promo-theme')?.addEventListener('click', () => {
    const order = ['warm', 'light', 'dark'];
    const now = document.documentElement.getAttribute('data-theme') || 'warm';
    const next = order[(order.indexOf(now) + 1) % order.length];
    terapkanTemaPromo(next);
  });

  document.getElementById('btn-promo-copy-url')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(urlPromo);
      showToast('Link beranda GAFFI POS Digital berhasil disalin!', 'success');
    } catch (_) {
      showToast(`Link: ${urlPromo}`, 'info', 4000);
    }
  });

  // ========================================================================
  // ETALASE ADD-ON & PERLENGKAPAN KASIR LIVE DARI SUPABASE
  // ========================================================================
  const addonState = {
    items: [],
    kategori: 'Semua',
    cart: new Map()
  };

  function getAddonCartSummary() {
    let totalQty = 0;
    let totalRp = 0;
    const list = [];
    for (const [id, qty] of addonState.cart.entries()) {
      const p = addonState.items.find((x) => x.id === id);
      if (!p || qty <= 0) continue;
      const harga = Number(p.harga_rp) || 0;
      const sub = harga * qty;
      totalQty += qty;
      totalRp += sub;
      list.push({ produk: p, qty, harga, subtotal: sub });
    }
    return { totalQty, totalRp, list };
  }

  function updatePromoFloatingCart() {
    let bar = document.getElementById('promo-addon-floating-bar');
    const ring = getAddonCartSummary();
    if (ring.totalQty <= 0) {
      if (bar) bar.remove();
      return;
    }
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'promo-addon-floating-bar';
      bar.className = 'addon-floating-cart';
      document.body.appendChild(bar);
    }
    bar.innerHTML = `
      <div>
        <div class="text-2xs" style="opacity: 0.9;">Keranjang Add-On (${ring.totalQty} item)</div>
        <div class="mono fw-bold text-md">${formatRupiah(ring.totalRp)}</div>
      </div>
      <div class="row" style="gap: 6px;">
        <button type="button" class="btn btn-secondary btn-xs" id="btn-promo-addon-clear">Reset</button>
        <button type="button" class="btn btn-secondary btn-sm fw-bold" id="btn-promo-addon-co" style="color: var(--primary); background: var(--surface);">
          <span>Pesan Sekarang</span>
          ${ICONS.arrowRight}
        </button>
      </div>
    `;
    bar.querySelector('#btn-promo-addon-clear')?.addEventListener('click', () => {
      addonState.cart.clear();
      renderPromoAddons();
    });
    bar.querySelector('#btn-promo-addon-co')?.addEventListener('click', () => bukaModalCheckoutPromoAddon());
  }

  function bukaModalCheckoutPromoAddon() {
    const ring = getAddonCartSummary();
    if (!ring.list.length) return;
    let bankAktif = REKENING_UPGRADE_PRO[0];

    const modal = showModal({
      title: `Pesan Perlengkapan & Add-On Kasir (${ring.totalQty} Item)`,
      size: 'md',
      body: `
        <form id="form-promo-addon-co" class="stack" style="gap: var(--sp-3);">
          <div class="card card-body stack" style="gap: 6px; padding: var(--sp-3); background: var(--surface-2);">
            ${ring.list.map((it) => `
              <div class="row-between items-center text-xs" style="padding-bottom: 5px; border-bottom: 1px dashed var(--border);">
                <span><strong>${escapeHtml(it.produk.nama)}</strong> &times; ${it.qty} ${escapeHtml(it.produk.satuan || 'Unit')}</span>
                <span class="mono fw-bold">${formatRupiah(it.subtotal)}</span>
              </div>
            `).join('')}
            <div class="row-between items-center" style="padding-top: 4px;">
              <span class="fw-bold text-sm">Estimasi Subtotal (Belum Ongkir)</span>
              <span class="mono fw-bold text-lg text-primary">${formatRupiah(ring.totalRp)}</span>
            </div>
          </div>

          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Nama Pemesan <span class="wajib">*</span></label>
              <input type="text" class="input" name="nama_pemesan" placeholder="Nama lengkap Anda" required>
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">No. WhatsApp Aktif <span class="wajib">*</span></label>
              <input type="tel" class="input mono" name="no_wa" placeholder="08xxxxxxxxxx" required>
            </div>
          </div>

          <div class="grid-2" style="gap: var(--sp-2);">
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Nama Toko (Opsional)</label>
              <input type="text" class="input" name="nama_toko" placeholder="Contoh: TB. Berkah Jaya">
            </div>
            <div class="field" style="margin-bottom: 0;">
              <label class="field-label">Kode Toko GAFFI POS (Jika Sudah Daftar)</label>
              <input type="text" class="input mono uppercase" name="kode_toko" placeholder="Contoh: TB-XXXXXX">
            </div>
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Alamat Pengiriman Lengkap <span class="wajib">*</span></label>
            <textarea class="input" name="alamat_kirim" rows="2" placeholder="Jalan, Desa/Kelurahan, Kecamatan, Kabupaten/Kota, Kode Pos" required></textarea>
          </div>

          <div class="field" style="margin-bottom: 0;">
            <label class="field-label">Catatan (Opsional)</label>
            <input type="text" class="input" name="catatan_pemesan" placeholder="Contoh: sekalian konsultasi paket Bisnis Pro">
          </div>

          <div class="card card-body stack" style="gap: 6px; padding: var(--sp-3); border: 1px solid var(--border);">
            <div class="row-between items-center" style="flex-wrap: wrap; gap: 4px;">
              <div class="fw-bold text-xs">Rekening Resmi Transfer</div>
              <span class="badge badge-info text-2xs">a.n. NOVAN RESTU UTOMO</span>
            </div>
            <div class="stack" style="gap: 6px;">
              ${REKENING_UPGRADE_PRO.map((b, idx) => `
                <div class="row-between items-center promo-bank-item" data-bank-id="${escapeHtml(b.id)}" style="gap: 8px; padding: 7px 9px; border-radius: var(--radius-md); border: 1.5px solid ${idx === 0 ? 'var(--primary)' : 'var(--border)'}; background: ${idx === 0 ? 'var(--primary-soft)' : 'var(--surface-2)'}; cursor: pointer;">
                  <div class="row items-center" style="gap: 8px; min-width: 0;">
                    <div style="flex-shrink: 0; display: flex; align-items: center;">${b.logoSvg}</div>
                    <div style="min-width: 0;">
                      <div class="fw-bold mono text-xs">${escapeHtml(b.nomor)}</div>
                      <div class="text-2xs text-muted">${escapeHtml(b.nama)}</div>
                    </div>
                  </div>
                  <button type="button" class="btn btn-secondary btn-xs btn-copy-promo-rek" data-rek="${escapeHtml(b.nomor)}" data-bank="${escapeHtml(b.nama)}">
                    ${ICONS.copy}
                    <span>Salin</span>
                  </button>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="row" style="gap: var(--sp-2);">
            <button type="submit" class="btn btn-primary grow" id="btn-promo-co-submit">
              ${ICONS.messageCircle}
              <span>Buat Pesanan &amp; Lanjut ke WhatsApp</span>
            </button>
            <button type="button" class="btn btn-secondary" id="btn-promo-co-cancel">Batal</button>
          </div>
        </form>
      `
    });

    modal.el.querySelectorAll('.promo-bank-item').forEach((row) => {
      row.addEventListener('click', () => {
        const id = row.getAttribute('data-bank-id');
        const found = REKENING_UPGRADE_PRO.find((x) => x.id === id);
        if (!found) return;
        bankAktif = found;
        modal.el.querySelectorAll('.promo-bank-item').forEach((r) => {
          const sel = r.getAttribute('data-bank-id') === id;
          r.style.borderColor = sel ? 'var(--primary)' : 'var(--border)';
          r.style.background = sel ? 'var(--primary-soft)' : 'var(--surface-2)';
        });
      });
    });

    modal.el.querySelectorAll('.btn-copy-promo-rek').forEach((btn) => {
      btn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        const rek = btn.getAttribute('data-rek') || '';
        const bank = btn.getAttribute('data-bank') || '';
        try {
          await navigator.clipboard.writeText(rek);
          showToast(`No. rekening ${bank} (${rek}) disalin!`, 'success', 2200);
        } catch (_) {
          showToast(`${bank}: ${rek}`, 'info', 3000);
        }
      });
    });

    modal.el.querySelector('#btn-promo-co-cancel')?.addEventListener('click', () => modal.close());

    modal.el.querySelector('#form-promo-addon-co')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.currentTarget);
      const btn = modal.el.querySelector('#btn-promo-co-submit');
      btn.disabled = true;
      try {
        const payload = {
          nama_pemesan: String(fd.get('nama_pemesan') || '').trim(),
          no_wa: String(fd.get('no_wa') || '').trim(),
          nama_toko: String(fd.get('nama_toko') || '').trim(),
          kode_toko: String(fd.get('kode_toko') || '').trim().toUpperCase(),
          alamat_kirim: String(fd.get('alamat_kirim') || '').trim(),
          catatan_pemesan: String(fd.get('catatan_pemesan') || '').trim(),
          metode_bayar: bankAktif ? `${bankAktif.nama} (${bankAktif.nomor})` : 'Transfer Bank',
          items: ring.list.map((it) => ({ addon_id: it.produk.id, qty: it.qty }))
        };
        const res = await saasCall('addon.pesanPublik', payload, { timeoutMs: 25000 });
        const order = res.order || {};
        addonState.cart.clear();
        modal.close();
        renderPromoAddons();
        showToast(res.pesan || 'Pesanan berhasil dibuat! Membuka WhatsApp...', 'success', 4000);

        const rincian = (order.items || ring.list.map((x) => ({ nama: x.produk.nama, qty: x.qty, satuan: x.produk.satuan, subtotal_rp: x.subtotal })))
          .map((it, i) => `${i + 1}. ${it.nama} (${it.qty} ${it.satuan || 'Unit'}) = ${formatRupiah(it.subtotal_rp)}`)
          .join('\n');
        const pesanWa = [
          `Halo Mas ${DEV_INFO.nama}, saya baru memesan *Perlengkapan Add-On Kasir* dari Beranda GAFFI POS Digital:`,
          ``,
          `No. Pesanan: *${order.no_pesanan || '-'}*`,
          `Nama: ${payload.nama_pemesan}`,
          payload.nama_toko ? `Toko: ${payload.nama_toko}${payload.kode_toko ? ` (${payload.kode_toko})` : ''}` : '',
          `No. WA: ${payload.no_wa}`,
          `Alamat Kirim: ${payload.alamat_kirim}`,
          ``,
          `*Daftar Barang:*`,
          rincian,
          ``,
          `*Total: ${formatRupiah(order.total_rp || ring.totalRp)}*`,
          `Rekening Tujuan: ${payload.metode_bayar} a.n. NOVAN RESTU UTOMO`,
          payload.catatan_pemesan ? `Catatan: ${payload.catatan_pemesan}` : '',
          ``,
          `Mohon info ongkir & konfirmasi pesanan saya ya.`
        ].filter((x, i, arr) => x !== '' || (i > 0 && arr[i - 1] !== '')).join('\n');

        window.open(buatLinkWa(pesanWa), '_blank', 'noopener');
      } catch (err) {
        showToast(err?.message || 'Gagal mengirim pesanan. Silakan coba lagi.', 'error', 4500);
        btn.disabled = false;
      }
    });
  }

  function renderPromoAddons() {
    const wrap = document.getElementById('promo-addon-wrap');
    if (!wrap) return;
    if (!addonState.items.length) {
      wrap.innerHTML = `
        <div class="row-between items-center" style="gap: var(--sp-3); flex-wrap: wrap;">
          <div class="text-sm text-muted">Butuh printer thermal Bluetooth 58mm, kertas struk, barcode scanner, atau paket kasir siap pakai? Hubungi tim kami langsung via WhatsApp.</div>
          <a href="${waTanyaUmum}" target="_blank" rel="noopener" class="btn btn-primary btn-sm" style="text-decoration: none;">
            ${ICONS.messageCircle}
            <span>Tanya Katalog Alat Kasir via WA</span>
          </a>
        </div>
      `;
      updatePromoFloatingCart();
      return;
    }

    const kategoriSet = ['Semua', ...new Set(addonState.items.map((p) => p.kategori).filter(Boolean))];
    const list = addonState.kategori === 'Semua'
      ? addonState.items
      : addonState.items.filter((p) => p.kategori === addonState.kategori);

    wrap.innerHTML = `
      <div class="row-between items-center" style="gap: var(--sp-2); flex-wrap: wrap;">
        <div class="row" style="gap: 6px; flex-wrap: wrap;">
          ${kategoriSet.map((k) => `
            <button type="button" class="btn btn-xs ${addonState.kategori === k ? 'btn-primary' : 'btn-secondary'}" data-promo-addon-kat="${escapeHtml(k)}">
              ${escapeHtml(k)}
            </button>
          `).join('')}
        </div>
        <span class="text-2xs text-muted">Harga khusus lebih hemat tersedia otomatis saat login Member Bisnis Pro</span>
      </div>

      <div class="addon-grid">
        ${list.map((p) => {
          const harga = Number(p.harga_rp) || 0;
          const hargaCoret = Number(p.harga_coret_rp) || 0;
          const hargaPro = Number(p.harga_pro_rp) || 0;
          const isHabis = p.status_stok === 'habis';
          const qtyInCart = addonState.cart.get(p.id) || 0;
          return `
            <article class="card addon-card ${qtyInCart > 0 ? 'is-in-cart' : ''}">
              <div class="addon-card-media">
                ${p.foto_url
                  ? `<img src="${escapeHtml(p.foto_url)}" alt="${escapeHtml(p.nama)}" loading="lazy" decoding="async">`
                  : `<div class="addon-card-placeholder">${ICONS.shoppingBag}<span>${escapeHtml(p.kategori || 'Perlengkapan')}</span></div>`
                }
                <div class="addon-card-badges">
                  ${p.badge ? `<span class="badge badge-primary badge-xs">${escapeHtml(p.badge)}</span>` : '<span></span>'}
                  <span class="badge ${p.status_stok === 'tersedia' ? 'badge-success' : (p.status_stok === 'preorder' ? 'badge-info' : 'badge-danger')} badge-xs">${p.status_stok === 'tersedia' ? 'Tersedia' : (p.status_stok === 'preorder' ? 'Pre-Order' : 'Habis')}</span>
                </div>
              </div>
              <div class="addon-card-body">
                <div class="text-2xs text-muted uppercase fw-semibold">${escapeHtml(p.kategori || 'Perlengkapan')}</div>
                <h3 class="addon-card-title">${escapeHtml(p.nama)}</h3>
                ${p.deskripsi ? `<p class="text-xs text-muted addon-card-desc">${escapeHtml(p.deskripsi)}</p>` : ''}
                ${p.spesifikasi ? `<div class="text-2xs addon-card-spec">${escapeHtml(p.spesifikasi)}</div>` : ''}
                <div class="addon-card-price-box">
                  <div class="row items-center" style="gap: 6px; flex-wrap: wrap;">
                    <span class="mono fw-bold text-lg text-primary">${formatRupiah(harga)}</span>
                    <span class="text-2xs text-muted">/ ${escapeHtml(p.satuan || 'Unit')}</span>
                    ${hargaCoret > harga ? `<span class="mono text-2xs text-muted" style="text-decoration: line-through;">${formatRupiah(hargaCoret)}</span>` : ''}
                  </div>
                  ${hargaPro > 0 && hargaPro < harga ? `<div class="text-2xs text-success fw-semibold">Member Bisnis Pro: ${formatRupiah(hargaPro)}</div>` : ''}
                </div>
              </div>
              <div class="addon-card-foot">
                ${isHabis ? `
                  <button type="button" class="btn btn-secondary btn-sm btn-block" disabled>Stok Habis</button>
                ` : (qtyInCart > 0 ? `
                  <div class="row-between items-center" style="gap: 6px;">
                    <button type="button" class="btn btn-secondary btn-sm" data-pa-dec="${escapeHtml(p.id)}">${ICONS.minus}</button>
                    <span class="mono fw-bold text-sm grow text-center">${qtyInCart} ${escapeHtml(p.satuan || 'Unit')}</span>
                    <button type="button" class="btn btn-primary btn-sm" data-pa-inc="${escapeHtml(p.id)}">${ICONS.plus}</button>
                  </div>
                ` : `
                  <button type="button" class="btn btn-primary btn-sm btn-block" data-pa-add="${escapeHtml(p.id)}">
                    ${ICONS.plus}
                    <span>Tambah ke Pesanan</span>
                  </button>
                `)}
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;

    wrap.querySelectorAll('[data-promo-addon-kat]').forEach((b) => {
      b.addEventListener('click', () => {
        addonState.kategori = b.getAttribute('data-promo-addon-kat') || 'Semua';
        renderPromoAddons();
      });
    });
    wrap.querySelectorAll('[data-pa-add]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.getAttribute('data-pa-add');
        addonState.cart.set(id, (addonState.cart.get(id) || 0) + 1);
        renderPromoAddons();
      });
    });
    wrap.querySelectorAll('[data-pa-inc]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.getAttribute('data-pa-inc');
        addonState.cart.set(id, Math.min(999, (addonState.cart.get(id) || 0) + 1));
        renderPromoAddons();
      });
    });
    wrap.querySelectorAll('[data-pa-dec]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.getAttribute('data-pa-dec');
        const next = (addonState.cart.get(id) || 0) - 1;
        if (next <= 0) addonState.cart.delete(id);
        else addonState.cart.set(id, next);
        renderPromoAddons();
      });
    });

    updatePromoFloatingCart();
  }

  saasCall('addon.publikList', {}, { timeoutMs: 15000 })
    .then((res) => {
      addonState.items = Array.isArray(res?.items) ? res.items : [];
      renderPromoAddons();
    })
    .catch(() => {
      addonState.items = [];
      renderPromoAddons();
    });

  // Tombol salin cepat kredensial Akun Demo (Kode Toko, Username, PIN)
  root.querySelectorAll('.btn-copy-demo').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const val = btn.getAttribute('data-copy') || '';
      const label = btn.getAttribute('data-label') || 'Teks';
      if (!val) return;
      try {
        await navigator.clipboard.writeText(val);
        showToast(`${label} "${val}" berhasil disalin!`, 'success');
      } catch (_) {
        showToast(`${label}: ${val}`, 'info', 3500);
      }
    });
  });

  // Smooth scroll tautan seksi internal agar URL tetap bersih di /promo
  root.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const targetId = (link.getAttribute('href') || '').slice(1);
      const targetEl = targetId ? document.getElementById(targetId) : null;
      if (!targetEl) return;
      e.preventDefault();
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  // Accordion FAQ
  root.querySelectorAll('.promo-faq-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = btn.closest('.promo-faq-item');
      if (!item) return;
      const willOpen = !item.classList.contains('is-open');
      item.classList.toggle('is-open', willOpen);
      btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });
  });

  // Galeri Gambar Asli: otomatis deteksi .jpg -> .png -> .webp, fallback rapi bila gambar belum diisi, + Lightbox Zoom
  const loadedGallerySrc = new Map();
  const extFallbacks = ['.png', '.webp'];

  root.querySelectorAll('.promo-gallery-img').forEach((img) => {
    const mediaBox = img.closest('.promo-gallery-media');
    const idx = Number(mediaBox?.getAttribute('data-gallery-media') || -1);

    const markLoaded = () => {
      if (img.naturalWidth > 0) {
        mediaBox?.classList.remove('is-fallback');
        mediaBox?.classList.add('has-image');
        if (idx >= 0) loadedGallerySrc.set(idx, img.currentSrc || img.src);
      }
    };

    img.addEventListener('load', markLoaded);
    img.addEventListener('error', () => {
      const step = Number(img.getAttribute('data-ext-step') || 0);
      const base = img.getAttribute('data-base') || '';
      if (base && step < extFallbacks.length) {
        img.setAttribute('data-ext-step', String(step + 1));
        img.src = `/assets/promo/${base}${extFallbacks[step]}`;
      } else {
        mediaBox?.classList.add('is-fallback');
        mediaBox?.classList.remove('has-image');
      }
    });

    if (img.complete) {
      if (img.naturalWidth > 0) markLoaded();
    }
  });

  const bukaLightboxGaleri = (startIdx) => {
    const validIndices = Array.from(loadedGallerySrc.keys()).sort((a, b) => a - b);
    if (!validIndices.includes(startIdx)) return;
    let pos = validIndices.indexOf(startIdx);

    const lb = document.createElement('div');
    lb.className = 'promo-lightbox';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.innerHTML = `
      <div class="promo-lightbox-dialog">
        <div class="promo-lightbox-head">
          <div class="promo-lightbox-meta">
            <span class="badge badge-primary text-2xs" id="lb-badge"></span>
            <span class="fw-bold text-sm" id="lb-title"></span>
          </div>
          <button type="button" class="btn btn-ghost btn-icon btn-sm" id="lb-close" aria-label="Tutup Pratinjau">
            ${ICONS.x}
          </button>
        </div>
        <div class="promo-lightbox-stage">
          <img id="lb-img" src="" alt="">
        </div>
        <div class="promo-lightbox-foot">
          <p class="text-xs text-muted" id="lb-desc" style="margin: 0;"></p>
          <div class="row" style="gap: 6px; align-items: center; flex-shrink: 0;">
            <button type="button" class="btn btn-secondary btn-xs" id="lb-prev" title="Gambar Sebelumnya">
              ${ICONS.chevronLeft}
              <span>Prev</span>
            </button>
            <span class="text-xs mono fw-semibold" id="lb-counter"></span>
            <button type="button" class="btn btn-secondary btn-xs" id="lb-next" title="Gambar Berikutnya">
              <span>Next</span>
              ${ICONS.chevronRight}
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(lb);

    const renderSlide = () => {
      const gIdx = validIndices[pos];
      const item = GALERI_APLIKASI[gIdx];
      const src = loadedGallerySrc.get(gIdx) || '';
      const lbImg = lb.querySelector('#lb-img');
      const lbStage = lb.querySelector('.promo-lightbox-stage');
      if (lbImg) {
        lbImg.src = src;
        lbImg.alt = item.judul;
      }
      if (lbStage) lbStage.scrollTop = 0;
      const bEl = lb.querySelector('#lb-badge');
      const tEl = lb.querySelector('#lb-title');
      const dEl = lb.querySelector('#lb-desc');
      const cEl = lb.querySelector('#lb-counter');
      const prevBtn = lb.querySelector('#lb-prev');
      const nextBtn = lb.querySelector('#lb-next');
      if (bEl) bEl.textContent = item.badge;
      if (tEl) tEl.textContent = item.judul;
      if (dEl) dEl.textContent = item.deskripsi;
      if (cEl) cEl.textContent = `${pos + 1} / ${validIndices.length}`;
      if (prevBtn) prevBtn.disabled = validIndices.length <= 1;
      if (nextBtn) nextBtn.disabled = validIndices.length <= 1;
    };

    const closeLb = () => {
      window.removeEventListener('keydown', onKey);
      lb.remove();
    };

    const onKey = (ev) => {
      if (ev.key === 'Escape') closeLb();
      else if (ev.key === 'ArrowLeft' && validIndices.length > 1) {
        pos = (pos - 1 + validIndices.length) % validIndices.length;
        renderSlide();
      } else if (ev.key === 'ArrowRight' && validIndices.length > 1) {
        pos = (pos + 1) % validIndices.length;
        renderSlide();
      }
    };

    lb.addEventListener('click', (ev) => {
      if (ev.target === lb) closeLb();
    });
    lb.querySelector('#lb-close')?.addEventListener('click', closeLb);
    lb.querySelector('#lb-prev')?.addEventListener('click', () => {
      pos = (pos - 1 + validIndices.length) % validIndices.length;
      renderSlide();
    });
    lb.querySelector('#lb-next')?.addEventListener('click', () => {
      pos = (pos + 1) % validIndices.length;
      renderSlide();
    });
    window.addEventListener('keydown', onKey);
    renderSlide();
  };

  root.querySelectorAll('.promo-gallery-zoom-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-zoom-idx') || -1);
      if (idx >= 0) bukaLightboxGaleri(idx);
    });
  });

  root.querySelectorAll('.promo-gallery-img').forEach((img) => {
    img.addEventListener('click', () => {
      const mediaBox = img.closest('.promo-gallery-media');
      if (!mediaBox?.classList.contains('has-image')) return;
      const idx = Number(mediaBox.getAttribute('data-gallery-media') || -1);
      if (idx >= 0) bukaLightboxGaleri(idx);
    });
  });
}

initPromoPage();
