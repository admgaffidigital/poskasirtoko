/**
 * pengaturan.js — Modul Pengaturan Umum Toko (Khusus Owner)
 * Profil toko, ukuran printer thermal 58/80mm, pajak PPN, pembulatan, dan aturan poin
 */

import { apiCall, invalidateApiCache } from '../api.js';
import { CONFIG, getTenantStorage } from '../config.js';
import { store } from '../state.js';
import { ICONS, showToast, showModal, bukaModalTemaWarna, THEME_MODES, ACCENT_PALETTES, FONT_FAMILIES } from '../utils/ui.js';
import { syncStatusBarWithTheme, unduhFilePintar } from '../utils/native.js';
import { eksporWorkbookXlsx } from '../utils/excel.js';
import { $, renderSkeleton } from '../utils/dom.js';
import { escapeHtml, formatInputRupiah, parseRupiah } from '../utils/format.js';
import { tampilkanModalKoneksiPrinter, bukaAplikasiRawBT, cetakUjiStruk, simpanKalibrasiThermal } from '../utils/printer.js';
import { jumlahAntreanOffline, bukaModalAntreanOffline, kosongkanAntreanOffline } from '../utils/offline-queue.js';

function unduhBlobFile(namaFile, konten, mime) {
  unduhFilePintar(namaFile, konten, mime);
}

/**
 * Kompres & ubah ukuran logo toko ke maks 220x220px agar tajam di Sidebar/Login/Faktur A5/PDF
 * sekaligus ringan (< 35 KB Data URI) agar tersimpan instan di Google Sheets & tampil 0ms saat offline.
 */
function kompresLogoToko(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type || !file.type.startsWith('image/')) {
      reject(new Error('Pilih file gambar yang valid (PNG, JPG, atau WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar logo.'));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar tidak dapat diproses.'));
      img.onload = () => {
        const maks = 220;
        let w = img.naturalWidth || img.width || maks;
        let h = img.naturalHeight || img.height || maks;
        if (w > maks || h > maks) {
          if (w >= h) {
            h = Math.max(1, Math.round((h * maks) / w));
            w = maks;
          } else {
            w = Math.max(1, Math.round((w * maks) / h));
            h = maks;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        // Prioritaskan PNG transparan bila ringan, fallback WebP -> JPEG agar selalu < 40 KB
        let hasil = canvas.toDataURL('image/png');
        if (hasil.length > 36000) {
          const webp = canvas.toDataURL('image/webp', 0.85);
          if (webp.startsWith('data:image/webp') && webp.length <= 38000) {
            hasil = webp;
          } else {
            const cJpg = document.createElement('canvas');
            cJpg.width = w;
            cJpg.height = h;
            const ctxJ = cJpg.getContext('2d');
            ctxJ.fillStyle = 'white';
            ctxJ.fillRect(0, 0, w, h);
            ctxJ.drawImage(img, 0, 0, w, h);
            hasil = cJpg.toDataURL('image/jpeg', 0.82);
            if (hasil.length > 42000) {
              hasil = cJpg.toDataURL('image/jpeg', 0.65);
            }
          }
        }
        if (hasil.length > 44500) {
          reject(new Error('Logo terlalu kompleks/besar. Gunakan gambar dengan latar lebih sederhana.'));
          return;
        }
        resolve(hasil);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

/** Bangun & unduh Workbook Microsoft Excel Asli Multi-Sheet (.xlsx) rapi dari payload sistem.backup */
function eksporBackupWorkbookXlsx(backupData, namaFile) {
  const sheets = backupData?.sheets || {};
  const namaToko = store.get('pengaturan')?.nama_toko || 'GAFFI DIGITAL POS';
  const daftarTab = [
    'Produk', 'Varian', 'Kategori', 'Pelanggan', 'Supplier',
    'Penjualan', 'Penjualan_Item', 'Pembelian', 'Piutang', 'Hutang',
    'Biaya', 'Shift_Kasir', 'Pengaturan'
  ];

  const sheetSpecs = daftarTab.map((namaTab) => {
    const rawRows = Array.isArray(sheets[namaTab]) ? sheets[namaTab] : [];
    const cols = rawRows.length > 0 ? Object.keys(rawRows[0]) : ['Info'];
    const rows = rawRows.map((r) => cols.map((c) => {
      const v = r[c];
      if (typeof v === 'boolean') return v ? 'YA' : 'TIDAK';
      if (v && typeof v === 'object') return JSON.stringify(v);
      return v ?? '';
    }));
    return {
      name: namaTab,
      title: `BACKUP DATA ${namaTab.toUpperCase()} — ${namaToko}`,
      subtitle: `Total ${rows.length} baris • Arsip Backup Cloud GAFFI DIGITAL POS`,
      columns: cols.map((c) => ({ label: c })),
      rows
    };
  });

  eksporWorkbookXlsx(namaFile, sheetSpecs);
}

export async function renderPengaturanModule(container) {
  const user = store.get('user');
  if (!user || user.role !== 'owner') {
    container.innerHTML = `
      <div class="alert alert-danger">
        ${ICONS.alertTriangle}
        <div>
          <strong>Akses Dibatasi</strong>
          <div>Halaman Pengaturan Umum hanya dapat diakses oleh peran Pemilik Toko (Owner).</div>
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="stack">
      <div class="page-header">
        <div>
          <h2>Pengaturan Umum</h2>
          <p>Konfigurasi profil toko, format nota, printer thermal Bluetooth, dan aturan transaksi</p>
        </div>
        <div>
          <button type="submit" form="form-pengaturan" class="btn btn-primary" id="btn-simpan-pengaturan">
            Simpan Perubahan
          </button>
        </div>
      </div>

      <div class="segmented" id="tabs-pengaturan" role="tablist">
        <button type="button" class="btn btn-sm active" data-cfgtab="profil" role="tab" aria-pressed="true">${ICONS.store} <span>Profil Toko</span></button>
        <button type="button" class="btn btn-sm" data-cfgtab="printer" role="tab" aria-pressed="false">${ICONS.printer} <span>Printer &amp; Struk</span></button>
        <button type="button" class="btn btn-sm" data-cfgtab="kasir" role="tab" aria-pressed="false">${ICONS.calculator} <span>Kasir &amp; Member</span></button>
        <button type="button" class="btn btn-sm" data-cfgtab="data" role="tab" aria-pressed="false">${ICONS.database} <span>Data &amp; Keamanan</span></button>
      </div>

      <div class="card card-body" id="area-form-pengaturan">
        ${renderSkeleton(4)}
      </div>
    </div>
  `;

  await muatPengaturan(container);
}

async function muatPengaturan(container) {
  const area = $('#area-form-pengaturan', container);

  try {
    const res = await apiCall('pengaturan.get', {});
    const cfg = res.pengaturan || {};

    // Sinkronkan ke store lokal
    store.set('pengaturan', cfg);
    store.setToko({
      nama: cfg.toko_nama,
      alamat: cfg.toko_alamat,
      hp: cfg.toko_hp,
      logo: cfg.toko_logo_url || '',
      nota_footer: cfg.nota_footer
    });

    let logoDraft = String(cfg.toko_logo_url || '').trim();

    const temaCloud = cfg.tampilan_tema && cfg.tampilan_tema.updatedAt ? cfg.tampilan_tema : null;
    const labelTemaCloud = temaCloud
      ? `${THEME_MODES.find((m) => m.id === temaCloud.theme)?.nama || temaCloud.theme} • ${ACCENT_PALETTES.find((a) => a.id === temaCloud.accent)?.nama || temaCloud.accent} • ${FONT_FAMILIES.find((f) => f.id === temaCloud.fontFamily)?.nama || temaCloud.fontFamily} (${temaCloud.fontPct || 100}%)`
      : 'Belum disinkronkan (masih lokal perangkat)';

    area.innerHTML = `
      <form id="form-pengaturan" class="stack" novalidate>
        <!-- TAB 1: Profil Toko -->
        <div class="cfg-tab-panel stack" data-cfgpanel="profil">
          <div class="section-title">Profil & Identitas Toko</div>
          <div class="card card-body" style="margin-top: var(--sp-2); background: var(--surface-2); border: 1px solid var(--border); padding: var(--sp-3);">
            <div class="row" style="gap: var(--sp-3); align-items: center; flex-wrap: wrap;">
              <div id="preview-cfg-logo" style="width: 64px; height: 64px; border-radius: var(--radius-lg); background: var(--surface); border: 1.5px solid var(--border); display: grid; place-items: center; overflow: hidden; padding: 6px; flex-shrink: 0; color: var(--primary);">
                ${logoDraft
        ? `<img src="${escapeHtml(logoDraft)}" alt="Logo Toko" style="width: 100%; height: 100%; object-fit: contain; display: block;">`
        : ICONS.store}
              </div>
              <div class="grow" style="min-width: 190px;">
                <div class="fw-bold text-sm">Logo Toko Kustom</div>
                <div class="text-xs text-muted" style="margin-top: 2px;">Tampil otomatis di Layar Login, Sidebar/Header, Faktur Besar A5, Surat Jalan, Penawaran RAB, &amp; Katalog PDF.</div>
                <div class="row" style="gap: var(--sp-2); margin-top: var(--sp-2); flex-wrap: wrap;">
                  <input type="file" id="input-cfg-logo-file" accept="image/png,image/jpeg,image/webp" hidden>
                  <button type="button" class="btn btn-secondary btn-sm" id="btn-cfg-pilih-logo" style="display: inline-flex; align-items: center; gap: 6px;">
                    ${ICONS.upload}
                    <span>Pilih Logo (PNG/JPG)</span>
                  </button>
                  <button type="button" class="btn btn-ghost btn-sm text-danger" id="btn-cfg-hapus-logo" style="${logoDraft ? 'display: inline-flex;' : 'display: none;'} align-items: center; gap: 6px;">
                    ${ICONS.trash}
                    <span>Hapus Logo</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div class="form-grid cols-2" style="margin-top: var(--sp-3);">
            <div class="field">
              <label class="field-label" for="cfg-toko-nama">Nama Toko <span class="wajib">*</span></label>
              <input type="text" class="input" id="cfg-toko-nama" value="${escapeHtml(cfg.toko_nama || '')}" required>
            </div>
            <div class="field">
              <label class="field-label" for="cfg-toko-hp">Nomor HP / WhatsApp Toko</label>
              <input type="text" class="input" id="cfg-toko-hp" value="${escapeHtml(cfg.toko_hp || '')}" placeholder="Cth: 08123456789">
            </div>
          </div>
          <div class="field" style="margin-top: var(--sp-3);">
            <label class="field-label" for="cfg-toko-alamat">Alamat Lengkap Toko</label>
            <textarea class="textarea" id="cfg-toko-alamat" rows="2">${escapeHtml(cfg.toko_alamat || '')}</textarea>
          </div>
          ${CONFIG.SAAS_MODE ? `
            <input type="hidden" id="cfg-gdrive-folder-foto" value="${escapeHtml(cfg.gdrive_folder_foto_id || '')}">
            <div class="card card-body" style="margin-top: var(--sp-3); background: var(--surface-2); border: 1px solid var(--border); padding: var(--sp-3);">
              <div class="row items-center" style="gap: 8px;">
                <span style="color: var(--primary); display: inline-flex;">${ICONS.cloud}</span>
                <div>
                  <div class="fw-semibold text-xs">Penyimpanan Foto Produk Cloud Otomatis</div>
                  <div class="text-2xs text-muted">Foto produk Paket Bisnis Pro otomatis dikompres ke WebP super ringan (~30 KB) &amp; tersimpan terisolasi khusus untuk Kode Toko Anda — tanpa perlu atur Google Drive manual.</div>
                </div>
              </div>
            </div>
          ` : `
            <div class="field" style="margin-top: var(--sp-3);">
              <label class="field-label" for="cfg-gdrive-folder-foto">Folder Foto Produk Google Drive (Link atau ID Folder)</label>
              <input type="text" class="input mono text-xs" id="cfg-gdrive-folder-foto" value="${escapeHtml(cfg.gdrive_folder_foto_id || '')}" placeholder="Contoh: https://drive.google.com/drive/folders/... atau ID folder (kosongkan = default)">
              <span class="field-hint">Opsional (khusus multi-klien): tempel link folder Google Drive milik toko ini agar foto produk tersimpan terpisah per toko.</span>
            </div>
          `}
        </div>

        <!-- TAB 2: Printer & Format Nota -->
        <div class="cfg-tab-panel stack" data-cfgpanel="printer" style="display: none;">
          <div class="section-title">Format Nota & Printer Thermal</div>
          <div class="form-grid cols-2" style="margin-top: var(--sp-2);">
            <div class="field">
              <label class="field-label" for="cfg-printer-ukuran">Lebar Kertas Printer</label>
              <select class="select" id="cfg-printer-ukuran">
                <option value="58" ${cfg.printer_ukuran === '58' ? 'selected' : ''}>58 mm (32 Karakter per Baris)</option>
                <option value="80" ${cfg.printer_ukuran === '80' ? 'selected' : ''}>80 mm (48 Karakter per Baris)</option>
              </select>
              <span class="field-hint">Standar kertas mini printer kasir toko.</span>
            </div>

            <div class="field">
              <label class="field-label" for="cfg-printer-jalur">Jalur Cetak Struk Utama</label>
              <select class="select" id="cfg-printer-jalur">
                <option value="otomatis" ${(!cfg.printer_jalur || cfg.printer_jalur === 'otomatis') ? 'selected' : ''}>Otomatis (RawBT di Android / Direct POS USB di PC)</option>
                <option value="usb_direct" ${cfg.printer_jalur === 'usb_direct' ? 'selected' : ''}>Direct POS USB / ESC-POS (Desktop Windows / WebUSB / Serial)</option>
                <option value="rawbt" ${cfg.printer_jalur === 'rawbt' ? 'selected' : ''}>RawBT Android (Printer Bluetooth Thermal)</option>
                <option value="webbluetooth" ${cfg.printer_jalur === 'webbluetooth' ? 'selected' : ''}>Web Bluetooth Direct (BLE Browser)</option>
                <option value="browser" ${cfg.printer_jalur === 'browser' ? 'selected' : ''}>Cetak / Pratinjau Browser (Semua Perangkat / PDF)</option>
              </select>
              <span class="field-hint">Metode cetak default yang aktif otomatis saat transaksi kasir selesai.</span>
            </div>
          </div>

          <div class="card card-body stack-sm" style="margin-top: var(--sp-3); background: var(--surface-2); border: 1px solid var(--border);">
            <div class="fw-bold text-sm" style="display: flex; align-items: center; gap: 6px;">
              <span style="color: var(--primary);">${ICONS.image}</span>
              <span>Logo Bisnis pada Struk Thermal &amp; Semua Dokumen Cetak</span>
            </div>
            <div class="form-grid cols-2" style="margin-top: 2px;">
              <label class="switch">
                <input type="checkbox" id="cfg-logo-thermal" ${cfg.printer_cetak_logo_thermal !== false ? 'checked' : ''}>
                <span class="switch-track"></span>
                <div>
                  <div class="text-sm fw-semibold">Tampilkan Logo di Struk Thermal</div>
                  <div class="text-xs text-muted">Cetak logo di struk 58/80mm (Browser, Direct USB, Bluetooth &amp; RawBT)</div>
                </div>
              </label>
              <label class="switch">
                <input type="checkbox" id="cfg-logo-dokumen" ${cfg.printer_cetak_logo_dokumen !== false ? 'checked' : ''}>
                <span class="switch-track"></span>
                <div>
                  <div class="text-sm fw-semibold">Tampilkan Logo di Faktur &amp; Katalog A4/A5</div>
                  <div class="text-xs text-muted">Faktur A5, Surat Jalan, Penawaran RAB, Slip Gaji, Katalog PDF, Opname &amp; Evaluasi</div>
                </div>
              </label>
            </div>
            <div class="form-grid cols-2" style="margin-top: 2px;">
              <div class="field">
                <label class="field-label" for="cfg-logo-ukuran">Ukuran Logo pada Struk Thermal</label>
                <select class="select" id="cfg-logo-ukuran">
                  <option value="kecil" ${cfg.printer_logo_ukuran === 'kecil' ? 'selected' : ''}>Kecil (Hemat Kertas)</option>
                  <option value="sedang" ${(!cfg.printer_logo_ukuran || cfg.printer_logo_ukuran === 'sedang') ? 'selected' : ''}>Sedang (Standar)</option>
                  <option value="besar" ${cfg.printer_logo_ukuran === 'besar' ? 'selected' : ''}>Besar (Menonjol)</option>
                </select>
              </div>
              <div class="field">
                <label class="field-label" for="cfg-logo-kontras">Kontras Hitam-Putih Thermal</label>
                <select class="select" id="cfg-logo-kontras">
                  <option value="130" ${Number(cfg.printer_logo_kontras) > 0 && Number(cfg.printer_logo_kontras) <= 140 ? 'selected' : ''}>Halus (Cocok untuk Logo Gelap)</option>
                  <option value="160" ${(!cfg.printer_logo_kontras || (Number(cfg.printer_logo_kontras) > 140 && Number(cfg.printer_logo_kontras) < 180)) ? 'selected' : ''}>Standar (Seimbang)</option>
                  <option value="195" ${Number(cfg.printer_logo_kontras) >= 180 ? 'selected' : ''}>Pekat (Cocok untuk Logo Terang / Tipis)</option>
                </select>
              </div>
            </div>
          </div>

          <div class="card card-body stack-sm" style="margin-top: var(--sp-3); background: var(--surface-2); border: 1.5px solid var(--border);">
            <div class="row-between" style="flex-wrap: wrap; gap: var(--sp-2);">
              <div>
                <div class="fw-bold text-sm" style="display: flex; align-items: center; gap: 6px;">
                  <span style="color: var(--primary);">${ICONS.printer}</span>
                  <span>Koneksi Printer Thermal (Direct POS USB PC &amp; RawBT Android)</span>
                </div>
                <div class="text-xs text-muted" style="margin-top: 2px;">
                  Sambungkan printer thermal 58/80mm langsung lewat Direct ESC/POS USB di PC atau RawBT Bluetooth di Android.
                </div>
              </div>
              <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
                <button type="button" class="btn btn-secondary btn-sm" id="btn-cfg-buka-rawbt" style="display: inline-flex; align-items: center; gap: 6px;">
                  ${ICONS.smartphone}
                  <span>Buka RawBT</span>
                </button>
                <button type="button" class="btn btn-secondary btn-sm" id="btn-cfg-uji-rawbt" style="display: inline-flex; align-items: center; gap: 6px;">
                  ${ICONS.printer}
                  <span>Uji Cetak</span>
                </button>
                <button type="button" class="btn btn-primary btn-sm" id="btn-cfg-panduan-printer" style="display: inline-flex; align-items: center; gap: 6px;">
                  ${ICONS.settings}
                  <span>Panduan Sambungkan</span>
                </button>
              </div>
            </div>
          </div>

          <div class="field" style="margin-top: var(--sp-3);">
            <label class="field-label" for="cfg-nota-footer">Pesan Kaki Nota (Footer)</label>
            <textarea class="textarea" id="cfg-nota-footer" rows="2">${escapeHtml(cfg.nota_footer || '')}</textarea>
            <span class="field-hint">${store.isPro && store.isPro() ? '<strong>Tanpa Watermark 100% Aktif (Bisnis Pro):</strong> Seluruh hasil cetak faktur, dokumen A4/A5, &amp; struk thermal bersih hanya atas nama &amp; logo toko Anda (identitas toko sendiri).' : 'Paket Basic menampilkan keterangan aplikasi di kaki struk. Upgrade ke <strong>Bisnis Pro</strong> agar seluruh faktur &amp; struk <strong>100% Tanpa Watermark</strong> atas nama toko Anda.'}</span>
          </div>
        </div>

        <!-- TAB 3: Aturan Transaksi, Pajak, & Poin Member -->
        <div class="cfg-tab-panel stack" data-cfgpanel="kasir" style="display: none;">
          <div>
            <div class="section-title">Aturan Transaksi, Pajak, &amp; Pembulatan</div>
            <div class="form-grid cols-2" style="margin-top: var(--sp-2);">
              <div class="field">
                <label class="field-label" for="cfg-diskon-kasir">Batas Diskon Maksimal Kasir (%)</label>
                <input type="number" class="input input-num" id="cfg-diskon-kasir" value="${cfg.diskon_maks_kasir_persen ?? 10}" min="0" max="100">
                <span class="field-hint">Diskon di atas persentase ini memerlukan persetujuan Pemilik Toko/Admin.</span>
              </div>
            </div>
          <div class="form-grid cols-2" style="margin-top: var(--sp-2);">
            <div class="card card-body stack-sm">
              <label class="switch">
                <input type="checkbox" id="cfg-pajak-aktif" ${cfg.pajak_aktif ? 'checked' : ''}>
                <span class="switch-track"></span>
                <span class="text-sm fw-semibold">Kenakan Pajak (PPN)</span>
              </label>
              <div class="field" style="margin-top: var(--sp-2);">
                <label class="field-label" for="cfg-pajak-persen">Tarif PPN (%)</label>
                <input type="number" class="input input-num" id="cfg-pajak-persen" value="${cfg.pajak_persen ?? 11}" min="0" max="100">
              </div>
            </div>

            <div class="card card-body stack-sm">
              <label class="switch">
                <input type="checkbox" id="cfg-pembulatan-aktif" ${cfg.pembulatan_aktif ? 'checked' : ''}>
                <span class="switch-track"></span>
                <span class="text-sm fw-semibold">Pembulatan Total Belanja</span>
              </label>
              <span class="field-hint">Membulatkan total belanja ke kelipatan Rp 100 terdekat untuk mempermudah kembalian kasir.</span>
            </div>
          </div>

          <div class="form-grid cols-2" style="margin-top: var(--sp-3);">
            <div class="card card-body">
              <label class="switch">
                <input type="checkbox" id="cfg-stok-minus" ${cfg.stok_minus ? 'checked' : ''}>
                <span class="switch-track"></span>
                <div>
                  <span class="text-sm fw-semibold">Izinkan Transaksi Saat Stok Minus</span>
                  <div class="text-xs text-muted">Secara default kasir dilarang menjual barang jika stok fisik tidak mencukupi untuk mencegah selisih stok.</div>
                </div>
              </label>
            </div>

            <div class="card card-body">
              <label class="switch">
                <input type="checkbox" id="cfg-wajib-buka-shift" ${cfg.wajib_buka_shift !== false ? 'checked' : ''}>
                <span class="switch-track"></span>
                <div>
                  <span class="text-sm fw-semibold">Wajib Buka Shift Sebelum Transaksi POS</span>
                  <div class="text-xs text-muted">Berlaku untuk semua role (Owner, Admin, &amp; Kasir). Transaksi &amp; tutup harian terkontrol penuh, termasuk peringatan shift kemarin belum ditutup.</div>
                </div>
              </label>
            </div>
          </div>
          </div>

          <div class="divider"></div>

          <!-- 4. Loyalitas & Poin Member -->
          <div>
          <div class="section-title">Aturan Poin &amp; Tingkatan Level Member</div>
          <div class="form-grid cols-2" style="margin-top: var(--sp-2);">
            <div class="field">
              <label class="field-label" for="cfg-poin-rupiah">Belanja untuk Mendapat 1 Poin (Rp)</label>
              <div class="input-prefix">
                <span>Rp</span>
                <input type="text" inputmode="numeric" data-rupiah="true" class="input input-num" id="cfg-poin-rupiah" value="${formatInputRupiah(cfg.poin_per_rupiah || 10000)}" autocomplete="off">
              </div>
              <span class="field-hint">Standar: 1 poin tiap kelipatan Rp 10.000 belanja barang lunas (ongkir tidak dihitung poin). Transaksi Piutang/Tempo mendapat poin otomatis saat berstatus <strong>Lunas</strong>.</span>
            </div>
          </div>

          <div class="card card-body stack-sm" style="margin-top: var(--sp-2); background: var(--surface-2);">
            <div class="text-xs fw-bold uppercase text-muted">Tingkatan Level Member &amp; Pengali Poin</div>
            <div class="text-2xs text-muted">Member naik level otomatis sesuai akumulasi total belanja bersih. Pengali poin mempercepat perolehan poin member setia (mis. 1.5x = dapat 50% lebih banyak poin).</div>
            <div class="table-wrap keep-table" style="margin-top: var(--sp-1);">
              <table class="table">
                <thead>
                  <tr>
                    <th>Level</th>
                    <th>Min. Total Belanja (Rp)</th>
                    <th style="width: 130px;">Pengali Poin (×)</th>
                  </tr>
                </thead>
                <tbody id="cfg-level-member-rows">
                  ${(Array.isArray(cfg.level_member) && cfg.level_member.length ? cfg.level_member : [
        { nama: 'Reguler', min_belanja: 0, pengali: 1 },
        { nama: 'Silver', min_belanja: 10000000, pengali: 1.2 },
        { nama: 'Gold', min_belanja: 50000000, pengali: 1.5 },
        { nama: 'Platinum', min_belanja: 100000000, pengali: 2 }
      ]).map((lv, idx) => `
                    <tr class="cfg-lvl-row" data-nama="${escapeHtml(lv.nama || `Level ${idx + 1}`)}">
                      <td class="fw-bold"><span class="badge ${idx === 0 ? 'badge-neutral' : (idx === 1 ? 'badge-info' : (idx === 2 ? 'badge-warning' : 'badge-primary'))} text-xs">${escapeHtml(lv.nama || `Level ${idx + 1}`)}</span></td>
                      <td>
                        <div class="input-prefix">
                          <span>Rp</span>
                          <input type="text" inputmode="numeric" data-rupiah="true" class="input input-sm mono cfg-lvl-min" value="${formatInputRupiah(Number(lv.min_belanja) || 0)}" ${idx === 0 ? 'readonly' : ''} autocomplete="off">
                        </div>
                      </td>
                      <td>
                        <input type="number" class="input input-sm mono cfg-lvl-pengali" value="${Number(lv.pengali) || 1}" min="0.1" max="10" step="0.1">
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
          </div>
        </div>

        <!-- TAB 4: Cadangan Data, Sinkronisasi, & Go-Live -->
        <div class="cfg-tab-panel stack" data-cfgpanel="data" style="display: none;">
          <div>
            <div class="section-title">Cadangan Data (Backup), Ekspor Excel, &amp; Sinkronisasi Cloud</div>
          <div class="form-grid cols-2" style="margin-top: var(--sp-2); align-items: stretch;">
            <div class="card card-body stack-sm" style="background: var(--surface-2); border: 1.5px solid var(--border); justify-content: space-between; gap: var(--sp-3);">
              <div class="stack-sm">
                <div class="fw-bold text-sm" style="display: flex; align-items: center; gap: 6px;">
                  <span style="color: var(--primary);">${ICONS.hardDrive}</span>
                  <span>Backup Lengkap Database (JSON &amp; Excel)</span>
                </div>
                <div class="text-xs text-muted">
                  Unduh arsip cadangan seluruh 38 tabel database (Produk, Penjualan, Pembelian, Piutang, Hutang, Pelanggan, Pegawai, Kasbon, Shift, &amp; Pengaturan). Password/PIN dan token sesi otomatis disensor demi keamanan.
                </div>
              </div>
              <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
                <button type="button" class="btn btn-primary btn-sm" id="btn-cfg-backup-json" style="display: inline-flex; align-items: center; gap: 6px;">
                  ${ICONS.download}
                  <span>Backup JSON Lengkap</span>
                </button>
                <button type="button" class="btn btn-secondary btn-sm" id="btn-cfg-backup-excel" style="display: inline-flex; align-items: center; gap: 6px;">
                  ${ICONS.fileSpreadsheet}
                  <span>Ekspor Excel Multi-Sheet</span>
                </button>
              </div>
            </div>

            <div class="card card-body stack-sm" style="background: var(--surface-2); border: 1.5px solid var(--border); justify-content: space-between; gap: var(--sp-3);">
              <div class="stack-sm">
                <div class="fw-bold text-sm" style="display: flex; align-items: center; gap: 6px;">
                  <span style="color: var(--primary);">${ICONS.cloud}</span>
                  <span>Status Sinkron Cloud &amp; Antrean Offline</span>
                </div>
                <div class="text-xs text-muted">
                  Preset Katalog PDF tersimpan di Cloud: <strong class="mono">${Array.isArray(cfg.katalog_pdf_presets) ? cfg.katalog_pdf_presets.length : 0} preset</strong>.<br>
                  Tema &amp; Tipografi Cloud: <strong id="lbl-cfg-tema-cloud">${escapeHtml(labelTemaCloud)}</strong>.<br>
                  Antrean Transaksi Offline di perangkat ini: <strong class="mono" id="lbl-cfg-offline-count">${jumlahAntreanOffline()} transaksi</strong>.
                </div>
              </div>
              <div class="row" style="gap: var(--sp-2); flex-wrap: wrap;">
                <button type="button" class="btn btn-secondary btn-sm" id="btn-cfg-buka-tema" style="display: inline-flex; align-items: center; gap: 6px;">
                  ${ICONS.palette}
                  <span>Ubah Tema &amp; Warna</span>
                </button>
                <button type="button" class="btn btn-secondary btn-sm" id="btn-cfg-antrean-offline" style="display: inline-flex; align-items: center; gap: 6px;">
                  ${ICONS.refresh}
                  <span>Kelola Antrean Offline</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="divider"></div>

        <!-- 7. Persiapan Go-Live Bisnis Nyata (Reset Data Simulasi / Demo — Khusus Owner) -->
        <div>
          <div class="section-title" style="color: var(--danger);">Persiapan Go-Live Bisnis Nyata (Reset Data Simulasi)</div>
          <div class="card card-body stack-sm" style="margin-top: var(--sp-2); background: var(--surface-2); border: 1.5px solid var(--danger); border-left: 4px solid var(--danger);">
            <div class="row-between" style="flex-wrap: wrap; gap: var(--sp-3); align-items: center;">
              <div style="flex: 1; min-width: 220px;">
                <div class="fw-bold text-sm" style="display: flex; align-items: center; gap: 6px; color: var(--danger);">
                  <span>${ICONS.alertTriangle}</span>
                  <span>Bersihkan Data Simulasi / Mulai Pembukuan Asli dari Nol</span>
                </div>
                <div class="text-xs text-muted" style="margin-top: 4px; line-height: 1.5;">
                  Hapus seluruh transaksi uji coba (penjualan, pembelian, hutang, piutang, retur, shift, tutup buku, &amp; kartu stok) sambil tetap mempertahankan <strong>Master Produk, Kategori, Supplier, Akun, &amp; Logo Toko</strong>. Server otomatis membuat <strong>Backup Google Drive</strong> sebelum reset dijalankan.
                </div>
              </div>
              <button type="button" class="btn btn-danger btn-sm" id="btn-cfg-reset-golive" style="display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0;">
                ${ICONS.rotateCcw}
                <span>Mulai Go-Live / Reset Demo</span>
              </button>
            </div>
          </div>
          </div>
        </div>
      </form>
    `;

    const form = $('#form-pengaturan', container);
    const gantiTabPengaturan = (tabId) => {
      container.querySelectorAll('#tabs-pengaturan button').forEach((b) => {
        const isAct = b.getAttribute('data-cfgtab') === tabId;
        b.classList.toggle('active', isAct);
        b.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      });
      area.querySelectorAll('.cfg-tab-panel').forEach((p) => {
        p.style.display = p.getAttribute('data-cfgpanel') === tabId ? 'flex' : 'none';
      });
    };
    container.querySelectorAll('#tabs-pengaturan button').forEach((b) => {
      b.addEventListener('click', () => gantiTabPengaturan(b.getAttribute('data-cfgtab')));
    });
    const btnSimpan = $('#btn-simpan-pengaturan', container);
    const inputLogoFile = $('#input-cfg-logo-file', container);
    const previewLogoEl = $('#preview-cfg-logo', container);
    const btnPilihLogo = $('#btn-cfg-pilih-logo', container);
    const btnHapusLogo = $('#btn-cfg-hapus-logo', container);

    const segarkanPratinjauLogo = () => {
      if (previewLogoEl) {
        previewLogoEl.innerHTML = logoDraft
          ? `<img src="${escapeHtml(logoDraft)}" alt="Logo Toko" style="width: 100%; height: 100%; object-fit: contain; display: block;">`
          : ICONS.store;
      }
      if (btnHapusLogo) {
        btnHapusLogo.style.display = logoDraft ? 'inline-flex' : 'none';
      }
    };

    btnPilihLogo?.addEventListener('click', () => {
      inputLogoFile?.click();
    });

    inputLogoFile?.addEventListener('change', async () => {
      const file = inputLogoFile.files && inputLogoFile.files[0];
      if (!file) return;
      try {
        logoDraft = await kompresLogoToko(file);
        segarkanPratinjauLogo();
        showToast('Logo berhasil dipilih! Klik "Simpan Perubahan" untuk menerapkan ke seluruh aplikasi & cetak.', 'info', 3500);
      } catch (err) {
        showToast(err.message || 'Gagal memproses gambar logo.', 'error', 4000);
      } finally {
        inputLogoFile.value = '';
      }
    });

    btnHapusLogo?.addEventListener('click', () => {
      logoDraft = '';
      segarkanPratinjauLogo();
      showToast('Logo dihapus dari pratinjau. Klik "Simpan Perubahan" untuk kembali ke ikon standar.', 'info', 3200);
    });

    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const namaTokoVal = ($('#cfg-toko-nama', form)?.value || '').trim();
      if (!namaTokoVal) {
        gantiTabPengaturan('profil');
        $('#cfg-toko-nama', form)?.focus();
        showToast('Nama Toko wajib diisi.', 'warning');
        return;
      }
      btnSimpan.setAttribute('aria-busy', 'true');
      btnSimpan.disabled = true;

      const parsedDiskonKasir = parseFloat($('#cfg-diskon-kasir', form).value);
      const parsedPajakPersen = parseFloat($('#cfg-pajak-persen', form).value);
      const levelMemberList = Array.from(form.querySelectorAll('.cfg-lvl-row')).map((tr) => ({
        nama: tr.getAttribute('data-nama') || 'Reguler',
        min_belanja: Math.max(0, parseRupiah(tr.querySelector('.cfg-lvl-min')?.value || 0)),
        pengali: Math.max(0.1, Math.min(10, Math.round((Number(tr.querySelector('.cfg-lvl-pengali')?.value) || 1) * 100) / 100))
      }));

      const payload = {
        toko_nama: $('#cfg-toko-nama', form).value.trim(),
        toko_hp: $('#cfg-toko-hp', form).value.trim(),
        toko_alamat: $('#cfg-toko-alamat', form).value.trim(),
        gdrive_folder_foto_id: ($('#cfg-gdrive-folder-foto', form)?.value || '').trim(),
        toko_logo_url: logoDraft,
        printer_ukuran: $('#cfg-printer-ukuran', form).value,
        printer_jalur: $('#cfg-printer-jalur', form).value,
        printer_cetak_logo_thermal: Boolean($('#cfg-logo-thermal', form)?.checked),
        printer_cetak_logo_dokumen: Boolean($('#cfg-logo-dokumen', form)?.checked),
        printer_logo_ukuran: $('#cfg-logo-ukuran', form)?.value || 'sedang',
        printer_logo_kontras: parseInt($('#cfg-logo-kontras', form)?.value || '160', 10) || 160,
        diskon_maks_kasir_persen: Number.isFinite(parsedDiskonKasir) ? parsedDiskonKasir : 10,
        nota_footer: $('#cfg-nota-footer', form).value.trim(),
        pajak_aktif: $('#cfg-pajak-aktif', form).checked,
        pajak_persen: Number.isFinite(parsedPajakPersen) ? parsedPajakPersen : 11,
        pembulatan_aktif: $('#cfg-pembulatan-aktif', form).checked,
        stok_minus: $('#cfg-stok-minus', form).checked,
        wajib_buka_shift: $('#cfg-wajib-buka-shift', form).checked,
        poin_per_rupiah: Math.max(100, parseRupiah($('#cfg-poin-rupiah', form).value) || 10000),
        level_member: levelMemberList.length ? levelMemberList : undefined
      };

      try {
        const res = await apiCall('pengaturan.set', payload);
        const cfgBaru = res.pengaturan || payload;
        store.set('pengaturan', cfgBaru);
        simpanKalibrasiThermal({
          cetakLogoThermal: cfgBaru.printer_cetak_logo_thermal !== false,
          cetakLogoDokumen: cfgBaru.printer_cetak_logo_dokumen !== false,
          logoUkuran: cfgBaru.printer_logo_ukuran || 'sedang',
          logoKontras: Number(cfgBaru.printer_logo_kontras) || 160
        });
        const tokoBaru = {
          nama: cfgBaru.toko_nama,
          alamat: cfgBaru.toko_alamat,
          hp: cfgBaru.toko_hp,
          logo: cfgBaru.toko_logo_url || '',
          nota_footer: cfgBaru.nota_footer
        };
        store.setToko(tokoBaru);
        showToast(`Identitas toko "${tokoBaru.nama}" berhasil diperbarui di seluruh sistem!`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btnSimpan.removeAttribute('aria-busy');
        btnSimpan.disabled = false;
      }
    });

    // Listener Aksi Cepat Koneksi & Uji Printer Bluetooth RawBT
    $('#btn-cfg-buka-rawbt', container)?.addEventListener('click', () => {
      bukaAplikasiRawBT();
    });

    $('#btn-cfg-uji-rawbt', container)?.addEventListener('click', () => {
      const ukuran = $('#cfg-printer-ukuran', form)?.value || '58';
      const jalur = $('#cfg-printer-jalur', form)?.value || 'rawbt';
      const targetJalur = jalur === 'usb_direct'
        ? 'usb_direct'
        : (jalur === 'webbluetooth' ? 'bluetooth' : (jalur === 'browser' ? 'browser' : 'rawbt'));
      cetakUjiStruk(targetJalur, ukuran);
    });

    $('#btn-cfg-panduan-printer', container)?.addEventListener('click', () => {
      tampilkanModalKoneksiPrinter();
    });

    $('#btn-cfg-buka-tema', container)?.addEventListener('click', () => {
      bukaModalTemaWarna((c) => {
        syncStatusBarWithTheme(c.theme);
        const lblTema = $('#lbl-cfg-tema-cloud', container);
        if (lblTema) {
          const nMode = THEME_MODES.find((m) => m.id === c.theme)?.nama || c.theme;
          const nAcc = ACCENT_PALETTES.find((a) => a.id === c.accent)?.nama || c.accent;
          const nFont = FONT_FAMILIES.find((f) => f.id === c.fontFamily)?.nama || c.fontFamily;
          lblTema.textContent = `${nMode} • ${nAcc} • ${nFont} (${c.fontPct || 100}%)`;
        }
      });
    });

    // Listener Backup Data 1-Klik (JSON 30 Sheet & Workbook Excel Multi-Sheet)
    const jalankanBackupData = async (mode) => {
      const btn = $(mode === 'excel' ? '#btn-cfg-backup-excel' : '#btn-cfg-backup-json', container);
      const htmlAsli = btn ? btn.innerHTML : '';
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Mengambil Data Cloud...';
      }
      try {
        const res = await apiCall('sistem.backup', {});
        const now = new Date();
        const pad2 = (n) => String(n).padStart(2, '0');
        const stamp = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}${pad2(now.getHours())}${pad2(now.getMinutes())}`;
        if (mode === 'excel') {
          eksporBackupWorkbookXlsx(res, `backup-excel-pos-kasir-${stamp}.xlsx`);
          showToast(`Workbook Excel Multi-Sheet (.xlsx, ${res.total_baris || 0} baris data) berhasil diunduh!`, 'success', 4000);
        } else {
          const jsonStr = JSON.stringify(res, null, 2);
          unduhBlobFile(`backup-lengkap-pos-kasir-${stamp}.json`, jsonStr, 'application/json;charset=utf-8');
          showToast(`Backup JSON Lengkap (${res.total_sheet || 38} sheet, ${res.total_baris || 0} baris) berhasil diunduh!`, 'success', 4000);
        }
      } catch (err) {
        showToast('Gagal mengunduh backup: ' + err.message, 'error', 4500);
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = htmlAsli;
        }
      }
    };

    $('#btn-cfg-backup-json', container)?.addEventListener('click', () => jalankanBackupData('json'));
    $('#btn-cfg-backup-excel', container)?.addEventListener('click', () => jalankanBackupData('excel'));

    $('#btn-cfg-antrean-offline', container)?.addEventListener('click', () => {
      bukaModalAntreanOffline({
        onSelesai: () => {
          const lbl = $('#lbl-cfg-offline-count', container);
          if (lbl) lbl.textContent = `${jumlahAntreanOffline()} transaksi`;
        }
      });
    });

    // Wizard Persiapan Go-Live (Reset Data Simulasi — 3 Lapis Pengaman)
    $('#btn-cfg-reset-golive', container)?.addEventListener('click', () => {
      bukaModalResetGoLive();
    });
  } catch (err) {
    area.innerHTML = `
      <div class="alert alert-danger">
        ${ICONS.alertTriangle}
        <div><strong>Gagal Memuat Pengaturan</strong>: ${escapeHtml(err.message)}</div>
      </div>
    `;
  }
}

function bukaModalResetGoLive() {
  const modal = showModal({
    title: 'Persiapan Go-Live — Reset Data Simulasi',
    size: 'md',
    body: `
      <form id="form-reset-golive" class="stack" style="gap: var(--sp-3);" novalidate>
        <div class="alert alert-warning text-xs" style="margin: 0;">
          ${ICONS.alertTriangle}
          <div>
            <strong>Keamanan 3 Lapis Aktif:</strong> Sebelum menghapus data, server otomatis membuat <strong>Backup Spreadsheet ke folder Google Drive "Backup POS"</strong>. Tindakan ini memerlukan <strong>PIN Owner</strong> dan konfirmasi kata <strong>RESET</strong>.
          </div>
        </div>

        <div class="stack-sm">
          <div class="fw-bold text-xs" style="text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-muted);">1. Pilih Mode Pembersihan</div>
          <label class="card card-body" style="padding: var(--sp-3); cursor: pointer; background: var(--surface-2); border: 1.5px solid var(--primary);">
            <div class="row" style="gap: var(--sp-2); align-items: flex-start;">
              <input type="radio" name="golive-mode" value="transaksi_saja" checked style="margin-top: 3px; accent-color: var(--primary);">
              <div class="stack-sm" style="gap: 2px;">
                <div class="fw-bold text-sm">Bersihkan Transaksi Simulasi Saja <span class="badge badge-success badge-sm">Disarankan</span></div>
                <div class="text-xs text-muted">Menghapus nota penjualan, pembelian, hutang, piutang, retur, biaya, shift, opname, tutup buku, &amp; kartu stok; mereset nomor nota ke <code>0001</code>. <strong>Master Produk, Kategori, Supplier, Pelanggan, Akun, &amp; Logo Toko tetap 100% utuh!</strong></div>
              </div>
            </div>
          </label>
          <label class="card card-body" style="padding: var(--sp-3); cursor: pointer; background: var(--surface-2); border: 1px solid var(--border);">
            <div class="row" style="gap: var(--sp-2); align-items: flex-start;">
              <input type="radio" name="golive-mode" value="reset_total" style="margin-top: 3px; accent-color: var(--danger);">
              <div class="stack-sm" style="gap: 2px;">
                <div class="fw-bold text-sm text-danger">Reset Total Pabrik (Hapus Transaksi + Semua Master)</div>
                <div class="text-xs text-muted">Mengosongkan semua transaksi DAN seluruh Produk, Kategori, Supplier, Pelanggan, &amp; Hadiah. Hanya menyisakan Akun User &amp; Identitas/Logo Toko.</div>
              </div>
            </div>
          </label>
        </div>

        <div id="wrap-golive-opsi-stok" class="stack-sm">
          <div class="fw-bold text-xs" style="text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-muted);">2. Nasib Saldo Stok Produk Saat Go-Live</div>
          <label class="card card-body" style="padding: var(--sp-2) var(--sp-3); cursor: pointer; background: var(--surface-2); border: 1px solid var(--border);">
            <div class="row" style="gap: var(--sp-2); align-items: flex-start;">
              <input type="radio" name="golive-stok" value="nolkan" checked style="margin-top: 3px; accent-color: var(--primary);">
              <div>
                <div class="fw-semibold text-xs">Nol-kan semua stok menjadi 0 <span class="badge badge-info badge-sm">Rapi Akuntansi</span></div>
                <div class="text-2xs text-muted">Harga jual &amp; HPP tetap utuh; stok fisik diisi ulang bersih lewat Pembelian atau Stok Opname Awal.</div>
              </div>
            </div>
          </label>
          <label class="card card-body" style="padding: var(--sp-2) var(--sp-3); cursor: pointer; background: var(--surface-2); border: 1px solid var(--border);">
            <div class="row" style="gap: var(--sp-2); align-items: flex-start;">
              <input type="radio" name="golive-stok" value="pertahankan" style="margin-top: 3px; accent-color: var(--primary);">
              <div>
                <div class="fw-semibold text-xs">Pertahankan angka stok produk sekarang</div>
                <div class="text-2xs text-muted">Saldo stok Toko &amp; Gudang saat ini langsung dicatat ulang sebagai <code>STOK-AWAL-GOLIVE</code> di Kartu Stok.</div>
              </div>
            </div>
          </label>
        </div>

        <div class="divider" style="margin: var(--sp-1) 0;"></div>

        <div class="form-grid cols-2">
          <div class="field">
            <label class="field-label" for="inp-golive-pin">PIN Owner (6 Angka) <span class="wajib">*</span></label>
            <input type="password" inputmode="numeric" maxlength="6" autocomplete="off" class="input mono" id="inp-golive-pin" placeholder="••••••" required>
          </div>
          <div class="field">
            <label class="field-label" for="inp-golive-confirm">Ketik <code>RESET</code> untuk Konfirmasi <span class="wajib">*</span></label>
            <input type="text" autocomplete="off" class="input mono" id="inp-golive-confirm" placeholder="Ketik RESET" required>
          </div>
        </div>
      </form>
    `,
    footer: `
      <div class="row-between" style="width: 100%; gap: var(--sp-2);">
        <button type="button" class="btn btn-secondary btn-sm btn-cancel">Batal</button>
        <button type="button" class="btn btn-danger btn-sm" id="btn-eksekusi-golive" disabled style="display: inline-flex; align-items: center; gap: 6px;">
          ${ICONS.rotateCcw}
          <span>Backup &amp; Jalankan Reset Go-Live</span>
        </button>
      </div>
    `
  });

  const wrapStok = modal.el.querySelector('#wrap-golive-opsi-stok');
  const inpPin = modal.el.querySelector('#inp-golive-pin');
  const inpConfirm = modal.el.querySelector('#inp-golive-confirm');
  const btnEksekusi = modal.el.querySelector('#btn-eksekusi-golive');

  const cekValidTombol = () => {
    const pinOk = /^\d{6}$/.test((inpPin?.value || '').trim());
    const teksOk = (inpConfirm?.value || '').trim().toUpperCase() === 'RESET';
    if (btnEksekusi) btnEksekusi.disabled = !(pinOk && teksOk);
  };

  modal.el.querySelectorAll('input[name="golive-mode"]').forEach((rad) => {
    rad.addEventListener('change', () => {
      if (wrapStok) wrapStok.style.display = rad.value === 'transaksi_saja' ? '' : 'none';
    });
  });

  inpPin?.addEventListener('input', cekValidTombol);
  inpConfirm?.addEventListener('input', cekValidTombol);

  btnEksekusi?.addEventListener('click', async () => {
    if (btnEksekusi.disabled) return;
    const mode = modal.el.querySelector('input[name="golive-mode"]:checked')?.value || 'transaksi_saja';
    const opsiStok = modal.el.querySelector('input[name="golive-stok"]:checked')?.value || 'nolkan';
    const pinOwner = (inpPin?.value || '').trim();
    const konfirmasiTeks = (inpConfirm?.value || '').trim().toUpperCase();

    btnEksekusi.disabled = true;
    const htmlAsli = btnEksekusi.innerHTML;
    btnEksekusi.innerHTML = '<span>Membuat Backup &amp; Membersihkan...</span>';

    try {
      const res = await apiCall('sistem.resetGoLive', {
        mode,
        opsi_stok: opsiStok,
        pin_owner: pinOwner,
        konfirmasi_teks: konfirmasiTeks
      }, { timeoutMs: 60000 });

      invalidateApiCache();
      try {
        const st = getTenantStorage();
        if (st) {
          st.removeItem('pos_active_cart');
          st.removeItem('pos_last_receipt');
          st.removeItem('pos_terakhir');
        }
        kosongkanAntreanOffline();
      } catch (_) { }

      modal.close();
      showToast(res.pesan || 'Reset Go-Live berhasil! Sistem siap untuk operasional nyata.', 'success', 6000);
      setTimeout(() => {
        window.location.hash = '#/pos';
        window.location.reload();
      }, 1500);
    } catch (err) {
      showToast(err.message || 'Reset Go-Live gagal dijalankan.', 'error', 5000);
      btnEksekusi.innerHTML = htmlAsli;
      cekValidTombol();
    }
  });
}

