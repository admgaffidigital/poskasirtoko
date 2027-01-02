/**
 * promo.js — Landing Page Promosi Publik GAFFI POS Digital (/)
 * Terhubung ke CMS Super Admin (Supabase landing.publikData) dengan cache lokal 0 ms,
 * dilengkapi Panduan Interaktif Mockup HP, Showcase "Apa Kata Mereka", & Etalase Add-On Kasir.
 */

import { CONFIG } from './config.js';
import { saasCall } from './api.js';
import { ICONS, showToast, showModal } from './utils/ui.js';
import { escapeHtml, formatRupiah } from './utils/format.js';
import { REKENING_UPGRADE_PRO } from './utils/lisensi.js';
import { LEGAL_INFO, bukaModalLegal } from './utils/legal.js';

const THEME_STORAGE_KEY = 'promo_theme_v2';
const LANDING_CACHE_KEY = 'gaffi_landing_cache_v2';
const LEGACY_LANDING_CACHE_KEY = 'gaffi_landing_cache_v1';

const DEFAULT_CONFIG = {
  hero_badge: 'Asli Dibangun & Dipakai Harian oleh Owner Toko Bahan Bangunan (PUTRI UTAMA TEKNIK)',
  hero_title: 'Kelola Toko Bahan Bangunan Tanpa Pusing Stok Bocor, Salah Modal HPP, & Piutang Proyek',
  hero_lead: 'Satu ekosistem kasir cloud PostgreSQL lengkap — mulai dari jual desimal kiloan/meteran, Mode Cat Tinting (Mix Mesin Warna), multi-satuan, foto per varian, stok Toko & Gudang, HPP, piutang proyek, hingga Add-On perlengkapan kasir siap pakai.',
  wa_admin: String(CONFIG.SUPPORT_WA || '6285733242474').replace(/\D/g, ''),
  demo_kode: 'TB-AKUNDEMO',
  demo_nama_toko: 'TB. DEMO POS KASIR',
  demo_username: 'demo',
  demo_pin: '123456',
  founder_nama: 'Novan Restu Utomo',
  founder_toko: 'PUTRI UTAMA TEKNIK',
  founder_alamat: 'Jl. Pakem RT 005 RW 003, Ds. Banyuanyar, Kec. Gurah, Kab. Kediri, Jawa Timur, Indonesia',
  founder_pesan: 'Aplikasi GAFFI DIGITAL POS ini saya bangun bukan dari teori kantor, melainkan dari pengalaman nyata mengelola PUTRI UTAMA TEKNIK setiap hari — menghadapi pembeli kiloan/meteran, harga kulakan yang naik-turun, stok toko & gudang, piutang proyek, hingga kasbon karyawan. Tujuannya satu: agar sesama pemilik toko bahan bangunan maupun usaha teknik, listrik, gerabah, grosir, dan eceran bisa punya pembukuan yang rapi, jujur, dan menenangkan hati tanpa biaya selangit.',
  cta_badge: 'Daftar Mandiri 30 Detik • Gratis Selamanya',
  cta_title: 'Siap Bikin Toko Bahan Bangunan Anda Jauh Lebih Rapi & Terkendali?',
  cta_desc: 'Mulai gratis dengan Paket Basic (Rp 0), nikmati Trial Bisnis Pro 3 Bulan saat kunjungan sales, atau konsultasikan paket aplikasi + perangkat kasir langsung via WhatsApp.',
  sections: {
    demo: true,
    panduan: true,
    pelanggan: true,
    addon: true,
    banding: true,
    fitur: true,
    langkah: true,
    harga: true,
    founder: true,
    faq: true
  },
  faqs: [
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
      jawab: 'Tidak ada potongan per transaksi dan tidak ada biaya tersembunyi. Paket Basic Gratis selamanya (Rp 0), atau Bisnis Pro / Toko Prioritas promo Rp 99.000/bulan (normal Rp 150.000) untuk multi-kasir tanpa batas.'
    },
    {
      tanya: 'Apakah mendukung toko bangunan yang memiliki mesin mix cat tinting (Jotun, Nippon, Dulux, Avian, Mowilex)?',
      jawab: 'Sangat mendukung! GAFFI DIGITAL POS memiliki Mode Cat Tinting (Mix Mesin Warna) khusus. Anda cukup mendaftarkan kaleng cat dasarnya saja (Base A/B/C/D) tanpa input ribuan kode warna. Saat transaksi, kasir tinggal ketik kode warna dan salin Harga Jadi otomatis dari layar mesin/stiker kaleng — stok kaleng Base terpotong presisi, kode warna tercetak di struk & faktur, dan HPP modal tinta terhitung otomatis di Laporan Laba Rugi.'
    },
    {
      tanya: 'Berapa lama proses pendaftaran sampai toko saya siap dipakai jualan?',
      jawab: 'Hanya 30 detik! Klik Daftar Usaha Gratis, isi nama toko, username & PIN 6 digit — Kode Toko Anda langsung aktif saat itu juga. Jika didaftarkan lewat kunjungan tim sales, masukkan kode sales untuk langsung aktif Trial Bisnis Pro 3 Bulan (90 Hari) GRATIS.'
    }
  ]
};

const DEFAULT_GUIDES = [
  {
    id: 'gd_default_1',
    kategori: 'Mulai Cepat',
    judul: 'Cara Daftar Usaha & Login ke Panel Kasir',
    ringkasan: 'Mulai pakai GAFFI DIGITAL POS dalam 30 detik langsung dari HP Android maupun browser PC tanpa perlu instal server sendiri.',
    langkah: [
      'Buka aplikasi GAFFI DIGITAL POS atau klik tombol Masuk Kasir di pojok kanan atas.',
      'Jika baru pertama kali, pilih tab Daftar Usaha Gratis lalu isi Nama Toko, Username, & PIN 6 digit.',
      'Setelah Kode Toko aktif, masukkan Kode Toko, Username, dan PIN untuk langsung masuk ke layar kasir.'
    ],
    tips: 'Simpan Kode Toko Anda (misal TB-XXXXXX) untuk login bersama di HP Owner, tablet gudang, dan PC kasir.',
    foto_url: ''
  },
  {
    id: 'gd_default_2',
    kategori: 'Kasir Harian',
    judul: 'Transaksi Kasir Cepat, Qty Desimal & Cetak Struk',
    ringkasan: 'Layani pembeli material eceran, kiloan (2,5 kg), meteran (12,75 m), hingga grosir sak/dus dalam hitungan detik.',
    langkah: [
      'Ketik nama barang atau scan barcode produk memakai kamera HP / scanner USB.',
      'Pilih varian bergambar (warna/ukuran/motif) atau satuan (pcs, kg, meter, sak, dus) dan ubah jumlah termasuk angka desimal bila perlu.',
      'Klik Bayar, pilih Tunai/QRIS/Transfer/Tempo, lalu cetak struk thermal 58mm berlogo toko atau kirim ke WhatsApp.'
    ],
    tips: 'Gunakan fitur Tahan Transaksi / RAB saat pembeli masih menunggu konfirmasi mandor agar antrean kasir tidak terhambat.',
    foto_url: ''
  },
  {
    id: 'gd_default_3',
    kategori: 'Mesin Cat Tinting',
    judul: 'Cara Mengelola & Transaksi Cat Tinting (Mix Mesin Warna)',
    ringkasan: 'Solusi khusus toko bangunan yang memiliki mesin oplos cat (Jotun, Nippon, Dulux, Avian, Mowilex) — cukup daftarkan kaleng Base, tanpa input ribuan kode warna.',
    langkah: [
      'Di Manajemen Produk, input kaleng cat dasar (contoh: Dulux Catylac 5Kg Base A), lalu aktifkan saklar Produk Cat Tinting & atur Estimasi Modal (HPP) Tinta (standar 65%).',
      'Saat pembeli pesan warna di mesin tinting, kasir cukup klik produk Base di layar POS — panel Mix Mesin Cat Tinting otomatis terbuka.',
      'Ketik Kode/Nama Warna (cth: NP OW 1001P - Barley White) dan salin Harga Jadi otomatis dari layar mesin/stiker kaleng (kolom Tambahan Tinta otomatis tersinkron 2 arah).',
      'Kode warna otomatis tercetak di Struk Thermal, Faktur A5, & Surat Jalan; stok kaleng Base terpotong akurat meski 1 nota beda-beda warna, dan Laporan Laba Rugi langsung menghitung HPP Base + Modal Tinta.'
    ],
    tips: 'Untuk toko tanpa mesin cat tinting, biarkan saklar Cat Tinting nonaktif — layar kasir tetap cepat 1 klik seperti biasa.',
    foto_url: ''
  }
];

const DEFAULT_CUSTOMERS = [
  {
    id: 'cust_default_1',
    nama_toko: 'TB. PUTRI UTAMA TEKNIK',
    kota: 'Kediri, Jawa Timur',
    bidang: 'Toko Bangunan & Alat Teknik',
    nama_pemilik: 'Novan Restu Utomo',
    testimoni: 'Stok toko dan gudang sekarang selalu cocok, paku kiloan & kabel meteran tercatat akurat, piutang proyek gampang ditagih 1-klik WA, dan laba bersih kelihatan real-time setiap hari.',
    rating: 5,
    foto_url: '',
    kode_toko: '',
    badge: 'Toko Pelopor'
  }
];

const KPI_PROMO = [
  { judul: 'Pilar Operasional', nilai: '8 Pilar', ikon: 'grid', ket: 'Kasir, Gudang, Kulakan, Piutang, Loyalitas, SDM, Laporan & Katalog' },
  { judul: 'Database Cloud SQL', nilai: 'PostgreSQL', ikon: 'database', ket: 'Supabase PostgreSQL cepat, terisolasi aman per Kode Toko' },
  { judul: 'Jalur Cetak & WA', nilai: '5 Mode', ikon: 'printer', ket: 'Direct USB PC (tanpa dialog), RawBT, BLE, PDF A4/A5 & WA' },
  { judul: 'Operasional Offline', nilai: 'Anti Mati', ikon: 'zap', ket: 'Tetap jualan & cetak struk saat WiFi padam — otomatis sync saat online' }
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
    deskripsi: 'Masuk memakai Kode Toko Anda di komputer kasir, tablet, & APK Android. Paket Basic gratis selamanya, atau upgrade Bisnis Pro / Toko Prioritas promo Rp 99.000/bulan (normal Rp 150.000) kapan saja.'
  }
];

const MASALAH_UMUM = [
  'Kasir bingung jual paku kiloan (2,5 kg) atau kabel meteran (12,75 m) karena POS biasa hanya bisa angka bulat.',
  'Toko bermesin cat tinting bingung input ribuan kode warna & modal tinta tidak terhitung di laba rugi.',
  'Stok toko & stok gudang bercampur, barang sering selisih tanpa tahu siapa yang mengeluarkan.',
  'Ongkir ekspedisi & biaya bongkar tidak masuk HPP, akhirnya margin terlihat besar padahal sebenarnya tipis.',
  'Catatan piutang tukang/kontraktor tercecer di buku tulis, lupa jatuh tempo dan susah ditagih.',
  'Kasbon & potongan gaji karyawan sering salah hitung dan tidak terhubung ke arus kas & laba rugi.',
  'Data tersandera di server penyedia POS — berhenti langganan, seluruh histori stok & harga hilang.'
];

const SOLUSI_KAMI = [
  'Qty desimal 3 angka di belakang koma, multi-satuan konversi (sak/dus/roll), multi-varian berfoto, & harga grosir otomatis.',
  'Mode Cat Tinting (Mix Mesin Warna): cukup input kaleng Base, kasir salin harga jadi dari mesin + kode warna — stok Base & HPP tinta otomatis akurat.',
  'Stok terpisah rapi antara Toko & Gudang lengkap dengan Transfer Stok, Opname + Cetak Form Manual A4, & Kartu Stok.',
  'HPP rata-rata otomatis membagi proporsional biaya ongkir & bongkar ke harga modal + pelindung jual di bawah modal.',
  'Kontrol limit kredit, jatuh tempo, Deposit Kontraktor, & tombol Tagih Piutang WhatsApp 1-klik siap kirim.',
  'Absensi harian, Kasbon Pegawai, & Slip Gaji potong bon otomatis (bebas pencatatan ganda di Arus Kas & Laba Rugi).',
  'Database Cloud PostgreSQL (Supabase) terisolasi aman per Kode Toko — cepat, stabil, & data tetap aman meski kembali ke Paket Basic.'
];

const PILAR_RINGKAS = [
  {
    no: '01', ikon: 'cashier', judul: 'POS Kasir Cepat & Mode Offline',
    poin: [
      'Scan barcode kamera HP & scanner USB/Bluetooth, pencarian lokal 0 ms, & shortcut F2–F9.',
      'Mode Cat Tinting (Mix Mesin Warna): input kode warna & harga jadi mesin 2-arah + HPP tinta otomatis.',
      'Pembayaran Tunai, QRIS, Transfer, Tempo Member, Saldo Deposit, hingga Bayar Kombinasi.',
      'Tahan Transaksi, Penawaran Harga / RAB A5, Pengiriman + Surat Jalan tanpa harga, & Antrean Offline.'
    ]
  },
  {
    no: '02', ikon: 'package', judul: 'Produk, Multi-Gudang & Price Tag A4',
    poin: [
      'Foto produk utama & foto khusus per varian (WebP ~30 KB di Cloud Storage) + multi-satuan konversi.',
      'Stok terpisah Toko & Gudang, Transfer Stok double-entry, Opname + Cetak Form Hitung Fisik A4, & Barang Rusak.',
      'Cetak Label Harga rak A4 ber-barcode SVG, Katalog PDF A4 (dengan foto varian), & Impor/Ekspor Excel (.xlsx) massal.'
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
      'Slip Gaji otomatis memotong kasbon aktif & masuk Biaya/Laba Rugi tanpa pencatatan ganda.'
    ]
  },
  {
    no: '06', ikon: 'chart', judul: 'Shift Kasir, Notifikasi & 9 Tab Laporan',
    poin: [
      'Notifikasi Pintar di bagian atas (stok habis/menipis & tagihan jatuh tempo), Laporan Shift Kasir, & kirim WA Pemilik Toko.',
      'Pencatatan Biaya Operasional & Tutup Buku Bulanan dengan Kunci Periode agar transaksi lama tetap aman.',
      '9 Tab Laporan Grafik Pure SVG: Ringkasan, Jual, Beli, Arus Kas, Laba Rugi, Aset Stok, Shift, Kirim, Tutup Buku.'
    ]
  },
  {
    no: '07', ikon: 'printer', judul: 'Etalase Katalog Online (/katalog) & 5 Jalur Cetak',
    poin: [
      'Link Katalog Online tanpa login untuk Bio WA & Google Maps — foto otomatis berganti sesuai varian + order WA.',
      'Privasi aman: HPP & jumlah stok rahasia tidak pernah tampil di halaman katalog publik.',
      'Cetak USB Langsung di PC (1 klik tanpa dialog Chrome), RawBT Android, Bluetooth, PDF A5/A4 + Logo Toko Tanpa Watermark.'
    ]
  },
  {
    no: '08', ikon: 'database', judul: 'Workspace Multi-Tab ERP, 3 Peran & APK Android',
    poin: [
      'Antarmuka modern ala software akuntansi (Multi-Tab Workspace, Menu Rail cepat, & Modal Layar Penuh bebas lag).',
      'Jalan serentak di banyak PC Kasir, HP Owner, & Tablet — 3 Peran ber-PIN, auto-sync, & Log Audit lengkap.',
      'Web PWA + APK Android Hybrid Auto-Update OTA, 3 Tema, 6 Warna Aksen, 6 Pilihan Font, & Mode Rapat ERP.'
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
    nama: 'Paket Bisnis Pro / Toko Prioritas',
    badge: 'Paling Lengkap • Tanpa Batas',
    hargaNormal: 'Rp 150.000',
    badgePromo: 'Promo Hemat 34%',
    harga: 'Rp 99.000',
    periode: '/ bulan • tanpa potongan transaksi',
    featured: true,
    cta: 'Berlangganan Bisnis Pro via WA',
    poin: [
      'Produk, transaksi & riwayat laporan tanpa batas',
      'Multi-User (Owner, Admin, Kasir) & Multi-Perangkat serentak',
      'Multi-Varian berfoto (gambar khusus per warna/ukuran), Mode Cat Tinting (Mix Mesin Warna), Multi-Satuan, Cloud Storage, & Price Tag A4',
      'Pembelian Kulakan, HPP Otomatis (+ Ongkir & Bongkar), Multi-Gudang, Opname + Cetak Form Manual A4, & Retur',
      'Piutang Tempo, Hutang, Deposit, Loyalti, Absensi/Kasbon/Gaji & Katalog Online',
      'Faktur A5, Katalog PDF & Struk Thermal 100% Tanpa Watermark + Logo Toko Sendiri'
    ]
  }
];

function bacaCacheLanding() {
  try {
    try { localStorage.removeItem(LEGACY_LANDING_CACHE_KEY); } catch (_) { }
    const raw = localStorage.getItem(LANDING_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (_) {
    return null;
  }
}

function simpanCacheLanding(data) {
  try {
    localStorage.setItem(LANDING_CACHE_KEY, JSON.stringify({
      ts: Date.now(),
      config: data.config || null,
      guides: Array.isArray(data.guides) ? data.guides : [],
      customers: Array.isArray(data.customers) ? data.customers : [],
      addons: Array.isArray(data.addons) ? data.addons : [],
      stats: data.stats || {}
    }));
  } catch (_) { }
}

function gabungConfig(rawCfg) {
  const c = rawCfg && typeof rawCfg === 'object' ? rawCfg : {};
  const secRaw = c.sections && typeof c.sections === 'object' ? c.sections : {};
  return {
    ...DEFAULT_CONFIG,
    ...c,
    wa_admin: String(c.wa_admin || DEFAULT_CONFIG.wa_admin).replace(/\D/g, '') || DEFAULT_CONFIG.wa_admin,
    sections: {
      ...DEFAULT_CONFIG.sections,
      ...secRaw
    },
    faqs: (rawCfg && Array.isArray(c.faqs)) ? c.faqs : DEFAULT_CONFIG.faqs
  };
}

function ringkasLabelTab(guide) {
  const raw = String(guide?.kategori || guide?.judul || 'Panduan').trim();
  const stripped = raw.replace(/^langkah\s*\d+\s*[•\-:|]\s*/i, '').trim();
  return stripped || raw;
}

function renderStarsHtml(rating) {
  const n = Math.max(1, Math.min(5, Math.round(Number(rating) || 5)));
  let html = '';
  for (let i = 1; i <= 5; i++) {
    html += `<span class="promo-cust-star ${i <= n ? 'is-on' : 'is-off'}" aria-hidden="true">${i <= n ? '&#9733;' : '&#9734;'}</span>`;
  }
  return html;
}

function terapkanTemaPromo(theme, simpan = false) {
  const valid = ['light', 'warm', 'dark'].includes(theme) ? theme : 'light';
  document.documentElement.setAttribute('data-theme', valid);
  if (simpan) {
    try { localStorage.setItem(THEME_STORAGE_KEY, valid); } catch (_) { }
  }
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

  const versi = escapeHtml(CONFIG.VERSION || '2.2.1');
  const rawOrigin = (typeof window !== 'undefined' && window.location && window.location.origin) ? window.location.origin : '';
  const isPublik = /^https?:\/\//i.test(rawOrigin) && !/^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(rawOrigin);
  const origin = isPublik ? rawOrigin : (CONFIG.LIVE_APP_URL || 'https://www.gaffidigitalpos.com');
  const urlPromo = `${origin}/`;
  const urlLoginApp = '/app';
  const urlDaftarApp = '/app?tab=daftar';
  const urlApk = `${escapeHtml(CONFIG.APK_DOWNLOAD_URL)}?v=${encodeURIComponent(CONFIG.VERSION || '')}`;

  // Boot 0ms dari cache lokal lalu sinkronisasi live dari Supabase
  const cached = bacaCacheLanding();
  const cmsState = {
    config: gabungConfig(cached?.config),
    guides: (cached && Array.isArray(cached.guides)) ? cached.guides : DEFAULT_GUIDES,
    customers: (cached && Array.isArray(cached.customers)) ? cached.customers : DEFAULT_CUSTOMERS,
    stats: cached?.stats || {},
    activeGuideIdx: 0,
    addonLoaded: Boolean(cached && Array.isArray(cached.addons))
  };

  const addonState = {
    items: Array.isArray(cached?.addons) ? cached.addons : [],
    kategori: 'Semua',
    cart: new Map()
  };

  function buatLinkWa(pesan) {
    const nomor = String(cmsState.config.wa_admin || DEFAULT_CONFIG.wa_admin).replace(/\D/g, '') || '6285733242474';
    return `https://wa.me/${nomor}?text=${encodeURIComponent(pesan)}`;
  }

  function getUrlDemoPos() {
    return `/app?kode=${encodeURIComponent(cmsState.config.demo_kode || 'TB-AKUNDEMO')}`;
  }

  function getUrlDemoKatalog() {
    return `/katalog?kode=${encodeURIComponent(cmsState.config.demo_kode || 'TB-AKUNDEMO')}`;
  }

  function getWaTanyaUmum() {
    return buatLinkWa(
      `Halo Mas ${cmsState.config.founder_nama || 'Novan Restu Utomo'}, saya tertarik dengan *GAFFI DIGITAL POS* (lihat dari halaman ${urlPromo}). Boleh minta info Paket Bisnis Pro / Toko Prioritas promo Rp 99.000/bulan atau kode Trial 3 Bulan kunjungan toko?`
    );
  }

  // Render kerangka utama 1 kali
  root.innerHTML = `
    <!-- TOPBAR -->
    <header class="promo-nav">
      <div class="promo-nav-inner">
        <a href="#top" class="promo-brand">
          <span class="promo-brand-logo">
            <img src="/assets/icon-192.png" alt="GAFFI DIGITAL POS">
          </span>
          <div class="promo-brand-text">
            <div class="promo-brand-title">
              <span class="promo-brand-desktop">GAFFI DIGITAL POS</span>
              <span class="promo-brand-mobile">GAFFI DIGITAL POS</span>
            </div>
            <div class="promo-brand-sub">
              <span class="promo-brand-desktop">Kasir Cloud Toko Bahan Bangunan • v${versi}</span>
              <span class="promo-brand-mobile">Toko Bangunan &amp; Ritel</span>
            </div>
          </div>
        </a>

        <nav class="promo-nav-links" aria-label="Navigasi Utama">
          <a href="#panduan" data-nav-sec="panduan">Panduan</a>
          <a href="#pelanggan" data-nav-sec="pelanggan">Testimoni</a>
          <a href="#addon" data-nav-sec="addon">Add-On</a>
          <a href="#fitur" data-nav-sec="fitur">8 Pilar</a>
          <a href="#harga" data-nav-sec="harga">Harga</a>
          <a href="#faq" data-nav-sec="faq">FAQ</a>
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
          <button type="button" class="btn btn-secondary btn-xs promo-menu-toggle" id="btn-promo-menu" aria-label="Buka Menu Navigasi" aria-expanded="false">
            ${ICONS.menu}
          </button>
        </div>
      </div>

      <!-- DRAWER MENU TABLET & HP -->
      <div class="promo-nav-drawer" id="promo-nav-drawer" aria-hidden="true">
        <div class="promo-nav-drawer-grid">
          <a href="#demo" data-nav-sec="demo" class="promo-nav-drawer-link">Akun Demo</a>
          <a href="#panduan" data-nav-sec="panduan" class="promo-nav-drawer-link">Panduan HP</a>
          <a href="#pelanggan" data-nav-sec="pelanggan" class="promo-nav-drawer-link">Apa Kata Mereka</a>
          <a href="#addon" data-nav-sec="addon" class="promo-nav-drawer-link">Add-On Kasir</a>
          <a href="#fitur" data-nav-sec="fitur" class="promo-nav-drawer-link">8 Pilar Fitur</a>
          <a href="#harga" data-nav-sec="harga" class="promo-nav-drawer-link">Paket Harga</a>
          <a href="#faq" data-nav-sec="faq" class="promo-nav-drawer-link">FAQ</a>
          <a href="${urlLoginApp}" class="promo-nav-drawer-link">Masuk Kasir</a>
        </div>
        <div class="promo-nav-drawer-actions">
          <a href="${urlApk}" class="btn btn-secondary btn-xs grow" style="text-decoration: none; justify-content: center;">
            ${ICONS.download}
            <span>Unduh APK Android</span>
          </a>
          <a href="${urlDaftarApp}" class="btn btn-primary btn-xs grow" style="text-decoration: none; justify-content: center;">
            ${ICONS.sparkles}
            <span>Daftar Usaha Gratis</span>
          </a>
        </div>
      </div>
    </header>

    <main class="promo-main" id="top">
      <!-- 1. HERO 2-KOLOM SEIMBANG -->
      <section class="promo-hero" id="promo-hero-section">
        <div class="promo-hero-left">
          <div class="row items-center" style="flex-wrap: wrap; gap: var(--sp-2);">
            <span class="badge badge-primary" style="display: inline-flex; align-items: center; gap: 6px; white-space: normal; height: auto; padding: 5px 12px;">
              ${ICONS.sparkles}
              <span id="cms-hero-badge"></span>
            </span>
          </div>

          <h1 class="promo-hero-title" id="cms-hero-title"></h1>
          <p class="promo-hero-lead" id="cms-hero-lead"></p>

          <div class="promo-hero-cta">
            <a href="${urlDaftarApp}" class="btn btn-primary" style="text-decoration: none; display: inline-flex; align-items: center; gap: 8px;">
              ${ICONS.sparkles}
              <span>Daftar Usaha Gratis Sekarang</span>
            </a>
            <a href="${urlLoginApp}" class="btn btn-secondary" style="text-decoration: none; display: inline-flex; align-items: center; gap: 8px;">
              ${ICONS.cashier}
              <span>Masuk Panel Kasir</span>
            </a>
          </div>

          <div class="promo-hero-sub-cta">
            <a href="#addon" data-nav-sec="addon" class="btn btn-ghost btn-xs" style="text-decoration: none; display: inline-flex; align-items: center; gap: 6px;">
              ${ICONS.shoppingBag}
              <span>Beli Alat Kasir &amp; Kertas Struk</span>
            </a>
            <a href="${urlApk}" class="btn btn-ghost btn-xs" style="text-decoration: none; display: inline-flex; align-items: center; gap: 6px;">
              ${ICONS.download}
              <span>Unduh APK Android</span>
            </a>
            <button type="button" class="btn btn-ghost btn-xs" id="btn-promo-copy-url" style="display: inline-flex; align-items: center; gap: 6px;">
              ${ICONS.copy}
              <span>Salin Link</span>
            </button>
          </div>

          <div class="promo-hero-trust">
            <span class="promo-trust-item"><span class="promo-trust-dot">${ICONS.check}</span>Basic Gratis Selamanya</span>
            <span class="promo-trust-item"><span class="promo-trust-dot">${ICONS.check}</span>0% Potongan Transaksi</span>
            <span class="promo-trust-item"><span class="promo-trust-dot">${ICONS.check}</span>Web PC, Tablet &amp; APK</span>
          </div>

          <div class="promo-segmen-strip" aria-label="Jenis usaha yang didukung">
            <span class="fw-semibold" style="color: var(--text);">Cocok untuk:</span>
            <span class="promo-segmen-chip is-focus">Toko Bahan Bangunan (Fokus Utama)</span>
            <span class="promo-segmen-chip">Toko Alat Listrik</span>
            <span class="promo-segmen-chip">Perkakas &amp; Permesinan</span>
            <span class="promo-segmen-chip">Toko Gerabah</span>
            <span class="promo-segmen-chip">Toko Grosir</span>
            <span class="promo-segmen-chip">Toko Eceran</span>
          </div>
        </div>

        <aside class="promo-hero-aside" aria-label="Ringkasan Cepat Ekosistem">
          <div class="row-between items-center" style="gap: 8px;">
            <span class="text-xs fw-bold uppercase" style="letter-spacing: 0.05em; color: var(--primary);">Ringkasan Cepat SaaS</span>
            <span class="badge badge-success text-2xs">Siap Pakai</span>
          </div>
          <div class="promo-hero-aside-list">
            <div class="promo-hero-aside-item">
              <span class="promo-hero-aside-ico">${ICONS.zap}</span>
              <div style="min-width: 0;">
                <div class="text-xs fw-bold">Paket Basic Gratis</div>
                <div class="text-2xs text-muted">Rp 0 selamanya • daftar 30 detik</div>
              </div>
            </div>
            <div class="promo-hero-aside-item">
              <span class="promo-hero-aside-ico">${ICONS.sparkles}</span>
              <div style="min-width: 0;">
                <div class="text-xs fw-bold">Trial Bisnis Pro 3 Bulan</div>
                <div class="text-2xs text-muted">Gratis 90 hari khusus kunjungan sales</div>
              </div>
            </div>
            <div class="promo-hero-aside-item">
              <span class="promo-hero-aside-ico">${ICONS.award}</span>
              <div style="min-width: 0;">
                <div class="text-xs fw-bold">Bisnis Pro / Toko Prioritas</div>
                <div class="text-2xs text-muted"><s style="opacity: 0.65;">Rp 150.000</s> <strong style="color: var(--primary);">Rp 99.000</strong>/bln • multi-kasir</div>
              </div>
            </div>
            <div class="promo-hero-aside-item">
              <span class="promo-hero-aside-ico">${ICONS.shoppingBag}</span>
              <div style="min-width: 0;">
                <div class="text-xs fw-bold">Perlengkapan &amp; Add-On Kasir</div>
                <div class="text-2xs text-muted">Printer, kertas struk, scanner &amp; tablet</div>
              </div>
            </div>
          </div>
          <a href="#demo" data-nav-sec="demo" class="btn btn-secondary btn-sm btn-block" style="text-decoration: none; justify-content: center;">
            ${ICONS.eye}
            <span>Lihat &amp; Coba Akun Demo</span>
          </a>
        </aside>
      </section>

      <!-- 2. 4 KPI STAT-CARD-PRO (2x2 KOMPAK DI HP/TABLET, 4 KOLOM DESKTOP) -->
      <section class="promo-kpi-grid" aria-label="Ringkasan Kapabilitas">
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

      <!-- 2B. COBA AKUN DEMO LANGSUNG (DINAMIS DARI CMS) -->
      <section id="demo" data-sec="demo" class="promo-demo-card" aria-label="Coba Akun Demo Langsung"></section>

      <!-- 2C. PANDUAN PENGGUNAAN DENGAN MOCKUP HP OTOMATIS (DINAMIS DARI CMS) -->
      <section id="panduan" data-sec="panduan" aria-label="Panduan Penggunaan Aplikasi">
        <div class="promo-section-head">
          <span class="badge badge-primary text-2xs" style="display: inline-flex; align-items: center; gap: 5px;">
            ${ICONS.smartphone}
            <span>Panduan Visual Layar HP</span>
          </span>
          <h2>Panduan Penggunaan Aplikasi Langkah demi Langkah</h2>
          <p>Pilih topik panduan di bawah untuk melihat tampilan langsung di layar HP beserta langkah mudah memakainya. Klik layar HP untuk memperbesar.</p>
        </div>
        <div id="promo-panduan-wrap"></div>
      </section>

      <!-- 2D. APA KATA MEREKA — SHOWCASE PELANGGAN (DINAMIS DARI CMS) -->
      <section id="pelanggan" data-sec="pelanggan" aria-label="Apa Kata Mereka — Pengguna GAFFI DIGITAL POS">
        <div class="promo-section-head">
          <div class="row items-center" style="gap: 8px; flex-wrap: wrap;">
            <span class="badge badge-primary text-2xs" style="display: inline-flex; align-items: center; gap: 5px;">
              ${ICONS.users}
              <span>Apa Kata Mereka</span>
            </span>
            <span class="badge badge-success text-2xs" id="cms-toko-count-badge" style="display: none;"></span>
          </div>
          <h2>Dipercaya Pemilik Toko Bahan Bangunan &amp; Usaha Ritel</h2>
          <p>Cerita nyata dan pengalaman para pemilik toko yang sudah merapikan stok, kasir, dan laporan keuangannya bersama GAFFI DIGITAL POS.</p>
        </div>
        <div id="promo-pelanggan-wrap"></div>
      </section>

      <!-- 3. PERBANDINGAN MASALAH VS SOLUSI -->
      <section id="banding" data-sec="banding">
        <div class="promo-section-head">
          <span class="badge badge-primary text-2xs" style="display: inline-flex; align-items: center; gap: 5px;">
            ${ICONS.checkCircle}
            <span>Kenapa Berbeda</span>
          </span>
          <h2>Kenapa Aplikasi Kasir Biasa Tidak Cocok untuk Toko Bahan Bangunan?</h2>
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
              <h3 class="text-md fw-bold" style="margin: 0;">GAFFI DIGITAL POS</h3>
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
      <section id="fitur" data-sec="fitur">
        <div class="promo-section-head">
          <span class="badge badge-primary text-2xs" style="display: inline-flex; align-items: center; gap: 5px;">
            ${ICONS.grid}
            <span>8 Pilar Operasional</span>
          </span>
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
      <section id="cara-mulai" data-sec="langkah" aria-label="Cara Mulai dalam 5 Menit">
        <div class="promo-section-head">
          <span class="badge badge-primary text-2xs" style="display: inline-flex; align-items: center; gap: 5px;">
            ${ICONS.zap}
            <span>Aktivasi Cepat</span>
          </span>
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
      <section id="addon" data-sec="addon" aria-label="Add-On Perlengkapan dan Alat Kasir">
        <div class="promo-section-head">
          <span class="badge badge-primary text-2xs" style="display: inline-flex; align-items: center; gap: 5px;">
            ${ICONS.shoppingBag}
            <span>One-Stop Ekosistem Kasir</span>
          </span>
          <h2>Add-On Perlengkapan, Perangkat Kasir &amp; ATK Operasional</h2>
          <p>Tidak cuma aplikasinya — lengkapi langsung kebutuhan kertas struk thermal, printer Bluetooth/USB siap cetak, pemindai barcode, laci uang kasir, hingga paket tablet kasir dengan harga spesial bagi pelanggan Bisnis Pro.</p>
        </div>

        <div class="stack" style="gap: var(--sp-3);" id="promo-addon-wrap">
          <div class="card card-body row items-center" style="gap: var(--sp-2); padding: var(--sp-4); justify-content: center;">
            <div class="spinner" aria-hidden="true"></div>
            <span class="text-sm text-muted">Memuat katalog perlengkapan &amp; alat kasir terbaru...</span>
          </div>
        </div>
      </section>

      <!-- 5. PAKET HARGA -->
      <section id="harga" data-sec="harga">
        <div class="promo-section-head">
          <span class="badge badge-primary text-2xs" style="display: inline-flex; align-items: center; gap: 5px;">
            ${ICONS.award}
            <span>Transparan &amp; Fleksibel</span>
          </span>
          <h2>Pilihan Paket SaaS Transparan — Mulai Gratis, Upgrade Kapan Saja</h2>
          <p>Semua toko bisa mendaftar mandiri gratis di Paket Basic, coba Trial Bisnis Pro 3 Bulan lewat kunjungan sales offline, atau berlangganan Bisnis Pro / Toko Prioritas promo Rp 99.000/bulan (normal Rp 150.000).</p>
        </div>
        <div class="promo-pricing-grid" id="promo-pricing-grid"></div>
      </section>

      <!-- 6. PROFIL & JAMINAN PENGEMBANG (DINAMIS DARI CMS) -->
      <section data-sec="founder" class="card card-body about-founder-card" id="promo-founder-card"></section>

      <!-- 7. FAQ INTERAKTIF (DINAMIS DARI CMS) -->
      <section id="faq" data-sec="faq">
        <div class="promo-section-head">
          <span class="badge badge-primary text-2xs" style="display: inline-flex; align-items: center; gap: 5px;">
            ${ICONS.helpCircle}
            <span>Bantuan Cepat</span>
          </span>
          <h2>Pertanyaan yang Sering Ditanyakan (FAQ)</h2>
          <p>Jawaban singkat atas hal-hal yang paling sering ditanyakan pemilik toko bangunan sebelum bergabung.</p>
        </div>
        <div class="promo-faq-list" id="promo-faq-list"></div>
      </section>

      <!-- 8. CTA PENUTUP (DINAMIS DARI CMS) -->
      <section class="promo-cta-final" id="promo-cta-final"></section>
    </main>

    <footer class="promo-footer" id="promo-footer"></footer>

    <!-- MOBILE STICKY BOTTOM BAR (KHUSUS HP <= 640px, OTOMATIS SEMBUNYI SAAT ADA KERANJANG ADD-ON) -->
    <div class="promo-mobile-bar" role="region" aria-label="Aksi Cepat">
      <a href="${urlLoginApp}" class="btn btn-secondary btn-sm" style="text-decoration: none; justify-content: center;">
        ${ICONS.userCheck}
        <span>Masuk Kasir</span>
      </a>
      <a href="${urlDaftarApp}" class="btn btn-primary btn-sm" style="text-decoration: none; justify-content: center;">
        ${ICONS.sparkles}
        <span>Daftar Gratis</span>
      </a>
    </div>

    <!-- TOMBOL KEMBALI KE ATAS (DESKTOP & TABLET) -->
    <button type="button" class="promo-back-top" id="btn-promo-back-top" aria-label="Kembali ke atas" title="Kembali ke atas">
      ${ICONS.arrowUp}
    </button>
  `;

  // ========================================================================
  // DRAWER MENU TABLET/HP & TOMBOL BACK-TO-TOP
  // ========================================================================
  const drawerEl = document.getElementById('promo-nav-drawer');
  const menuBtn = document.getElementById('btn-promo-menu');
  const setDrawerOpen = (open) => {
    if (!drawerEl || !menuBtn) return;
    drawerEl.classList.toggle('is-open', open);
    drawerEl.setAttribute('aria-hidden', open ? 'false' : 'true');
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuBtn.innerHTML = open ? ICONS.x : ICONS.menu;
  };
  menuBtn?.addEventListener('click', () => {
    setDrawerOpen(!drawerEl?.classList.contains('is-open'));
  });

  const backTopBtn = document.getElementById('btn-promo-back-top');
  const onScrollPromo = () => {
    if (!backTopBtn) return;
    backTopBtn.classList.toggle('is-visible', window.scrollY > 480);
  };
  window.addEventListener('scroll', onScrollPromo, { passive: true });
  backTopBtn?.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // ========================================================================
  // RENDERER DINAMIS KONFIGURASI CMS (HERO, DEMO, HARGA, FOUNDER, FAQ, CTA)
  // ========================================================================
  function applySectionVisibility() {
    const sec = cmsState.config.sections || {};
    root.querySelectorAll('[data-sec]').forEach((el) => {
      const key = el.getAttribute('data-sec');
      let show = sec[key] !== false;
      if (key === 'panduan' && !cmsState.guides.length) show = false;
      if (key === 'pelanggan' && !cmsState.customers.length) show = false;
      el.style.display = show ? '' : 'none';
    });
    root.querySelectorAll('[data-nav-sec]').forEach((link) => {
      const key = link.getAttribute('data-nav-sec');
      let show = sec[key] !== false;
      if (key === 'panduan' && !cmsState.guides.length) show = false;
      if (key === 'pelanggan' && !cmsState.customers.length) show = false;
      link.style.display = show ? '' : 'none';
    });
  }

  function renderDynamicConfig() {
    const cfg = cmsState.config;
    const urlDemoPos = getUrlDemoPos();
    const urlDemoKatalog = getUrlDemoKatalog();
    const waUmum = getWaTanyaUmum();

    // 1. Hero
    const elHeroBadge = document.getElementById('cms-hero-badge');
    const elHeroTitle = document.getElementById('cms-hero-title');
    const elHeroLead = document.getElementById('cms-hero-lead');
    if (elHeroBadge) elHeroBadge.textContent = cfg.hero_badge || DEFAULT_CONFIG.hero_badge;
    if (elHeroTitle) elHeroTitle.textContent = cfg.hero_title || DEFAULT_CONFIG.hero_title;
    if (elHeroLead) elHeroLead.textContent = cfg.hero_lead || DEFAULT_CONFIG.hero_lead;

    // 2. Demo Section
    const elDemo = document.getElementById('demo');
    if (elDemo) {
      elDemo.innerHTML = `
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
            Ingin lihat kecepatan kasir 0 ms, pilih varian barang, cetak struk, Mode Rapat ERP, dan Etalase Katalog WA sebelum berlangganan? Langsung masuk ke toko simulasi terisolasi <strong>${escapeHtml(cfg.demo_nama_toko)}</strong> — sudah terisi <strong>produk material, transaksi, piutang, shift &amp; laporan grafik siap uji</strong>.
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
                <div class="fw-bold mono text-sm">${escapeHtml(cfg.demo_kode)}</div>
              </div>
              <button type="button" class="btn btn-ghost btn-xs btn-copy-demo" data-copy="${escapeHtml(cfg.demo_kode)}" data-label="Kode Toko">
                ${ICONS.copy}
                <span>Salin</span>
              </button>
            </div>

            <div class="promo-cred-row">
              <div>
                <div class="text-2xs text-muted">Username Login</div>
                <div class="fw-bold mono text-sm">${escapeHtml(cfg.demo_username)}</div>
              </div>
              <button type="button" class="btn btn-ghost btn-xs btn-copy-demo" data-copy="${escapeHtml(cfg.demo_username)}" data-label="Username">
                ${ICONS.copy}
                <span>Salin</span>
              </button>
            </div>

            <div class="promo-cred-row">
              <div>
                <div class="text-2xs text-muted">PIN Login (6 Digit)</div>
                <div class="fw-bold mono text-sm">${escapeHtml(cfg.demo_pin)}</div>
              </div>
              <button type="button" class="btn btn-ghost btn-xs btn-copy-demo" data-copy="${escapeHtml(cfg.demo_pin)}" data-label="PIN Demo">
                ${ICONS.copy}
                <span>Salin</span>
              </button>
            </div>
          </div>

          <div class="text-2xs text-muted" style="line-height: 1.5;">
            Di Web Browser cukup klik <strong>Buka Demo POS Kasir</strong> lalu masukkan Username &amp; PIN di atas. Di APK Android, klik <em>Aktivasi Kode Toko</em> lalu ketik <strong class="mono">${escapeHtml(cfg.demo_kode)}</strong>.
          </div>
        </div>
      `;

      elDemo.querySelectorAll('.btn-copy-demo').forEach((btn) => {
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
    }

    // 3. Paket Harga (WA link mengikuti wa_admin & founder_nama)
    const elPriceGrid = document.getElementById('promo-pricing-grid');
    if (elPriceGrid) {
      elPriceGrid.innerHTML = PAKET_HARGA.map((pk) => {
        const linkWaPaket = buatLinkWa(
          `Halo Mas ${cfg.founder_nama || 'Novan Restu Utomo'}, saya tertarik dengan *${pk.nama}* (${pk.harga} ${pk.periode}) di GAFFI DIGITAL POS. Mohon infonya!`
        );
        const hrefTarget = pk.directApp ? urlDaftarApp : linkWaPaket;
        const targetAttr = pk.directApp ? '' : 'target="_blank" rel="noopener"';
        return `
          <article class="promo-price-card ${pk.featured ? 'is-featured' : ''}">
            <div class="promo-price-head">
              <span class="badge ${pk.featured ? 'badge-primary' : 'badge-neutral'} text-2xs">${escapeHtml(pk.badge)}</span>
              <h3 class="text-md fw-bold" style="margin: 0;">${escapeHtml(pk.nama)}</h3>
            </div>
            <div>
              ${pk.hargaNormal ? `
                <div class="promo-price-strike-row">
                  <s class="promo-price-strike mono">${escapeHtml(pk.hargaNormal)}</s>
                  ${pk.badgePromo ? `<span class="badge badge-danger text-2xs">${escapeHtml(pk.badgePromo)}</span>` : ''}
                </div>
              ` : ''}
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
      }).join('');
    }

    // 4. Profil Pengembang / Owner
    const elFounder = document.getElementById('promo-founder-card');
    if (elFounder) {
      elFounder.innerHTML = `
        <div class="about-founder-head">
          <div class="about-founder-avatar has-img">
            <img src="/assets/logo-perusahaan-192.png" alt="${escapeHtml(cfg.founder_toko)} — GAFFI DIGITAL POS">
          </div>
          <div class="grow" style="min-width: 0;">
            <span class="badge badge-primary text-2xs" style="margin-bottom: 4px;">Profil Pengembang Resmi</span>
            <h2 style="font-size: var(--fs-lg); line-height: 1.25;">${escapeHtml(cfg.founder_nama)}</h2>
            <div class="text-xs fw-semibold" style="color: var(--primary); margin-top: 2px;">${escapeHtml(LEGAL_INFO.founderRole)} • ${escapeHtml(cfg.founder_toko)}</div>
            <div class="text-xs text-muted" style="margin-top: 2px;">Kantor Resmi: ${escapeHtml(cfg.founder_alamat)}</div>
            <div class="text-xs text-muted" style="margin-top: 2px;">Website Resmi: <a href="${escapeHtml(LEGAL_INFO.websiteUrl)}" target="_blank" rel="noopener" class="mono fw-semibold" style="color: var(--primary); text-decoration: none;">${escapeHtml(LEGAL_INFO.websiteDomain)}</a></div>
          </div>
        </div>
        <div class="about-founder-message">
          <p style="margin: 0;">"${escapeHtml(cfg.founder_pesan)}"</p>
        </div>
      `;
    }

    // 5. FAQ Accordion
    const elFaqList = document.getElementById('promo-faq-list');
    if (elFaqList) {
      const faqs = Array.isArray(cfg.faqs) ? cfg.faqs : [];
      elFaqList.innerHTML = faqs.map((f, idx) => `
        <div class="promo-faq-item ${idx === 0 ? 'is-open' : ''}">
          <button type="button" class="promo-faq-btn" aria-expanded="${idx === 0 ? 'true' : 'false'}">
            <span>${escapeHtml(f.tanya)}</span>
            <span class="promo-faq-chevron">${ICONS.chevronDown}</span>
          </button>
          <div class="promo-faq-ans">${escapeHtml(f.jawab)}</div>
        </div>
      `).join('');

      elFaqList.querySelectorAll('.promo-faq-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = btn.closest('.promo-faq-item');
          if (!item) return;
          const willOpen = !item.classList.contains('is-open');
          item.classList.toggle('is-open', willOpen);
          btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        });
      });
    }

    // 6. CTA Penutup & Footer
    const elCta = document.getElementById('promo-cta-final');
    if (elCta) {
      elCta.innerHTML = `
        <span class="badge badge-primary text-xs">${escapeHtml(cfg.cta_badge || DEFAULT_CONFIG.cta_badge)}</span>
        <h2 style="margin: 0; font-size: clamp(var(--fs-xl), 2.4vw, var(--fs-3xl));">${escapeHtml(cfg.cta_title || DEFAULT_CONFIG.cta_title)}</h2>
        <p class="text-sm text-muted" style="max-width: 620px; margin: 0;">${escapeHtml(cfg.cta_desc || DEFAULT_CONFIG.cta_desc)}</p>
        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap; justify-content: center; margin-top: var(--sp-1);">
          <a href="${urlDaftarApp}" class="btn btn-primary" style="text-decoration: none; display: inline-flex; align-items: center; gap: 8px;">
            ${ICONS.sparkles}
            <span>Daftar Usaha Gratis</span>
          </a>
          <a href="${urlLoginApp}" class="btn btn-secondary" style="text-decoration: none; display: inline-flex; align-items: center; gap: 8px;">
            ${ICONS.cashier}
            <span>Masuk Panel Kasir</span>
          </a>
          <a href="${waUmum}" target="_blank" rel="noopener" class="btn btn-secondary" style="text-decoration: none; display: inline-flex; align-items: center; gap: 8px;">
            ${ICONS.messageCircle}
            <span>Chat WhatsApp Pengembang</span>
          </a>
        </div>
      `;
    }

    const elFooter = document.getElementById('promo-footer');
    if (elFooter) {
      elFooter.innerHTML = `
        <div><strong>GAFFI DIGITAL POS</strong> • Versi <span class="mono">v${versi}</span> • <a href="${escapeHtml(LEGAL_INFO.websiteUrl)}" class="fw-semibold" style="color: var(--primary); text-decoration: none;">${escapeHtml(LEGAL_INFO.websiteDomain)}</a></div>
        <div class="text-xs text-muted" style="margin-top: 4px;">
          CEO / Founder: <strong>${escapeHtml(cfg.founder_nama)}</strong> • Kantor Resmi: <strong>${escapeHtml(cfg.founder_toko)}</strong>, ${escapeHtml(cfg.founder_alamat)}
        </div>
        <div class="promo-footer-legal">
          <button type="button" data-promo-legal="tentang">Tentang Aplikasi</button>
          <span aria-hidden="true">•</span>
          <button type="button" data-promo-legal="syarat">Syarat &amp; Ketentuan</button>
          <span aria-hidden="true">•</span>
          <button type="button" data-promo-legal="privasi">Kebijakan Privasi</button>
        </div>
      `;
      elFooter.querySelectorAll('[data-promo-legal]').forEach((btn) => {
        btn.addEventListener('click', () => {
          bukaModalLegal(btn.getAttribute('data-promo-legal') || 'tentang');
        });
      });
    }
  }

  // ========================================================================
  // LIGHTBOX ZOOM SCREENSHOT PANDUAN MOCKUP HP
  // ========================================================================
  function bukaLightboxPanduan(startGuideIdx) {
    const withPhoto = cmsState.guides
      .map((g, i) => ({ guide: g, idx: i }))
      .filter((x) => Boolean(x.guide && x.guide.foto_url));
    if (!withPhoto.length) return;

    let pos = withPhoto.findIndex((x) => x.idx === startGuideIdx);
    if (pos < 0) pos = 0;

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
            <button type="button" class="btn btn-secondary btn-xs" id="lb-prev" title="Panduan Sebelumnya">
              ${ICONS.chevronLeft}
              <span>Prev</span>
            </button>
            <span class="text-xs mono fw-semibold" id="lb-counter"></span>
            <button type="button" class="btn btn-secondary btn-xs" id="lb-next" title="Panduan Berikutnya">
              <span>Next</span>
              ${ICONS.chevronRight}
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(lb);

    const renderSlide = () => {
      const item = withPhoto[pos].guide;
      const lbImg = lb.querySelector('#lb-img');
      const lbStage = lb.querySelector('.promo-lightbox-stage');
      if (lbImg) {
        lbImg.src = item.foto_url;
        lbImg.alt = item.judul || 'Panduan GAFFI DIGITAL POS';
      }
      if (lbStage) lbStage.scrollTop = 0;
      const bEl = lb.querySelector('#lb-badge');
      const tEl = lb.querySelector('#lb-title');
      const dEl = lb.querySelector('#lb-desc');
      const cEl = lb.querySelector('#lb-counter');
      const prevBtn = lb.querySelector('#lb-prev');
      const nextBtn = lb.querySelector('#lb-next');
      if (bEl) bEl.textContent = item.kategori || 'Panduan';
      if (tEl) tEl.textContent = item.judul || '';
      if (dEl) dEl.textContent = item.ringkasan || '';
      if (cEl) cEl.textContent = `${pos + 1} / ${withPhoto.length}`;
      if (prevBtn) prevBtn.disabled = withPhoto.length <= 1;
      if (nextBtn) nextBtn.disabled = withPhoto.length <= 1;
    };

    const closeLb = () => {
      window.removeEventListener('keydown', onKey);
      lb.remove();
    };

    const onKey = (ev) => {
      if (ev.key === 'Escape') closeLb();
      else if (ev.key === 'ArrowLeft' && withPhoto.length > 1) {
        pos = (pos - 1 + withPhoto.length) % withPhoto.length;
        renderSlide();
      } else if (ev.key === 'ArrowRight' && withPhoto.length > 1) {
        pos = (pos + 1) % withPhoto.length;
        renderSlide();
      }
    };

    lb.addEventListener('click', (ev) => {
      if (ev.target === lb) closeLb();
    });
    lb.querySelector('#lb-close')?.addEventListener('click', closeLb);
    lb.querySelector('#lb-prev')?.addEventListener('click', () => {
      pos = (pos - 1 + withPhoto.length) % withPhoto.length;
      renderSlide();
    });
    lb.querySelector('#lb-next')?.addEventListener('click', () => {
      pos = (pos + 1) % withPhoto.length;
      renderSlide();
    });
    window.addEventListener('keydown', onKey);
    renderSlide();
  }

  // ========================================================================
  // PANDUAN PENGGUNAAN INTERAKTIF DENGAN FRAME MOCKUP HP OTOMATIS
  // ========================================================================
  function renderPanduanSection() {
    const wrap = document.getElementById('promo-panduan-wrap');
    if (!wrap) return;
    const list = cmsState.guides;
    if (!list.length) {
      wrap.innerHTML = '';
      applySectionVisibility();
      return;
    }

    if (cmsState.activeGuideIdx >= list.length || cmsState.activeGuideIdx < 0) {
      cmsState.activeGuideIdx = 0;
    }
    const idx = cmsState.activeGuideIdx;
    const cur = list[idx];
    const langkah = Array.isArray(cur.langkah) ? cur.langkah : [];
    const noLabel = String(idx + 1).padStart(2, '0');
    const urlDemoPos = getUrlDemoPos();

    wrap.innerHTML = `
      <div class="promo-guide-tabs" role="tablist" aria-label="Pilih Topik Panduan">
        ${list.map((g, i) => `
          <button type="button" role="tab" aria-selected="${i === idx ? 'true' : 'false'}" class="promo-guide-tab ${i === idx ? 'is-active' : ''}" data-guide-idx="${i}">
            <span class="promo-guide-tab-num mono">${String(i + 1).padStart(2, '0')}</span>
            <span>${escapeHtml(ringkasLabelTab(g))}</span>
          </button>
        `).join('')}
      </div>

      <div class="promo-guide-stage">
        <!-- KIRI: PURE-CSS SMARTPHONE MOCKUP FRAME (DARK BEZEL REALISTIS) -->
        <div class="promo-phone-wrap">
          <div class="promo-phone-frame">
            <div class="promo-phone-notch" aria-hidden="true">
              <span class="promo-phone-speaker"></span>
              <span class="promo-phone-cam"></span>
            </div>
            <div class="promo-phone-screen">
              ${cur.foto_url ? `
                <img
                  class="promo-phone-img"
                  id="btn-guide-zoom-img"
                  src="${escapeHtml(cur.foto_url)}"
                  alt="${escapeHtml(cur.judul)} — Tampilan Layar HP GAFFI DIGITAL POS"
                  loading="eager"
                  decoding="async"
                >
                <button type="button" class="promo-phone-zoom" id="btn-guide-zoom" title="Perbesar Tampilan Layar">
                  ${ICONS.eye}
                  <span>Perbesar</span>
                </button>
              ` : `
                <div class="promo-phone-placeholder">
                  <div class="promo-phone-ph-head">
                    <span class="promo-phone-ph-icon">${ICONS.smartphone}</span>
                    <div style="min-width: 0;">
                      <div class="text-2xs fw-bold" style="color: var(--primary);">${escapeHtml(ringkasLabelTab(cur))}</div>
                      <div class="text-xs fw-bold truncate">${escapeHtml(cur.judul)}</div>
                    </div>
                  </div>
                  <div class="promo-phone-ph-cards" aria-hidden="true">
                    <div class="promo-phone-ph-card">
                      <span class="promo-phone-ph-bar is-accent"></span>
                      <span class="promo-phone-ph-bar w-95"></span>
                      <span class="promo-phone-ph-bar w-65"></span>
                    </div>
                    <div class="promo-phone-ph-card">
                      <span class="promo-phone-ph-bar is-accent"></span>
                      <span class="promo-phone-ph-bar w-85"></span>
                      <span class="promo-phone-ph-bar w-65"></span>
                    </div>
                    <div class="promo-phone-ph-card">
                      <span class="promo-phone-ph-bar w-85"></span>
                      <span class="promo-phone-ph-bar w-95"></span>
                    </div>
                  </div>
                </div>
              `}
              <div class="promo-phone-homebar" aria-hidden="true"></div>
            </div>
          </div>
          <div class="promo-phone-caption">
            ${cur.foto_url ? 'Klik layar HP untuk memperbesar tampilan asli' : 'Pratinjau tampilan layar HP GAFFI DIGITAL POS'}
          </div>
        </div>

        <!-- KANAN: PENJELASAN & LANGKAH BERNOMOR -->
        <div class="promo-guide-detail">
          <div class="row-between items-center" style="gap: 8px; flex-wrap: wrap;">
            <span class="badge badge-primary text-2xs">${escapeHtml(cur.kategori || 'Panduan')}</span>
            <span class="text-xs mono fw-semibold text-muted">Panduan #${noLabel} dari ${String(list.length).padStart(2, '0')}</span>
          </div>

          <h3 class="promo-guide-title">${escapeHtml(cur.judul)}</h3>
          ${cur.ringkasan ? `<p class="promo-guide-lead">${escapeHtml(cur.ringkasan)}</p>` : ''}

          ${langkah.length ? `
            <ol class="promo-guide-steps">
              ${langkah.map((st, sIdx) => `
                <li>
                  <span class="promo-guide-step-num mono">${sIdx + 1}</span>
                  <span>${escapeHtml(st)}</span>
                </li>
              `).join('')}
            </ol>
          ` : ''}

          ${cur.tips ? `
            <div class="promo-guide-tips">
              <span class="promo-guide-tips-icon">${ICONS.sparkles}</span>
              <div><strong>Tips Praktis:</strong> ${escapeHtml(cur.tips)}</div>
            </div>
          ` : ''}

          <div class="promo-guide-nav">
            <div class="row" style="gap: 6px;">
              <button type="button" class="btn btn-secondary btn-xs" id="btn-guide-prev" ${list.length <= 1 ? 'disabled' : ''}>
                ${ICONS.chevronLeft}
                <span>Sebelumnya</span>
              </button>
              <button type="button" class="btn btn-secondary btn-xs" id="btn-guide-next" ${list.length <= 1 ? 'disabled' : ''}>
                <span>Berikutnya</span>
                ${ICONS.chevronRight}
              </button>
            </div>
            <a href="${urlDemoPos}" target="_blank" rel="noopener" class="btn btn-primary btn-xs" style="text-decoration: none;">
              ${ICONS.cashier}
              <span>Praktekkan di Demo</span>
            </a>
          </div>
        </div>
      </div>
    `;

    wrap.querySelectorAll('[data-guide-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cmsState.activeGuideIdx = Number(btn.getAttribute('data-guide-idx') || 0);
        renderPanduanSection();
      });
    });

    wrap.querySelector('#btn-guide-prev')?.addEventListener('click', () => {
      cmsState.activeGuideIdx = (cmsState.activeGuideIdx - 1 + list.length) % list.length;
      renderPanduanSection();
    });

    wrap.querySelector('#btn-guide-next')?.addEventListener('click', () => {
      cmsState.activeGuideIdx = (cmsState.activeGuideIdx + 1) % list.length;
      renderPanduanSection();
    });

    wrap.querySelector('#btn-guide-zoom')?.addEventListener('click', () => bukaLightboxPanduan(idx));
    wrap.querySelector('#btn-guide-zoom-img')?.addEventListener('click', () => bukaLightboxPanduan(idx));
  }

  // ========================================================================
  // APA KATA MEREKA (SHOWCASE PELANGGAN / TOKO PENGGUNA)
  // ========================================================================
  function renderCustomersSection() {
    const wrap = document.getElementById('promo-pelanggan-wrap');
    const badgeCount = document.getElementById('cms-toko-count-badge');
    if (badgeCount) {
      const cnt = Number(cmsState.stats?.toko_aktif_count) || 0;
      if (cnt > 0) {
        badgeCount.textContent = `${cnt} Toko Terdaftar Aktif`;
        badgeCount.style.display = '';
      } else {
        badgeCount.style.display = 'none';
      }
    }
    if (!wrap) return;
    const list = cmsState.customers;
    if (!list.length) {
      wrap.innerHTML = '';
      applySectionVisibility();
      return;
    }

    wrap.innerHTML = `
      <div class="promo-cust-grid">
        ${list.map((c) => {
          const ratingNum = Math.max(1, Math.min(5, Math.round(Number(c.rating) || 5)));
          const metaParts = [c.bidang, c.kota].filter(Boolean);
          const katalogHref = c.kode_toko ? `/katalog?kode=${encodeURIComponent(c.kode_toko)}` : '';
          return `
            <article class="promo-cust-card">
              <div class="promo-cust-head">
                <div class="promo-cust-avatar">
                  ${c.foto_url
                    ? `<img src="${escapeHtml(c.foto_url)}" alt="${escapeHtml(c.nama_toko)}" loading="lazy" decoding="async">`
                    : ICONS.store
                  }
                </div>
                <div class="grow" style="min-width: 0;">
                  <h3 class="promo-cust-name">${escapeHtml(c.nama_toko)}</h3>
                  ${metaParts.length ? `<div class="promo-cust-meta">${escapeHtml(metaParts.join(' • '))}</div>` : ''}
                </div>
              </div>

              <div class="row-between items-center" style="gap: 8px; flex-wrap: wrap;">
                <div class="promo-cust-stars" aria-label="Rating ${ratingNum} dari 5">
                  ${renderStarsHtml(ratingNum)}
                  <span class="text-2xs mono text-muted" style="margin-left: 4px;">${ratingNum}.0/5</span>
                </div>
                ${c.badge ? `<span class="badge badge-neutral text-2xs">${escapeHtml(c.badge)}</span>` : ''}
              </div>

              ${c.testimoni ? `<blockquote class="promo-cust-quote">"${escapeHtml(c.testimoni)}"</blockquote>` : ''}

              <div class="promo-cust-foot">
                <div class="promo-cust-owner">
                  ${ICONS.userCheck}
                  <span>${c.nama_pemilik ? `<strong>${escapeHtml(c.nama_pemilik)}</strong>` : 'Pengguna Terverifikasi'}</span>
                </div>
                ${katalogHref ? `
                  <a href="${katalogHref}" target="_blank" rel="noopener" class="btn btn-secondary btn-xs" style="text-decoration: none;">
                    ${ICONS.store}
                    <span>Lihat Katalog</span>
                  </a>
                ` : ''}
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  }

  // ========================================================================
  // ETALASE ADD-ON & PERLENGKAPAN KASIR LIVE DARI SUPABASE
  // ========================================================================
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
    document.body.classList.toggle('has-addon-cart', ring.totalQty > 0);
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
              <label class="field-label">Kode Toko GAFFI DIGITAL POS (Jika Sudah Daftar)</label>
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
          `Halo Mas ${cmsState.config.founder_nama || 'Novan Restu Utomo'}, saya baru memesan *Perlengkapan Add-On Kasir* dari Beranda GAFFI DIGITAL POS:`,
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
      if (!cmsState.addonLoaded) return;
      wrap.innerHTML = `
        <div class="row-between items-center" style="gap: var(--sp-3); flex-wrap: wrap;">
          <div class="text-sm text-muted">Butuh printer thermal Bluetooth 58mm, kertas struk, barcode scanner, atau paket kasir siap pakai? Hubungi tim kami langsung via WhatsApp.</div>
          <a href="${getWaTanyaUmum()}" target="_blank" rel="noopener" class="btn btn-primary btn-sm" style="text-decoration: none;">
            ${ICONS.messageCircle}
            <span>Tanya Katalog Alat Kasir via WA</span>
          </a>
        </div>
      `;
      updatePromoFloatingCart();
      return;
    }

    const kategoriSet = ['Semua', ...new Set(addonState.items.map((p) => p.kategori).filter(Boolean))];
    if (!kategoriSet.includes(addonState.kategori)) addonState.kategori = 'Semua';
    const list = addonState.kategori === 'Semua'
      ? addonState.items
      : addonState.items.filter((p) => p.kategori === addonState.kategori);

    wrap.innerHTML = `
      <div class="promo-addon-bar">
        <div class="promo-addon-cats">
          ${kategoriSet.map((k) => `
            <button type="button" class="btn btn-xs ${addonState.kategori === k ? 'btn-primary' : 'btn-secondary'}" data-promo-addon-kat="${escapeHtml(k)}">
              ${escapeHtml(k)}
            </button>
          `).join('')}
        </div>
        <span class="text-2xs text-muted">Harga khusus lebih hemat otomatis saat login Member Bisnis Pro</span>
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
                  : `<div class="addon-card-placeholder" aria-hidden="true">${ICONS.shoppingBag}</div>`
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

  // Render awal langsung (0ms) dari cache lokal / fallback
  renderDynamicConfig();
  renderPanduanSection();
  renderCustomersSection();
  if (cmsState.addonLoaded) renderPromoAddons();
  applySectionVisibility();

  // Sync tombol tema & event global
  const curTheme = document.documentElement.getAttribute('data-theme') || 'light';
  terapkanTemaPromo(curTheme, false);

  document.getElementById('btn-promo-theme')?.addEventListener('click', () => {
    const order = ['light', 'warm', 'dark'];
    const now = document.documentElement.getAttribute('data-theme') || 'light';
    const next = order[(order.indexOf(now) + 1) % order.length];
    terapkanTemaPromo(next, true);
  });

  document.getElementById('btn-promo-copy-url')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(urlPromo);
      showToast('Link beranda GAFFI DIGITAL POS berhasil disalin!', 'success');
    } catch (_) {
      showToast(`Link: ${urlPromo}`, 'info', 4000);
    }
  });

  // Smooth scroll tautan seksi internal + tutup drawer otomatis
  root.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const targetId = (link.getAttribute('href') || '').slice(1);
      const targetEl = targetId ? document.getElementById(targetId) : null;
      if (!targetEl) return;
      e.preventDefault();
      setDrawerOpen(false);
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  // Real-time Sync Engine untuk Beranda Landing Page (CMS, Testimoni, Panduan, Add-On & Jumlah Toko)
  let lastLandingHash = '';
  let lastLandingFetchAt = 0;
  let landingFetchBusy = false;

  const hitungFingerprintLanding = (res) => {
    try {
      return JSON.stringify({
        c: res?.config || null,
        g: res?.guides || [],
        u: res?.customers || [],
        a: res?.addons || [],
        s: res?.stats || {}
      });
    } catch (_) {
      return String(Date.now());
    }
  };

  if (cached) {
    lastLandingHash = hitungFingerprintLanding(cached);
  }

  const segarkanLandingRealtime = async (paksa = false) => {
    if (landingFetchBusy) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const now = Date.now();
    if (!paksa && now - lastLandingFetchAt < 12000) return;
    // Jangan ganggu DOM jika user sedang membuka lightbox atau modal checkout/legal
    if (!paksa && document.querySelector('.overlay:not(.keluar), .promo-lightbox')) return;

    landingFetchBusy = true;
    lastLandingFetchAt = now;
    try {
      const res = await saasCall('landing.publikData', {}, { timeoutMs: 15000 });
      if (!res || typeof res !== 'object') return;
      const nextHash = hitungFingerprintLanding(res);
      const changed = !lastLandingHash || nextHash !== lastLandingHash || !cmsState.addonLoaded;
      cmsState.addonLoaded = true;
      if (!changed) return;

      lastLandingHash = nextHash;
      cmsState.config = gabungConfig(res.config);
      cmsState.guides = Array.isArray(res.guides) ? res.guides : [];
      cmsState.customers = Array.isArray(res.customers) ? res.customers : [];
      cmsState.stats = res.stats || {};
      addonState.items = Array.isArray(res.addons) ? res.addons : [];
      // Bersihkan item keranjang bila ada produk Add-On yang baru dihapus Super Admin
      const validIds = new Set(addonState.items.map((x) => x.id));
      for (const id of Array.from(addonState.cart.keys())) {
        if (!validIds.has(id)) addonState.cart.delete(id);
      }
      simpanCacheLanding(res);

      renderDynamicConfig();
      renderPanduanSection();
      renderCustomersSection();
      renderPromoAddons();
      applySectionVisibility();
    } catch (_) {
      if (!cmsState.addonLoaded) {
        cmsState.addonLoaded = true;
        renderPromoAddons();
      }
    } finally {
      landingFetchBusy = false;
    }
  };

  segarkanLandingRealtime(true);

  // Terima sinyal instan dari tab Panel Super Admin bila admin mengubah/menghapus Add-On atau CMS
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('gaffi_landing_sync');
      ch.addEventListener('message', () => {
        lastLandingHash = '';
        segarkanLandingRealtime(true);
      });
    }
  } catch (_) { }

  // Segarkan diam-diam saat pengunjung kembali ke tab, online kembali, & berkala setiap 45 detik
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      segarkanLandingRealtime(false);
    }
  });
  window.addEventListener('focus', () => segarkanLandingRealtime(false));
  window.addEventListener('online', () => segarkanLandingRealtime(true));
  setInterval(() => {
    if (document.visibilityState === 'visible') {
      segarkanLandingRealtime(false);
    }
  }, 45000);

  // Dukung tautan langsung ?legal=privasi | ?legal=syarat | ?legal=tentang (siap untuk Google Play Store & share WA)
  try {
    const spLegal = new URLSearchParams(window.location.search || '');
    const legalParam = String(spLegal.get('legal') || '').trim().toLowerCase();
    if (legalParam === 'privasi' || legalParam === 'privacy') {
      setTimeout(() => bukaModalLegal('privasi'), 120);
    } else if (legalParam === 'syarat' || legalParam === 'terms') {
      setTimeout(() => bukaModalLegal('syarat'), 120);
    } else if (legalParam === 'tentang' || legalParam === 'about') {
      setTimeout(() => bukaModalLegal('tentang'), 120);
    }
  } catch (_) { }
}

/** Pastikan halaman publik (/) tidak tertahan cache Service Worker lama di browser HP */
function sinkronkanSwPublik() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !window.location.protocol.startsWith('http')) return;
  try {
    let reloaded = false;
    const hadCtrl = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadCtrl && !reloaded) {
        reloaded = true;
        window.location.reload();
      }
    });
    navigator.serviceWorker.getRegistration('/').then((reg) => {
      if (!reg) return;
      if (reg.waiting) {
        reg.waiting.postMessage({ action: 'skipWaiting' });
        return;
      }
      reg.addEventListener('updatefound', () => {
        const sw = reg.installing;
        if (!sw) return;
        sw.addEventListener('statechange', () => {
          if (sw.state === 'installed' && navigator.serviceWorker.controller) {
            sw.postMessage({ action: 'skipWaiting' });
          }
        });
      });
      reg.update().catch(() => { });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          reg.update().catch(() => { });
        }
      });
    }).catch(() => { });
  } catch (_) { }
}

sinkronkanSwPublik();
initPromoPage();
