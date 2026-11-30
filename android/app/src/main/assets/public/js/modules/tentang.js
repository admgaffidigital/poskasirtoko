/**
 * tentang.js — Halaman Tentang Aplikasi, Panduan Lengkap Fitur Toko Bangunan,
 * & Kata Sambutan Hangat dari Pengembang (Novan Restu Utomo — Owner TB. PUTRI UTAMA TEKNIK).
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

const ALASAN_UTAMA = [
  {
    ikon: 'box',
    judul: 'Asli Dirancang untuk Material Bangunan',
    deskripsi: 'Bukan aplikasi kasir kafe atau minimarket yang dipaksakan. Mendukung penjualan desimal (kg, meter, liter), konversi multi-satuan (sak ke kg, dus ke pcs, roll ke meter), multi-varian ukuran/warna, hingga harga grosir otomatis.'
  },
  {
    ikon: 'calculator',
    judul: 'Modal (HPP) & Laba Bersih Selalu Terjaga',
    deskripsi: 'Perhitungan HPP rata-rata bergerak (moving average) yang otomatis memperhitungkan ongkir dan biaya bongkar kulakan, dilengkapi pelindung ketat agar kasir tidak pernah salah jual di bawah harga modal.'
  },
  {
    ikon: 'wallet',
    judul: 'Kas Laci, Piutang Proyek, & Gudang Terkendali',
    deskripsi: 'Wajib Buka & Tutup Shift dengan hitung fisik laci kasir, kirim Z-Report 1-klik ke WhatsApp Owner, kontrol limit kredit & tagih piutang tempo 1-klik, serta pemisahan stok Toko dan Gudang secara akurat.'
  },
  {
    ikon: 'smartphone',
    judul: 'Fleksibel di HP/PC & Data 100% Milik Anda',
    deskripsi: 'Ringan dijalankan di komputer kasir, tablet, maupun HP Android (PWA & APK dengan Auto-Update OTA), tetap bisa transaksi saat internet putus, dan seluruh database tersimpan aman di Google Sheets & Drive pribadi.'
  }
];

const PILAR_FITUR = [
  {
    nomor: '01',
    ikon: 'cashier',
    judul: 'POS Kasir Penjualan & Layanan Proyek',
    ringkas: 'Transaksi cepat untuk pembeli eceran, tukang, hingga borongan proyek besar.',
    poin: [
      'Scan barcode lewat kamera HP maupun scanner fisik USB/Bluetooth, pencarian instan nama/SKU, dan shortcut keyboard (F2–F9).',
      'Qty desimal hingga 3 angka di belakang koma (mis. 2,5 kg paku atau 12,75 m kabel), multi-varian, dan multi-satuan konversi.',
      'Harga grosir aktif otomatis sesuai qty minimum, diskon item/nota dengan batas maksimal kasir, serta proteksi harga jual minimal sama dengan HPP.',
      'Pembayaran lengkap: Tunai, QRIS, Transfer Bank, Tempo (khusus Member dalam batas limit), Saldo Titipan/Deposit, hingga Bayar Kombinasi.',
      'Tahan Transaksi (Hold Cart), buat Penawaran Harga / RAB A5 siap kirim WA, atur Pengiriman / Ambil Sebagian dengan Surat Jalan (tanpa harga) & Faktur Besar A5.',
      'Cetak struk 58mm/80mm via Direct POS USB PC, RawBT Android, Web Bluetooth, Browser PDF, kirim struk WA, dan Antrean Offline otomatis saat sinyal mati.'
    ]
  },
  {
    nomor: '02',
    ikon: 'package',
    judul: 'Katalog Produk, Multi-Lokasi (Toko & Gudang) & Price Tag',
    ringkas: 'Kendali penuh ratusan hingga ribuan item bahan bangunan tanpa selisih stok.',
    poin: [
      'Manajemen produk lengkap dengan foto tersimpan di Google Drive, multi-varian, multi-satuan, serta Quick-Add Kategori & Sub-Kategori langsung di dalam form produk.',
      'Sistem Stok Multi-Lokasi (Toko & Gudang) lengkap dengan penerimaan barang split, Transfer Stok double-entry antar lokasi, dan Kartu Stok terperinci.',
      'Stok Opname per lokasi dengan persetujuan Owner/Admin, serta pencatatan Barang Rusak / Pecah & pelacakan Klaim ke Supplier.',
      'Cetak Price Tag & Label Rak presisi lembar A4 (24/18/8 label per lembar) dengan 3 gaya warna & barcode SVG, Cetak Katalog PDF A4, serta Import/Export Excel Massal.'
    ]
  },
  {
    nomor: '03',
    ikon: 'shoppingBag',
    judul: 'POS Pembelian Kulakan & Asisten Restock PO WhatsApp',
    ringkas: 'Catat barang masuk distributor lebih cepat dan tidak pernah kehabisan barang laris.',
    poin: [
      'Input faktur pembelian multi-satuan dengan diskon distributor, Quick-Add Supplier langsung di faktur, dan pembaruan stok + HPP moving average otomatis.',
      'Alokasi Landed Cost (ongkir ekspedisi & biaya kuli bongkar) otomatis menambah HPP secara proporsional agar perhitungan laba riil selalu jujur.',
      'Asisten Restock otomatis memindai seluruh barang habis & menipis (stok <= stok minimum), menghitung saran jumlah beli + estimasi modal HPP, lalu 1-klik kirim daftar pesanan (PO) ke WhatsApp Supplier.'
    ]
  },
  {
    nomor: '04',
    ikon: 'users',
    judul: 'Pelanggan, Member, Piutang Tempo, Deposit & Loyalitas',
    ringkas: 'Bangun langganan tukang & kontraktor dengan pembukuan piutang yang rapi.',
    poin: [
      'Pendaftaran Pelanggan & Member instan langsung dari layar POS Kasir tanpa membatalkan keranjang belanja.',
      'Kontrol Limit Kredit & Jatuh Tempo otomatis per member, pencatatan cicilan hutang/piutang, serta tombol Tagih Piutang WA 1-klik dengan pesan sopan siap kirim.',
      'Buku Saldo Titipan / Deposit Kontraktor untuk pelanggan proyek yang menitipkan dana belanja di awal, lengkap dengan riwayat mutasi keluar-masuk.',
      'Program Poin Loyalitas & Katalog Tukar Hadiah Member, serta modul Retur Penjualan & Retur Pembelian yang otomatis menyinkronkan stok dan kas.'
    ]
  },
  {
    nomor: '05',
    ikon: 'chart',
    judul: 'Shift Kasir, Biaya Operasional & 9 Tab Laporan Grafik Eksekutif',
    ringkas: 'Pantau kesehatan usaha dan laba bersih riil setiap hari hanya dalam hitungan detik.',
    poin: [
      'Wajib Buka & Tutup Shift (X-Report / Z-Report) dengan hitung uang fisik laci, deteksi selisih otomatis, dan tombol kirim laporan tutup shift 1-klik ke WhatsApp Owner.',
      'Pencatatan Biaya Operasional & Kas Keluar (listrik, bensin, kuli, konsumsi, gaji) dari laci kasir maupun kas utama toko.',
      'Absensi Pegawai (jam masuk/pulang real-time, deteksi terlambat & lembur, rekap kehadiran bulanan semua pegawai) serta Penggajian Harian/Mingguan/Bulanan, Bonus, Potongan/Kasbon, & Cetak Slip Gaji (Thermal, PDF A5, & WhatsApp) yang otomatis tercatat ke Biaya Operasional.',
      'Tutup Buku Bulanan dengan penguncian periode (Period Lock) agar data bulan lalu aman dari perubahan tidak sengaja, lengkap dengan ekspor Evaluasi PDF A4 & Excel Bulanan.',
      '9 Tab Laporan Visual Pure SVG + Analisa Cerdas otomatis: Ringkasan Eksekutif, Penjualan, Pembelian, Arus Kas, Laba Rugi & Margin, Valuasi Aset Stok, Shift Kasir, Pengiriman, dan Tutup Bulanan.'
    ]
  },
  {
    nomor: '06',
    ikon: 'store',
    judul: 'Etalase Katalog Online Publik (/katalog) & Keamanan Cloud',
    ringkas: 'Datangkan pembeli baru dari WhatsApp & Google Maps sambil menjaga rahasia data toko.',
    poin: [
      'Etalase Katalog Online Publik tanpa login (/katalog) lengkap dengan foto, pencarian, kategori, harga ritel & grosir, serta Keranjang Belanja yang langsung mengirim rincian pesanan ke WhatsApp toko.',
      'Keamanan publik berlapis: HPP, jumlah stok pasti, stok gudang/toko, dan data internal tidak pernah dikirim ke halaman katalog publik.',
      'Hak akses 3 peran (Owner, Admin, Kasir) dengan PIN terenkripsi, Backup Database 1-Klik (36 tabel JSON/Excel), Auto-Backup Google Drive, dan Wizard Go-Live (Reset Demo) saat siap mulai pembukuan asli.'
    ]
  }
];

export function renderTentangModule(container) {
  const cfg = store.get('pengaturan') || {};
  const tokoStore = store.get('toko') || {};
  const logoToko = String(tokoStore.logo || cfg.toko_logo_url || './assets/icon-192.png').trim();
  const waDev = normalisasiWa(cfg.toko_hp || tokoStore.hp || DEV_INFO.waFallback);
  const rawOrigin = (typeof window !== 'undefined' && window.location && window.location.origin) ? window.location.origin : '';
  const isOriginPublik = /^https?:\/\//i.test(rawOrigin) && !/^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(rawOrigin);
  const origin = isOriginPublik ? rawOrigin : 'https://admgaffidigital-poskasirtoko.vercel.app';
  const urlTentang = `${origin}/#/tentang`;
  const urlKatalog = `${origin}/katalog`;

  const teksShareApp = [
    `*POS Kasir Toko Bangunan* — Solusi Kasir, Stok Toko/Gudang, HPP, Piutang Proyek, Laporan Grafik, & Katalog Order WA.`,
    `Dirancang langsung oleh *${DEV_INFO.nama}* (Owner *${DEV_INFO.toko}*) khusus untuk membantu para pemilik toko bangunan mengelola usaha jauh lebih mudah, rapi, dan fleksibel.`,
    '',
    `Lihat info lengkap fiturnya di sini:\n${urlTentang}`
  ].join('\n');

  const teksHubungiDev = `Halo Mas ${DEV_INFO.nama} (Owner ${DEV_INFO.toko}), saya pengguna / tertarik dengan aplikasi POS Kasir Toko Bangunan. Salam hangat dan sukses selalu!`;

  container.innerHTML = `
    <div class="stack about-page" style="gap: var(--sp-4); max-width: 1080px; margin: 0 auto;">
      <!-- 1. HERO COPYWRITING UTAMA -->
      <section class="card card-body about-hero">
        <div class="about-hero-top">
          <span class="badge badge-primary" style="display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px; border-radius: var(--radius-full);">
            ${ICONS.sparkles}
            <span>Dibangun Oleh Owner Toko Bangunan, Untuk Owner Toko Bangunan</span>
          </span>
          <span class="badge badge-neutral mono text-xs">Versi v${escapeHtml(CONFIG.VERSION || '1.0.176')}</span>
        </div>

        <h1 class="about-hero-title">
          Kelola Toko Bangunan Jauh Lebih Mudah, Rapi, &amp; Fleksibel — Tanpa Pusing Pembukuan dan Stok Bocor
        </h1>

        <p class="about-hero-lead">
          Mengelola toko bangunan tidak sama dengan toko biasa. Di sini ada barang eceran kiloan dan meteran, konversi sak dan dus, harga kulakan yang berubah, stok terpisah di toko dan gudang, hingga piutang tukang dan proyek. <strong>POS Kasir Toko Bangunan</strong> hadir untuk menyederhanakan semua kerumitan itu dalam satu aplikasi yang ringan, presisi, dan bisa Anda kendalikan dari mana saja.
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
          <button type="button" class="btn btn-secondary btn-sm" id="btn-about-copy-link" style="display: inline-flex; align-items: center; gap: 6px;">
            ${ICONS.copy}
            <span>Salin Link Halaman Ini</span>
          </button>
        </div>
      </section>

      <!-- 2. MENGAPA OWNER TOKO BANGUNAN WAJIB TAHU & MENGGUNAKAN POS INI -->
      <section class="stack" style="gap: var(--sp-2);">
        <div>
          <h2 style="font-size: var(--fs-lg);">Mengapa Para Owner Toko Bangunan Wajib Mengenal POS Kasir Ini?</h2>
          <p class="text-xs text-muted" style="margin-top: 2px;">Dirancang untuk menjawab 4 tantangan terbesar yang setiap hari dihadapi pemilik toko material &amp; teknik.</p>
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

      <!-- 3. PENJELASAN LENGKAP & DETAIL SELURUH FITUR TOKO BANGUNAN -->
      <section class="stack" style="gap: var(--sp-2);">
        <div class="row-between" style="align-items: flex-end; gap: var(--sp-2); flex-wrap: wrap;">
          <div>
            <h2 style="font-size: var(--fs-lg);">Fitur Lengkap &amp; Mendalam untuk Operasional Toko Bangunan</h2>
            <p class="text-xs text-muted" style="margin-top: 2px;">6 pilar terpadu dari meja kasir, gudang, pembelian supplier, piutang proyek, hingga laporan laba bersih riil.</p>
          </div>
          <span class="badge badge-info text-xs">6 Pilar • 36 Tabel Terintegrasi</span>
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

      <!-- 4. SAMBUTAN & SALAM HANGAT PENGEMBANG (OWNER TB. PUTRI UTAMA TEKNIK) -->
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
            Selamat datang dan terima kasih telah menggunakan aplikasi <strong>POS Kasir Toko Bangunan</strong> ini. Sebagai sesama pemilik toko bangunan yang setiap hari berkecimpung langsung mengelola <strong>${escapeHtml(DEV_INFO.toko)}</strong>, saya sangat memahami betapa padat dan menantangnya menjalankan usaha material: mulai dari melayani pembeli yang silih berganti, mengecek harga yang sering naik-turun, mencocokkan stok toko dan gudang, hingga mengawal catatan piutang proyek agar kas usaha tetap sehat.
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

      <!-- 5. RINGKASAN ARSITEKTUR & VERSI -->
      <section class="card card-body text-center" style="background: var(--surface-2); padding: var(--sp-3);">
        <div class="text-xs text-muted">
          <strong>POS Kasir Toko Bangunan</strong> • Versi <strong class="mono">v${escapeHtml(CONFIG.VERSION || '1.0.178')}</strong> • PWA Web, APK Android Hybrid OTA, &amp; Cloud Google Sheets 36 Tabel • Dikembangkan oleh <strong>${escapeHtml(DEV_INFO.nama)} (${escapeHtml(DEV_INFO.toko)})</strong>.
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

  container.querySelector('#btn-about-copy-link')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(urlTentang);
      showToast('Link halaman Tentang Aplikasi berhasil disalin!', 'success');
    } catch (_) {
      showToast(`Tautan: ${urlTentang}`, 'info', 4000);
    }
  });
}
