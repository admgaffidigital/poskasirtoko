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
    const tolTelatKasir = (pgw.toleransi_telat !== '' && pgw.toleransi_telat !== null && pgw.toleransi_telat !== undefined && !isNaN(Number(pgw.toleransi_telat)))
      ? Math.max(0, Number(pgw.toleransi_telat))
      : 15;
    return {
      id: pgw.id,
      kode: pgw.kode || '',
      nama: pgw.nama || '',
      jabatan: pgw.jabatan || '',
      hp: role === ROLE.ADMIN ? hpClean : '',
      jam_masuk_std: jamMasuk,
      jam_pulang_std: jamPulang,
      toleransi_telat: tolTelatKasir,
      punya_pin: punyaPin,
      aktif: Boolean(pgw.aktif)
    };
  }
  const tolTelatFull = (pgw.toleransi_telat !== '' && pgw.toleransi_telat !== null && pgw.toleransi_telat !== undefined && !isNaN(Number(pgw.toleransi_telat)))
    ? Math.max(0, Number(pgw.toleransi_telat))
    : 15;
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
    toleransi_telat: tolTelatFull,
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
    const kasbonAktif = ambilKasbonAktifPegawai_(id);
    if (kasbonAktif.length > 0) {
      const totalSisa = kasbonAktif.reduce(function (a, kb) { return a + (Number(kb.sisa) || 0); }, 0);
      gagal_(KODE.CONFLICT, 'Pegawai "' + lama.nama + '" masih memiliki ' + kasbonAktif.length + ' kasbon aktif (sisa ' + formatRupiah_(totalSisa) + '). Lunasi atau batalkan kasbon terlebih dahulu sebelum menghapus pegawai.');
    }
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
    const semuaAbsen = bacaSemua_('Absensi_Pegawai');
    let ada = semuaAbsen.filter(function (a) {
      return !a.deleted && a.pegawai_id === pegawaiId && String(a.tanggal || '').substring(0, 10) === tanggal;
    })[0];

    // Dukung shift lintas tengah malam: jika hari ini belum ada absen masuk, cek absen masuk kemarin yang belum checkout
    if (!ada) {
      const dtKemarin = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const tglKemarin = Utilities.formatDate(dtKemarin, APP.TZ, 'yyyy-MM-dd');
      const adaKemarin = semuaAbsen.filter(function (a) {
        return !a.deleted && a.pegawai_id === pegawaiId && String(a.tanggal || '').substring(0, 10) === tglKemarin && a.jam_masuk && !a.jam_pulang;
      })[0];
      if (adaKemarin) ada = adaKemarin;
    }

    if (!ada || !ada.jam_masuk) {
      gagal_(KODE.CONFLICT, pgw.nama + ' belum melakukan Absen Masuk hari ini.');
    }
    if (ada.jam_pulang) {
      gagal_(KODE.CONFLICT, pgw.nama + ' sudah melakukan Absen Pulang hari ini pada pukul ' + ada.jam_pulang + '.');
    }

    const durasiMenit = hitungDurasiMenit_(ada.jam_masuk, jamSekarang);
    const bolehOverrideLembur = ctx.user.role === ROLE.OWNER || ctx.user.role === ROLE.ADMIN;
    const lemburJam = (bolehOverrideLembur && p.lembur_jam !== undefined && p.lembur_jam !== '')
      ? Math.min(16, Math.max(0, Number(p.lembur_jam) || 0))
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
  cekPeriodeTerkunci_(tanggal);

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
  const kasbonAktif = ambilKasbonAktifPegawai_(pgw.id);
  const totalSisaKasbon = kasbonAktif.reduce(function (s, k) { return s + (Number(k.sisa) || 0); }, 0);

  return {
    pegawai: sanitasiPegawaiOutput_(pgw, ctx.user.role),
    periode_tipe: periodeTipe,
    tgl_mulai: tglMulai,
    tgl_selesai: tglSelesai,
    kalkulasi: kalkulasi,
    kasbon_aktif: kasbonAktif,
    total_sisa_kasbon: totalSisaKasbon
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
      pegawai_hp: pg ? formatHpBaca_(pg.hp || '') : '',
      pegawai_kode: pg ? (pg.kode || '') : '',
      bonus_list: Array.isArray(g.bonus_json) ? g.bonus_json : [],
      potongan_list: Array.isArray(g.potongan_json) ? g.potongan_json : [],
      kasbon_potong_total: Number(g.kasbon_potong_total) || 0,
      kasbon_potong_list: Array.isArray(g.kasbon_potong_json) ? g.kasbon_potong_json : []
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
  if (sumber === 'kas_kasir' && typeof cariShiftAktifKasir_ === 'function') {
    const shiftAktif = cariShiftAktifKasir_(ctx.user.id);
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
  const kasbonPotongList = sanitasiKasbonPotongList_(p.kasbon_potong_list, pgw.id);

  const bonusTotal = bonusList.reduce(function (s, it) { return s + it.nominal; }, 0);
  const potonganLainTotal = potonganList.reduce(function (s, it) { return s + it.nominal; }, 0);
  const kasbonPotongTotal = kasbonPotongList.reduce(function (s, it) { return s + it.nominal; }, 0);
  const potonganTotal = potonganLainTotal + kasbonPotongTotal;
  const totalKotor = gajiPokok + uangMakan + lemburNominal + bonusTotal;

  if (totalKotor <= 0) {
    gagal_(KODE.VALIDATION, 'Total penghasilan gaji harus lebih besar dari Rp 0.');
  }
  if (kasbonPotongTotal > totalKotor - potonganLainTotal) {
    gagal_(KODE.VALIDATION, 'Total potongan kasbon (' + formatRupiah_(kasbonPotongTotal) + ') melebihi sisa gaji yang tersedia (' + formatRupiah_(Math.max(0, totalKotor - potonganLainTotal)) + ').');
  }
  const totalBersih = Math.max(0, totalKotor - potonganTotal);

  const langsungBayar = Boolean(p.langsung_bayar);
  let sumberDana = String(p.sumber_dana || 'kas_toko').trim().toLowerCase();
  if (sumberDana !== 'kas_kasir' && sumberDana !== 'bank' && sumberDana !== 'kas_toko') {
    sumberDana = 'kas_toko';
  }
  const catatan = V_.teks(p.catatan || '', 'Catatan', { maks: 300 });

  return denganKunci_(function () {
    const waktuSkrg = sekarang_();
    if (langsungBayar) cekPeriodeTerkunci_(waktuSkrg);

    // Validasi ulang kasbon di dalam lock agar 100% atomik (mencegah race condition & baris Biaya yatim)
    const kasbonLockList = kasbonPotongList.length > 0 ? sanitasiKasbonPotongList_(p.kasbon_potong_list, pgw.id) : [];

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
      catatan: catatan,
      kasbon_potong_total: kasbonPotongTotal,
      kasbon_potong_json: kasbonLockList
    };

    if (langsungBayar && totalBersih > 0) {
      biayaInfo = catatBiayaGaji_(ctx, baseSlip, sumberDana);
      baseSlip.biaya_id = biayaInfo.biaya_id;
      baseSlip.biaya_no = biayaInfo.biaya_no;
      baseSlip.tanggal_bayar = biayaInfo.tanggal_bayar;
      baseSlip.sumber_dana = biayaInfo.sumber_dana;
    } else if (langsungBayar) {
      baseSlip.tanggal_bayar = waktuSkrg;
    }

    let baru = tambahBaris_('Penggajian_Pegawai', [baseSlip], ctx.user.id)[0];

    let kasbonPotongFinal = kasbonLockList;
    if (langsungBayar && kasbonLockList.length > 0) {
      kasbonPotongFinal = terapkanPotongKasbonSlip_(ctx, baru.id, noSlip, pgw.id, pgw.nama, kasbonLockList, baseSlip.tanggal_bayar);
      baru = ubahBaris_('Penggajian_Pegawai', [{
        id: baru.id,
        data: { kasbon_potong_json: kasbonPotongFinal }
      }], ctx.user.id)[0];
    }

    catatAudit_(ctx.user.id, 'gaji_create', 'PENGGAJIAN', noSlip, {
      pegawai: pgw.nama,
      periode: periodeLabel,
      total_bersih: totalBersih,
      kasbon_potong_total: kasbonPotongTotal,
      status_bayar: baseSlip.status_bayar,
      biaya_no: baseSlip.biaya_no
    });

    const itemOut = Object.assign({}, baru, {
      pegawai_hp: formatHpBaca_(pgw.hp || ''),
      pegawai_kode: pgw.kode || '',
      bonus_list: bonusList,
      potongan_list: potonganList,
      kasbon_potong_total: kasbonPotongTotal,
      kasbon_potong_list: kasbonPotongFinal
    });

    const infoKasbon = kasbonPotongTotal > 0 ? ' & potong kasbon ' + formatRupiah_(kasbonPotongTotal) : '';
    const infoBiaya = baseSlip.biaya_no ? ' (Biaya ' + baseSlip.biaya_no + ')' : '';
    return {
      pesan: langsungBayar
        ? 'Slip Gaji ' + noSlip + ' dibayar lunas' + infoKasbon + infoBiaya + '.'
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
    const waktuSkrg = sekarang_();
    cekPeriodeTerkunci_(waktuSkrg);

    const rencanaKasbon = Array.isArray(slip.kasbon_potong_json) ? slip.kasbon_potong_json : [];
    const kasbonValid = rencanaKasbon.length > 0 ? sanitasiKasbonPotongList_(rencanaKasbon, slip.pegawai_id) : [];

    let biayaInfo = { biaya_id: '', biaya_no: '', sumber_dana: sumberDana, tanggal_bayar: waktuSkrg };
    if ((Number(slip.total_bersih) || 0) > 0) {
      biayaInfo = catatBiayaGaji_(ctx, slip, sumberDana);
    }

    let kasbonFinal = kasbonValid;
    if (kasbonValid.length > 0) {
      kasbonFinal = terapkanPotongKasbonSlip_(ctx, slip.id, slip.no_slip, slip.pegawai_id, slip.pegawai_nama, kasbonValid, biayaInfo.tanggal_bayar);
    }

    const updated = ubahBaris_('Penggajian_Pegawai', [{
      id: id,
      data: {
        status_bayar: 'lunas',
        tanggal_bayar: biayaInfo.tanggal_bayar,
        sumber_dana: biayaInfo.sumber_dana,
        biaya_id: biayaInfo.biaya_id,
        biaya_no: biayaInfo.biaya_no,
        kasbon_potong_json: kasbonFinal
      }
    }], ctx.user.id)[0];

    catatAudit_(ctx.user.id, 'gaji_bayar', 'PENGGAJIAN', slip.no_slip, {
      pegawai: slip.pegawai_nama,
      total_bersih: slip.total_bersih,
      kasbon_potong_total: Number(slip.kasbon_potong_total) || 0,
      sumber_dana: biayaInfo.sumber_dana,
      biaya_no: biayaInfo.biaya_no
    });

    const pgw = cariById_('Pegawai', slip.pegawai_id);
    const infoKasbon = (Number(slip.kasbon_potong_total) || 0) > 0 ? ' & potong kasbon ' + formatRupiah_(slip.kasbon_potong_total) : '';
    return {
      pesan: 'Gaji ' + slip.pegawai_nama + ' (' + slip.no_slip + ') lunas dibayar' + infoKasbon + (biayaInfo.biaya_no ? ' • Biaya ' + biayaInfo.biaya_no : '') + '.',
      item: Object.assign({}, updated, {
        pegawai_hp: pgw ? formatHpBaca_(pgw.hp || '') : '',
        pegawai_kode: pgw ? (pgw.kode || '') : '',
        bonus_list: Array.isArray(updated.bonus_json) ? updated.bonus_json : [],
        potongan_list: Array.isArray(updated.potongan_json) ? updated.potongan_json : [],
        kasbon_potong_total: Number(updated.kasbon_potong_total) || 0,
        kasbon_potong_list: kasbonFinal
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

    // Jika slip gaji memotong kasbon pegawai, kembalikan saldo kasbon agar tidak hilang
    const jmlKasbonDikembalikan = batalkanPotongKasbonSlip_(ctx, slip.id);

    ubahBaris_('Penggajian_Pegawai', [{
      id: id,
      data: { status_bayar: 'batal', deleted: true }
    }], ctx.user.id);

    catatAudit_(ctx.user.id, 'gaji_delete', 'PENGGAJIAN', slip.no_slip, {
      pegawai: slip.pegawai_nama,
      total_bersih: slip.total_bersih,
      biaya_dibatalkan: slip.biaya_no || '',
      kasbon_dipulihkan: jmlKasbonDikembalikan
    });

    const extras = [];
    if (slip.biaya_no) extras.push('Biaya ' + slip.biaya_no + ' dibatalkan');
    if (jmlKasbonDikembalikan > 0) extras.push('potongan kasbon ' + formatRupiah_(jmlKasbonDikembalikan) + ' dipulihkan');
    return {
      pesan: 'Slip gaji ' + slip.no_slip + ' berhasil dibatalkan' + (extras.length ? ' (' + extras.join(', ') + ').' : '.')
    };
  });
}

/* ---------- 10.4 KASBON PEGAWAI & PEMBAYARAN BON ---------- */

/** Ambil daftar kasbon aktif (belum lunas & masih punya sisa) untuk seorang pegawai, urut terlama dulu. */
function ambilKasbonAktifPegawai_(pegawaiId) {
  if (!pegawaiId) return [];
  const list = bacaSemua_('Kasbon_Pegawai').filter(function (kb) {
    return !kb.deleted &&
      kb.pegawai_id === pegawaiId &&
      kb.status !== 'batal' &&
      kb.status !== 'lunas' &&
      (Number(kb.sisa) || 0) > 0;
  });
  list.sort(function (a, b) {
    return String(a.tanggal || a.created_at || '').localeCompare(String(b.tanggal || b.created_at || ''));
  });
  return list.map(function (kb) {
    return {
      id: kb.id,
      no_kasbon: kb.no_kasbon || '',
      tanggal: String(kb.tanggal || kb.created_at || ''),
      jumlah: Number(kb.jumlah) || 0,
      terbayar: Number(kb.terbayar) || 0,
      sisa: Number(kb.sisa) || 0,
      status: kb.status || 'belum',
      jatuh_tempo: kb.jatuh_tempo || '',
      keterangan: kb.keterangan || ''
    };
  });
}

/** Hitung ulang saldo terbayar, sisa, & status sebuah kasbon langsung dari buku Kasbon_Bayar. */
function hitungUlangSaldoKasbon_(kasbonId, userId) {
  const kb = cariById_('Kasbon_Pegawai', kasbonId);
  if (!kb || kb.deleted || kb.status === 'batal') return kb;

  const bayarList = bacaSemua_('Kasbon_Bayar').filter(function (by) {
    return !by.deleted && by.kasbon_id === kasbonId;
  });
  const totalBayar = bayarList.reduce(function (s, by) {
    return s + Math.max(0, Math.round(Number(by.jumlah) || 0));
  }, 0);

  const jumlahAwal = Math.max(0, Math.round(Number(kb.jumlah) || 0));
  const terbayar = Math.min(jumlahAwal, totalBayar);
  const sisa = Math.max(0, jumlahAwal - terbayar);
  let statusBaru = 'belum';
  if (sisa === 0 && jumlahAwal > 0) statusBaru = 'lunas';
  else if (terbayar > 0) statusBaru = 'sebagian';

  return ubahBaris_('Kasbon_Pegawai', [{
    id: kasbonId,
    data: {
      terbayar: terbayar,
      sisa: sisa,
      status: statusBaru
    }
  }], userId)[0];
}

/** Validasi array potongan kasbon saat pembuatan / pembayaran slip gaji: [{ kasbon_id, nominal }]. */
function sanitasiKasbonPotongList_(arr, pegawaiId) {
  if (!Array.isArray(arr) || !arr.length) return [];
  const merged = {};
  arr.forEach(function (it) {
    if (!it || typeof it !== 'object') return;
    const kbId = String(it.kasbon_id || it.id || '').trim();
    const nom = Math.max(0, Math.round(Number(it.nominal) || 0));
    if (!kbId || nom <= 0) return;
    merged[kbId] = (merged[kbId] || 0) + nom;
  });

  const hasil = [];
  Object.keys(merged).forEach(function (kbId) {
    const kb = cariById_('Kasbon_Pegawai', kbId);
    if (!kb || kb.deleted || kb.status === 'batal') {
      gagal_(KODE.NOT_FOUND, 'Data kasbon tidak ditemukan atau sudah dibatalkan.');
    }
    if (kb.pegawai_id !== pegawaiId) {
      gagal_(KODE.VALIDATION, 'Kasbon ' + kb.no_kasbon + ' bukan milik pegawai yang dipilih.');
    }
    const sisa = Math.max(0, Math.round(Number(kb.sisa) || 0));
    const nom = merged[kbId];
    if (sisa <= 0 || kb.status === 'lunas') {
      gagal_(KODE.CONFLICT, 'Kasbon ' + kb.no_kasbon + ' sudah lunas.');
    }
    if (nom > sisa) {
      gagal_(KODE.VALIDATION, 'Potongan kasbon ' + kb.no_kasbon + ' (' + formatRupiah_(nom) + ') melebihi sisa kasbon (' + formatRupiah_(sisa) + ').');
    }
    hasil.push({
      kasbon_id: kb.id,
      no_kasbon: kb.no_kasbon || '',
      nominal: nom,
      bayar_id: ''
    });
  });
  return hasil;
}

/** Catat pembayaran kasbon otomatis melalui potongan Slip Gaji (metode = potong_gaji). */
function terapkanPotongKasbonSlip_(ctx, slipId, noSlip, pegawaiId, pegawaiNama, kasbonPotongList, waktuBayar) {
  if (!kasbonPotongList || !kasbonPotongList.length) return [];
  pastikanFormatTeksPegawai_('Kasbon_Pegawai');
  pastikanFormatTeksPegawai_('Kasbon_Bayar');

  const tgl = waktuBayar || sekarang_();
  const dicatatOleh = ctx.user.nama || ctx.user.username || 'Owner';
  const out = [];

  kasbonPotongList.forEach(function (it) {
    const kb = cariById_('Kasbon_Pegawai', it.kasbon_id);
    if (!kb || kb.deleted || kb.status === 'batal') {
      gagal_(KODE.NOT_FOUND, 'Kasbon ' + (it.no_kasbon || it.kasbon_id) + ' tidak ditemukan.');
    }
    const sisa = Math.max(0, Math.round(Number(kb.sisa) || 0));
    if (it.nominal > sisa) {
      gagal_(KODE.CONFLICT, 'Sisa kasbon ' + kb.no_kasbon + ' sudah berubah (' + formatRupiah_(sisa) + '). Muat ulang slip gaji.');
    }

    const noBayar = nomorBerikut_('KBB');
    const rowBayar = tambahBaris_('Kasbon_Bayar', [{
      no_bayar: noBayar,
      kasbon_id: kb.id,
      no_kasbon: kb.no_kasbon || '',
      pegawai_id: pegawaiId,
      pegawai_nama: pegawaiNama,
      tanggal: tgl,
      jumlah: it.nominal,
      metode: 'potong_gaji',
      tujuan_kas: '',
      shift_id: '',
      ref_slip_id: slipId,
      ref_no_slip: noSlip,
      catatan: 'Potong otomatis dari Slip Gaji ' + noSlip,
      dicatat_oleh: dicatatOleh,
      user_id: ctx.user.id
    }], ctx.user.id)[0];

    hitungUlangSaldoKasbon_(kb.id, ctx.user.id);

    out.push({
      kasbon_id: kb.id,
      no_kasbon: kb.no_kasbon || '',
      nominal: it.nominal,
      bayar_id: rowBayar.id,
      no_bayar: noBayar
    });
  });

  return out;
}

/** Pulihkan kasbon yang terpotong oleh sebuah slip gaji ketika slip tersebut dibatalkan. */
function batalkanPotongKasbonSlip_(ctx, slipId) {
  if (!slipId) return 0;
  const terkait = bacaSemua_('Kasbon_Bayar').filter(function (by) {
    return !by.deleted && by.ref_slip_id === slipId;
  });
  if (!terkait.length) return 0;

  let totalDipulihkan = 0;
  const affectedKasbon = {};
  terkait.forEach(function (by) {
    totalDipulihkan += Math.max(0, Math.round(Number(by.jumlah) || 0));
    affectedKasbon[by.kasbon_id] = true;
    ubahBaris_('Kasbon_Bayar', [{ id: by.id, data: { deleted: true } }], ctx.user.id);
  });

  Object.keys(affectedKasbon).forEach(function (kbId) {
    hitungUlangSaldoKasbon_(kbId, ctx.user.id);
  });

  return totalDipulihkan;
}

/** kasbon.list — Daftar & laporan kasbon pegawai, riwayat pembayaran/cicilan, serta saldo per pegawai. */
function aksiKasbonList_(ctx) {
  const p = ctx.payload || {};
  const statusFilter = String(p.status || '').trim().toLowerCase();
  const pegawaiId = p.pegawai_id ? String(p.pegawai_id).trim() : '';
  const bulan = (p.bulan && /^\d{4}-\d{2}$/.test(String(p.bulan).trim())) ? String(p.bulan).trim() : '';
  const q = p.q ? String(p.q).toLowerCase().trim() : '';

  const pgwMap = {};
  bacaSemua_('Pegawai').forEach(function (pg) { pgwMap[pg.id] = pg; });

  const semuaKasbon = bacaSemua_('Kasbon_Pegawai').filter(function (kb) {
    return !kb.deleted && kb.status !== 'batal';
  });

  const bayarByKasbon = {};
  const semuaBayar = bacaSemua_('Kasbon_Bayar').filter(function (by) { return !by.deleted; });
  semuaBayar.sort(function (a, b) {
    return String(b.tanggal || b.created_at || '').localeCompare(String(a.tanggal || a.created_at || ''));
  });
  semuaBayar.forEach(function (by) {
    if (!bayarByKasbon[by.kasbon_id]) bayarByKasbon[by.kasbon_id] = [];
    bayarByKasbon[by.kasbon_id].push({
      id: by.id,
      no_bayar: by.no_bayar || '',
      kasbon_id: by.kasbon_id,
      no_kasbon: by.no_kasbon || '',
      tanggal: String(by.tanggal || by.created_at || ''),
      jumlah: Number(by.jumlah) || 0,
      metode: by.metode || 'tunai',
      tujuan_kas: by.tujuan_kas || '',
      ref_slip_id: by.ref_slip_id || '',
      ref_no_slip: by.ref_no_slip || '',
      catatan: by.catatan || '',
      dicatat_oleh: by.dicatat_oleh || ''
    });
  });

  // Ringkasan global saldo aktif & rekap per pegawai (seluruh kasbon berjalan tanpa terpotong filter bulan)
  let totalSisaAktif = 0;
  let countAktif = 0;
  let totalPinjamSemua = 0;
  let totalTerbayarSemua = 0;
  const rekapPgwMap = {};

  semuaKasbon.forEach(function (kb) {
    const jml = Number(kb.jumlah) || 0;
    const tby = Number(kb.terbayar) || 0;
    const sisa = Number(kb.sisa) || 0;
    totalPinjamSemua += jml;
    totalTerbayarSemua += tby;
    if (kb.status !== 'lunas' && sisa > 0) {
      totalSisaAktif += sisa;
      countAktif++;
    }
    const pid = kb.pegawai_id || kb.pegawai_nama;
    const pg = pgwMap[kb.pegawai_id];
    if (!rekapPgwMap[pid]) {
      rekapPgwMap[pid] = {
        pegawai_id: kb.pegawai_id || '',
        pegawai_nama: kb.pegawai_nama || (pg ? pg.nama : 'Pegawai'),
        jabatan: kb.jabatan || (pg ? pg.jabatan : ''),
        pegawai_hp: pg ? formatHpBaca_(pg.hp || '') : '',
        jumlah_bon_total: 0,
        jumlah_bon_aktif: 0,
        total_pinjam: 0,
        total_terbayar: 0,
        total_sisa: 0
      };
    }
    rekapPgwMap[pid].jumlah_bon_total++;
    if (kb.status !== 'lunas' && sisa > 0) rekapPgwMap[pid].jumlah_bon_aktif++;
    rekapPgwMap[pid].total_pinjam += jml;
    rekapPgwMap[pid].total_terbayar += tby;
    rekapPgwMap[pid].total_sisa += sisa;
  });

  const rekapPegawai = Object.values(rekapPgwMap).sort(function (a, b) {
    if (b.total_sisa !== a.total_sisa) return b.total_sisa - a.total_sisa;
    return String(a.pegawai_nama || '').localeCompare(String(b.pegawai_nama || ''));
  });

  // Hitung rincian pembayaran pada periode filter bulan (atau semua)
  let totalPotongGaji = 0;
  let totalBayarLangsung = 0;
  semuaBayar.forEach(function (by) {
    if (pegawaiId && by.pegawai_id !== pegawaiId) return;
    if (bulan && String(by.tanggal || by.created_at || '').substring(0, 7) !== bulan) return;
    const nom = Number(by.jumlah) || 0;
    if (by.metode === 'potong_gaji') totalPotongGaji += nom;
    else totalBayarLangsung += nom;
  });

  // Terapkan filter untuk daftar transaksi kasbon
  const filtered = semuaKasbon.filter(function (kb) {
    if (pegawaiId && kb.pegawai_id !== pegawaiId) return false;
    if (statusFilter === 'aktif') {
      if (kb.status === 'lunas' || (Number(kb.sisa) || 0) <= 0) return false;
    } else if (statusFilter && statusFilter !== 'semua') {
      if (String(kb.status || '').toLowerCase() !== statusFilter) return false;
    }
    if (bulan) {
      const mKb = String(kb.tanggal || kb.created_at || '').substring(0, 7);
      const adaBayarBulan = (bayarByKasbon[kb.id] || []).some(function (by) {
        return String(by.tanggal || '').substring(0, 7) === bulan;
      });
      if (mKb !== bulan && !adaBayarBulan) return false;
    }
    if (q) {
      const mNo = String(kb.no_kasbon || '').toLowerCase().indexOf(q) !== -1;
      const mNama = String(kb.pegawai_nama || '').toLowerCase().indexOf(q) !== -1;
      const mKet = String(kb.keterangan || '').toLowerCase().indexOf(q) !== -1;
      if (!mNo && !mNama && !mKet) return false;
    }
    return true;
  });

  filtered.sort(function (a, b) {
    return String(b.tanggal || b.created_at || '').localeCompare(String(a.tanggal || a.created_at || ''));
  });

  let totalPinjamPeriode = 0;
  let totalSisaFiltered = 0;
  let countLunas = 0;
  const isOwnerKasbon = ctx.user && ctx.user.role === ROLE.OWNER;
  const isKasirKasbon = ctx.user && ctx.user.role === ROLE.KASIR;

  const items = filtered.map(function (kb) {
    const pg = pgwMap[kb.pegawai_id];
    const jml = Number(kb.jumlah) || 0;
    const tby = Number(kb.terbayar) || 0;
    const sisa = Number(kb.sisa) || 0;
    totalPinjamPeriode += jml;
    totalSisaFiltered += sisa;
    if (kb.status === 'lunas') countLunas++;

    const rawRiwayat = bayarByKasbon[kb.id] || [];
    const riwayatAman = isOwnerKasbon
      ? rawRiwayat
      : rawRiwayat.map(function (rb) {
          const salin = Object.assign({}, rb);
          salin.ref_slip_id = '';
          salin.ref_no_slip = '';
          return salin;
        });

    return {
      id: kb.id,
      no_kasbon: kb.no_kasbon || '',
      pegawai_id: kb.pegawai_id,
      pegawai_nama: kb.pegawai_nama || (pg ? pg.nama : ''),
      jabatan: kb.jabatan || (pg ? pg.jabatan : ''),
      pegawai_hp: (!isKasirKasbon && pg) ? formatHpBaca_(pg.hp || '') : '',
      pegawai_kode: pg ? (pg.kode || '') : '',
      tanggal: String(kb.tanggal || kb.created_at || ''),
      jumlah: jml,
      terbayar: tby,
      sisa: sisa,
      status: kb.status || 'belum',
      sumber_dana: kb.sumber_dana || 'kas_toko',
      shift_id: kb.shift_id || '',
      jatuh_tempo: kb.jatuh_tempo || '',
      keterangan: kb.keterangan || '',
      dicatat_oleh: kb.dicatat_oleh || '',
      riwayat_bayar: riwayatAman
    };
  });

  return {
    ringkasan: {
      total_sisa_aktif: totalSisaAktif,
      count_aktif: countAktif,
      total_pinjam_semua: totalPinjamSemua,
      total_terbayar_semua: totalTerbayarSemua,
      total_pinjam_periode: totalPinjamPeriode,
      total_sisa_filtered: totalSisaFiltered,
      total_bayar_periode: totalPotongGaji + totalBayarLangsung,
      total_potong_gaji: isOwnerKasbon ? totalPotongGaji : null,
      total_bayar_langsung: totalBayarLangsung,
      count_lunas: countLunas,
      total_transaksi: items.length
    },
    rekap_pegawai: rekapPegawai,
    items: items
  };
}

/** kasbon.create — Catat pinjaman / kasbon pegawai baru (Opsi B: Owner, Admin, & Kasir). */
function aksiKasbonCreate_(ctx) {
  const p = ctx.payload || {};
  const pegawaiId = V_.teks(p.pegawai_id, 'Pegawai', { wajib: true, maks: 80 });
  const pgw = cariById_('Pegawai', pegawaiId);
  if (!pgw || pgw.deleted || !pgw.aktif) {
    gagal_(KODE.NOT_FOUND, 'Pegawai aktif tidak ditemukan.');
  }

  const jumlah = Math.round(Number(p.jumlah) || 0);
  if (jumlah <= 0) {
    gagal_(KODE.VALIDATION, 'Nominal kasbon harus lebih besar dari Rp 0.');
  }

  let sumberDana = String(p.sumber_dana || (ctx.user.role === ROLE.KASIR ? 'kas_kasir' : 'kas_toko')).trim().toLowerCase();
  if (ctx.user.role === ROLE.KASIR) {
    sumberDana = 'kas_kasir';
  } else if (sumberDana !== 'kas_kasir' && sumberDana !== 'bank' && sumberDana !== 'kas_toko') {
    sumberDana = 'kas_toko';
  }

  const waktuSkrg = sekarang_();
  let tanggal = waktuSkrg;
  if (ctx.user.role !== ROLE.KASIR && p.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tanggal).trim())) {
    const tglInput = String(p.tanggal).trim();
    tanggal = (tglInput === waktuSkrg.substring(0, 10)) ? waktuSkrg : (tglInput + ' ' + waktuSkrg.substring(11, 19));
  }
  const jatuhTempo = (p.jatuh_tempo && /^\d{4}-\d{2}-\d{2}$/.test(String(p.jatuh_tempo).trim()))
    ? String(p.jatuh_tempo).trim()
    : '';
  const keterangan = V_.teks(p.keterangan || 'Kasbon pegawai', 'Keterangan', { wajib: true, min: 2, maks: 300 });

  return denganKunci_(function () {
    cekPeriodeTerkunci_(tanggal);
    pastikanFormatTeksPegawai_('Kasbon_Pegawai');

    let shiftId = '';
    if (sumberDana === 'kas_kasir' && typeof cariShiftAktifKasir_ === 'function') {
      const shiftAktif = cariShiftAktifKasir_(ctx.user.id);
      if (shiftAktif) shiftId = shiftAktif.id;
    }

    const noKasbon = nomorBerikut_('KBN');
    const dicatatOleh = ctx.user.nama || ctx.user.username || 'Petugas';
    const baru = tambahBaris_('Kasbon_Pegawai', [{
      no_kasbon: noKasbon,
      pegawai_id: pgw.id,
      pegawai_nama: pgw.nama,
      jabatan: pgw.jabatan || '',
      tanggal: tanggal,
      jumlah: jumlah,
      terbayar: 0,
      sisa: jumlah,
      status: 'belum',
      sumber_dana: sumberDana,
      shift_id: shiftId,
      jatuh_tempo: jatuhTempo,
      keterangan: keterangan,
      dicatat_oleh: dicatatOleh,
      user_id: ctx.user.id
    }], ctx.user.id)[0];

    catatAudit_(ctx.user.id, 'kasbon_create', 'KASBON', noKasbon, {
      pegawai: pgw.nama,
      jumlah: jumlah,
      sumber_dana: sumberDana,
      shift_id: shiftId,
      keterangan: keterangan
    });

    return {
      pesan: 'Kasbon ' + noKasbon + ' untuk ' + pgw.nama + ' sebesar ' + formatRupiah_(jumlah) + ' berhasil dicatat.',
      item: Object.assign({}, baru, {
        pegawai_hp: formatHpBaca_(pgw.hp || ''),
        pegawai_kode: pgw.kode || '',
        riwayat_bayar: []
      })
    };
  });
}

/** kasbon.bayar — Catat cicilan / pelunasan kasbon langsung (Tunai / Transfer). */
function aksiKasbonBayar_(ctx) {
  const p = ctx.payload || {};
  const kasbonId = V_.teks(p.id || p.kasbon_id, 'ID Kasbon', { wajib: true, maks: 80 });
  const kb = cariById_('Kasbon_Pegawai', kasbonId);
  if (!kb || kb.deleted || kb.status === 'batal') {
    gagal_(KODE.NOT_FOUND, 'Data kasbon tidak ditemukan.');
  }

  const sisaAwal = Math.max(0, Math.round(Number(kb.sisa) || 0));
  if (sisaAwal <= 0 || kb.status === 'lunas') {
    gagal_(KODE.CONFLICT, 'Kasbon ' + kb.no_kasbon + ' sudah berstatus Lunas.');
  }

  const jumlah = Math.round(Number(p.jumlah) || 0);
  if (jumlah <= 0) {
    gagal_(KODE.VALIDATION, 'Nominal pembayaran bon harus lebih besar dari Rp 0.');
  }
  if (jumlah > sisaAwal) {
    gagal_(KODE.VALIDATION, 'Nominal pembayaran (' + formatRupiah_(jumlah) + ') melebihi sisa kasbon (' + formatRupiah_(sisaAwal) + ').');
  }

  let metode = String(p.metode || 'tunai').trim().toLowerCase();
  if (metode !== 'tunai' && metode !== 'transfer') metode = 'tunai';

  let tujuanKas = String(p.tujuan_kas || (metode === 'transfer' ? 'bank' : (ctx.user.role === ROLE.KASIR ? 'kas_kasir' : 'kas_toko'))).trim().toLowerCase();
  if (metode === 'transfer') {
    tujuanKas = 'bank';
  } else if (ctx.user.role === ROLE.KASIR) {
    tujuanKas = 'kas_kasir';
  } else if (tujuanKas !== 'kas_kasir' && tujuanKas !== 'kas_toko') {
    tujuanKas = 'kas_toko';
  }

  const waktuSkrg = sekarang_();
  let tanggal = waktuSkrg;
  if (ctx.user.role !== ROLE.KASIR && p.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tanggal).trim())) {
    const tglIn = String(p.tanggal).trim();
    tanggal = (tglIn === waktuSkrg.substring(0, 10)) ? waktuSkrg : (tglIn + ' ' + waktuSkrg.substring(11, 19));
  }
  const catatan = V_.teks(p.catatan || '', 'Catatan', { maks: 300 });

  return denganKunci_(function () {
    cekPeriodeTerkunci_(tanggal);
    pastikanFormatTeksPegawai_('Kasbon_Pegawai');
    pastikanFormatTeksPegawai_('Kasbon_Bayar');

    // Validasi ulang sisa di dalam lock
    const kbLock = cariById_('Kasbon_Pegawai', kasbonId);
    const sisaLock = Math.max(0, Math.round(Number(kbLock.sisa) || 0));
    if (jumlah > sisaLock) {
      gagal_(KODE.CONFLICT, 'Sisa kasbon berubah menjadi ' + formatRupiah_(sisaLock) + '. Silakan muat ulang.');
    }

    let shiftId = '';
    if (metode === 'tunai' && tujuanKas === 'kas_kasir' && typeof cariShiftAktifKasir_ === 'function') {
      const shiftAktif = cariShiftAktifKasir_(ctx.user.id);
      if (shiftAktif) shiftId = shiftAktif.id;
    }

    const noBayar = nomorBerikut_('KBB');
    const dicatatOleh = ctx.user.nama || ctx.user.username || 'Petugas';
    const bayarBaru = tambahBaris_('Kasbon_Bayar', [{
      no_bayar: noBayar,
      kasbon_id: kbLock.id,
      no_kasbon: kbLock.no_kasbon || '',
      pegawai_id: kbLock.pegawai_id,
      pegawai_nama: kbLock.pegawai_nama,
      tanggal: tanggal,
      jumlah: jumlah,
      metode: metode,
      tujuan_kas: tujuanKas,
      shift_id: shiftId,
      ref_slip_id: '',
      ref_no_slip: '',
      catatan: catatan || (jumlah === sisaLock ? 'Pelunasan kasbon' : 'Cicilan kasbon'),
      dicatat_oleh: dicatatOleh,
      user_id: ctx.user.id
    }], ctx.user.id)[0];

    const kbUpdated = hitungUlangSaldoKasbon_(kbLock.id, ctx.user.id);
    const pgw = cariById_('Pegawai', kbLock.pegawai_id);

    catatAudit_(ctx.user.id, 'kasbon_bayar', 'KASBON', noBayar, {
      no_kasbon: kbLock.no_kasbon,
      pegawai: kbLock.pegawai_nama,
      jumlah: jumlah,
      metode: metode,
      tujuan_kas: tujuanKas,
      sisa_baru: kbUpdated.sisa,
      status_baru: kbUpdated.status
    });

    const stMsg = kbUpdated.status === 'lunas' ? ' — KASBON LUNAS!' : ' (Sisa: ' + formatRupiah_(kbUpdated.sisa) + ')';
    return {
      pesan: 'Pembayaran kasbon ' + kbLock.no_kasbon + ' sebesar ' + formatRupiah_(jumlah) + ' tercatat' + stMsg,
      bayar: bayarBaru,
      kasbon: Object.assign({}, kbUpdated, {
        pegawai_hp: pgw ? formatHpBaca_(pgw.hp || '') : '',
        pegawai_kode: pgw ? (pgw.kode || '') : ''
      })
    };
  });
}

/** kasbon.hapusBayar — Batalkan 1 entri pembayaran bon langsung (khusus Owner/Admin). */
function aksiKasbonHapusBayar_(ctx) {
  const p = ctx.payload || {};
  const bayarId = V_.teks(p.id || p.bayar_id, 'ID Pembayaran Kasbon', { wajib: true, maks: 80 });
  const by = cariById_('Kasbon_Bayar', bayarId);
  if (!by || by.deleted) {
    gagal_(KODE.NOT_FOUND, 'Riwayat pembayaran kasbon tidak ditemukan.');
  }
  if (by.metode === 'potong_gaji' || by.ref_slip_id) {
    gagal_(KODE.CONFLICT, 'Pembayaran ini berasal dari potongan Slip Gaji (' + (by.ref_no_slip || '-') + '). Batalkan Slip Gaji terkait jika ingin membatalkannya.');
  }

  return denganKunci_(function () {
    if (by.tanggal) cekPeriodeTerkunci_(by.tanggal);
    ubahBaris_('Kasbon_Bayar', [{ id: bayarId, data: { deleted: true } }], ctx.user.id);
    const kbUpdated = hitungUlangSaldoKasbon_(by.kasbon_id, ctx.user.id);

    catatAudit_(ctx.user.id, 'kasbon_hapus_bayar', 'KASBON', by.no_bayar || bayarId, {
      no_kasbon: by.no_kasbon,
      pegawai: by.pegawai_nama,
      jumlah: by.jumlah,
      sisa_baru: kbUpdated ? kbUpdated.sisa : 0
    });

    return {
      pesan: 'Pembayaran ' + (by.no_bayar || '') + ' (' + formatRupiah_(by.jumlah) + ') dibatalkan. Saldo kasbon diperbarui.',
      kasbon: kbUpdated
    };
  });
}

/** kasbon.delete — Batalkan catatan kasbon pegawai (khusus Owner/Admin). */
function aksiKasbonDelete_(ctx) {
  const p = ctx.payload || {};
  const id = V_.teks(p.id, 'ID Kasbon', { wajib: true, maks: 80 });
  const kb = cariById_('Kasbon_Pegawai', id);
  if (!kb || kb.deleted || kb.status === 'batal') {
    gagal_(KODE.NOT_FOUND, 'Data kasbon tidak ditemukan.');
  }

  return denganKunci_(function () {
    if (kb.tanggal) cekPeriodeTerkunci_(kb.tanggal);

    const bayarTerkait = bacaSemua_('Kasbon_Bayar').filter(function (by) {
      return !by.deleted && by.kasbon_id === id;
    });
    const adaPotongGaji = bayarTerkait.some(function (by) {
      return by.metode === 'potong_gaji' || Boolean(by.ref_slip_id);
    });
    if (adaPotongGaji) {
      gagal_(KODE.CONFLICT, 'Kasbon ' + kb.no_kasbon + ' sudah terhubung dengan potongan Slip Gaji. Batalkan Slip Gaji terkait terlebih dahulu.');
    }

    // Validasi seluruh periode pembayaran terlebih dahulu SEBELUM menghapus agar tidak terjadi partial-write
    bayarTerkait.forEach(function (by) {
      if (by.tanggal) cekPeriodeTerkunci_(by.tanggal);
    });
    if (bayarTerkait.length > 0) {
      ubahBaris_('Kasbon_Bayar', bayarTerkait.map(function (by) {
        return { id: by.id, data: { deleted: true } };
      }), ctx.user.id);
    }

    ubahBaris_('Kasbon_Pegawai', [{
      id: id,
      data: { status: 'batal', deleted: true }
    }], ctx.user.id);

    catatAudit_(ctx.user.id, 'kasbon_delete', 'KASBON', kb.no_kasbon, {
      pegawai: kb.pegawai_nama,
      jumlah: kb.jumlah,
      bayar_dibatalkan: bayarTerkait.length
    });

    return {
      pesan: 'Kasbon ' + kb.no_kasbon + ' atas nama ' + kb.pegawai_nama + ' berhasil dibatalkan.'
    };
  });
}
