/**
 * POS KASIR TOKO BANGUNAN — SERVER MASTER LISENSI MULTI-TOKO (Google Apps Script)
 * ================================================================================
 * Proyek Apps Script TERPISAH khusus Super Admin untuk mengelola langganan klien:
 * - 1 Spreadsheet Google Sheets khusus daftar klien & riwayat pembayaran langganan
 * - Aktivasi klien pakai Kode Toko (mis. TB-BERKAH01) tanpa klien melihat URL GAS
 * - Kontrol masa aktif otomatis: Aktif, Peringatan H-7, Masa Tenggang 3 Hari (H+0..H+3),
 *   Terkunci Otomatis (H+4+), Suspend instan, & Lifetime
 * - Panel Super Admin ber-PIN 6 digit terenkripsi (SHA-256 + salt)
 *
 * Cara Pasang (3 Menit):
 * 1. Buat Google Spreadsheet baru bernama "Master Lisensi POS Kasir Toko".
 * 2. Buka Extensions > Apps Script, tempel seluruh isi file ini ke Code.gs.
 * 3. Di Project Settings set Time zone = Asia/Jakarta.
 * 4. Pilih fungsi `setupMasterLisensi` lalu klik Run & izinkan akses.
 *    CATAT PIN SUPER ADMIN 6 DIGIT yang tampil di Execution Log / dialog.
 * 5. Deploy > New deployment > Web app > Execute as: Me > Who has access: Anyone.
 * 6. Salin URL Web App (.../exec) lalu masukkan di aplikasi POS menu #/lisensi-admin
 *    atau isi ke `LICENSE_SERVER_URL` pada `frontend/js/config.js`.
 */

const LIS_SKEMA = {
  Klien_Lisensi: [
    'id', 'kode_toko', 'nama_toko', 'nama_owner', 'hp_owner', 'alamat',
    'api_url', 'paket', 'status', 'mulai_pada', 'berakhir_pada',
    'grace_hari', 'maks_user', 'catatan', 'terakhir_cek', 'created_at', 'updated_at'
  ],
  Riwayat_Bayar_Lisensi: [
    'id', 'kode_toko', 'nama_toko', 'paket', 'durasi_hari', 'nominal',
    'metode', 'catatan', 'berakhir_sebelum', 'berakhir_sesudah', 'created_at'
  ],
  Konfig_Lisensi: ['key', 'value']
};

const LIS_KONFIG_DEFAULT = {
  wa_support: '6285733242474',
  nama_penyedia: 'POS Kasir Toko Bangunan — TB. PUTRI UTAMA TEKNIK',
  default_grace_hari: '3'
};

const LIS_CACHE_TTL_SEC = 300;
const LIS_CACHE_KEY_KONFIG = 'lis_cache_konfig_v1';
const LIS_CACHE_KEY_KLIEN = 'lis_cache_klien_v1';

function lisSs_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function lisSekarangIso_() {
  return Utilities.formatDate(new Date(), 'Asia/Jakarta', "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
}

function lisHariIniWib_() {
  return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
}

function lisTambahHari_(ymdStr, jumlahHari) {
  const baseStr = ymdStr && /^\d{4}-\d{2}-\d{2}$/.test(ymdStr) ? ymdStr : lisHariIniWib_();
  const base = new Date(baseStr + 'T12:00:00+07:00');
  const hasil = new Date(base.getTime() + Math.round(Number(jumlahHari || 0)) * 86400000);
  return Utilities.formatDate(hasil, 'Asia/Jakarta', 'yyyy-MM-dd');
}

function lisFormatYmd_(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, 'Asia/Jakarta', 'yyyy-MM-dd');
  }
  const s = String(val === undefined || val === null ? '' : val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return s;
}

function lisFormatIso_(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, 'Asia/Jakarta', "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
  }
  return String(val === undefined || val === null ? '' : val).trim();
}

function lisSelisihHari_(ymdTarget, ymdSekarang) {
  const t1 = new Date(ymdTarget + 'T00:00:00Z').getTime();
  const t2 = new Date(ymdSekarang + 'T00:00:00Z').getTime();
  return Math.round((t1 - t2) / 86400000);
}

function lisHash_(pin, salt) {
  const raw = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(salt) + '::' + String(pin),
    Utilities.Charset.UTF_8
  );
  return raw.map(function (b) {
    const h = (b < 0 ? b + 256 : b).toString(16);
    return h.length === 1 ? '0' + h : h;
  }).join('');
}

function lisUuid_() {
  return Utilities.getUuid();
}

const LIS_KOLOM_NUM = {
  grace_hari: true,
  maks_user: true,
  durasi_hari: true,
  nominal: true
};

/** Proteksi formula injection Sheets (=, +, -, @) pada sel teks. */
function lisAmankanTeks_(val) {
  if (typeof val !== 'string') return val;
  if (/^[=+\-@]/.test(val)) return "'" + val;
  return val;
}

const LIS_KOLOM_YMD = {
  mulai_pada: true,
  berakhir_pada: true,
  berakhir_sebelum: true,
  berakhir_sesudah: true
};

function lisFormatBarisTulis_(cols, obj) {
  return cols.map(function (c) {
    const v = obj[c];
    if (LIS_KOLOM_NUM[c]) return v;
    if (v instanceof Date) {
      return lisAmankanTeks_(LIS_KOLOM_YMD[c] ? lisFormatYmd_(v) : lisFormatIso_(v));
    }
    return lisAmankanTeks_(v === undefined || v === null ? '' : String(v));
  });
}

function lisPastikanSheet_(nama) {
  const ss = lisSs_();
  let sh = ss.getSheetByName(nama);
  const cols = LIS_SKEMA[nama];
  if (!sh) {
    sh = ss.insertSheet(nama);
    sh.getRange(1, 1, 1, cols.length).setValues([cols]);
    sh.getRange(1, 1, 1, cols.length).setFontWeight('bold').setBackground('#1e293b').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    const maksBaris = typeof sh.getMaxRows === 'function' ? Math.max(sh.getMaxRows(), 2) : 1000;
    cols.forEach(function (c, idx) {
      if (!LIS_KOLOM_NUM[c]) {
        try { sh.getRange(2, idx + 1, maksBaris - 1, 1).setNumberFormat('@'); } catch (_) { }
      }
    });
  }
  return sh;
}

function lisBacaSemua_(nama) {
  const sh = lisPastikanSheet_(nama);
  const lastRow = sh.getLastRow();
  const cols = LIS_SKEMA[nama];
  if (lastRow <= 1) return [];
  const vals = sh.getRange(2, 1, lastRow - 1, cols.length).getValues();
  return vals.map(function (row, idx) {
    const obj = { _row: idx + 2 };
    cols.forEach(function (c, i) { obj[c] = row[i]; });
    return obj;
  }).filter(function (o) {
    return o[cols[0]] !== '' && o[cols[0]] !== null && o[cols[0]] !== undefined;
  });
}

function lisBacaKonfig_() {
  try {
    const cachedStr = CacheService.getScriptCache().get(LIS_CACHE_KEY_KONFIG);
    if (cachedStr) {
      const parsed = JSON.parse(cachedStr);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (_) { }

  const rows = lisBacaSemua_('Konfig_Lisensi');
  const map = Object.assign({}, LIS_KONFIG_DEFAULT);
  rows.forEach(function (r) {
    if (r.key) map[String(r.key)] = String(r.value === undefined || r.value === null ? '' : r.value);
  });
  try {
    CacheService.getScriptCache().put(LIS_CACHE_KEY_KONFIG, JSON.stringify(map), LIS_CACHE_TTL_SEC);
  } catch (_) { }
  return map;
}

function lisInvalidasiCacheKonfig_() {
  try {
    const c = CacheService.getScriptCache();
    if (typeof c.remove === 'function') c.remove(LIS_CACHE_KEY_KONFIG);
    else c.put(LIS_CACHE_KEY_KONFIG, '', 1);
  } catch (_) { }
}

function lisInvalidasiCacheKlien_() {
  try {
    const c = CacheService.getScriptCache();
    if (typeof c.remove === 'function') c.remove(LIS_CACHE_KEY_KLIEN);
    else c.put(LIS_CACHE_KEY_KLIEN, '', 1);
  } catch (_) { }
}

function lisBacaKlienCached_() {
  try {
    const cachedStr = CacheService.getScriptCache().get(LIS_CACHE_KEY_KLIEN);
    if (cachedStr) {
      const parsed = JSON.parse(cachedStr);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (_) { }

  const rows = lisBacaSemua_('Klien_Lisensi').map(function (k) {
    return {
      _row: k._row,
      id: String(k.id || ''),
      kode_toko: String(k.kode_toko || ''),
      nama_toko: String(k.nama_toko || ''),
      nama_owner: String(k.nama_owner || ''),
      hp_owner: String(k.hp_owner || ''),
      alamat: String(k.alamat || ''),
      api_url: String(k.api_url || ''),
      paket: String(k.paket || ''),
      status: String(k.status || ''),
      mulai_pada: lisFormatYmd_(k.mulai_pada),
      berakhir_pada: lisFormatYmd_(k.berakhir_pada),
      grace_hari: k.grace_hari,
      maks_user: k.maks_user,
      catatan: String(k.catatan || ''),
      terakhir_cek: lisFormatIso_(k.terakhir_cek),
      created_at: lisFormatIso_(k.created_at),
      updated_at: lisFormatIso_(k.updated_at)
    };
  });
  try {
    const json = JSON.stringify(rows);
    if (json.length < 95000) {
      CacheService.getScriptCache().put(LIS_CACHE_KEY_KLIEN, json, LIS_CACHE_TTL_SEC);
    }
  } catch (_) { }
  return rows;
}

function lisSetKonfig_(pasangan) {
  const sh = lisPastikanSheet_('Konfig_Lisensi');
  const rows = lisBacaSemua_('Konfig_Lisensi');
  const rowMap = {};
  rows.forEach(function (r) { rowMap[String(r.key)] = r._row; });

  Object.keys(pasangan).forEach(function (k) {
    const val = lisAmankanTeks_(String(pasangan[k] === undefined || pasangan[k] === null ? '' : pasangan[k]));
    if (rowMap[k]) {
      const cell = sh.getRange(rowMap[k], 2);
      try { cell.setNumberFormat('@'); } catch (_) { }
      cell.setValue(val);
    } else {
      sh.appendRow([k, val]);
    }
  });
  lisInvalidasiCacheKonfig_();
}

/**
 * Jalankan fungsi ini 1× setelah menempelkan Code.gs di Spreadsheet Master Lisensi.
 */
function setupMasterLisensi() {
  Object.keys(LIS_SKEMA).forEach(function (nama) {
    lisPastikanSheet_(nama);
  });

  const konfig = lisBacaKonfig_();
  let pinBaru = null;
  const toSave = {};

  Object.keys(LIS_KONFIG_DEFAULT).forEach(function (k) {
    if (!konfig[k]) toSave[k] = LIS_KONFIG_DEFAULT[k];
  });

  if (!konfig.admin_pin_hash || !konfig.admin_pin_salt) {
    pinBaru = String(Math.floor(100000 + Math.random() * 900000));
    const salt = lisUuid_().replace(/-/g, '').slice(0, 16);
    toSave.admin_pin_salt = salt;
    toSave.admin_pin_hash = lisHash_(pinBaru, salt);
  }

  if (Object.keys(toSave).length > 0) {
    lisSetKonfig_(toSave);
  }

  const pesan = pinBaru
    ? 'Master Lisensi siap! CATAT PIN SUPER ADMIN ANDA (hanya tampil sekali): ' + pinBaru
    : 'Master Lisensi siap! (PIN Super Admin sudah terpasang sebelumnya.)';
  Logger.log(pesan);
  try {
    SpreadsheetApp.getUi().alert(pesan);
  } catch (_) { }
  return { ok: true, pesan: pesan, pin_awal: pinBaru };
}

/**
 * Jalankan manual di editor Apps Script bila perlu membuka kunci lockout brute-force Super Admin.
 */
function resetAdminLockout() {
  const cache = CacheService.getScriptCache();
  cache.remove('lis_adm_lock');
  cache.remove('lis_adm_fail');
  Logger.log('Lockout Super Admin berhasil direset.');
  return { ok: true };
}

function lisNormalisasiKode_(kode) {
  return String(kode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
}

function lisHitungStatusKlien_(klien, konfig) {
  const hariIni = lisHariIniWib_();
  const paket = String(klien.paket || 'bulanan').trim().toLowerCase();
  const statusManual = String(klien.status || 'aktif').trim().toLowerCase();
  const defaultGrace = lisParseNonNegatif_(konfig.default_grace_hari, 3);
  const graceHari = lisParseNonNegatif_(klien.grace_hari, defaultGrace);
  const berakhirPada = klien.berakhir_pada instanceof Date
    ? Utilities.formatDate(klien.berakhir_pada, 'Asia/Jakarta', 'yyyy-MM-dd')
    : String(klien.berakhir_pada || '').trim().slice(0, 10);

  if (statusManual && statusManual !== 'aktif') {
    return {
      paket: paket,
      status: statusManual,
      fase: statusManual === 'suspend' ? 'suspend' : 'nonaktif',
      diizinkan: false,
      berakhir_pada: berakhirPada,
      sisa_hari: null,
      grace_hari: graceHari,
      sisa_tenggang: 0,
      pesan: 'Akses toko ini sedang ditangguhkan oleh administrator. Hubungi Admin via WhatsApp untuk aktivasi kembali.'
    };
  }

  if (paket === 'lifetime') {
    return {
      paket: 'lifetime',
      status: 'aktif',
      fase: 'aktif',
      diizinkan: true,
      berakhir_pada: '',
      sisa_hari: null,
      grace_hari: graceHari,
      sisa_tenggang: graceHari,
      pesan: 'Lisensi aktif selamanya (Lifetime).'
    };
  }

  if (!berakhirPada || !/^\d{4}-\d{2}-\d{2}$/.test(berakhirPada)) {
    return {
      paket: paket,
      status: 'aktif',
      fase: 'expired',
      diizinkan: false,
      berakhir_pada: '',
      sisa_hari: -999,
      grace_hari: graceHari,
      sisa_tenggang: 0,
      pesan: 'Tanggal masa aktif belum ditetapkan oleh Admin. Hubungi Admin untuk mengaktifkan langganan.'
    };
  }

  const sisaHari = lisSelisihHari_(berakhirPada, hariIni);
  if (sisaHari > 7) {
    return {
      paket: paket,
      status: 'aktif',
      fase: 'aktif',
      diizinkan: true,
      berakhir_pada: berakhirPada,
      sisa_hari: sisaHari,
      grace_hari: graceHari,
      sisa_tenggang: graceHari,
      pesan: 'Langganan aktif hingga ' + berakhirPada + '.'
    };
  }

  if (sisaHari >= 0) {
    return {
      paket: paket,
      status: 'aktif',
      fase: 'peringatan',
      diizinkan: true,
      berakhir_pada: berakhirPada,
      sisa_hari: sisaHari,
      grace_hari: graceHari,
      sisa_tenggang: graceHari,
      pesan: sisaHari === 0
        ? 'Masa aktif langganan berakhir hari ini (' + berakhirPada + '). Segera perpanjang agar akses tidak terkunci.'
        : 'Masa aktif langganan berakhir dalam ' + sisaHari + ' hari (' + berakhirPada + ').'
    };
  }

  const lewatHari = Math.abs(sisaHari);
  if (lewatHari <= graceHari) {
    const sisaTenggang = Math.max(0, graceHari - lewatHari);
    return {
      paket: paket,
      status: 'aktif',
      fase: 'tenggang',
      diizinkan: true,
      berakhir_pada: berakhirPada,
      sisa_hari: sisaHari,
      grace_hari: graceHari,
      sisa_tenggang: sisaTenggang,
      pesan: 'Masa aktif telah lewat ' + lewatHari + ' hari (Masa Tenggang — tersisa ' + sisaTenggang + ' hari sebelum terkunci otomatis).'
    };
  }

  return {
    paket: paket,
    status: 'aktif',
    fase: 'expired',
    diizinkan: false,
    berakhir_pada: berakhirPada,
    sisa_hari: sisaHari,
    grace_hari: graceHari,
    sisa_tenggang: 0,
    pesan: 'Masa langganan berakhir pada ' + berakhirPada + ' dan masa tenggang ' + graceHari + ' hari telah habis. Data toko Anda 100% aman — hubungi Admin untuk perpanjangan.'
  };
}

function lisVersiTokenAdmin_() {
  const konfig = lisBacaKonfig_();
  return String(parseInt(konfig.admin_token_ver, 10) || 1);
}

function lisVerifikasiAdminToken_(token) {
  const t = String(token || '').trim();
  if (!t) return false;
  const cache = CacheService.getScriptCache();
  const ver = lisVersiTokenAdmin_();
  return cache.get('lis_adm_' + ver + '_' + t) === '1';
}

function lisRespon_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return lisRespon_({ ok: true, service: 'pos-kasir-master-lisensi', waktu_server: lisSekarangIso_() });
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const req = JSON.parse(raw);
    const action = String(req.action || '').trim();
    const adminToken = String(req.admin_token || req.token || '').trim();
    const p = req.payload || {};

    if (action === 'lisensi.ping') {
      const konfig = lisBacaKonfig_();
      return lisRespon_({
        ok: true,
        data: {
          service: 'pos-kasir-master-lisensi',
          nama_penyedia: konfig.nama_penyedia,
          wa_support: konfig.wa_support,
          waktu_server: lisSekarangIso_()
        }
      });
    }

    if (action === 'lisensi.cek') {
      return lisRespon_({ ok: true, data: lisAksiCek_(p) });
    }

    if (action === 'admin.login') {
      const loginLock = LockService.getScriptLock();
      loginLock.waitLock(10000);
      try {
        return lisRespon_({ ok: true, data: lisAksiAdminLogin_(p) });
      } finally {
        loginLock.releaseLock();
      }
    }

    // Semua aksi admin.* di bawah ini wajib token Super Admin valid
    if (!lisVerifikasiAdminToken_(adminToken)) {
      return lisRespon_({ ok: false, code: 'AUTH_INVALID', error: 'Sesi Super Admin tidak valid atau sudah berakhir. Silakan masuk ulang.' });
    }

    if (action === 'admin.listKlien') {
      return lisRespon_({ ok: true, data: lisAksiAdminListKlien_(p) });
    }
    if (action === 'admin.riwayatBayar') {
      return lisRespon_({ ok: true, data: lisAksiAdminRiwayatBayar_(p) });
    }
    if (action === 'admin.konfig') {
      return lisRespon_({ ok: true, data: lisAksiAdminGetKonfig_() });
    }

    // Operasi tulis memakai LockService
    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      if (action === 'admin.simpanKlien') {
        return lisRespon_({ ok: true, data: lisAksiAdminSimpanKlien_(p) });
      }
      if (action === 'admin.perpanjang') {
        return lisRespon_({ ok: true, data: lisAksiAdminPerpanjang_(p) });
      }
      if (action === 'admin.setStatus') {
        return lisRespon_({ ok: true, data: lisAksiAdminSetStatus_(p) });
      }
      if (action === 'admin.hapusKlien') {
        return lisRespon_({ ok: true, data: lisAksiAdminHapusKlien_(p) });
      }
      if (action === 'admin.simpanKonfig') {
        return lisRespon_({ ok: true, data: lisAksiAdminSimpanKonfig_(p) });
      }
      if (action === 'admin.gantiPin') {
        return lisRespon_({ ok: true, data: lisAksiAdminGantiPin_(p) });
      }
    } finally {
      lock.releaseLock();
    }

    return lisRespon_({ ok: false, code: 'NOT_FOUND', error: 'Aksi tidak dikenal: ' + action });
  } catch (err) {
    return lisRespon_({
      ok: false,
      code: err && err.code ? err.code : 'SERVER',
      error: err && err.message ? err.message : String(err)
    });
  }
}

function lisGagal_(code, msg) {
  const e = new Error(msg);
  e.code = code;
  throw e;
}

function lisAksiCek_(p) {
  const kode = lisNormalisasiKode_(p.kode_toko);
  if (!kode) lisGagal_('VALIDATION', 'Kode Toko wajib diisi.');

  const konfig = lisBacaKonfig_();
  const semua = lisBacaKlienCached_();
  const klien = semua.find(function (k) {
    return lisNormalisasiKode_(k.kode_toko) === kode;
  });

  if (!klien) {
    lisGagal_('NOT_FOUND', 'Kode Toko "' + kode + '" tidak terdaftar. Periksa kembali kode dari Admin.');
  }

  const st = lisHitungStatusKlien_(klien, konfig);

  // Perbarui kolom terakhir_cek maksimal 1× per jam dengan lock cepat & verifikasi ulang baris agar aman dari hapus paralel
  try {
    const cache = CacheService.getScriptCache();
    const touchKey = 'lis_chk_' + kode;
    if (!cache.get(touchKey)) {
      const touchLock = LockService.getScriptLock();
      if (touchLock.tryLock(600)) {
        try {
          if (!cache.get(touchKey)) {
            const sh = lisPastikanSheet_('Klien_Lisensi');
            const colKode = LIS_SKEMA.Klien_Lisensi.indexOf('kode_toko') + 1;
            const colIdx = LIS_SKEMA.Klien_Lisensi.indexOf('terakhir_cek') + 1;
            if (klien._row <= sh.getLastRow() && lisNormalisasiKode_(sh.getRange(klien._row, colKode).getValue()) === kode) {
              sh.getRange(klien._row, colIdx).setValue(lisSekarangIso_());
              cache.put(touchKey, '1', 3600);
            }
          }
        } finally {
          touchLock.releaseLock();
        }
      }
    }
  } catch (_) { }

  return {
    kode_toko: lisNormalisasiKode_(klien.kode_toko),
    nama_toko: String(klien.nama_toko || ''),
    nama_owner: String(klien.nama_owner || ''),
    api_url: st.diizinkan ? String(klien.api_url || '').trim() : '',
    paket: st.paket,
    status: st.status,
    fase: st.fase,
    diizinkan: st.diizinkan,
    berakhir_pada: st.berakhir_pada,
    sisa_hari: st.sisa_hari,
    grace_hari: st.grace_hari,
    sisa_tenggang: st.sisa_tenggang,
    maks_user: Math.max(0, parseInt(klien.maks_user, 10) || 0),
    wa_support: konfig.wa_support,
    nama_penyedia: konfig.nama_penyedia,
    pesan: st.pesan,
    waktu_server: lisSekarangIso_()
  };
}

function lisParseNonNegatif_(val, fallback) {
  if (val === '' || val === null || val === undefined) return fallback;
  const n = parseInt(val, 10);
  return isNaN(n) ? fallback : Math.max(0, n);
}

function lisAksiAdminLogin_(p) {
  const pin = String(p.pin || '').trim();
  if (!/^\d{6}$/.test(pin)) {
    lisGagal_('VALIDATION', 'PIN Super Admin harus 6 digit angka.');
  }

  const konfig = lisBacaKonfig_();
  if (!konfig.admin_pin_hash || !konfig.admin_pin_salt) {
    lisGagal_('CONFIG_MISSING', 'Master Lisensi belum diinisialisasi. Jalankan fungsi setupMasterLisensi() di Apps Script.');
  }

  // Proteksi brute-force: kunci 15 menit setelah 5x salah PIN berturut-turut
  const cache = CacheService.getScriptCache();
  const lockKey = 'lis_adm_lock';
  const failKey = 'lis_adm_fail';
  if (cache.get(lockKey)) {
    lisGagal_('AUTH_LOCKED', 'Terlalu banyak percobaan PIN salah. Tunggu 15 menit lalu coba kembali.');
  }

  if (lisHash_(pin, konfig.admin_pin_salt) !== konfig.admin_pin_hash) {
    const gagalKe = (parseInt(cache.get(failKey) || '0', 10) || 0) + 1;
    if (gagalKe >= 5) {
      cache.put(lockKey, '1', 900); // 15 menit
      cache.put(failKey, '0', 60);
      lisGagal_('AUTH_LOCKED', 'PIN salah 5 kali berturut-turut. Login Super Admin dikunci sementara 15 menit.');
    } else {
      cache.put(failKey, String(gagalKe), 900);
      lisGagal_('AUTH_INVALID', 'PIN Super Admin salah (percobaan ' + gagalKe + ' dari 5).');
    }
  }

  cache.put(failKey, '0', 60);
  const ver = lisVersiTokenAdmin_();
  const token = lisUuid_().replace(/-/g, '') + lisUuid_().replace(/-/g, '').slice(0, 12);
  cache.put('lis_adm_' + ver + '_' + token, '1', 21600); // 6 jam

  return {
    admin_token: token,
    wa_support: konfig.wa_support,
    nama_penyedia: konfig.nama_penyedia,
    default_grace_hari: lisParseNonNegatif_(konfig.default_grace_hari, 3)
  };
}

function lisAksiAdminGetKonfig_() {
  const konfig = lisBacaKonfig_();
  return {
    wa_support: konfig.wa_support,
    nama_penyedia: konfig.nama_penyedia,
    default_grace_hari: lisParseNonNegatif_(konfig.default_grace_hari, 3)
  };
}

function lisAksiAdminSimpanKonfig_(p) {
  const update = {};
  if (p.wa_support !== undefined) update.wa_support = String(p.wa_support || '').replace(/\D/g, '');
  if (p.nama_penyedia !== undefined) update.nama_penyedia = String(p.nama_penyedia || '').trim();
  if (p.default_grace_hari !== undefined) update.default_grace_hari = String(Math.max(0, parseInt(p.default_grace_hari, 10) || 0));
  lisSetKonfig_(update);
  return lisAksiAdminGetKonfig_();
}

function lisAksiAdminGantiPin_(p) {
  const pinLama = String(p.pin_lama || '').trim();
  const pinBaru = String(p.pin_baru || '').trim();
  if (!/^\d{6}$/.test(pinLama) || !/^\d{6}$/.test(pinBaru)) {
    lisGagal_('VALIDATION', 'PIN lama dan PIN baru wajib 6 digit angka.');
  }
  const konfig = lisBacaKonfig_();
  if (lisHash_(pinLama, konfig.admin_pin_salt) !== konfig.admin_pin_hash) {
    lisGagal_('WRONG_PIN', 'PIN lama tidak cocok.');
  }
  const saltBaru = lisUuid_().replace(/-/g, '').slice(0, 16);
  const verBaru = String((parseInt(konfig.admin_token_ver, 10) || 1) + 1);
  lisSetKonfig_({
    admin_pin_salt: saltBaru,
    admin_pin_hash: lisHash_(pinBaru, saltBaru),
    admin_token_ver: verBaru
  });
  // Terbitkan token baru untuk sesi pemanggil saat ini sementara seluruh token lama otomatis dicabut
  const tokenBaru = lisUuid_().replace(/-/g, '') + lisUuid_().replace(/-/g, '').slice(0, 12);
  CacheService.getScriptCache().put('lis_adm_' + verBaru + '_' + tokenBaru, '1', 21600);
  return { ok: true, admin_token: tokenBaru };
}

function lisAksiAdminListKlien_(p) {
  const konfig = lisBacaKonfig_();
  const semua = lisBacaSemua_('Klien_Lisensi');
  const riwayat = lisBacaSemua_('Riwayat_Bayar_Lisensi');
  const bulanIni = lisHariIniWib_().slice(0, 7);

  let omzetBulanIni = 0;
  riwayat.forEach(function (r) {
    if (lisFormatIso_(r.created_at).slice(0, 7) === bulanIni) {
      const nom = Number(r.nominal);
      if (isFinite(nom) && nom > 0) omzetBulanIni += nom;
    }
  });

  const ringkasan = { total: 0, aktif: 0, peringatan: 0, tenggang: 0, terkunci: 0, lifetime: 0, omzet_bulan_ini: omzetBulanIni };

  const items = semua.map(function (k) {
    const st = lisHitungStatusKlien_(k, konfig);
    ringkasan.total++;
    if (st.paket === 'lifetime' && st.diizinkan) ringkasan.lifetime++;
    if (st.fase === 'aktif') ringkasan.aktif++;
    else if (st.fase === 'peringatan') ringkasan.peringatan++;
    else if (st.fase === 'tenggang') ringkasan.tenggang++;
    else ringkasan.terkunci++;

    return {
      id: String(k.id),
      kode_toko: lisNormalisasiKode_(k.kode_toko),
      nama_toko: String(k.nama_toko || ''),
      nama_owner: String(k.nama_owner || ''),
      hp_owner: String(k.hp_owner || ''),
      alamat: String(k.alamat || ''),
      api_url: String(k.api_url || ''),
      paket: st.paket,
      status: st.status,
      fase: st.fase,
      diizinkan: st.diizinkan,
      mulai_pada: lisFormatYmd_(k.mulai_pada),
      berakhir_pada: st.berakhir_pada,
      sisa_hari: st.sisa_hari,
      grace_hari: st.grace_hari,
      sisa_tenggang: st.sisa_tenggang,
      maks_user: Math.max(0, parseInt(k.maks_user, 10) || 0),
      catatan: String(k.catatan || ''),
      terakhir_cek: lisFormatIso_(k.terakhir_cek),
      created_at: lisFormatIso_(k.created_at)
    };
  });

  const q = String(p.q || '').trim().toLowerCase();
  const filter = String(p.filter_status || 'semua').trim().toLowerCase();
  const filtered = items.filter(function (it) {
    if (filter === 'aktif' && it.fase !== 'aktif') return false;
    if (filter === 'perlu_perhatian' && it.fase !== 'peringatan' && it.fase !== 'tenggang') return false;
    if (filter === 'terkunci' && it.diizinkan) return false;
    if (filter === 'lifetime' && it.paket !== 'lifetime') return false;
    if (q) {
      const hay = (it.kode_toko + ' ' + it.nama_toko + ' ' + it.nama_owner + ' ' + it.hp_owner).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });

  filtered.sort(function (a, b) {
    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });

  return { items: filtered, ringkasan: ringkasan, konfig: lisAksiAdminGetKonfig_() };
}

function lisAksiAdminSimpanKlien_(p) {
  const idEdit = String(p.id || '').trim();
  const kode = lisNormalisasiKode_(p.kode_toko);
  const namaToko = String(p.nama_toko || '').trim();
  const apiUrl = String(p.api_url || '').trim();
  if (!kode || kode.length < 3) lisGagal_('VALIDATION', 'Kode Toko minimal 3 karakter (huruf/angka, cth: TB-BERKAH01).');
  if (!namaToko) lisGagal_('VALIDATION', 'Nama Toko wajib diisi.');
  if (!apiUrl || !/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/i.test(apiUrl)) {
    lisGagal_('VALIDATION', 'URL Web App Apps Script klien harus valid (diawali https://script.google.com/macros/s/.../exec).');
  }

  const semua = lisBacaSemua_('Klien_Lisensi');
  const duplikat = semua.find(function (k) {
    return lisNormalisasiKode_(k.kode_toko) === kode && String(k.id) !== idEdit;
  });
  if (duplikat) {
    lisGagal_('CONFLICT', 'Kode Toko "' + kode + '" sudah digunakan oleh "' + duplikat.nama_toko + '".');
  }

  const targetEdit = idEdit ? semua.find(function (k) { return String(k.id) === idEdit; }) : null;
  if (idEdit && !targetEdit) lisGagal_('NOT_FOUND', 'Data klien tidak ditemukan.');

  const konfig = lisBacaKonfig_();
  const defaultGrace = lisParseNonNegatif_(konfig.default_grace_hari, 3);
  const paketRaw = p.paket !== undefined && String(p.paket).trim() !== ''
    ? String(p.paket).trim().toLowerCase()
    : (targetEdit ? String(targetEdit.paket || 'bulanan').trim().toLowerCase() : 'bulanan');
  const paket = ['trial', 'bulanan', 'tahunan', 'lifetime'].indexOf(paketRaw) !== -1 ? paketRaw : 'bulanan';
  const statusRaw = p.status !== undefined && String(p.status).trim() !== ''
    ? String(p.status).trim().toLowerCase()
    : (targetEdit ? String(targetEdit.status || 'aktif').trim().toLowerCase() : 'aktif');
  const status = statusRaw === 'aktif' ? 'aktif' : 'suspend';
  const graceHari = p.grace_hari !== undefined && p.grace_hari !== '' && p.grace_hari !== null
    ? lisParseNonNegatif_(p.grace_hari, defaultGrace)
    : (targetEdit ? lisParseNonNegatif_(targetEdit.grace_hari, defaultGrace) : defaultGrace);
  const maksUserInput = p.maks_user !== undefined ? Math.max(0, parseInt(p.maks_user || '0', 10) || 0) : null;
  const hariIni = lisHariIniWib_();
  let berakhirPada = paket === 'lifetime'
    ? ''
    : (p.berakhir_pada !== undefined && String(p.berakhir_pada || '').trim() !== ''
      ? String(p.berakhir_pada).trim().slice(0, 10)
      : (targetEdit ? lisFormatYmd_(targetEdit.berakhir_pada) : ''));
  if (paket !== 'lifetime' && !/^\d{4}-\d{2}-\d{2}$/.test(berakhirPada)) {
    const defaultDurasi = paket === 'trial' ? 14 : (paket === 'tahunan' ? 365 : 30);
    berakhirPada = lisTambahHari_(hariIni, defaultDurasi);
  }

  const sh = lisPastikanSheet_('Klien_Lisensi');
  const cols = LIS_SKEMA.Klien_Lisensi;
  const now = lisSekarangIso_();

  if (targetEdit) {
    const target = targetEdit;
    const updated = {
      id: target.id,
      kode_toko: kode,
      nama_toko: namaToko,
      nama_owner: p.nama_owner !== undefined ? String(p.nama_owner || '').trim() : String(target.nama_owner || ''),
      hp_owner: p.hp_owner !== undefined ? String(p.hp_owner || '').trim() : String(target.hp_owner || ''),
      alamat: p.alamat !== undefined ? String(p.alamat || '').trim() : String(target.alamat || ''),
      api_url: apiUrl,
      paket: paket,
      status: status,
      mulai_pada: lisFormatYmd_(target.mulai_pada) || hariIni,
      berakhir_pada: berakhirPada,
      grace_hari: graceHari,
      maks_user: maksUserInput !== null ? maksUserInput : Math.max(0, parseInt(target.maks_user, 10) || 0),
      catatan: p.catatan !== undefined ? String(p.catatan || '').trim() : String(target.catatan || ''),
      terakhir_cek: lisFormatIso_(target.terakhir_cek),
      created_at: lisFormatIso_(target.created_at) || now,
      updated_at: now
    };
    sh.getRange(target._row, 1, 1, cols.length).setValues([lisFormatBarisTulis_(cols, updated)]);
    lisInvalidasiCacheKlien_();
    return { klien: updated };
  }

  const baru = {
    id: lisUuid_(),
    kode_toko: kode,
    nama_toko: namaToko,
    nama_owner: String(p.nama_owner || '').trim(),
    hp_owner: String(p.hp_owner || '').trim(),
    alamat: String(p.alamat || '').trim(),
    api_url: apiUrl,
    paket: paket,
    status: status,
    mulai_pada: hariIni,
    berakhir_pada: berakhirPada,
    grace_hari: graceHari,
    maks_user: maksUserInput !== null ? maksUserInput : 0,
    catatan: String(p.catatan || '').trim(),
    terakhir_cek: '',
    created_at: now,
    updated_at: now
  };
  sh.appendRow(lisFormatBarisTulis_(cols, baru));
  lisInvalidasiCacheKlien_();
  return { klien: baru };
}

function lisAksiAdminPerpanjang_(p) {
  const id = String(p.id || '').trim();
  const semua = lisBacaSemua_('Klien_Lisensi');
  const target = semua.find(function (k) { return String(k.id) === id; });
  if (!target) lisGagal_('NOT_FOUND', 'Data klien tidak ditemukan.');

  const paket = ['trial', 'bulanan', 'tahunan', 'lifetime'].indexOf(String(p.paket || '').toLowerCase()) !== -1
    ? String(p.paket).toLowerCase()
    : 'bulanan';
  let durasiHari = 0;
  if (paket !== 'lifetime') {
    const rawDurasi = p.durasi_hari === '' || p.durasi_hari === undefined || p.durasi_hari === null ? 30 : parseInt(p.durasi_hari, 10);
    if (isNaN(rawDurasi) || rawDurasi < 1) {
      lisGagal_('VALIDATION', 'Durasi perpanjangan minimal 1 hari untuk paket non-lifetime.');
    }
    durasiHari = rawDurasi;
  }
  const rawNominal = p.nominal === '' || p.nominal === undefined || p.nominal === null ? 0 : Number(p.nominal);
  if (!isFinite(rawNominal) || rawNominal < 0) {
    lisGagal_('VALIDATION', 'Nominal pembayaran harus berupa angka valid (>= 0).');
  }
  const nominal = Math.round(rawNominal);
  const metode = String(p.metode || 'transfer').trim();
  const catatan = String(p.catatan || '').trim();

  const hariIni = lisHariIniWib_();
  const sebelum = target.berakhir_pada instanceof Date
    ? Utilities.formatDate(target.berakhir_pada, 'Asia/Jakarta', 'yyyy-MM-dd')
    : String(target.berakhir_pada || '').slice(0, 10);

  let sesudah = '';
  if (paket !== 'lifetime') {
    // Jika masih aktif di masa depan, tambahkan dari tanggal berakhir lama; jika sudah lewat, mulai dari hari ini
    const baseDate = (sebelum && /^\d{4}-\d{2}-\d{2}$/.test(sebelum) && lisSelisihHari_(sebelum, hariIni) > 0)
      ? sebelum
      : hariIni;
    sesudah = lisTambahHari_(baseDate, durasiHari);
  }

  const sh = lisPastikanSheet_('Klien_Lisensi');
  const cols = LIS_SKEMA.Klien_Lisensi;
  const now = lisSekarangIso_();
  const updated = Object.assign({}, target, {
    paket: paket,
    status: 'aktif',
    mulai_pada: lisFormatYmd_(target.mulai_pada) || hariIni,
    berakhir_pada: sesudah,
    terakhir_cek: lisFormatIso_(target.terakhir_cek),
    created_at: lisFormatIso_(target.created_at) || now,
    updated_at: now
  });
  delete updated._row;
  sh.getRange(target._row, 1, 1, cols.length).setValues([lisFormatBarisTulis_(cols, updated)]);

  const shBayar = lisPastikanSheet_('Riwayat_Bayar_Lisensi');
  const colsBayar = LIS_SKEMA.Riwayat_Bayar_Lisensi;
  const logBayar = {
    id: lisUuid_(),
    kode_toko: lisNormalisasiKode_(target.kode_toko),
    nama_toko: String(target.nama_toko || ''),
    paket: paket,
    durasi_hari: durasiHari,
    nominal: nominal,
    metode: metode,
    catatan: catatan,
    berakhir_sebelum: sebelum,
    berakhir_sesudah: sesudah || 'LIFETIME',
    created_at: now
  };
  shBayar.appendRow(lisFormatBarisTulis_(colsBayar, logBayar));
  lisInvalidasiCacheKlien_();

  return { klien: updated, bayar: logBayar };
}

function lisAksiAdminSetStatus_(p) {
  const id = String(p.id || '').trim();
  const status = String(p.status || '').toLowerCase() === 'suspend' ? 'suspend' : 'aktif';
  const semua = lisBacaSemua_('Klien_Lisensi');
  const target = semua.find(function (k) { return String(k.id) === id; });
  if (!target) lisGagal_('NOT_FOUND', 'Data klien tidak ditemukan.');

  const sh = lisPastikanSheet_('Klien_Lisensi');
  const colStatus = LIS_SKEMA.Klien_Lisensi.indexOf('status') + 1;
  const colUpd = LIS_SKEMA.Klien_Lisensi.indexOf('updated_at') + 1;
  sh.getRange(target._row, colStatus).setValue(status);
  sh.getRange(target._row, colUpd).setValue(lisSekarangIso_());
  lisInvalidasiCacheKlien_();
  return { id: id, status: status };
}

function lisAksiAdminHapusKlien_(p) {
  const id = String(p.id || '').trim();
  const semua = lisBacaSemua_('Klien_Lisensi');
  const target = semua.find(function (k) { return String(k.id) === id; });
  if (!target) lisGagal_('NOT_FOUND', 'Data klien tidak ditemukan.');

  const sh = lisPastikanSheet_('Klien_Lisensi');
  sh.deleteRow(target._row);
  lisInvalidasiCacheKlien_();
  return { id: id, dihapus: true };
}

function lisAksiAdminRiwayatBayar_(p) {
  const kode = p.kode_toko ? lisNormalisasiKode_(p.kode_toko) : '';
  const semua = lisBacaSemua_('Riwayat_Bayar_Lisensi');
  const items = semua.filter(function (r) {
    if (kode && lisNormalisasiKode_(r.kode_toko) !== kode) return false;
    return true;
  }).map(function (r) {
    return {
      id: String(r.id || ''),
      kode_toko: lisNormalisasiKode_(r.kode_toko),
      nama_toko: String(r.nama_toko || ''),
      paket: String(r.paket || ''),
      durasi_hari: Number(r.durasi_hari || 0),
      nominal: Number(r.nominal || 0),
      metode: String(r.metode || ''),
      catatan: String(r.catatan || ''),
      berakhir_sebelum: lisFormatYmd_(r.berakhir_sebelum),
      berakhir_sesudah: String(r.berakhir_sesudah || '').toUpperCase() === 'LIFETIME' ? 'LIFETIME' : lisFormatYmd_(r.berakhir_sesudah),
      created_at: lisFormatIso_(r.created_at)
    };
  }).sort(function (a, b) {
    return b.created_at.localeCompare(a.created_at);
  });
  return { items: items.slice(0, 200) };
}
