/* ========================================================================== */
/* 10. KEPEGAWAIAN, ABSENSI HARIAN/BULANAN, PENGGAJIAN, BONUS & SLIP GAJI     */
/* ========================================================================== */

/** Normalisasi nilai jam (baik "HH:mm", objek Date 1899 dari Google Sheets, maupun string Date) menjadi "HH:mm". */
function formatJamBaca_(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback || '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, APP.TZ, 'HH:mm');
  }
  const s = String(val).trim();
  const mDirect = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (mDirect) {
    const hh = parseInt(mDirect[1], 10);
    const mm = parseInt(mDirect[2], 10);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
    }
  }
  // Tangani string objek Date Google Sheets seperti "Sat Dec 30 1899 07:30:00 GMT+0707 (...)"
  const mDateStr = s.match(/\b(\d{2}):(\d{2}):\d{2}\b/);
  if (mDateStr) {
    return mDateStr[1] + ':' + mDateStr[2];
  }
  return fallback || '';
}

/** Pulihkan awalan "0" pada nomor HP Indonesia bila sempat terhapus oleh format angka default Sheets. */
function formatHpBaca_(val) {
  const s = String(val === undefined || val === null ? '' : val).trim();
  if (!s) return '';
  if (/^8\d{8,12}$/.test(s)) return '0' + s;
  return s;
}

/** Pastikan kolom non-angka pada sheet kepegawaian berformat Plain Text '@' agar Sheets tidak mengubah jam/HP. */
function pastikanFormatTeksPegawai_(namaSheet) {
  try {
    const sh = sheet_(namaSheet);
    if (!sh || typeof sh.getRangeList !== 'function' || typeof hurufKolom_ !== 'function') return;
    const header = petaHeader_(sh);
    const a1 = [];
    kolomSheet_(namaSheet).forEach(function (k) {
      if (k[1] !== 'n' && header[k[0]] !== undefined) {
        const h = hurufKolom_(header[k[0]] + 1);
        a1.push(h + ':' + h);
      }
    });
    if (a1.length) sh.getRangeList(a1).setNumberFormat('@');
  } catch (_) { /* abaikan di mock */ }
}

/** Normalisasi jam teks "HH:mm" atau "HH:mm:ss" ke total menit sejak 00:00. */
function jamKeMenit_(jamStr) {
  const s = formatJamBaca_(jamStr, '');
  const m = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return (hh * 60) + mm;
}

/** Validasi teks jam "HH:mm" (fallback ke default). */
function sanitasiJamHHMM_(jamStr, fallback) {
  return formatJamBaca_(jamStr, fallback || '');
}

/** Hitung keterlambatan (menit) terhadap jam masuk standar + toleransi. */
function hitungTerlambatMenit_(jamMasuk, jamStd, toleransiMenit) {
  const mMasuk = jamKeMenit_(jamMasuk);
  const mStd = jamKeMenit_(jamStd || '07:30');
  if (mMasuk === null || mStd === null) return 0;
  const tol = Math.max(0, Number(toleransiMenit) || 0);
  const selisih = mMasuk - (mStd + tol);
  return selisih > 0 ? selisih : 0;
}

/** Hitung durasi kerja dalam menit antara jam masuk dan jam pulang (mendukung lintas tengah malam). */
function hitungDurasiMenit_(jamMasuk, jamPulang) {
  const m1 = jamKeMenit_(jamMasuk);
  const m2 = jamKeMenit_(jamPulang);
  if (m1 === null || m2 === null) return 0;
  let diff = m2 - m1;
  if (diff < 0) diff += 24 * 60;
  return Math.max(0, diff);
}

/** Hitung saran jam lembur otomatis jika pulang melebihi jam pulang standar minimal 30 menit. */
function hitungLemburOtomatis_(jamPulang, jamPulangStd) {
  const mPulang = jamKeMenit_(jamPulang);
  const mStd = jamKeMenit_(jamPulangStd || '16:30');
  if (mPulang === null || mStd === null) return 0;
  const ekstra = mPulang - mStd;
  if (ekstra < 30) return 0;
  // Bulatkan ke kelipatan 0.5 jam (mis. 45 menit -> 0.5 jam, 75 menit -> 1 jam)
  return Math.floor(ekstra / 30) * 0.5;
}

/** Bentuk objek pegawai yang aman dikembalikan sesuai peran user (RBAC privasi gaji). */
function sanitasiPegawaiOutput_(pgw, role) {
  const isOwner = role === ROLE.OWNER;
  const punyaPin = Boolean(pgw.pin_hash);
  const jamMasuk = formatJamBaca_(pgw.jam_masuk_std, '07:30');
  const jamPulang = formatJamBaca_(pgw.jam_pulang_std, '16:30');
  const hpClean = formatHpBaca_(pgw.hp);
  if (!isOwner) {
    return {
      id: pgw.id,
      kode: pgw.kode || '',
      nama: pgw.nama || '',
      jabatan: pgw.jabatan || '',
      hp: role === ROLE.ADMIN ? hpClean : '',
      jam_masuk_std: jamMasuk,
      jam_pulang_std: jamPulang,
      toleransi_telat: Number(pgw.toleransi_telat) || 15,
      punya_pin: punyaPin,
      aktif: Boolean(pgw.aktif)
    };
  }
  return {
    id: pgw.id,
    kode: pgw.kode || '',
    nama: pgw.nama || '',
    jabatan: pgw.jabatan || '',
    hp: hpClean,
    alamat: pgw.alamat || '',
    user_id: pgw.user_id || '',
    punya_pin: punyaPin,
    skema_gaji: pgw.skema_gaji || 'harian',
    gaji_pokok: Number(pgw.gaji_pokok) || 0,
    uang_makan: Number(pgw.uang_makan) || 0,
    tarif_lembur: Number(pgw.tarif_lembur) || 0,
    jam_masuk_std: jamMasuk,
    jam_pulang_std: jamPulang,
    toleransi_telat: Number(pgw.toleransi_telat) || 15,
    tanggal_masuk: pgw.tanggal_masuk || '',
    aktif: Boolean(pgw.aktif),
    catatan: pgw.catatan || '',
    created_at: pgw.created_at || ''
  };
}

/** Validasi PIN absen pegawai bila pegawai memiliki PIN & bukan bypass Owner/Admin. */
function verifikasiPinAbsen_(pgw, pinInput, userRole, bypassAdmin) {
  if (!pgw.pin_hash) return true;
  if (bypassAdmin && (userRole === ROLE.OWNER || userRole === ROLE.ADMIN)) return true;
  const pinBersih = String(pinInput || '').trim();
  if (!pinBersih) {
    gagal_(KODE.VALIDATION, 'Pegawai ' + pgw.nama + ' memerlukan PIN Absen untuk melakukan absensi.');
  }
  if (hashPin_(pinBersih, pgw.salt || '') !== pgw.pin_hash) {
    gagal_(KODE.VALIDATION, 'PIN Absen untuk ' + pgw.nama + ' salah. Silakan coba lagi.');
  }
  return true;
}

/* ---------- 10.1 MASTER PEGAWAI ---------- */

function aksiPegawaiList_(ctx) {
  const p = ctx.payload || {};
  const termasukNonaktif = Boolean(p.termasuk_nonaktif) && ctx.user.role === ROLE.OWNER;
  const q = p.q ? String(p.q).toLowerCase().trim() : '';

  let list = bacaSemua_('Pegawai').filter(function (row) {
    if (row.deleted) return false;
    if (!termasukNonaktif && !row.aktif) return false;
    if (q) {
      const matchNama = String(row.nama || '').toLowerCase().indexOf(q) !== -1;
      const matchJab = String(row.jabatan || '').toLowerCase().indexOf(q) !== -1;
      const matchKode = String(row.kode || '').toLowerCase().indexOf(q) !== -1;
      if (!matchNama && !matchJab && !matchKode) return false;
    }
    return true;
  });

  list.sort(function (a, b) {
    if (Boolean(a.aktif) !== Boolean(b.aktif)) return a.aktif ? -1 : 1;
    return String(a.nama || '').localeCompare(String(b.nama || ''));
  });

  const items = list.map(function (row) {
    return sanitasiPegawaiOutput_(row, ctx.user.role);
  });

  return { items: items, total: items.length };
}

function aksiPegawaiCreate_(ctx) {
  const p = ctx.payload || {};
  const nama = V_.teks(p.nama, 'Nama Pegawai', { wajib: true, min: 2, maks: 120 });
  const jabatan = V_.teks(p.jabatan || 'Staf Toko', 'Jabatan', { wajib: true, min: 2, maks: 80 });
  const hp = V_.teks(p.hp || '', 'Nomor WhatsApp', { maks: 30 });
  const alamat = V_.teks(p.alamat || '', 'Alamat', { maks: 300 });
  const userId = p.user_id ? String(p.user_id).trim() : '';
  const skemaRaw = String(p.skema_gaji || 'harian').trim().toLowerCase();
  const skemaGaji = (skemaRaw === 'mingguan' || skemaRaw === 'bulanan') ? skemaRaw : 'harian';
  const gajiPokok = Math.max(0, Math.round(Number(p.gaji_pokok) || 0));
  const uangMakan = Math.max(0, Math.round(Number(p.uang_makan) || 0));
  const tarifLembur = Math.max(0, Math.round(Number(p.tarif_lembur) || 0));
  const jamMasukStd = sanitasiJamHHMM_(p.jam_masuk_std, '07:30');
  const jamPulangStd = sanitasiJamHHMM_(p.jam_pulang_std, '16:30');
  const toleransiTelat = Math.max(0, Math.min(180, Math.round(Number(p.toleransi_telat !== undefined ? p.toleransi_telat : 15) || 0)));
  const tanggalMasuk = (p.tanggal_masuk && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tanggal_masuk).trim()))
    ? String(p.tanggal_masuk).trim()
    : sekarang_().substring(0, 10);
  const catatan = V_.teks(p.catatan || '', 'Catatan', { maks: 300 });

  let pinHash = '';
  let salt = '';
  if (p.pin_absen !== undefined && String(p.pin_absen).trim() !== '') {
    const pinStr = String(p.pin_absen).trim();
    if (!/^\d{4,6}$/.test(pinStr)) {
      gagal_(KODE.VALIDATION, 'PIN Absen harus terdiri dari 4 sampai 6 digit angka.');
    }
    salt = buatSalt_();
    pinHash = hashPin_(pinStr, salt);
  }

  return denganKunci_(function () {
    pastikanFormatTeksPegawai_('Pegawai');
    const kode = nomorBerikut_('PGW');
    const baru = tambahBaris_('Pegawai', [{
      kode: kode,
      nama: nama,
      jabatan: jabatan,
      hp: hp,
      alamat: alamat,
      user_id: userId,
      pin_hash: pinHash,
      salt: salt,
      skema_gaji: skemaGaji,
      gaji_pokok: gajiPokok,
      uang_makan: uangMakan,
      tarif_lembur: tarifLembur,
      jam_masuk_std: jamMasukStd,
      jam_pulang_std: jamPulangStd,
      toleransi_telat: toleransiTelat,
      tanggal_masuk: tanggalMasuk,
      aktif: true,
      catatan: catatan
    }], ctx.user.id)[0];

    catatAudit_(ctx.user.id, 'pegawai_create', 'PEGAWAI', baru.id, {
      kode: kode, nama: nama, jabatan: jabatan, skema_gaji: skemaGaji
    });

    return {
      pesan: 'Pegawai "' + nama + '" (' + kode + ') berhasil ditambahkan.',
      item: sanitasiPegawaiOutput_(baru, ctx.user.role)
    };
  });
}

function aksiPegawaiUpdate_(ctx) {
  const p = ctx.payload || {};
  const id = V_.teks(p.id, 'ID Pegawai', { wajib: true, maks: 80 });
  const lama = cariById_('Pegawai', id);
  if (!lama || lama.deleted) gagal_(KODE.NOT_FOUND, 'Data pegawai tidak ditemukan.');

  const data = {};
  if (p.nama !== undefined) data.nama = V_.teks(p.nama, 'Nama Pegawai', { wajib: true, min: 2, maks: 120 });
  if (p.jabatan !== undefined) data.jabatan = V_.teks(p.jabatan, 'Jabatan', { wajib: true, min: 2, maks: 80 });
  if (p.hp !== undefined) data.hp = V_.teks(p.hp || '', 'Nomor WhatsApp', { maks: 30 });
  if (p.alamat !== undefined) data.alamat = V_.teks(p.alamat || '', 'Alamat', { maks: 300 });
  if (p.user_id !== undefined) data.user_id = String(p.user_id || '').trim();
  if (p.skema_gaji !== undefined) {
    const sr = String(p.skema_gaji || 'harian').trim().toLowerCase();
    data.skema_gaji = (sr === 'mingguan' || sr === 'bulanan') ? sr : 'harian';
  }
  if (p.gaji_pokok !== undefined) data.gaji_pokok = Math.max(0, Math.round(Number(p.gaji_pokok) || 0));
  if (p.uang_makan !== undefined) data.uang_makan = Math.max(0, Math.round(Number(p.uang_makan) || 0));
  if (p.tarif_lembur !== undefined) data.tarif_lembur = Math.max(0, Math.round(Number(p.tarif_lembur) || 0));
  if (p.jam_masuk_std !== undefined) data.jam_masuk_std = sanitasiJamHHMM_(p.jam_masuk_std, lama.jam_masuk_std || '07:30');
  if (p.jam_pulang_std !== undefined) data.jam_pulang_std = sanitasiJamHHMM_(p.jam_pulang_std, lama.jam_pulang_std || '16:30');
  if (p.toleransi_telat !== undefined) data.toleransi_telat = Math.max(0, Math.min(180, Math.round(Number(p.toleransi_telat) || 0)));
  if (p.tanggal_masuk !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tanggal_masuk).trim())) {
    data.tanggal_masuk = String(p.tanggal_masuk).trim();
  }
  if (p.aktif !== undefined) data.aktif = Boolean(p.aktif);
  if (p.catatan !== undefined) data.catatan = V_.teks(p.catatan || '', 'Catatan', { maks: 300 });

  if (p.hapus_pin) {
    data.pin_hash = '';
    data.salt = '';
  } else if (p.pin_absen !== undefined && String(p.pin_absen).trim() !== '') {
    const pinStr = String(p.pin_absen).trim();
    if (!/^\d{4,6}$/.test(pinStr)) {
      gagal_(KODE.VALIDATION, 'PIN Absen harus terdiri dari 4 sampai 6 digit angka.');
    }
    const saltBaru = buatSalt_();
    data.salt = saltBaru;
    data.pin_hash = hashPin_(pinStr, saltBaru);
  }

  return denganKunci_(function () {
    pastikanFormatTeksPegawai_('Pegawai');
    const updated = ubahBaris_('Pegawai', [{ id: id, data: data }], ctx.user.id)[0];
    catatAudit_(ctx.user.id, 'pegawai_update', 'PEGAWAI', id, { nama: updated.nama, aktif: updated.aktif });
    return {
      pesan: 'Data pegawai "' + updated.nama + '" berhasil diperbarui.',
      item: sanitasiPegawaiOutput_(updated, ctx.user.role)
    };
  });
}

function aksiPegawaiDelete_(ctx) {
  const p = ctx.payload || {};
  const id = V_.teks(p.id, 'ID Pegawai', { wajib: true, maks: 80 });
  const lama = cariById_('Pegawai', id);
  if (!lama || lama.deleted) gagal_(KODE.NOT_FOUND, 'Data pegawai tidak ditemukan.');

  return denganKunci_(function () {
    ubahBaris_('Pegawai', [{ id: id, data: { aktif: false, deleted: true } }], ctx.user.id);
    catatAudit_(ctx.user.id, 'pegawai_delete', 'PEGAWAI', id, { nama: lama.nama, kode: lama.kode });
    return { pesan: 'Data pegawai "' + lama.nama + '" berhasil dihapus.' };
  });
}

/* ---------- 10.2 ABSENSI HARIAN & REKAP BULANAN ---------- */

function aksiAbsensiHarian_(ctx) {
  const p = ctx.payload || {};
  const hariIni = sekarang_().substring(0, 10);
  // Kasir hanya bisa melihat absensi hari ini
  let tanggal = (p.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tanggal).trim()))
    ? String(p.tanggal).trim()
    : hariIni;
  if (ctx.user.role === ROLE.KASIR) tanggal = hariIni;

  const pegawaiAktif = bacaSemua_('Pegawai').filter(function (pg) {
    return !pg.deleted && Boolean(pg.aktif);
  });
  pegawaiAktif.sort(function (a, b) {
    return String(a.nama || '').localeCompare(String(b.nama || ''));
  });

  const absenTanggal = bacaSemua_('Absensi_Pegawai').filter(function (a) {
    return !a.deleted && String(a.tanggal || '').substring(0, 10) === tanggal;
  });
  const absenMap = {};
  absenTanggal.forEach(function (a) {
    absenMap[a.pegawai_id] = a;
  });

  let jmlHadir = 0;
  let jmlBelumPulang = 0;
  let jmlTerlambat = 0;
  let jmlTidakHadir = 0;
  let jmlBelumAbsen = 0;

  const items = pegawaiAktif.map(function (pg) {
    const ab = absenMap[pg.id] || null;
    if (!ab) {
      jmlBelumAbsen++;
    } else if (ab.status === 'hadir' || ab.status === 'setengah_hari') {
      jmlHadir++;
      if (!ab.jam_pulang) jmlBelumPulang++;
      if ((Number(ab.terlambat_menit) || 0) > 0) jmlTerlambat++;
    } else {
      jmlTidakHadir++;
    }

    return {
      pegawai: sanitasiPegawaiOutput_(pg, ctx.user.role),
      absensi: ab ? {
        id: ab.id,
        tanggal: String(ab.tanggal || '').substring(0, 10),
        jam_masuk: formatJamBaca_(ab.jam_masuk, ''),
        jam_pulang: formatJamBaca_(ab.jam_pulang, ''),
        status: ab.status || 'hadir',
        terlambat_menit: Number(ab.terlambat_menit) || 0,
        durasi_menit: Number(ab.durasi_menit) || 0,
        lembur_jam: Number(ab.lembur_jam) || 0,
        catatan: ab.catatan || '',
        dicatat_oleh: ab.dicatat_oleh || ''
      } : null
    };
  });

  return {
    tanggal: tanggal,
    waktu_server: sekarang_(),
    ringkasan: {
      total_pegawai: pegawaiAktif.length,
      hadir: jmlHadir,
      belum_pulang: jmlBelumPulang,
      terlambat: jmlTerlambat,
      tidak_hadir: jmlTidakHadir,
      belum_absen: jmlBelumAbsen
    },
    items: items
  };
}

function aksiAbsensiCheckin_(ctx) {
  const p = ctx.payload || {};
  const pegawaiId = V_.teks(p.pegawai_id, 'Pegawai', { wajib: true, maks: 80 });
  const pgw = cariById_('Pegawai', pegawaiId);
  if (!pgw || pgw.deleted || !pgw.aktif) {
    gagal_(KODE.NOT_FOUND, 'Pegawai aktif tidak ditemukan.');
  }

  verifikasiPinAbsen_(pgw, p.pin_absen, ctx.user.role, Boolean(p.bypass_pin));

  const catatan = V_.teks(p.catatan || '', 'Catatan', { maks: 300 });
  const waktuSkrg = sekarang_();
  const tanggal = waktuSkrg.substring(0, 10);
  const jamSekarang = waktuSkrg.substring(11, 16); // HH:mm WIB

  return denganKunci_(function () {
    pastikanFormatTeksPegawai_('Absensi_Pegawai');
    const sudahAda = bacaSemua_('Absensi_Pegawai').filter(function (a) {
      return !a.deleted && a.pegawai_id === pegawaiId && String(a.tanggal || '').substring(0, 10) === tanggal;
    })[0];

    if (sudahAda && sudahAda.jam_masuk) {
      gagal_(KODE.CONFLICT, pgw.nama + ' sudah melakukan Absen Masuk hari ini pada pukul ' + sudahAda.jam_masuk + '.');
    }

    const terlambatMenit = hitungTerlambatMenit_(jamSekarang, pgw.jam_masuk_std, pgw.toleransi_telat);
    const dicatatOleh = ctx.user.nama || ctx.user.username || 'Sistem';

    let hasil;
    if (sudahAda) {
      hasil = ubahBaris_('Absensi_Pegawai', [{
        id: sudahAda.id,
        data: {
          jam_masuk: jamSekarang,
          status: 'hadir',
          terlambat_menit: terlambatMenit,
          catatan: catatan || sudahAda.catatan || '',
          dicatat_oleh: dicatatOleh
        }
      }], ctx.user.id)[0];
    } else {
      hasil = tambahBaris_('Absensi_Pegawai', [{
        pegawai_id: pgw.id,
        pegawai_nama: pgw.nama,
        tanggal: tanggal,
        jam_masuk: jamSekarang,
        jam_pulang: '',
        status: 'hadir',
        terlambat_menit: terlambatMenit,
        durasi_menit: 0,
        lembur_jam: 0,
        catatan: catatan,
        dicatat_oleh: dicatatOleh
      }], ctx.user.id)[0];
    }

    catatAudit_(ctx.user.id, 'absensi_checkin', 'ABSENSI', hasil.id, {
      pegawai: pgw.nama, tanggal: tanggal, jam_masuk: jamSekarang, terlambat_menit: terlambatMenit
    });

    const msgTelat = terlambatMenit > 0 ? ' (Terlambat ' + terlambatMenit + ' menit)' : ' (Tepat Waktu)';
    return {
      pesan: 'Absen Masuk ' + pgw.nama + ' tercatat pukul ' + jamSekarang + ' WIB' + msgTelat + '.',
      item: hasil
    };
  });
}

function aksiAbsensiCheckout_(ctx) {
  const p = ctx.payload || {};
  const pegawaiId = V_.teks(p.pegawai_id, 'Pegawai', { wajib: true, maks: 80 });
  const pgw = cariById_('Pegawai', pegawaiId);
  if (!pgw || pgw.deleted || !pgw.aktif) {
    gagal_(KODE.NOT_FOUND, 'Pegawai aktif tidak ditemukan.');
  }

  verifikasiPinAbsen_(pgw, p.pin_absen, ctx.user.role, Boolean(p.bypass_pin));

  const catatan = V_.teks(p.catatan || '', 'Catatan', { maks: 300 });
  const waktuSkrg = sekarang_();
  const tanggal = waktuSkrg.substring(0, 10);
  const jamSekarang = waktuSkrg.substring(11, 16); // HH:mm WIB

  return denganKunci_(function () {
    pastikanFormatTeksPegawai_('Absensi_Pegawai');
    const ada = bacaSemua_('Absensi_Pegawai').filter(function (a) {
      return !a.deleted && a.pegawai_id === pegawaiId && String(a.tanggal || '').substring(0, 10) === tanggal;
    })[0];

    if (!ada || !ada.jam_masuk) {
      gagal_(KODE.CONFLICT, pgw.nama + ' belum melakukan Absen Masuk hari ini.');
    }
    if (ada.jam_pulang) {
      gagal_(KODE.CONFLICT, pgw.nama + ' sudah melakukan Absen Pulang hari ini pada pukul ' + ada.jam_pulang + '.');
    }

    const durasiMenit = hitungDurasiMenit_(ada.jam_masuk, jamSekarang);
    const lemburJam = (p.lembur_jam !== undefined && p.lembur_jam !== '')
      ? Math.max(0, Number(p.lembur_jam) || 0)
      : hitungLemburOtomatis_(jamSekarang, pgw.jam_pulang_std);

    const catatanGabung = catatan
      ? (ada.catatan ? ada.catatan + ' | ' + catatan : catatan)
      : (ada.catatan || '');

    const updated = ubahBaris_('Absensi_Pegawai', [{
      id: ada.id,
      data: {
        jam_pulang: jamSekarang,
        durasi_menit: durasiMenit,
        lembur_jam: lemburJam,
        catatan: catatanGabung
      }
    }], ctx.user.id)[0];

    catatAudit_(ctx.user.id, 'absensi_checkout', 'ABSENSI', updated.id, {
      pegawai: pgw.nama, tanggal: tanggal, jam_pulang: jamSekarang, durasi_menit: durasiMenit, lembur_jam: lemburJam
    });

    const jamKerja = (durasiMenit / 60).toFixed(1).replace('.0', '');
    return {
      pesan: 'Absen Pulang ' + pgw.nama + ' tercatat pukul ' + jamSekarang + ' WIB (Durasi ' + jamKerja + ' jam).',
      item: updated
    };
  });
}

function aksiAbsensiSimpanManual_(ctx) {
  const p = ctx.payload || {};
  const pegawaiId = V_.teks(p.pegawai_id, 'Pegawai', { wajib: true, maks: 80 });
  const pgw = cariById_('Pegawai', pegawaiId);
  if (!pgw || pgw.deleted) gagal_(KODE.NOT_FOUND, 'Data pegawai tidak ditemukan.');

  const tanggal = (p.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tanggal).trim()))
    ? String(p.tanggal).trim()
    : sekarang_().substring(0, 10);

  const statusValid = ['hadir', 'setengah_hari', 'izin', 'sakit', 'alpha'];
  const status = statusValid.indexOf(String(p.status || '').toLowerCase()) !== -1
    ? String(p.status).toLowerCase()
    : 'hadir';

  const isKerja = status === 'hadir' || status === 'setengah_hari';
  const jamMasuk = isKerja ? sanitasiJamHHMM_(p.jam_masuk, pgw.jam_masuk_std || '07:30') : '';
  const jamPulang = isKerja ? sanitasiJamHHMM_(p.jam_pulang, '') : '';
  const terlambatMenit = isKerja && jamMasuk
    ? hitungTerlambatMenit_(jamMasuk, pgw.jam_masuk_std, pgw.toleransi_telat)
    : 0;
  const durasiMenit = (isKerja && jamMasuk && jamPulang) ? hitungDurasiMenit_(jamMasuk, jamPulang) : 0;
  const lemburJam = isKerja ? Math.max(0, Math.round((Number(p.lembur_jam) || 0) * 10) / 10) : 0;
  const catatan = V_.teks(p.catatan || '', 'Catatan', { maks: 300 });
  const dicatatOleh = ctx.user.nama || ctx.user.username || 'Admin';

  return denganKunci_(function () {
    pastikanFormatTeksPegawai_('Absensi_Pegawai');
    const ada = bacaSemua_('Absensi_Pegawai').filter(function (a) {
      return !a.deleted && a.pegawai_id === pegawaiId && String(a.tanggal || '').substring(0, 10) === tanggal;
    })[0];

    const dataRow = {
      pegawai_id: pgw.id,
      pegawai_nama: pgw.nama,
      tanggal: tanggal,
      jam_masuk: jamMasuk,
      jam_pulang: jamPulang,
      status: status,
      terlambat_menit: terlambatMenit,
      durasi_menit: durasiMenit,
      lembur_jam: lemburJam,
      catatan: catatan,
      dicatat_oleh: dicatatOleh
    };

    const hasil = ada
      ? ubahBaris_('Absensi_Pegawai', [{ id: ada.id, data: dataRow }], ctx.user.id)[0]
      : tambahBaris_('Absensi_Pegawai', [dataRow], ctx.user.id)[0];

    catatAudit_(ctx.user.id, 'absensi_manual', 'ABSENSI', hasil.id, {
      pegawai: pgw.nama, tanggal: tanggal, status: status, jam_masuk: jamMasuk, jam_pulang: jamPulang, lembur_jam: lemburJam
    });

    return {
      pesan: 'Absensi ' + pgw.nama + ' tanggal ' + tanggal + ' berhasil disimpan.',
      item: hasil
    };
  });
}

function aksiAbsensiRekapBulanan_(ctx) {
  const p = ctx.payload || {};
  const ym = (p.bulan && /^\d{4}-\d{2}$/.test(String(p.bulan).trim()))
    ? String(p.bulan).trim()
    : sekarang_().substring(0, 7);

  const tahun = parseInt(ym.substring(0, 4), 10);
  const bulanNum = parseInt(ym.substring(5, 7), 10);
  const jumlahHari = new Date(tahun, bulanNum, 0).getDate();
  const tglMulai = ym + '-01';
  const tglSelesai = ym + '-' + String(jumlahHari).padStart(2, '0');

  const semuaPegawai = bacaSemua_('Pegawai').filter(function (pg) { return !pg.deleted; });
  const absenBulan = bacaSemua_('Absensi_Pegawai').filter(function (a) {
    if (a.deleted) return false;
    const t = String(a.tanggal || '').substring(0, 10);
    return t >= tglMulai && t <= tglSelesai;
  });

  const absenByPgw = {};
  absenBulan.forEach(function (a) {
    if (!absenByPgw[a.pegawai_id]) absenByPgw[a.pegawai_id] = [];
    absenByPgw[a.pegawai_id].push(a);
  });

  let totalHadirSemua = 0;
  let totalSetengahSemua = 0;
  let totalTerlambatSemua = 0;
  let totalLemburSemua = 0;
  let totalTidakHadirSemua = 0;

  const rekap = [];
  semuaPegawai.forEach(function (pg) {
    const daftar = absenByPgw[pg.id] || [];
    if (!pg.aktif && daftar.length === 0) return;

    let hadir = 0;
    let setengah = 0;
    let terlambatKali = 0;
    let totalTelatMenit = 0;
    let izin = 0;
    let sakit = 0;
    let alpha = 0;
    let totalDurasiMenit = 0;
    let totalLemburJam = 0;

    daftar.sort(function (a, b) { return String(a.tanggal || '').localeCompare(String(b.tanggal || '')); });
    const harian = {};

    daftar.forEach(function (a) {
      const st = String(a.status || 'hadir');
      if (st === 'hadir') hadir++;
      else if (st === 'setengah_hari') setengah++;
      else if (st === 'izin') izin++;
      else if (st === 'sakit') sakit++;
      else if (st === 'alpha') alpha++;

      const telat = Number(a.terlambat_menit) || 0;
      if ((st === 'hadir' || st === 'setengah_hari') && telat > 0) {
        terlambatKali++;
        totalTelatMenit += telat;
      }
      totalDurasiMenit += (Number(a.durasi_menit) || 0);
      totalLemburJam += (Number(a.lembur_jam) || 0);

      harian[String(a.tanggal || '').substring(0, 10)] = {
        id: a.id,
        tanggal: String(a.tanggal || '').substring(0, 10),
        jam_masuk: formatJamBaca_(a.jam_masuk, ''),
        jam_pulang: formatJamBaca_(a.jam_pulang, ''),
        status: st,
        terlambat_menit: telat,
        durasi_menit: Number(a.durasi_menit) || 0,
        lembur_jam: Number(a.lembur_jam) || 0,
        catatan: a.catatan || ''
      };
    });

    totalHadirSemua += hadir;
    totalSetengahSemua += setengah;
    totalTerlambatSemua += terlambatKali;
    totalLemburSemua += totalLemburJam;
    totalTidakHadirSemua += (izin + sakit + alpha);

    rekap.push({
      pegawai: sanitasiPegawaiOutput_(pg, ctx.user.role),
      hadir: hadir,
      setengah_hari: setengah,
      terlambat_kali: terlambatKali,
      total_telat_menit: totalTelatMenit,
      izin: izin,
      sakit: sakit,
      alpha: alpha,
      total_durasi_menit: totalDurasiMenit,
      total_lembur_jam: Math.round(totalLemburJam * 10) / 10,
      harian: harian
    });
  });

  rekap.sort(function (a, b) {
    return String(a.pegawai.nama || '').localeCompare(String(b.pegawai.nama || ''));
  });

  return {
    bulan: ym,
    tgl_mulai: tglMulai,
    tgl_selesai: tglSelesai,
    jumlah_hari: jumlahHari,
    ringkasan: {
      total_pegawai: rekap.length,
      total_hadir: totalHadirSemua,
      total_setengah_hari: totalSetengahSemua,
      total_terlambat: totalTerlambatSemua,
      total_lembur_jam: Math.round(totalLemburSemua * 10) / 10,
      total_tidak_hadir: totalTidakHadirSemua
    },
    items: rekap
  };
}

/* ---------- 10.3 PENGGAJIAN, BONUS, POTONGAN & SLIP GAJI ---------- */

/** Hitung ringkasan kehadiran dan estimasi komponen gaji pada rentang tanggal. */
function hitungRekapGajiRentang_(pgw, tglMulai, tglSelesai, periodeTipe) {
  const absen = bacaSemua_('Absensi_Pegawai').filter(function (a) {
    if (a.deleted || a.pegawai_id !== pgw.id) return false;
    const t = String(a.tanggal || '').substring(0, 10);
    return t >= tglMulai && t <= tglSelesai;
  });

  let hadir = 0;
  let setengah = 0;
  let terlambat = 0;
  let totalTelatMenit = 0;
  let izin = 0;
  let sakit = 0;
  let alpha = 0;
  let totalLemburJam = 0;

  absen.forEach(function (a) {
    const st = String(a.status || 'hadir');
    if (st === 'hadir') hadir++;
    else if (st === 'setengah_hari') setengah++;
    else if (st === 'izin') izin++;
    else if (st === 'sakit') sakit++;
    else if (st === 'alpha') alpha++;

    const telat = Number(a.terlambat_menit) || 0;
    if ((st === 'hadir' || st === 'setengah_hari') && telat > 0) {
      terlambat++;
      totalTelatMenit += telat;
    }
    totalLemburJam += (Number(a.lembur_jam) || 0);
  });

  totalLemburJam = Math.round(totalLemburJam * 10) / 10;
  const hariEfektif = hadir + (setengah * 0.5);
  const ratePokok = Number(pgw.gaji_pokok) || 0;
  const rateMakan = Number(pgw.uang_makan) || 0;
  const rateLembur = Number(pgw.tarif_lembur) || 0;
  const skema = pgw.skema_gaji || 'harian';

  let gajiPokokHitung = 0;
  if (skema === 'bulanan') {
    if (periodeTipe === 'bulanan') {
      gajiPokokHitung = ratePokok;
    } else if (periodeTipe === 'mingguan') {
      gajiPokokHitung = Math.round(ratePokok / 4);
    } else {
      gajiPokokHitung = Math.round((ratePokok / 26) * (hariEfektif > 0 ? hariEfektif : 1));
    }
  } else {
    // Harian & Mingguan dihitung berdasarkan kehadiran aktual (jika belum ada absen & mode harian, tetap 0 agar Owner bisa koreksi)
    gajiPokokHitung = Math.round(ratePokok * hariEfektif);
  }

  const uangMakanHitung = Math.round(rateMakan * (hadir + setengah));
  const lemburNominalHitung = Math.round(rateLembur * totalLemburJam);

  return {
    hari_hadir: hadir,
    hari_setengah: setengah,
    hari_terlambat: terlambat,
    total_telat_menit: totalTelatMenit,
    hari_izin: izin,
    hari_sakit: sakit,
    hari_alpha: alpha,
    total_lembur_jam: totalLemburJam,
    gaji_pokok: gajiPokokHitung,
    uang_makan: uangMakanHitung,
    lembur_nominal: lemburNominalHitung
  };
}

/** Sanitasi array rincian bonus/potongan: [{ nama, nominal }]. */
function sanitasiRincianKomponen_(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  arr.forEach(function (it) {
    if (!it || typeof it !== 'object') return;
    const nama = String(it.nama || '').trim().substring(0, 120);
    const nom = Math.max(0, Math.round(Number(it.nominal) || 0));
    if (nama && nom > 0) {
      out.push({ nama: nama, nominal: nom });
    }
  });
  return out;
}

function aksiGajiHitungDraft_(ctx) {
  const p = ctx.payload || {};
  const pegawaiId = V_.teks(p.pegawai_id, 'Pegawai', { wajib: true, maks: 80 });
  const pgw = cariById_('Pegawai', pegawaiId);
  if (!pgw || pgw.deleted) gagal_(KODE.NOT_FOUND, 'Data pegawai tidak ditemukan.');

  const hariIni = sekarang_().substring(0, 10);
  const tglMulai = (p.tgl_mulai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tgl_mulai).trim()))
    ? String(p.tgl_mulai).trim()
    : hariIni;
  const tglSelesai = (p.tgl_selesai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tgl_selesai).trim()))
    ? String(p.tgl_selesai).trim()
    : tglMulai;
  const pt = String(p.periode_tipe || pgw.skema_gaji || 'harian').trim().toLowerCase();
  const periodeTipe = (pt === 'mingguan' || pt === 'bulanan') ? pt : 'harian';

  const kalkulasi = hitungRekapGajiRentang_(pgw, tglMulai, tglSelesai, periodeTipe);
  return {
    pegawai: sanitasiPegawaiOutput_(pgw, ctx.user.role),
    periode_tipe: periodeTipe,
    tgl_mulai: tglMulai,
    tgl_selesai: tglSelesai,
    kalkulasi: kalkulasi
  };
}

function aksiGajiList_(ctx) {
  const p = ctx.payload || {};
  const bulan = (p.bulan && /^\d{4}-\d{2}$/.test(String(p.bulan).trim())) ? String(p.bulan).trim() : '';
  const pegawaiId = p.pegawai_id ? String(p.pegawai_id).trim() : '';
  const periodeTipe = p.periode_tipe ? String(p.periode_tipe).trim().toLowerCase() : '';
  const statusBayar = p.status_bayar ? String(p.status_bayar).trim().toLowerCase() : '';

  const pgwMap = {};
  bacaSemua_('Pegawai').forEach(function (pg) { pgwMap[pg.id] = pg; });

  let list = bacaSemua_('Penggajian_Pegawai').filter(function (g) {
    if (g.deleted || g.status_bayar === 'batal') return false;
    if (bulan) {
      const m1 = String(g.tgl_selesai || g.tgl_mulai || g.created_at || '').substring(0, 7);
      const m2 = String(g.tgl_mulai || '').substring(0, 7);
      if (m1 !== bulan && m2 !== bulan) return false;
    }
    if (pegawaiId && g.pegawai_id !== pegawaiId) return false;
    if (periodeTipe && String(g.periode_tipe || '').toLowerCase() !== periodeTipe) return false;
    if (statusBayar && String(g.status_bayar || '').toLowerCase() !== statusBayar) return false;
    return true;
  });

  list.sort(function (a, b) {
    return String(b.created_at || b.tgl_selesai || '').localeCompare(String(a.created_at || a.tgl_selesai || ''));
  });

  let totalDibayar = 0;
  let totalDraft = 0;
  let totalBonus = 0;
  let countLunas = 0;
  let countDraft = 0;

  const items = list.map(function (g) {
    const bersih = Number(g.total_bersih) || 0;
    const bonus = Number(g.bonus_total) || 0;
    if (g.status_bayar === 'lunas') {
      totalDibayar += bersih;
      countLunas++;
    } else {
      totalDraft += bersih;
      countDraft++;
    }
    totalBonus += bonus;

    const pg = pgwMap[g.pegawai_id];
    return Object.assign({}, g, {
      pegawai_hp: pg ? (pg.hp || '') : '',
      pegawai_kode: pg ? (pg.kode || '') : '',
      bonus_list: Array.isArray(g.bonus_json) ? g.bonus_json : [],
      potongan_list: Array.isArray(g.potongan_json) ? g.potongan_json : []
    });
  });

  return {
    ringkasan: {
      total_slip: items.length,
      total_dibayar: totalDibayar,
      total_draft: totalDraft,
      total_bonus: totalBonus,
      count_lunas: countLunas,
      count_draft: countDraft
    },
    items: items
  };
}

/** Internal: catat pengeluaran gaji ke tabel Biaya (kategori Gaji & Uang Makan Karyawan). */
function catatBiayaGaji_(ctx, slipData, sumberDana) {
  const waktuSkrg = sekarang_();
  cekPeriodeTerkunci_(waktuSkrg);
  const noTransaksi = nomorBerikut_('EXP');
  let sumber = String(sumberDana || 'kas_toko').trim().toLowerCase();
  if (sumber !== 'kas_kasir' && sumber !== 'bank' && sumber !== 'kas_toko') {
    sumber = 'kas_toko';
  }

  // Jika sumber dari laci kasir, cari shift kasir aktif milik user (jika ada)
  let shiftId = '';
  if (sumber === 'kas_kasir') {
    const shiftAktif = bacaSemua_('Shift_Kasir').filter(function (s) {
      return !s.deleted && s.status === 'buka' && s.kasir_id === ctx.user.id;
    })[0];
    if (shiftAktif) shiftId = shiftAktif.id;
  }

  const ket = 'Gaji ' + slipData.pegawai_nama + ' (' + slipData.periode_label + ') - ' + slipData.no_slip;
  const baru = tambahBaris_('Biaya', [{
    no_transaksi: noTransaksi,
    tanggal: waktuSkrg,
    kategori: 'Gaji & Uang Makan Karyawan',
    nominal: Math.max(0, Math.round(Number(slipData.total_bersih) || 0)),
    keterangan: ket,
    sumber_dana: sumber,
    shift_id: shiftId,
    user_id: ctx.user.id,
    user_nama: ctx.user.nama || ctx.user.username || 'Owner',
    bukti_url: '',
    status: 'aktif'
  }], ctx.user.id)[0];

  return { biaya_id: baru.id, biaya_no: noTransaksi, sumber_dana: sumber, tanggal_bayar: waktuSkrg };
}

function aksiGajiCreate_(ctx) {
  const p = ctx.payload || {};
  const pegawaiId = V_.teks(p.pegawai_id, 'Pegawai', { wajib: true, maks: 80 });
  const pgw = cariById_('Pegawai', pegawaiId);
  if (!pgw || pgw.deleted) gagal_(KODE.NOT_FOUND, 'Data pegawai tidak ditemukan.');

  const hariIni = sekarang_().substring(0, 10);
  const tglMulai = (p.tgl_mulai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tgl_mulai).trim()))
    ? String(p.tgl_mulai).trim()
    : hariIni;
  const tglSelesai = (p.tgl_selesai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tgl_selesai).trim()))
    ? String(p.tgl_selesai).trim()
    : tglMulai;
  if (tglSelesai < tglMulai) {
    gagal_(KODE.VALIDATION, 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
  }

  const pt = String(p.periode_tipe || pgw.skema_gaji || 'harian').trim().toLowerCase();
  const periodeTipe = (pt === 'mingguan' || pt === 'bulanan') ? pt : 'harian';
  const periodeLabel = V_.teks(p.periode_label || (tglMulai === tglSelesai ? tglMulai : tglMulai + ' s/d ' + tglSelesai), 'Label Periode', { wajib: true, maks: 80 });

  const rekap = hitungRekapGajiRentang_(pgw, tglMulai, tglSelesai, periodeTipe);
  const gajiPokok = Math.max(0, Math.round(Number(p.gaji_pokok !== undefined ? p.gaji_pokok : rekap.gaji_pokok) || 0));
  const uangMakan = Math.max(0, Math.round(Number(p.uang_makan !== undefined ? p.uang_makan : rekap.uang_makan) || 0));
  const lemburNominal = Math.max(0, Math.round(Number(p.lembur_nominal !== undefined ? p.lembur_nominal : rekap.lembur_nominal) || 0));

  const bonusList = sanitasiRincianKomponen_(p.bonus_list);
  const potonganList = sanitasiRincianKomponen_(p.potongan_list);
  const bonusTotal = bonusList.reduce(function (s, it) { return s + it.nominal; }, 0);
  const potonganTotal = potonganList.reduce(function (s, it) { return s + it.nominal; }, 0);
  const totalKotor = gajiPokok + uangMakan + lemburNominal + bonusTotal;
  const totalBersih = Math.max(0, totalKotor - potonganTotal);

  if (totalKotor <= 0) {
    gagal_(KODE.VALIDATION, 'Total penghasilan gaji harus lebih besar dari Rp 0.');
  }

  const langsungBayar = Boolean(p.langsung_bayar);
  let sumberDana = String(p.sumber_dana || 'kas_toko').trim().toLowerCase();
  if (sumberDana !== 'kas_kasir' && sumberDana !== 'bank' && sumberDana !== 'kas_toko') {
    sumberDana = 'kas_toko';
  }
  const catatan = V_.teks(p.catatan || '', 'Catatan', { maks: 300 });

  return denganKunci_(function () {
    const noSlip = nomorBerikut_('SLIP');
    let biayaInfo = { biaya_id: '', biaya_no: '', sumber_dana: sumberDana, tanggal_bayar: '' };

    const baseSlip = {
      no_slip: noSlip,
      pegawai_id: pgw.id,
      pegawai_nama: pgw.nama,
      jabatan: pgw.jabatan || '',
      skema_gaji: pgw.skema_gaji || 'harian',
      periode_tipe: periodeTipe,
      periode_label: periodeLabel,
      tgl_mulai: tglMulai,
      tgl_selesai: tglSelesai,
      hari_hadir: rekap.hari_hadir,
      hari_setengah: rekap.hari_setengah,
      hari_terlambat: rekap.hari_terlambat,
      total_telat_menit: rekap.total_telat_menit,
      hari_izin: rekap.hari_izin,
      hari_sakit: rekap.hari_sakit,
      hari_alpha: rekap.hari_alpha,
      total_lembur_jam: rekap.total_lembur_jam,
      gaji_pokok: gajiPokok,
      uang_makan: uangMakan,
      lembur_nominal: lemburNominal,
      bonus_total: bonusTotal,
      bonus_json: bonusList,
      potongan_total: potonganTotal,
      potongan_json: potonganList,
      total_kotor: totalKotor,
      total_bersih: totalBersih,
      status_bayar: langsungBayar ? 'lunas' : 'draft',
      tanggal_bayar: '',
      sumber_dana: sumberDana,
      biaya_id: '',
      biaya_no: '',
      catatan: catatan
    };

    if (langsungBayar && totalBersih > 0) {
      biayaInfo = catatBiayaGaji_(ctx, baseSlip, sumberDana);
      baseSlip.biaya_id = biayaInfo.biaya_id;
      baseSlip.biaya_no = biayaInfo.biaya_no;
      baseSlip.tanggal_bayar = biayaInfo.tanggal_bayar;
      baseSlip.sumber_dana = biayaInfo.sumber_dana;
    } else if (langsungBayar) {
      baseSlip.tanggal_bayar = sekarang_();
    }

    const baru = tambahBaris_('Penggajian_Pegawai', [baseSlip], ctx.user.id)[0];

    catatAudit_(ctx.user.id, 'gaji_create', 'PENGGAJIAN', noSlip, {
      pegawai: pgw.nama, periode: periodeLabel, total_bersih: totalBersih, status_bayar: baseSlip.status_bayar, biaya_no: baseSlip.biaya_no
    });

    const itemOut = Object.assign({}, baru, {
      pegawai_hp: pgw.hp || '',
      pegawai_kode: pgw.kode || '',
      bonus_list: bonusList,
      potongan_list: potonganList
    });

    return {
      pesan: langsungBayar
        ? 'Slip Gaji ' + noSlip + ' dibayar lunas & otomatis masuk Biaya Operasional (' + (baseSlip.biaya_no || '-') + ').'
        : 'Draft Slip Gaji ' + noSlip + ' berhasil disimpan.',
      item: itemOut
    };
  });
}

function aksiGajiBayar_(ctx) {
  const p = ctx.payload || {};
  const id = V_.teks(p.id, 'ID Slip Gaji', { wajib: true, maks: 80 });
  const slip = cariById_('Penggajian_Pegawai', id);
  if (!slip || slip.deleted || slip.status_bayar === 'batal') {
    gagal_(KODE.NOT_FOUND, 'Slip gaji tidak ditemukan.');
  }
  if (slip.status_bayar === 'lunas') {
    gagal_(KODE.CONFLICT, 'Slip gaji ' + slip.no_slip + ' sudah berstatus Lunas.');
  }

  const sumberDana = p.sumber_dana || slip.sumber_dana || 'kas_toko';

  return denganKunci_(function () {
    let biayaInfo = { biaya_id: '', biaya_no: '', sumber_dana: sumberDana, tanggal_bayar: sekarang_() };
    if ((Number(slip.total_bersih) || 0) > 0) {
      biayaInfo = catatBiayaGaji_(ctx, slip, sumberDana);
    }

    const updated = ubahBaris_('Penggajian_Pegawai', [{
      id: id,
      data: {
        status_bayar: 'lunas',
        tanggal_bayar: biayaInfo.tanggal_bayar,
        sumber_dana: biayaInfo.sumber_dana,
        biaya_id: biayaInfo.biaya_id,
        biaya_no: biayaInfo.biaya_no
      }
    }], ctx.user.id)[0];

    catatAudit_(ctx.user.id, 'gaji_bayar', 'PENGGAJIAN', slip.no_slip, {
      pegawai: slip.pegawai_nama, total_bersih: slip.total_bersih, sumber_dana: biayaInfo.sumber_dana, biaya_no: biayaInfo.biaya_no
    });

    const pgw = cariById_('Pegawai', slip.pegawai_id);
    return {
      pesan: 'Gaji ' + slip.pegawai_nama + ' (' + slip.no_slip + ') lunas dibayar & tercatat di Biaya Operasional (' + (biayaInfo.biaya_no || '-') + ').',
      item: Object.assign({}, updated, {
        pegawai_hp: pgw ? (pgw.hp || '') : '',
        pegawai_kode: pgw ? (pgw.kode || '') : '',
        bonus_list: Array.isArray(updated.bonus_json) ? updated.bonus_json : [],
        potongan_list: Array.isArray(updated.potongan_json) ? updated.potongan_json : []
      })
    };
  });
}

function aksiGajiDelete_(ctx) {
  const p = ctx.payload || {};
  const id = V_.teks(p.id, 'ID Slip Gaji', { wajib: true, maks: 80 });
  const slip = cariById_('Penggajian_Pegawai', id);
  if (!slip || slip.deleted || slip.status_bayar === 'batal') {
    gagal_(KODE.NOT_FOUND, 'Slip gaji tidak ditemukan.');
  }

  return denganKunci_(function () {
    if (slip.tanggal_bayar) cekPeriodeTerkunci_(slip.tanggal_bayar);

    // Jika sebelumnya sudah masuk ke tabel Biaya, batalkan baris Biaya terkait agar Arus Kas & Laba Rugi tetap akurat
    if (slip.biaya_id) {
      const bRow = cariById_('Biaya', slip.biaya_id);
      if (bRow && !bRow.deleted && bRow.status !== 'batal') {
        ubahBaris_('Biaya', [{ id: bRow.id, data: { status: 'batal', deleted: true } }], ctx.user.id);
      }
    }

    ubahBaris_('Penggajian_Pegawai', [{
      id: id,
      data: { status_bayar: 'batal', deleted: true }
    }], ctx.user.id);

    catatAudit_(ctx.user.id, 'gaji_delete', 'PENGGAJIAN', slip.no_slip, {
      pegawai: slip.pegawai_nama, total_bersih: slip.total_bersih, biaya_dibatalkan: slip.biaya_no || ''
    });

    return {
      pesan: 'Slip gaji ' + slip.no_slip + ' berhasil dibatalkan' + (slip.biaya_no ? ' (Biaya ' + slip.biaya_no + ' ikut dibatalkan).' : '.')
    };
  });
}
