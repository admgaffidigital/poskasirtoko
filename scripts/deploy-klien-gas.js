#!/usr/bin/env node
/**
 * deploy-klien-gas.js — Alat 1-Klik Push & Deploy 11 File GAS ke Spreadsheet Klien Langganan
 * ==========================================================================================
 * Menghilangkan kebutuhan copy-paste manual 11 file backend/src/*.gs untuk setiap klien baru
 * maupun saat mendorong update fitur/perbaikan bug ke seluruh klien sekaligus.
 *
 * Fitur Keamanan:
 * - Mem-backup `.clasp.json` Toko Utama sebelum push dan WAJIB memulihkannya di blok `finally`.
 * - Menyimpan daftar scriptId & deploymentId klien secara lokal di
 *   `tools/lisensi-server/klien-deployments.local.json` (masuk .gitignore, tidak di-push ke GitHub).
 *
 * Contoh Penggunaan:
 * 1) Pasang 11 file GAS ke Klien Baru (dari Script ID atau link editor Apps Script):
 *    npm run gas:deploy-klien -- --kode TB-BERKAH01 --script <SCRIPT_ID_ATAU_URL>
 *
 * 2) Hanya unggah 11 file (tanpa deploy dulu, mis. mau jalankan setupDatabase dulu di browser):
 *    npm run gas:deploy-klien -- --kode TB-BERKAH01 --script <SCRIPT_ID> --push-only
 *
 * 3) Update 1 klien yang sudah terdaftar (tanpa mengubah URL Web App klien):
 *    npm run gas:deploy-klien -- --kode TB-BERKAH01
 *
 * 4) Update MASSAL seluruh klien yang terdaftar sekaligus:
 *    npm run gas:deploy-klien -- --all
 *
 * 5) Lihat daftar klien lokal yang tersimpan:
 *    npm run gas:deploy-klien -- --list
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CLASP_PATH = path.join(ROOT, '.clasp.json');
const REGISTRY_PATH = path.join(ROOT, 'tools', 'lisensi-server', 'klien-deployments.local.json');
const PKG_PATH = path.join(ROOT, 'package.json');

function getAppVersion() {
  try {
    return JSON.parse(fs.readFileSync(PKG_PATH, 'utf8')).version || '1.0.0';
  } catch (_) {
    return '1.0.0';
  }
}

function getClaspBin() {
  const localWin = path.join(ROOT, 'node_modules', '.bin', 'clasp.cmd');
  const localNix = path.join(ROOT, 'node_modules', '.bin', 'clasp');
  if (fs.existsSync(localWin)) return `"${localWin}"`;
  if (fs.existsSync(localNix)) return `"${localNix}"`;
  return 'npx -y @google/clasp';
}

function ekstrakScriptId(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  // Format URL: https://script.google.com/home/projects/<ID>/edit atau .../d/<ID>/edit
  const m1 = s.match(/\/projects\/([a-zA-Z0-9_-]{20,})/);
  if (m1 && m1[1]) return m1[1];
  const m2 = s.match(/\/d\/([a-zA-Z0-9_-]{20,})/);
  if (m2 && m2[1]) return m2[1];
  return /^[a-zA-Z0-9_-]{20,}$/.test(s) ? s : '';
}

function ekstrakDeploymentId(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const m = s.match(/\/s\/(AKfyc[a-zA-Z0-9_-]+)\/exec/);
  if (m && m[1]) return m[1];
  return /^AKfyc[a-zA-Z0-9_-]+$/.test(s) ? s : '';
}

function loadRegistry() {
  if (!fs.existsSync(REGISTRY_PATH)) return { clients: {} };
  try {
    const data = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
    if (!data || typeof data.clients !== 'object') return { clients: {} };
    return data;
  } catch (_) {
    return { clients: {} };
  }
}

function saveRegistry(reg) {
  fs.mkdirSync(path.dirname(REGISTRY_PATH), { recursive: true });
  fs.writeFileSync(REGISTRY_PATH, JSON.stringify(reg, null, 2) + '\n', 'utf8');
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--all') args.all = true;
    else if (a === '--list') args.list = true;
    else if (a === '--push-only') args.pushOnly = true;
    else if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--kode' && argv[i + 1]) args.kode = String(argv[++i]).trim().toUpperCase();
    else if (a === '--script' && argv[i + 1]) args.script = String(argv[++i]).trim();
    else if (a === '--deployment' && argv[i + 1]) args.deployment = String(argv[++i]).trim();
    else if (a === '--desc' && argv[i + 1]) args.desc = String(argv[++i]).trim();
  }
  return args;
}

function runCmdCapture(cmd) {
  return execSync(cmd, { cwd: ROOT, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
}

function tampilkanBantuan() {
  console.log(`
================================================================
  POS KASIR TOKO — DEPLOY 11 FILE GAS KLIEN MULTI-TOKO (CLASP)
================================================================
Cara pakai:
  1) Klien baru (otomatis push 11 file + buat Web App deployment):
     npm run gas:deploy-klien -- --kode TB-BERKAH01 --script <SCRIPT_ID_ATAU_URL>

  2) Klien baru (push 11 file saja tanpa deploy dulu):
     npm run gas:deploy-klien -- --kode TB-BERKAH01 --script <SCRIPT_ID> --push-only

  3) Update 1 klien yang sudah pernah didaftarkan:
     npm run gas:deploy-klien -- --kode TB-BERKAH01

  4) Update 1 klien dengan Deployment ID tertentu:
     npm run gas:deploy-klien -- --kode TB-BERKAH01 --script <SCRIPT_ID> --deployment <AKfyc...>

  5) Update MASSAL seluruh klien tersimpan:
     npm run gas:deploy-klien -- --all

  6) Lihat daftar klien tersimpan lokal:
     npm run gas:deploy-klien -- --list
`);
}

const PROTECTED_SCRIPT_IDS = new Set([
  '12fzKmoHEKdYR6-OzkdQ2_AkYbqdallzkVndvBO6MEgxn0ekNZ_XZyTCn', // Toko Utama (TB. PUTRI UTAMA TEKNIK)
  '1UH5ZfGW2ggANyguzhl2Ophb6c8Pysujp0pA9z4s3KLPDENAOsA0nDcXK'  // Server Master Lisensi Super Admin
]);

function deploySatuKlien({ kode, scriptId, deploymentId, pushOnly, desc, mainScriptId }) {
  if (!scriptId) {
    throw new Error(`Script ID untuk ${kode} tidak valid. Salin Script ID dari Apps Script > Project Settings.`);
  }
  if ((mainScriptId && scriptId === mainScriptId) || PROTECTED_SCRIPT_IDS.has(scriptId)) {
    throw new Error(`DIBATALKAN: Script ID tersebut adalah milik Toko Utama atau Server Master Lisensi Super Admin! Gunakan Script ID milik Spreadsheet klien baru.`);
  }

  const claspBin = getClaspBin();
  const versi = getAppVersion();
  const deskripsiRaw = desc || `v${versi} Update GAFFI DIGITAL (${kode})`;
  const deskripsi = String(deskripsiRaw).replace(/["`$\\;\r\n|&<>]/g, ' ').replace(/\s+/g, ' ').trim();

  console.log(`\n----------------------------------------------------------------`);
  console.log(`▶ Memproses Klien: ${kode}`);
  console.log(`  Script ID      : ${scriptId}`);
  if (deploymentId) console.log(`  Deployment ID  : ${deploymentId}`);

  // Tulis .clasp.json sementara menunjuk ke project GAS klien
  fs.writeFileSync(CLASP_PATH, JSON.stringify({
    scriptId,
    rootDir: 'backend/src'
  }, null, 2) + '\n', 'utf8');

  console.log('  [1/2] Mengunggah 11 modul backend/src/*.gs + appsscript.json...');
  const pushOut = runCmdCapture(`${claspBin} push --force`);
  console.log(pushOut.trim().split('\n').map((l) => '    ' + l).join('\n'));

  let finalDepId = deploymentId || '';
  if (!pushOnly) {
    console.log('  [2/2] Menerbitkan Web App Deployment...');
    const deployCmd = finalDepId
      ? `${claspBin} deploy -i "${finalDepId}" -d "${deskripsi}"`
      : `${claspBin} deploy -d "${deskripsi}"`;
    const depOut = runCmdCapture(deployCmd);
    console.log(depOut.trim().split('\n').map((l) => '    ' + l).join('\n'));

    // Ekstrak Deployment ID dari output clasp: "- AKfyc... @1."
    const mDep = depOut.match(/(AKfyc[a-zA-Z0-9_-]+)/);
    if (mDep && mDep[1]) {
      finalDepId = mDep[1];
    }
  } else {
    console.log('  [2/2] Mode --push-only: skip deploy.');
  }

  const webAppUrl = finalDepId ? `https://script.google.com/macros/s/${finalDepId}/exec` : '';
  return {
    kode,
    scriptId,
    deploymentId: finalDepId,
    webAppUrl,
    versiTerakhir: versi,
    updatedAt: new Date().toISOString()
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || (!args.all && !args.list && !args.kode)) {
    tampilkanBantuan();
    process.exit(0);
  }

  const reg = loadRegistry();

  if (args.list) {
    const entries = Object.values(reg.clients || {});
    if (!entries.length) {
      console.log('Belum ada klien tersimpan di tools/lisensi-server/klien-deployments.local.json.');
      process.exit(0);
    }
    console.log(`\nDaftar Klien GAS Tersimpan (${entries.length} toko):`);
    entries.forEach((c) => {
      console.log(`- ${c.kode} | v${c.versiTerakhir || '-'} | Script: ${c.scriptId}`);
      if (c.webAppUrl) console.log(`  URL Web App: ${c.webAppUrl}`);
    });
    process.exit(0);
  }

  // Validasi syntax semua 11 modul GAS sebelum menyentuh server klien mana pun
  console.log('Memvalidasi 11 modul backend/src/*.gs...');
  execSync('node scripts/check-gas.js', { cwd: ROOT, stdio: 'inherit' });

  // Backup .clasp.json Toko Utama
  const claspBackup = fs.existsSync(CLASP_PATH) ? fs.readFileSync(CLASP_PATH, 'utf8') : null;
  let mainScriptId = '';
  if (claspBackup) {
    try { mainScriptId = JSON.parse(claspBackup).scriptId || ''; } catch (_) { }
  }

  try {
    if (args.all) {
      const entries = Object.values(reg.clients || {});
      if (!entries.length) {
        console.log('Tidak ada klien di daftar lokal. Tambahkan dulu 1 klien dengan --kode & --script.');
        process.exit(0);
      }
      let sukses = 0;
      let gagal = 0;
      for (const c of entries) {
        try {
          const hasil = deploySatuKlien({
            kode: c.kode,
            scriptId: c.scriptId,
            deploymentId: c.deploymentId,
            pushOnly: Boolean(args.pushOnly),
            desc: args.desc,
            mainScriptId
          });
          reg.clients[c.kode] = hasil;
          saveRegistry(reg);
          sukses++;
        } catch (err) {
          console.error(`  ❌ GAGAL untuk ${c.kode}: ${err.message}`);
          gagal++;
        }
      }
      console.log(`\n================================================================`);
      console.log(`SELESAI UPDATE MASSAL: ${sukses} sukses | ${gagal} gagal`);
      console.log(`================================================================`);
      if (gagal > 0) process.exitCode = 1;
      return;
    }

    // Mode 1 klien (--kode)
    const existing = reg.clients[args.kode] || {};
    const scriptId = ekstrakScriptId(args.script || existing.scriptId);
    const deploymentId = ekstrakDeploymentId(args.deployment || existing.deploymentId);

    const hasil = deploySatuKlien({
      kode: args.kode,
      scriptId,
      deploymentId,
      pushOnly: Boolean(args.pushOnly),
      desc: args.desc,
      mainScriptId
    });

    reg.clients[args.kode] = hasil;
    saveRegistry(reg);

    console.log(`\n================================================================`);
    console.log(`✔ SUKSES DEPLOY KLIEN: ${hasil.kode} (v${hasil.versiTerakhir})`);
    if (hasil.webAppUrl) {
      console.log(`  URL Web App Klien : ${hasil.webAppUrl}`);
    }
    console.log(`  Editor Apps Script: https://script.google.com/home/projects/${hasil.scriptId}/edit`);
    console.log(`----------------------------------------------------------------`);
    console.log(`Langkah terakhir (khusus Klien BARU pertama kali):`);
    console.log(`  1. Buka Editor Apps Script di atas → pilih setupDatabase → klik Run (catat PIN Owner).`);
    console.log(`  2. Pilih setupTriggers → klik Run (untuk auto-backup harian).`);
    console.log(`  3. Tempel URL Web App Klien ke Panel Super Admin (#/lisensi-admin).`);
    console.log(`================================================================\n`);
  } finally {
    // WAJIB pulihkan .clasp.json Toko Utama dalam kondisi apa pun!
    if (claspBackup !== null) {
      fs.writeFileSync(CLASP_PATH, claspBackup, 'utf8');
    } else if (fs.existsSync(CLASP_PATH)) {
      fs.unlinkSync(CLASP_PATH);
    }
  }
}

main();
