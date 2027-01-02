/**
 * legal.js — Sumber Kebenaran Tunggal untuk Halaman & Modal:
 *  - Tentang Aplikasi (About)
 *  - Syarat & Ketentuan (Terms & Conditions)
 *  - Kebijakan Privasi (Privacy Policy)
 * Digunakan seragam di dalam Aplikasi (#/tentang), Layar Login/Daftar, & Landing Page (www.gaffidigitalpos.com).
 */

import { CONFIG } from '../config.js';
import { ICONS, showModal } from './ui.js';
import { escapeHtml } from './format.js';
import { bukaTautanEksternal } from './native.js';

export const LEGAL_INFO = {
  appName: CONFIG.APP_NAME || 'GAFFI DIGITAL POS',
  version: CONFIG.VERSION || '2.4.37',
  websiteUrl: CONFIG.LIVE_APP_URL || 'https://www.gaffidigitalpos.com',
  websiteDomain: CONFIG.WEBSITE_DOMAIN || 'www.gaffidigitalpos.com',
  companyName: CONFIG.COMPANY_NAME || 'PUTRI UTAMA TEKNIK',
  founderName: CONFIG.FOUNDER_NAME || 'Novan Restu Utomo',
  founderRole: CONFIG.FOUNDER_ROLE || 'CEO / Founder Aplikasi GAFFI DIGITAL POS',
  officeAddress: CONFIG.OFFICE_ADDRESS || 'Jl. Pakem RT 005 RW 003, Ds. Banyuanyar, Kec. Gurah, Kab. Kediri, Jawa Timur, Indonesia',
  supportWa: String(CONFIG.SUPPORT_WA || '6285733242474').replace(/\D/g, ''),
  supportWaDisplay: '+62 857-3324-2474',
  effectiveDate: '1 Januari 2027',
  segmenUsaha: [
    { nama: 'Toko Bahan Bangunan', fokus: true, ket: 'Fokus utama: material proyek, semen, pasir, besi, cat multi-varian, jual desimal kiloan/meteran, stok toko & gudang, serta piutang proyek.' },
    { nama: 'Toko Alat Listrik', fokus: false, ket: 'Kabel meteran/roll, saklar, MCB, lampu aneka watt & warna, harga grosir instalatir dan eceran.' },
    { nama: 'Pertokoan Perkakas & Permesinan', fokus: false, ket: 'Alat teknik, sparepart mesin, perkakas tukang, SKU/barcode presisi & kartu stok keluar-masuk.' },
    { nama: 'Toko Gerabah', fokus: false, ket: 'Pecah belah & perlengkapan rumah tangga dengan multi-satuan (pcs/lusin/dus) dan foto per varian.' },
    { nama: 'Toko Grosir', fokus: false, ket: 'Harga bertingkat otomatis berdasarkan minimal beli, multi-satuan konversi, dan faktur A5/A4.' },
    { nama: 'Toko Eceran / Ritel', fokus: false, ket: 'Transaksi kasir cepat, barcode scanner, cetak struk thermal 58/80mm, dan laporan laba rugi otomatis.' }
  ]
};

export function renderKontenTentangHtml() {
  const webHref = `${LEGAL_INFO.websiteUrl.replace(/\/+$/, '')}/?view=web`;
  const waHref = `https://wa.me/${LEGAL_INFO.supportWa}?text=${encodeURIComponent(`Halo Tim ${LEGAL_INFO.appName}, saya ingin bertanya mengenai aplikasi.`)}`;
  return `
    <div class="legal-doc stack" style="gap: var(--sp-4);">
      <div class="card card-body legal-hero-card">
        <div class="legal-hero-head">
          <div class="legal-app-logo">
            <img src="/assets/logo-perusahaan-192.png" alt="${escapeHtml(LEGAL_INFO.appName)} — ${escapeHtml(LEGAL_INFO.companyName)}">
          </div>
          <div class="grow" style="min-width: 0;">
            <div class="row" style="gap: 8px; flex-wrap: wrap; align-items: center;">
              <h3 style="margin: 0; font-size: var(--fs-xl);">${escapeHtml(LEGAL_INFO.appName)}</h3>
              <span class="badge badge-primary mono">v${escapeHtml(LEGAL_INFO.version)}</span>
              <span class="badge badge-success badge-dot">Cloud PostgreSQL</span>
            </div>
            <p class="text-sm text-muted" style="margin: 4px 0 0;">
              Aplikasi Kasir (POS), Manajemen Stok Toko &amp; Gudang, Pembukuan HPP, Piutang, dan Katalog Online yang dirancang khusus untuk <strong>Toko Bahan Bangunan</strong> serta fleksibel untuk berbagai jenis usaha ritel &amp; grosir.
            </p>
          </div>
        </div>
      </div>

      <div class="card card-body stack" style="gap: var(--sp-3);">
        <div class="legal-section-head">
          <span class="legal-section-icon">${ICONS.store}</span>
          <div>
            <h4 style="margin: 0;">Identitas Pengembang &amp; Kantor Resmi</h4>
            <div class="text-xs text-muted">Informasi legal resmi pengelola layanan ${escapeHtml(LEGAL_INFO.appName)}</div>
          </div>
        </div>
        <div class="legal-info-grid">
          <div class="legal-info-item">
            <span class="legal-info-label">Nama Aplikasi</span>
            <strong class="legal-info-value">${escapeHtml(LEGAL_INFO.appName)}</strong>
          </div>
          <div class="legal-info-item">
            <span class="legal-info-label">CEO / Founder</span>
            <strong class="legal-info-value">${escapeHtml(LEGAL_INFO.founderName)}</strong>
            <span class="text-xs text-muted">${escapeHtml(LEGAL_INFO.founderRole)}</span>
          </div>
          <div class="legal-info-item">
            <span class="legal-info-label">Kantor / Pengelola Resmi</span>
            <strong class="legal-info-value">${escapeHtml(LEGAL_INFO.companyName)}</strong>
          </div>
          <div class="legal-info-item">
            <span class="legal-info-label">Website Resmi</span>
            <a href="${escapeHtml(webHref)}" target="_blank" rel="noopener" class="legal-info-link mono" data-ext-url="${escapeHtml(webHref)}">${escapeHtml(LEGAL_INFO.websiteDomain)}</a>
          </div>
          <div class="legal-info-item legal-info-full">
            <span class="legal-info-label">Alamat Kantor Resmi</span>
            <strong class="legal-info-value">${escapeHtml(LEGAL_INFO.officeAddress)}</strong>
          </div>
          <div class="legal-info-item legal-info-full">
            <span class="legal-info-label">Layanan Bantuan &amp; WhatsApp Resmi</span>
            <div class="row" style="gap: var(--sp-2); flex-wrap: wrap; align-items: center; margin-top: 2px;">
              <strong class="mono">${escapeHtml(LEGAL_INFO.supportWaDisplay)}</strong>
              <a href="${waHref}" target="_blank" rel="noopener" class="btn btn-secondary btn-xs" data-ext-url="${escapeHtml(waHref)}" style="text-decoration: none;">
                ${ICONS.messageCircle}
                <span>Hubungi Support WA</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      <div class="card card-body stack" style="gap: var(--sp-3);">
        <div class="legal-section-head">
          <span class="legal-section-icon">${ICONS.grid}</span>
          <div>
            <h4 style="margin: 0;">Fokus Utama &amp; Bidang Usaha yang Didukung</h4>
            <div class="text-xs text-muted">Dibangun dari operasional nyata toko bahan bangunan dan siap dipakai untuk berbagai jenis pertokoan</div>
          </div>
        </div>
        <div class="legal-segment-grid">
          ${LEGAL_INFO.segmenUsaha.map((s) => `
            <div class="legal-segment-card ${s.fokus ? 'is-primary' : ''}">
              <div class="row-between" style="gap: 6px; align-items: center;">
                <strong class="text-sm">${escapeHtml(s.nama)}</strong>
                ${s.fokus ? '<span class="badge badge-primary text-2xs">Fokus Utama</span>' : '<span class="badge badge-neutral text-2xs">Cocok</span>'}
              </div>
              <p class="text-xs text-muted" style="margin: 4px 0 0; line-height: 1.45;">${escapeHtml(s.ket)}</p>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card card-body stack" style="gap: var(--sp-2);">
        <div class="legal-section-head">
          <span class="legal-section-icon">${ICONS.database}</span>
          <div>
            <h4 style="margin: 0;">Teknologi &amp; Keandalan Sistem</h4>
            <div class="text-xs text-muted">Arsitektur cloud modern untuk operasional kasir harian tanpa hambatan</div>
          </div>
        </div>
        <ul class="legal-list">
          <li><strong>Multi-Tenant Cloud PostgreSQL:</strong> Setiap Kode Toko terisolasi rapi di server cloud berkecepatan tinggi dengan enkripsi HTTPS/TLS.</li>
          <li><strong>Mode Offline &amp; Turbo Cache IndexedDB:</strong> Katalog terbuka instan dan transaksi tetap dapat diproses serta dicetak meski koneksi internet sedang terganggu.</li>
          <li><strong>Multi-Perangkat &amp; Multi-Peran:</strong> Berjalan di komputer kasir (Web/PWA), tablet, hingga APK Android dengan peran Owner, Admin, dan Kasir.</li>
          <li><strong>Cetak Presisi &amp; Tanpa Watermark:</strong> Mendukung printer thermal 58mm/80mm (Bluetooth RawBT, USB Direct, WebBluetooth) serta faktur A5/A4 bersih atas nama &amp; logo usaha Anda.</li>
        </ul>
      </div>
    </div>
  `;
}

export function renderKontenSyaratHtml() {
  return `
    <div class="legal-doc stack" style="gap: var(--sp-3);">
      <div class="card card-body legal-banner">
        <div class="row-between" style="gap: var(--sp-2); flex-wrap: wrap;">
          <div>
            <h3 style="margin: 0;">Syarat &amp; Ketentuan Penggunaan</h3>
            <div class="text-xs text-muted" style="margin-top: 2px;">${escapeHtml(LEGAL_INFO.appName)} • ${escapeHtml(LEGAL_INFO.companyName)} (${escapeHtml(LEGAL_INFO.websiteDomain)})</div>
          </div>
          <span class="badge badge-neutral text-xs">Berlaku sejak ${escapeHtml(LEGAL_INFO.effectiveDate)}</span>
        </div>
      </div>

      <div class="card card-body legal-prose stack" style="gap: var(--sp-3);">
        <section class="legal-section">
          <h4>1. Penerimaan Ketentuan</h4>
          <p>Dengan mendaftar, mengakses, memasang, atau menggunakan layanan aplikasi web maupun Android <strong>${escapeHtml(LEGAL_INFO.appName)}</strong> melalui <strong>${escapeHtml(LEGAL_INFO.websiteDomain)}</strong> yang dikembangkan dan dioperasikan oleh <strong>${escapeHtml(LEGAL_INFO.companyName)}</strong> (Founder/CEO: ${escapeHtml(LEGAL_INFO.founderName)}), Anda menyatakan telah membaca, memahami, dan menyetujui seluruh Syarat &amp; Ketentuan ini.</p>
        </section>

        <section class="legal-section">
          <h4>2. Pendaftaran Akun, Kode Toko, &amp; Keamanan</h4>
          <ul class="legal-list">
            <li>Setiap usaha yang mendaftar memperoleh satu <strong>Kode Toko unik</strong> sebagai identitas ruang kerja terisolasi.</li>
            <li>Pemilik Toko (Owner) bertanggung jawab penuh atas kerahasiaan Kode Toko, username, PIN 6 digit, serta pengelolaan hak akses akun Admin dan Kasir di tokonya.</li>
            <li>Segala transaksi, perubahan stok, atau pencatatan keuangan yang dilakukan melalui akun yang sah dianggap dilakukan oleh pihak toko yang bersangkutan.</li>
          </ul>
        </section>

        <section class="legal-section">
          <h4>3. Paket Layanan, Harga, &amp; Masa Aktif</h4>
          <ul class="legal-list">
            <li><strong>Paket Basic (Gratis Selamanya — Rp 0):</strong> Mencakup hingga 150 produk aktif, 1 akun Owner, transaksi kasir harian, riwayat 30 hari terakhir, dan cetak struk thermal.</li>
            <li><strong>Trial Bisnis Pro 3 Bulan (90 Hari):</strong> Tersedia gratis melalui kode promo kunjungan tim sales resmi untuk mencoba seluruh fitur Bisnis Pro tanpa batas.</li>
            <li><strong>Paket Bisnis Pro / Toko Prioritas:</strong> Membuka seluruh fitur lengkap (produk &amp; kasir tanpa batas, multi-varian + foto cloud, multi-satuan, stok toko &amp; gudang, piutang/hutang, SDM/gaji, Katalog Online, dan faktur tanpa watermark identitas toko sendiri) dengan tarif promo <strong>Rp 99.000/bulan</strong> (harga normal Rp 150.000/bulan) atau sesuai tarif promo resmi yang berlaku saat aktivasi/perpanjangan.</li>
            <li><strong>Downgrade Aman Tanpa Hapus Data:</strong> Apabila masa aktif Bisnis Pro atau Trial 3 Bulan berakhir dan belum diperpanjang, akun otomatis kembali ke Paket Basic tanpa menghapus data produk, pelanggan, maupun transaksi yang sudah tersimpan.</li>
          </ul>
        </section>

        <section class="legal-section">
          <h4>4. Kebijakan Akun Tidak Aktif</h4>
          <p>Untuk menjaga performa server dan kebersihan ekosistem cloud, toko yang tidak memiliki aktivitas sama sekali selama minimal <strong>30 hari berturut-turut</strong> dapat dinonaktifkan sementara secara berkala. Data toko tetap tersimpan aman dan Pemilik Toko dapat menghubungi tim dukungan resmi untuk aktivasi kembali.</p>
        </section>

        <section class="legal-section">
          <h4>5. Kepemilikan Data &amp; Konten Toko</h4>
          <ul class="legal-list">
            <li>Seluruh data barang, harga, foto produk, logo toko, data pelanggan, supplier, dan catatan transaksi adalah <strong>100% milik Pemilik Toko</strong>.</li>
            <li>Pengguna menjamin bahwa foto produk, logo usaha, dan informasi yang diunggah ke aplikasi maupun Katalog Online tidak melanggar hukum atau hak kekayaan intelektual pihak lain.</li>
            <li>Pemilik Toko dapat mengekspor salinan data secara mandiri kapan saja melalui fitur <strong>Backup Data</strong> di menu Pengaturan.</li>
          </ul>
        </section>

        <section class="legal-section">
          <h4>6. Pemesanan Add-On &amp; Perangkat Kasir</h4>
          <p>Pemesanan perlengkapan kasir (kertas struk thermal, printer Bluetooth/USB, barcode scanner, laci uang, maupun paket tablet) melalui fitur Add-On diproses sesuai konfirmasi pembayaran, ketersediaan stok, dan ketentuan garansi masing-masing produk yang diinformasikan oleh tim <strong>${escapeHtml(LEGAL_INFO.companyName)}</strong>.</p>
        </section>

        <section class="legal-section">
          <h4>7. Penggunaan yang Dilarang</h4>
          <p>Pengguna dilarang menyalahgunakan aplikasi untuk aktivitas ilegal, mencoba mengakses data milik Kode Toko lain, melakukan rekayasa balik (reverse engineering) secara tidak sah, atau mengganggu kestabilan server dan API layanan.</p>
        </section>

        <section class="legal-section">
          <h4>8. Batasan Tanggung Jawab &amp; Perubahan Layanan</h4>
          <p>Kami berupaya menjaga ketersediaan sistem cloud secara optimal dan menyediakan mode offline untuk kelangsungan operasional kasir. Namun, pengelola tidak bertanggung jawab atas kerugian tidak langsung akibat kesalahan input pengguna, kerusakan perangkat pribadi, atau gangguan jaringan internet di lokasi toko. Ketentuan ini dapat diperbarui sewaktu-waktu dan versi terbaru akan selalu ditampilkan di dalam aplikasi serta situs resmi.</p>
        </section>

        <section class="legal-section">
          <h4>9. Hukum yang Berlaku &amp; Kontak Resmi</h4>
          <p>Syarat &amp; Ketentuan ini tunduk pada hukum Negara Kesatuan Republik Indonesia. Untuk pertanyaan, aktivasi, atau pengaduan layanan, hubungi kantor resmi kami:</p>
          <div class="legal-contact-box">
            <div><strong>${escapeHtml(LEGAL_INFO.companyName)}</strong> — Pengelola ${escapeHtml(LEGAL_INFO.appName)}</div>
            <div>${escapeHtml(LEGAL_INFO.officeAddress)}</div>
            <div>Website: <span class="mono">${escapeHtml(LEGAL_INFO.websiteDomain)}</span> • WhatsApp: <span class="mono">${escapeHtml(LEGAL_INFO.supportWaDisplay)}</span></div>
          </div>
        </section>
      </div>
    </div>
  `;
}

export function renderKontenPrivasiHtml() {
  return `
    <div class="legal-doc stack" style="gap: var(--sp-3);">
      <div class="card card-body legal-banner">
        <div class="row-between" style="gap: var(--sp-2); flex-wrap: wrap;">
          <div>
            <h3 style="margin: 0;">Kebijakan Privasi (Privacy Policy)</h3>
            <div class="text-xs text-muted" style="margin-top: 2px;">Perlindungan Data Usaha &amp; Pengguna ${escapeHtml(LEGAL_INFO.appName)}</div>
          </div>
          <span class="badge badge-success text-xs">Terakhir diperbarui ${escapeHtml(LEGAL_INFO.effectiveDate)}</span>
        </div>
      </div>

      <div class="card card-body legal-prose stack" style="gap: var(--sp-3);">
        <section class="legal-section">
          <h4>1. Komitmen Privasi &amp; Pengendali Data</h4>
          <p><strong>${escapeHtml(LEGAL_INFO.companyName)}</strong> selaku pengelola resmi <strong>${escapeHtml(LEGAL_INFO.appName)}</strong> (${escapeHtml(LEGAL_INFO.websiteDomain)}) menghargai dan melindungi kerahasiaan data usaha Anda. Kebijakan Privasi ini menjelaskan bagaimana kami mengumpulkan, menyimpan, menggunakan, dan melindungi informasi Anda selaras dengan prinsip Perlindungan Data Pribadi di Indonesia.</p>
        </section>

        <section class="legal-section">
          <h4>2. Data yang Kami Kumpulkan</h4>
          <ul class="legal-list">
            <li><strong>Data Identitas Toko &amp; Akun:</strong> Nama toko, nama pemilik, nomor WhatsApp/HP, alamat toko, email (opsional), username, peran akun (Owner/Admin/Kasir), dan kode promo sales (jika ada).</li>
            <li><strong>Data Operasional Usaha:</strong> Daftar produk, varian, harga modal (HPP) &amp; harga jual, stok toko/gudang, transaksi penjualan/pembelian, pelanggan/member, supplier, hutang/piutang, biaya operasional, absensi, kasbon, dan penggajian pegawai yang Anda catat sendiri.</li>
            <li><strong>Media yang Diunggah Sukarela:</strong> Foto produk, foto varian, dan logo toko yang Anda pilih untuk diunggah ke Cloud Storage.</li>
            <li><strong>Data Teknis Keamanan:</strong> Informasi sesi login terenkripsi, waktu aktivitas terakhir, dan log audit internal untuk keamanan pembukuan toko Anda.</li>
          </ul>
        </section>

        <section class="legal-section">
          <h4>3. Tujuan Penggunaan Data</h4>
          <ul class="legal-list">
            <li>Menjalankan seluruh fungsi kasir (POS), sinkronisasi stok &amp; laporan secara real-time antar perangkat di toko Anda.</li>
            <li>Memproses pencetakan struk thermal, faktur, surat jalan, form opname, serta menampilkan Katalog Online publik (khusus produk aktif tanpa pernah membocorkan HPP maupun jumlah stok eksak).</li>
            <li>Menyediakan dukungan teknis, pemeliharaan keamanan sistem, dan informasi pembaruan versi aplikasi.</li>
            <li><strong>Komitmen Kerahasiaan Mutlak:</strong> Kami <strong>TIDAK PERNAH</strong> menjual, menyewakan, atau membagikan data harga modal (HPP), omzet, daftar pelanggan, maupun supplier toko Anda kepada pihak ketiga atau kompetitor mana pun.</li>
          </ul>
        </section>

        <section class="legal-section">
          <h4>4. Keamanan, Enkripsi, &amp; Isolasi Multi-Tenant</h4>
          <ul class="legal-list">
            <li>Seluruh komunikasi antara aplikasi (Web/PWA/APK Android) dan server cloud dienkripsi menggunakan protokol <strong>HTTPS/TLS</strong>.</li>
            <li>PIN 6 digit pengguna tidak pernah disimpan dalam bentuk teks biasa, melainkan di-hash menggunakan <strong>PBKDF2-SHA256</strong> dengan salt kriptografi acak. Token sesi disimpan sebagai hash <strong>SHA-256</strong>.</li>
            <li>Database cloud PostgreSQL dilindungi <strong>Row Level Security (RLS)</strong> dan isolasi ketat berbasis <code>tenant_id</code> per Kode Toko, sehingga satu toko tidak dapat mengakses data toko lain.</li>
            <li>Cache lokal (IndexedDB/LocalStorage) disimpan di perangkat Anda sendiri untuk mendukung kecepatan buka 0ms dan mode offline, serta otomatis dibersihkan saat logout.</li>
          </ul>
        </section>

        <section class="legal-section">
          <h4>5. Izin Perangkat (Web &amp; Aplikasi Android)</h4>
          <ul class="legal-list">
            <li><strong>Kamera:</strong> Hanya digunakan saat Anda memindai barcode barang atau memotret foto produk/varian.</li>
            <li><strong>Bluetooth / USB:</strong> Hanya digunakan saat Anda menghubungkan dan mencetak ke printer struk thermal.</li>
            <li><strong>Penyimpanan / Unduhan:</strong> Hanya digunakan saat Anda memilih foto dari galeri atau menyimpan file ekspor PDF, Excel, dan Backup Data.</li>
          </ul>
        </section>

        <section class="legal-section">
          <h4>6. Hak Pemilik Toko atas Data &amp; Penghapusan</h4>
          <p>Pemilik Toko memiliki kendali penuh untuk meninjau, memperbarui, mencadangkan (Backup), mereset data transaksi (Reset Go-Live), maupun mengajukan penghapusan akun &amp; seluruh data toko secara permanen dengan menghubungi tim resmi kami melalui WhatsApp atau alamat kantor di bawah ini.</p>
        </section>

        <section class="legal-section">
          <h4>7. Kontak Resmi Perlindungan Data</h4>
          <div class="legal-contact-box">
            <div><strong>${escapeHtml(LEGAL_INFO.founderName)}</strong> — ${escapeHtml(LEGAL_INFO.founderRole)}</div>
            <div><strong>${escapeHtml(LEGAL_INFO.companyName)}</strong></div>
            <div>${escapeHtml(LEGAL_INFO.officeAddress)}</div>
            <div>Website: <span class="mono">${escapeHtml(LEGAL_INFO.websiteDomain)}</span> • WhatsApp: <span class="mono">${escapeHtml(LEGAL_INFO.supportWaDisplay)}</span></div>
          </div>
        </section>
      </div>
    </div>
  `;
}

/**
 * Buka modal Full-Page Tentang Aplikasi / Syarat & Ketentuan / Kebijakan Privasi
 * Bisa dipanggil dari Layar Login/Daftar, Landing Page, maupun komponen lain.
 * @param {'tentang'|'syarat'|'privasi'} [tabAwal='tentang']
 */
export function bukaModalLegal(tabAwal = 'tentang') {
  const validTab = ['tentang', 'syarat', 'privasi'].includes(tabAwal) ? tabAwal : 'tentang';
  const titles = {
    tentang: 'Tentang Aplikasi',
    syarat: 'Syarat & Ketentuan',
    privasi: 'Kebijakan Privasi'
  };

  const renderByTab = (tab) => {
    if (tab === 'syarat') return renderKontenSyaratHtml();
    if (tab === 'privasi') return renderKontenPrivasiHtml();
    return renderKontenTentangHtml();
  };

  const bodyHtml = `
    <div class="stack" style="gap: var(--sp-4);">
      <div class="segmented" id="tabs-legal-modal" role="tablist">
        <button type="button" class="btn btn-sm ${validTab === 'tentang' ? 'active' : ''}" data-legal-tab="tentang" role="tab" aria-pressed="${validTab === 'tentang'}">
          ${ICONS.info}
          <span>Tentang Aplikasi</span>
        </button>
        <button type="button" class="btn btn-sm ${validTab === 'syarat' ? 'active' : ''}" data-legal-tab="syarat" role="tab" aria-pressed="${validTab === 'syarat'}">
          ${ICONS.clipboard}
          <span>Syarat &amp; Ketentuan</span>
        </button>
        <button type="button" class="btn btn-sm ${validTab === 'privasi' ? 'active' : ''}" data-legal-tab="privasi" role="tab" aria-pressed="${validTab === 'privasi'}">
          ${ICONS.lock}
          <span>Kebijakan Privasi</span>
        </button>
      </div>
      <div id="legal-modal-content">${renderByTab(validTab)}</div>
    </div>
  `;

  const modal = showModal({
    title: `${titles[validTab]} — ${LEGAL_INFO.appName}`,
    size: 'lg',
    variant: 'fullpage',
    body: bodyHtml,
    footer: `
      <button type="button" class="btn btn-primary btn-batal-modal">Tutup</button>
    `
  });

  const titleEl = modal.el.querySelector('.dialog-title');
  const contentEl = modal.el.querySelector('#legal-modal-content');
  const bodyScrollEl = modal.el.querySelector('.dialog-body');

  const bindExtLinks = () => {
    modal.el.querySelectorAll('[data-ext-url]').forEach((a) => {
      a.addEventListener('click', (e) => {
        const targetUrl = a.getAttribute('data-ext-url');
        if (!targetUrl) return;
        e.preventDefault();
        bukaTautanEksternal(targetUrl);
      });
    });
  };
  bindExtLinks();

  modal.el.querySelectorAll('[data-legal-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-legal-tab') || 'tentang';
      modal.el.querySelectorAll('[data-legal-tab]').forEach((b) => {
        const isAct = b === btn;
        b.classList.toggle('active', isAct);
        b.setAttribute('aria-pressed', String(isAct));
      });
      if (titleEl) titleEl.textContent = `${titles[next] || titles.tentang} — ${LEGAL_INFO.appName}`;
      if (contentEl) {
        contentEl.innerHTML = renderByTab(next);
        bindExtLinks();
      }
      if (bodyScrollEl) bodyScrollEl.scrollTop = 0;
    });
  });

  return modal;
}
