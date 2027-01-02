/**
 * format.js — Utilitas pemformatan data, angka, mata uang, dan tanggal
 * Sesuai keputusan teknis final (README bagian 2 & 7):
 * - Rupiah integer tanpa desimal
 * - Qty desimal maksimal 3 digit di belakang koma
 * - Tanggal format dd/mm/yyyy
 * - Sanitasi teks XSS
 */

/**
 * Format angka ke Rupiah (cth: Rp 1.250.000)
 * @param {number|string} val
 * @param {boolean} [denganSimbol=true]
 * @returns {string}
 */
export function formatRupiah(val, denganSimbol = true) {
  const n = Math.round(Number(val) || 0);
  const formatted = new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0
  }).format(n);
  return denganSimbol ? `Rp ${formatted}` : formatted;
}

/**
 * Parse string Rupiah/input angka menjadi integer
 * @param {string|number} str
 * @returns {number}
 */
export function parseRupiah(str) {
  if (typeof str === 'number') return Math.round(str) || 0;
  if (!str) return 0;
  // Hapus semua karakter kecuali angka dan minus
  const cleaned = String(str).replace(/[^0-9-]/g, '');
  const parsed = parseInt(cleaned, 10);
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * Format nilai angka menjadi teks input Rupiah bertitik ribuan Indonesia (cth: "1.500.000").
 * Digunakan bersama awalan "Rp" (.input-prefix) agar kasir/owner langsung melihat nominal dengan jelas.
 * @param {number|string} val
 * @param {boolean} [kosongJikaNol=false]
 * @returns {string}
 */
export function formatInputRupiah(val, kosongJikaNol = false) {
  if (val === null || val === undefined || val === '') return '';
  const digits = String(val).replace(/[^0-9]/g, '');
  if (!digits) return '';
  const num = parseInt(digits, 10);
  if (!Number.isFinite(num)) return '';
  if (num === 0 && kosongJikaNol) return '';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num);
}

let _autoRupiahAktif = false;

/**
 * Aktifkan pemformatan Rupiah otomatis (bertitik ribuan Indonesia) secara global pada semua
 * <input data-rupiah="true"> dengan posisi kursor (caret) yang tetap presisi saat mengedit di tengah angka.
 */
export function aktifkanAutoFormatRupiahGlobal() {
  if (_autoRupiahAktif || typeof document === 'undefined') return;
  _autoRupiahAktif = true;

  const formatEl = (el) => {
    if (!el || el.tagName !== 'INPUT' || el.getAttribute('data-rupiah') !== 'true') return;
    if (el.readOnly || el.disabled) return;
    const raw = String(el.value || '');
    const caret = typeof el.selectionStart === 'number' ? el.selectionStart : raw.length;
    const digitsBeforeCaret = raw.slice(0, caret).replace(/[^0-9]/g, '').length;
    const onlyDigits = raw.replace(/[^0-9]/g, '');
    if (!onlyDigits) {
      if (raw !== '') el.value = '';
      return;
    }
    const cleanNum = parseInt(onlyDigits, 10);
    const formatted = Number.isFinite(cleanNum)
      ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(cleanNum)
      : '';
    if (formatted !== raw) {
      el.value = formatted;
      if (typeof el.setSelectionRange === 'function') {
        let newPos = 0;
        let seen = 0;
        while (newPos < formatted.length && seen < digitsBeforeCaret) {
          if (/[0-9]/.test(formatted[newPos])) seen++;
          newPos++;
        }
        try { el.setSelectionRange(newPos, newPos); } catch (_) { }
      }
    }
  };

  // Capture phase agar nilai sudah rapi bertitik sebelum handler modul membacanya dengan parseRupiah()
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t && t.tagName === 'INPUT' && t.getAttribute('data-rupiah') === 'true') {
      formatEl(t);
    }
  }, true);

  document.addEventListener('focus', (e) => {
    const t = e.target;
    if (t && t.tagName === 'INPUT' && t.getAttribute('data-rupiah') === 'true' && !t.readOnly && !t.disabled) {
      if (t.value === '0') {
        setTimeout(() => { try { t.select(); } catch (_) { } }, 0);
      }
    }
  }, true);
}

/**
 * Format kuantitas (desimal maksimal 3 digit, hilangkan nol buntut jika bulat)
 * @param {number|string} val
 * @returns {string}
 */
export function formatQty(val) {
  const n = Number(val) || 0;
  // Dibulatkan ke 3 desimal
  const rounded = Math.round(n * 1000) / 1000;
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3
  }).format(rounded);
}

/**
 * Parse input string kuantitas menjadi angka float (maks 3 desimal).
 * Mendukung titik desimal standar HTML <input type="number"> ("0.5", "2.5", "1.125"),
 * koma desimal Indonesia ("0,5", "2,5"), maupun pemisah ribuan ("1.250,5" / "1,250.5").
 * @param {string|number} str
 * @returns {number}
 */
export function parseQty(str) {
  if (typeof str === 'number') return Number.isFinite(str) ? Math.round(str * 1000) / 1000 : 0;
  if (str === null || str === undefined) return 0;
  let s = String(str).trim().replace(/\s+/g, '');
  if (!s) return 0;

  const hasDot = s.includes('.');
  const hasComma = s.includes(',');

  if (hasDot && hasComma) {
    // Jika koma di belakang titik -> format Indonesia (1.250,5)
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      // Format internasional (1,250.5)
      s = s.replace(/,/g, '');
    }
  } else if (hasComma) {
    // Koma tunggal sebagai desimal Indonesia ("2,5", "0,75")
    const commaCount = (s.match(/,/g) || []).length;
    s = commaCount === 1 ? s.replace(',', '.') : s.replace(/,/g, '');
  } else if (hasDot) {
    // Titik tunggal (cth: "0.5", "2.5", "1.25", "1.125" dari <input type="number">) adalah desimal;
    // Hanya titik jamak ("1.000.000") yang merupakan pemisah ribuan.
    const dotCount = (s.match(/\./g) || []).length;
    if (dotCount > 1) {
      s = s.replace(/\./g, '');
    }
  }

  const parsed = parseFloat(s);
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed * 1000) / 1000;
}

/**
 * Format tanggal dari string ISO atau Date objek ke "dd/MM/yyyy" atau "dd/MM/yyyy HH:mm"
 * @param {string|Date} dateVal
 * @param {boolean} [denganWaktu=false]
 * @returns {string}
 */
export function formatTanggal(dateVal, denganWaktu = false) {
  if (!dateVal) return '-';
  let d;
  if (dateVal instanceof Date) {
    d = dateVal;
  } else {
    // Parse "yyyy-MM-dd" murni secara lokal agar kebal pergeseran UTC; "yyyy-MM-dd HH:mm:ss" ke ISO lokal
    const raw = String(dateVal).trim();
    const mDateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (mDateOnly) {
      d = new Date(Number(mDateOnly[1]), Number(mDateOnly[2]) - 1, Number(mDateOnly[3]));
    } else {
      const s = raw.replace(' ', 'T');
      d = new Date(s);
    }
  }

  if (isNaN(d.getTime())) return String(dateVal);

  const pad = (num) => String(num).padStart(2, '0');
  const tgl = pad(d.getDate());
  const bln = pad(d.getMonth() + 1);
  const thn = d.getFullYear();

  if (!denganWaktu) {
    return `${tgl}/${bln}/${thn}`;
  }

  const jam = pad(d.getHours());
  const mnt = pad(d.getMinutes());
  return `${tgl}/${bln}/${thn} ${jam}:${mnt}`;
}

/**
 * Sanitasi string untuk mencegah XSS saat disisipkan ke innerHTML
 * @param {string} str
 * @returns {string}
 */
export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Format persentase
 * @param {number|string} val
 * @returns {string}
 */
export function formatPersen(val) {
  const n = Number(val) || 0;
  return `${n}%`;
}

/**
 * Format angka umum (alias untuk formatQty)
 * @param {number|string} val
 * @returns {string}
 */
export function formatAngka(val) {
  return formatQty(val);
}

/**
 * Format label SKU pintar agar tidak menghasilkan teks ganda seperti 'SKU: SKU-...'
 * @param {string} kode
 * @returns {string}
 */
export function formatSkuLabel(kode) {
  if (!kode) return '';
  let str = String(kode).trim();
  if (!str || str === '-') return '';
  // Bersihkan jika string sudah diawali duplikasi 'SKU: SKU-...' atau sejenisnya
  str = str.replace(/^sku[\s:-]+sku[\s:-]*/i, 'SKU-');
  if (/^sku[\s:-]/i.test(str)) {
    return str;
  }
  return `SKU: ${str}`;
}

/**
 * Optimalkan URL foto produk Google Drive / lh3.googleusercontent.com menjadi thumbnail CDN ringan
 * (=w240 untuk kartu POS/produk ~5-12 KB, =w120 untuk avatar daftar ~3-6 KB; 10x-20x lebih cepat).
 * @param {string} rawUrl
 * @param {number} [lebarPx=240]
 * @returns {string}
 */
export function optimalkanUrlFoto(rawUrl, lebarPx = 240) {
  const u = String(rawUrl || '').trim();
  if (!u || u.startsWith('data:') || u.startsWith('blob:')) return u;
  const w = Math.max(80, Math.min(1200, Math.round(Number(lebarPx) || 240)));

  const mDrive = u.match(/(?:drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=|thumbnail\?(?:[^#]*&)?id=))([a-zA-Z0-9_-]{10,})/);
  if (mDrive && mDrive[1]) {
    return `https://lh3.googleusercontent.com/d/${mDrive[1]}=w${w}`;
  }

  const mLh3 = u.match(/^(https:\/\/lh\d+\.googleusercontent\.com\/d\/[a-zA-Z0-9_-]{10,})(?:=[^/?#]*)?$/);
  if (mLh3 && mLh3[1]) {
    return `${mLh3[1]}=w${w}`;
  }

  return u;
}


