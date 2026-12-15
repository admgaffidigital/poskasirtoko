/**
 * test_lisensi_server.js — Uji Otomatis Server Master Lisensi Multi-Toko (tools/lisensi-server/Code.gs)
 * Memverifikasi: setupMasterLisensi, login PIN Super Admin, CRUD klien, anti-duplikat kode,
 * fase aktif / peringatan H-7 / masa tenggang 3 hari (H+0..H+3) / expired H+4 / suspend / lifetime,
 * perpanjangan cepat + riwayat pembayaran, & ganti PIN Super Admin.
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const codePath = path.join(__dirname, '..', 'tools', 'lisensi-server', 'Code.gs');
const source = fs.readFileSync(codePath, 'utf8');

function createMockLisensiEnv() {
  const sheets = new Map();
  const cacheMap = new Map();

  function makeSheet(name) {
    const data = [];
    return {
      getName: () => name,
      getLastRow: () => data.length,
      setFrozenRows: () => { },
      appendRow: (row) => { data.push([...row]); },
      deleteRow: (r) => { data.splice(r - 1, 1); },
      getRange: (row, col, numRows = 1, numCols = 1) => ({
        getValues: () => {
          const out = [];
          for (let r = 0; r < numRows; r++) {
            const line = data[row - 1 + r] || [];
            const slice = [];
            for (let c = 0; c < numCols; c++) slice.push(line[col - 1 + c] ?? '');
            out.push(slice);
          }
          return out;
        },
        setValues: (vals) => {
          for (let r = 0; r < vals.length; r++) {
            while (data.length < row - 1 + r + 1) data.push([]);
            for (let c = 0; c < vals[r].length; c++) {
              data[row - 1 + r][col - 1 + c] = vals[r][c];
            }
          }
        },
        setValue: (v) => {
          while (data.length < row) data.push([]);
          data[row - 1][col - 1] = v;
        },
        setFontWeight: function () { return this; },
        setBackground: function () { return this; },
        setFontColor: function () { return this; }
      })
    };
  }

  const ss = {
    getSheetByName: (n) => sheets.get(n) || null,
    insertSheet: (n) => {
      const sh = makeSheet(n);
      sheets.set(n, sh);
      return sh;
    }
  };

  const sandbox = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cacheMap.has(k) ? cacheMap.get(k) : null),
        put: (k, v) => { cacheMap.set(k, String(v)); },
        remove: (k) => { cacheMap.delete(k); }
      })
    },
    LockService: {
      getScriptLock: () => ({ waitLock: () => { }, releaseLock: () => { } })
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({
        content: txt,
        setMimeType: function () { return this; }
      })
    },
    Logger: { log: () => { } },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      getUuid: () => crypto.randomUUID(),
      computeDigest: (_alg, str) => Array.from(crypto.createHash('sha256').update(String(str), 'utf8').digest()),
      formatDate: (date, _tz, fmt) => {
        const d = new Date(date.getTime() + 7 * 3600 * 1000);
        const pad = (n) => String(n).padStart(2, '0');
        const yyyy = d.getUTCFullYear();
        const MM = pad(d.getUTCMonth() + 1);
        const dd = pad(d.getUTCDate());
        const HH = pad(d.getUTCHours());
        const mm = pad(d.getUTCMinutes());
        const ss2 = pad(d.getUTCSeconds());
        if (fmt === 'yyyy-MM-dd') return `${yyyy}-${MM}-${dd}`;
        return `${yyyy}-${MM}-${dd}T${HH}:${mm}:${ss2}+07:00`;
      }
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  return sandbox;
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function callLis(env, action, payload = {}, adminToken = '') {
  const res = env.doPost({
    postData: { contents: JSON.stringify({ action, admin_token: adminToken, payload }) }
  });
  return JSON.parse(res.content);
}

console.log('=== UJI SERVER MASTER LISENSI MULTI-TOKO ===');
const env = createMockLisensiEnv();
const setupRes = env.setupMasterLisensi();
assert(setupRes.ok && /^\d{6}$/.test(setupRes.pin_awal), 'setupMasterLisensi wajib menghasilkan PIN Super Admin 6 digit');

// 1. Login salah ditolak, login benar dapat admin_token
assert(callLis(env, 'admin.login', { pin: '000000' }).code === 'AUTH_INVALID', 'PIN salah wajib ditolak');
const loginOk = callLis(env, 'admin.login', { pin: setupRes.pin_awal });
assert(loginOk.ok && loginOk.data.admin_token, 'Login PIN benar wajib menghasilkan token');
const tok = loginOk.data.admin_token;

// 2. Akses admin tanpa token ditolak
assert(callLis(env, 'admin.listKlien', {}, '').code === 'AUTH_INVALID', 'Akses admin tanpa token wajib ditolak');

// 3. Tambah klien aktif (+30 hari), peringatan (+5 hari), tenggang (-2 hari), expired (-5 hari), & lifetime
const hariIni = env.lisHariIniWib_();
const apiDummy = 'https://script.google.com/macros/s/AKfycbDummyClient123/exec';

const kAktif = callLis(env, 'admin.simpanKlien', {
  kode_toko: 'TB-MAJU01', nama_toko: 'TB Maju Jaya', api_url: apiDummy,
  paket: 'bulanan', berakhir_pada: env.lisTambahHari_(hariIni, 25), grace_hari: 3
}, tok);
assert(kAktif.ok, 'Simpan klien aktif wajib sukses');

// Anti-duplikat kode toko
assert(callLis(env, 'admin.simpanKlien', {
  kode_toko: 'tb-maju01', nama_toko: 'Duplikat', api_url: apiDummy, paket: 'bulanan'
}, tok).code === 'CONFLICT', 'Duplikat kode toko wajib ditolak CONFLICT');

callLis(env, 'admin.simpanKlien', {
  kode_toko: 'TB-WARN02', nama_toko: 'TB Peringatan', api_url: apiDummy,
  paket: 'bulanan', berakhir_pada: env.lisTambahHari_(hariIni, 5), grace_hari: 3
}, tok);

callLis(env, 'admin.simpanKlien', {
  kode_toko: 'TB-GRACE03', nama_toko: 'TB Tenggang', api_url: apiDummy,
  paket: 'bulanan', berakhir_pada: env.lisTambahHari_(hariIni, -2), grace_hari: 3
}, tok);

const kExp = callLis(env, 'admin.simpanKlien', {
  kode_toko: 'TB-EXP04', nama_toko: 'TB Expired', api_url: apiDummy,
  paket: 'bulanan', berakhir_pada: env.lisTambahHari_(hariIni, -5), grace_hari: 3
}, tok);

callLis(env, 'admin.simpanKlien', {
  kode_toko: 'TB-LIFE05', nama_toko: 'TB Lifetime', api_url: apiDummy,
  paket: 'lifetime'
}, tok);

// 4. Verifikasi lisensi.cek untuk semua 5 fase
const cAktif = callLis(env, 'lisensi.cek', { kode_toko: 'TB-MAJU01' });
assert(cAktif.ok && cAktif.data.fase === 'aktif' && cAktif.data.diizinkan === true && cAktif.data.api_url === apiDummy, 'Fase aktif wajib diizinkan');

const cWarn = callLis(env, 'lisensi.cek', { kode_toko: 'TB-WARN02' });
assert(cWarn.ok && cWarn.data.fase === 'peringatan' && cWarn.data.diizinkan === true && cWarn.data.sisa_hari === 5, 'Fase peringatan H-5 wajib diizinkan');

const cGrace = callLis(env, 'lisensi.cek', { kode_toko: 'TB-GRACE03' });
assert(cGrace.ok && cGrace.data.fase === 'tenggang' && cGrace.data.diizinkan === true && cGrace.data.sisa_tenggang === 1, 'Fase tenggang H+2 (grace 3h) wajib tetap diizinkan dengan sisa tenggang 1 hari');

const cExp = callLis(env, 'lisensi.cek', { kode_toko: 'TB-EXP04' });
assert(cExp.ok && cExp.data.fase === 'expired' && cExp.data.diizinkan === false && cExp.data.api_url === '', 'Fase expired H+5 wajib terkunci & tidak membocorkan api_url');

const cLife = callLis(env, 'lisensi.cek', { kode_toko: 'TB-LIFE05' });
assert(cLife.ok && cLife.data.paket === 'lifetime' && cLife.data.diizinkan === true, 'Paket lifetime wajib selalu diizinkan');

// 5. Perpanjang klien expired +30 hari (Rp 150.000) -> langsung aktif kembali & masuk riwayat bayar
const ext = callLis(env, 'admin.perpanjang', {
  id: kExp.data.klien.id, paket: 'bulanan', durasi_hari: 30, nominal: 150000, metode: 'transfer', catatan: 'Lunas BCA'
}, tok);
assert(ext.ok, 'Perpanjangan wajib sukses');
const cExpAfter = callLis(env, 'lisensi.cek', { kode_toko: 'TB-EXP04' });
assert(cExpAfter.ok && cExpAfter.data.fase === 'aktif' && cExpAfter.data.diizinkan === true, 'Klien expired setelah diperpanjang wajib langsung aktif');

const listRes = callLis(env, 'admin.listKlien', {}, tok);
assert(listRes.ok && listRes.data.ringkasan.total === 5 && listRes.data.ringkasan.omzet_bulan_ini === 150000, 'Ringkasan KPI & omzet langganan bulan ini wajib akurat');

// 6. Suspend instan -> langsung terkunci
callLis(env, 'admin.setStatus', { id: kAktif.data.klien.id, status: 'suspend' }, tok);
const cSusp = callLis(env, 'lisensi.cek', { kode_toko: 'TB-MAJU01' });
assert(cSusp.ok && cSusp.data.fase === 'suspend' && cSusp.data.diizinkan === false && cSusp.data.api_url === '', 'Suspend wajib langsung mengunci akses');

// 7. Ganti PIN Super Admin -> token lama wajib otomatis dicabut & PIN baru berhasil login
const rPin = callLis(env, 'admin.gantiPin', { pin_lama: setupRes.pin_awal, pin_baru: '987654' }, tok);
assert(rPin.ok && rPin.data.admin_token, 'Ganti PIN Super Admin wajib sukses & menerbitkan token baru');
assert(callLis(env, 'admin.getKonfig', {}, tok).code === 'AUTH_INVALID', 'Token lama wajib dicabut setelah ganti PIN');
const loginBaru = callLis(env, 'admin.login', { pin: '987654' });
assert(loginBaru.ok && loginBaru.data.admin_token, 'Login dengan PIN baru wajib sukses');
const tokBaru = rPin.data.admin_token;

// 8. Regresi grace_hari = 0 (falsy zero) & default_grace_hari = 0 wajib dipertahankan (tidak jadi 3!)
const rCfg0 = callLis(env, 'admin.simpanKonfig', { default_grace_hari: 0 }, tokBaru);
assert(rCfg0.ok && rCfg0.data.default_grace_hari === 0, `default_grace_hari = 0 wajib tersimpan 0, aktual: ${JSON.stringify(rCfg0)}`);
const kZero = callLis(env, 'admin.simpanKlien', {
  kode_toko: 'TB-ZERO06', nama_toko: 'TB Tanpa Tenggang', api_url: apiDummy,
  paket: 'bulanan', berakhir_pada: env.lisTambahHari_(hariIni, -1), grace_hari: 0
}, tokBaru);
assert(kZero.ok && kZero.data.klien.grace_hari === 0, 'grace_hari = 0 pada klien wajib tersimpan 0');
const cZero = callLis(env, 'lisensi.cek', { kode_toko: 'TB-ZERO06' });
assert(cZero.ok && cZero.data.fase === 'expired' && cZero.data.diizinkan === false && cZero.data.grace_hari === 0,
  `Klien grace_hari=0 yang lewat 1 hari wajib langsung expired (terkunci), aktual: ${JSON.stringify(cZero)}`);

// 9. Proteksi brute-force Super Admin: 5x salah PIN berturut-turut -> AUTH_LOCKED
for (let i = 1; i <= 4; i++) {
  const rBad = callLis(env, 'admin.login', { pin: '111111' });
  assert(rBad.ok === false && rBad.code === 'AUTH_INVALID', `Percobaan salah ke-${i} wajib AUTH_INVALID`);
}
const rLock5 = callLis(env, 'admin.login', { pin: '111111' });
assert(rLock5.ok === false && rLock5.code === 'AUTH_LOCKED', `Percobaan salah ke-5 wajib mengunci (AUTH_LOCKED), aktual: ${rLock5.code}`);
const rLockValid = callLis(env, 'admin.login', { pin: '987654' });
assert(rLockValid.ok === false && rLockValid.code === 'AUTH_LOCKED', 'Selama terkunci, PIN benar sekalipun wajib tetap ditolak AUTH_LOCKED');

console.log('✔ [PASS] Semua 9 skenario Master Lisensi Multi-Toko 100% LULUS!');
