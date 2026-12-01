/**
 * tentang.js — Halaman Tentang Aplikasi, Panduan Lengkap & Detail Seluruh Fitur Toko Bangunan,
 * Matriks Peran, Ekosistem Cetak & Perangkat, serta Kata Sambutan Hangat Pengembang
 * (Novan Restu Utomo — Owner TB. PUTRI UTAMA TEKNIK).
 */

import { CONFIG } from '../config.js';
import { store } from '../state.js';
import { ICONS, showToast } from '../utils/ui.js';
import { escapeHtml } from '../utils/format.js';
import { bukaTautanEksternal } from '../utils/native.js';

const DEV_INFO = {
  nama: 'Novan Restu Utomo',
  jabatan: 'Owner TB. PUTRI UTAMA TEKNIK & Pengembang Sistem POS Kasir',
  toko: 'TB. PUTRI UTAMA TEKNIK',
  alamat: 'Jl. Pakem RT 005 / RW 003, Ds. Banyuanyar, Kec. Gurah, Kab. Kediri',
  waFallback: '085733242474'
};

function normalisasiWa(hp) {
  const d = String(hp || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('62')) return d;
  if (d.startsWith('0')) return '62' + d.slice(1);
  if (d.startsWith('8')) return '62' + d;
  return d;
}

const KPI_RINGKAS = [
  {
    judul: 'Pilar Operasional',
    nilai: '8 Pilar',
    ikon: 'grid',
    ket: 'Kasir, Gudang, Kulakan, Loyalitas, SDM, Laporan, Katalog & Cloud'
  },
  {
    judul: 'Database Cloud',
    nilai: '38 Tabel',
    ikon: 'database',
    ket: 'Google Sheets milik sendiri + Auto-Backup Drive 30 hari'
  },
  {
    judul: 'Jalur Cetak & Kirim',
    nilai: '5 Mode',
    ikon: 'printer',
    ket: 'Direct USB PC, RawBT, Web Bluetooth, PDF A4/A5 & WhatsApp'
  },
  {
    judul: 'Peran & Tema UI',
    nilai: '3 × 7',
    ikon: 'palette',
    ket: '3 Peran PIN (Owner/Admin/Kasir), 3 Mode Tema & 7 Warna Aksen'
  }
];

const ALASAN_UTAMA = [
  {
    ikon: 'box',
    judul: 'Asli Dirancang untuk Material Bangunan',
    deskripsi: 'Bukan aplikasi kasir kafe atau minimarket yang dipaksakan. Mendukung qty desimal (kg, meter, liter), konversi multi-satuan (sak ke kg, dus ke pcs, roll ke meter), multi-varian ukuran/warna, hingga harga grosir otomatis.'
  },
  {
    ikon: 'calculator',
    judul: 'Modal (HPP) & Laba Bersih Selalu Terjaga',
    deskripsi: 'Perhitungan HPP rata-rata bergerak (moving average) yang otomatis membagi ongkir & biaya bongkar kulakan, dilengkapi proteksi agar kasir tidak pernah salah jual di bawah modal serta akuntansi kasbon & gaji bebas double-count.'
  },
  {
    ikon: 'wallet',
    judul: 'Laci Kasir, Piutang Proyek & Gudang Terkendali',
    deskripsi: 'Wajib Buka & Tutup Shift dengan hitung fisik laci kasir, kirim Z-Report 1-klik ke WhatsApp Owner, kontrol limit kredit & tagih piutang tempo 1-klik, serta pemisahan stok Toko & Gudang secara presisi.'
  },
  {
    ikon: 'smartphone',
    judul: 'Fleksibel di HP/PC & Data 100% Milik Anda',
    deskripsi: 'Ringan di komputer kasir, tablet, maupun HP Android (PWA & APK dengan Auto-Update OTA), tetap bisa bertransaksi saat sinyal putus, dan seluruh 38 tabel database tersimpan aman di Google Sheets & Drive pribadi.'
  }
];

const PILAR_FITUR = [
  {
    nomor: '01',
    ikon: 'cashier',
    judul: 'POS Kasir Penjualan, Layanan Proyek & Mode Offline',
    ringkas: 'Transaksi super cepat untuk pembeli eceran, tukang harian, hingga borongan proyek skala besar.',
    poin: [
      'Scan barcode lewat kamera HP maupun scanner fisik USB/Bluetooth, pencarian instan nama/SKU, Command Palette (Ctrl+K), dan shortcut keyboard cepat (F2–F9).',
      'Qty desimal presisi hingga 3 angka di belakang koma (mis. 2,5 kg paku atau 12,75 m kabel), multi-varian ukuran/warna, dan konversi multi-satuan otomatis.',
      'Harga grosir aktif otomatis sesuai qty minimum, diskon item/nota dengan batas maksimal kasir, serta proteksi harga jual minimal sama dengan HPP.',
      'Pembayaran fleksibel: Tunai, QRIS, Transfer Bank, Tempo/Piutang (khusus Member dalam batas limit), Saldo Titipan/Deposit, hingga Bayar Kombinasi.',
      'Tahan Transaksi (Hold Cart), buat Penawaran Harga / RAB A5 siap kirim WA & konversi 1-klik jadi penjualan, serta kelola Pengiriman / Ambil Sebagian dengan Surat Jalan (tanpa harga) & Faktur A5.',
      'Antrean Transaksi Offline otomatis saat internet terputus — nota tetap jalan dan otomatis tersinkron ke server begitu koneksi kembali aktif.'
    ]
  },
  {
    nomor: '02',
    ikon: 'package',
    judul: 'Master Produk, Multi-Lokasi (Toko & Gudang) & Price Tag',
    ringkas: 'Kendali penuh ratusan hingga ribuan item bahan bangunan tanpa kehilangan jejak satu pun barang.',
    poin: [
      'Manajemen katalog lengkap dengan foto produk tersimpan di Google Drive, multi-varian, multi-satuan konversi, dan Quick-Add Kategori / Sub-Kategori langsung di form produk.',
      'Sistem Stok Multi-Lokasi (Toko & Gudang) dengan penerimaan barang split, Transfer Stok double-entry antar lokasi, serta Kartu Stok audit mutasi keluar-masuk yang terperinci.',
      'Stok Opname per lokasi (Toko atau Gudang) dengan alur persetujuan Owner/Admin, serta modul Barang Rusak / Pecah lengkap dengan pelacakan klaim retur ke Supplier.',
      'Cetak Price Tag & Label Rak presisi lembar A4 (24, 18, atau 8 label per lembar) dengan 3 gaya warna & barcode SVG, Cetak Katalog PDF A4, serta Import/Export Excel massal.'
    ]
  },
  {
    nomor: '03',
    ikon: 'shoppingBag',
    judul: 'POS Pembelian Kulakan, HPP Landed Cost & Asisten Restock',
    ringkas: 'Catat faktur distributor lebih cepat, jaga akurasi HPP, dan cegah kehabisan barang laris.',
    poin: [
      'Input faktur pembelian multi-satuan dengan diskon distributor, Quick-Add Supplier langsung di faktur, serta opsi pembayaran Tunai, Transfer, maupun Hutang Jatuh Tempo.',
      'Alokasi Landed Cost (ongkir ekspedisi & biaya kuli bongkar) otomatis terbagi proporsional ke HPP moving average setiap barang agar perhitungan margin selalu jujur.',
      'Asisten Restock otomatis memindai seluruh barang habis & menipis (stok <= stok minimum), menghitung saran qty pesan + estimasi modal HPP, lalu 1-klik kirim PO ke WhatsApp Supplier.',
      'Modul Retur Penjualan & Retur Pembelian terpadu yang menyinkronkan pemulihan stok, pengembalian kas/potong piutang-hutang, dan pembalikan poin secara atomik.'
    ]
  },
  {
    nomor: '04',
    ikon: 'award',
    judul: 'Pelanggan, Piutang Tempo, Deposit & Loyalitas Poin Pro',
    ringkas: 'Bangun langganan setia tukang & kontraktor dengan pembukuan piutang dan sistem poin yang transparan.',
    poin: [
      'Registrasi Pelanggan & Member instan langsung dari layar POS Kasir tanpa membatalkan keranjang belanja, lengkap dengan kode member (MBR) otomatis.',
      'Kontrol Limit Kredit & Jatuh Tempo otomatis per member, buku cicilan hutang/piutang, Saldo Titipan / Deposit Kontraktor beserta log mutasinya, dan tombol Tagih Piutang WA 1-klik.',
      'Sistem Poin Loyalitas 4 Tingkatan (Reguler, Silver, Gold, Platinum) dengan batas total belanja & pengali poin (multiplier) yang dapat disesuaikan langsung oleh Owner di Pengaturan.',
      'Katalog Hadiah Member, formulir tukar poin dengan pencarian live hingga 500 member & validasi real-time, Cetak/Kirim WA Bukti Penukaran, Riwayat Klaim, Pembatalan Penukaran atomik (Owner/Admin), serta Bonus / Koreksi Poin Manual (Owner).'
    ]
  },
  {
    nomor: '05',
    ikon: 'userCheck',
    judul: 'Pegawai, Absensi Harian, Kasbon & Penggajian Otomatis',
    ringkas: 'Kelola kehadiran, pinjaman kasbon, hingga slip gaji karyawan rapi dalam satu tempat tanpa salah hitung.',
    poin: [
      'Data Master Pegawai (jabatan, skema gaji harian/mingguan/bulanan, uang makan/transport, tarif lembur, & jam kerja) khusus dikelola oleh Owner.',
      'Absensi Harian real-time (Masuk/Pulang, deteksi terlambat & lembur otomatis, izin/sakit/alpha) lengkap dengan rekap kehadiran bulanan seluruh karyawan.',
      'Modul Kasbon Pegawai: pencairan bon & cicilan bayar tunai/transfer (Owner/Admin/Kasir), histori pembayaran, pembatalan atomik (Owner/Admin), serta Cetak Bukti Kasbon Thermal & Kirim WhatsApp.',
      'Slip Gaji Otomatis dengan potongan kasbon aktif terintegrasi: saldo bon otomatis terpotong/lunas saat gaji dibayar, masuk Arus Kas & Laba Rugi bebas double-count, serta siap cetak Thermal, PDF A5, & WhatsApp.'
    ]
  },
  {
    nomor: '06',
    ikon: 'chart',
    judul: 'Shift Kasir, Biaya Operasional, Tutup Buku & 9 Tab Laporan',
    ringkas: 'Pantau arus kas, laci kasir, dan laba bersih riil usaha setiap hari hanya dalam hitungan detik.',
    poin: [
      'Wajib Buka & Tutup Shift Kasir (X-Report / Z-Report) dengan hitung uang fisik laci, ringkasan jual/piutang/biaya/kasbon laci, deteksi selisih otomatis, & kirim Z-Report 1-klik ke WhatsApp Owner.',
      'Pencatatan Biaya Operasional & Kas Keluar terstruktur (listrik, bensin, kuli bongkar, konsumsi, sewa, gaji) dari Laci Kasir maupun Kas Utama Toko.',
      'Tutup Buku Harian & Bulanan dilengkapi Penguncian Periode (Period Lock) agar pembukuan bulan lalu terlindungi dari perubahan tidak sengaja, plus ekspor Evaluasi PDF A4 & Excel.',
      '9 Tab Laporan Grafik Pure SVG + Analisa Cerdas otomatis: Ringkasan Eksekutif, Penjualan, Pembelian, Arus Kas, Laba Rugi & Margin, Valuasi Aset Stok, Shift Kasir, Pengiriman, dan Tutup Bulanan.'
    ]
  },
  {
    nomor: '07',
    ikon: 'printer',
    judul: 'Etalase Katalog Online (/katalog) & 5 Jalur Cetak Struk',
    ringkas: 'Mudahkan pembeli cek harga dari WhatsApp/Google Maps dan cetak dokumen tanpa ribet di semua perangkat.',
    poin: [
      'Etalase Katalog Online Publik (/katalog) tanpa login: menampilkan foto, kategori, pencarian, harga ritel & grosir, serta Keranjang Order yang langsung mengirim rincian pesanan ke WhatsApp toko.',
      'Keamanan data publik ketat: HPP, jumlah stok pasti, rincian stok Toko/Gudang, dan data rahasia toko tidak pernah dikirim ke halaman katalog publik.',
      '5 Jalur Cetak & Berbagi: Direct USB PC tanpa dialog (POS USB Bridge), RawBT Android (Bluetooth Classic), Web Bluetooth BLE, Browser/PDF (Thermal 58/80mm, Faktur/RAB/Surat Jalan/Slip Gaji A5, Price Tag & Evaluasi A4), dan Kirim WA.'
    ]
  },
  {
    nomor: '08',
    ikon: 'database',
    judul: 'Keamanan 3 Peran, Cloud 38 Tabel & Android APK Hybrid OTA',
    ringkas: 'Kendali penuh di tangan pemilik toko dengan keamanan berlapis dan pembaruan aplikasi otomatis.',
    poin: [
      'Hak akses ketat 3 peran (Owner, Admin, Kasir) dengan PIN terenkripsi (SHA-256 + salt), proteksi kunci otomatis saat salah PIN berulang, serta Log Audit untuk aksi sensitif.',
      '100% Data Milik Anda di Google Sheets (38 tabel terstruktur) dilengkapi Auto-Backup harian ke Google Drive (simpan 30 salinan), Backup 1-Klik JSON/Excel, Beautifier 38 Sheet, & Wizard Reset Go-Live.',
      'Berjalan mulus sebagai PWA Web & APK Android Hybrid OTA (unduh & update otomatis langsung dari aplikasi) dengan 3 Mode Tema (Terang, Gelap, Hangat) & 7 Warna Aksen.'
    ]
  }
];

const MATRIKS_PERAN = [
  {
    ikon: 'userCheck',
    peran: 'Owner (Pemilik Toko)',
    badge: 'Akses Penuh',
    badgeCls: 'badge-primary',
    tugas: [
      'Akses penuh seluruh 8 pilar, HPP & Laba Rugi, laporan eksekutif 9 tab, dan seluruh pengaturan toko.',
      'Mengelola akun pengguna (Admin/Kasir), level & pengali poin member, bonus/koreksi poin manual, serta master pegawai & slip gaji.',
      'Menjalankan Tutup Buku Bulanan (Period Lock), Void transaksi lama, Backup 1-Klik, dan Reset Data Demo Go-Live.'
    ]
  },
  {
    ikon: 'clipboard',
    peran: 'Admin (Kepala Toko / Gudang)',
    badge: 'Operasional & Stok',
    badgeCls: 'badge-info',
    tugas: [
      'Mengelola produk, kategori, varian, harga, supplier, POS pembelian kulakan, transfer stok gudang, opname, dan barang rusak.',
      'Mengelola pelanggan/member, hadiah poin, pembatalan penukaran hadiah, hutang/piutang, retur, pengiriman, dan RAB.',
      'Melihat laporan operasional harian, mencatat/membatalkan kasbon & biaya, tanpa akses gaji pegawai & pengaturan kritis Owner.'
    ]
  },
  {
    ikon: 'cashier',
    peran: 'Kasir (Meja Layanan)',
    badge: 'Transaksi Harian',
    badgeCls: 'badge-success',
    tugas: [
      'Buka & Tutup Shift Kasir, melayani penjualan POS, tahan keranjang, penawaran RAB, cetak nota/surat jalan, & kirim WA.',
      'Mendaftarkan pelanggan/member baru, memproses penukaran poin hadiah + cetak bukti, serta mencatat cicilan piutang & deposit.',
      'Mencatat biaya harian laci, absensi harian pegawai, & pencairan/bayar kasbon — terlindungi batas diskon maksimal & proteksi HPP.'
    ]
  }
];

const DUKUNGAN_EKOSISTEM = [
  {
    ikon: 'printer',
    judul: 'Thermal 58mm & 80mm',
    ket: 'Struk Penjualan, Bukti Deposit, Bukti Tukar Poin, Bukti Kasbon, Slip Gaji, & Rekap Shift.'
  },
  {
    ikon: 'fileSpreadsheet',
    judul: 'Dokumen A5 & A4 Presisi',
    ket: 'Faktur Besar A5, Surat Jalan (tanpa harga), RAB/Penawaran A5, Slip Gaji A5, Price Tag A4, & Laporan PDF/Excel.'
  },
  {
    ikon: 'bluetooth',
    judul: 'Cetak Tanpa Ribet',
    ket: 'Direct USB PC (POS USB Bridge), RawBT Android (BT Classic), Web Bluetooth BLE, & Print Browser.'
  },
  {
    ikon: 'cloud',
    judul: 'Arsitektur Cloud Ringan',
    ket: 'Frontend PWA Vercel + Backend Modular 11 File Google Apps Script + Database 38 Sheet Google Sheets.'
  }
];

export function renderTentangModule(container) {
  const cfg = store.get('pengaturan') || {};
  const tokoStore = store.get('toko') || {};
  const logoToko = String(tokoStore.logo || cfg.toko_logo_url || './assets/icon-192.png').trim();
  // Tombol Sapa Pengembang / Support WA selalu mengarah ke WA resmi Pengembang (tidak tertukar nomor HP klien)
  const waDev = normalisasiWa(CONFIG.SUPPORT_WA || DEV_INFO.waFallback);
  const rawOrigin = (typeof window !== 'undefined' && window.location && window.location.origin) ? window.location.origin : '';
  const isOriginPublik = /^https?:\/\//i.test(rawOrigin) && !/^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(rawOrigin);
  const origin = isOriginPublik ? rawOrigin : (CONFIG.LIVE_APP_URL || 'https://admgaffidigital-poskasirtoko.vercel.app');
  const urlPromo = `${origin}/promo`;
  const urlKatalog = `${origin}/katalog`;
  const versiAktif = escapeHtml(CONFIG.VERSION || '1.0.201');

  const teksShareApp = [
    `*POS Kasir Toko Bangunan (v${CONFIG.VERSION || '1.0.201'})* — Solusi Lengkap Kasir, Stok Toko/Gudang, HPP Landed Cost, Piutang & Deposit Proyek, Poin Loyalitas Pro, Absensi/Kasbon/Gaji Pegawai, 9 Tab Laporan Grafik, & Katalog Order WA.`,
    `Dirancang langsung oleh *${DEV_INFO.nama}* (Owner *${DEV_INFO.toko}*) khusus untuk membantu pemilik toko bangunan mengelola usaha jauh lebih mudah, rapi, dan fleksibel.`,
    '',
    `Lihat info lengkap fitur & paket langganannya di sini:\n${urlPromo}`
  ].join('\n');

  const teksHubungiDev = `Halo Mas ${DEV_INFO.nama} (Owner ${DEV_INFO.toko}), saya pengguna / tertarik dengan aplikasi POS Kasir Toko Bangunan. Salam hangat dan sukses selalu!`;

  container.innerHTML = `
    <div class="stack about-page" style="gap: var(--sp-4); max-width: 1080px; margin: 0 auto;">
      <!-- 1. HERO COPYWRITING UTAMA -->
      <section class="card card-body about-hero">
        <div class="about-hero-top">
          <span class="badge badge-primary" style="display: inline-flex; align-items: center; gap: 6px;">
            ${ICONS.sparkles}
            <span>Dibangun Oleh Owner Toko Bangunan, Untuk Owner Toko Bangunan</span>
          </span>
          <span class="badge badge-neutral mono text-xs">Versi v${versiAktif}</span>
        </div>

        <h1 class="about-hero-title">
          Kelola Toko Bangunan Jauh Lebih Mudah, Rapi, &amp; Fleksibel — Tanpa Pusing Pembukuan dan Stok Bocor
        </h1>

        <p class="about-hero-lead">
          Mengelola toko bangunan tidak sama dengan toko biasa. Di sini ada barang eceran kiloan dan meteran, konversi sak dan dus, ongkir kulakan yang mengubah modal, stok terpisah di toko dan gudang, piutang tukang dan proyek, poin pelanggan, hingga absensi, kasbon, dan gaji karyawan. <strong>POS Kasir Toko Bangunan</strong> menyatukan semuanya dalam satu sistem yang ringan, presisi, dan bisa Anda pantau dari mana saja.
        </p>

        <div class="row" style="gap: var(--sp-2); flex-wrap: wrap; margin-top: var(--sp-1);">
          <button type="button" class="btn btn-primary btn-sm" id="btn-about-share-wa" style="display: inline-flex; align-items: center; gap: 6px;">
            ${ICONS.messageCircle}
            <span>Bagikan Info Aplikasi ke WA</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-about-open-katalog" style="display: inline-flex; align-items: center; gap: 6px;">
            ${ICONS.store}
            <span>Lihat Etalase Katalog Online</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-about-open-promo" style="display: inline-flex; align-items: center; gap: 6px;">
            ${ICONS.sparkles}
            <span>Buka Halaman Promo (/promo)</span>
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-about-copy-link" style="display: inline-flex; align-items: center; gap: 6px;">
            ${ICONS.copy}
            <span>Salin Link Promo</span>
          </button>
        </div>
      </section>

      <!-- 2. RINGKASAN KAPABILITAS SISTEM (STAT-CARD-PRO) -->
      <section class="about-kpi-grid" aria-label="Ringkasan Kapabilitas Sistem">
        ${KPI_RINGKAS.map((k) => `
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

      <!-- 3. MENGAPA OWNER TOKO BANGUNAN WAJIB TAHU & MENGGUNAKAN POS INI -->
      <section class="stack" style="gap: var(--sp-2);">
        <div>
          <h2 style="font-size: var(--fs-lg);">Mengapa Para Owner Toko Bangunan Memilih POS Kasir Ini?</h2>
          <p class="text-xs text-muted" style="margin-top: 2px;">Dirancang langsung untuk menjawab 4 tantangan terbesar operasional toko material &amp; teknik sehari-hari.</p>
        </div>
        <div class="about-why-grid">
          ${ALASAN_UTAMA.map((item) => `
            <div class="card card-body about-why-card">
              <div class="about-why-icon">${ICONS[item.ikon] || ICONS.checkCircle}</div>
              <div class="fw-bold text-sm" style="color: var(--text);">${escapeHtml(item.judul)}</div>
              <p class="text-xs text-muted" style="line-height: 1.55;">${escapeHtml(item.deskripsi)}</p>
            </div>
          `).join('')}
        </div>
      </section>

      <!-- 4. PENJELASAN LENGKAP & DETAIL SELURUH FITUR (8 PILAR) -->
      <section class="stack" style="gap: var(--sp-2);">
        <div class="row-between" style="align-items: flex-end; gap: var(--sp-2); flex-wrap: wrap;">
          <div>
            <h2 style="font-size: var(--fs-lg);">Fitur Lengkap &amp; Detail untuk Operasional Toko Bangunan</h2>
            <p class="text-xs text-muted" style="margin-top: 2px;">8 pilar terpadu dari meja kasir, gudang, pembelian supplier, loyalitas poin, SDM &amp; kasbon, hingga laporan laba bersih riil.</p>
          </div>
          <span class="badge badge-info text-xs">8 Pilar • 38 Tabel Terintegrasi</span>
        </div>

        <div class="about-features-grid">
          ${PILAR_FITUR.map((pilar) => `
            <article class="card card-body about-feature-card">
              <div class="about-feature-head">
                <div class="about-feature-icon">${ICONS[pilar.ikon] || ICONS.checkCircle}</div>
                <div class="grow" style="min-width: 0;">
                  <div class="text-2xs fw-bold uppercase" style="color: var(--primary); letter-spacing: 0.06em;">Pilar ${escapeHtml(pilar.nomor)}</div>
                  <h3 class="text-md fw-bold" style="margin-top: 2px;">${escapeHtml(pilar.judul)}</h3>
                </div>
              </div>
              <p class="text-xs text-muted" style="margin: var(--sp-2) 0 var(--sp-2); line-height: 1.5;">${escapeHtml(pilar.ringkas)}</p>
              <ul class="about-feature-list">
                ${pilar.poin.map((teks) => `
                  <li>
                    <span class="about-check-dot">${ICONS.check}</span>
                    <span>${escapeHtml(teks)}</span>
                  </li>
                `).join('')}
              </ul>
            </article>
          `).join('')}
        </div>
      </section>

      <!-- 5. PEMBAGIAN TUGAS & HAK AKSES 3 PERAN -->
      <section class="stack" style="gap: var(--sp-2);">
        <div>
          <h2 style="font-size: var(--fs-lg);">Pembagian Tugas &amp; Kendali Hak Akses (RBAC 3 Peran)</h2>
          <p class="text-xs text-muted" style="margin-top: 2px;">Setiap personel bekerja fokus sesuai tanggung jawabnya, sementara rahasia modal (HPP), gaji, dan kunci periode tetap aman.</p>
        </div>
        <div class="about-roles-grid">
          ${MATRIKS_PERAN.map((r) => `
            <article class="card card-body about-role-card">
              <div class="row-between" style="align-items: center; gap: var(--sp-2);">
                <div class="about-why-icon" style="width: 36px; height: 36px;">${ICONS[r.ikon] || ICONS.user}</div>
                <span class="badge ${r.badgeCls} text-2xs">${escapeHtml(r.badge)}</span>
              </div>
              <h3 class="text-sm fw-bold" style="color: var(--text);">${escapeHtml(r.peran)}</h3>
              <ul class="about-feature-list">
                ${r.tugas.map((t) => `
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

      <!-- 6. EKOSISTEM CETAK, PERANGKAT & ARSITEKTUR CLOUD -->
      <section class="stack" style="gap: var(--sp-2);">
        <div>
          <h2 style="font-size: var(--fs-lg);">Ekosistem Cetak, Dokumen &amp; Infrastruktur Cloud</h2>
          <p class="text-xs text-muted" style="margin-top: 2px;">Mendukung beragam printer kasir, format faktur A5/A4, hingga sinkronisasi real-time di HP dan komputer toko.</p>
        </div>
        <div class="about-why-grid">
          ${DUKUNGAN_EKOSISTEM.map((d) => `
            <div class="card card-body about-why-card">
              <div class="about-why-icon">${ICONS[d.ikon] || ICONS.info}</div>
              <div class="fw-bold text-sm" style="color: var(--text);">${escapeHtml(d.judul)}</div>
              <p class="text-xs text-muted" style="line-height: 1.55;">${escapeHtml(d.ket)}</p>
            </div>
          `).join('')}
        </div>
      </section>

      <!-- 7. SAMBUTAN & SALAM HANGAT PENGEMBANG (OWNER TB. PUTRI UTAMA TEKNIK) -->
      <section class="card card-body about-founder-card">
        <div class="about-founder-head">
          <div class="about-founder-avatar ${logoToko ? 'has-img' : ''}">
            ${logoToko
      ? `<img src="${escapeHtml(logoToko)}" alt="${escapeHtml(DEV_INFO.toko)}">`
      : ICONS.store}
          </div>
          <div class="grow" style="min-width: 0;">
            <span class="badge badge-primary text-2xs" style="margin-bottom: 4px;">Sambutan &amp; Salam Hangat Pengembang</span>
            <h2 style="font-size: var(--fs-lg); line-height: 1.25;">${escapeHtml(DEV_INFO.nama)}</h2>
            <div class="text-xs fw-semibold" style="color: var(--primary); margin-top: 2px;">${escapeHtml(DEV_INFO.jabatan)}</div>
            <div class="text-xs text-muted" style="margin-top: 2px;">${escapeHtml(DEV_INFO.alamat)}</div>
          </div>
        </div>

        <div class="about-founder-message">
          <p>
            <strong>Assalamu'alaikum warahmatullahi wabarakatuh, salam sejahtera, dan salam hangat untuk seluruh rekan pengguna POS Kasir Toko Bangunan.</strong>
          </p>
          <p>
            Selamat datang dan terima kasih telah menggunakan aplikasi <strong>POS Kasir Toko Bangunan</strong> ini. Sebagai sesama pemilik toko bangunan yang setiap hari berkecimpung langsung mengelola <strong>${escapeHtml(DEV_INFO.toko)}</strong>, saya sangat memahami betapa padat dan menantangnya menjalankan usaha material: mulai dari melayani pembeli yang silih berganti, mengecek harga yang sering naik-turun, mencocokkan stok toko dan gudang, hingga mengawal catatan piutang proyek, kasbon, dan gaji pegawai agar kas usaha tetap sehat.
          </p>
          <p>
            Aplikasi ini saya kembangkan berangkat dari keresahan dan pengalaman nyata di lapangan — dengan satu niat tulus agar para pemilik toko bangunan, admin, dan kasir memiliki alat bantu kerja yang benar-benar <em>nyambung</em> dengan dunia bahan bangunan, mudah dipelajari siapa saja, fleksibel diakses dari HP maupun komputer, serta membuat pembukuan toko jauh lebih rapi dan menenangkan hati.
          </p>
          <p>
            Semoga kehadiran sistem POS Kasir ini dapat meringankan pekerjaan harian Anda, menjaga ketertiban stok dan keuangan, serta membawa keberkahan, kelancaran, dan kemajuan yang makin besar bagi usaha toko bangunan Anda. Terima kasih atas kepercayaan Anda — mari bertumbuh dan sukses bersama!
          </p>
        </div>

        <div class="about-founder-foot">
          <div>
            <div class="text-xs text-muted">Salam hangat penuh hormat,</div>
            <div class="fw-bold text-md" style="color: var(--text); margin-top: 2px;">${escapeHtml(DEV_INFO.nama)}</div>
            <div class="text-xs text-muted">Owner ${escapeHtml(DEV_INFO.toko)}</div>
          </div>
          ${waDev ? `
            <button type="button" class="btn btn-primary btn-sm" id="btn-about-contact-dev" style="display: inline-flex; align-items: center; gap: 6px;">
              ${ICONS.messageCircle}
              <span>Sapa Pengembang via WhatsApp</span>
            </button>
          ` : ''}
        </div>
      </section>

      <!-- 8. RINGKASAN ARSITEKTUR & VERSI -->
      <section class="card card-body text-center" style="background: var(--surface-2); padding: var(--sp-3);">
        <div class="text-xs text-muted">
          <strong>POS Kasir Toko Bangunan</strong> • Versi <strong class="mono">v${versiAktif}</strong> • PWA Web, APK Android Hybrid OTA, Backend Modular 11 File GAS, &amp; Cloud Google Sheets 38 Tabel • Dikembangkan oleh <strong>${escapeHtml(DEV_INFO.nama)} (${escapeHtml(DEV_INFO.toko)})</strong>.
        </div>
      </section>
    </div>
  `;

  container.querySelector('#btn-about-share-wa')?.addEventListener('click', () => {
    bukaTautanEksternal(`https://wa.me/?text=${encodeURIComponent(teksShareApp)}`);
  });

  container.querySelector('#btn-about-open-katalog')?.addEventListener('click', () => {
    bukaTautanEksternal(urlKatalog);
  });

  container.querySelector('#btn-about-contact-dev')?.addEventListener('click', () => {
    if (!waDev) return;
    bukaTautanEksternal(`https://wa.me/${waDev}?text=${encodeURIComponent(teksHubungiDev)}`);
  });

  container.querySelector('#btn-about-open-promo')?.addEventListener('click', () => {
    bukaTautanEksternal(urlPromo);
  });

  container.querySelector('#btn-about-copy-link')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(urlPromo);
      showToast('Link halaman Promo (/promo) berhasil disalin!', 'success');
    } catch (_) {
      showToast(`Tautan: ${urlPromo}`, 'info', 4000);
    }
  });
}
