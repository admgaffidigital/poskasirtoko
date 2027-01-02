/**
 * shift_pos.ts — Handler Shift Kasir, Penjualan POS (Pending, Create, List, Detail, Void),
 * & sistem.bootstrap (1-Shot Turbo Mode + Delta Sync + Paket Info)
 */

import {
  AppError,
  KODE,
  addDaysYmdWib,
  assertPeriodNotLocked,
  assertRole,
  auditLog,
  buildTokoInfo,
  cleanText,
  formatWib,
  getPengaturanMap,
  nextDocNumber,
  readStockLocation,
  requireText,
  roundQty,
  toIntRp,
  todayWibYmd,
  wibDayRangeIso,
  type TenantContext
} from '../../_shared/db.ts';
import { generateSortableId } from '../../_shared/crypto.ts';
import { PRO_ONLY_ROUTES } from '../../_shared/plans.ts';

// ----------------------------------------------------------------------------
// HELPER REKAP SHIFT KASIR (X-REPORT / Z-REPORT)
// ----------------------------------------------------------------------------

async function computeShiftRekap(
  ctx: TenantContext,
  opts: {
    startIso: string;
    endIso: string;
    kasirId: string | null;
    kasirNama: string;
    modalAwal: number;
    shiftId?: string;
  }
) {
  const tid = ctx.tenant.id;

  let qPjl = ctx.db
    .from('penjualan')
    .select('id, total, diskon, status')
    .eq('tenant_id', tid)
    .eq('deleted', false)
    .eq('status', 'final')
    .gte('tanggal', opts.startIso)
    .lte('tanggal', opts.endIso);
  if (opts.kasirId) qPjl = qPjl.eq('kasir_id', opts.kasirId);

  let qBiaya = ctx.db
    .from('biaya')
    .select('id, no_transaksi, kategori, nominal, keterangan, tanggal, sumber_dana')
    .eq('tenant_id', tid)
    .eq('deleted', false)
    .eq('status', 'aktif')
    .eq('sumber_dana', 'kas_kasir')
    .gte('tanggal', opts.startIso)
    .lte('tanggal', opts.endIso);
  if (opts.shiftId) qBiaya = qBiaya.eq('shift_id', opts.shiftId);
  else if (opts.kasirId) qBiaya = qBiaya.eq('user_id', opts.kasirId);

  const [{ data: pjlRows }, { data: biayaRows }, { data: byrRows }, { data: depRows }, { data: retRows }, { data: kbnOut }, { data: kbnIn }] =
    await Promise.all([
      qPjl,
      qBiaya,
      ctx.db.from('pembayaran').select('jumlah, metode, created_by').eq('tenant_id', tid).eq('tipe', 'piutang').eq('deleted', false).gte('tanggal', opts.startIso).lte('tanggal', opts.endIso),
      ctx.db.from('deposit_log').select('jenis, metode, jumlah, created_by').eq('tenant_id', tid).eq('deleted', false).gte('created_at', opts.startIso).lte('created_at', opts.endIso),
      ctx.db.from('retur').select('ref_id, total, metode_refund, created_by').eq('tenant_id', tid).eq('tipe', 'jual').eq('status', 'disetujui').eq('deleted', false).gte('tanggal', opts.startIso).lte('tanggal', opts.endIso),
      ctx.db.from('kasbon_pegawai').select('jumlah, sumber_dana, shift_id, user_id').eq('tenant_id', tid).eq('deleted', false).eq('sumber_dana', 'kas_kasir').gte('tanggal', opts.startIso).lte('tanggal', opts.endIso),
      ctx.db.from('kasbon_bayar').select('jumlah, metode, tujuan_kas, shift_id, user_id').eq('tenant_id', tid).eq('deleted', false).eq('tujuan_kas', 'kas_kasir').gte('tanggal', opts.startIso).lte('tanggal', opts.endIso)
    ]);

  const pjlList = pjlRows || [];
  const pjlIds = pjlList.map((p) => p.id);
  const { data: payRows } = pjlIds.length > 0
    ? await ctx.db.from('penjualan_bayar').select('penjualan_id, metode, jumlah').eq('tenant_id', tid).eq('deleted', false).in('penjualan_id', pjlIds)
    : { data: [] as Array<{ penjualan_id: string; metode: string; jumlah: number }> };

  const retByPjl = new Map<string, number>();
  let totalReturPenjualan = 0;
  let totalRefundTunai = 0;
  for (const r of retRows || []) {
    if (opts.kasirId && r.created_by && r.created_by !== opts.kasirId) continue;
    const t = toIntRp(r.total);
    retByPjl.set(r.ref_id, (retByPjl.get(r.ref_id) || 0) + t);
    totalReturPenjualan += t;
    if (r.metode_refund === 'kas' || r.metode_refund === 'tunai') totalRefundTunai += t;
  }

  let totalTransaksi = 0;
  let totalPenjualanKotor = 0;
  let totalDiskon = 0;
  for (const p of pjlList) {
    const tot = toIntRp(p.total);
    totalPenjualanKotor += tot;
    const ret = retByPjl.get(p.id) || 0;
    if (ret < tot || tot === 0) {
      totalTransaksi++;
      totalDiskon += toIntRp(p.diskon);
    }
  }

  let totalTunai = 0;
  let totalTransfer = 0;
  let totalTempo = 0;
  let totalDepositPakai = 0;
  for (const pb of payRows || []) {
    const m = String(pb.metode || '').toLowerCase();
    const j = toIntRp(pb.jumlah);
    if (m === 'tunai') totalTunai += j;
    else if (m === 'tempo') totalTempo += j;
    else if (m === 'deposit') totalDepositPakai += j;
    else totalTransfer += j;
  }

  const totalPiutangTunai = (byrRows || [])
    .filter((b) => String(b.metode).toLowerCase() === 'tunai' && (!opts.kasirId || b.created_by === opts.kasirId))
    .reduce((s, b) => s + toIntRp(b.jumlah), 0);

  let totalDepositTunai = 0;
  let totalTarikDepositTunai = 0;
  for (const d of depRows || []) {
    if (opts.kasirId && d.created_by && d.created_by !== opts.kasirId) continue;
    if (String(d.metode).toLowerCase() !== 'tunai') continue;
    if (d.jenis === 'topup' || d.jenis === 'tambah') totalDepositTunai += Math.abs(toIntRp(d.jumlah));
    else if (d.jenis === 'tarik') totalTarikDepositTunai += Math.abs(toIntRp(d.jumlah));
  }

  const rincianBiayaKasir = (biayaRows || []).map((b) => ({
    id: b.id,
    no_transaksi: b.no_transaksi,
    kategori: b.kategori,
    nominal: toIntRp(b.nominal),
    keterangan: b.keterangan,
    waktu: formatWib(b.tanggal)
  }));
  const totalBiayaKasir = rincianBiayaKasir.reduce((s, b) => s + b.nominal, 0);

  const totalKasbonKeluar = (kbnOut || [])
    .filter((k) => (opts.shiftId ? k.shift_id === opts.shiftId : !opts.kasirId || k.user_id === opts.kasirId))
    .reduce((s, k) => s + toIntRp(k.jumlah), 0);
  const totalKasbonMasuk = (kbnIn || [])
    .filter((k) => String(k.metode).toLowerCase() === 'tunai' && (opts.shiftId ? k.shift_id === opts.shiftId : !opts.kasirId || k.user_id === opts.kasirId))
    .reduce((s, k) => s + toIntRp(k.jumlah), 0);

  const totalPenjualan = Math.max(0, totalPenjualanKotor - totalReturPenjualan);
  const kasSistem = Math.max(
    0,
    opts.modalAwal +
      totalTunai +
      totalPiutangTunai +
      totalDepositTunai +
      totalKasbonMasuk -
      totalBiayaKasir -
      totalRefundTunai -
      totalTarikDepositTunai -
      totalKasbonKeluar
  );

  return {
    tanggal: formatWib(opts.startIso).slice(0, 10),
    kasir: { id: opts.kasirId || '', nama: opts.kasirNama },
    modal_awal: opts.modalAwal,
    total_transaksi: totalTransaksi,
    total_penjualan: totalPenjualan,
    total_penjualan_kotor: totalPenjualanKotor,
    total_retur_penjualan: totalReturPenjualan,
    total_tunai: totalTunai,
    total_transfer: totalTransfer,
    total_tempo: totalTempo,
    total_deposit_pakai: totalDepositPakai,
    total_diskon: totalDiskon,
    total_piutang_tunai: totalPiutangTunai,
    total_deposit_tunai: totalDepositTunai,
    total_tarik_deposit_tunai: totalTarikDepositTunai,
    total_refund_tunai: totalRefundTunai,
    total_biaya_kasir: totalBiayaKasir,
    total_kasbon_keluar: totalKasbonKeluar,
    total_kasbon_masuk: totalKasbonMasuk,
    rincian_biaya_kasir: rincianBiayaKasir,
    total_laci: kasSistem,
    kas_sistem: kasSistem
  };
}

function formatShiftRow(s: Record<string, unknown>) {
  return {
    ...s,
    waktu_buka: formatWib(s.waktu_buka as string),
    waktu_tutup: s.waktu_tutup ? formatWib(s.waktu_tutup as string) : '',
    created_at: formatWib(s.created_at as string),
    updated_at: formatWib(s.updated_at as string)
  };
}

// ----------------------------------------------------------------------------
// SHIFT KASIR
// ----------------------------------------------------------------------------

export async function handleShiftAktif(ctx: TenantContext) {
  const targetKasirId =
    ctx.user.role !== 'kasir' && ctx.payload.kasir_id ? String(ctx.payload.kasir_id) : ctx.user.id;

  const [pengaturan, { data: activeShifts }, { data: lastEod }] = await Promise.all([
    getPengaturanMap(ctx.db, ctx.tenant.id),
    ctx.db
      .from('shift_kasir')
      .select('*')
      .eq('tenant_id', ctx.tenant.id)
      .eq('status', 'aktif')
      .eq('deleted', false)
      .order('waktu_buka', { ascending: false }),
    ctx.db
      .from('tutup_buku')
      .select('sisa_modal_besok')
      .eq('tenant_id', ctx.tenant.id)
      .eq('tipe', 'harian')
      .eq('deleted', false)
      .order('created_at', { ascending: false })
      .limit(1)
  ]);

  const myShift = (activeShifts || []).find((s) => s.kasir_id === targetKasirId) || null;
  const shiftAktifLainCount = (activeShifts || []).filter((s) => s.kasir_id !== targetKasirId).length;
  const saranModalAwal = toIntRp(lastEod?.[0]?.sisa_modal_besok, 0);

  if (!myShift) {
    return {
      shift: null,
      ringkasan: null,
      wajib_buka_shift: Boolean(pengaturan.wajib_buka_shift),
      shift_kemarin_belum_tutup: false,
      saran_modal_awal: saranModalAwal,
      shift_aktif_lain_count: shiftAktifLainCount
    };
  }

  const rekap = await computeShiftRekap(ctx, {
    startIso: myShift.waktu_buka,
    endIso: new Date().toISOString(),
    kasirId: myShift.kasir_id,
    kasirNama: myShift.kasir_nama || ctx.user.nama,
    modalAwal: toIntRp(myShift.modal_awal),
    shiftId: myShift.id
  });

  const shiftFmt = formatShiftRow(myShift);
  const shiftKemarinBelumTutup = String(shiftFmt.waktu_buka).slice(0, 10) < todayWibYmd();

  return {
    shift: shiftFmt,
    ringkasan: {
      ...rekap,
      shift_id: myShift.id,
      no_shift: myShift.no_shift,
      status: 'aktif',
      waktu_buka: shiftFmt.waktu_buka,
      catatan_buka: myShift.catatan_buka || '',
      tipe_laporan: 'X-REPORT'
    },
    wajib_buka_shift: Boolean(pengaturan.wajib_buka_shift),
    shift_kemarin_belum_tutup: shiftKemarinBelumTutup,
    saran_modal_awal: saranModalAwal,
    shift_aktif_lain_count: shiftAktifLainCount
  };
}

export async function handleShiftBuka(ctx: TenantContext) {
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id);
  const modalAwal = Math.max(0, toIntRp(ctx.payload.modal_awal, 0));
  const catatan = cleanText(ctx.payload.catatan || ctx.payload.catatan_buka, 300);

  const { data: ada } = await ctx.db
    .from('shift_kasir')
    .select('id, no_shift')
    .eq('tenant_id', ctx.tenant.id)
    .eq('kasir_id', ctx.user.id)
    .eq('status', 'aktif')
    .eq('deleted', false)
    .maybeSingle();

  if (ada) throw new AppError(KODE.CONFLICT, `Anda masih memiliki shift aktif (${ada.no_shift}). Tutup shift tersebut terlebih dahulu.`);

  const noShift = await nextDocNumber(ctx.db, ctx.tenant.id, 'SHF', true);
  const id = generateSortableId('shf');
  const nowIso = new Date().toISOString();

  const { data: shiftBaru, error } = await ctx.db
    .from('shift_kasir')
    .insert({
      id,
      tenant_id: ctx.tenant.id,
      no_shift: noShift,
      kasir_id: ctx.user.id,
      kasir_nama: ctx.user.nama || ctx.user.username,
      waktu_buka: nowIso,
      status: 'aktif',
      modal_awal: modalAwal,
      catatan_buka: catatan,
      created_by: ctx.user.id
    })
    .select('*')
    .single();
  if (error || !shiftBaru) throw new AppError(KODE.SERVER, error?.message || 'Gagal membuka shift.');

  const rekap = await computeShiftRekap(ctx, {
    startIso: nowIso,
    endIso: nowIso,
    kasirId: ctx.user.id,
    kasirNama: ctx.user.nama,
    modalAwal,
    shiftId: id
  });

  const shiftFmt = formatShiftRow(shiftBaru);
  return {
    shift: shiftFmt,
    ringkasan: {
      ...rekap,
      shift_id: id,
      no_shift: noShift,
      status: 'aktif',
      waktu_buka: shiftFmt.waktu_buka,
      catatan_buka: catatan,
      tipe_laporan: 'X-REPORT'
    },
    pesan: `Shift ${noShift} berhasil dibuka.`
  };
}

export async function handleShiftTutup(ctx: TenantContext) {
  const kasFisik = toIntRp(ctx.payload.kas_fisik, -1);
  if (kasFisik < 0) throw new AppError(KODE.VALIDATION, 'Jumlah uang fisik laci kasir wajib diisi (>= 0).');
  const catatanTutup = cleanText(ctx.payload.catatan || ctx.payload.catatan_tutup, 400);

  let shiftRow = null;
  if (ctx.payload.id) {
    const { data } = await ctx.db
      .from('shift_kasir')
      .select('*')
      .eq('tenant_id', ctx.tenant.id)
      .eq('id', String(ctx.payload.id))
      .eq('deleted', false)
      .maybeSingle();
    shiftRow = data;
  } else {
    const { data } = await ctx.db
      .from('shift_kasir')
      .select('*')
      .eq('tenant_id', ctx.tenant.id)
      .eq('kasir_id', ctx.user.id)
      .eq('status', 'aktif')
      .eq('deleted', false)
      .order('waktu_buka', { ascending: false })
      .limit(1)
      .maybeSingle();
    shiftRow = data;
  }

  if (!shiftRow) throw new AppError(KODE.NOT_FOUND, 'Shift kasir tidak ditemukan.');
  if (ctx.user.role === 'kasir' && shiftRow.kasir_id !== ctx.user.id) {
    throw new AppError(KODE.FORBIDDEN, 'Kasir hanya dapat menutup shift miliknya sendiri.');
  }
  if (shiftRow.status === 'ditutup') throw new AppError(KODE.CONFLICT, 'Shift ini sudah ditutup sebelumnya.');

  const nowIso = new Date().toISOString();
  const rekap = await computeShiftRekap(ctx, {
    startIso: shiftRow.waktu_buka,
    endIso: nowIso,
    kasirId: shiftRow.kasir_id,
    kasirNama: shiftRow.kasir_nama,
    modalAwal: toIntRp(shiftRow.modal_awal),
    shiftId: shiftRow.id
  });

  const selisih = kasFisik - rekap.kas_sistem;
  if (selisih !== 0 && !catatanTutup) {
    throw new AppError(KODE.VALIDATION, 'Terdapat selisih kas fisik vs sistem — wajib mengisi catatan penjelasan selisih.');
  }

  const ditutupOlehNama = ctx.user.nama || ctx.user.username;
  const { data: updated, error } = await ctx.db
    .from('shift_kasir')
    .update({
      waktu_tutup: nowIso,
      status: 'ditutup',
      total_transaksi: rekap.total_transaksi,
      total_penjualan: rekap.total_penjualan,
      total_tunai: rekap.total_tunai,
      total_transfer: rekap.total_transfer,
      total_tempo: rekap.total_tempo,
      total_deposit_pakai: rekap.total_deposit_pakai,
      total_diskon: rekap.total_diskon,
      total_piutang_tunai: rekap.total_piutang_tunai,
      total_deposit_tunai: rekap.total_deposit_tunai,
      total_tarik_deposit_tunai: rekap.total_tarik_deposit_tunai,
      total_refund_tunai: rekap.total_refund_tunai,
      total_biaya_kasir: rekap.total_biaya_kasir,
      total_kasbon_keluar: rekap.total_kasbon_keluar,
      total_kasbon_masuk: rekap.total_kasbon_masuk,
      kas_sistem: rekap.kas_sistem,
      kas_fisik: kasFisik,
      selisih,
      catatan_tutup: catatanTutup,
      ditutup_oleh: ctx.user.id,
      ditutup_oleh_nama: ditutupOlehNama
    })
    .eq('tenant_id', ctx.tenant.id)
    .eq('id', shiftRow.id)
    .select('*')
    .single();
  if (error || !updated) throw new AppError(KODE.SERVER, error?.message || 'Gagal menutup shift.');

  const shiftFmt = formatShiftRow(updated);
  return {
    shift: shiftFmt,
    ringkasan: {
      ...rekap,
      shift_id: updated.id,
      no_shift: updated.no_shift,
      status: 'ditutup',
      waktu_buka: shiftFmt.waktu_buka,
      waktu_tutup: shiftFmt.waktu_tutup,
      kas_sistem: rekap.kas_sistem,
      kas_fisik: kasFisik,
      selisih,
      catatan_buka: updated.catatan_buka || '',
      catatan_tutup: catatanTutup,
      ditutup_oleh_nama: ditutupOlehNama,
      tipe_laporan: 'Z-REPORT'
    },
    pesan: `Shift ${updated.no_shift} berhasil ditutup.`
  };
}

export async function handleShiftList(ctx: TenantContext) {
  const p = ctx.payload;
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const limit = Math.min(500, Math.max(1, parseInt(String(p.limit || 50), 10) || 50));

  let query = ctx.db
    .from('shift_kasir')
    .select('*')
    .eq('tenant_id', ctx.tenant.id)
    .eq('deleted', false)
    .order('waktu_buka', { ascending: false });

  if (ctx.user.role === 'kasir') query = query.eq('kasir_id', ctx.user.id);
  else if (p.kasir_id) query = query.eq('kasir_id', String(p.kasir_id));

  if (p.status === 'aktif' || p.status === 'ditutup') query = query.eq('status', String(p.status));
  if (p.dari && /^\d{4}-\d{2}-\d{2}$/.test(String(p.dari))) {
    query = query.gte('waktu_buka', wibDayRangeIso(String(p.dari)).startIso);
  }
  if (p.sampai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.sampai))) {
    query = query.lte('waktu_buka', wibDayRangeIso(String(p.sampai)).endIso);
  }

  const { data: rows, error } = await query;
  if (error) throw new AppError(KODE.SERVER, error.message);

  const q = cleanText(p.q || p.cari, 100).toLowerCase();
  const filtered = (rows || []).filter((s) => {
    if (!q) return true;
    return (
      String(s.no_shift || '').toLowerCase().includes(q) ||
      String(s.kasir_nama || '').toLowerCase().includes(q) ||
      String(s.catatan_buka || '').toLowerCase().includes(q) ||
      String(s.catatan_tutup || '').toLowerCase().includes(q)
    );
  });

  const enriched = [];
  for (const s of filtered) {
    const fmt = formatShiftRow(s);
    if (s.status === 'aktif') {
      const live = await computeShiftRekap(ctx, {
        startIso: s.waktu_buka,
        endIso: new Date().toISOString(),
        kasirId: s.kasir_id,
        kasirNama: s.kasir_nama,
        modalAwal: toIntRp(s.modal_awal),
        shiftId: s.id
      });
      enriched.push({
        ...fmt,
        ...live,
        id: s.id,
        no_shift: s.no_shift,
        status: 'aktif',
        waktu_buka: fmt.waktu_buka,
        waktu_tutup: ''
      });
    } else {
      enriched.push({
        ...fmt,
        total_penjualan_kotor: toIntRp(s.total_penjualan),
        total_retur_penjualan: 0,
        total_laci: toIntRp(s.kas_sistem)
      });
    }
  }

  const ringkasan = {
    total_shift: enriched.length,
    shift_aktif: enriched.filter((x) => x.status === 'aktif').length,
    shift_ditutup: enriched.filter((x) => x.status === 'ditutup').length,
    total_omset: enriched.reduce((a, x) => a + toIntRp(x.total_penjualan), 0),
    total_retur_penjualan: enriched.reduce((a, x) => a + toIntRp(x.total_retur_penjualan), 0),
    total_kas_sistem: enriched.reduce((a, x) => a + toIntRp(x.kas_sistem), 0),
    total_kas_fisik: enriched.filter((x) => x.status === 'ditutup').reduce((a, x) => a + toIntRp(x.kas_fisik), 0),
    total_selisih: enriched.filter((x) => x.status === 'ditutup').reduce((a, x) => a + toIntRp(x.selisih), 0),
    jumlah_pas: enriched.filter((x) => x.status === 'ditutup' && toIntRp(x.selisih) === 0).length,
    jumlah_lebih: enriched.filter((x) => x.status === 'ditutup' && toIntRp(x.selisih) > 0).length,
    jumlah_kurang: enriched.filter((x) => x.status === 'ditutup' && toIntRp(x.selisih) < 0).length
  };

  const total = enriched.length;
  const items = enriched.slice((page - 1) * limit, page * limit);
  return { items, total, page, limit, ringkasan };
}

// ----------------------------------------------------------------------------
// PENJUALAN PENDING (HOLD CART)
// ----------------------------------------------------------------------------

export async function handlePenjualanPendingSave(ctx: TenantContext) {
  const p = ctx.payload;
  const rawItems = p.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new AppError(KODE.VALIDATION, 'Keranjang kosong tidak bisa disimpan sebagai draft.');
  }

  let subtotalKotor = 0;
  let totalDiskonItem = 0;
  const itemsDraft = (rawItems as Array<Record<string, unknown>>).map((it) => {
    const qty = Math.max(0.001, roundQty(it.qty || 1));
    const harga = Math.max(0, toIntRp(it.harga, 0));
    const faktor = Math.max(0.001, roundQty(it.faktor || 1));
    const subKotor = Math.round(harga * qty);
    const dTipe = it.diskon_tipe === 'persen' ? 'persen' : it.diskon_tipe === 'nominal' ? 'nominal' : '';
    const dNilai = Math.max(0, Number(it.diskon_nilai || 0));
    let dNom = Math.max(0, toIntRp(it.diskon, 0));
    if (dTipe === 'persen') dNom = Math.round(subKotor * (Math.min(100, dNilai) / 100));
    else if (dTipe === 'nominal') dNom = Math.min(Math.round(dNilai), subKotor);
    else dNom = Math.min(dNom, subKotor);
    const subBersih = Math.max(0, subKotor - dNom);
    subtotalKotor += subKotor;
    totalDiskonItem += dNom;
    return {
      produk_id: cleanText(it.produk_id, 80),
      varian_id: cleanText(it.varian_id, 80),
      nama: cleanText(it.nama || 'Item', 200),
      satuan: cleanText(it.satuan || 'PCS', 30),
      faktor,
      qty,
      qty_dasar: roundQty(qty * faktor),
      qty_dibawa: it.qty_dibawa !== undefined && it.qty_dibawa !== null ? roundQty(it.qty_dibawa) : qty,
      tipe_harga: cleanText(it.tipe_harga || 'ritel', 20),
      harga_asli: toIntRp(it.harga_asli, harga),
      harga,
      hpp: toIntRp(it.hpp, 0),
      kode_warna: cleanText(it.kode_warna, 100),
      biaya_tinta: Math.max(0, toIntRp(it.biaya_tinta, 0)),
      hpp_tinta: Math.max(0, toIntRp(it.hpp_tinta, 0)),
      diskon_tipe: dTipe,
      diskon_nilai: dNilai,
      diskon: dNom,
      subtotal: subBersih,
      lokasi_stok: cleanText(it.lokasi_stok || 'toko', 20)
    };
  });

  const subSetelahItem = Math.max(0, subtotalKotor - totalDiskonItem);
  const dTransTipe = p.diskon_tipe === 'persen' ? 'persen' : p.diskon_tipe === 'nominal' ? 'nominal' : '';
  const dTransInput = Math.max(0, Number(p.diskon_nilai || 0));
  const diskTrans = dTransTipe === 'persen'
    ? Math.round(subSetelahItem * (Math.min(100, dTransInput) / 100))
    : dTransTipe === 'nominal'
      ? Math.min(Math.round(dTransInput), subSetelahItem)
      : Math.min(Math.max(0, toIntRp(p.diskon, 0)), subSetelahItem);

  const diskonTotal = totalDiskonItem + diskTrans;
  const ongkir = p.pengiriman === 'dikirim' ? Math.max(0, toIntRp(p.ongkir, 0)) : 0;
  const totalEstimasi = Math.max(0, subtotalKotor - diskonTotal) + ongkir;

  if (p.id) {
    const oldId = cleanText(p.id, 80);
    await Promise.all([
      ctx.db.from('penjualan').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('id', oldId).eq('status', 'pending'),
      ctx.db.from('penjualan_item').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('penjualan_id', oldId)
    ]);
  }

  const noDraft = await nextDocNumber(ctx.db, ctx.tenant.id, 'HOLD', true);
  const pjlId = generateSortableId('pjl');
  const { error } = await ctx.db.from('penjualan').insert({
    id: pjlId,
    tenant_id: ctx.tenant.id,
    no_nota: noDraft,
    tanggal: new Date().toISOString(),
    kasir_id: ctx.user.id,
    pelanggan_id: cleanText(p.pelanggan_id, 80),
    subtotal: subtotalKotor,
    diskon_tipe: dTransTipe,
    diskon_nilai: dTransInput,
    diskon: diskonTotal,
    ongkir,
    total: totalEstimasi,
    status_bayar: 'belum_lunas',
    pengiriman: p.pengiriman === 'dikirim' ? 'dikirim' : 'ambil',
    alamat_kirim: cleanText(p.alamat_kirim, 300),
    status_antar: 'belum_dikirim',
    catatan: cleanText(p.catatan, 300),
    status: 'pending',
    created_by: ctx.user.id
  });
  if (error) throw new AppError(KODE.SERVER, error.message);

  await ctx.db.from('penjualan_item').insert(
    itemsDraft.map((it) => ({
      id: generateSortableId('pji'),
      tenant_id: ctx.tenant.id,
      penjualan_id: pjlId,
      ...it,
      created_by: ctx.user.id
    }))
  );

  return { id: pjlId, no_nota: noDraft, total: totalEstimasi, item_count: itemsDraft.length };
}

export async function handlePenjualanPendingList(ctx: TenantContext) {
  const isKasir = ctx.user.role === 'kasir';
  const [{ data: pendingRows }, { data: pelRows }] = await Promise.all([
    ctx.db.from('penjualan').select('*').eq('tenant_id', ctx.tenant.id).eq('status', 'pending').eq('deleted', false).order('created_at', { ascending: false }),
    ctx.db.from('pelanggan').select('id, nama').eq('tenant_id', ctx.tenant.id).eq('deleted', false)
  ]);

  const ids = (pendingRows || []).map((p) => p.id);
  const { data: itemRows } = ids.length > 0
    ? await ctx.db.from('penjualan_item').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).in('penjualan_id', ids)
    : { data: [] as Array<Record<string, unknown>> };

  const pelMap = new Map((pelRows || []).map((p) => [p.id, p.nama]));
  const itemMap = new Map<string, Array<Record<string, unknown>>>();
  for (const it of itemRows || []) {
    const clean = { ...it };
    if (isKasir) {
      delete clean.hpp;
      delete clean.hpp_tinta;
    }
    const arr = itemMap.get(String(it.penjualan_id)) || [];
    arr.push(clean);
    itemMap.set(String(it.penjualan_id), arr);
  }

  const items = (pendingRows || []).map((p) => {
    const its = itemMap.get(p.id) || [];
    return {
      ...p,
      tanggal: formatWib(p.tanggal),
      created_at: formatWib(p.created_at),
      pelanggan_nama: pelMap.get(p.pelanggan_id) || 'Umum',
      items: its,
      item_count: its.length
    };
  });

  return { items, total: items.length };
}

export async function handlePenjualanPendingDelete(ctx: TenantContext) {
  const id = requireText(ctx.payload.id, 'ID Pending', 3, 80);
  const { data: pending } = await ctx.db
    .from('penjualan')
    .select('id, no_nota, status')
    .eq('tenant_id', ctx.tenant.id)
    .eq('id', id)
    .eq('deleted', false)
    .maybeSingle();
  if (!pending || pending.status !== 'pending') {
    throw new AppError(KODE.NOT_FOUND, 'Draft transaksi tidak ditemukan.');
  }

  await Promise.all([
    ctx.db.from('penjualan').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('id', id),
    ctx.db.from('penjualan_item').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('penjualan_id', id)
  ]);
  return { pesan: `Draft transaksi ${pending.no_nota} berhasil dihapus.` };
}

// ----------------------------------------------------------------------------
// PENJUALAN CREATE / LIST / DETAIL / SHIFT KASIR / VOID
// ----------------------------------------------------------------------------

function evaluateMemberLevel(totalBelanja: number, currentLevel: string, levelsRaw: unknown): string {
  const levels = Array.isArray(levelsRaw)
    ? (levelsRaw as Array<{ nama: string; min_belanja: number; pengali: number }>).slice().sort((a, b) => a.min_belanja - b.min_belanja)
    : [{ nama: 'Reguler', min_belanja: 0, pengali: 1 }];
  let best = levels[0]?.nama || 'Reguler';
  let curIdx = levels.findIndex((l) => l.nama.toLowerCase() === currentLevel.toLowerCase());
  if (curIdx < 0) curIdx = 0;
  for (let i = 0; i < levels.length; i++) {
    if (totalBelanja >= Number(levels[i].min_belanja || 0) && i >= curIdx) {
      best = levels[i].nama;
    }
  }
  return best;
}

export async function handlePenjualanCreate(ctx: TenantContext) {
  const p = ctx.payload;
  const rawItems = p.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new AppError(KODE.VALIDATION, 'Daftar barang penjualan tidak boleh kosong.');
  }
  const rawPay = Array.isArray(p.pembayaran) ? (p.pembayaran as Array<Record<string, unknown>>) : [];
  if (rawPay.length === 0) {
    throw new AppError(KODE.VALIDATION, 'Metode pembayaran wajib diisi.');
  }

  // Enforcement Paket Basic (Gratis): tidak mendukung split payment, tempo, atau deposit
  if (!ctx.resolved.isPro) {
    if (rawPay.length > 1) {
      throw new AppError(KODE.PLAN_REQUIRED, 'Pembayaran gabungan (Split Payment) tersedia di Paket Bisnis Pro / Toko Prioritas (Promo Rp 99.000/bln).');
    }
    const m = String(rawPay[0]?.metode || '').toLowerCase();
    if (m === 'tempo' || m === 'deposit') {
      throw new AppError(KODE.PLAN_REQUIRED, `Pembayaran ${m.toUpperCase()} tersedia di Paket Bisnis Pro / Toko Prioritas (Promo Rp 99.000/bln).`);
    }
  }

  // Wave 1: Validasi periode, idempotency, pengaturan, shift aktif, master produk/varian/satuan, pelanggan & piutang dalam 1 gelombang paralel!
  const clientTxId = cleanText(p.client_tx_id, 100);
  const pelId = cleanText(p.pelanggan_id, 80);
  const hasTempoPay = rawPay.some((pb) => String(pb?.metode || '').toLowerCase() === 'tempo');
  const prodIds = Array.from(new Set((rawItems as Array<Record<string, unknown>>).map((it) => String(it.produk_id || '')).filter(Boolean)));

  const [
    _periodOk,
    prevAudRes,
    peng,
    shiftRes,
    prodRes,
    varRes,
    satRes,
    pelRes,
    piutangRes
  ] = await Promise.all([
    assertPeriodNotLocked(ctx.db, ctx.tenant.id),
    clientTxId
      ? ctx.db.from('log_audit').select('detail_json').eq('tenant_id', ctx.tenant.id).eq('aksi', 'penjualan_idempotency').eq('ref_id', clientTxId).maybeSingle()
      : Promise.resolve({ data: null }),
    getPengaturanMap(ctx.db, ctx.tenant.id),
    ctx.db.from('shift_kasir').select('id, waktu_buka').eq('tenant_id', ctx.tenant.id).eq('kasir_id', ctx.user.id).eq('status', 'aktif').eq('deleted', false).limit(1).maybeSingle(),
    ctx.db.from('produk').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).in('id', prodIds),
    ctx.db.from('varian').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).in('produk_id', prodIds),
    ctx.db.from('satuan_konversi').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).in('produk_id', prodIds),
    pelId
      ? ctx.db.from('pelanggan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', pelId).eq('deleted', false).maybeSingle()
      : Promise.resolve({ data: null }),
    pelId && hasTempoPay
      ? ctx.db.from('piutang').select('sisa').eq('tenant_id', ctx.tenant.id).eq('pelanggan_id', pelId).eq('deleted', false).neq('status', 'lunas')
      : Promise.resolve({ data: [] as Array<{ sisa: number }> })
  ]);

  if (prevAudRes?.data?.detail_json && (prevAudRes.data.detail_json as Record<string, unknown>).penjualan_id) {
    const det = await handlePenjualanDetail({
      ...ctx,
      payload: { id: (prevAudRes.data.detail_json as Record<string, unknown>).penjualan_id }
    });
    return {
      penjualan: det.penjualan,
      items: det.items,
      pembayaran: det.pembayaran,
      pelanggan: det.pelanggan,
      kasir: det.kasir,
      toko: buildTokoInfo(peng, true)
    };
  }

  // Validasi Shift jika wajib_buka_shift aktif
  if (peng.wajib_buka_shift === true) {
    const sh = shiftRes?.data;
    if (!sh) {
      throw new AppError(KODE.VALIDATION, 'SHIFT_BELUM_DIBUKA: Buka shift kasir terlebih dahulu sebelum memproses transaksi.');
    }
    if (formatWib(sh.waktu_buka).slice(0, 10) < todayWibYmd()) {
      throw new AppError(KODE.VALIDATION, 'SHIFT_KEMARIN_BELUM_TUTUP: Tutup shift kemarin terlebih dahulu sebelum bertransaksi hari ini.');
    }
  }

  const prodRows = prodRes?.data || [];
  const varRows = varRes?.data || [];
  const satRows = satRes?.data || [];

  const prodMap = new Map((prodRows || []).map((pr) => [pr.id, pr]));
  const varMap = new Map((varRows || []).map((v) => [v.id, v]));
  const satByProd = new Map<string, Array<Record<string, unknown>>>();
  for (const s of satRows || []) {
    const arr = satByProd.get(s.produk_id) || [];
    arr.push(s);
    satByProd.set(s.produk_id, arr);
  }

  const isKasir = ctx.user.role === 'kasir';
  const maksDiskonKasir = Number(peng.diskon_maks_kasir_persen ?? 10);
  const stokMinusAllowed = peng.stok_minus === true;

  let subtotalKotor = 0;
  let subtotalKatalogRef = 0;
  let totalDiskonItem = 0;
  let totalPotonganHarga = 0;
  let totalHppTransaksi = 0;

  const stockNeedMap = new Map<string, { prodId: string; varId: string; lokasi: 'toko' | 'gudang'; qtyDasar: number; nama: string }>();
  const processedItems: Array<Record<string, unknown>> = [];

  for (let i = 0; i < rawItems.length; i++) {
    const it = rawItems[i] as Record<string, unknown>;
    const prod = prodMap.get(String(it.produk_id || ''));
    if (!prod) throw new AppError(KODE.NOT_FOUND, `Produk item #${i + 1} tidak ditemukan.`);

    let varian: Record<string, unknown> | null = null;
    if (prod.punya_varian) {
      varian = varMap.get(String(it.varian_id || '')) || null;
      if (!varian || varian.produk_id !== prod.id) {
        throw new AppError(KODE.VALIDATION, `Produk "${prod.nama}" memerlukan pilihan varian.`);
      }
    } else if (it.varian_id) {
      varian = varMap.get(String(it.varian_id)) || null;
    }

    const qty = roundQty(it.qty);
    if (qty <= 0) throw new AppError(KODE.VALIDATION, `Qty untuk "${prod.nama}" harus lebih dari 0.`);

    const satDasar = String(prod.satuan_dasar || 'PCS').toUpperCase();
    const satuan = cleanText(it.satuan || satDasar, 30).toUpperCase();
    let faktor = 1;
    let katalogRitel = toIntRp(varian ? varian.harga_ritel : prod.harga_ritel);
    let katalogGrosir = toIntRp(varian ? varian.harga_grosir : prod.harga_grosir) || katalogRitel;

    if (satuan !== satDasar) {
      const matchSat = (satByProd.get(prod.id) || []).find((s) => String(s.satuan).toUpperCase() === satuan);
      if (!matchSat) throw new AppError(KODE.VALIDATION, `Satuan "${satuan}" tidak terdaftar untuk "${prod.nama}".`);
      faktor = Math.max(0.001, roundQty(matchSat.faktor));
      katalogRitel = toIntRp(matchSat.harga_ritel);
      katalogGrosir = toIntRp(matchSat.harga_grosir) || katalogRitel;
    }

    const qtyDasar = roundQty(qty * faktor);
    const qtyDibawa = it.qty_dibawa !== undefined && it.qty_dibawa !== null ? Math.min(qty, Math.max(0, roundQty(it.qty_dibawa))) : qty;
    const lokasi: 'toko' | 'gudang' =
      (cleanText(it.lokasi_stok || p.lokasi_stok, 20).toLowerCase() === 'gudang' && ctx.resolved.isPro) ? 'gudang' : 'toko';

    const harga = Math.max(0, toIntRp(it.harga, katalogRitel));
    const hargaAsli = Math.max(0, toIntRp(it.harga_asli, harga));
    const hppDasar = toIntRp(varian ? varian.hpp : prod.hpp);
    const kodeWarna = cleanText(it.kode_warna, 100);
    const isTintingItem = Boolean(prod.is_tinting) || Boolean(kodeWarna) || toIntRp(it.biaya_tinta, 0) > 0;
    const biayaTintaUnit = isTintingItem
      ? Math.max(0, toIntRp(it.biaya_tinta, Math.max(0, harga - katalogRitel)))
      : 0;
    const rasioHppTinta = Math.min(100, Math.max(0, Number(prod.rasio_hpp_tinta ?? 65)));
    const hppTintaUnit = isTintingItem
      ? ((!isKasir && it.hpp_tinta !== undefined && it.hpp_tinta !== null && String(it.hpp_tinta) !== '')
        ? Math.max(0, toIntRp(it.hpp_tinta, 0))
        : Math.round(biayaTintaUnit * (rasioHppTinta / 100)))
      : 0;
    const hppSnapshot = Math.round(hppDasar * faktor) + hppTintaUnit;
    const totalHppItem = Math.round(hppSnapshot * qty);

    const subKotor = Math.round(harga * qty);
    const dTipe = it.diskon_tipe === 'persen' ? 'persen' : it.diskon_tipe === 'nominal' ? 'nominal' : '';
    const dNilai = Math.max(0, Number(it.diskon_nilai || 0));
    let dNom = 0;
    if (dTipe === 'persen') dNom = Math.round(subKotor * (Math.min(100, dNilai) / 100));
    else if (dTipe === 'nominal') dNom = Math.min(Math.round(dNilai), subKotor);

    const subBersih = Math.max(0, subKotor - dNom);
    const minKatalog = Math.min(katalogRitel, katalogGrosir);
    const refKotor = Math.round(Math.max(harga, minKatalog) * qty);
    const potonganUnit = Math.max(0, minKatalog - harga) * qty;

    if (isKasir && subKotor > 0) {
      const pctItem = ((dNom + potonganUnit) / Math.max(subKotor, refKotor)) * 100;
      if (pctItem > maksDiskonKasir + 0.01) {
        throw new AppError(KODE.FORBIDDEN, `Diskon item "${prod.nama}" melebihi batas maksimal kasir (${maksDiskonKasir}%).`);
      }
    }

    if (subBersih < totalHppItem) {
      throw new AppError(
        KODE.HARGA_DI_BAWAH_HPP,
        isKasir
          ? `Harga jual "${prod.nama}" terlalu rendah dan tidak diizinkan.`
          : `Harga jual bersih "${prod.nama}" (Rp ${subBersih.toLocaleString('id-ID')}) di bawah HPP (Rp ${totalHppItem.toLocaleString('id-ID')}).`
      );
    }

    subtotalKotor += subKotor;
    subtotalKatalogRef += refKotor;
    totalDiskonItem += dNom;
    totalPotonganHarga += Math.round(potonganUnit);
    totalHppTransaksi += totalHppItem;

    const stockKey = `${prod.id}::${varian ? varian.id : ''}::${lokasi}`;
    const prevNeed = stockNeedMap.get(stockKey);
    if (prevNeed) prevNeed.qtyDasar = roundQty(prevNeed.qtyDasar + qtyDasar);
    else stockNeedMap.set(stockKey, { prodId: prod.id, varId: varian ? String(varian.id) : '', lokasi, qtyDasar, nama: prod.nama });

    const namaBase = varian ? `${prod.nama} - ${varian.nama_varian}` : prod.nama;
    const namaItemFinal = kodeWarna ? `${namaBase} [Warna: ${kodeWarna}]` : namaBase;

    processedItems.push({
      produk_id: prod.id,
      varian_id: varian ? String(varian.id) : '',
      nama: namaItemFinal,
      satuan,
      faktor,
      qty,
      qty_dasar: qtyDasar,
      qty_dibawa: qtyDibawa,
      tipe_harga: isTintingItem ? 'tinting' : cleanText(it.tipe_harga || 'ritel', 20),
      harga_asli: hargaAsli,
      harga,
      hpp: hppSnapshot,
      hpp_dasar: hppDasar,
      kode_warna: kodeWarna,
      biaya_tinta: biayaTintaUnit,
      hpp_tinta: hppTintaUnit,
      diskon_tipe: dTipe,
      diskon_nilai: dNilai,
      diskon: dNom,
      subtotal: subBersih,
      lokasi_stok: lokasi
    });
  }

  // Validasi ketersediaan stok per lokasi
  for (const need of stockNeedMap.values()) {
    const src = need.varId ? varMap.get(need.varId) : prodMap.get(need.prodId);
    const lok = readStockLocation(src || {});
    const avail = need.lokasi === 'gudang' ? lok.stok_gudang : lok.stok_toko;
    if (!stokMinusAllowed && avail < need.qtyDasar) {
      throw new AppError(
        KODE.STOK_KURANG,
        `Stok ${need.lokasi} "${need.nama}" tidak mencukupi (tersedia ${avail}, diminta ${need.qtyDasar}).`
      );
    }
  }

  const subStlhItem = Math.max(0, subtotalKotor - totalDiskonItem);
  const dTransTipe = p.diskon_tipe === 'persen' ? 'persen' : p.diskon_tipe === 'nominal' ? 'nominal' : '';
  const dTransNilai = Math.max(0, Number(p.diskon_nilai || 0));
  const diskTransNom =
    dTransTipe === 'persen'
      ? Math.round(subStlhItem * (Math.min(100, dTransNilai) / 100))
      : dTransTipe === 'nominal'
        ? Math.min(Math.round(dTransNilai), subStlhItem)
        : 0;

  if (isKasir && Math.max(subtotalKotor, subtotalKatalogRef) > 0) {
    const pctTotal = ((totalDiskonItem + totalPotonganHarga + diskTransNom) / Math.max(subtotalKotor, subtotalKatalogRef)) * 100;
    if (pctTotal > maksDiskonKasir + 0.01) {
      throw new AppError(KODE.FORBIDDEN, `Total diskon melebihi batas maksimal kasir (${maksDiskonKasir}%).`);
    }
  }

  const totalSetelahDiskon = Math.max(0, subStlhItem - diskTransNom);
  if (totalSetelahDiskon < totalHppTransaksi) {
    throw new AppError(
      KODE.HARGA_DI_BAWAH_HPP,
      isKasir ? 'Total transaksi setelah diskon terlalu rendah.' : 'Total transaksi setelah diskon lebih rendah dari total HPP.'
    );
  }

  const pajak = peng.pajak_aktif === true ? Math.round(totalSetelahDiskon * (Number(peng.pajak_persen ?? 11) / 100)) : 0;
  let pembulatan = 0;
  if (peng.pembulatan_aktif === true) {
    const kel = Math.max(1, toIntRp(peng.pembulatan_kelipatan, 100));
    const dasar = totalSetelahDiskon + pajak;
    const sisa = dasar % kel;
    if (sisa !== 0) pembulatan = kel - sisa;
  }
  const totalBarangNet = totalSetelahDiskon + pajak + pembulatan;
  const pengiriman: 'ambil' | 'dikirim' = p.pengiriman === 'dikirim' ? 'dikirim' : 'ambil';
  const ongkir = pengiriman === 'dikirim' ? Math.max(0, toIntRp(p.ongkir, 0)) : 0;
  const grandTotal = totalBarangNet + ongkir;

  // Validasi Pelanggan & Pembayaran (pelanggan & piutang sudah dimuat paralel di Wave 1)
  const pelanggan: Record<string, unknown> | null = (pelRes?.data as Record<string, unknown> | null) || null;

  let totalTunai = 0;
  let totalNonTunai = 0;
  let totalTempo = 0;
  let totalDeposit = 0;
  const cleanPays = rawPay.map((pb) => {
    const metode = String(pb.metode || 'tunai').toLowerCase();
    const jumlah = Math.max(0, toIntRp(pb.jumlah, 0));
    if (!['tunai', 'transfer', 'qris', 'tempo', 'deposit'].includes(metode)) {
      throw new AppError(KODE.VALIDATION, `Metode pembayaran "${metode}" tidak valid.`);
    }
    if (metode === 'tunai') totalTunai += jumlah;
    else {
      totalNonTunai += jumlah;
      if (metode === 'tempo') totalTempo += jumlah;
      if (metode === 'deposit') totalDeposit += jumlah;
    }
    return { metode, jumlah, referensi: cleanText(pb.referensi, 100) };
  });

  const totalSemuaBayar = totalTunai + totalNonTunai;
  if (totalSemuaBayar < grandTotal) {
    throw new AppError(KODE.VALIDATION, 'Total pembayaran kurang dari total belanja.');
  }
  if (totalNonTunai > grandTotal) {
    throw new AppError(KODE.VALIDATION, 'Nominal pembayaran non-tunai tidak boleh melebihi total belanja.');
  }

  if (totalDeposit > 0) {
    if (!pelanggan) throw new AppError(KODE.VALIDATION, 'Pembayaran deposit wajib memilih pelanggan terdaftar.');
    if (toIntRp(pelanggan.saldo_deposit) < totalDeposit) {
      throw new AppError(KODE.VALIDATION, 'Saldo deposit pelanggan tidak mencukupi.');
    }
  }

  if (totalTempo > 0) {
    if (!pelanggan || pelanggan.tipe !== 'member') {
      throw new AppError(KODE.TEMPO_NON_MEMBER, 'Pembayaran tempo hanya berlaku untuk pelanggan Member.');
    }
    const ptRows = (piutangRes?.data || []) as Array<{ sisa: number }>;
    const piutangBerjalan = ptRows.reduce((s, r) => s + toIntRp(r.sisa), 0);
    const sisaLimit = Math.max(0, toIntRp(pelanggan.limit_kredit) - piutangBerjalan);
    if (totalTempo > sisaLimit) {
      throw new AppError(KODE.LIMIT_KREDIT, `Tagihan tempo melebihi sisa limit kredit member (sisa limit: Rp ${sisaLimit.toLocaleString('id-ID')}).`);
    }
  }

  const kembalian = totalTunai > 0 ? Math.max(0, totalSemuaBayar - grandTotal) : 0;
  const bayar = Math.max(0, totalSemuaBayar - totalTempo);
  const statusBayar = totalTempo <= 0 ? 'lunas' : bayar > 0 ? 'sebagian' : 'belum_lunas';
  const metodeBayar =
    totalTempo === grandTotal
      ? 'tempo'
      : cleanPays.length > 1
        ? 'kombinasi'
        : cleanPays[0].metode;

  const hasUnpicked = processedItems.some((it) => Number(it.qty_dibawa) < Number(it.qty));
  const anyPicked = processedItems.some((it) => Number(it.qty_dibawa) > 0);
  const statusAntar = hasUnpicked
    ? (anyPicked ? 'sebagian' : 'belum_dikirim')
    : pengiriman === 'dikirim'
      ? (p.status_antar === 'selesai' ? 'selesai' : 'belum_dikirim')
      : 'selesai';

  // Hitung Poin Member (ongkir dikecualikan)
  let poinDidapat = 0;
  const bayarBarangSaatIni = Math.min(totalBarangNet, Math.max(0, grandTotal - totalTempo));
  if (pelanggan && pelanggan.tipe === 'member' && ctx.resolved.isPro) {
    const poinPerRp = toIntRp(peng.poin_per_rupiah, 10000);
    const levels = Array.isArray(peng.level_member) ? (peng.level_member as Array<{ nama: string; pengali: number }>) : [];
    const lvObj = levels.find((l) => String(l.nama).toLowerCase() === String(pelanggan!.level || '').toLowerCase());
    const pengali = Number(lvObj?.pengali || 1);
    if (poinPerRp > 0 && bayarBarangSaatIni > 0) {
      poinDidapat = Math.floor((bayarBarangSaatIni / poinPerRp) * pengali);
    }
  }

  // Wave 2: Ambil nomor dokumen paralel (TRX & DEP bila perlu) lalu simpan header Penjualan
  const [noNota, noDep] = await Promise.all([
    nextDocNumber(ctx.db, ctx.tenant.id, 'TRX', true),
    pelanggan && totalDeposit > 0 ? nextDocNumber(ctx.db, ctx.tenant.id, 'DEP', true) : Promise.resolve('')
  ]);
  const pjlId = generateSortableId('pjl');
  const nowIso = new Date().toISOString();

  const { data: pjlSaved, error: pjlErr } = await ctx.db
    .from('penjualan')
    .insert({
      id: pjlId,
      tenant_id: ctx.tenant.id,
      no_nota: noNota,
      tanggal: nowIso,
      kasir_id: ctx.user.id,
      pelanggan_id: pelanggan ? String(pelanggan.id) : '',
      subtotal: subtotalKotor,
      diskon_tipe: dTransTipe,
      diskon_nilai: dTransNilai,
      diskon: totalDiskonItem + diskTransNom,
      pajak,
      pembulatan,
      total: grandTotal,
      bayar,
      kembalian,
      metode_bayar: metodeBayar,
      status_bayar: statusBayar,
      pengiriman,
      alamat_kirim: cleanText(p.alamat_kirim || pelanggan?.alamat, 300),
      status_antar: statusAntar,
      catatan: cleanText(p.catatan, 300),
      status: 'final',
      poin_didapat: poinDidapat,
      ongkir,
      created_by: ctx.user.id
    })
    .select('*')
    .single();
  if (pjlErr || !pjlSaved) throw new AppError(KODE.SERVER, pjlErr?.message || 'Gagal menyimpan penjualan.');

  const itemInserts = processedItems.map((it) => ({
    id: generateSortableId('pji'),
    tenant_id: ctx.tenant.id,
    penjualan_id: pjlId,
    produk_id: it.produk_id,
    varian_id: it.varian_id,
    nama: it.nama,
    satuan: it.satuan,
    faktor: it.faktor,
    qty: it.qty,
    qty_dasar: it.qty_dasar,
    qty_dibawa: it.qty_dibawa,
    tipe_harga: it.tipe_harga,
    harga_asli: it.harga_asli,
    harga: it.harga,
    hpp: it.hpp,
    kode_warna: it.kode_warna || '',
    biaya_tinta: it.biaya_tinta || 0,
    hpp_tinta: it.hpp_tinta || 0,
    diskon_tipe: it.diskon_tipe,
    diskon_nilai: it.diskon_nilai,
    diskon: it.diskon,
    subtotal: it.subtotal,
    lokasi_stok: it.lokasi_stok,
    created_by: ctx.user.id
  }));

  let sisaKembalian = kembalian;
  const bayarInserts = cleanPays.map((pb) => {
    let netJml = pb.jumlah;
    if (pb.metode === 'tunai' && sisaKembalian > 0) {
      const pot = Math.min(netJml, sisaKembalian);
      netJml -= pot;
      sisaKembalian -= pot;
    }
    return {
      id: generateSortableId('pjb'),
      tenant_id: ctx.tenant.id,
      penjualan_id: pjlId,
      metode: pb.metode,
      jumlah: netJml,
      referensi: pb.referensi,
      created_by: ctx.user.id
    };
  });

  // Hitung pengurangan stok unik di memori terlebih dahulu agar tiap produk/varian cukup 1x UPDATE paralel
  const affectedVarParents = new Set<string>();
  const kartuRows: Array<Record<string, unknown>> = [];
  const varUpdates = new Map<string, { stok: number; stok_toko: number; stok_gudang: number }>();
  const prodUpdates = new Map<string, { stok: number; stok_toko: number; stok_gudang: number }>();

  for (const it of processedItems) {
    const qtyD = Number(it.qty_dasar);
    const lokName = it.lokasi_stok === 'gudang' ? 'gudang' : 'toko';
    if (it.varian_id) {
      const vr = varMap.get(String(it.varian_id))!;
      const curLok = readStockLocation(vr);
      const newToko = lokName === 'toko' ? roundQty(curLok.stok_toko - qtyD) : curLok.stok_toko;
      const newGdg = lokName === 'gudang' ? roundQty(curLok.stok_gudang - qtyD) : curLok.stok_gudang;
      const newTot = roundQty(newToko + newGdg);
      vr.stok_toko = newToko;
      vr.stok_gudang = newGdg;
      vr.stok = newTot;
      varUpdates.set(String(vr.id), { stok: newTot, stok_toko: newToko, stok_gudang: newGdg });
      affectedVarParents.add(String(it.produk_id));
      kartuRows.push({
        id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: it.produk_id, varian_id: it.varian_id,
        tipe: 'jual', qty: -qtyD, saldo: newTot, hpp: it.hpp_dasar, ref_id: noNota, user_id: ctx.user.id,
        keterangan: `Penjualan ${noNota}`, lokasi: lokName, saldo_toko: newToko, saldo_gudang: newGdg, created_by: ctx.user.id
      });
    } else {
      const pr = prodMap.get(String(it.produk_id))!;
      const curLok = readStockLocation(pr);
      const newToko = lokName === 'toko' ? roundQty(curLok.stok_toko - qtyD) : curLok.stok_toko;
      const newGdg = lokName === 'gudang' ? roundQty(curLok.stok_gudang - qtyD) : curLok.stok_gudang;
      const newTot = roundQty(newToko + newGdg);
      pr.stok_toko = newToko;
      pr.stok_gudang = newGdg;
      pr.stok = newTot;
      prodUpdates.set(String(pr.id), { stok: newTot, stok_toko: newToko, stok_gudang: newGdg });
      kartuRows.push({
        id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: it.produk_id, varian_id: '',
        tipe: 'jual', qty: -qtyD, saldo: newTot, hpp: it.hpp_dasar, ref_id: noNota, user_id: ctx.user.id,
        keterangan: `Penjualan ${noNota}`, lokasi: lokName, saldo_toko: newToko, saldo_gudang: newGdg, created_by: ctx.user.id
      });
    }
  }

  // Wave 3: Jalankan SEMUA tulis detail, update stok, kartu stok, piutang, deposit, poin, pelanggan, pending & audit SERENTAK!
  const writeTasks: Array<Promise<unknown>> = [
    ctx.db.from('penjualan_item').insert(itemInserts),
    ctx.db.from('penjualan_bayar').insert(bayarInserts)
  ];

  if (kartuRows.length > 0) writeTasks.push(ctx.db.from('kartu_stok').insert(kartuRows));
  for (const [vid, patch] of varUpdates.entries()) {
    writeTasks.push(ctx.db.from('varian').update(patch).eq('tenant_id', ctx.tenant.id).eq('id', vid));
  }
  for (const [pid, patch] of prodUpdates.entries()) {
    writeTasks.push(ctx.db.from('produk').update(patch).eq('tenant_id', ctx.tenant.id).eq('id', pid));
  }

  let updatedPel: Record<string, unknown> | null = pelanggan;
  let pelUpdPromise: Promise<{ data: Record<string, unknown> | null }> | null = null;
  if (pelanggan) {
    const pelPatch: Record<string, unknown> = {};
    let newSaldoDep = toIntRp(pelanggan.saldo_deposit);
    if (totalDeposit > 0) {
      newSaldoDep = Math.max(0, newSaldoDep - totalDeposit);
      pelPatch.saldo_deposit = newSaldoDep;
      writeTasks.push(ctx.db.from('deposit_log').insert({
        id: generateSortableId('dpl'), tenant_id: ctx.tenant.id, no_bukti: noDep, pelanggan_id: pelanggan.id,
        jenis: 'pakai', metode: 'deposit', jumlah: -totalDeposit, saldo: newSaldoDep, ref_id: noNota,
        catatan: `Pembayaran nota ${noNota}`, created_by: ctx.user.id
      }));
    }
    if (totalTempo > 0) {
      const tempoHari = Math.round(Number(pelanggan.tempo_hari || peng.tempo_default_hari || 30));
      writeTasks.push(ctx.db.from('piutang').insert({
        id: generateSortableId('ptg'), tenant_id: ctx.tenant.id, penjualan_id: pjlId, pelanggan_id: pelanggan.id,
        total: totalTempo, terbayar: 0, sisa: totalTempo, jatuh_tempo: addDaysYmdWib(tempoHari),
        status: 'belum', created_by: ctx.user.id
      }));
    }
    if (bayarBarangSaatIni > 0) {
      const newTotBelanja = toIntRp(pelanggan.total_belanja) + bayarBarangSaatIni;
      pelPatch.total_belanja = newTotBelanja;
      if (pelanggan.tipe === 'member') {
        pelPatch.level = evaluateMemberLevel(newTotBelanja, String(pelanggan.level || 'Reguler'), peng.level_member);
      }
    }
    if (poinDidapat > 0) {
      const newPoin = toIntRp(pelanggan.poin) + poinDidapat;
      pelPatch.poin = newPoin;
      writeTasks.push(ctx.db.from('poin_log').insert({
        id: generateSortableId('pnl'), tenant_id: ctx.tenant.id, pelanggan_id: pelanggan.id,
        jumlah: poinDidapat, jenis: 'dapat', ref_id: noNota, saldo: newPoin, created_by: ctx.user.id
      }));
    }
    if (Object.keys(pelPatch).length > 0) {
      pelUpdPromise = ctx.db.from('pelanggan').update(pelPatch).eq('tenant_id', ctx.tenant.id).eq('id', pelanggan.id).select('*').single() as unknown as Promise<{ data: Record<string, unknown> | null }>;
      writeTasks.push(pelUpdPromise);
    }
  }

  if (p.pending_id) {
    const pendId = cleanText(p.pending_id, 80);
    writeTasks.push(
      ctx.db.from('penjualan').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('id', pendId).eq('status', 'pending'),
      ctx.db.from('penjualan_item').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('penjualan_id', pendId)
    );
  }

  if (clientTxId) {
    writeTasks.push(auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'penjualan_idempotency', 'POS', clientTxId, { penjualan_id: pjlId, no_nota: noNota }));
  }

  await Promise.all(writeTasks);
  if (pelUpdPromise) {
    const resPel = await pelUpdPromise;
    if (resPel?.data) updatedPel = { ...resPel.data, saldo_deposit: toIntRp(resPel.data.saldo_deposit) };
  }

  // Wave 4 (hanya bila ada produk varian): sinkron stok induk 1 query batched + parallel updates
  if (affectedVarParents.size > 0) {
    const parentIds = Array.from(affectedVarParents);
    const { data: allV } = await ctx.db
      .from('varian')
      .select('produk_id, stok_toko, stok_gudang, aktif')
      .eq('tenant_id', ctx.tenant.id)
      .in('produk_id', parentIds)
      .eq('deleted', false);
    const byParent = new Map<string, { toko: number; gudang: number }>();
    for (const pid of parentIds) byParent.set(pid, { toko: 0, gudang: 0 });
    for (const v of allV || []) {
      if (v.aktif === false) continue;
      const acc = byParent.get(String(v.produk_id));
      if (!acc) continue;
      acc.toko = roundQty(acc.toko + roundQty(v.stok_toko));
      acc.gudang = roundQty(acc.gudang + roundQty(v.stok_gudang));
    }
    await Promise.all(
      parentIds.map((pid) => {
        const acc = byParent.get(pid) || { toko: 0, gudang: 0 };
        return ctx.db
          .from('produk')
          .update({ stok: roundQty(acc.toko + acc.gudang), stok_toko: acc.toko, stok_gudang: acc.gudang })
          .eq('tenant_id', ctx.tenant.id)
          .eq('id', pid);
      })
    );
  }

  const respItems = itemInserts.map((it) => {
    const copy: Record<string, unknown> = { ...it };
    if (isKasir) {
      delete copy.hpp;
      delete copy.hpp_tinta;
    }
    return copy;
  });

  return {
    penjualan: { ...pjlSaved, tanggal: formatWib(pjlSaved.tanggal), created_at: formatWib(pjlSaved.created_at) },
    items: respItems,
    pembayaran: bayarInserts,
    pelanggan: updatedPel,
    kasir: { id: ctx.user.id, nama: ctx.user.nama },
    toko: buildTokoInfo(peng, true)
  };
}

export async function handlePenjualanList(ctx: TenantContext) {
  const p = ctx.payload;
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(String(p.limit || 20), 10) || 20));

  let query = ctx.db
    .from('penjualan')
    .select('*')
    .eq('tenant_id', ctx.tenant.id)
    .eq('deleted', false)
    .neq('status', 'pending')
    .order('tanggal', { ascending: false });

  if (!p.include_void) query = query.neq('status', 'void');
  if (p.pelanggan_id) query = query.eq('pelanggan_id', String(p.pelanggan_id));
  if (p.status_bayar) query = query.eq('status_bayar', String(p.status_bayar));

  // Paket Basic: riwayat penjualan dibatasi 30 hari terakhir (data lama tetap aman di DB)
  let dariYmd = p.dari && /^\d{4}-\d{2}-\d{2}$/.test(String(p.dari)) ? String(p.dari) : '';
  if (!ctx.resolved.isPro && ctx.resolved.limits.historyDays) {
    const minYmd = addDaysYmdWib(-ctx.resolved.limits.historyDays);
    if (!dariYmd || dariYmd < minYmd) dariYmd = minYmd;
  }
  if (dariYmd) query = query.gte('tanggal', wibDayRangeIso(dariYmd).startIso);
  if (p.sampai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.sampai))) {
    query = query.lte('tanggal', wibDayRangeIso(String(p.sampai)).endIso);
  }

  const [{ data: pjlRows, error }, { data: pelRows }, { data: retRows }] = await Promise.all([
    query,
    ctx.db.from('pelanggan').select('id, nama').eq('tenant_id', ctx.tenant.id).eq('deleted', false),
    ctx.db.from('retur').select('ref_id, total').eq('tenant_id', ctx.tenant.id).eq('tipe', 'jual').eq('status', 'disetujui').eq('deleted', false)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const pelMap = new Map((pelRows || []).map((x) => [x.id, x.nama]));
  const retMap = new Map<string, number>();
  for (const r of retRows || []) {
    retMap.set(r.ref_id, (retMap.get(r.ref_id) || 0) + toIntRp(r.total));
  }

  const q = cleanText(p.q || p.cari, 100).toLowerCase();
  let enriched = (pjlRows || []).map((row) => {
    const pelNama = pelMap.get(row.pelanggan_id) || 'Umum (Non-Member)';
    const tot = toIntRp(row.total);
    const totalRetur = retMap.get(row.id) || 0;
    const totalBersih = Math.max(0, tot - totalRetur);
    const statusRetur = totalRetur <= 0 ? '' : totalRetur >= tot ? 'penuh' : 'sebagian';
    return {
      ...row,
      tanggal: formatWib(row.tanggal),
      created_at: formatWib(row.created_at),
      pelanggan_nama: pelNama,
      total_retur: totalRetur,
      total_bersih: totalBersih,
      status_retur: statusRetur
    };
  });

  if (q) {
    enriched = enriched.filter(
      (it) =>
        String(it.no_nota || '').toLowerCase().includes(q) ||
        String(it.pelanggan_nama || '').toLowerCase().includes(q) ||
        String(it.catatan || '').toLowerCase().includes(q)
    );
  }

  const total = enriched.length;
  const totalHalaman = Math.max(1, Math.ceil(total / limit));
  const items = enriched.slice((page - 1) * limit, page * limit);
  return { items, total, page, limit, total_halaman: totalHalaman };
}

export async function handlePenjualanDetail(ctx: TenantContext) {
  const id = cleanText(ctx.payload.id, 80);
  const noNota = cleanText(ctx.payload.no_nota, 60);
  if (!id && !noNota) throw new AppError(KODE.VALIDATION, 'ID atau No Nota wajib diisi.');

  let qPjl = ctx.db.from('penjualan').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false);
  qPjl = id ? qPjl.eq('id', id) : qPjl.eq('no_nota', noNota);
  const { data: pjl } = await qPjl.maybeSingle();
  if (!pjl) throw new AppError(KODE.NOT_FOUND, 'Transaksi penjualan tidak ditemukan.');

  const isKasir = ctx.user.role === 'kasir';
  const [peng, { data: itemRows }, { data: bayarRows }, { data: piutang }, { data: retRows }, { data: pel }, { data: kasir }] =
    await Promise.all([
      getPengaturanMap(ctx.db, ctx.tenant.id),
      ctx.db.from('penjualan_item').select('*').eq('tenant_id', ctx.tenant.id).eq('penjualan_id', pjl.id).eq('deleted', false),
      ctx.db.from('penjualan_bayar').select('*').eq('tenant_id', ctx.tenant.id).eq('penjualan_id', pjl.id).eq('deleted', false),
      ctx.db.from('piutang').select('*').eq('tenant_id', ctx.tenant.id).eq('penjualan_id', pjl.id).eq('deleted', false).maybeSingle(),
      ctx.db.from('retur').select('id, no_retur, tanggal, total, metode_refund, alasan, status').eq('tenant_id', ctx.tenant.id).eq('tipe', 'jual').eq('ref_id', pjl.id).eq('deleted', false),
      pjl.pelanggan_id
        ? ctx.db.from('pelanggan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', pjl.pelanggan_id).maybeSingle()
        : Promise.resolve({ data: null }),
      pjl.kasir_id
        ? ctx.db.from('users').select('id, nama').eq('tenant_id', ctx.tenant.id).eq('id', pjl.kasir_id).maybeSingle()
        : Promise.resolve({ data: null })
    ]);

  const { data: cicilanRows } = piutang
    ? await ctx.db.from('pembayaran').select('id, tanggal, metode, jumlah, catatan').eq('tenant_id', ctx.tenant.id).eq('tipe', 'piutang').eq('ref_id', piutang.id).eq('deleted', false).order('tanggal', { ascending: true })
    : { data: [] };

  const totalRetur = (retRows || []).filter((r) => r.status === 'disetujui').reduce((s, r) => s + toIntRp(r.total), 0);
  const tot = toIntRp(pjl.total);
  const totalBersih = Math.max(0, tot - totalRetur);
  const statusRetur = totalRetur <= 0 ? '' : totalRetur >= tot ? 'penuh' : 'sebagian';
  const sisaTagihan = piutang ? toIntRp(piutang.sisa) : 0;

  const items = (itemRows || []).map((it) => {
    const c: Record<string, unknown> = { ...it };
    if (isKasir) {
      delete c.hpp;
      delete c.hpp_tinta;
    }
    return c;
  });

  return {
    penjualan: {
      ...pjl,
      tanggal: formatWib(pjl.tanggal),
      created_at: formatWib(pjl.created_at),
      sisa_tagihan: sisaTagihan,
      jatuh_tempo: piutang?.jatuh_tempo || ''
    },
    items,
    pembayaran: bayarRows || [],
    piutang: piutang || null,
    cicilan_piutang: (cicilanRows || []).map((c) => ({ ...c, tanggal: formatWib(c.tanggal) })),
    sisa_tagihan: sisaTagihan,
    retur_list: (retRows || []).map((r) => ({ ...r, tanggal: formatWib(r.tanggal) })),
    total_retur: totalRetur,
    total_bersih: totalBersih,
    status_retur: statusRetur,
    pelanggan: pel ? { ...pel, saldo_deposit: toIntRp(pel.saldo_deposit) } : null,
    kasir: kasir || null,
    toko: buildTokoInfo(peng, false)
  };
}

export async function handlePenjualanShiftKasir(ctx: TenantContext) {
  const p = ctx.payload;
  const isKasir = ctx.user.role === 'kasir';
  const targetKasirId = p.semua_kasir && !isKasir ? null : (!isKasir && p.kasir_id ? String(p.kasir_id) : ctx.user.id);

  if (p.shift_id) {
    const { data: sh } = await ctx.db
      .from('shift_kasir')
      .select('*')
      .eq('tenant_id', ctx.tenant.id)
      .eq('id', String(p.shift_id))
      .eq('deleted', false)
      .maybeSingle();
    if (!sh) throw new AppError(KODE.NOT_FOUND, 'Shift tidak ditemukan.');
    if (isKasir && sh.kasir_id !== ctx.user.id) throw new AppError(KODE.FORBIDDEN, 'Tidak diizinkan melihat shift kasir lain.');

    const rekap = await computeShiftRekap(ctx, {
      startIso: sh.waktu_buka,
      endIso: sh.waktu_tutup || new Date().toISOString(),
      kasirId: sh.kasir_id,
      kasirNama: sh.kasir_nama,
      modalAwal: toIntRp(sh.modal_awal),
      shiftId: sh.id
    });
    const shFmt = formatShiftRow(sh);
    return {
      ...rekap,
      shift_id: sh.id,
      no_shift: sh.no_shift,
      status: sh.status,
      waktu_buka: shFmt.waktu_buka,
      waktu_tutup: shFmt.waktu_tutup,
      catatan_buka: sh.catatan_buka || '',
      shift_aktif: shFmt
    };
  }

  if (!p.abaikan_shift_aktif && targetKasirId) {
    const { data: activeSh } = await ctx.db
      .from('shift_kasir')
      .select('*')
      .eq('tenant_id', ctx.tenant.id)
      .eq('kasir_id', targetKasirId)
      .eq('status', 'aktif')
      .eq('deleted', false)
      .order('waktu_buka', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (activeSh) {
      const rekap = await computeShiftRekap(ctx, {
        startIso: activeSh.waktu_buka,
        endIso: new Date().toISOString(),
        kasirId: activeSh.kasir_id,
        kasirNama: activeSh.kasir_nama,
        modalAwal: toIntRp(activeSh.modal_awal),
        shiftId: activeSh.id
      });
      const shFmt = formatShiftRow(activeSh);
      return {
        ...rekap,
        shift_id: activeSh.id,
        no_shift: activeSh.no_shift,
        status: 'aktif',
        waktu_buka: shFmt.waktu_buka,
        waktu_tutup: '',
        catatan_buka: activeSh.catatan_buka || '',
        shift_aktif: shFmt
      };
    }
  }

  const ymd = p.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tanggal)) ? String(p.tanggal) : todayWibYmd();
  const { startIso, endIso } = wibDayRangeIso(ymd);
  const rekap = await computeShiftRekap(ctx, {
    startIso,
    endIso,
    kasirId: targetKasirId,
    kasirNama: targetKasirId ? ctx.user.nama : 'Semua Kasir',
    modalAwal: Math.max(0, toIntRp(p.modal_awal, 0))
  });
  return { ...rekap, shift_aktif: null };
}

export async function handlePenjualanVoid(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id, 'ID Penjualan', 3, 80);
  const alasan = requireText(ctx.payload.alasan, 'Alasan Void', 3, 200);

  const { data: pjl } = await ctx.db
    .from('penjualan')
    .select('*')
    .eq('tenant_id', ctx.tenant.id)
    .eq('id', id)
    .eq('deleted', false)
    .maybeSingle();
  if (!pjl) throw new AppError(KODE.NOT_FOUND, 'Transaksi tidak ditemukan.');
  if (pjl.status === 'void') throw new AppError(KODE.CONFLICT, 'Transaksi sudah pernah dibatalkan (void).');
  if (pjl.status !== 'final') throw new AppError(KODE.VALIDATION, 'Hanya transaksi berstatus final yang dapat di-void.');

  if (ctx.user.role !== 'owner' && formatWib(pjl.tanggal).slice(0, 10) !== todayWibYmd()) {
    throw new AppError(KODE.FORBIDDEN, 'Admin hanya dapat membatalkan transaksi pada hari yang sama. Hubungi Owner.');
  }

  await assertPeriodNotLocked(ctx.db, ctx.tenant.id, pjl.tanggal);

  const [{ data: retAda }, { data: piutang }, { data: items }, { data: pays }] = await Promise.all([
    ctx.db.from('retur').select('id').eq('tenant_id', ctx.tenant.id).eq('tipe', 'jual').eq('ref_id', id).eq('deleted', false).neq('status', 'ditolak'),
    ctx.db.from('piutang').select('*').eq('tenant_id', ctx.tenant.id).eq('penjualan_id', id).eq('deleted', false).maybeSingle(),
    ctx.db.from('penjualan_item').select('*').eq('tenant_id', ctx.tenant.id).eq('penjualan_id', id).eq('deleted', false),
    ctx.db.from('penjualan_bayar').select('*').eq('tenant_id', ctx.tenant.id).eq('penjualan_id', id).eq('deleted', false)
  ]);

  if ((retAda || []).length > 0) throw new AppError(KODE.CONFLICT, 'Transaksi ini sudah memiliki retur aktif dan tidak dapat di-void.');
  if (piutang && toIntRp(piutang.terbayar) > 0) {
    throw new AppError(KODE.CONFLICT, 'Piutang transaksi ini sudah memiliki pembayaran/cicilan.');
  }

  // Kembalikan stok per item ke lokasi semula
  const affectedParents = new Set<string>();
  const kartuRows: Array<Record<string, unknown>> = [];
  for (const it of items || []) {
    const qtyD = roundQty(it.qty_dasar);
    const lokName = it.lokasi_stok === 'gudang' ? 'gudang' : 'toko';
    if (it.varian_id) {
      const { data: vr } = await ctx.db.from('varian').select('*').eq('tenant_id', ctx.tenant.id).eq('id', it.varian_id).maybeSingle();
      if (vr) {
        const cur = readStockLocation(vr);
        const nt = lokName === 'toko' ? roundQty(cur.stok_toko + qtyD) : cur.stok_toko;
        const ng = lokName === 'gudang' ? roundQty(cur.stok_gudang + qtyD) : cur.stok_gudang;
        const ntot = roundQty(nt + ng);
        await ctx.db.from('varian').update({ stok: ntot, stok_toko: nt, stok_gudang: ng }).eq('tenant_id', ctx.tenant.id).eq('id', vr.id);
        affectedParents.add(it.produk_id);
        kartuRows.push({
          id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: it.produk_id, varian_id: it.varian_id,
          tipe: 'void', qty: qtyD, saldo: ntot, hpp: toIntRp(vr.hpp), ref_id: pjl.no_nota, user_id: ctx.user.id,
          keterangan: `Void ${pjl.no_nota}: ${alasan}`, lokasi: lokName, saldo_toko: nt, saldo_gudang: ng, created_by: ctx.user.id
        });
      }
    } else if (it.produk_id) {
      const { data: pr } = await ctx.db.from('produk').select('*').eq('tenant_id', ctx.tenant.id).eq('id', it.produk_id).maybeSingle();
      if (pr) {
        const cur = readStockLocation(pr);
        const nt = lokName === 'toko' ? roundQty(cur.stok_toko + qtyD) : cur.stok_toko;
        const ng = lokName === 'gudang' ? roundQty(cur.stok_gudang + qtyD) : cur.stok_gudang;
        const ntot = roundQty(nt + ng);
        await ctx.db.from('produk').update({ stok: ntot, stok_toko: nt, stok_gudang: ng }).eq('tenant_id', ctx.tenant.id).eq('id', pr.id);
        kartuRows.push({
          id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: it.produk_id, varian_id: '',
          tipe: 'void', qty: qtyD, saldo: ntot, hpp: toIntRp(pr.hpp), ref_id: pjl.no_nota, user_id: ctx.user.id,
          keterangan: `Void ${pjl.no_nota}: ${alasan}`, lokasi: lokName, saldo_toko: nt, saldo_gudang: ng, created_by: ctx.user.id
        });
      }
    }
  }
  for (const pid of affectedParents) {
    const { data: allV } = await ctx.db.from('varian').select('stok_toko, stok_gudang, aktif').eq('tenant_id', ctx.tenant.id).eq('produk_id', pid).eq('deleted', false);
    const activeV = (allV || []).filter((v) => v.aktif !== false);
    const nt = roundQty(activeV.reduce((s, v) => s + roundQty(v.stok_toko), 0));
    const ng = roundQty(activeV.reduce((s, v) => s + roundQty(v.stok_gudang), 0));
    await ctx.db.from('produk').update({ stok: roundQty(nt + ng), stok_toko: nt, stok_gudang: ng }).eq('tenant_id', ctx.tenant.id).eq('id', pid);
  }
  if (kartuRows.length > 0) await ctx.db.from('kartu_stok').insert(kartuRows);

  // Kembalikan deposit, poin, & total_belanja pelanggan
  if (pjl.pelanggan_id) {
    const { data: pel } = await ctx.db.from('pelanggan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', pjl.pelanggan_id).maybeSingle();
    if (pel) {
      const depPakai = (pays || []).filter((x) => x.metode === 'deposit').reduce((s, x) => s + toIntRp(x.jumlah), 0);
      const tempoNom = (pays || []).filter((x) => x.metode === 'tempo').reduce((s, x) => s + toIntRp(x.jumlah), 0);
      const barangPaid = Math.min(Math.max(0, toIntRp(pjl.total) - toIntRp(pjl.ongkir)), Math.max(0, toIntRp(pjl.total) - tempoNom));
      const newDep = toIntRp(pel.saldo_deposit) + depPakai;
      const newPoin = Math.max(0, toIntRp(pel.poin) - toIntRp(pjl.poin_didapat));
      const newBelanja = Math.max(0, toIntRp(pel.total_belanja) - barangPaid);
      await ctx.db.from('pelanggan').update({ saldo_deposit: newDep, poin: newPoin, total_belanja: newBelanja }).eq('tenant_id', ctx.tenant.id).eq('id', pel.id);
      if (depPakai > 0) {
        const noDep = await nextDocNumber(ctx.db, ctx.tenant.id, 'DEP', true);
        await ctx.db.from('deposit_log').insert({
          id: generateSortableId('dpl'), tenant_id: ctx.tenant.id, no_bukti: noDep, pelanggan_id: pel.id,
          jenis: 'void', metode: 'deposit', jumlah: depPakai, saldo: newDep, ref_id: pjl.no_nota,
          catatan: `Refund deposit void ${pjl.no_nota}`, created_by: ctx.user.id
        });
      }
      if (toIntRp(pjl.poin_didapat) > 0) {
        await ctx.db.from('poin_log').insert({
          id: generateSortableId('pnl'), tenant_id: ctx.tenant.id, pelanggan_id: pel.id,
          jumlah: -toIntRp(pjl.poin_didapat), jenis: 'void', ref_id: pjl.no_nota, saldo: newPoin, created_by: ctx.user.id
        });
      }
    }
  }

  if (piutang) {
    await ctx.db.from('piutang').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('id', piutang.id);
  }

  await ctx.db
    .from('penjualan')
    .update({ status: 'void', void_alasan: alasan, void_oleh: ctx.user.id, void_at: new Date().toISOString() })
    .eq('tenant_id', ctx.tenant.id)
    .eq('id', id);

  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'penjualan_void', 'POS', pjl.no_nota, { alasan });
  return { pesan: `Transaksi ${pjl.no_nota} berhasil dibatalkan (void).`, no_nota: pjl.no_nota };
}

// ----------------------------------------------------------------------------
// SISTEM BOOTSTRAP (1-Shot Turbo Mode + Delta Sync + Paket Info)
// ----------------------------------------------------------------------------

export async function handleSistemBootstrap(ctx: TenantContext) {
  const limitProduk = Math.min(2500, Math.max(30, parseInt(String(ctx.payload.limit_produk || 1500), 10) || 1500));
  const knownSync = (ctx.payload.known_sync && typeof ctx.payload.known_sync === 'object'
    ? ctx.payload.known_sync
    : {}) as Record<string, string>;

  // Jika knownSync sudah ada, cek cepat via MAX(updated_at) untuk Delta Sync 0-payload;
  // Jika belum ada (login awal), langsung muat dalam 1 gelombang paralel & hitung sync_ver di memori (hemat 1 round-trip!).
  const cekSyncProd = Boolean(knownSync.produk);
  const cekSyncPel = Boolean(knownSync.pelanggan);
  let syncVerProduk = '';
  let syncVerPelanggan = '';
  let produkUnchanged = false;
  let pelangganUnchanged = false;

  if (cekSyncProd || cekSyncPel) {
    const [lastProdRes, lastPelRes] = await Promise.all([
      cekSyncProd
        ? ctx.db.from('produk').select('updated_at').eq('tenant_id', ctx.tenant.id).order('updated_at', { ascending: false }).limit(1)
        : Promise.resolve({ data: null }),
      cekSyncPel
        ? ctx.db.from('pelanggan').select('updated_at').eq('tenant_id', ctx.tenant.id).order('updated_at', { ascending: false }).limit(1)
        : Promise.resolve({ data: null })
    ]);
    if (cekSyncProd) {
      syncVerProduk = `${lastProdRes?.data?.[0]?.updated_at || '0'}:${ctx.user.role}`;
      produkUnchanged = knownSync.produk === syncVerProduk;
    }
    if (cekSyncPel) {
      syncVerPelanggan = `${lastPelRes?.data?.[0]?.updated_at || '0'}`;
      pelangganUnchanged = knownSync.pelanggan === syncVerPelanggan;
    }
  }

  const isKasir = ctx.user.role === 'kasir';

  const [pengaturan, katRes, prodBundle, pelBundle, shift, pending, hadiahRes, supRes] = await Promise.all([
    getPengaturanMap(ctx.db, ctx.tenant.id),
    ctx.db.from('kategori').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('urutan').order('nama'),
    produkUnchanged
      ? Promise.resolve(null)
      : Promise.all([
          ctx.db.from('produk').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).eq('aktif', true).order('created_at', { ascending: false }),
          ctx.db.from('varian').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false),
          ctx.db.from('satuan_konversi').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false)
        ]),
    pelangganUnchanged
      ? Promise.resolve(null)
      : Promise.all([
          ctx.db.from('pelanggan').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('nama'),
          ctx.db.from('piutang').select('pelanggan_id, sisa').eq('tenant_id', ctx.tenant.id).eq('deleted', false).neq('status', 'lunas')
        ]),
    handleShiftAktif({ ...ctx, payload: {} }),
    handlePenjualanPendingList({ ...ctx, payload: {} }),
    ctx.resolved.isPro
      ? ctx.db.from('hadiah').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false)
      : Promise.resolve({ data: [] }),
    ctx.resolved.isPro && !isKasir
      ? ctx.db.from('supplier').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).eq('aktif', true).order('nama').limit(200)
      : Promise.resolve(null)
  ]);

  const kategori = { items: (katRes.data || []).map((k) => ({ ...k, created_at: formatWib(k.created_at), updated_at: formatWib(k.updated_at) })) };

  let produkAktif = null;
  if (prodBundle) {
    const [{ data: prods }, { data: vars }, { data: sats }] = prodBundle;
    if (!syncVerProduk) {
      let maxProdUpd = '';
      for (const pr of prods || []) {
        const u = String(pr.updated_at || '');
        if (u > maxProdUpd) maxProdUpd = u;
      }
      syncVerProduk = `${maxProdUpd || '0'}:${ctx.user.role}`;
    }
    const varMap = new Map<string, Array<Record<string, unknown>>>();
    for (const v of vars || []) {
      const lok = readStockLocation(v);
      const arr = varMap.get(v.produk_id) || [];
      arr.push({ ...v, hpp: isKasir ? null : toIntRp(v.hpp), harga_ritel: toIntRp(v.harga_ritel), harga_grosir: toIntRp(v.harga_grosir), stok: lok.stok, stok_toko: lok.stok_toko, stok_gudang: lok.stok_gudang });
      varMap.set(v.produk_id, arr);
    }
    const satMap = new Map<string, Array<Record<string, unknown>>>();
    for (const s of sats || []) {
      const arr = satMap.get(s.produk_id) || [];
      arr.push({ ...s, faktor: roundQty(s.faktor), harga_ritel: toIntRp(s.harga_ritel), harga_grosir: toIntRp(s.harga_grosir) });
      satMap.set(s.produk_id, arr);
    }
    const allProds = (prods || []).map((pr) => {
      const lok = readStockLocation(pr);
      const vList = varMap.get(pr.id) || [];
      let stToko = lok.stok_toko;
      let stGdg = lok.stok_gudang;
      if (pr.punya_varian && vList.length > 0) {
        stToko = roundQty(vList.filter((v) => v.aktif !== false).reduce((a, v) => a + Number(v.stok_toko || 0), 0));
        stGdg = roundQty(vList.filter((v) => v.aktif !== false).reduce((a, v) => a + Number(v.stok_gudang || 0), 0));
      }
      return {
        ...pr,
        hpp: isKasir ? null : toIntRp(pr.hpp),
        harga_ritel: toIntRp(pr.harga_ritel),
        harga_grosir: toIntRp(pr.harga_grosir),
        is_tinting: Boolean(pr.is_tinting),
        rasio_hpp_tinta: isKasir ? null : Math.min(100, Math.max(0, Number(pr.rasio_hpp_tinta ?? 65))),
        stok_toko: stToko,
        stok_gudang: stGdg,
        stok: roundQty(stToko + stGdg),
        varian: vList,
        satuan_konversi: satMap.get(pr.id) || [],
        created_at: formatWib(pr.created_at)
      };
    });
    const sliced = allProds.slice(0, limitProduk);
    produkAktif = { items: sliced, total: allProds.length, page: 1, limit: limitProduk, has_more: sliced.length < allProds.length };
  }

  let pelanggan = null;
  if (pelBundle) {
    const [{ data: pels }, { data: pts }] = pelBundle;
    if (!syncVerPelanggan) {
      let maxPelUpd = '';
      for (const row of pels || []) {
        const u = String(row.updated_at || '');
        if (u > maxPelUpd) maxPelUpd = u;
      }
      syncVerPelanggan = `${maxPelUpd || '0'}`;
    }
    const ptMap = new Map<string, number>();
    for (const pt of pts || []) ptMap.set(pt.pelanggan_id, (ptMap.get(pt.pelanggan_id) || 0) + toIntRp(pt.sisa));
    const pelItems = (pels || []).map((row) => {
      const pb = ptMap.get(row.id) || 0;
      const lim = toIntRp(row.limit_kredit);
      return { ...row, limit_kredit: lim, saldo_deposit: toIntRp(row.saldo_deposit), piutang_berjalan: pb, sisa_limit: Math.max(0, lim - pb), created_at: formatWib(row.created_at) };
    });
    pelanggan = { items: pelItems, total: pelItems.length, page: 1, limit: pelItems.length || 50 };
  }

  const supplier = supRes ? { items: supRes.data || [], total: (supRes.data || []).length, page: 1, limit: 200 } : null;

  const hadiahItems = (hadiahRes.data || []) as Array<Record<string, unknown>>;

  return {
    user: {
      id: ctx.user.id,
      username: ctx.user.username,
      nama: ctx.user.nama,
      role: ctx.user.role,
      wajib_ganti_pin: ctx.user.wajib_ganti_pin
    },
    tenant: {
      id: ctx.tenant.id,
      kode_toko: ctx.tenant.kode_toko,
      nama_toko: ctx.tenant.nama_toko,
      status: ctx.tenant.status,
      plan: ctx.resolved.effectivePlan,
      raw_plan: ctx.resolved.rawPlan,
      label_paket: ctx.resolved.labelPaket,
      is_pro: ctx.resolved.isPro,
      is_trial: ctx.resolved.isTrial,
      is_expired: ctx.resolved.isExpired,
      plan_expires_at: ctx.resolved.expiresAt,
      days_left: ctx.resolved.daysLeft,
      harga_pro_bulanan: ctx.resolved.hargaBulananRp,
      limits: ctx.resolved.limits,
      pro_only_routes: PRO_ONLY_ROUTES
    },
    pengaturan,
    toko: buildTokoInfo(pengaturan, true),
    kategori,
    produk_aktif: produkAktif,
    pelanggan,
    produk_unchanged: produkUnchanged,
    pelanggan_unchanged: pelangganUnchanged,
    sync_ver: { produk: syncVerProduk, pelanggan: syncVerPelanggan },
    shift,
    pending,
    hadiah: { items: hadiahItems, total: hadiahItems.length },
    supplier,
    waktu_server: formatWib()
  };
}
