/**
 * excel.js — Mesin Generator & Parser Excel Asli (.xlsx / OOXML) Tanpa Dependensi Eksternal
 *
 * Keunggulan:
 * - Menghasilkan file .xlsx standar ISO/IEC 29500 asli (100% bebas pop-up peringatan format di Microsoft Excel,
 *   WPS Office, LibreOffice Calc, Apple Numbers, dan Google Sheets).
 * - Seluruh tabel otomatis rapi & cantik: banner judul toko, subjudul periode/petunjuk, header berwarna tegas,
 *   garis tepi (border) di setiap sel, belang zebra lembut, lebar kolom otomatis bebas "###", freeze header,
 *   AutoFilter, format Rupiah/Angka/Persen presisi, dan penguncian format teks untuk Barcode/SKU/No HP.
 * - Mendukung pembacaan kembali file .xlsx (Store & DEFLATE), .xls (XML/HTML), .csv, dan .tsv secara universal.
 */

import { unduhFilePintar } from './native.js';

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/* ========================================================================== */
/* UTILITAS XML, KOLOM EXCEL, & CRC32 ZIP                                     */
/* ========================================================================== */

function escapeXml(val) {
  return String(val ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXml(val) {
  return String(val ?? '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** Konversi indeks kolom 0-based -> huruf kolom Excel (0 -> A, 25 -> Z, 26 -> AA) */
export function indeksKeKolomExcel(idx) {
  let n = idx + 1;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s || 'A';
}

/** Konversi huruf kolom Excel -> indeks 0-based (A -> 0, AA -> 26) */
function kolomExcelKeIndeks(colStr) {
  const up = String(colStr || '').toUpperCase();
  let n = 0;
  for (let i = 0; i < up.length; i++) {
    const code = up.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      n = n * 26 + (code - 64);
    }
  }
  return Math.max(0, n - 1);
}

/** Sanitasi nama worksheet Excel (maks 31 karakter, tanpa []:*?/\ dan unik) */
function sanitasiNamaSheet(nama, usedNames) {
  let clean = String(nama || 'Data')
    .replace(/[\[\]:*?\/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31) || 'Data';
  let kandidat = clean;
  let ctr = 2;
  while (usedNames.has(kandidat.toLowerCase())) {
    const suf = `_${ctr++}`;
    kandidat = clean.slice(0, Math.max(1, 31 - suf.length)) + suf;
  }
  usedNames.add(kandidat.toLowerCase());
  return kandidat;
}

const CRC32_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function tanggalDosSekarang() {
  const d = new Date();
  const year = Math.max(1980, d.getFullYear());
  const dosTime = ((d.getHours() & 0x1F) << 11) | ((d.getMinutes() & 0x3F) << 5) | ((d.getSeconds() >> 1) & 0x1F);
  const dosDate = (((year - 1980) & 0x7F) << 9) | (((d.getMonth() + 1) & 0x0F) << 5) | (d.getDate() & 0x1F);
  return { dosTime, dosDate };
}

/** Kemas array { name, content } menjadi arsip ZIP biner standar (Store mode, UTF-8 flag 0x0800) */
function buatZipStore(entries) {
  const encoder = new TextEncoder();
  const { dosTime, dosDate } = tanggalDosSekarang();
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = entry.content instanceof Uint8Array ? entry.content : encoder.encode(String(entry.content ?? ''));
    const sum = crc32(dataBytes);
    const size = dataBytes.length;

    // Local File Header (30 bytes + name)
    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034B50, true); // signature
    lv.setUint16(4, 20, true);         // version needed 2.0
    lv.setUint16(6, 0x0800, true);     // UTF-8 filename flag
    lv.setUint16(8, 0, true);          // method 0 (Store)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, sum, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    localChunks.push(lh, dataBytes);

    // Central Directory Header (46 bytes + name)
    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014B50, true); // signature
    cv.setUint16(4, 20, true);         // version made by
    cv.setUint16(6, 20, true);         // version needed
    cv.setUint16(8, 0x0800, true);     // UTF-8 flag
    cv.setUint16(10, 0, true);         // method 0
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, sum, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);

    centralChunks.push(ch);
    offset += lh.length + size;
  }

  let cdSize = 0;
  for (const c of centralChunks) cdSize += c.length;

  // End of Central Directory (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054B50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + cdSize + 22;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const chunk of localChunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  for (const chunk of centralChunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  out.set(eocd, pos);
  return out;
}

/* ========================================================================== */
/* STYLESHEET OOXML PROFESIONAL (xl/styles.xml)                               */
/* ========================================================================== */

/**
 * Daftar indeks Style (cellXfs):
 *  0: Default
 *  1: Title Banner (Putih Bold 13pt, latar Navy Slate #1E293B)
 *  2: Subtitle / Info Bar (Abu gelap 9.5pt, latar #F1F5F9, border bawah)
 *  3: Header Tabel Utama (Putih Bold 10pt, latar Oranye Brand #E8590C)
 *  4: Header Opsional / Sekunder (Putih Bold 10pt, latar Slate #334155)
 *  5: Header Panduan / Info (Putih Bold 10pt, latar Teal #0F766E)
 *  6: Sel Teks Putih (kiri, border tipis #CBD5E1, format teks '@')
 *  7: Sel Teks Zebra (#F8FAFC, kiri, border tipis, format teks '@')
 *  8: Sel Tengah Putih (center, border tipis, format teks '@')
 *  9: Sel Tengah Zebra (center, border tipis, format teks '@')
 * 10: Sel Angka Bulat Putih (kanan, #,##0)
 * 11: Sel Angka Bulat Zebra (kanan, #,##0)
 * 12: Sel Qty / Desimal Putih (kanan, #,##0.###)
 * 13: Sel Qty / Desimal Zebra (kanan, #,##0.###)
 * 14: Sel Rupiah Putih (kanan, "Rp "#,##0)
 * 15: Sel Rupiah Zebra (kanan, "Rp "#,##0)
 * 16: Sel Persen Putih (kanan, 0.0"%")
 * 17: Sel Persen Zebra (kanan, 0.0"%")
 * 18: Baris Total - Label (Bold, latar Amber lembut #FEF3C7, border atas & bawah tegas)
 * 19: Baris Total - Angka (Bold, kanan, #,##0, latar #FEF3C7)
 * 20: Baris Total - Rupiah (Bold, kanan, "Rp "#,##0, latar #FEF3C7)
 * 21: Baris Sorotan - Label (Bold hijau #166534, latar #DCFCE7)
 * 22: Baris Sorotan - Rupiah (Bold hijau #166534, kanan, "Rp "#,##0, latar #DCFCE7)
 * 23: Sel Input Manual (latar krem #FFFBEB untuk diisi user seperti Stok Fisik)
 * 24: Sel Tengah Input Manual (latar krem #FFFBEB, center)
 * 25: Sel Catatan / Hint (latar biru lembut #EFF6FF, teks #1E3A8A, wrap)
 */
const ST = {
  DEFAULT: 0,
  TITLE: 1,
  SUBTITLE: 2,
  HDR_PRIMARY: 3,
  HDR_SLATE: 4,
  HDR_TEAL: 5,
  TEXT: 6,
  TEXT_ALT: 7,
  CENTER: 8,
  CENTER_ALT: 9,
  NUM: 10,
  NUM_ALT: 11,
  QTY: 12,
  QTY_ALT: 13,
  RP: 14,
  RP_ALT: 15,
  PCT: 16,
  PCT_ALT: 17,
  TOTAL_TEXT: 18,
  TOTAL_NUM: 19,
  TOTAL_RP: 20,
  HL_TEXT: 21,
  HL_RP: 22,
  INPUT: 23,
  INPUT_CENTER: 24,
  NOTE: 25
};

function buatStylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="4">
    <numFmt numFmtId="164" formatCode="#,##0"/>
    <numFmt numFmtId="165" formatCode="#,##0.###"/>
    <numFmt numFmtId="166" formatCode="&quot;Rp &quot;#,##0;-&quot;Rp &quot;#,##0;&quot;Rp &quot;0"/>
    <numFmt numFmtId="167" formatCode="0.0&quot;%&quot;"/>
  </numFmts>
  <fonts count="7">
    <font><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><sz val="9.5"/><color rgb="FF475569"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10.5"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="10.5"/><color rgb="FF166534"/><name val="Calibri"/></font>
    <font><sz val="9.5"/><color rgb="FF1E3A8A"/><name val="Calibri"/></font>
  </fonts>
  <fills count="11">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E293B"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE8590C"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF334155"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFBEB"/></patternFill></fill>
  </fills>
  <borders count="5">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
    </border>
    <border>
      <left style="thin"><color rgb="FF94A3B8"/></left>
      <right style="thin"><color rgb="FF94A3B8"/></right>
      <top style="thin"><color rgb="FF94A3B8"/></top>
      <bottom style="medium"><color rgb="FF475569"/></bottom>
    </border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="medium"><color rgb="FFD97706"/></top>
      <bottom style="double"><color rgb="FFD97706"/></bottom>
    </border>
    <border>
      <left style="thin"><color rgb="FFE2E8F0"/></left>
      <right style="thin"><color rgb="FFE2E8F0"/></right>
      <top style="none"/>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="26">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="5" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="6" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="49" fontId="0" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="49" fontId="0" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="167" fontId="0" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="49" fontId="4" fillId="8" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="4" fillId="8" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="4" fillId="8" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="49" fontId="5" fillId="9" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="166" fontId="5" fillId="9" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="49" fontId="0" fillId="10" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="49" fontId="0" fillId="10" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="49" fontId="6" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`;
}

/* ========================================================================== */
/* BUILDER WORKSHEET CANTIK                                                   */
/* ========================================================================== */

function buatSelXml(colIdx, rowNum, val, styleId, isNumeric = false) {
  const ref = `${indeksKeKolomExcel(colIdx)}${rowNum}`;
  if (val === null || val === undefined || val === '') {
    return `<c r="${ref}" s="${styleId}"/>`;
  }
  if (isNumeric && typeof val === 'number' && Number.isFinite(val)) {
    return `<c r="${ref}" s="${styleId}"><v>${val}</v></c>`;
  }
  const s = String(val);
  const preserve = /^\s|\s$|\n/.test(s) ? ' xml:space="preserve"' : '';
  return `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t${preserve}>${escapeXml(s)}</t></is></c>`;
}

function tentukanTipeKolom(colSpec, sampleVal) {
  if (colSpec && colSpec.type) return colSpec.type;
  const lbl = String(typeof colSpec === 'string' ? colSpec : (colSpec?.label || '')).toLowerCase();
  if (/^(barcode|sku|kode|no\b|no_|id$|produk_id|varian_id|telepon|hp|wa|whatsapp|tanggal|waktu|periode|bulan)/.test(lbl)) {
    return 'text';
  }
  if (/\(rp\)|rupiah|omset|subtotal|diskon|total|dibayar|bayar|hutang|piutang|hpp|harga|laba|biaya|kas\b|modal|aset|nominal|nilai|pinjaman|terbayar|sisa|selisih|setoran|kerugian/.test(lbl)) {
    if (!/transaksi|nota|item|qty|jumlah nota|status/.test(lbl)) return 'rupiah';
  }
  if (/\(%\)|persen|margin|porsi/.test(lbl)) return 'percent';
  if (/stok|qty|jumlah|hadir|izin|sakit|alpha|lembur|telat|terlambat|min_grosir|transaksi/.test(lbl)) return 'qty';
  if (typeof sampleVal === 'number' && Number.isFinite(sampleVal)) return 'number';
  return 'text';
}

function pilihStyleData(type, isAlt, isInput) {
  if (isInput) return type === 'center' ? ST.INPUT_CENTER : ST.INPUT;
  switch (type) {
    case 'center': return isAlt ? ST.CENTER_ALT : ST.CENTER;
    case 'number': return isAlt ? ST.NUM_ALT : ST.NUM;
    case 'qty': return isAlt ? ST.QTY_ALT : ST.QTY;
    case 'rupiah': return isAlt ? ST.RP_ALT : ST.RP;
    case 'percent': return isAlt ? ST.PCT_ALT : ST.PCT;
    case 'note': return ST.NOTE;
    default: return isAlt ? ST.TEXT_ALT : ST.TEXT;
  }
}

function hitungLebarKolom(colSpecs, rows, summaryRows) {
  return colSpecs.map((spec, idx) => {
    if (spec.width && Number.isFinite(spec.width)) return spec.width;
    const headerLen = String(spec.label || '').length;
    let maxLen = headerLen + 3;
    const sampleLimit = Math.min(rows.length, 300);
    for (let i = 0; i < sampleLimit; i++) {
      const cellVal = rows[i]?.[idx];
      if (cellVal === null || cellVal === undefined) continue;
      let strLen = String(cellVal).length;
      if (spec.type === 'rupiah' && typeof cellVal === 'number') {
        strLen = Math.round(Math.abs(cellVal)).toLocaleString('id-ID').length + 5;
      } else if ((spec.type === 'number' || spec.type === 'qty') && typeof cellVal === 'number') {
        strLen = String(cellVal).length + 3;
      }
      const lineMax = String(cellVal).split('\n').reduce((m, ln) => Math.max(m, ln.length), 0);
      maxLen = Math.max(maxLen, Math.max(strLen, lineMax));
    }
    (summaryRows || []).forEach((sr) => {
      const vals = Array.isArray(sr) ? sr : (sr?.cells || []);
      const v = vals[idx];
      if (v !== null && v !== undefined) {
        const l = typeof v === 'number' ? Math.round(Math.abs(v)).toLocaleString('id-ID').length + 6 : String(v).length;
        maxLen = Math.max(maxLen, l);
      }
    });
    const minW = spec.minWidth || (spec.type === 'rupiah' ? 16 : (spec.type === 'center' ? 10 : 12));
    const maxW = spec.maxWidth || 44;
    return Math.min(maxW, Math.max(minW, Math.ceil(maxLen * 1.15) + 3));
  });
}

function buatWorksheetXml(sheet) {
  const rawCols = Array.isArray(sheet.columns) && sheet.columns.length > 0
    ? sheet.columns
    : (Array.isArray(sheet.headers) ? sheet.headers : ['Data']);
  const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
  const summaryRows = Array.isArray(sheet.summaryRows) ? sheet.summaryRows : [];

  const colSpecs = rawCols.map((c, idx) => {
    const obj = typeof c === 'string' ? { label: c } : { ...(c || {}) };
    const sample = rows.find((r) => r && r[idx] !== '' && r[idx] !== null && r[idx] !== undefined)?.[idx];
    obj.label = String(obj.label ?? `Kolom ${idx + 1}`);
    obj.type = tentukanTipeKolom(obj, sample);
    return obj;
  });

  const colCount = Math.max(1, colSpecs.length);
  const lastColLetter = indeksKeKolomExcel(colCount - 1);
  const colWidths = hitungLebarKolom(colSpecs, rows, summaryRows);

  const merges = [];
  const xmlRows = [];
  let rowNum = 1;

  // 1. Banner Judul (opsional)
  if (sheet.title) {
    const cells = [];
    for (let c = 0; c < colCount; c++) {
      cells.push(buatSelXml(c, rowNum, c === 0 ? sheet.title : '', ST.TITLE, false));
    }
    xmlRows.push(`<row r="${rowNum}" ht="28" customHeight="1">${cells.join('')}</row>`);
    if (colCount > 1) merges.push(`A${rowNum}:${lastColLetter}${rowNum}`);
    rowNum++;
  }

  // 2. Subjudul / Metadata / Petunjuk singkat (opsional)
  if (sheet.subtitle) {
    const cells = [];
    for (let c = 0; c < colCount; c++) {
      cells.push(buatSelXml(c, rowNum, c === 0 ? sheet.subtitle : '', ST.SUBTITLE, false));
    }
    const subHeight = String(sheet.subtitle).length > 110 ? 30 : 21;
    xmlRows.push(`<row r="${rowNum}" ht="${subHeight}" customHeight="1">${cells.join('')}</row>`);
    if (colCount > 1) merges.push(`A${rowNum}:${lastColLetter}${rowNum}`);
    rowNum++;
  }

  // 3. Baris Header Kolom
  const headerRowNum = rowNum;
  const headerCells = colSpecs.map((spec, c) => {
    const hdrStyle = spec.headerStyle === 'slate'
      ? ST.HDR_SLATE
      : (spec.headerStyle === 'teal' ? ST.HDR_TEAL : (sheet.headerTheme === 'teal' ? ST.HDR_TEAL : (sheet.headerTheme === 'slate' ? ST.HDR_SLATE : ST.HDR_PRIMARY)));
    return buatSelXml(c, rowNum, spec.label, hdrStyle, false);
  });
  xmlRows.push(`<row r="${rowNum}" ht="26" customHeight="1">${headerCells.join('')}</row>`);
  rowNum++;

  // 4. Baris Data
  if (rows.length === 0) {
    const emptyCells = [];
    for (let c = 0; c < colCount; c++) {
      emptyCells.push(buatSelXml(c, rowNum, c === 0 ? (sheet.emptyText || '(Belum ada data)') : '', ST.TEXT, false));
    }
    xmlRows.push(`<row r="${rowNum}" ht="22" customHeight="1">${emptyCells.join('')}</row>`);
    if (colCount > 1) merges.push(`A${rowNum}:${lastColLetter}${rowNum}`);
    rowNum++;
  } else {
    rows.forEach((rawRow, rIdx) => {
      const isObjRow = rawRow && !Array.isArray(rawRow) && Array.isArray(rawRow.cells);
      const vals = isObjRow ? rawRow.cells : (Array.isArray(rawRow) ? rawRow : []);
      const rowTone = isObjRow ? (rawRow.tone || '') : '';
      const isAlt = rIdx % 2 === 1;

      let maxLines = 1;
      const cells = colSpecs.map((spec, c) => {
        const rawVal = vals[c];
        if (typeof rawVal === 'string') {
          const lineCount = rawVal.split('\n').length;
          const wrapEst = Math.ceil(rawVal.length / Math.max(10, colWidths[c] - 2));
          maxLines = Math.max(maxLines, lineCount, Math.min(4, wrapEst));
        }

        const isNumCol = ['number', 'qty', 'rupiah', 'percent'].includes(spec.type);
        const numVal = (isNumCol && rawVal !== '' && rawVal !== null && rawVal !== undefined && Number.isFinite(Number(rawVal)))
          ? Number(rawVal)
          : null;

        let styleId;
        if (rowTone === 'total') {
          styleId = spec.type === 'rupiah' ? ST.TOTAL_RP : (isNumCol ? ST.TOTAL_NUM : ST.TOTAL_TEXT);
        } else if (rowTone === 'highlight') {
          styleId = isNumCol ? ST.HL_RP : ST.HL_TEXT;
        } else {
          styleId = pilihStyleData(spec.type, isAlt, Boolean(spec.editable));
        }

        if (numVal !== null) {
          return buatSelXml(c, rowNum, numVal, styleId, true);
        }
        return buatSelXml(c, rowNum, rawVal, styleId, false);
      });

      const ht = Math.max(21, Math.min(72, maxLines * 15 + 6));
      xmlRows.push(`<row r="${rowNum}" ht="${ht}" customHeight="1">${cells.join('')}</row>`);
      rowNum++;
    });
  }

  // 5. Baris Ringkasan / Total (opsional)
  summaryRows.forEach((sr) => {
    const isObj = sr && !Array.isArray(sr) && Array.isArray(sr.cells);
    const vals = isObj ? sr.cells : (Array.isArray(sr) ? sr : []);
    const tone = isObj ? (sr.tone || 'total') : 'total';
    const cells = colSpecs.map((spec, c) => {
      const rawVal = vals[c];
      const isNumCol = ['number', 'qty', 'rupiah', 'percent'].includes(spec.type);
      const numVal = (isNumCol && rawVal !== '' && rawVal !== null && rawVal !== undefined && Number.isFinite(Number(rawVal)))
        ? Number(rawVal)
        : null;
      const styleId = tone === 'highlight'
        ? (isNumCol ? ST.HL_RP : ST.HL_TEXT)
        : (spec.type === 'rupiah' ? ST.TOTAL_RP : (isNumCol ? ST.TOTAL_NUM : ST.TOTAL_TEXT));
      if (numVal !== null) return buatSelXml(c, rowNum, numVal, styleId, true);
      return buatSelXml(c, rowNum, rawVal, styleId, false);
    });
    xmlRows.push(`<row r="${rowNum}" ht="24" customHeight="1">${cells.join('')}</row>`);
    rowNum++;
  });

  const lastDataRow = Math.max(headerRowNum, rowNum - 1);
  const colsXml = colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const freezeXml = sheet.freezeHeader === false
    ? ''
    : `<pane ySplit="${headerRowNum}" topLeftCell="A${headerRowNum + 1}" activePane="bottomLeft" state="frozen"/>`;
  const autoFilterXml = (sheet.autoFilter === false || rows.length === 0)
    ? ''
    : `<autoFilter ref="A${headerRowNum}:${lastColLetter}${lastDataRow}"/>`;
  const mergeXml = merges.length > 0
    ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
    : '';
  const orientation = colCount >= 7 ? 'landscape' : 'portrait';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <dimension ref="A1:${lastColLetter}${lastDataRow}"/>
  <sheetViews>
    <sheetView workbookViewId="0">${freezeXml}</sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="21"/>
  <cols>${colsXml}</cols>
  <sheetData>${xmlRows.join('')}</sheetData>
  ${autoFilterXml}
  ${mergeXml}
  <pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
  <pageSetup orientation="${orientation}" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
}

/**
 * Bangun file .xlsx (Uint8Array) lengkap dari array definisi worksheet.
 * @param {Array<Object>} sheets
 * @returns {Uint8Array}
 */
export function buatWorkbookXlsx(sheets = []) {
  const list = Array.isArray(sheets) && sheets.length > 0 ? sheets : [{ name: 'Data', columns: ['Info'], rows: [['(Kosong)']] }];
  const usedNames = new Set();
  const normalized = list.map((s, idx) => ({
    ...s,
    safeName: sanitasiNamaSheet(s.name || `Sheet${idx + 1}`, usedNames)
  }));

  const entries = [
    {
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${normalized.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('\n  ')}
</Types>`
    },
    {
      name: '_rels/.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
    },
    {
      name: 'xl/workbook.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${normalized.map((s, i) => `<sheet name="${escapeXml(s.safeName)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('\n    ')}
  </sheets>
</workbook>`
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${normalized.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('\n  ')}
  <Relationship Id="rId${normalized.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
    },
    {
      name: 'xl/styles.xml',
      content: buatStylesXml()
    }
  ];

  normalized.forEach((s, i) => {
    entries.push({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      content: buatWorksheetXml(s)
    });
  });

  return buatZipStore(entries);
}

/**
 * Bangun & langsung unduh file Excel asli (.xlsx) di Web, PWA, maupun Android APK.
 */
export function eksporWorkbookXlsx(namaFile, sheets) {
  const safeName = String(namaFile || 'export-gaffi-pos.xlsx').replace(/\.(csv|xls)$/i, '.xlsx');
  const finalName = /\.xlsx$/i.test(safeName) ? safeName : `${safeName}.xlsx`;
  const bytes = buatWorkbookXlsx(sheets);
  unduhFilePintar(finalName, bytes, XLSX_MIME);
  return { namaFile: finalName, bytes };
}

/* ========================================================================== */
/* PARSER EXCEL (.xlsx / .xls XML / HTML) & CSV UNIVERSAL                     */
/* ========================================================================== */

async function inflateRawBytes(compressed) {
  if (typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(compressed);
    writer.close();
    const res = new Response(ds.readable);
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  }
  throw new Error('Browser ini tidak mendukung dekompresi .xlsx secara langsung. Gunakan Copy-Paste (Ctrl+V) dari Excel atau simpan sebagai .csv.');
}

/** Ekstrak semua file di dalam ZIP (.xlsx) menggunakan Central Directory */
async function ekstrakZipEntries(arrayBuffer) {
  const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Cari End of Central Directory (0x06054b50) dari belakang
  let eocdPos = -1;
  const minPos = Math.max(0, bytes.length - 65558);
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054B50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) {
    throw new Error('File .xlsx tidak valid atau rusak (struktur ZIP tidak ditemukan).');
  }

  const cdCount = view.getUint16(eocdPos + 10, true);
  let cdOffset = view.getUint32(eocdPos + 16, true);
  const decoder = new TextDecoder('utf-8');
  const files = new Map();

  for (let i = 0; i < cdCount && cdOffset + 46 <= bytes.length; i++) {
    if (view.getUint32(cdOffset, true) !== 0x02014B50) break;
    const method = view.getUint16(cdOffset + 10, true);
    const compSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);
    const name = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith('/')) continue;
    if (localHeaderOffset + 30 > bytes.length) continue;
    const lhNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lhExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const slice = bytes.subarray(dataStart, dataStart + compSize);

    let raw;
    if (method === 0) {
      raw = slice;
    } else if (method === 8) {
      raw = await inflateRawBytes(slice);
    } else {
      continue;
    }
    files.set(name.replace(/\\/g, '/'), raw);
  }
  return files;
}

function parseSharedStringsXml(xmlText) {
  const list = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m;
  while ((m = siRe.exec(xmlText)) !== null) {
    const parts = [];
    const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tm;
    while ((tm = tRe.exec(m[1])) !== null) {
      parts.push(unescapeXml(tm[1]));
    }
    list.push(parts.join(''));
  }
  return list;
}

function parseSheetXmlKeMatrix(sheetXml, sharedStrings = []) {
  const matrix = [];
  const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rm;
  while ((rm = rowRe.exec(sheetXml)) !== null) {
    const rowArr = [];
    let autoCol = 0;
    const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm;
    while ((cm = cellRe.exec(rm[1])) !== null) {
      const attrs = cm[1] || '';
      const inner = cm[2] || '';
      const refMatch = /\br="([A-Z]+)\d+"/i.exec(attrs);
      const colIdx = refMatch ? kolomExcelKeIndeks(refMatch[1]) : autoCol;
      autoCol = colIdx + 1;

      const typeMatch = /\bt="([^"]+)"/i.exec(attrs);
      const cellType = typeMatch ? typeMatch[1] : '';
      let val = '';

      if (cellType === 'inlineStr') {
        const parts = [];
        const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let tm;
        while ((tm = tRe.exec(inner)) !== null) parts.push(unescapeXml(tm[1]));
        val = parts.join('');
      } else if (cellType === 's') {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner);
        const idx = vMatch ? parseInt(vMatch[1].trim(), 10) : -1;
        val = (idx >= 0 && idx < sharedStrings.length) ? sharedStrings[idx] : '';
      } else if (cellType === 'b') {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner);
        val = vMatch && vMatch[1].trim() === '1' ? 'YA' : 'TIDAK';
      } else {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner);
        val = vMatch ? unescapeXml(vMatch[1]) : '';
      }

      while (rowArr.length <= colIdx) rowArr.push('');
      rowArr[colIdx] = val;
    }
    if (rowArr.some((c) => String(c || '').trim() !== '')) {
      matrix.push(rowArr);
    }
  }
  return matrix;
}

/**
 * Parse ArrayBuffer file .xlsx menjadi matrix 2D string[][] (otomatis pilih sheet data utama).
 */
export async function parseXlsxBuffer(arrayBuffer, preferredSheetName = '') {
  const files = await ekstrakZipEntries(arrayBuffer);
  const decoder = new TextDecoder('utf-8');

  const ssRaw = files.get('xl/sharedStrings.xml');
  const sharedStrings = ssRaw ? parseSharedStringsXml(decoder.decode(ssRaw)) : [];

  // Petakan sheet dari workbook.xml + workbook.xml.rels
  let targetPath = '';
  const wbRaw = files.get('xl/workbook.xml');
  const relsRaw = files.get('xl/_rels/workbook.xml.rels');

  if (wbRaw && relsRaw) {
    const wbXml = decoder.decode(wbRaw);
    const relsXml = decoder.decode(relsRaw);
    const relMap = new Map();
    const relRe = /<Relationship\b[^>]*\bId="([^"]+)"[^>]*\bTarget="([^"]+)"/g;
    let relM;
    while ((relM = relRe.exec(relsXml)) !== null) {
      relMap.set(relM[1], relM[2]);
    }
    const relReAlt = /<Relationship\b[^>]*\bTarget="([^"]+)"[^>]*\bId="([^"]+)"/g;
    while ((relM = relReAlt.exec(relsXml)) !== null) {
      if (!relMap.has(relM[2])) relMap.set(relM[2], relM[1]);
    }

    const sheetsInfo = [];
    const shRe = /<sheet\b([^>]+)\/?>/g;
    let sm;
    while ((sm = shRe.exec(wbXml)) !== null) {
      const attrs = sm[1];
      const nameM = /\bname="([^"]+)"/i.exec(attrs);
      const ridM = /\br:id="([^"]+)"/i.exec(attrs);
      if (ridM && relMap.has(ridM[1])) {
        const tgt = relMap.get(ridM[1]).replace(/^\/+/, '');
        const fullPath = tgt.startsWith('xl/') ? tgt : `xl/${tgt}`;
        sheetsInfo.push({ name: unescapeXml(nameM ? nameM[1] : ''), path: fullPath });
      }
    }

    if (sheetsInfo.length > 0) {
      const pref = String(preferredSheetName || '').toLowerCase();
      const chosen = (pref && sheetsInfo.find((s) => s.name.toLowerCase().includes(pref)))
        || sheetsInfo.find((s) => !/panduan|petunjuk|guide|readme|info/i.test(s.name))
        || sheetsInfo[0];
      targetPath = chosen.path;
    }
  }

  if (!targetPath || !files.has(targetPath)) {
    targetPath = Array.from(files.keys()).find((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k)) || '';
  }
  if (!targetPath || !files.has(targetPath)) {
    throw new Error('Lembar kerja (worksheet) tidak ditemukan di dalam file .xlsx.');
  }

  const sheetXml = decoder.decode(files.get(targetPath));
  return parseSheetXmlKeMatrix(sheetXml, sharedStrings);
}

/** Parse file SpreadsheetML XML (.xls) menjadi matrix 2D */
function parseSpreadsheetMlXml(xmlText) {
  const matrix = [];
  const wsMatch = /<Worksheet\b[^>]*>([\s\S]*?)<\/Worksheet>/i.exec(xmlText);
  const target = wsMatch ? wsMatch[1] : xmlText;
  const rowRe = /<Row\b[^>]*>([\s\S]*?)<\/Row>/gi;
  let rm;
  while ((rm = rowRe.exec(target)) !== null) {
    const rowArr = [];
    let autoCol = 0;
    const cellRe = /<Cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Cell>)/gi;
    let cm;
    while ((cm = cellRe.exec(rm[1])) !== null) {
      const attrs = cm[1] || '';
      const inner = cm[2] || '';
      const idxM = /\bss:Index="(\d+)"/i.exec(attrs);
      const colIdx = idxM ? Math.max(0, parseInt(idxM[1], 10) - 1) : autoCol;
      autoCol = colIdx + 1;
      const dataM = /<Data\b[^>]*>([\s\S]*?)<\/Data>/i.exec(inner);
      const val = dataM ? unescapeXml(dataM[1]) : '';
      while (rowArr.length <= colIdx) rowArr.push('');
      rowArr[colIdx] = val;
    }
    if (rowArr.some((c) => String(c || '').trim() !== '')) matrix.push(rowArr);
  }
  return matrix;
}

/**
 * Baca file unggahan user (.xlsx, .xls XML/HTML, .csv, .tsv, .txt) menjadi matrix atau raw text.
 */
export async function bacaFileSpreadsheet(file, preferredSheetName = '') {
  const nama = String(file?.name || '').toLowerCase();
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf.slice(0, 4));
  const isZipMagic = head.length >= 2 && head[0] === 0x50 && head[1] === 0x4B;

  if (isZipMagic || nama.endsWith('.xlsx')) {
    const matrix = await parseXlsxBuffer(buf, preferredSheetName);
    return { format: 'xlsx', matrix, text: matrix.map((r) => r.join('\t')).join('\n') };
  }

  const text = new TextDecoder('utf-8').decode(buf);
  if (/^\s*<\?xml/i.test(text) && /<Workbook\b/i.test(text)) {
    const matrix = parseSpreadsheetMlXml(text);
    return { format: 'xls-xml', matrix, text: matrix.map((r) => r.join('\t')).join('\n') };
  }

  return { format: 'text', matrix: null, text };
}
