/* ========================================================================== */
/* 6. LAPISAN DATA                                                            */
/* ========================================================================== */

/** Spreadsheet database (ID disimpan oleh setupDatabase, fallback ke spreadsheet induk). */
function ss_() {
  if (_SS_REQ) return _SS_REQ;
  const id = PropertiesService.getScriptProperties().getProperty('DB_SPREADSHEET_ID');
  const ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) gagal_(KODE.SERVER, 'Database belum disiapkan. Jalankan setupDatabase() terlebih dahulu.');
  _SS_REQ = ss;
  return ss;
}

/** Ambil sheet sesuai SKEMA; otomatis buat sheet & header baru jika belum ada (zero-migration). */
function sheet_(namaSheet) {
  if (!SKEMA[namaSheet]) gagal_(KODE.SERVER, 'Sheet tidak dikenal: ' + namaSheet);
  if (_SHEET_MAP_REQ && _SHEET_MAP_REQ[namaSheet]) return _SHEET_MAP_REQ[namaSheet];
  const ss = ss_();
  if (_SHEET_MAP_REQ && !_SHEET_MAP_REQ.__warmed && typeof ss.getSheets === 'function') {
    _SHEET_MAP_REQ.__warmed = true;
    try {
      const daftarSh = ss.getSheets();
      for (let i = 0; i < daftarSh.length; i++) {
        _SHEET_MAP_REQ[daftarSh[i].getName()] = daftarSh[i];
      }
    } catch (_) { /* abaikan di lingkungan mock */ }
    if (_SHEET_MAP_REQ[namaSheet]) return _SHEET_MAP_REQ[namaSheet];
  }
  let sh = ss.getSheetByName(namaSheet);
  if (!sh) {
    sh = ss.insertSheet(namaSheet);
    const skemaCols = kolomSheet_(namaSheet);
    const cols = skemaCols.map(function (k) { return k[0]; });
    sh.getRange(1, 1, 1, cols.length).setValues([cols]);
    try {
      const a1Teks = [];
      skemaCols.forEach(function (k, idx) {
        if (k[1] !== 'n' && typeof hurufKolom_ === 'function') {
          const h = hurufKolom_(idx + 1);
          a1Teks.push(h + ':' + h);
        }
      });
      if (a1Teks.length && typeof sh.getRangeList === 'function') {
        sh.getRangeList(a1Teks).setNumberFormat('@');
      }
    } catch (_) { /* abaikan di lingkungan mock */ }
  }
  if (_SHEET_MAP_REQ) _SHEET_MAP_REQ[namaSheet] = sh;
  return sh;
}

/** Baca header aktual sheet → { nama: indeks0 }. */
function petaHeader_(sh) {
  const lastCol = sh.getLastColumn();
  if (lastCol < 1) return {};
  const header = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  const peta = {};
  header.forEach(function (h, i) { if (h !== '') peta[String(h)] = i; });
  return peta;
}

/**
 * Ubah nilai JS → nilai sel sesuai tipe kolom.
 * Teks berawalan = + - @ diberi apostrof (cegah formula injection; apostrof
 * tidak ikut tersimpan sebagai nilai sehingga data tetap utuh saat dibaca).
 */
function keSel_(nilai, tipe, namaKolom) {
  if (nilai === undefined || nilai === null) return tipe === 'b' ? 'FALSE' : '';
  switch (tipe) {
    case 'n': {
      if (nilai === '') return '';
      const n = Number(nilai);
      if (!isFinite(n)) gagal_(KODE.VALIDATION, 'Kolom "' + namaKolom + '" harus berupa angka.');
      return n;
    }
    case 'b':
      return nilai === true || String(nilai).toUpperCase() === 'TRUE' ? 'TRUE' : 'FALSE';
    case 'd':
      return nilai instanceof Date ? formatWaktu_(nilai) : amankanTeks_(String(nilai));
    case 'j':
      // Selalu JSON.stringify (termasuk string) agar tipe kembali utuh saat dibaca.
      return amankanTeks_(JSON.stringify(nilai));
    default: {
      let t = String(nilai);
      if (t.length > APP.MAKS_PANJANG_TEKS) t = t.substring(0, APP.MAKS_PANJANG_TEKS);
      return amankanTeks_(t);
    }
  }
}

/** Awali apostrof bila teks berpotensi dibaca sebagai formula. */
function amankanTeks_(t) {
  return /^[=+\-@]/.test(t) ? "'" + t : t;
}

/** Ubah nilai sel → nilai JS sesuai tipe kolom. */
function dariSel_(nilai, tipe) {
  switch (tipe) {
    case 'n':
      return nilai === '' || nilai === null ? 0 : Number(nilai) || 0;
    case 'b':
      return nilai === true || String(nilai).toUpperCase() === 'TRUE';
    case 'd':
      return nilai instanceof Date ? formatWaktu_(nilai) : String(nilai === null ? '' : nilai);
    case 'j':
      if (nilai === '' || nilai === null) return null;
      try { return JSON.parse(String(nilai)); } catch (e) { return String(nilai); }
    default:
      if (nilai instanceof Date) {
        if (nilai.getFullYear() <= 1900) {
          return Utilities.formatDate(nilai, APP.TZ, 'HH:mm');
        }
        return formatWaktu_(nilai);
      }
      return nilai === null ? '' : String(nilai);
  }
}

/**
 * Sheet yang di-cache di CacheService (L2) lintas-request untuk memangkas RPC Google Sheets.
 * Setiap kali ada tambahBaris_/ubahBaris_/hapusLunak_, cache sheet terkait langsung dihapus (0% data basi).
 */
const MASTER_CACHE_SHEETS = Object.freeze({
  Kategori: 180,
  Pegawai: 180,
  Produk: 120,
  Varian: 120,
  Satuan_Konversi: 120,
  Pelanggan: 180,
  Supplier: 180,
  Hadiah: 180,
  Users: 180,
  Tutup_Buku: 300,
  Counter: 300,
  Opname: 90,
  Penjualan: 90,
  Penjualan_Item: 90,
  Penjualan_Bayar: 90,
  Pembelian: 90,
  Pembelian_Item: 90,
  Piutang: 90,
  Hutang: 90,
  Pembayaran: 90,
  Retur: 90,
  Retur_Item: 90,
  Biaya: 90,
  Deposit_Log: 90,
  Shift_Kasir: 60,
  Penawaran: 60,
  Mutasi_Lokasi: 60,
  Barang_Rusak: 60
});

/** Sheet panas berfrekuensi tinggi yang diperbarui write-through di CacheService saat ubahBaris_. */
const HOT_WRITE_THROUGH_CACHE = Object.freeze({
  Counter: 1,
  Produk: 1,
  Varian: 1,
  Pelanggan: 1
});

/** Tandai epoch laporan & sinkronisasi berubah ketika data master/transaksi dimutasi. */
const REPORT_IMPACT_SHEETS = Object.freeze({
  Penjualan: 1, Penjualan_Item: 1, Penjualan_Bayar: 1,
  Pembelian: 1, Pembelian_Item: 1,
  Produk: 1, Varian: 1, Kategori: 1,
  Piutang: 1, Hutang: 1, Pembayaran: 1,
  Retur: 1, Retur_Item: 1, Biaya: 1, Deposit_Log: 1,
  Shift_Kasir: 1, Tutup_Buku: 1, Barang_Rusak: 1,
  Penggajian_Pegawai: 1, Kasbon_Pegawai: 1, Kasbon_Bayar: 1,
  Pelanggan: 1, Supplier: 1
});

function tandaiEpochMutasi_(namaSheet) {
  if (namaSheet === 'Produk' || namaSheet === 'Varian' || namaSheet === 'Satuan_Konversi' || namaSheet === 'Kategori' || namaSheet === 'Pengaturan') {
    cacheHapus_('katalog_publik_v1');
    if (namaSheet !== 'Pengaturan') cacheHapus_('sync_ver_produk');
  }
  if (namaSheet === 'Pelanggan') {
    cacheHapus_('sync_ver_pelanggan');
  }
  if (REPORT_IMPACT_SHEETS[namaSheet]) {
    if (_CACHE_BACA_REQ) delete _CACHE_BACA_REQ.__ep_lap_epoch_v1;
    cacheHapus_('lap_epoch_v1');
  }
}

/** Hapus cache L2 CacheService untuk sheet master saat ada penulisan data. */
function hapusCacheSheetMaster_(namaSheet) {
  if (MASTER_CACHE_SHEETS[namaSheet]) {
    cacheHapus_('sh_v1_' + namaSheet);
  }
  tandaiEpochMutasi_(namaSheet);
}

/** Ambil atau buat token versi epoch di CacheService (L1 in-request + L2 script cache). */
function ambilTokenEpoch_(key, ttlDetik) {
  const l1Key = '__ep_' + key;
  if (_CACHE_BACA_REQ && _CACHE_BACA_REQ[l1Key]) {
    return _CACHE_BACA_REQ[l1Key];
  }
  let tok = cacheAmbil_(key);
  if (!tok) {
    tok = String(Date.now()) + '_' + uuid_().slice(0, 6);
    cacheSimpan_(key, tok, ttlDetik || 21600);
  }
  if (_CACHE_BACA_REQ) _CACHE_BACA_REQ[l1Key] = tok;
  return tok;
}

/** Kemas array objek sheet menjadi format matriks ringkas (~45% lebih kecil di CacheService). */
function kemasCacheMaster_(items, rows) {
  if (!items || !items.length) return { v: 2, c: [], r: [], m: [] };
  const colSet = {};
  for (let i = 0; i < items.length; i++) {
    const keys = Object.keys(items[i]);
    for (let j = 0; j < keys.length; j++) colSet[keys[j]] = 1;
  }
  const cols = Object.keys(colSet);
  const m = new Array(items.length);
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const row = new Array(cols.length);
    for (let j = 0; j < cols.length; j++) {
      const val = it[cols[j]];
      row[j] = val === undefined ? null : val;
    }
    m[i] = row;
  }
  return { v: 2, c: cols, r: rows, m: m };
}

/** Bongkar kembali format matriks v2 (atau format v1 lama) menjadi array objek bertipe + _baris. */
function bongkarCacheMaster_(cached) {
  if (!cached) return null;
  if (cached.v === 2 && Array.isArray(cached.c) && Array.isArray(cached.r) && Array.isArray(cached.m) && cached.r.length === cached.m.length) {
    const cols = cached.c;
    const rows = cached.r;
    const m = cached.m;
    const out = new Array(m.length);
    for (let i = 0; i < m.length; i++) {
      const obj = {};
      const vals = m[i];
      for (let j = 0; j < cols.length; j++) {
        if (vals[j] !== null && vals[j] !== undefined) obj[cols[j]] = vals[j];
      }
      Object.defineProperty(obj, '_baris', { value: rows[i], enumerable: false });
      out[i] = obj;
    }
    return out;
  }
  if (Array.isArray(cached.items) && Array.isArray(cached.rows) && cached.items.length === cached.rows.length) {
    return cached.items.map(function (it, idx) {
      const obj = Object.assign({}, it);
      Object.defineProperty(obj, '_baris', { value: cached.rows[idx], enumerable: false });
      return obj;
    });
  }
  return null;
}

/**
 * Baca semua baris sheet sebagai array objek bertipe.
 * opsi.termasukTerhapus = true untuk ikut membaca baris soft delete.
 * Setiap objek mendapat properti non-enumerable "_baris" (nomor baris sheet).
 */
function bacaSemua_(namaSheet, opsi) {
  opsi = opsi || {};
  const cacheKey = namaSheet + (opsi.termasukTerhapus ? '_semua' : '_aktif');
  if (_CACHE_BACA_REQ && _CACHE_BACA_REQ[cacheKey]) {
    return _CACHE_BACA_REQ[cacheKey];
  }
  if (!opsi.termasukTerhapus && _CACHE_BACA_REQ && _CACHE_BACA_REQ[namaSheet + '_semua']) {
    const aktif = _CACHE_BACA_REQ[namaSheet + '_semua'].filter(function (o) { return !o.deleted; });
    _CACHE_BACA_REQ[cacheKey] = aktif;
    return aktif;
  }

  // L2 CacheService lintas-request untuk sheet master (hemat ~400-1200ms per baca)
  const pakaiCacheMaster = !opsi.termasukTerhapus && !opsi.lewatCache && !!MASTER_CACHE_SHEETS[namaSheet];
  if (pakaiCacheMaster) {
    const cached = cacheAmbil_('sh_v1_' + namaSheet);
    const dipulihkan = bongkarCacheMaster_(cached);
    if (dipulihkan) {
      if (_CACHE_BACA_REQ) _CACHE_BACA_REQ[cacheKey] = dipulihkan;
      return dipulihkan;
    }
  }

  const sh = sheet_(namaSheet);
  const lastRow = sh.getLastRow();
  const lastCol = sh.getLastColumn();
  if (lastRow < 2 || lastCol < 1) {
    if (_CACHE_BACA_REQ) _CACHE_BACA_REQ[cacheKey] = [];
    if (pakaiCacheMaster) cacheSimpan_('sh_v1_' + namaSheet, { v: 2, c: [], r: [], m: [] }, MASTER_CACHE_SHEETS[namaSheet]);
    return [];
  }
  const nilai = sh.getRange(1, 1, lastRow, lastCol).getValues();
  const header = nilai[0].map(String);
  const tipe = tipeKolom_(namaSheet);
  const hasil = [];
  for (let r = 1; r < nilai.length; r++) {
    const baris = nilai[r];
    if (baris[0] === '' || baris[0] === null) continue; // baris kosong
    const obj = {};
    for (let c = 0; c < header.length; c++) {
      const kol = header[c];
      if (!kol || !tipe[kol]) continue; // kolom di luar skema diabaikan
      obj[kol] = dariSel_(baris[c], tipe[kol]);
    }
    if (!opsi.termasukTerhapus && obj.deleted) continue;
    Object.defineProperty(obj, '_baris', { value: r + 1, enumerable: false });
    hasil.push(obj);
  }
  if (_CACHE_BACA_REQ) _CACHE_BACA_REQ[cacheKey] = hasil;
  if (pakaiCacheMaster) {
    cacheSimpan_(
      'sh_v1_' + namaSheet,
      kemasCacheMaster_(hasil, hasil.map(function (o) { return o._baris; })),
      MASTER_CACHE_SHEETS[namaSheet]
    );
  }
  return hasil;
}

/** Cari satu baris berdasarkan id dalam O(1) (null bila tidak ada / terhapus). */
function cariById_(namaSheet, id, opsi) {
  if (!id) return null;
  const cacheKey = namaSheet + (opsi && opsi.termasukTerhapus ? '_semua' : '_aktif');
  const idxKey = '__idx_' + cacheKey;
  if (_CACHE_BACA_REQ && _CACHE_BACA_REQ[idxKey]) {
    return _CACHE_BACA_REQ[idxKey][id] || null;
  }
  const semua = bacaSemua_(namaSheet, opsi);
  const peta = {};
  for (let i = 0; i < semua.length; i++) {
    peta[semua[i].id] = semua[i];
  }
  if (_CACHE_BACA_REQ) _CACHE_BACA_REQ[idxKey] = peta;
  return peta[id] || null;
}

/**
 * Tambah banyak baris sekaligus (satu panggilan setValues).
 * Mengisi id, created_at, updated_at, created_by, deleted otomatis.
 * @return {Object[]} objek yang tersimpan (dengan id).
 */
/**
 * Pastikan seluruh kolom dalam skema terbaru sudah ada di header baris 1 sheet lama
 * (migrasi otomatis tanpa perlu jalankan setupDatabase manual).
 */
function pastikanKolomSkema_(sh, namaSheet) {
  if (_HEADER_CACHE_REQ && _HEADER_CACHE_REQ[namaSheet]) {
    return _HEADER_CACHE_REQ[namaSheet];
  }
  const tipeMap = tipeKolom_(namaSheet);
  const daftarNama = Object.keys(tipeMap);
  const skemaSig = daftarNama.join(',');
  const hdrCacheKey = 'hdr_v1_' + namaSheet;
  const hdrCached = cacheAmbil_(hdrCacheKey);
  if (hdrCached && hdrCached.sig === skemaSig && hdrCached.header) {
    if (_HEADER_CACHE_REQ) _HEADER_CACHE_REQ[namaSheet] = hdrCached.header;
    return hdrCached.header;
  }

  let header = petaHeader_(sh);
  const kurang = daftarNama.filter(function (nama) { return header[nama] === undefined; });
  if (kurang.length) {
    const mulaiKol = sh.getLastColumn() + 1;
    const maksKol = sh.getMaxColumns();
    if (mulaiKol + kurang.length - 1 > maksKol) {
      sh.insertColumnsAfter(maksKol, mulaiKol + kurang.length - 1 - maksKol);
    }
    sh.getRange(1, mulaiKol, 1, kurang.length).setValues([kurang]);
    const maksBaris = Math.max(sh.getMaxRows(), 2);
    kurang.forEach(function (namaKol, idxK) {
      const tKol = tipeMap[namaKol];
      if (tKol !== 'n') {
        try {
          sh.getRange(2, mulaiKol + idxK, maksBaris - 1, 1).setNumberFormat('@');
        } catch (_) { }
      }
    });
    header = petaHeader_(sh);
  }
  if (_HEADER_CACHE_REQ) _HEADER_CACHE_REQ[namaSheet] = header;
  cacheSimpan_(hdrCacheKey, { sig: skemaSig, header: header }, 3600);
  return header;
}

function tambahBaris_(namaSheet, daftar, userId) {
  if (_CACHE_BACA_REQ) {
    delete _CACHE_BACA_REQ[namaSheet + '_aktif'];
    delete _CACHE_BACA_REQ[namaSheet + '_semua'];
    delete _CACHE_BACA_REQ['__idx_' + namaSheet + '_aktif'];
    delete _CACHE_BACA_REQ['__idx_' + namaSheet + '_semua'];
  }
  hapusCacheSheetMaster_(namaSheet);
  if (!daftar || !daftar.length) return [];
  const sh = sheet_(namaSheet);
  const header = pastikanKolomSkema_(sh, namaSheet);
  const lebar = Object.keys(header).reduce(function (m, k) { return Math.max(m, header[k] + 1); }, 0) || sh.getLastColumn();
  const tipe = tipeKolom_(namaSheet);
  const waktu = sekarang_();
  const tersimpan = [];
  const baris = daftar.map(function (input) {
    const obj = Object.assign({}, input);
    obj.id = obj.id || uuid_();
    obj.created_at = waktu;
    obj.updated_at = waktu;
    obj.created_by = userId || obj.created_by || 'sistem';
    obj.deleted = false;
    tersimpan.push(obj);
    const row = new Array(lebar).fill('');
    Object.keys(header).forEach(function (kol) {
      if (tipe[kol]) row[header[kol]] = keSel_(obj[kol], tipe[kol], kol);
    });
    return row;
  });
  const mulai = sh.getLastRow() + 1;
  try {
    sh.getRange(mulai, 1, baris.length, lebar).setValues(baris);
  } catch (errSet) {
    // Hanya cek & tambah baris getMaxRows() saat grid sheet benar-benar penuh (hemat 5-8 RPC per checkout)
    pastikanBaris_(sh, mulai + baris.length - 1);
    sh.getRange(mulai, 1, baris.length, lebar).setValues(baris);
  }
  return tersimpan;
}

/** Pastikan grid sheet memiliki minimal "barisDibutuhkan" baris (tambah 500 cadangan). */
function pastikanBaris_(sh, barisDibutuhkan) {
  const maks = sh.getMaxRows();
  if (barisDibutuhkan > maks) sh.insertRowsAfter(maks, barisDibutuhkan - maks + 500);
}

/**
 * Ubah banyak baris berdasarkan id. perubahan: [{ id, data: {kolom: nilai} }].
 * Kolom id/created_at/created_by tidak bisa diubah. Menulis per baris yang berubah
 * (biasanya sedikit); untuk perubahan massal gunakan tulisUlangKolom_ di fase terkait.
 * @return {Object[]} objek setelah diubah.
 */
function ubahBaris_(namaSheet, perubahan, userId) { // eslint-disable-line no-unused-vars
  if (!perubahan || !perubahan.length) return [];
  const sh = sheet_(namaSheet);
  const header = pastikanKolomSkema_(sh, namaSheet);
  const lebar = Object.keys(header).reduce(function (m, k) { return Math.max(m, header[k] + 1); }, 0) || sh.getLastColumn();
  const tipe = tipeKolom_(namaSheet);

  // Optimasi RPC: cari dulu di baris aktif (hit L1/L2 CacheService ~1ms), baru fallback full-read bila ada ID soft-deleted
  const aktif = bacaSemua_(namaSheet);
  const indeks = {};
  for (let i = 0; i < aktif.length; i++) indeks[aktif[i].id] = aktif[i];
  const perluFullRead = perubahan.some(function (p) { return !indeks[p.id]; });
  if (perluFullRead) {
    const semua = bacaSemua_(namaSheet, { termasukTerhapus: true });
    for (let i = 0; i < semua.length; i++) indeks[semua[i].id] = semua[i];
  }

  const writeThroughMaster = !perluFullRead && !!MASTER_CACHE_SHEETS[namaSheet] && !!HOT_WRITE_THROUGH_CACHE[namaSheet];
  if (_CACHE_BACA_REQ) {
    delete _CACHE_BACA_REQ[namaSheet + '_aktif'];
    delete _CACHE_BACA_REQ[namaSheet + '_semua'];
    delete _CACHE_BACA_REQ['__idx_' + namaSheet + '_aktif'];
    delete _CACHE_BACA_REQ['__idx_' + namaSheet + '_semua'];
  }
  if (writeThroughMaster) {
    tandaiEpochMutasi_(namaSheet);
  } else {
    hapusCacheSheetMaster_(namaSheet);
  }
  const waktu = sekarang_();
  const terlarang = { id: 1, created_at: 1, created_by: 1 };
  const headerKeys = Object.keys(header);

  const hasil = [];
  const rencanaMap = {};
  perubahan.forEach(function (p) {
    const lama = indeks[p.id];
    if (!lama) gagal_(KODE.NOT_FOUND, 'Data tidak ditemukan (' + namaSheet + ').');
    const baru = Object.assign({}, lama);
    Object.defineProperty(baru, '_baris', { value: lama._baris, enumerable: false });
    Object.keys(p.data || {}).forEach(function (k) {
      if (tipe[k] && !terlarang[k]) baru[k] = p.data[k];
    });
    baru.updated_at = waktu;
    // Perbarui indeks agar patch ganda untuk id yang sama dalam 1 batch saling tergabung (tidak saling timpa)
    indeks[p.id] = baru;
    const row = new Array(lebar).fill('');
    for (let c = 0; c < headerKeys.length; c++) {
      const kol = headerKeys[c];
      if (tipe[kol]) row[header[kol]] = keSel_(baru[kol], tipe[kol], kol);
    }
    hasil.push(baru);
    rencanaMap[lama._baris] = { baris: lama._baris, row: row };
  });
  const rencanaTulis = Object.keys(rencanaMap).map(function (k) { return rencanaMap[k]; });

  // Gabungkan baris bersebelahan (contiguous) menjadi 1 panggilan setValues agar memangkas RPC Google Sheets
  rencanaTulis.sort(function (a, b) { return a.baris - b.baris; });
  let idxTulis = 0;
  while (idxTulis < rencanaTulis.length) {
    const mulaiBaris = rencanaTulis[idxTulis].baris;
    const blok = [rencanaTulis[idxTulis].row];
    let akhirBaris = mulaiBaris;
    idxTulis++;
    while (idxTulis < rencanaTulis.length && rencanaTulis[idxTulis].baris === akhirBaris + 1) {
      blok.push(rencanaTulis[idxTulis].row);
      akhirBaris = rencanaTulis[idxTulis].baris;
      idxTulis++;
    }
    sh.getRange(mulaiBaris, 1, blok.length, lebar).setValues(blok);
  }
  if (writeThroughMaster) {
    const aktifBaru = [];
    const rowsBaru = [];
    for (let i = 0; i < aktif.length; i++) {
      const cur = indeks[aktif[i].id];
      if (!cur || cur.deleted) continue;
      aktifBaru.push(cur);
      rowsBaru.push(cur._baris);
    }
    if (_CACHE_BACA_REQ) _CACHE_BACA_REQ[namaSheet + '_aktif'] = aktifBaru;
    cacheSimpan_('sh_v1_' + namaSheet, kemasCacheMaster_(aktifBaru, rowsBaru), MASTER_CACHE_SHEETS[namaSheet]);
  }
  return hasil;
}

/** Soft delete (deleted = TRUE). */
function hapusLunak_(namaSheet, id, userId) { // eslint-disable-line no-unused-vars
  return ubahBaris_(namaSheet, [{ id: id, data: { deleted: true } }], userId)[0];
}

/**
 * Paginasi & pencarian sederhana di memori.
 * @param {Object[]} items  data
 * @param {Object} payload  { page, limit, q }
 * @param {string[]} kolomCari kolom yang dicari untuk q
 */
function paginasi_(items, payload, kolomCari) { // eslint-disable-line no-unused-vars
  payload = payload || {};
  let data = items;
  const q = String(payload.q || '').trim().toLowerCase();
  if (q && kolomCari && kolomCari.length) {
    data = data.filter(function (o) {
      return kolomCari.some(function (k) { return String(o[k] || '').toLowerCase().indexOf(q) !== -1; });
    });
  }
  const limit = Math.min(Math.max(parseInt(payload.limit, 10) || APP.PAGE_LIMIT_DEFAULT, 1), APP.PAGE_LIMIT_MAKS);
  const page = Math.max(parseInt(payload.page, 10) || 1, 1);
  const mulai = (page - 1) * limit;
  return { items: data.slice(mulai, mulai + limit), total: data.length, page: page, limit: limit };
}

/* ========================================================================== */
/* 7. LOCK, CACHE, COUNTER, AUDIT, PENGATURAN                                 */
/* ========================================================================== */

/** Jalankan fn di dalam script lock (re-entrant safe). Lock hanya dilepas pada lapisan terluar. */
function denganKunci_(fn) {
  if (_LOCK_DEPTH_REQ > 0) {
    _LOCK_DEPTH_REQ++;
    try {
      return fn();
    } finally {
      _LOCK_DEPTH_REQ--;
    }
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(APP.LOCK_TIMEOUT_MS)) {
    gagal_(KODE.CONFLICT, 'Server sedang sibuk memproses transaksi lain. Silakan coba lagi.');
  }
  _LOCK_DEPTH_REQ = 1;
  try {
    const hasil = fn();
    SpreadsheetApp.flush();
    return hasil;
  } finally {
    _LOCK_DEPTH_REQ = 0;
    lock.releaseLock();
  }
}

/** Simpan JSON ke cache; otomatis dipecah bila > batas per key (batas aman 600KB agar tidak memenuhi kuota). */
function cacheSimpan_(key, nilai, detik) {
  const cache = CacheService.getScriptCache();
  const teks = JSON.stringify(nilai);
  if (teks.length > 600000) return;
  const durasi = detik || APP.CACHE_DETIK_DEFAULT;
  try {
    if (typeof _CLEARED_CACHE_REQ !== 'undefined' && _CLEARED_CACHE_REQ) {
      delete _CLEARED_CACHE_REQ[key];
    }
    if (teks.length <= APP.CACHE_POTONGAN_BYTE) {
      cache.putAll({ [key]: teks, [key + '__n']: '0' }, durasi);
      return;
    }
    const potongan = {};
    let n = 0;
    for (let i = 0; i < teks.length; i += APP.CACHE_POTONGAN_BYTE) {
      potongan[key + '__' + n] = teks.substring(i, i + APP.CACHE_POTONGAN_BYTE);
      n++;
    }
    potongan[key + '__n'] = String(n);
    cache.putAll(potongan, durasi);
  } catch (err) {
    console.warn('Cache gagal disimpan (' + key + '): ' + err); // cache opsional, jangan gagalkan aksi
  }
}

/** Ambil JSON dari cache dalam 1 RPC untuk entri standar; null bila tidak ada / rusak. */
function cacheAmbil_(key) {
  const cache = CacheService.getScriptCache();
  const awal = cache.getAll([key, key + '__n']);
  const n = awal[key + '__n'];
  if (n === undefined || n === null) return null;
  try {
    if (n === '0') {
      const t = awal[key];
      return t === undefined || t === null ? null : JSON.parse(t);
    }
    const kunci = [];
    for (let i = 0; i < Number(n); i++) kunci.push(key + '__' + i);
    const bagian = cache.getAll(kunci);
    let teks = '';
    for (let j = 0; j < kunci.length; j++) {
      if (bagian[kunci[j]] === undefined) return null; // potongan hilang → anggap kosong
      teks += bagian[kunci[j]];
    }
    return JSON.parse(teks);
  } catch (err) {
    return null;
  }
}

/** Hapus cache (termasuk potongan & cache L1 pengaturan dalam request). */
function cacheHapus_(key) {
  if (key === 'pengaturan' && _CACHE_BACA_REQ) {
    delete _CACHE_BACA_REQ.__pengaturan;
  }
  if (typeof _CLEARED_CACHE_REQ !== 'undefined' && _CLEARED_CACHE_REQ) {
    if (_CLEARED_CACHE_REQ[key]) return;
    _CLEARED_CACHE_REQ[key] = 1;
  }
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get(key + '__n') || 0);
  const kunci = [key, key + '__n'];
  for (let i = 0; i < n; i++) kunci.push(key + '__' + i);
  cache.removeAll(kunci);
}

/**
 * Nomor dokumen berurutan harian: PREFIX-YYYYMMDD-0001.
 * WAJIB dipanggil di dalam denganKunci_ agar tidak ada nomor ganda.
 */
function nomorBerikut_(prefix) {
  const valid = ['INV', 'PB', 'RT', 'OP', 'TK', 'MBR', 'SKU', 'BC', 'PLG', 'EXP', 'DEP', 'SHF', 'RAB', 'TRF', 'RSK', 'PGW', 'SLIP', 'KBN', 'KBB'];
  if (valid.indexOf(prefix) === -1) gagal_(KODE.SERVER, 'Prefix nomor tidak dikenal: ' + prefix);
  const key = prefix + '-' + Utilities.formatDate(new Date(), APP.TZ, 'yyyyMMdd');
  const baris = bacaSemua_('Counter').filter(function (c) { return c.key === key; })[0];
  let nilai;
  if (baris) {
    nilai = baris.nilai + 1;
    ubahBaris_('Counter', [{ id: baris.id, data: { nilai: nilai } }], 'sistem');
  } else {
    nilai = 1;
    tambahBaris_('Counter', [{ key: key, nilai: nilai }], 'sistem');
  }
  return key + '-' + ('000' + nilai).slice(-4);
}

/**
 * Hitung digit checksum EAN-13 (modulo 10).
 * Digit posisi genap (0-based indeks ganjil) dikali 3, posisi ganjil dikali 1.
 */
function hitungChecksumEan13_(str12) {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = parseInt(str12.charAt(i), 10) || 0;
    sum += (i % 2 === 0) ? digit : digit * 3;
  }
  const rem = sum % 10;
  return rem === 0 ? 0 : 10 - rem;
}

/**
 * Generate barcode 13-digit EAN-13 in-house retail GS1 (Prefix 20 + yyMMdd + 4-digit seq + check digit).
 * Format numerik murni 13 digit, 100% kompatibel dengan scanner USB/Bluetooth & kamera.
 */
function barcodeBerikut_() {
  const tglStr = Utilities.formatDate(new Date(), APP.TZ, 'yyMMdd');
  const key = 'BC-' + tglStr;
  const baris = bacaSemua_('Counter').filter(function (c) { return c.key === key; })[0];
  let nilai;
  if (baris) {
    nilai = baris.nilai + 1;
    ubahBaris_('Counter', [{ id: baris.id, data: { nilai: nilai } }], 'sistem');
  } else {
    nilai = 1;
    tambahBaris_('Counter', [{ key: key, nilai: nilai }], 'sistem');
  }
  const seq = ('000' + nilai).slice(-4);
  const raw12 = '20' + tglStr + seq;
  const checksum = hitungChecksumEan13_(raw12);
  return raw12 + String(checksum);
}

/** Catat aksi sensitif ke Log_Audit. Tidak pernah menggagalkan aksi utama. */
function catatAudit_(userId, aksi, modul, refId, detail) {
  try {
    tambahBaris_('Log_Audit', [{
      user_id: userId || 'anonim', aksi: aksi, modul: modul, ref_id: refId || '', detail_json: detail || {}
    }], userId || 'sistem');
  } catch (err) {
    console.error('Gagal mencatat audit: ' + err);
  }
}

/** Hitung faktor pengali poin berdasarkan level member (case-insensitive + kompatibel alias Perak/Silver, Emas/Gold, Platinum). */
function hitungPengaliPoin_(levelNama, pengaturan) {
  const norm = String(levelNama || 'Reguler').trim().toLowerCase();
  const alias = { perak: 'silver', silver: 'silver', emas: 'gold', gold: 'gold', platinum: 'platinum', reguler: 'reguler' };
  const target = alias[norm] || norm;

  const daftar = Array.isArray(pengaturan && pengaturan.level_member) ? pengaturan.level_member : [];
  for (let i = 0; i < daftar.length; i++) {
    const lvl = daftar[i];
    const lvlNorm = String(lvl && lvl.nama || '').trim().toLowerCase();
    const lvlCanonical = alias[lvlNorm] || lvlNorm;
    if (lvlCanonical === target) {
      return Number(lvl.pengali) || 1;
    }
  }
  const bawaan = { reguler: 1, silver: 1.2, gold: 1.5, platinum: 2 };
  return bawaan[target] || 1;
}

/**
 * Evaluasi kenaikan level member berdasarkan total belanja baru.
 * Hanya menaikkan level secara otomatis dan TIDAK PERNAH menurunkan level member yang sudah lebih tinggi.
 */
function evaluasiLevelMember_(levelLama, totalBelanjaBaru, pengaturan) {
  const rankMap = { reguler: 0, silver: 1, perak: 1, gold: 2, emas: 2, platinum: 3 };
  const namaKanonik = { perak: 'Silver', silver: 'Silver', emas: 'Gold', gold: 'Gold', platinum: 'Platinum', reguler: 'Reguler' };

  const lamaRaw = String(levelLama || 'Reguler').trim();
  const lamaKey = lamaRaw.toLowerCase();
  let levelTerbaik = namaKanonik[lamaKey] || lamaRaw || 'Reguler';
  let rankTerbaik = rankMap[lamaKey] !== undefined ? rankMap[lamaKey] : 0;

  const daftar = Array.isArray(pengaturan && pengaturan.level_member) && pengaturan.level_member.length
    ? pengaturan.level_member
    : PENGATURAN_DEFAULT.level_member;

  daftar.forEach(function (lvl) {
    const minBelanja = Number(lvl && lvl.min_belanja) || 0;
    if (totalBelanjaBaru >= minBelanja) {
      const k = String(lvl.nama || '').trim().toLowerCase();
      const r = rankMap[k] !== undefined ? rankMap[k] : 0;
      if (r > rankTerbaik) {
        rankTerbaik = r;
        levelTerbaik = namaKanonik[k] || lvl.nama;
      }
    }
  });
  return levelTerbaik;
}

/** Pengaturan aktif (default + nilai tersimpan), di-cache L1 (in-request 0ms) & L2 (CacheService 1 jam). */
function ambilPengaturan_() {
  if (_CACHE_BACA_REQ && _CACHE_BACA_REQ.__pengaturan) {
    return _CACHE_BACA_REQ.__pengaturan;
  }
  const cache = cacheAmbil_('pengaturan');
  if (cache) {
    if (_CACHE_BACA_REQ) _CACHE_BACA_REQ.__pengaturan = cache;
    return cache;
  }
  const hasil = JSON.parse(JSON.stringify(PENGATURAN_DEFAULT));
  bacaSemua_('Pengaturan').forEach(function (p) { hasil[p.key] = p.value; });
  cacheSimpan_('pengaturan', hasil, 3600);
  if (_CACHE_BACA_REQ) _CACHE_BACA_REQ.__pengaturan = hasil;
  return hasil;
}

/* ========================================================================== */
/* 8. UTILITAS                                                                */
/* ========================================================================== */

function uuid_() { return Utilities.getUuid(); }

function formatWaktu_(tgl) { return Utilities.formatDate(tgl, APP.TZ, APP.FORMAT_WAKTU); }

/** Waktu sekarang WIB "yyyy-MM-dd HH:mm:ss". */
function sekarang_() { return formatWaktu_(new Date()); }

/** SHA-256 → heksadesimal. */
function sha256Hex_(teks) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(teks), Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function buatSalt_() { return uuid_().replace(/-/g, ''); }

/** Hash PIN dengan salt per user. */
function hashPin_(pin, salt) { return sha256Hex_(salt + ':' + String(pin)); }

/** Token sesi acak (64 heks). Yang disimpan di server hanya hash-nya. */
function buatToken_() { return (uuid_() + uuid_()).replace(/-/g, ''); }

/** PIN acak 6 digit dari UUID (sumber acak Google). */
function pinAcak_() {
  const heks = uuid_().replace(/-/g, '').substring(0, 12);
  return ('000000' + (parseInt(heks, 16) % 1000000)).slice(-6);
}

/** Bulatkan qty ke maks 3 digit desimal. */
function bulatQty_(n) { return Math.round(Number(n) * 1000) / 1000; }

/** Subtotal baku: Math.round(qty × harga). */
function hitungSubtotal_(qty, harga) { return Math.round(bulatQty_(qty) * Number(harga)); }

/**
 * HPP rata-rata bergerak per satuan dasar (README aturan 10).
 * Bila stok lama ≤ 0 → HPP baru = harga beli efektif.
 */
function hitungHppBaru_(stokLama, hppLama, qtyMasuk, hargaBeli) {
  stokLama = Number(stokLama) || 0;
  qtyMasuk = Number(qtyMasuk) || 0;
  if (qtyMasuk <= 0) return Math.round(Number(hppLama) || 0);
  if (stokLama <= 0) return Math.round(Number(hargaBeli) || 0);
  return Math.round((stokLama * hppLama + qtyMasuk * hargaBeli) / (stokLama + qtyMasuk));
}

/**
 * Total HPP (COGS) untuk 1 baris Penjualan_Item / Retur_Item.
 * Karena kolom `hpp` menyimpan snapshot HPP per satuan jual (`hppDasar * faktor`),
 * total HPP baris WAJIB dikalikan `qty` (bukan `qty_dasar`) agar penjualan multi-satuan (ROL/DUS/IKAT) 100% akurat.
 */
function hitungTotalHppItem_(it) {
  const hppSatuanJual = Number(it && it.hpp) || 0;
  const qtyJual = Number(it && it.qty) || Number(it && it.qty_dasar) || 0;
  return Math.round(hppSatuanJual * qtyJual);
}

/** HPP per satuan dasar untuk Kartu_Stok & kalkulasi ulang moving-average HPP pada retur multi-satuan (dukung faktor pecahan >= 0.001). */
function hitungHppDasarItem_(it) {
  const hppSatuanJual = Number(it && it.hpp) || 0;
  const faktor = Math.max(0.001, Number(it && it.faktor) || 1);
  return Math.abs(faktor - 1) > 0.0001 ? Math.round(hppSatuanJual / faktor) : Math.round(hppSatuanJual);
}

/** Batas nominal barang bersih nota (total dikurangi ongkir) sebagai acuan status retur penuh 100%. */
function batasBarangNota_(pj) {
  const tot = Math.max(0, Number(pj && pj.total) || 0);
  const ong = Math.max(0, Number(pj && pj.ongkir) || 0);
  const batas = Math.round(tot - ong);
  return batas > 0 ? batas : Math.round(tot);
}

/** Normalisasi nama lokasi stok: hanya 'toko' atau 'gudang'. */
function normalisasiLokasi_(val, bawaan) {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'gudang') return 'gudang';
  if (s === 'toko') return 'toko';
  return bawaan === 'gudang' ? 'gudang' : 'toko';
}

/**
 * Baca posisi stok 2 lokasi (toko + gudang) secara zero-migration.
 * Untuk data lama yang belum memiliki kolom stok_toko/stok_gudang (keduanya 0/kosong tapi stok != 0),
 * seluruh stok lama otomatis dianggap berada di `stok_toko` dan `stok_gudang = 0`.
 */
function bacaStokLokasi_(obj) {
  const total = bulatQty_(Number(obj && obj.stok) || 0);
  const rawToko = obj && obj.stok_toko !== undefined && obj.stok_toko !== '' ? Number(obj.stok_toko) : null;
  const rawGudang = obj && obj.stok_gudang !== undefined && obj.stok_gudang !== '' ? Number(obj.stok_gudang) : null;
  if (rawToko === null && rawGudang === null) {
    return { stok_toko: total, stok_gudang: 0, stok: total };
  }
  const stToko = bulatQty_(rawToko || 0);
  const stGudang = bulatQty_(rawGudang || 0);
  if (stToko === 0 && stGudang === 0 && total !== 0) {
    return { stok_toko: total, stok_gudang: 0, stok: total };
  }
  if (Math.abs((stToko + stGudang) - total) > 0.001) {
    return { stok_toko: bulatQty_(total - stGudang), stok_gudang: stGudang, stok: total };
  }
  return { stok_toko: stToko, stok_gudang: stGudang, stok: bulatQty_(stToko + stGudang) };
}

/** Validator input. Semua melempar VALIDATION dengan pesan Bahasa Indonesia. */
const V_ = {
  teks: function (nilai, label, opsi) {
    opsi = opsi || {};
    const t = nilai === undefined || nilai === null ? '' : String(nilai).trim();
    if (opsi.wajib && !t) gagal_(KODE.VALIDATION, label + ' wajib diisi.');
    if (opsi.min !== undefined && t.length < opsi.min) {
      gagal_(KODE.VALIDATION, label + ' minimal ' + opsi.min + ' karakter.');
    }
    const maks = opsi.maks || 200;
    if (t.length > maks) gagal_(KODE.VALIDATION, label + ' maksimal ' + maks + ' karakter.');
    if (opsi.pola && t && !opsi.pola.test(t)) gagal_(KODE.VALIDATION, label + ' tidak valid.');
    return t;
  },
  angka: function (nilai, label, opsi) {
    opsi = opsi || {};
    if ((nilai === '' || nilai === undefined || nilai === null) && !opsi.wajib) return opsi.bawaan || 0;
    const n = Number(nilai);
    if (nilai === '' || nilai === null || !isFinite(n)) gagal_(KODE.VALIDATION, label + ' harus berupa angka.');
    if (opsi.min !== undefined && n < opsi.min) gagal_(KODE.VALIDATION, label + ' minimal ' + opsi.min + '.');
    if (opsi.max !== undefined && n > opsi.max) gagal_(KODE.VALIDATION, label + ' maksimal ' + opsi.max + '.');
    return n;
  },
  nonNegatif: function (nilai, label, opsi) {
    return V_.angka(nilai, label, Object.assign({ min: 0 }, opsi || {}));
  },
  positif: function (nilai, label, opsi) {
    return V_.angka(nilai, label, Object.assign({ min: 1 }, opsi || {}));
  },
  /** Rupiah: integer ≥ 0. */
  rupiah: function (nilai, label, opsi) {
    const n = V_.angka(nilai, label, Object.assign({ min: 0 }, opsi || {}));
    if (!Number.isInteger(n)) gagal_(KODE.VALIDATION, label + ' harus bilangan bulat Rupiah.');
    return n;
  },
  /** Qty: > 0, maks 3 digit desimal. */
  qty: function (nilai, label, opsi) {
    const n = V_.angka(nilai, label, Object.assign({ wajib: true }, opsi || {}));
    if (n <= 0) gagal_(KODE.VALIDATION, label + ' harus lebih dari 0.');
    if (Math.abs(n * 1000 - Math.round(n * 1000)) > 1e-6) {
      gagal_(KODE.VALIDATION, label + ' maksimal 3 angka di belakang koma.');
    }
    return bulatQty_(n);
  },
  /** Qty boleh nol: >= 0, maks 3 digit desimal (cth: stok opname fisik kosong). */
  qtyNol: function (nilai, label, opsi) {
    const n = V_.angka(nilai, label, Object.assign({ wajib: true, min: 0 }, opsi || {}));
    if (Math.abs(n * 1000 - Math.round(n * 1000)) > 1e-6) {
      gagal_(KODE.VALIDATION, label + ' maksimal 3 angka di belakang koma.');
    }
    return bulatQty_(n);
  },
  pilihan: function (nilai, label, daftar) {
    if (daftar.indexOf(nilai) === -1) gagal_(KODE.VALIDATION, label + ' harus salah satu dari: ' + daftar.join(', ') + '.');
    return nilai;
  },
  pin: function (nilai) {
    return V_.teks(nilai, 'PIN', { wajib: true, maks: 6, pola: /^\d{6}$/ });
  }
};

/* ========================================================================== */
/* 9. HANDLER AKSI                                                            */
/* ========================================================================== */

/** sistem.ping — cek koneksi & kesiapan database (publik, tanpa data sensitif). */
function aksiSistemPing_() {
  let dbSiap = false;
  let versiSkemaDb = null;
  try {
    const ss = ss_();
    // 1 RPC getSheets() jauh lebih cepat daripada 30 panggilan getSheetByName()
    const namaAda = {};
    ss.getSheets().forEach(function (sh) { namaAda[sh.getName()] = true; });
    // Zero-migration auto-provisioning: bila DB inti sudah siap, otomatis buat sheet baru dari SKEMA
    const intiAda = Boolean(namaAda.Users && namaAda.Pengaturan && namaAda.Produk && namaAda.Penjualan);
    if (intiAda) {
      const kurang = Object.keys(SKEMA).filter(function (n) { return !namaAda[n]; });
      if (kurang.length > 0) {
        denganKunci_(function () {
          kurang.forEach(function (n) {
            sheet_(n);
            namaAda[n] = true;
          });
        });
      }
    }
    dbSiap = Object.keys(SKEMA).every(function (n) { return !!namaAda[n]; });
    if (dbSiap) versiSkemaDb = ambilPengaturan_().versi_skema;
  } catch (err) {
    dbSiap = false;
  }
  return {
    pesan: 'pong',
    nama: APP.NAMA,
    versi: APP.VERSI,
    versi_skema: APP.VERSI_SKEMA,
    versi_skema_db: versiSkemaDb,
    total_sheet: Object.keys(SKEMA).length,
    db_siap: dbSiap,
    waktu_server: sekarang_()
  };
}

/** Parse string waktu WIB ("yyyy-MM-dd HH:mm:ss" atau ISO) ke epoch ms secara independen dari timezone server. */
function parseWaktuWibMs_(str) {
  if (!str) return NaN;
  const s = String(str).trim();
  if (!s) return NaN;
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) return new Date(s).getTime();
  return new Date(s.replace(' ', 'T') + '+07:00').getTime();
}

/** Bersihkan sesi kedaluwarsa di sheet Sesi agar verifikasi login tetap ringan. */
function bersihkanSesiKedaluwarsa_() {
  const sekarangMs = Date.now();
  const semuaSesi = bacaSemua_('Sesi');
  const perubahan = [];
  semuaSesi.forEach(function (s) {
    if (!s.kedaluwarsa) return;
    const tExp = parseWaktuWibMs_(s.kedaluwarsa);
    if (isFinite(tExp) && tExp < sekarangMs) {
      perubahan.push({ id: s.id, data: { deleted: true } });
    }
  });
  if (perubahan.length) {
    ubahBaris_('Sesi', perubahan, 'sistem');
  }
  return perubahan.length;
}

/**
 * Perbaiki otomatis anomali data historis Penjualan (kolom bayar pada nota tempo/cicilan
 * dan status_antar pada nota kirim yang sudah diretur penuh).
 */
function sinkronkanDataHistorisPenjualan_(userId) {
  const semuaPj = bacaSemua_('Penjualan');
  const piutangByPj = {};
  bacaSemua_('Piutang').forEach(function (pt) {
    if (!pt.deleted && pt.penjualan_id) piutangByPj[pt.penjualan_id] = pt;
  });
  const returByPj = {};
  bacaSemua_('Retur').forEach(function (rt) {
    if (!rt.deleted && rt.tipe === 'jual' && rt.status === 'disetujui' && rt.ref_id) {
      returByPj[rt.ref_id] = (returByPj[rt.ref_id] || 0) + (Number(rt.total) || 0);
    }
  });

  const perbaikan = [];
  semuaPj.forEach(function (pj) {
    if (pj.deleted || pj.status !== 'final') return;
    const tot = Number(pj.total) || 0;
    const patch = {};
    const pt = piutangByPj[pj.id];
    const retTot = Math.round(returByPj[pj.id] || 0);
    const batasReturPenuh = batasBarangNota_(pj);
    const isReturPenuh = batasReturPenuh > 0 && retTot >= batasReturPenuh;

    if (pt) {
      const dpAwal = Math.max(0, tot - (Number(pt.total) || 0));
      const bayarSeharusnya = isReturPenuh ? 0 : Math.min(tot, Math.round(dpAwal + (Number(pt.terbayar) || 0)));
      if (Math.round(Number(pj.bayar) || 0) !== bayarSeharusnya) {
        patch.bayar = bayarSeharusnya;
        patch.kembalian = 0;
      }
    }
    if (isReturPenuh && pj.pengiriman === 'dikirim' && String(pj.status_antar || '').toLowerCase() !== 'diretur') {
      patch.status_antar = 'diretur';
    }
    if (Object.keys(patch).length > 0) {
      perbaikan.push({ id: pj.id, data: patch });
    }
  });

  if (perbaikan.length > 0) {
    ubahBaris_('Penjualan', perbaikan, userId || 'sistem');
  }
  return perbaikan.length;
}

/** sistem.maintenance — Segarkan cache server, bersihkan sesi kedaluwarsa, & cek kesehatan DB (Owner/Admin). */
function aksiSistemMaintenance_(ctx) {
  const namaMaster = Object.keys(MASTER_CACHE_SHEETS);
  namaMaster.forEach(function (n) { cacheHapus_('sh_v1_' + n); });
  cacheHapus_('pengaturan');

  const sesiDibersihkan = bersihkanSesiKedaluwarsa_();
  const notaDiperbaiki = sinkronkanDataHistorisPenjualan_(ctx.user.id);

  const ringkasan = {
    produk: bacaSemua_('Produk', { lewatCache: true }).length,
    kategori: bacaSemua_('Kategori', { lewatCache: true }).length,
    pelanggan: bacaSemua_('Pelanggan', { lewatCache: true }).length,
    penjualan: bacaSemua_('Penjualan').length,
    pembelian: bacaSemua_('Pembelian').length,
    sesi_aktif: bacaSemua_('Sesi').length
  };

  catatAudit_(ctx.user.id, 'sistem_maintenance', 'SISTEM', '', {
    cache_dibersihkan: namaMaster.length,
    sesi_dibersihkan: sesiDibersihkan,
    nota_diperbaiki: notaDiperbaiki
  });

  return {
    pesan: notaDiperbaiki > 0
      ? ('Perawatan server berhasil & ' + notaDiperbaiki + ' nota historis disinkronkan.')
      : 'Perawatan server dan penyegaran cache berhasil.',
    cache_dibersihkan: namaMaster.length,
    sesi_dibersihkan: sesiDibersihkan,
    nota_diperbaiki: notaDiperbaiki,
    ringkasan_db: ringkasan,
    waktu_server: sekarang_()
  };
}

/** sistem.backup — Ekspor snapshot lengkap seluruh sheet database (Khusus Owner, data sensitif disensor). */
function aksiSistemBackup_(ctx) {
  const namaSheets = Object.keys(SKEMA);
  const sheetsData = {};
  const ringkasan = {};
  let totalBaris = 0;

  namaSheets.forEach(function (nama) {
    let rows = [];
    try {
      rows = bacaSemua_(nama);
    } catch (_) {
      rows = [];
    }
    if (nama === 'Users' || nama === 'Pegawai') {
      rows = rows.map(function (u) {
        const salin = Object.assign({}, u);
        delete salin.pin_hash;
        delete salin.salt;
        return salin;
      });
    } else if (nama === 'Sesi') {
      rows = rows.map(function (s) {
        const salin = Object.assign({}, s);
        delete salin.token_hash;
        return salin;
      });
    }
    sheetsData[nama] = rows;
    ringkasan[nama] = rows.length;
    totalBaris += rows.length;
  });

  const cfg = ambilPengaturan_();
  catatAudit_(ctx.user.id, 'sistem_backup', 'SISTEM', '', {
    total_sheet: namaSheets.length,
    total_baris: totalBaris
  });

  return {
    versi: APP.VERSI,
    versi_skema: APP.VERSI_SKEMA,
    waktu_backup: sekarang_(),
    dibuat_oleh: ctx.user.nama || ctx.user.username || ctx.user.id,
    toko: {
      nama: cfg.toko_nama || 'Toko',
      alamat: cfg.toko_alamat || '',
      hp: cfg.toko_hp || ''
    },
    total_sheet: namaSheets.length,
    total_baris: totalBaris,
    ringkasan: ringkasan,
    sheets: sheetsData
  };
}

/**
 * Kosongkan seluruh baris data (baris 2..akhir) pada satu sheet dengan aman
 * tanpa menghapus header baris 1 dan tanpa error frozen-row.
 */
function kosongkanIsiSheet_(namaSheet) {
  if (_CACHE_BACA_REQ) {
    delete _CACHE_BACA_REQ[namaSheet + '_aktif'];
    delete _CACHE_BACA_REQ[namaSheet + '_semua'];
    delete _CACHE_BACA_REQ['__idx_' + namaSheet + '_aktif'];
    delete _CACHE_BACA_REQ['__idx_' + namaSheet + '_semua'];
  }
  hapusCacheSheetMaster_(namaSheet);
  const sh = ss_().getSheetByName(namaSheet);
  if (!sh) return 0;
  const lastRow = sh.getLastRow();
  const lastCol = sh.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return 0;
  const jmlBaris = lastRow - 1;
  const rng = sh.getRange(2, 1, jmlBaris, lastCol);
  if (typeof rng.clearContent === 'function') {
    rng.clearContent();
  } else {
    const kosong = [];
    for (let r = 0; r < jmlBaris; r++) {
      const baris = [];
      for (let c = 0; c < lastCol; c++) baris.push('');
      kosong.push(baris);
    }
    rng.setValues(kosong);
  }
  return jmlBaris;
}

/**
 * sistem.resetGoLive — Bersihkan data simulasi/demo untuk memulai operasional nyata (Khusus Owner).
 * Pengaman 3 lapis:
 *  1. RBAC Owner-only + LockService (`tulis: true`)
 *  2. Wajib verifikasi PIN Owner aktif + kata konfirmasi 'RESET'
 *  3. Otomatis membuat cadangan penuh ke Google Drive sebelum menghapus 1 baris pun
 *
 * Mode:
 *  - 'transaksi_saja' (default): Hapus 22 sheet transaksi & log, reset counter nota, nolkan poin/belanja/deposit pelanggan,
 *    pertahankan 100% Users, Sesi, Pengaturan/Logo, Kategori, Produk, Varian, Satuan_Konversi, Supplier, Pelanggan, Hadiah.
 *    Opsi stok: 'nolkan' (stok=0, HPP/harga utuh) | 'pertahankan' (stok tetap + tulis ulang STOK-AWAL di Kartu_Stok).
 *  - 'reset_total': Hapus transaksi + seluruh master data; sisakan hanya Users, Sesi, dan Pengaturan/Logo Toko.
 */
function aksiSistemResetGoLive_(ctx) {
  const p = ctx.payload || {};
  const mode = String(p.mode || 'transaksi_saja').trim().toLowerCase();
  const opsiStok = String(p.opsi_stok || 'nolkan').trim().toLowerCase();
  const konfirmasi = String(p.konfirmasi_teks || '').trim().toUpperCase();
  const pinOwner = V_.pin(p.pin_owner);

  if (mode !== 'transaksi_saja' && mode !== 'reset_total') {
    gagal_(KODE.VALIDATION, 'Mode reset tidak valid. Pilih "transaksi_saja" atau "reset_total".');
  }
  if (opsiStok !== 'nolkan' && opsiStok !== 'pertahankan') {
    gagal_(KODE.VALIDATION, 'Opsi stok tidak valid. Pilih "nolkan" atau "pertahankan".');
  }
  if (konfirmasi !== 'RESET') {
    gagal_(KODE.VALIDATION, 'Ketik kata konfirmasi "RESET" dengan tepat untuk melanjutkan.');
  }

  // Verifikasi PIN Owner langsung dari sheet Users
  const ownerRow = cariById_('Users', ctx.user.id);
  if (!ownerRow || ownerRow.deleted || ownerRow.role !== ROLE.OWNER) {
    gagal_(KODE.FORBIDDEN, 'Hanya akun Owner aktif yang diizinkan menjalankan Reset Go-Live.');
  }
  if (hashPin_(pinOwner, ownerRow.salt) !== ownerRow.pin_hash) {
    gagal_(KODE.VALIDATION, 'PIN Owner salah. Reset dibatalkan demi keamanan data.');
  }

  // Lapisan Pengaman #3: Auto-Backup otomatis ke Google Drive sebelum menghapus data
  let backupInfo = { nama: '', file_id: '', dilewati: false };
  if (typeof DriveApp !== 'undefined' && typeof DriveApp.getFileById === 'function' && typeof DriveApp.getFoldersByName === 'function' && typeof backupSekarang === 'function') {
    try {
      const b = backupSekarang({ diam: true });
      backupInfo = { nama: b.nama || '', file_id: b.file_id || '', dilewati: false };
    } catch (errBackup) {
      gagal_(KODE.SERVER, 'Auto-backup Google Drive sebelum reset gagal: ' + (errBackup && errBackup.message ? errBackup.message : errBackup) + '. Data tidak diubah.');
    }
  } else {
    backupInfo = { nama: 'Auto-backup (lingkungan uji lokal)', file_id: '', dilewati: true };
  }

  const SHEET_TRANSAKSI = [
    'Penjualan', 'Penjualan_Item', 'Penjualan_Bayar',
    'Pembelian', 'Pembelian_Item',
    'Piutang', 'Hutang', 'Pembayaran',
    'Poin_Log', 'Deposit_Log', 'Penukaran_Hadiah',
    'Kartu_Stok', 'Opname', 'Retur', 'Retur_Item',
    'Biaya', 'Shift_Kasir', 'Penawaran', 'Tutup_Buku',
    'Mutasi_Lokasi', 'Barang_Rusak',
    'Absensi_Pegawai', 'Penggajian_Pegawai', 'Kasbon_Pegawai', 'Kasbon_Bayar', 'Log_Audit'
  ];

  const SHEET_MASTER = [
    'Kategori', 'Produk', 'Varian', 'Satuan_Konversi',
    'Pelanggan', 'Supplier', 'Hadiah', 'Pegawai'
  ];

  let totalBarisDihapus = 0;
  let sheetDibersihkan = 0;

  SHEET_TRANSAKSI.forEach(function (nama) {
    const n = kosongkanIsiSheet_(nama);
    totalBarisDihapus += n;
    sheetDibersihkan++;
  });

  // Tangani Counter: pada transaksi_saja pertahankan counter master (SKU, BARCODE, PLG) agar tidak bentrok
  if (mode === 'reset_total') {
    totalBarisDihapus += kosongkanIsiSheet_('Counter');
    sheetDibersihkan++;
    SHEET_MASTER.forEach(function (nama) {
      totalBarisDihapus += kosongkanIsiSheet_(nama);
      sheetDibersihkan++;
    });
  } else {
    const semuaCounter = bacaSemua_('Counter', { lewatCache: true });
    const counterMaster = semuaCounter.filter(function (c) {
      const k = String(c.key || '').toUpperCase();
      return k.indexOf('SKU') === 0 || k.indexOf('BC-') === 0 || k.indexOf('BARCODE') === 0 ||
        k.indexOf('PLG') === 0 || k.indexOf('MBR') === 0 || k.indexOf('PGW') === 0;
    });
    kosongkanIsiSheet_('Counter');
    if (counterMaster.length > 0) {
      tambahBaris_('Counter', counterMaster.map(function (c) {
        return { key: c.key, nilai: Number(c.nilai || 0) };
      }), ctx.user.id);
    }
    sheetDibersihkan++;
  }

  let produkDipertahankan = 0;
  let stokAwalDicatat = 0;

  if (mode === 'transaksi_saja') {
    // Reset saldo transaksional Pelanggan (poin, total_belanja, saldo_deposit, level) — profil/HP/limit tetap utuh!
    const semuaPel = bacaSemua_('Pelanggan', { lewatCache: true });
    const patchPel = [];
    semuaPel.forEach(function (pl) {
      if (Number(pl.poin || 0) !== 0 || Number(pl.total_belanja || 0) !== 0 || Number(pl.saldo_deposit || 0) !== 0 || (pl.level && pl.level !== 'Reguler')) {
        patchPel.push({
          id: pl.id,
          data: {
            poin: 0,
            total_belanja: 0,
            saldo_deposit: 0,
            level: pl.tipe === 'member' ? 'Reguler' : (pl.level || 'Reguler')
          }
        });
      }
    });
    if (patchPel.length > 0) ubahBaris_('Pelanggan', patchPel, ctx.user.id);

    const semuaPrd = bacaSemua_('Produk', { lewatCache: true });
    const semuaVar = bacaSemua_('Varian', { lewatCache: true });
    produkDipertahankan = semuaPrd.length;

    if (opsiStok === 'nolkan') {
      const patchPrd = semuaPrd
        .filter(function (pr) { return Number(pr.stok || 0) !== 0 || Number(pr.stok_toko || 0) !== 0 || Number(pr.stok_gudang || 0) !== 0; })
        .map(function (pr) { return { id: pr.id, data: { stok: 0, stok_toko: 0, stok_gudang: 0 } }; });
      if (patchPrd.length > 0) ubahBaris_('Produk', patchPrd, ctx.user.id);

      const patchVar = semuaVar
        .filter(function (vr) { return Number(vr.stok || 0) !== 0 || Number(vr.stok_toko || 0) !== 0 || Number(vr.stok_gudang || 0) !== 0; })
        .map(function (vr) { return { id: vr.id, data: { stok: 0, stok_toko: 0, stok_gudang: 0 } }; });
      if (patchVar.length > 0) ubahBaris_('Varian', patchVar, ctx.user.id);
    } else {
      // Opsi 'pertahankan': catat ulang saldo stok saat ini sebagai STOK-AWAL Go-Live bersih di Kartu_Stok
      const rowsKartuAwal = [];
      const varByPrd = {};
      semuaVar.forEach(function (vr) {
        if (!varByPrd[vr.produk_id]) varByPrd[vr.produk_id] = [];
        varByPrd[vr.produk_id].push(vr);
      });

      semuaPrd.forEach(function (pr) {
        if (pr.punya_varian && varByPrd[pr.id] && varByPrd[pr.id].length > 0) {
          varByPrd[pr.id].forEach(function (vr) {
            const lv = bacaStokLokasi_(vr);
            const hppV = Number(vr.hpp || pr.hpp || 0);
            if (lv.stok_toko > 0) {
              rowsKartuAwal.push({
                produk_id: pr.id,
                varian_id: vr.id,
                tipe: 'koreksi',
                lokasi: 'toko',
                qty: lv.stok_toko,
                saldo: lv.stok_toko,
                saldo_toko: lv.stok_toko,
                saldo_gudang: 0,
                hpp: hppV,
                ref_id: 'STOK-AWAL-GOLIVE',
                user_id: ctx.user.id,
                keterangan: 'Saldo stok awal Toko Go-Live (dipertahankan dari master)'
              });
            }
            if (lv.stok_gudang > 0) {
              rowsKartuAwal.push({
                produk_id: pr.id,
                varian_id: vr.id,
                tipe: 'koreksi',
                lokasi: 'gudang',
                qty: lv.stok_gudang,
                saldo: lv.stok,
                saldo_toko: lv.stok_toko,
                saldo_gudang: lv.stok_gudang,
                hpp: hppV,
                ref_id: 'STOK-AWAL-GOLIVE',
                user_id: ctx.user.id,
                keterangan: 'Saldo stok awal Gudang Go-Live (dipertahankan dari master)'
              });
            }
          });
        } else {
          const lp = bacaStokLokasi_(pr);
          const hppP = Number(pr.hpp || 0);
          if (lp.stok_toko > 0) {
            rowsKartuAwal.push({
              produk_id: pr.id,
              varian_id: '',
              tipe: 'koreksi',
              lokasi: 'toko',
              qty: lp.stok_toko,
              saldo: lp.stok_toko,
              saldo_toko: lp.stok_toko,
              saldo_gudang: 0,
              hpp: hppP,
              ref_id: 'STOK-AWAL-GOLIVE',
              user_id: ctx.user.id,
              keterangan: 'Saldo stok awal Toko Go-Live (dipertahankan dari master)'
            });
          }
          if (lp.stok_gudang > 0) {
            rowsKartuAwal.push({
              produk_id: pr.id,
              varian_id: '',
              tipe: 'koreksi',
              lokasi: 'gudang',
              qty: lp.stok_gudang,
              saldo: lp.stok,
              saldo_toko: lp.stok_toko,
              saldo_gudang: lp.stok_gudang,
              hpp: hppP,
              ref_id: 'STOK-AWAL-GOLIVE',
              user_id: ctx.user.id,
              keterangan: 'Saldo stok awal Gudang Go-Live (dipertahankan dari master)'
            });
          }
        }
      });

      if (rowsKartuAwal.length > 0) {
        tambahBaris_('Kartu_Stok', rowsKartuAwal, ctx.user.id);
        stokAwalDicatat = rowsKartuAwal.length;
      }
    }
  }

  // Bersihkan seluruh cache L1 & L2 agar seluruh klien menerima kondisi bersih 100%
  _CACHE_BACA_REQ = {};
  Object.keys(MASTER_CACHE_SHEETS).forEach(function (n) { cacheHapus_('sh_v1_' + n); });
  cacheHapus_('pengaturan');

  catatAudit_(ctx.user.id, 'sistem_reset_golive', 'SISTEM', '', {
    mode: mode,
    opsi_stok: mode === 'transaksi_saja' ? opsiStok : 'n/a',
    sheet_dibersihkan: sheetDibersihkan,
    baris_dihapus: totalBarisDihapus,
    produk_dipertahankan: produkDipertahankan,
    stok_awal_dicatat: stokAwalDicatat,
    backup_nama: backupInfo.nama
  });

  const pesanUtama = mode === 'reset_total'
    ? 'Reset Total Pabrik selesai! Database kini bersih dari nol (Akun & Identitas/Logo Toko tetap utuh).'
    : ('Persiapan Go-Live selesai! Seluruh transaksi simulasi dibersihkan, ' + produkDipertahankan + ' produk master tetap utuh (' + (opsiStok === 'nolkan' ? 'stok di-nol-kan ke 0' : ('stok dipertahankan & ' + stokAwalDicatat + ' saldo awal dicatat ke Kartu Stok')) + ').');

  return {
    pesan: pesanUtama,
    mode: mode,
    opsi_stok: opsiStok,
    sheet_dibersihkan: sheetDibersihkan,
    baris_dihapus: totalBarisDihapus,
    produk_dipertahankan: produkDipertahankan,
    stok_awal_dicatat: stokAwalDicatat,
    backup_nama: backupInfo.nama,
    backup_file_id: backupInfo.file_id,
    waktu_server: sekarang_()
  };
}

/**
 * cekPeriodeTerkunci_ — Pastikan tanggal transaksi tidak berada pada bulan yang sudah ditutup buku (terkunci).
 * Jika terkunci, melempar error FORBIDDEN agar angka laporan bulan lalu tetap utuh & tidak berubah.
 */
function cekPeriodeTerkunci_(tanggalStr) {
  const ym = String(tanggalStr || sekarang_()).substring(0, 7);
  if (!/^\d{4}-\d{2}$/.test(ym)) return;
  let daftarTutup = [];
  try {
    daftarTutup = bacaSemua_('Tutup_Buku');
  } catch (_) {
    return;
  }
  const terkunci = daftarTutup.some(function (tb) {
    return !tb.deleted && tb.tipe === 'bulanan' && tb.periode === ym && tb.status === 'terkunci';
  });
  if (terkunci) {
    gagal_(KODE.FORBIDDEN, 'PERIODE_TERKUNCI: Periode bulan ' + ym + ' sudah ditutup buku (terkunci). Hubungi Owner untuk membuka kunci periode terlebih dahulu.');
  }
}
