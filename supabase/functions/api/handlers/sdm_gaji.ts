/**
 * sdm_gaji.ts — Handler Pegawai, Absensi Harian/Bulanan, Penggajian (Slip Gaji), & Kasbon Pegawai
 */

import {
  AppError, KODE, addDaysYmdWib, assertPeriodNotLocked, assertRole, auditLog,
  cleanText, formatWib, nextDocNumber, requireText, toIntRp, todayWibYmd,
  wibDayRangeIso, type TenantContext
} from '../../_shared/db.ts';
import { generateSortableId, hashSecret, verifySecret } from '../../_shared/crypto.ts';

function parseHmToMinutes(hm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hm || '').trim());
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function nowWibHm(): string {
  return formatWib().slice(11, 16);
}

function sanitizePegawai(pgw: Record<string, unknown>, role: string) {
  const base: Record<string, unknown> = {
    id: pgw.id, kode: pgw.kode, nama: pgw.nama, jabatan: pgw.jabatan,
    hp: role === 'kasir' ? '' : (pgw.hp || ''),
    jam_masuk_std: pgw.jam_masuk_std || '07:30',
    jam_pulang_std: pgw.jam_pulang_std || '16:30',
    toleransi_telat: Number(pgw.toleransi_telat ?? 15),
    punya_pin: Boolean(pgw.pin_hash),
    aktif: Boolean(pgw.aktif)
  };
  if (role === 'owner') {
    base.alamat = pgw.alamat || '';
    base.user_id = pgw.user_id || '';
    base.skema_gaji = pgw.skema_gaji || 'harian';
    base.gaji_pokok = toIntRp(pgw.gaji_pokok);
    base.uang_makan = toIntRp(pgw.uang_makan);
    base.tarif_lembur = toIntRp(pgw.tarif_lembur);
    base.tanggal_masuk = pgw.tanggal_masuk || '';
    base.catatan = pgw.catatan || '';
  }
  return base;
}

async function recalcKasbonBalance(ctx: TenantContext, kasbonId: string) {
  const [{ data: kb }, { data: pays }] = await Promise.all([
    ctx.db.from('kasbon_pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('id', kasbonId).maybeSingle(),
    ctx.db.from('kasbon_bayar').select('jumlah').eq('tenant_id', ctx.tenant.id).eq('kasbon_id', kasbonId).eq('deleted', false)
  ]);
  if (!kb) return null;
  const terbayar = (pays || []).reduce((s, x) => s + toIntRp(x.jumlah), 0);
  const jumlah = toIntRp(kb.jumlah);
  const sisa = Math.max(0, jumlah - terbayar);
  const status = sisa <= 0 ? 'lunas' : terbayar > 0 ? 'sebagian' : 'belum';
  const { data: upd } = await ctx.db
    .from('kasbon_pegawai')
    .update({ terbayar, sisa, status })
    .eq('tenant_id', ctx.tenant.id)
    .eq('id', kasbonId)
    .select('*')
    .single();
  return upd || { ...kb, terbayar, sisa, status };
}

// ----------------------------------------------------------------------------
// PEGAWAI
// ----------------------------------------------------------------------------

export async function handlePegawaiList(ctx: TenantContext) {
  const isOwner = ctx.user.role === 'owner';
  const includeInactive = isOwner && Boolean(ctx.payload.termasuk_nonaktif);
  let query = ctx.db.from('pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('nama');
  if (!includeInactive) query = query.eq('aktif', true);
  const { data, error } = await query;
  if (error) throw new AppError(KODE.SERVER, error.message);

  const q = cleanText(ctx.payload.q, 100).toLowerCase();
  const items = (data || [])
    .filter((x) => !q || String(x.nama).toLowerCase().includes(q) || String(x.kode).toLowerCase().includes(q) || String(x.jabatan).toLowerCase().includes(q))
    .map((x) => sanitizePegawai(x, ctx.user.role));
  return { items, total: items.length };
}

export async function handlePegawaiCreate(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const p = ctx.payload;
  const nama = requireText(p.nama, 'Nama Pegawai', 2, 120);
  const jabatan = cleanText(p.jabatan || 'Staf Toko', 80);
  if (jabatan.length < 2) throw new AppError(KODE.VALIDATION, 'Jabatan minimal 2 karakter.');
  const skema = ['harian', 'mingguan', 'bulanan'].includes(String(p.skema_gaji || 'harian')) ? String(p.skema_gaji || 'harian') : 'harian';

  let pinHash = '';
  let salt = '';
  if (p.pin_absen) {
    const pinStr = String(p.pin_absen).trim();
    if (!/^\d{4,6}$/.test(pinStr)) throw new AppError(KODE.VALIDATION, 'PIN absen harus 4-6 digit angka.');
    const h = await hashSecret(pinStr);
    pinHash = h.hash; salt = h.salt;
  }

  const kode = await nextDocNumber(ctx.db, ctx.tenant.id, 'PGW', true);
  const tglMasuk = p.tanggal_masuk && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tanggal_masuk)) ? String(p.tanggal_masuk) : todayWibYmd();

  const { data: saved, error } = await ctx.db.from('pegawai').insert({
    id: generateSortableId('pgw'), tenant_id: ctx.tenant.id, kode, nama, jabatan,
    hp: cleanText(p.hp, 30), alamat: cleanText(p.alamat, 300), user_id: cleanText(p.user_id, 80),
    pin_hash: pinHash, salt, skema_gaji: skema,
    gaji_pokok: Math.max(0, toIntRp(p.gaji_pokok, 0)), uang_makan: Math.max(0, toIntRp(p.uang_makan, 0)),
    tarif_lembur: Math.max(0, toIntRp(p.tarif_lembur, 0)),
    jam_masuk_std: cleanText(p.jam_masuk_std || '07:30', 10), jam_pulang_std: cleanText(p.jam_pulang_std || '16:30', 10),
    toleransi_telat: Math.min(180, Math.max(0, toIntRp(p.toleransi_telat, 15))),
    tanggal_masuk: tglMasuk, aktif: true, catatan: cleanText(p.catatan, 300), created_by: ctx.user.id
  }).select('*').single();
  if (error || !saved) throw new AppError(KODE.SERVER, error?.message || 'Gagal menambah pegawai.');

  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'pegawai_create', 'PEGAWAI', kode, { nama });
  return { pesan: `Pegawai "${nama}" (${kode}) berhasil ditambahkan.`, item: sanitizePegawai(saved, 'owner') };
}

export async function handlePegawaiUpdate(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const p = ctx.payload;
  const id = requireText(p.id, 'ID Pegawai', 3, 80);
  const { data: old } = await ctx.db.from('pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!old) throw new AppError(KODE.NOT_FOUND, 'Pegawai tidak ditemukan.');

  const patch: Record<string, unknown> = {};
  if (p.nama !== undefined) patch.nama = requireText(p.nama, 'Nama Pegawai', 2, 120);
  if (p.jabatan !== undefined) patch.jabatan = requireText(p.jabatan, 'Jabatan', 2, 80);
  if (p.hp !== undefined) patch.hp = cleanText(p.hp, 30);
  if (p.alamat !== undefined) patch.alamat = cleanText(p.alamat, 300);
  if (p.user_id !== undefined) patch.user_id = cleanText(p.user_id, 80);
  if (p.skema_gaji !== undefined && ['harian', 'mingguan', 'bulanan'].includes(String(p.skema_gaji))) patch.skema_gaji = String(p.skema_gaji);
  if (p.gaji_pokok !== undefined) patch.gaji_pokok = Math.max(0, toIntRp(p.gaji_pokok, 0));
  if (p.uang_makan !== undefined) patch.uang_makan = Math.max(0, toIntRp(p.uang_makan, 0));
  if (p.tarif_lembur !== undefined) patch.tarif_lembur = Math.max(0, toIntRp(p.tarif_lembur, 0));
  if (p.jam_masuk_std !== undefined) patch.jam_masuk_std = cleanText(p.jam_masuk_std, 10);
  if (p.jam_pulang_std !== undefined) patch.jam_pulang_std = cleanText(p.jam_pulang_std, 10);
  if (p.toleransi_telat !== undefined) patch.toleransi_telat = Math.min(180, Math.max(0, toIntRp(p.toleransi_telat, 15)));
  if (p.tanggal_masuk !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tanggal_masuk))) patch.tanggal_masuk = String(p.tanggal_masuk);
  if (p.catatan !== undefined) patch.catatan = cleanText(p.catatan, 300);
  if (p.aktif !== undefined) patch.aktif = Boolean(p.aktif);

  if (p.hapus_pin === true) {
    patch.pin_hash = ''; patch.salt = '';
  } else if (p.pin_absen) {
    const pinStr = String(p.pin_absen).trim();
    if (!/^\d{4,6}$/.test(pinStr)) throw new AppError(KODE.VALIDATION, 'PIN absen harus 4-6 digit angka.');
    const h = await hashSecret(pinStr);
    patch.pin_hash = h.hash; patch.salt = h.salt;
  }

  const { data: upd, error } = await ctx.db.from('pegawai').update(patch).eq('tenant_id', ctx.tenant.id).eq('id', id).select('*').single();
  if (error || !upd) throw new AppError(KODE.SERVER, error?.message || 'Gagal memperbarui pegawai.');
  return { pesan: `Data pegawai "${upd.nama}" diperbarui.`, item: sanitizePegawai(upd, 'owner') };
}

export async function handlePegawaiDelete(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const id = requireText(ctx.payload.id, 'ID Pegawai', 3, 80);
  const { data: old } = await ctx.db.from('pegawai').select('id, nama').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!old) throw new AppError(KODE.NOT_FOUND, 'Pegawai tidak ditemukan.');

  const { count: activeKasbon } = await ctx.db
    .from('kasbon_pegawai')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', ctx.tenant.id)
    .eq('pegawai_id', id)
    .eq('deleted', false)
    .neq('status', 'lunas');
  if ((activeKasbon || 0) > 0) throw new AppError(KODE.CONFLICT, 'Pegawai masih memiliki kasbon aktif yang belum lunas.');

  await ctx.db.from('pegawai').update({ aktif: false, deleted: true }).eq('tenant_id', ctx.tenant.id).eq('id', id);
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'pegawai_delete', 'PEGAWAI', id, { nama: old.nama });
  return { pesan: `Pegawai "${old.nama}" berhasil dihapus.` };
}

// ----------------------------------------------------------------------------
// ABSENSI
// ----------------------------------------------------------------------------

async function verifyAbsenPinIfRequired(pgw: Record<string, unknown>, ctx: TenantContext) {
  const bypass = ctx.payload.bypass_pin === true && (ctx.user.role === 'owner' || ctx.user.role === 'admin');
  if (!bypass && pgw.pin_hash && pgw.salt) {
    const pin = cleanText(ctx.payload.pin_absen, 12);
    if (!pin) throw new AppError(KODE.VALIDATION, 'PIN absen pegawai wajib dimasukkan.');
    const ok = await verifySecret(pin, String(pgw.pin_hash), String(pgw.salt));
    if (!ok) throw new AppError(KODE.VALIDATION, 'PIN absen pegawai salah.');
  }
}

export async function handleAbsensiHarian(ctx: TenantContext) {
  const today = todayWibYmd();
  const tanggal = ctx.user.role === 'kasir'
    ? today
    : (ctx.payload.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(String(ctx.payload.tanggal)) ? String(ctx.payload.tanggal) : today);

  const [{ data: pgws }, { data: absRows }] = await Promise.all([
    ctx.db.from('pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).eq('aktif', true).order('nama'),
    ctx.db.from('absensi_pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('tanggal', tanggal).eq('deleted', false)
  ]);

  const absMap = new Map((absRows || []).map((a) => [a.pegawai_id, a]));
  let hadir = 0, belumPulang = 0, terlambat = 0, tidakHadir = 0, belumAbsen = 0;

  const items = (pgws || []).map((pg) => {
    const ab = absMap.get(pg.id) || null;
    if (!ab) belumAbsen++;
    else if (ab.status === 'hadir' || ab.status === 'setengah_hari') {
      hadir++;
      if (!ab.jam_pulang) belumPulang++;
      if (Number(ab.terlambat_menit) > 0) terlambat++;
    } else tidakHadir++;
    return {
      pegawai: sanitizePegawai(pg, ctx.user.role),
      absensi: ab
        ? { id: ab.id, tanggal: ab.tanggal, jam_masuk: ab.jam_masuk, jam_pulang: ab.jam_pulang, status: ab.status, terlambat_menit: ab.terlambat_menit, durasi_menit: ab.durasi_menit, lembur_jam: Number(ab.lembur_jam || 0), catatan: ab.catatan, dicatat_oleh: ab.dicatat_oleh }
        : null
    };
  });

  return {
    tanggal,
    waktu_server: formatWib(),
    ringkasan: { total_pegawai: items.length, hadir, belum_pulang: belumPulang, terlambat, tidak_hadir: tidakHadir, belum_absen: belumAbsen },
    items
  };
}

export async function handleAbsensiCheckin(ctx: TenantContext) {
  const pgwId = requireText(ctx.payload.pegawai_id, 'Pegawai', 3, 80);
  const { data: pgw } = await ctx.db.from('pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('id', pgwId).eq('deleted', false).eq('aktif', true).maybeSingle();
  if (!pgw) throw new AppError(KODE.NOT_FOUND, 'Pegawai tidak ditemukan atau nonaktif.');
  await verifyAbsenPinIfRequired(pgw, ctx);

  const today = todayWibYmd();
  const jamNow = nowWibHm();
  const { data: existing } = await ctx.db.from('absensi_pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('pegawai_id', pgw.id).eq('tanggal', today).eq('deleted', false).maybeSingle();
  if (existing && existing.jam_masuk) throw new AppError(KODE.CONFLICT, `${pgw.nama} sudah check-in hari ini pada ${existing.jam_masuk}.`);

  const nowMin = parseHmToMinutes(jamNow) || 0;
  const stdMin = parseHmToMinutes(pgw.jam_masuk_std || '07:30') || 450;
  const tol = Number(pgw.toleransi_telat ?? 15);
  const telat = nowMin > stdMin + tol ? nowMin - stdMin : 0;

  let saved;
  if (existing) {
    const { data } = await ctx.db.from('absensi_pegawai').update({
      jam_masuk: jamNow, status: 'hadir', terlambat_menit: telat, catatan: cleanText(ctx.payload.catatan || existing.catatan, 300), dicatat_oleh: ctx.user.nama
    }).eq('tenant_id', ctx.tenant.id).eq('id', existing.id).select('*').single();
    saved = data;
  } else {
    const { data } = await ctx.db.from('absensi_pegawai').insert({
      id: generateSortableId('abs'), tenant_id: ctx.tenant.id, pegawai_id: pgw.id, pegawai_nama: pgw.nama,
      tanggal: today, jam_masuk: jamNow, status: 'hadir', terlambat_menit: telat,
      catatan: cleanText(ctx.payload.catatan, 300), dicatat_oleh: ctx.user.nama, created_by: ctx.user.id
    }).select('*').single();
    saved = data;
  }

  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'absensi_checkin', 'ABSENSI', pgw.id, { tanggal: today, jam_masuk: jamNow, telat });
  return { pesan: `Check-in ${pgw.nama} berhasil (${jamNow}).`, item: saved };
}

export async function handleAbsensiCheckout(ctx: TenantContext) {
  const pgwId = requireText(ctx.payload.pegawai_id, 'Pegawai', 3, 80);
  const { data: pgw } = await ctx.db.from('pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('id', pgwId).eq('deleted', false).eq('aktif', true).maybeSingle();
  if (!pgw) throw new AppError(KODE.NOT_FOUND, 'Pegawai tidak ditemukan.');
  await verifyAbsenPinIfRequired(pgw, ctx);

  const today = todayWibYmd();
  const yesterday = addDaysYmdWib(-1);
  let { data: abs } = await ctx.db.from('absensi_pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('pegawai_id', pgw.id).eq('tanggal', today).eq('deleted', false).maybeSingle();
  let overnight = false;
  if (!abs || !abs.jam_masuk) {
    const { data: yAbs } = await ctx.db.from('absensi_pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('pegawai_id', pgw.id).eq('tanggal', yesterday).eq('deleted', false).maybeSingle();
    if (yAbs && yAbs.jam_masuk && !yAbs.jam_pulang) { abs = yAbs; overnight = true; }
  }
  if (!abs || !abs.jam_masuk) throw new AppError(KODE.CONFLICT, `${pgw.nama} belum melakukan check-in.`);
  if (abs.jam_pulang) throw new AppError(KODE.CONFLICT, `${pgw.nama} sudah melakukan check-out pada ${abs.jam_pulang}.`);

  const jamOut = nowWibHm();
  const mIn = parseHmToMinutes(abs.jam_masuk) || 0;
  const mOut = parseHmToMinutes(jamOut) || 0;
  const durasi = overnight ? (1440 - mIn) + mOut : Math.max(0, mOut - mIn);
  const stdOut = parseHmToMinutes(pgw.jam_pulang_std || '16:30') || 990;
  let lembur = 0;
  if (ctx.payload.lembur_jam !== undefined && (ctx.user.role === 'owner' || ctx.user.role === 'admin')) {
    lembur = Math.min(16, Math.max(0, Math.round(Number(ctx.payload.lembur_jam) * 2) / 2));
  } else {
    const extraMin = (overnight ? mOut + 1440 : mOut) - stdOut;
    if (extraMin >= 30) lembur = Math.min(16, Math.floor(extraMin / 30) * 0.5);
  }

  const catBaru = cleanText(ctx.payload.catatan, 300) || abs.catatan;
  const { data: upd } = await ctx.db.from('absensi_pegawai').update({
    jam_pulang: jamOut, durasi_menit: durasi, lembur_jam: lembur, catatan: catBaru, dicatat_oleh: ctx.user.nama
  }).eq('tenant_id', ctx.tenant.id).eq('id', abs.id).select('*').single();

  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'absensi_checkout', 'ABSENSI', pgw.id, { tanggal: abs.tanggal, jam_pulang: jamOut, lembur });
  return { pesan: `Check-out ${pgw.nama} berhasil (${jamOut}).`, item: upd };
}

export async function handleAbsensiSimpanManual(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const p = ctx.payload;
  const pgwId = requireText(p.pegawai_id, 'Pegawai', 3, 80);
  const tanggal = p.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tanggal)) ? String(p.tanggal) : todayWibYmd();
  const status = ['hadir', 'setengah_hari', 'izin', 'sakit', 'alpha'].includes(String(p.status || 'hadir')) ? String(p.status || 'hadir') : 'hadir';
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id, tanggal);

  const { data: pgw } = await ctx.db.from('pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('id', pgwId).eq('deleted', false).maybeSingle();
  if (!pgw) throw new AppError(KODE.NOT_FOUND, 'Pegawai tidak ditemukan.');

  const jamMasuk = cleanText(p.jam_masuk, 10);
  const jamPulang = cleanText(p.jam_pulang, 10);
  const mIn = parseHmToMinutes(jamMasuk);
  const mOut = parseHmToMinutes(jamPulang);
  const stdIn = parseHmToMinutes(pgw.jam_masuk_std || '07:30') || 450;
  const telat = mIn !== null && mIn > stdIn + Number(pgw.toleransi_telat ?? 15) ? mIn - stdIn : 0;
  const durasi = mIn !== null && mOut !== null && mOut >= mIn ? mOut - mIn : 0;
  const lembur = Math.min(16, Math.max(0, Number(p.lembur_jam || 0)));

  const { data: existing } = await ctx.db.from('absensi_pegawai').select('id').eq('tenant_id', ctx.tenant.id).eq('pegawai_id', pgw.id).eq('tanggal', tanggal).eq('deleted', false).maybeSingle();
  const fields = {
    pegawai_nama: pgw.nama, jam_masuk: jamMasuk, jam_pulang: jamPulang, status,
    terlambat_menit: status === 'hadir' || status === 'setengah_hari' ? telat : 0,
    durasi_menit: durasi, lembur_jam: lembur, catatan: cleanText(p.catatan, 300), dicatat_oleh: ctx.user.nama
  };

  let saved;
  if (existing) {
    const { data } = await ctx.db.from('absensi_pegawai').update(fields).eq('tenant_id', ctx.tenant.id).eq('id', existing.id).select('*').single();
    saved = data;
  } else {
    const { data } = await ctx.db.from('absensi_pegawai').insert({
      id: generateSortableId('abs'), tenant_id: ctx.tenant.id, pegawai_id: pgw.id, tanggal, created_by: ctx.user.id, ...fields
    }).select('*').single();
    saved = data;
  }
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'absensi_manual', 'ABSENSI', pgw.id, { tanggal, status });
  return { pesan: `Absensi ${pgw.nama} (${tanggal}) berhasil disimpan.`, item: saved };
}

export async function handleAbsensiRekapBulanan(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const bulan = ctx.payload.bulan && /^\d{4}-\d{2}$/.test(String(ctx.payload.bulan)) ? String(ctx.payload.bulan) : todayWibYmd().slice(0, 7);
  const [yStr, mStr] = bulan.split('-');
  const jumlahHari = new Date(Date.UTC(parseInt(yStr, 10), parseInt(mStr, 10), 0)).getUTCDate();
  const tglMulai = `${bulan}-01`;
  const tglSelesai = `${bulan}-${String(jumlahHari).padStart(2, '0')}`;

  const [{ data: pgws }, { data: absRows }] = await Promise.all([
    ctx.db.from('pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).eq('aktif', true).order('nama'),
    ctx.db.from('absensi_pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).gte('tanggal', tglMulai).lte('tanggal', tglSelesai)
  ]);

  const byPgw = new Map<string, Array<Record<string, unknown>>>();
  for (const a of absRows || []) { const arr = byPgw.get(a.pegawai_id) || []; arr.push(a); byPgw.set(a.pegawai_id, arr); }

  let totHadir = 0, totSetengah = 0, totTelat = 0, totLembur = 0, totTidak = 0;
  const items = (pgws || []).map((pg) => {
    const rows = byPgw.get(pg.id) || [];
    let hadir = 0, setengahHari = 0, telatKali = 0, telatMin = 0, izin = 0, sakit = 0, alpha = 0, durasi = 0, lembur = 0;
    const harian: Record<string, unknown> = {};
    for (const a of rows) {
      harian[String(a.tanggal)] = a;
      if (a.status === 'hadir') hadir++;
      else if (a.status === 'setengah_hari') setengahHari++;
      else if (a.status === 'izin') izin++;
      else if (a.status === 'sakit') sakit++;
      else if (a.status === 'alpha') alpha++;
      if (Number(a.terlambat_menit) > 0) { telatKali++; telatMin += Number(a.terlambat_menit); }
      durasi += Number(a.durasi_menit || 0);
      lembur += Number(a.lembur_jam || 0);
    }
    totHadir += hadir; totSetengah += setengahHari; totTelat += telatKali; totLembur += lembur; totTidak += izin + sakit + alpha;
    return {
      pegawai: sanitizePegawai(pg, ctx.user.role),
      hadir, setengah_hari: setengahHari, terlambat_kali: telatKali, total_telat_menit: telatMin,
      izin, sakit, alpha, total_durasi_menit: durasi, total_lembur_jam: Math.round(lembur * 100) / 100, harian
    };
  });

  return {
    bulan, tgl_mulai: tglMulai, tgl_selesai: tglSelesai, jumlah_hari: jumlahHari,
    ringkasan: { total_pegawai: items.length, total_hadir: totHadir, total_setengah_hari: totSetengah, total_terlambat: totTelat, total_lembur_jam: Math.round(totLembur * 100) / 100, total_tidak_hadir: totTidak },
    items
  };
}

// ----------------------------------------------------------------------------
// PENGGAJIAN (SLIP GAJI)
// ----------------------------------------------------------------------------

export async function handleGajiHitungDraft(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const p = ctx.payload;
  const pgwId = requireText(p.pegawai_id, 'Pegawai', 3, 80);
  const tglMulai = p.tgl_mulai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tgl_mulai)) ? String(p.tgl_mulai) : todayWibYmd();
  const tglSelesai = p.tgl_selesai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tgl_selesai)) ? String(p.tgl_selesai) : tglMulai;

  const [{ data: pgw }, { data: absRows }, { data: kbRows }] = await Promise.all([
    ctx.db.from('pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('id', pgwId).eq('deleted', false).maybeSingle(),
    ctx.db.from('absensi_pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('pegawai_id', pgwId).eq('deleted', false).gte('tanggal', tglMulai).lte('tanggal', tglSelesai),
    ctx.db.from('kasbon_pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('pegawai_id', pgwId).eq('deleted', false).neq('status', 'lunas').order('tanggal')
  ]);
  if (!pgw) throw new AppError(KODE.NOT_FOUND, 'Pegawai tidak ditemukan.');

  const periodeTipe = ['harian', 'mingguan', 'bulanan'].includes(String(p.periode_tipe || pgw.skema_gaji)) ? String(p.periode_tipe || pgw.skema_gaji) : 'harian';
  let hadir = 0, setengah = 0, telat = 0, telatMin = 0, izin = 0, sakit = 0, alpha = 0, lemburJam = 0;
  for (const a of absRows || []) {
    if (a.status === 'hadir') hadir++;
    else if (a.status === 'setengah_hari') setengah++;
    else if (a.status === 'izin') izin++;
    else if (a.status === 'sakit') sakit++;
    else if (a.status === 'alpha') alpha++;
    if (Number(a.terlambat_menit) > 0) { telat++; telatMin += Number(a.terlambat_menit); }
    lemburJam += Number(a.lembur_jam || 0);
  }

  const hariEfektif = hadir + setengah * 0.5;
  const gajiPokok = pgw.skema_gaji === 'harian' ? Math.round(toIntRp(pgw.gaji_pokok) * hariEfektif) : toIntRp(pgw.gaji_pokok);
  const uangMakan = Math.round(toIntRp(pgw.uang_makan) * (hadir + setengah));
  const lemburNom = Math.round(toIntRp(pgw.tarif_lembur) * lemburJam);
  const kasbonAktif = (kbRows || []).map((k) => ({ ...k, tanggal: formatWib(k.tanggal) }));

  return {
    pegawai: sanitizePegawai(pgw, 'owner'),
    periode_tipe: periodeTipe, tgl_mulai: tglMulai, tgl_selesai: tglSelesai,
    kalkulasi: {
      hari_hadir: hadir, hari_setengah: setengah, hari_terlambat: telat, total_telat_menit: telatMin,
      hari_izin: izin, hari_sakit: sakit, hari_alpha: alpha, total_lembur_jam: Math.round(lemburJam * 100) / 100,
      gaji_pokok: gajiPokok, uang_makan: uangMakan, lembur_nominal: lemburNom
    },
    kasbon_aktif: kasbonAktif,
    total_sisa_kasbon: kasbonAktif.reduce((s, k) => s + toIntRp(k.sisa), 0)
  };
}

export async function handleGajiList(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const p = ctx.payload;
  let query = ctx.db.from('penggajian_pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('created_at', { ascending: false });
  if (p.pegawai_id) query = query.eq('pegawai_id', String(p.pegawai_id));
  if (p.periode_tipe) query = query.eq('periode_tipe', String(p.periode_tipe));
  if (p.status_bayar) query = query.eq('status_bayar', String(p.status_bayar));

  const [{ data: rows, error }, { data: pgws }] = await Promise.all([
    query,
    ctx.db.from('pegawai').select('id, kode, hp').eq('tenant_id', ctx.tenant.id)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const pgwMap = new Map((pgws || []).map((x) => [x.id, x]));
  let list = (rows || []).map((r) => {
    const pg = pgwMap.get(r.pegawai_id);
    return {
      ...r, created_at: formatWib(r.created_at), tanggal_bayar: r.tanggal_bayar ? formatWib(r.tanggal_bayar) : '',
      pegawai_hp: pg?.hp || '', pegawai_kode: pg?.kode || '',
      bonus_list: Array.isArray(r.bonus_json) ? r.bonus_json : [],
      potongan_list: Array.isArray(r.potongan_json) ? r.potongan_json : [],
      kasbon_potong_total: toIntRp(r.kasbon_potong_total),
      kasbon_potong_list: Array.isArray(r.kasbon_potong_json) ? r.kasbon_potong_json : []
    };
  });
  if (p.bulan && /^\d{4}-\d{2}$/.test(String(p.bulan))) {
    const ym = String(p.bulan);
    list = list.filter((x) => String(x.tgl_mulai || x.created_at).startsWith(ym) || String(x.tgl_selesai || '').startsWith(ym));
  }

  const lunas = list.filter((x) => x.status_bayar === 'lunas');
  const draft = list.filter((x) => x.status_bayar === 'draft');
  return {
    ringkasan: {
      total_slip: list.length,
      total_dibayar: lunas.reduce((s, x) => s + toIntRp(x.total_bersih), 0),
      total_draft: draft.reduce((s, x) => s + toIntRp(x.total_bersih), 0),
      total_bonus: list.reduce((s, x) => s + toIntRp(x.bonus_total), 0),
      count_lunas: lunas.length,
      count_draft: draft.length
    },
    items: list
  };
}

async function settleSlipPayment(ctx: TenantContext, slip: Record<string, unknown>, sumberDana: string) {
  const nowIso = new Date().toISOString();
  const totalBersih = toIntRp(slip.total_bersih);
  let biayaId = '';
  let biayaNo = '';

  const kasbonList = Array.isArray(slip.kasbon_potong_json) ? (slip.kasbon_potong_json as Array<{ kasbon_id: string; nominal: number }>) : [];
  for (const kp of kasbonList) {
    const { data: kb } = await ctx.db.from('kasbon_pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('id', kp.kasbon_id).eq('deleted', false).maybeSingle();
    if (!kb || kb.status === 'lunas' || toIntRp(kb.sisa) < toIntRp(kp.nominal)) {
      throw new AppError(KODE.CONFLICT, `Saldo kasbon ${kb?.no_kasbon || kp.kasbon_id} sudah berubah atau lunas.`);
    }
  }

  if (totalBersih > 0) {
    biayaNo = await nextDocNumber(ctx.db, ctx.tenant.id, 'EXP', true);
    biayaId = generateSortableId('bya');
    await ctx.db.from('biaya').insert({
      id: biayaId, tenant_id: ctx.tenant.id, no_transaksi: biayaNo, tanggal: nowIso,
      kategori: 'Gaji & Uang Makan Karyawan', nominal: totalBersih,
      keterangan: `Pembayaran gaji ${slip.pegawai_nama} (${slip.no_slip})`, sumber_dana: sumberDana,
      user_id: ctx.user.id, user_nama: ctx.user.nama, status: 'aktif', created_by: ctx.user.id
    });
  }

  for (const kp of kasbonList) {
    const nom = toIntRp(kp.nominal);
    if (nom <= 0) continue;
    const { data: kb } = await ctx.db.from('kasbon_pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('id', kp.kasbon_id).maybeSingle();
    if (!kb) continue;
    const noBayar = await nextDocNumber(ctx.db, ctx.tenant.id, 'KBB', true);
    await ctx.db.from('kasbon_bayar').insert({
      id: generateSortableId('kby'), tenant_id: ctx.tenant.id, no_bayar: noBayar, kasbon_id: kb.id,
      no_kasbon: kb.no_kasbon, pegawai_id: kb.pegawai_id, pegawai_nama: kb.pegawai_nama, tanggal: nowIso,
      jumlah: nom, metode: 'potong_gaji', tujuan_kas: 'kas_toko', ref_slip_id: slip.id, ref_no_slip: slip.no_slip,
      catatan: `Potong gaji ${slip.no_slip}`, dicatat_oleh: ctx.user.nama, user_id: ctx.user.id, created_by: ctx.user.id
    });
    await recalcKasbonBalance(ctx, kb.id);
  }

  return { biayaId, biayaNo, tanggalBayar: nowIso };
}

export async function handleGajiCreate(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const p = ctx.payload;
  const pgwId = requireText(p.pegawai_id, 'Pegawai', 3, 80);
  const tglMulai = p.tgl_mulai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tgl_mulai)) ? String(p.tgl_mulai) : todayWibYmd();
  const tglSelesai = p.tgl_selesai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tgl_selesai)) ? String(p.tgl_selesai) : tglMulai;
  if (tglSelesai < tglMulai) throw new AppError(KODE.VALIDATION, 'Tanggal selesai tidak boleh sebelum tanggal mulai.');

  const langsungBayar = p.langsung_bayar === true;
  if (langsungBayar) await assertPeriodNotLocked(ctx.db, ctx.tenant.id);

  const draft = await handleGajiHitungDraft({ ...ctx, payload: { pegawai_id: pgwId, tgl_mulai: tglMulai, tgl_selesai: tglSelesai, periode_tipe: p.periode_tipe } });
  const pgw = draft.pegawai;
  const k = draft.kalkulasi;

  const gajiPokok = p.gaji_pokok !== undefined ? Math.max(0, toIntRp(p.gaji_pokok)) : k.gaji_pokok;
  const uangMakan = p.uang_makan !== undefined ? Math.max(0, toIntRp(p.uang_makan)) : k.uang_makan;
  const lemburNom = p.lembur_nominal !== undefined ? Math.max(0, toIntRp(p.lembur_nominal)) : k.lembur_nominal;

  const bonusList = Array.isArray(p.bonus_list)
    ? (p.bonus_list as Array<Record<string, unknown>>).map((b) => ({ nama: cleanText(b.nama || 'Bonus', 80), nominal: Math.max(0, toIntRp(b.nominal)) })).filter((b) => b.nominal > 0)
    : [];
  const potList = Array.isArray(p.potongan_list)
    ? (p.potongan_list as Array<Record<string, unknown>>).map((b) => ({ nama: cleanText(b.nama || 'Potongan', 80), nominal: Math.max(0, toIntRp(b.nominal)) })).filter((b) => b.nominal > 0)
    : [];
  const kasbonPotList = Array.isArray(p.kasbon_potong_list)
    ? (p.kasbon_potong_list as Array<Record<string, unknown>>).map((b) => ({ kasbon_id: String(b.kasbon_id || b.id || ''), nominal: Math.max(0, toIntRp(b.nominal)) })).filter((b) => b.kasbon_id && b.nominal > 0)
    : [];

  const bonusTotal = bonusList.reduce((s, b) => s + b.nominal, 0);
  const potLainTotal = potList.reduce((s, b) => s + b.nominal, 0);
  const kasbonPotTotal = kasbonPotList.reduce((s, b) => s + b.nominal, 0);
  const totalKotor = gajiPokok + uangMakan + lemburNom + bonusTotal;
  if (totalKotor <= 0) throw new AppError(KODE.VALIDATION, 'Total gaji kotor harus lebih dari Rp 0.');
  if (kasbonPotTotal > Math.max(0, totalKotor - potLainTotal)) {
    throw new AppError(KODE.VALIDATION, 'Total potongan kasbon melebihi sisa gaji setelah potongan lain.');
  }

  const totalBersih = Math.max(0, totalKotor - potLainTotal - kasbonPotTotal);
  const noSlip = await nextDocNumber(ctx.db, ctx.tenant.id, 'SLIP', true);
  const slipId = generateSortableId('slp');
  const sumberDana = ['kas_toko', 'kas_kasir', 'bank'].includes(String(p.sumber_dana || 'kas_toko')) ? String(p.sumber_dana || 'kas_toko') : 'kas_toko';

  const slipData = {
    id: slipId, tenant_id: ctx.tenant.id, no_slip: noSlip, pegawai_id: pgw.id, pegawai_nama: pgw.nama, jabatan: pgw.jabatan,
    skema_gaji: String(pgw.skema_gaji || 'harian'), periode_tipe: draft.periode_tipe,
    periode_label: cleanText(p.periode_label || `${tglMulai} s/d ${tglSelesai}`, 80), tgl_mulai: tglMulai, tgl_selesai: tglSelesai,
    hari_hadir: k.hari_hadir, hari_setengah: k.hari_setengah, hari_terlambat: k.hari_terlambat, total_telat_menit: k.total_telat_menit,
    hari_izin: k.hari_izin, hari_sakit: k.hari_sakit, hari_alpha: k.hari_alpha, total_lembur_jam: k.total_lembur_jam,
    gaji_pokok: gajiPokok, uang_makan: uangMakan, lembur_nominal: lemburNom,
    bonus_total: bonusTotal, bonus_json: bonusList, potongan_total: potLainTotal, potongan_json: potList,
    kasbon_potong_total: kasbonPotTotal, kasbon_potong_json: kasbonPotList,
    total_kotor: totalKotor, total_bersih: totalBersih, status_bayar: langsungBayar ? 'lunas' : 'draft',
    tanggal_bayar: null as string | null, sumber_dana: sumberDana, biaya_id: '', biaya_no: '',
    catatan: cleanText(p.catatan, 300), created_by: ctx.user.id
  };

  if (langsungBayar) {
    const payRes = await settleSlipPayment(ctx, slipData, sumberDana);
    slipData.biaya_id = payRes.biayaId;
    slipData.biaya_no = payRes.biayaNo;
    slipData.tanggal_bayar = payRes.tanggalBayar;
  }

  const { data: saved, error } = await ctx.db.from('penggajian_pegawai').insert(slipData).select('*').single();
  if (error || !saved) throw new AppError(KODE.SERVER, error?.message || 'Gagal menyimpan slip gaji.');
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'gaji_create', 'GAJI', noSlip, { total_bersih: totalBersih, status_bayar: saved.status_bayar });
  return { pesan: `Slip gaji ${noSlip} berhasil disimpan.`, item: { ...saved, created_at: formatWib(saved.created_at), tanggal_bayar: saved.tanggal_bayar ? formatWib(saved.tanggal_bayar) : '' } };
}

export async function handleGajiBayar(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const id = requireText(ctx.payload.id, 'ID Slip Gaji', 3, 80);
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id);

  const { data: slip } = await ctx.db.from('penggajian_pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!slip) throw new AppError(KODE.NOT_FOUND, 'Slip gaji tidak ditemukan.');
  if (slip.status_bayar === 'lunas') throw new AppError(KODE.CONFLICT, 'Slip gaji ini sudah dibayar.');

  const sumberDana = ['kas_toko', 'kas_kasir', 'bank'].includes(String(ctx.payload.sumber_dana || slip.sumber_dana || 'kas_toko'))
    ? String(ctx.payload.sumber_dana || slip.sumber_dana || 'kas_toko')
    : 'kas_toko';
  const payRes = await settleSlipPayment(ctx, slip, sumberDana);

  const { data: upd } = await ctx.db.from('penggajian_pegawai').update({
    status_bayar: 'lunas', tanggal_bayar: payRes.tanggalBayar, sumber_dana: sumberDana, biaya_id: payRes.biayaId, biaya_no: payRes.biayaNo
  }).eq('tenant_id', ctx.tenant.id).eq('id', id).select('*').single();
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'gaji_bayar', 'GAJI', slip.no_slip, { total_bersih: slip.total_bersih });
  return { pesan: `Slip gaji ${slip.no_slip} berhasil dibayar.`, item: upd ? { ...upd, tanggal_bayar: formatWib(upd.tanggal_bayar) } : slip };
}

export async function handleGajiDelete(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const id = requireText(ctx.payload.id, 'ID Slip Gaji', 3, 80);
  const { data: slip } = await ctx.db.from('penggajian_pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!slip) throw new AppError(KODE.NOT_FOUND, 'Slip gaji tidak ditemukan.');
  if (slip.tanggal_bayar) await assertPeriodNotLocked(ctx.db, ctx.tenant.id, slip.tanggal_bayar);

  if (slip.biaya_id) {
    await ctx.db.from('biaya').update({ deleted: true, status: 'batal' }).eq('tenant_id', ctx.tenant.id).eq('id', slip.biaya_id);
  }
  const { data: kbyRows } = await ctx.db.from('kasbon_bayar').select('id, kasbon_id').eq('tenant_id', ctx.tenant.id).eq('ref_slip_id', id).eq('deleted', false);
  const affectedKasbon = new Set<string>();
  for (const kb of kbyRows || []) {
    await ctx.db.from('kasbon_bayar').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('id', kb.id);
    affectedKasbon.add(kb.kasbon_id);
  }
  for (const kid of affectedKasbon) await recalcKasbonBalance(ctx, kid);

  await ctx.db.from('penggajian_pegawai').update({ status_bayar: 'batal', deleted: true }).eq('tenant_id', ctx.tenant.id).eq('id', id);
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'gaji_delete', 'GAJI', slip.no_slip, {});
  return { pesan: `Slip gaji ${slip.no_slip} berhasil dibatalkan & dihapus.` };
}

// ----------------------------------------------------------------------------
// KASBON PEGAWAI
// ----------------------------------------------------------------------------

export async function handleKasbonList(ctx: TenantContext) {
  const p = ctx.payload;
  const isOwner = ctx.user.role === 'owner';
  const isKasir = ctx.user.role === 'kasir';

  const [{ data: allKbn, error }, { data: allBayar }, { data: pgws }] = await Promise.all([
    ctx.db.from('kasbon_pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('tanggal', { ascending: false }),
    ctx.db.from('kasbon_bayar').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('tanggal', { ascending: false }),
    ctx.db.from('pegawai').select('id, kode, nama, hp').eq('tenant_id', ctx.tenant.id)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const pgwMap = new Map((pgws || []).map((x) => [x.id, x]));
  const payByKbn = new Map<string, Array<Record<string, unknown>>>();
  for (const by of allBayar || []) {
    const clean = {
      ...by, tanggal: formatWib(by.tanggal),
      ref_slip_id: isOwner ? by.ref_slip_id : '',
      ref_no_slip: isOwner ? by.ref_no_slip : ''
    };
    const arr = payByKbn.get(by.kasbon_id) || [];
    arr.push(clean);
    payByKbn.set(by.kasbon_id, arr);
  }

  const fullList = (allKbn || []).map((k) => {
    const pg = pgwMap.get(k.pegawai_id);
    return {
      ...k, tanggal: formatWib(k.tanggal), created_at: formatWib(k.created_at),
      pegawai_hp: isKasir ? '' : (pg?.hp || ''), pegawai_kode: pg?.kode || '',
      riwayat_bayar: payByKbn.get(k.id) || []
    };
  });

  // Ringkasan global + rekap per pegawai
  const aktifAll = fullList.filter((x) => x.status !== 'lunas');
  const rekapMap = new Map<string, { pegawai_id: string; pegawai_nama: string; sisa_aktif: number; count_aktif: number }>();
  for (const k of aktifAll) {
    const cur = rekapMap.get(k.pegawai_id) || { pegawai_id: k.pegawai_id, pegawai_nama: k.pegawai_nama, sisa_aktif: 0, count_aktif: 0 };
    cur.sisa_aktif += toIntRp(k.sisa); cur.count_aktif++;
    rekapMap.set(k.pegawai_id, cur);
  }

  let filtered = fullList;
  const st = cleanText(p.status, 30);
  if (st === 'aktif') filtered = filtered.filter((x) => x.status !== 'lunas');
  else if (st && st !== 'semua') filtered = filtered.filter((x) => x.status === st);
  if (p.pegawai_id) filtered = filtered.filter((x) => x.pegawai_id === String(p.pegawai_id));
  if (p.bulan && /^\d{4}-\d{2}$/.test(String(p.bulan))) filtered = filtered.filter((x) => String(x.tanggal).startsWith(String(p.bulan)));
  const q = cleanText(p.q, 100).toLowerCase();
  if (q) filtered = filtered.filter((x) => String(x.no_kasbon).toLowerCase().includes(q) || String(x.pegawai_nama).toLowerCase().includes(q) || String(x.keterangan).toLowerCase().includes(q));

  const bayarInFiltered = filtered.flatMap((x) => x.riwayat_bayar);
  const totPotongGaji = bayarInFiltered.filter((b) => b.metode === 'potong_gaji').reduce((s, b) => s + toIntRp(b.jumlah), 0);
  const totBayarLangsung = bayarInFiltered.filter((b) => b.metode !== 'potong_gaji').reduce((s, b) => s + toIntRp(b.jumlah), 0);

  return {
    ringkasan: {
      total_sisa_aktif: aktifAll.reduce((s, x) => s + toIntRp(x.sisa), 0),
      count_aktif: aktifAll.length,
      total_pinjam_semua: fullList.reduce((s, x) => s + toIntRp(x.jumlah), 0),
      total_terbayar_semua: fullList.reduce((s, x) => s + toIntRp(x.terbayar), 0),
      total_pinjam_periode: filtered.reduce((s, x) => s + toIntRp(x.jumlah), 0),
      total_sisa_filtered: filtered.reduce((s, x) => s + toIntRp(x.sisa), 0),
      total_bayar_periode: totPotongGaji + totBayarLangsung,
      total_potong_gaji: isOwner ? totPotongGaji : null,
      total_bayar_langsung: totBayarLangsung,
      count_lunas: filtered.filter((x) => x.status === 'lunas').length,
      total_transaksi: filtered.length
    },
    rekap_pegawai: Array.from(rekapMap.values()).sort((a, b) => b.sisa_aktif - a.sisa_aktif),
    items: filtered
  };
}

export async function handleKasbonCreate(ctx: TenantContext) {
  const p = ctx.payload;
  const pgwId = requireText(p.pegawai_id, 'Pegawai', 3, 80);
  const jumlah = toIntRp(p.jumlah, 0);
  if (jumlah <= 0) throw new AppError(KODE.VALIDATION, 'Nominal kasbon harus > Rp 0.');
  const keterangan = cleanText(p.keterangan || 'Kasbon pegawai', 300);

  const { data: pgw } = await ctx.db.from('pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('id', pgwId).eq('deleted', false).eq('aktif', true).maybeSingle();
  if (!pgw) throw new AppError(KODE.NOT_FOUND, 'Pegawai tidak ditemukan atau nonaktif.');

  const isKasir = ctx.user.role === 'kasir';
  const sumberDana = isKasir ? 'kas_kasir' : (['kas_toko', 'kas_kasir', 'bank'].includes(String(p.sumber_dana || 'kas_toko')) ? String(p.sumber_dana || 'kas_toko') : 'kas_toko');
  const tglIso = !isKasir && p.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tanggal))
    ? `${p.tanggal}T${formatWib().slice(11)}+07:00`
    : new Date().toISOString();
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id, tglIso);

  let shiftId = '';
  if (sumberDana === 'kas_kasir') {
    const { data: sh } = await ctx.db.from('shift_kasir').select('id').eq('tenant_id', ctx.tenant.id).eq('kasir_id', ctx.user.id).eq('status', 'aktif').eq('deleted', false).limit(1).maybeSingle();
    shiftId = sh?.id || '';
  }

  const noKasbon = await nextDocNumber(ctx.db, ctx.tenant.id, 'KBN', true);
  const jatuhTempo = p.jatuh_tempo && /^\d{4}-\d{2}-\d{2}$/.test(String(p.jatuh_tempo)) ? String(p.jatuh_tempo) : null;

  const { data: saved, error } = await ctx.db.from('kasbon_pegawai').insert({
    id: generateSortableId('kbn'), tenant_id: ctx.tenant.id, no_kasbon: noKasbon, pegawai_id: pgw.id,
    pegawai_nama: pgw.nama, jabatan: pgw.jabatan, tanggal: tglIso, jumlah, terbayar: 0, sisa: jumlah,
    status: 'belum', sumber_dana: sumberDana, shift_id: shiftId, jatuh_tempo: jatuhTempo,
    keterangan, dicatat_oleh: ctx.user.nama, user_id: ctx.user.id, created_by: ctx.user.id
  }).select('*').single();
  if (error || !saved) throw new AppError(KODE.SERVER, error?.message || 'Gagal mencatat kasbon.');

  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'kasbon_create', 'KASBON', noKasbon, { pegawai_id: pgw.id, jumlah });
  return {
    pesan: `Kasbon ${noKasbon} untuk ${pgw.nama} berhasil dicatat.`,
    item: { ...saved, tanggal: formatWib(saved.tanggal), pegawai_hp: isKasir ? '' : (pgw.hp || ''), pegawai_kode: pgw.kode || '', riwayat_bayar: [] }
  };
}

export async function handleKasbonBayar(ctx: TenantContext) {
  const p = ctx.payload;
  const kbnId = requireText(p.id || p.kasbon_id, 'ID Kasbon', 3, 80);
  const jumlah = toIntRp(p.jumlah, 0);
  if (jumlah <= 0) throw new AppError(KODE.VALIDATION, 'Nominal pembayaran kasbon harus > Rp 0.');

  const { data: kb } = await ctx.db.from('kasbon_pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('id', kbnId).eq('deleted', false).maybeSingle();
  if (!kb) throw new AppError(KODE.NOT_FOUND, 'Kasbon tidak ditemukan.');
  if (kb.status === 'lunas' || toIntRp(kb.sisa) <= 0) throw new AppError(KODE.CONFLICT, 'Kasbon ini sudah lunas.');
  if (jumlah > toIntRp(kb.sisa)) throw new AppError(KODE.VALIDATION, `Nominal melebihi sisa kasbon (Rp ${toIntRp(kb.sisa).toLocaleString('id-ID')}).`);

  const isKasir = ctx.user.role === 'kasir';
  const metode = p.metode === 'transfer' ? 'transfer' : 'tunai';
  const tujuanKas = isKasir && metode === 'tunai'
    ? 'kas_kasir'
    : (['kas_kasir', 'kas_toko', 'bank'].includes(String(p.tujuan_kas || '')) ? String(p.tujuan_kas) : (metode === 'transfer' ? 'bank' : 'kas_toko'));
  const tglIso = !isKasir && p.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tanggal))
    ? `${p.tanggal}T${formatWib().slice(11)}+07:00`
    : new Date().toISOString();
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id, tglIso);

  let shiftId = '';
  if (tujuanKas === 'kas_kasir') {
    const { data: sh } = await ctx.db.from('shift_kasir').select('id').eq('tenant_id', ctx.tenant.id).eq('kasir_id', ctx.user.id).eq('status', 'aktif').eq('deleted', false).limit(1).maybeSingle();
    shiftId = sh?.id || '';
  }

  const noBayar = await nextDocNumber(ctx.db, ctx.tenant.id, 'KBB', true);
  const { data: bayar, error } = await ctx.db.from('kasbon_bayar').insert({
    id: generateSortableId('kby'), tenant_id: ctx.tenant.id, no_bayar: noBayar, kasbon_id: kb.id,
    no_kasbon: kb.no_kasbon, pegawai_id: kb.pegawai_id, pegawai_nama: kb.pegawai_nama, tanggal: tglIso,
    jumlah, metode, tujuan_kas: tujuanKas, shift_id: shiftId, catatan: cleanText(p.catatan, 300),
    dicatat_oleh: ctx.user.nama, user_id: ctx.user.id, created_by: ctx.user.id
  }).select('*').single();
  if (error || !bayar) throw new AppError(KODE.SERVER, error?.message || 'Gagal mencatat pembayaran kasbon.');

  const upd = await recalcKasbonBalance(ctx, kb.id);
  const { data: pgw } = await ctx.db.from('pegawai').select('kode, hp').eq('tenant_id', ctx.tenant.id).eq('id', kb.pegawai_id).maybeSingle();
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'kasbon_bayar', 'KASBON', noBayar, { kasbon_id: kb.id, jumlah });

  return {
    pesan: `Pembayaran kasbon ${noBayar} berhasil dicatat.`,
    bayar: { ...bayar, tanggal: formatWib(bayar.tanggal) },
    kasbon: { ...(upd || kb), tanggal: formatWib((upd || kb).tanggal), pegawai_hp: isKasir ? '' : (pgw?.hp || ''), pegawai_kode: pgw?.kode || '' }
  };
}

export async function handleKasbonHapusBayar(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id || ctx.payload.bayar_id, 'ID Pembayaran Kasbon', 3, 80);
  const { data: by } = await ctx.db.from('kasbon_bayar').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!by) throw new AppError(KODE.NOT_FOUND, 'Riwayat pembayaran kasbon tidak ditemukan.');
  if (by.metode === 'potong_gaji' || by.ref_slip_id) {
    throw new AppError(KODE.CONFLICT, 'Pembayaran potong gaji tidak dapat dihapus langsung. Batalkan slip gajinya.');
  }
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id, by.tanggal);

  await ctx.db.from('kasbon_bayar').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('id', id);
  const upd = await recalcKasbonBalance(ctx, by.kasbon_id);
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'kasbon_hapus_bayar', 'KASBON', by.no_bayar, {});
  return { pesan: `Pembayaran kasbon ${by.no_bayar} berhasil dihapus.`, kasbon: upd };
}

export async function handleKasbonDelete(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id, 'ID Kasbon', 3, 80);
  const { data: kb } = await ctx.db.from('kasbon_pegawai').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!kb) throw new AppError(KODE.NOT_FOUND, 'Kasbon tidak ditemukan.');
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id, kb.tanggal);

  const { data: pays } = await ctx.db.from('kasbon_bayar').select('*').eq('tenant_id', ctx.tenant.id).eq('kasbon_id', id).eq('deleted', false);
  for (const by of pays || []) {
    if (by.metode === 'potong_gaji' || by.ref_slip_id) {
      throw new AppError(KODE.CONFLICT, 'Kasbon memiliki riwayat potong gaji. Batalkan slip gaji terkait terlebih dahulu.');
    }
    await assertPeriodNotLocked(ctx.db, ctx.tenant.id, by.tanggal);
  }

  await Promise.all([
    ctx.db.from('kasbon_bayar').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('kasbon_id', id),
    ctx.db.from('kasbon_pegawai').update({ status: 'batal', deleted: true }).eq('tenant_id', ctx.tenant.id).eq('id', id)
  ]);
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'kasbon_delete', 'KASBON', kb.no_kasbon, {});
  return { pesan: `Kasbon ${kb.no_kasbon} berhasil dibatalkan & dihapus.` };
}
