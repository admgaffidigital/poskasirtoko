/**
 * keuangan_loyalti.ts — Handler Piutang, Hutang, Retur, Deposit, Hadiah & Poin Member,
 * Biaya Operasional, Penawaran (RAB), & Pengiriman (Surat Jalan)
 */

import {
  AppError, KODE, addDaysYmdWib, assertPeriodNotLocked, assertRole, auditLog,
  cleanText, formatWib, getPengaturanMap, nextDocNumber, readStockLocation,
  requireText, roundQty, toIntRp, todayWibYmd, wibDayRangeIso, type TenantContext
} from '../../_shared/db.ts';
import { generateSortableId } from '../../_shared/crypto.ts';

function evaluateMemberLevel(totalBelanja: number, currentLevel: string, levelsRaw: unknown): string {
  const levels = Array.isArray(levelsRaw)
    ? (levelsRaw as Array<{ nama: string; min_belanja: number; pengali: number }>).slice().sort((a, b) => a.min_belanja - b.min_belanja)
    : [{ nama: 'Reguler', min_belanja: 0, pengali: 1 }];
  let best = levels[0]?.nama || 'Reguler';
  let curIdx = levels.findIndex((l) => l.nama.toLowerCase() === currentLevel.toLowerCase());
  if (curIdx < 0) curIdx = 0;
  for (let i = 0; i < levels.length; i++) {
    if (totalBelanja >= Number(levels[i].min_belanja || 0) && i >= curIdx) best = levels[i].nama;
  }
  return best;
}

function resolveDateRange(p: Record<string, unknown>, defaultDays = 30): { dari: string; sampai: string } {
  const today = todayWibYmd();
  if (p.dari && /^\d{4}-\d{2}-\d{2}$/.test(String(p.dari))) {
    return {
      dari: String(p.dari),
      sampai: p.sampai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.sampai)) ? String(p.sampai) : today
    };
  }
  const per = String(p.periode || '').toLowerCase();
  if (per === 'hari_ini' || per === 'today') return { dari: today, sampai: today };
  if (per === '7_hari' || per === '7d') return { dari: addDaysYmdWib(-6), sampai: today };
  if (per === 'bulan_ini') return { dari: `${today.slice(0, 7)}-01`, sampai: today };
  if (per === 'tahun_ini') return { dari: `${today.slice(0, 4)}-01-01`, sampai: today };
  if (per === 'semua') return { dari: '2000-01-01', sampai: today };
  return { dari: addDaysYmdWib(-(defaultDays - 1)), sampai: today };
}

async function syncParentVariantStock(ctx: TenantContext, produkIds: Iterable<string>) {
  for (const pid of produkIds) {
    const { data: allV } = await ctx.db.from('varian').select('stok_toko, stok_gudang, aktif').eq('tenant_id', ctx.tenant.id).eq('produk_id', pid).eq('deleted', false);
    const activeV = (allV || []).filter((v) => v.aktif !== false);
    const nt = roundQty(activeV.reduce((s, v) => s + roundQty(v.stok_toko), 0));
    const ng = roundQty(activeV.reduce((s, v) => s + roundQty(v.stok_gudang), 0));
    await ctx.db.from('produk').update({ stok: roundQty(nt + ng), stok_toko: nt, stok_gudang: ng }).eq('tenant_id', ctx.tenant.id).eq('id', pid);
  }
}

// ----------------------------------------------------------------------------
// PIUTANG & HUTANG
// ----------------------------------------------------------------------------

export async function handlePiutangList(ctx: TenantContext) {
  const p = ctx.payload;
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const limit = Math.min(500, Math.max(1, parseInt(String(p.limit || 50), 10) || 50));

  let query = ctx.db.from('piutang').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('created_at', { ascending: false });
  if (p.pelanggan_id) query = query.eq('pelanggan_id', String(p.pelanggan_id));
  if (p.status && p.status !== 'semua') {
    if (p.status === 'aktif' || p.status === 'belum_lunas') query = query.neq('status', 'lunas');
    else query = query.eq('status', String(p.status));
  }

  const [{ data: rows, error }, { data: pjls }, { data: pels }, { data: rets }] = await Promise.all([
    query,
    ctx.db.from('penjualan').select('id, no_nota, tanggal, total').eq('tenant_id', ctx.tenant.id).eq('deleted', false),
    ctx.db.from('pelanggan').select('id, kode, nama, hp').eq('tenant_id', ctx.tenant.id),
    ctx.db.from('retur').select('ref_id, no_retur, total').eq('tenant_id', ctx.tenant.id).eq('tipe', 'jual').eq('status', 'disetujui').eq('deleted', false)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const pjlMap = new Map((pjls || []).map((x) => [x.id, x]));
  const pelMap = new Map((pels || []).map((x) => [x.id, x]));
  const retMap = new Map<string, { total: number; nos: string[] }>();
  for (const r of rets || []) {
    const cur = retMap.get(r.ref_id) || { total: 0, nos: [] };
    cur.total += toIntRp(r.total);
    cur.nos.push(r.no_retur);
    retMap.set(r.ref_id, cur);
  }

  const today = todayWibYmd();
  const onlyOverdue = Boolean(p.lewat_jatuh_tempo || p.jatuh_tempo_lewat);
  const q = cleanText(p.q || p.cari, 100).toLowerCase();

  let list = (rows || []).map((r) => {
    const pj = pjlMap.get(r.penjualan_id);
    const pel = pelMap.get(r.pelanggan_id);
    const ret = retMap.get(r.penjualan_id) || { total: 0, nos: [] };
    const overdue = Boolean(r.status !== 'lunas' && r.jatuh_tempo && String(r.jatuh_tempo) < today);
    const totNota = pj ? toIntRp(pj.total) : toIntRp(r.total);
    const stRet = ret.total <= 0 ? '' : ret.total >= totNota ? 'penuh' : 'sebagian';
    const tglPjl = pj ? formatWib(pj.tanggal) : formatWib(r.created_at);
    return {
      id: r.id, penjualan_id: r.penjualan_id, no_nota: pj?.no_nota || '-',
      tanggal_penjualan: tglPjl, tanggal_nota: tglPjl,
      pelanggan_id: r.pelanggan_id, pelanggan_nama: pel?.nama || '-', nama_pelanggan: pel?.nama || '-',
      pelanggan_kode: pel?.kode || '', pelanggan_hp: pel?.hp || '', hp_pelanggan: pel?.hp || '',
      total: toIntRp(r.total), terbayar: toIntRp(r.terbayar), sisa: toIntRp(r.sisa),
      total_retur: ret.total, status_retur: stRet, daftar_no_retur: ret.nos,
      jatuh_tempo: r.jatuh_tempo || '', lewat_jatuh_tempo: overdue, jatuh_tempo_lewat: overdue, status: r.status
    };
  });

  if (onlyOverdue) list = list.filter((x) => x.lewat_jatuh_tempo);
  if (q) {
    list = list.filter((x) => x.no_nota.toLowerCase().includes(q) || x.pelanggan_nama.toLowerCase().includes(q) || x.pelanggan_hp.toLowerCase().includes(q));
  }

  const totalSisa = list.filter((x) => x.status !== 'lunas').reduce((s, x) => s + x.sisa, 0);
  return {
    items: list.slice((page - 1) * limit, page * limit),
    total: list.length,
    total_piutang_berjalan: totalSisa,
    total_sisa_piutang: totalSisa,
    page,
    limit
  };
}

export async function handlePiutangDetail(ctx: TenantContext) {
  const id = requireText(ctx.payload.id, 'ID Piutang', 3, 80);
  const { data: pt } = await ctx.db.from('piutang').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!pt) throw new AppError(KODE.NOT_FOUND, 'Data piutang tidak ditemukan.');

  const [{ data: pj }, { data: pel }, { data: pays }] = await Promise.all([
    pt.penjualan_id ? ctx.db.from('penjualan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', pt.penjualan_id).maybeSingle() : Promise.resolve({ data: null }),
    pt.pelanggan_id ? ctx.db.from('pelanggan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', pt.pelanggan_id).maybeSingle() : Promise.resolve({ data: null }),
    ctx.db.from('pembayaran').select('*').eq('tenant_id', ctx.tenant.id).eq('tipe', 'piutang').eq('ref_id', pt.id).eq('deleted', false).order('tanggal', { ascending: false })
  ]);

  return {
    piutang: { ...pt, created_at: formatWib(pt.created_at) },
    penjualan: pj ? { ...pj, tanggal: formatWib(pj.tanggal) } : null,
    pelanggan: pel || null,
    riwayat_pembayaran: (pays || []).map((x) => ({ ...x, tanggal: formatWib(x.tanggal) }))
  };
}

export async function handlePiutangBayar(ctx: TenantContext) {
  const p = ctx.payload;
  const id = requireText(p.id, 'ID Piutang', 3, 80);
  const jumlah = toIntRp(p.jumlah, 0);
  if (jumlah < 1) throw new AppError(KODE.VALIDATION, 'Nominal pembayaran minimal Rp 1.');
  const metode = ['tunai', 'transfer', 'qris'].includes(String(p.metode || 'tunai').toLowerCase())
    ? String(p.metode || 'tunai').toLowerCase()
    : 'tunai';
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id);

  const { data: pt } = await ctx.db.from('piutang').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!pt) throw new AppError(KODE.NOT_FOUND, 'Piutang tidak ditemukan.');
  if (pt.status === 'lunas' || toIntRp(pt.sisa) <= 0) throw new AppError(KODE.CONFLICT, 'Piutang ini sudah lunas.');
  if (jumlah > toIntRp(pt.sisa)) throw new AppError(KODE.VALIDATION, `Nominal pembayaran melebihi sisa piutang (Rp ${toIntRp(pt.sisa).toLocaleString('id-ID')}).`);

  const newTerbayar = toIntRp(pt.terbayar) + jumlah;
  const newSisa = Math.max(0, toIntRp(pt.sisa) - jumlah);
  const newStatus = newSisa <= 0 ? 'lunas' : 'sebagian';

  await ctx.db.from('piutang').update({ terbayar: newTerbayar, sisa: newSisa, status: newStatus }).eq('tenant_id', ctx.tenant.id).eq('id', pt.id);
  await ctx.db.from('pembayaran').insert({
    id: generateSortableId('byr'), tenant_id: ctx.tenant.id, tipe: 'piutang', ref_id: pt.id,
    jumlah, metode, tanggal: new Date().toISOString(), catatan: cleanText(p.catatan, 250), created_by: ctx.user.id
  });

  let poinDidapat = 0;
  let poinSaldo = 0;
  let levelBaru = '';

  const { data: pj } = pt.penjualan_id
    ? await ctx.db.from('penjualan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', pt.penjualan_id).maybeSingle()
    : { data: null };

  if (pj) {
    const pjBayarBaru = toIntRp(pj.bayar) + jumlah;
    await ctx.db.from('penjualan').update({ bayar: pjBayarBaru, status_bayar: newStatus === 'lunas' ? 'lunas' : 'sebagian' }).eq('tenant_id', ctx.tenant.id).eq('id', pj.id);

    if (newStatus === 'lunas' && pt.pelanggan_id) {
      const [{ data: pel }, peng] = await Promise.all([
        ctx.db.from('pelanggan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', pt.pelanggan_id).maybeSingle(),
        getPengaturanMap(ctx.db, ctx.tenant.id)
      ]);
      if (pel && pel.tipe === 'member') {
        const barangTotal = Math.max(0, toIntRp(pj.total) - toIntRp(pj.ongkir));
        const dpNonTempo = Math.max(0, toIntRp(pj.total) - toIntRp(pt.total));
        const porsiTempoBarang = Math.max(0, barangTotal - dpNonTempo);
        const basisPoin = Math.min(newTerbayar, porsiTempoBarang);
        const poinPerRp = toIntRp(peng.poin_per_rupiah, 10000);
        const levels = Array.isArray(peng.level_member) ? (peng.level_member as Array<{ nama: string; pengali: number }>) : [];
        const pengali = Number(levels.find((l) => String(l.nama).toLowerCase() === String(pel.level || '').toLowerCase())?.pengali || 1);
        if (poinPerRp > 0 && basisPoin > 0) poinDidapat = Math.floor((basisPoin / poinPerRp) * pengali);

        const newBelanja = toIntRp(pel.total_belanja) + basisPoin;
        poinSaldo = toIntRp(pel.poin) + poinDidapat;
        levelBaru = evaluateMemberLevel(newBelanja, String(pel.level || 'Reguler'), peng.level_member);
        await ctx.db.from('pelanggan').update({ poin: poinSaldo, total_belanja: newBelanja, level: levelBaru }).eq('tenant_id', ctx.tenant.id).eq('id', pel.id);
        if (poinDidapat > 0) {
          await ctx.db.from('penjualan').update({ poin_didapat: toIntRp(pj.poin_didapat) + poinDidapat }).eq('tenant_id', ctx.tenant.id).eq('id', pj.id);
          await ctx.db.from('poin_log').insert({
            id: generateSortableId('pnl'), tenant_id: ctx.tenant.id, pelanggan_id: pel.id,
            jumlah: poinDidapat, jenis: 'dapat', ref_id: pj.no_nota, saldo: poinSaldo, created_by: ctx.user.id
          });
        }
      }
    }
  }

  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'piutang_bayar', 'PIUTANG', pt.id, { jumlah, metode, sisa: newSisa });
  return { pesan: newStatus === 'lunas' ? 'Piutang lunas!' : 'Pembayaran cicilan piutang tercatat.', sisa: newSisa, status: newStatus, poin_didapat: poinDidapat, poin_saldo: poinSaldo, level_baru: levelBaru };
}

export async function handleHutangList(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const p = ctx.payload;
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const limit = Math.min(500, Math.max(1, parseInt(String(p.limit || 50), 10) || 50));

  let query = ctx.db.from('hutang').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('created_at', { ascending: false });
  if (p.supplier_id) query = query.eq('supplier_id', String(p.supplier_id));
  if (p.status && p.status !== 'semua') {
    if (p.status === 'aktif' || p.status === 'belum_lunas') query = query.neq('status', 'lunas');
    else query = query.eq('status', String(p.status));
  }

  const [{ data: rows, error }, { data: pbls }, { data: sups }] = await Promise.all([
    query,
    ctx.db.from('pembelian').select('id, no_faktur, no_faktur_supplier, tanggal').eq('tenant_id', ctx.tenant.id).eq('deleted', false),
    ctx.db.from('supplier').select('id, nama, hp').eq('tenant_id', ctx.tenant.id)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const pblMap = new Map((pbls || []).map((x) => [x.id, x]));
  const supMap = new Map((sups || []).map((x) => [x.id, x]));
  const today = todayWibYmd();
  const onlyOverdue = Boolean(p.lewat_jatuh_tempo || p.jatuh_tempo_lewat);
  const q = cleanText(p.q || p.cari, 100).toLowerCase();

  let list = (rows || []).map((r) => {
    const pb = pblMap.get(r.pembelian_id);
    const sup = supMap.get(r.supplier_id);
    const overdue = Boolean(r.status !== 'lunas' && r.jatuh_tempo && String(r.jatuh_tempo) < today);
    const tglPbl = pb ? formatWib(pb.tanggal) : formatWib(r.created_at);
    return {
      id: r.id, pembelian_id: r.pembelian_id, no_faktur: pb?.no_faktur || '-', no_faktur_supplier: pb?.no_faktur_supplier || '',
      tanggal_pembelian: tglPbl, tanggal_faktur: tglPbl,
      supplier_id: r.supplier_id, supplier_nama: sup?.nama || '-', nama_supplier: sup?.nama || '-',
      supplier_hp: sup?.hp || '', hp_supplier: sup?.hp || '',
      total: toIntRp(r.total), terbayar: toIntRp(r.terbayar), sisa: toIntRp(r.sisa),
      jatuh_tempo: r.jatuh_tempo || '', lewat_jatuh_tempo: overdue, jatuh_tempo_lewat: overdue, status: r.status
    };
  });

  if (onlyOverdue) list = list.filter((x) => x.lewat_jatuh_tempo);
  if (q) list = list.filter((x) => x.no_faktur.toLowerCase().includes(q) || x.supplier_nama.toLowerCase().includes(q) || x.no_faktur_supplier.toLowerCase().includes(q));

  const totalSisa = list.filter((x) => x.status !== 'lunas').reduce((s, x) => s + x.sisa, 0);
  return { items: list.slice((page - 1) * limit, page * limit), total: list.length, total_hutang_berjalan: totalSisa, total_sisa_hutang: totalSisa, page, limit };
}

export async function handleHutangDetail(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id, 'ID Hutang', 3, 80);
  const { data: ht } = await ctx.db.from('hutang').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!ht) throw new AppError(KODE.NOT_FOUND, 'Data hutang tidak ditemukan.');

  const [{ data: pb }, { data: sup }, { data: pays }] = await Promise.all([
    ht.pembelian_id ? ctx.db.from('pembelian').select('*').eq('tenant_id', ctx.tenant.id).eq('id', ht.pembelian_id).maybeSingle() : Promise.resolve({ data: null }),
    ht.supplier_id ? ctx.db.from('supplier').select('*').eq('tenant_id', ctx.tenant.id).eq('id', ht.supplier_id).maybeSingle() : Promise.resolve({ data: null }),
    ctx.db.from('pembayaran').select('*').eq('tenant_id', ctx.tenant.id).eq('tipe', 'hutang').eq('ref_id', ht.id).eq('deleted', false).order('tanggal', { ascending: false })
  ]);

  return {
    hutang: { ...ht, created_at: formatWib(ht.created_at) },
    pembelian: pb ? { ...pb, tanggal: formatWib(pb.tanggal) } : null,
    supplier: sup || null,
    riwayat_pembayaran: (pays || []).map((x) => ({ ...x, tanggal: formatWib(x.tanggal) }))
  };
}

export async function handleHutangBayar(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const p = ctx.payload;
  const id = requireText(p.id, 'ID Hutang', 3, 80);
  const jumlah = toIntRp(p.jumlah, 0);
  if (jumlah < 1) throw new AppError(KODE.VALIDATION, 'Nominal pembayaran minimal Rp 1.');
  const metode = ['tunai', 'transfer', 'giro'].includes(String(p.metode || 'tunai').toLowerCase()) ? String(p.metode || 'tunai').toLowerCase() : 'tunai';
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id);

  const { data: ht } = await ctx.db.from('hutang').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!ht) throw new AppError(KODE.NOT_FOUND, 'Hutang tidak ditemukan.');
  if (ht.status === 'lunas' || toIntRp(ht.sisa) <= 0) throw new AppError(KODE.CONFLICT, 'Hutang ini sudah lunas.');
  if (jumlah > toIntRp(ht.sisa)) throw new AppError(KODE.VALIDATION, `Nominal melebihi sisa hutang (Rp ${toIntRp(ht.sisa).toLocaleString('id-ID')}).`);

  const newTerbayar = toIntRp(ht.terbayar) + jumlah;
  const newSisa = Math.max(0, toIntRp(ht.sisa) - jumlah);
  const newStatus = newSisa <= 0 ? 'lunas' : 'sebagian';

  await ctx.db.from('hutang').update({ terbayar: newTerbayar, sisa: newSisa, status: newStatus }).eq('tenant_id', ctx.tenant.id).eq('id', ht.id);
  await ctx.db.from('pembayaran').insert({
    id: generateSortableId('byr'), tenant_id: ctx.tenant.id, tipe: 'hutang', ref_id: ht.id,
    jumlah, metode, tanggal: new Date().toISOString(), catatan: cleanText(p.catatan, 250), created_by: ctx.user.id
  });
  if (ht.pembelian_id) {
    const { data: pb } = await ctx.db.from('pembelian').select('bayar').eq('tenant_id', ctx.tenant.id).eq('id', ht.pembelian_id).maybeSingle();
    if (pb) {
      await ctx.db.from('pembelian').update({ bayar: toIntRp(pb.bayar) + jumlah, status_bayar: newStatus === 'lunas' ? 'lunas' : 'sebagian' }).eq('tenant_id', ctx.tenant.id).eq('id', ht.pembelian_id);
    }
  }
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'hutang_bayar', 'HUTANG', ht.id, { jumlah, metode, sisa: newSisa });
  return { pesan: newStatus === 'lunas' ? 'Hutang supplier lunas!' : 'Pembayaran cicilan hutang tercatat.', sisa: newSisa, status: newStatus };
}

// ----------------------------------------------------------------------------
// RETUR JUAL & BELI
// ----------------------------------------------------------------------------

async function applyReturEffects(ctx: TenantContext, ret: Record<string, unknown>, items: Array<Record<string, unknown>>) {
  const peng = await getPengaturanMap(ctx.db, ctx.tenant.id);
  const allowMinus = peng.stok_minus === true;
  const lok = ret.lokasi === 'gudang' ? 'gudang' : 'toko';
  const affectedParents = new Set<string>();
  const kartuRows: Array<Record<string, unknown>> = [];

  for (const it of items) {
    const qtyD = roundQty(it.qty_dasar);
    const isVar = Boolean(it.varian_id);
    const { data: target } = isVar
      ? await ctx.db.from('varian').select('*').eq('tenant_id', ctx.tenant.id).eq('id', String(it.varian_id)).maybeSingle()
      : await ctx.db.from('produk').select('*').eq('tenant_id', ctx.tenant.id).eq('id', String(it.produk_id)).maybeSingle();
    if (!target) continue;

    const cur = readStockLocation(target);
    let nt = cur.stok_toko;
    let ng = cur.stok_gudang;
    let newHpp = toIntRp(target.hpp);

    if (ret.tipe === 'jual') {
      const hppItemDasar = Number(it.faktor || 1) > 0 ? Math.round(toIntRp(it.hpp) / Number(it.faktor || 1)) : toIntRp(target.hpp);
      if (cur.stok > 0 && hppItemDasar > 0) {
        newHpp = Math.round(((cur.stok * toIntRp(target.hpp)) + (qtyD * hppItemDasar)) / (cur.stok + qtyD));
      } else if (hppItemDasar > 0) {
        newHpp = hppItemDasar;
      }
      if (lok === 'toko') nt = roundQty(nt + qtyD);
      else ng = roundQty(ng + qtyD);
    } else {
      const avail = lok === 'gudang' ? ng : nt;
      if (!allowMinus && avail < qtyD) {
        throw new AppError(KODE.STOK_KURANG, `Stok ${lok} "${it.nama}" tidak cukup untuk retur pembelian (tersedia ${avail}, retur ${qtyD}).`);
      }
      if (lok === 'toko') nt = roundQty(nt - qtyD);
      else ng = roundQty(ng - qtyD);
    }

    const ntot = roundQty(nt + ng);
    if (isVar) {
      await ctx.db.from('varian').update({ stok: ntot, stok_toko: nt, stok_gudang: ng, hpp: newHpp }).eq('tenant_id', ctx.tenant.id).eq('id', target.id);
      affectedParents.add(String(it.produk_id));
    } else {
      await ctx.db.from('produk').update({ stok: ntot, stok_toko: nt, stok_gudang: ng, hpp: newHpp }).eq('tenant_id', ctx.tenant.id).eq('id', target.id);
    }
    kartuRows.push({
      id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: it.produk_id, varian_id: it.varian_id || '',
      tipe: ret.tipe === 'jual' ? 'retur_jual' : 'retur_beli', qty: ret.tipe === 'jual' ? qtyD : -qtyD,
      saldo: ntot, hpp: newHpp, ref_id: ret.no_retur, user_id: ctx.user.id,
      keterangan: `Retur ${ret.tipe} ${ret.no_retur}: ${ret.alasan}`, lokasi: lok, saldo_toko: nt, saldo_gudang: ng, created_by: ctx.user.id
    });
  }

  await syncParentVariantStock(ctx, affectedParents);
  if (kartuRows.length > 0) await ctx.db.from('kartu_stok').insert(kartuRows);

  const totalRet = toIntRp(ret.total);
  if (ret.tipe === 'jual') {
    const { data: pj } = await ctx.db.from('penjualan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', String(ret.ref_id)).maybeSingle();
    if (pj) {
      if (ret.metode_refund === 'potong_piutang') {
        const { data: pt } = await ctx.db.from('piutang').select('*').eq('tenant_id', ctx.tenant.id).eq('penjualan_id', pj.id).eq('deleted', false).maybeSingle();
        if (!pt || toIntRp(pt.sisa) < totalRet) throw new AppError(KODE.CONFLICT, 'Sisa piutang tidak mencukupi untuk dipotong retur.');
        const newSisa = Math.max(0, toIntRp(pt.sisa) - totalRet);
        const newTot = Math.max(0, toIntRp(pt.total) - totalRet);
        const newSt = newSisa <= 0 ? 'lunas' : toIntRp(pt.terbayar) > 0 ? 'sebagian' : 'belum';
        await ctx.db.from('piutang').update({ total: newTot, sisa: newSisa, status: newSt }).eq('tenant_id', ctx.tenant.id).eq('id', pt.id);
        await ctx.db.from('penjualan').update({ status_bayar: newSt === 'lunas' ? 'lunas' : 'sebagian' }).eq('tenant_id', ctx.tenant.id).eq('id', pj.id);
      } else if (ret.metode_refund === 'deposit' && ret.pihak_id) {
        const { data: pel } = await ctx.db.from('pelanggan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', String(ret.pihak_id)).maybeSingle();
        if (pel) {
          const newDep = toIntRp(pel.saldo_deposit) + totalRet;
          await ctx.db.from('pelanggan').update({ saldo_deposit: newDep }).eq('tenant_id', ctx.tenant.id).eq('id', pel.id);
          const noDep = await nextDocNumber(ctx.db, ctx.tenant.id, 'DEP', true);
          await ctx.db.from('deposit_log').insert({
            id: generateSortableId('dpl'), tenant_id: ctx.tenant.id, no_bukti: noDep, pelanggan_id: pel.id,
            jenis: 'retur', metode: 'deposit', jumlah: totalRet, saldo: newDep, ref_id: ret.no_retur,
            catatan: `Refund retur ${ret.no_retur}`, created_by: ctx.user.id
          });
        }
      }
      if (ret.pihak_id && ret.metode_refund !== 'potong_piutang') {
        const { data: pel } = await ctx.db.from('pelanggan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', String(ret.pihak_id)).maybeSingle();
        if (pel && pel.tipe === 'member') {
          const poinPerRp = toIntRp(peng.poin_per_rupiah, 10000);
          const potongPoin = poinPerRp > 0 ? Math.min(toIntRp(pel.poin), Math.floor(totalRet / poinPerRp)) : 0;
          const newPoin = Math.max(0, toIntRp(pel.poin) - potongPoin);
          const newBelanja = Math.max(0, toIntRp(pel.total_belanja) - totalRet);
          await ctx.db.from('pelanggan').update({ poin: newPoin, total_belanja: newBelanja }).eq('tenant_id', ctx.tenant.id).eq('id', pel.id);
          if (potongPoin > 0) {
            await ctx.db.from('poin_log').insert({
              id: generateSortableId('pnl'), tenant_id: ctx.tenant.id, pelanggan_id: pel.id,
              jumlah: -potongPoin, jenis: 'retur', ref_id: ret.no_retur, saldo: newPoin, created_by: ctx.user.id
            });
          }
        }
      }
      if (pj.pengiriman === 'dikirim') {
        const { data: allRets } = await ctx.db.from('retur').select('total').eq('tenant_id', ctx.tenant.id).eq('tipe', 'jual').eq('ref_id', pj.id).eq('status', 'disetujui').eq('deleted', false);
        const totRetAll = (allRets || []).reduce((s, x) => s + toIntRp(x.total), 0) + totalRet;
        if (totRetAll >= toIntRp(pj.total)) {
          await ctx.db.from('penjualan').update({ status_antar: 'diretur' }).eq('tenant_id', ctx.tenant.id).eq('id', pj.id);
        }
      }
    }
  } else if (ret.metode_refund === 'potong_hutang') {
    const { data: ht } = await ctx.db.from('hutang').select('*').eq('tenant_id', ctx.tenant.id).eq('pembelian_id', String(ret.ref_id)).eq('deleted', false).maybeSingle();
    if (!ht || toIntRp(ht.sisa) < totalRet) throw new AppError(KODE.CONFLICT, 'Sisa hutang tidak mencukupi untuk dipotong retur.');
    const newSisa = Math.max(0, toIntRp(ht.sisa) - totalRet);
    const newTot = Math.max(0, toIntRp(ht.total) - totalRet);
    const newSt = newSisa <= 0 ? 'lunas' : toIntRp(ht.terbayar) > 0 ? 'sebagian' : 'belum';
    await ctx.db.from('hutang').update({ total: newTot, sisa: newSisa, status: newSt }).eq('tenant_id', ctx.tenant.id).eq('id', ht.id);
    await ctx.db.from('pembelian').update({ status_bayar: newSt === 'lunas' ? 'lunas' : 'sebagian' }).eq('tenant_id', ctx.tenant.id).eq('id', String(ret.ref_id));
  }
}

export async function handleReturList(ctx: TenantContext) {
  const p = ctx.payload;
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const limit = Math.min(500, Math.max(1, parseInt(String(p.limit || 50), 10) || 50));

  let query = ctx.db.from('retur').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('tanggal', { ascending: false });
  if (ctx.user.role === 'kasir') query = query.eq('tipe', 'jual');
  else if (p.tipe === 'jual' || p.tipe === 'beli') query = query.eq('tipe', String(p.tipe));
  if (p.status) query = query.eq('status', String(p.status));

  const [{ data: rows, error }, { data: pjls }, { data: pbls }, { data: pels }, { data: sups }, { data: users }] = await Promise.all([
    query,
    ctx.db.from('penjualan').select('id, no_nota').eq('tenant_id', ctx.tenant.id),
    ctx.db.from('pembelian').select('id, no_faktur').eq('tenant_id', ctx.tenant.id),
    ctx.db.from('pelanggan').select('id, nama').eq('tenant_id', ctx.tenant.id),
    ctx.db.from('supplier').select('id, nama').eq('tenant_id', ctx.tenant.id),
    ctx.db.from('users').select('id, nama').eq('tenant_id', ctx.tenant.id)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const pjlMap = new Map((pjls || []).map((x) => [x.id, x.no_nota]));
  const pblMap = new Map((pbls || []).map((x) => [x.id, x.no_faktur]));
  const pelMap = new Map((pels || []).map((x) => [x.id, x.nama]));
  const supMap = new Map((sups || []).map((x) => [x.id, x.nama]));
  const uMap = new Map((users || []).map((x) => [x.id, x.nama]));
  const q = cleanText(p.q || p.cari, 100).toLowerCase();

  let list = (rows || []).map((r) => {
    const noRef = r.tipe === 'jual' ? (pjlMap.get(r.ref_id) || '-') : (pblMap.get(r.ref_id) || '-');
    const pihakNama = r.tipe === 'jual' ? (pelMap.get(r.pihak_id) || 'Umum') : (supMap.get(r.pihak_id) || '-');
    const tgl = formatWib(r.tanggal);
    return {
      id: r.id, no_retur: r.no_retur, tipe: r.tipe, ref_id: r.ref_id,
      no_referensi_asal: noRef, no_transaksi_asal: noRef,
      pihak_id: r.pihak_id, pihak_nama: pihakNama, nama_pihak: pihakNama,
      tanggal: tgl, dibuat_at: tgl, nama_pembuat: uMap.get(r.created_by) || '-',
      total: toIntRp(r.total), metode_refund: r.metode_refund, lokasi: r.lokasi || 'toko',
      alasan: r.alasan, status: r.status, disetujui_oleh: r.disetujui_oleh || '',
      disetujui_at: r.disetujui_at ? formatWib(r.disetujui_at) : ''
    };
  });
  if (q) list = list.filter((x) => x.no_retur.toLowerCase().includes(q) || x.no_referensi_asal.toLowerCase().includes(q) || x.pihak_nama.toLowerCase().includes(q));
  return { items: list.slice((page - 1) * limit, page * limit), total: list.length, page, limit };
}

export async function handleReturDetail(ctx: TenantContext) {
  const id = requireText(ctx.payload.id, 'ID Retur', 3, 80);
  const { data: ret } = await ctx.db.from('retur').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!ret) throw new AppError(KODE.NOT_FOUND, 'Dokumen retur tidak ditemukan.');
  if (ctx.user.role === 'kasir' && ret.tipe === 'beli') throw new AppError(KODE.FORBIDDEN, 'Kasir tidak memiliki akses ke retur pembelian.');

  const [{ data: items }, { data: pihak }, { data: asal }] = await Promise.all([
    ctx.db.from('retur_item').select('*').eq('tenant_id', ctx.tenant.id).eq('retur_id', ret.id).eq('deleted', false),
    ret.pihak_id
      ? ctx.db.from(ret.tipe === 'jual' ? 'pelanggan' : 'supplier').select('*').eq('tenant_id', ctx.tenant.id).eq('id', ret.pihak_id).maybeSingle()
      : Promise.resolve({ data: null }),
    ctx.db.from(ret.tipe === 'jual' ? 'penjualan' : 'pembelian').select('*').eq('tenant_id', ctx.tenant.id).eq('id', ret.ref_id).maybeSingle()
  ]);

  const cleanItems = (items || []).map((it) => {
    const c: Record<string, unknown> = { ...it };
    if (ctx.user.role === 'kasir') delete c.hpp;
    return c;
  });

  return {
    retur: { ...ret, tanggal: formatWib(ret.tanggal), disetujui_at: ret.disetujui_at ? formatWib(ret.disetujui_at) : '' },
    items: cleanItems,
    pihak: pihak || null,
    transaksi_asal: asal ? { ...asal, tanggal: formatWib(asal.tanggal) } : null
  };
}

export async function handleReturCreate(ctx: TenantContext) {
  const p = ctx.payload;
  const tipe = p.tipe === 'beli' ? 'beli' : p.tipe === 'jual' ? 'jual' : '';
  if (!tipe) throw new AppError(KODE.VALIDATION, 'Tipe retur harus jual atau beli.');
  if (tipe === 'beli' && ctx.user.role === 'kasir') throw new AppError(KODE.FORBIDDEN, 'Kasir tidak diizinkan membuat retur pembelian.');
  const refId = requireText(p.ref_id, 'ID Transaksi Asal', 3, 80);
  const alasan = requireText(p.alasan, 'Alasan Retur', 2, 300);
  const rawItems = p.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) throw new AppError(KODE.VALIDATION, 'Minimal 1 barang untuk diretur.');

  let metodeRefund = cleanText(p.metode_refund || 'kas', 30).toLowerCase();
  if (metodeRefund === 'tunai') metodeRefund = 'kas';
  const allowedMethods = tipe === 'jual' ? ['kas', 'transfer', 'potong_piutang', 'deposit'] : ['kas', 'transfer', 'potong_hutang'];
  if (!allowedMethods.includes(metodeRefund)) throw new AppError(KODE.VALIDATION, `Metode refund "${metodeRefund}" tidak valid.`);

  await assertPeriodNotLocked(ctx.db, ctx.tenant.id);

  let pihakId = '';
  let origItems: Array<Record<string, unknown>> = [];
  if (tipe === 'jual') {
    const { data: pj } = await ctx.db.from('penjualan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', refId).eq('deleted', false).maybeSingle();
    if (!pj) throw new AppError(KODE.NOT_FOUND, 'Transaksi penjualan tidak ditemukan.');
    if (pj.status !== 'final') throw new AppError(KODE.CONFLICT, 'Hanya nota final yang bisa diretur.');
    pihakId = pj.pelanggan_id || '';
    const { data: pji } = await ctx.db.from('penjualan_item').select('*').eq('tenant_id', ctx.tenant.id).eq('penjualan_id', pj.id).eq('deleted', false);
    origItems = pji || [];
  } else {
    const { data: pb } = await ctx.db.from('pembelian').select('*').eq('tenant_id', ctx.tenant.id).eq('id', refId).eq('deleted', false).maybeSingle();
    if (!pb) throw new AppError(KODE.NOT_FOUND, 'Transaksi pembelian tidak ditemukan.');
    if (pb.status === 'batal') throw new AppError(KODE.CONFLICT, 'Faktur pembelian batal tidak bisa diretur.');
    pihakId = pb.supplier_id || '';
    const { data: pbi } = await ctx.db.from('pembelian_item').select('*').eq('tenant_id', ctx.tenant.id).eq('pembelian_id', pb.id).eq('deleted', false);
    origItems = pbi || [];
  }

  let totalRet = 0;
  const retItems: Array<Record<string, unknown>> = [];
  for (const it of rawItems as Array<Record<string, unknown>>) {
    const qty = roundQty(it.qty);
    if (qty <= 0) throw new AppError(KODE.VALIDATION, 'Qty retur harus > 0.');
    const orig = origItems.find((o) => (it.ref_item_id && o.id === it.ref_item_id) || (o.produk_id === it.produk_id && String(o.varian_id || '') === String(it.varian_id || '')));
    const faktor = Math.max(0.001, roundQty(orig?.faktor || it.faktor || 1));
    const hargaUnit = orig
      ? (Number(orig.qty) > 0 ? Math.round(toIntRp(orig.subtotal) / Number(orig.qty)) : toIntRp(orig.harga ?? orig.harga_beli))
      : Math.max(0, toIntRp(it.harga, 0));
    const sub = Math.round(hargaUnit * qty);
    totalRet += sub;
    retItems.push({
      ref_item_id: orig ? String(orig.id) : cleanText(it.ref_item_id, 80),
      produk_id: cleanText(orig?.produk_id || it.produk_id, 80),
      varian_id: cleanText(orig?.varian_id || it.varian_id, 80),
      nama: cleanText(orig?.nama || it.nama || it.nama_produk || 'Barang', 200),
      satuan: cleanText(orig?.satuan || it.satuan || 'PCS', 30),
      faktor,
      qty,
      qty_dasar: roundQty(qty * faktor),
      harga: hargaUnit,
      hpp: toIntRp(orig?.hpp ?? orig?.harga_beli ?? it.hpp, 0),
      subtotal: sub
    });
  }

  const autoApprove = ctx.user.role === 'owner' || ctx.user.role === 'admin';
  const noRetur = await nextDocNumber(ctx.db, ctx.tenant.id, 'RT', true);
  const retId = generateSortableId('rtr');
  const nowIso = new Date().toISOString();
  const lokasi = p.lokasi === 'gudang' ? 'gudang' : 'toko';

  const retRow = {
    id: retId, tenant_id: ctx.tenant.id, no_retur: noRetur, tipe, ref_id: refId, pihak_id: pihakId,
    tanggal: nowIso, total: totalRet, metode_refund: metodeRefund, alasan, lokasi,
    status: autoApprove ? 'disetujui' : 'diajukan',
    disetujui_oleh: autoApprove ? ctx.user.id : '', disetujui_at: autoApprove ? nowIso : null, created_by: ctx.user.id
  };

  if (autoApprove) await applyReturEffects(ctx, retRow, retItems);

  const { error } = await ctx.db.from('retur').insert(retRow);
  if (error) throw new AppError(KODE.SERVER, error.message);
  await ctx.db.from('retur_item').insert(retItems.map((it) => ({ id: generateSortableId('rti'), tenant_id: ctx.tenant.id, retur_id: retId, ...it, created_by: ctx.user.id })));
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'retur_create', 'RETUR', noRetur, { tipe, total: totalRet, status: retRow.status });

  return { pesan: autoApprove ? `Retur ${noRetur} disetujui & stok diperbarui.` : `Pengajuan retur ${noRetur} menunggu persetujuan.`, no_retur: noRetur, status: retRow.status };
}

export async function handleReturApprove(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id, 'ID Retur', 3, 80);
  const { data: ret } = await ctx.db.from('retur').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!ret) throw new AppError(KODE.NOT_FOUND, 'Dokumen retur tidak ditemukan.');
  if (ret.status !== 'diajukan') throw new AppError(KODE.CONFLICT, 'Retur sudah diproses sebelumnya.');
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id);
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id, ret.tanggal);

  const { data: items } = await ctx.db.from('retur_item').select('*').eq('tenant_id', ctx.tenant.id).eq('retur_id', ret.id).eq('deleted', false);
  await applyReturEffects(ctx, ret, items || []);
  await ctx.db.from('retur').update({ status: 'disetujui', disetujui_oleh: ctx.user.id, disetujui_at: new Date().toISOString() }).eq('tenant_id', ctx.tenant.id).eq('id', id);
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'retur_approve', 'RETUR', ret.no_retur, {});
  return { pesan: `Retur ${ret.no_retur} berhasil disetujui.`, no_retur: ret.no_retur };
}

export async function handleReturReject(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id, 'ID Retur', 3, 80);
  const alasanTolak = cleanText(ctx.payload.alasan_tolak, 300);
  const { data: ret } = await ctx.db.from('retur').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!ret) throw new AppError(KODE.NOT_FOUND, 'Dokumen retur tidak ditemukan.');
  if (ret.status !== 'diajukan') throw new AppError(KODE.CONFLICT, 'Retur sudah diproses sebelumnya.');

  const alasanBaru = alasanTolak ? `${ret.alasan} [Ditolak: ${alasanTolak}]` : ret.alasan;
  await ctx.db.from('retur').update({ status: 'ditolak', alasan: alasanBaru, disetujui_oleh: ctx.user.id, disetujui_at: new Date().toISOString() }).eq('tenant_id', ctx.tenant.id).eq('id', id);
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'retur_reject', 'RETUR', ret.no_retur, { alasan_tolak: alasanTolak });
  return { pesan: `Retur ${ret.no_retur} ditolak.`, no_retur: ret.no_retur };
}

// ----------------------------------------------------------------------------
// DEPOSIT, HADIAH, & LOYALTI POIN MEMBER
// ----------------------------------------------------------------------------

export async function handleDepositTambah(ctx: TenantContext) {
  const p = ctx.payload;
  const pelId = requireText(p.pelanggan_id, 'Pelanggan', 3, 80);
  const jumlah = toIntRp(p.jumlah, 0);
  if (jumlah < 1) throw new AppError(KODE.VALIDATION, 'Nominal deposit minimal Rp 1.');
  const metode = ['tunai', 'transfer', 'qris'].includes(String(p.metode || 'tunai').toLowerCase()) ? String(p.metode || 'tunai').toLowerCase() : 'tunai';
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id);

  const { data: pel } = await ctx.db.from('pelanggan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', pelId).eq('deleted', false).maybeSingle();
  if (!pel) throw new AppError(KODE.NOT_FOUND, 'Pelanggan tidak ditemukan.');

  const newSaldo = toIntRp(pel.saldo_deposit) + jumlah;
  const noBukti = await nextDocNumber(ctx.db, ctx.tenant.id, 'DEP', true);
  const logId = generateSortableId('dpl');
  const { data: pelUpd } = await ctx.db.from('pelanggan').update({ saldo_deposit: newSaldo }).eq('tenant_id', ctx.tenant.id).eq('id', pel.id).select('*').single();
  const { data: log } = await ctx.db.from('deposit_log').insert({
    id: logId, tenant_id: ctx.tenant.id, no_bukti: noBukti, pelanggan_id: pel.id,
    jenis: 'masuk', metode, jumlah, saldo: newSaldo, ref_id: '', catatan: cleanText(p.catatan, 250), created_by: ctx.user.id
  }).select('*').single();
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'deposit_tambah', 'DEPOSIT', noBukti, { pelanggan_id: pel.id, jumlah });
  return { pesan: `Deposit ${noBukti} berhasil ditambahkan.`, no_bukti: noBukti, saldo_deposit: newSaldo, pelanggan: pelUpd || pel, log: log ? { ...log, created_at: formatWib(log.created_at) } : null };
}

export async function handleDepositTarik(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const p = ctx.payload;
  const pelId = requireText(p.pelanggan_id, 'Pelanggan', 3, 80);
  const jumlah = toIntRp(p.jumlah, 0);
  if (jumlah < 1) throw new AppError(KODE.VALIDATION, 'Nominal penarikan minimal Rp 1.');
  const metode = ['tunai', 'transfer'].includes(String(p.metode || 'tunai').toLowerCase()) ? String(p.metode || 'tunai').toLowerCase() : 'tunai';
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id);

  const { data: pel } = await ctx.db.from('pelanggan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', pelId).eq('deleted', false).maybeSingle();
  if (!pel) throw new AppError(KODE.NOT_FOUND, 'Pelanggan tidak ditemukan.');
  if (jumlah > toIntRp(pel.saldo_deposit)) throw new AppError(KODE.VALIDATION, 'Nominal penarikan melebihi saldo deposit.');

  const newSaldo = Math.max(0, toIntRp(pel.saldo_deposit) - jumlah);
  const noBukti = await nextDocNumber(ctx.db, ctx.tenant.id, 'DEP', true);
  const { data: pelUpd } = await ctx.db.from('pelanggan').update({ saldo_deposit: newSaldo }).eq('tenant_id', ctx.tenant.id).eq('id', pel.id).select('*').single();
  const { data: log } = await ctx.db.from('deposit_log').insert({
    id: generateSortableId('dpl'), tenant_id: ctx.tenant.id, no_bukti: noBukti, pelanggan_id: pel.id,
    jenis: 'tarik', metode, jumlah: -jumlah, saldo: newSaldo, ref_id: '', catatan: cleanText(p.catatan, 250), created_by: ctx.user.id
  }).select('*').single();
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'deposit_tarik', 'DEPOSIT', noBukti, { pelanggan_id: pel.id, jumlah });
  return { pesan: `Penarikan deposit ${noBukti} berhasil.`, no_bukti: noBukti, saldo_deposit: newSaldo, pelanggan: pelUpd || pel, log: log ? { ...log, created_at: formatWib(log.created_at) } : null };
}

export async function handleDepositRiwayat(ctx: TenantContext) {
  const limit = Math.min(200, Math.max(1, parseInt(String(ctx.payload.limit || 50), 10) || 50));
  let query = ctx.db.from('deposit_log').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('created_at', { ascending: false }).limit(limit);
  if (ctx.payload.pelanggan_id) query = query.eq('pelanggan_id', String(ctx.payload.pelanggan_id));

  const [{ data: rows, error }, { data: pels }] = await Promise.all([
    query,
    ctx.db.from('pelanggan').select('id, nama').eq('tenant_id', ctx.tenant.id)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);
  const pelMap = new Map((pels || []).map((x) => [x.id, x.nama]));
  const items = (rows || []).map((r) => ({ ...r, created_at: formatWib(r.created_at), pelanggan_nama: pelMap.get(r.pelanggan_id) || '-' }));
  return { items, total: items.length };
}

export async function handleHadiahList(ctx: TenantContext) {
  let query = ctx.db.from('hadiah').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('poin_dibutuhkan', { ascending: true });
  if (ctx.payload.aktif_saja !== false) query = query.eq('aktif', true);
  const { data, error } = await query;
  if (error) throw new AppError(KODE.SERVER, error.message);
  const q = cleanText(ctx.payload.cari || ctx.payload.q, 100).toLowerCase();
  const items = (data || []).filter((h) => !q || String(h.nama || '').toLowerCase().includes(q) || String(h.deskripsi || '').toLowerCase().includes(q));
  return { items, total: items.length };
}

export async function handleHadiahCreate(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const p = ctx.payload;
  const nama = requireText(p.nama, 'Nama Hadiah', 2, 100);
  const poin = Math.max(1, toIntRp(p.poin_dibutuhkan, 0));
  const stok = Math.max(0, toIntRp(p.stok, 0));
  const { data, error } = await ctx.db.from('hadiah').insert({
    id: generateSortableId('hdh'), tenant_id: ctx.tenant.id, nama, deskripsi: cleanText(p.deskripsi, 300),
    poin_dibutuhkan: poin, stok, aktif: p.aktif !== false, created_by: ctx.user.id
  }).select('*').single();
  if (error || !data) throw new AppError(KODE.SERVER, error?.message || 'Gagal menambah hadiah.');
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'hadiah_create', 'LOYALTI', data.id, { nama, poin });
  return { pesan: `Hadiah "${nama}" berhasil ditambahkan.`, hadiah: data };
}

export async function handleHadiahUpdate(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const p = ctx.payload;
  const id = requireText(p.id, 'ID Hadiah', 3, 80);
  const { data: old } = await ctx.db.from('hadiah').select('id').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!old) throw new AppError(KODE.NOT_FOUND, 'Hadiah tidak ditemukan.');
  const patch: Record<string, unknown> = {};
  if (p.nama !== undefined) patch.nama = requireText(p.nama, 'Nama Hadiah', 2, 100);
  if (p.deskripsi !== undefined) patch.deskripsi = cleanText(p.deskripsi, 300);
  if (p.poin_dibutuhkan !== undefined) patch.poin_dibutuhkan = Math.max(1, toIntRp(p.poin_dibutuhkan, 1));
  if (p.stok !== undefined) patch.stok = Math.max(0, toIntRp(p.stok, 0));
  if (p.aktif !== undefined) patch.aktif = Boolean(p.aktif);
  await ctx.db.from('hadiah').update(patch).eq('tenant_id', ctx.tenant.id).eq('id', id);
  return { pesan: 'Hadiah berhasil diperbarui.', id };
}

export async function handleHadiahDelete(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id, 'ID Hadiah', 3, 80);
  const { data: old } = await ctx.db.from('hadiah').select('id').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!old) throw new AppError(KODE.NOT_FOUND, 'Hadiah tidak ditemukan.');
  await ctx.db.from('hadiah').update({ deleted: true, aktif: false }).eq('tenant_id', ctx.tenant.id).eq('id', id);
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'hadiah_delete', 'LOYALTI', id, {});
  return { pesan: 'Hadiah berhasil dihapus.', id };
}

export async function handleMemberTukarPoin(ctx: TenantContext) {
  const p = ctx.payload;
  const pelId = requireText(p.pelanggan_id, 'Member', 3, 80);
  const hdhId = requireText(p.hadiah_id, 'Hadiah', 3, 80);
  const qty = Math.max(1, toIntRp(p.qty, 1));

  const [{ data: pel }, { data: hdh }] = await Promise.all([
    ctx.db.from('pelanggan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', pelId).eq('deleted', false).maybeSingle(),
    ctx.db.from('hadiah').select('*').eq('tenant_id', ctx.tenant.id).eq('id', hdhId).eq('deleted', false).maybeSingle()
  ]);
  if (!pel) throw new AppError(KODE.NOT_FOUND, 'Pelanggan tidak ditemukan.');
  if (pel.tipe !== 'member' || !pel.aktif) throw new AppError(KODE.VALIDATION, 'Hanya Member aktif yang dapat menukar poin.');
  if (!hdh || !hdh.aktif) throw new AppError(KODE.NOT_FOUND, 'Hadiah tidak ditemukan atau nonaktif.');
  if (toIntRp(hdh.stok) < qty) throw new AppError(KODE.CONFLICT, 'Stok hadiah tidak mencukupi.');

  const totalPoin = toIntRp(hdh.poin_dibutuhkan) * qty;
  if (toIntRp(pel.poin) < totalPoin) throw new AppError(KODE.VALIDATION, 'Poin member tidak mencukupi.');

  const sisaPoin = toIntRp(pel.poin) - totalPoin;
  const sisaStok = toIntRp(hdh.stok) - qty;
  const noTukar = await nextDocNumber(ctx.db, ctx.tenant.id, 'TK', true);
  const tkrId = generateSortableId('tkr');
  const catatan = cleanText(p.catatan, 250);

  await Promise.all([
    ctx.db.from('pelanggan').update({ poin: sisaPoin }).eq('tenant_id', ctx.tenant.id).eq('id', pel.id),
    ctx.db.from('hadiah').update({ stok: sisaStok }).eq('tenant_id', ctx.tenant.id).eq('id', hdh.id),
    ctx.db.from('penukaran_hadiah').insert({ id: tkrId, tenant_id: ctx.tenant.id, no_tukar: noTukar, pelanggan_id: pel.id, hadiah_id: hdh.id, qty, poin: totalPoin, catatan, created_by: ctx.user.id }),
    ctx.db.from('poin_log').insert({ id: generateSortableId('pnl'), tenant_id: ctx.tenant.id, pelanggan_id: pel.id, jumlah: -totalPoin, jenis: 'tukar', ref_id: noTukar, saldo: sisaPoin, created_by: ctx.user.id })
  ]);
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'member_tukar_poin', 'LOYALTI', noTukar, { pelanggan_id: pel.id, hadiah_id: hdh.id, qty, totalPoin });

  return {
    pesan: `Penukaran ${noTukar} berhasil!`, id: tkrId, no_tukar: noTukar, tanggal: formatWib(),
    pelanggan_id: pel.id, pelanggan_nama: pel.nama, pelanggan_kode: pel.kode || '', pelanggan_hp: pel.hp || '', pelanggan_level: pel.level || 'Reguler',
    hadiah_id: hdh.id, hadiah_nama: hdh.nama, qty, poin_ditukar: totalPoin, sisa_poin: sisaPoin, sisa_stok: sisaStok, catatan, petugas_nama: ctx.user.nama
  };
}

export async function handleMemberRiwayatPoin(ctx: TenantContext) {
  const p = ctx.payload;
  if (!p.pelanggan_id && !p.jenis) throw new AppError(KODE.VALIDATION, 'Filter pelanggan_id atau jenis wajib diisi.');
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(String(p.limit || 50), 10) || 50));

  let query = ctx.db.from('poin_log').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('created_at', { ascending: false });
  if (p.pelanggan_id) query = query.eq('pelanggan_id', String(p.pelanggan_id));
  if (p.jenis) query = query.eq('jenis', String(p.jenis));
  const [{ data: rows, error }, { data: pels }] = await Promise.all([
    query,
    p.pelanggan_id ? Promise.resolve({ data: [] }) : ctx.db.from('pelanggan').select('id, nama').eq('tenant_id', ctx.tenant.id)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);
  const pelMap = new Map((pels || []).map((x) => [x.id, x.nama]));
  const list = (rows || []).map((r) => ({
    ...r, created_at: formatWib(r.created_at),
    ...(p.pelanggan_id ? {} : { nama_pelanggan: pelMap.get(r.pelanggan_id) || '-' })
  }));
  return { items: list.slice((page - 1) * limit, page * limit), total: list.length, page, limit };
}

export async function handleMemberRiwayatTukar(ctx: TenantContext) {
  const p = ctx.payload;
  const limit = Math.min(200, Math.max(1, parseInt(String(p.limit || 100), 10) || 100));
  let query = ctx.db.from('penukaran_hadiah').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('created_at', { ascending: false });
  if (p.pelanggan_id) query = query.eq('pelanggan_id', String(p.pelanggan_id));

  const [{ data: rows, error }, { data: pels }, { data: hdhs }, { data: users }] = await Promise.all([
    query,
    ctx.db.from('pelanggan').select('id, kode, nama, hp, level, poin').eq('tenant_id', ctx.tenant.id),
    ctx.db.from('hadiah').select('id, nama').eq('tenant_id', ctx.tenant.id),
    ctx.db.from('users').select('id, nama').eq('tenant_id', ctx.tenant.id)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const pelMap = new Map((pels || []).map((x) => [x.id, x]));
  const hdhMap = new Map((hdhs || []).map((x) => [x.id, x.nama]));
  const uMap = new Map((users || []).map((x) => [x.id, x.nama]));
  const q = cleanText(p.q || p.cari, 100).toLowerCase();

  let list = (rows || []).map((r) => {
    const pel = pelMap.get(r.pelanggan_id);
    return {
      id: r.id, no_tukar: r.no_tukar, tanggal: formatWib(r.created_at),
      pelanggan_id: r.pelanggan_id, pelanggan_nama: pel?.nama || '-', pelanggan_kode: pel?.kode || '',
      pelanggan_hp: pel?.hp || '', pelanggan_level: pel?.level || 'Reguler',
      hadiah_id: r.hadiah_id, hadiah_nama: hdhMap.get(r.hadiah_id) || '-',
      qty: r.qty, poin_ditukar: toIntRp(r.poin), sisa_poin: toIntRp(pel?.poin),
      catatan: r.catatan, petugas_nama: uMap.get(r.created_by) || '-'
    };
  });
  if (q) list = list.filter((x) => x.no_tukar.toLowerCase().includes(q) || x.pelanggan_nama.toLowerCase().includes(q) || x.hadiah_nama.toLowerCase().includes(q));
  return { items: list.slice(0, limit), total: list.length };
}

export async function handleMemberBatalTukar(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id, 'ID Penukaran', 3, 80);
  const { data: tkr } = await ctx.db.from('penukaran_hadiah').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!tkr) throw new AppError(KODE.NOT_FOUND, 'Data penukaran hadiah tidak ditemukan.');

  const [{ data: pel }, { data: hdh }] = await Promise.all([
    ctx.db.from('pelanggan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', tkr.pelanggan_id).maybeSingle(),
    ctx.db.from('hadiah').select('*').eq('tenant_id', ctx.tenant.id).eq('id', tkr.hadiah_id).maybeSingle()
  ]);

  const poinKembali = toIntRp(tkr.poin);
  const sisaPoin = pel ? toIntRp(pel.poin) + poinKembali : poinKembali;
  const sisaStok = hdh ? toIntRp(hdh.stok) + toIntRp(tkr.qty) : toIntRp(tkr.qty);

  await ctx.db.from('penukaran_hadiah').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('id', id);
  if (pel) await ctx.db.from('pelanggan').update({ poin: sisaPoin }).eq('tenant_id', ctx.tenant.id).eq('id', pel.id);
  if (hdh) await ctx.db.from('hadiah').update({ stok: sisaStok }).eq('tenant_id', ctx.tenant.id).eq('id', hdh.id);
  await ctx.db.from('poin_log').insert({
    id: generateSortableId('pnl'), tenant_id: ctx.tenant.id, pelanggan_id: tkr.pelanggan_id,
    jumlah: poinKembali, jenis: 'koreksi', ref_id: `BATAL-${tkr.no_tukar}`, saldo: sisaPoin, created_by: ctx.user.id
  });
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'member_batal_tukar', 'LOYALTI', tkr.no_tukar, { alasan: cleanText(ctx.payload.alasan, 250) });
  return { pesan: `Penukaran ${tkr.no_tukar} dibatalkan & poin dikembalikan.`, poin_kembali: poinKembali, sisa_poin: sisaPoin, sisa_stok: sisaStok };
}

export async function handleMemberKoreksiPoin(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const pelId = requireText(ctx.payload.pelanggan_id, 'Member', 3, 80);
  const jumlah = toIntRp(ctx.payload.jumlah, 0);
  const alasan = requireText(ctx.payload.alasan, 'Alasan Koreksi', 3, 200);
  if (jumlah === 0) throw new AppError(KODE.VALIDATION, 'Jumlah koreksi poin tidak boleh 0.');

  const { data: pel } = await ctx.db.from('pelanggan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', pelId).eq('deleted', false).maybeSingle();
  if (!pel) throw new AppError(KODE.NOT_FOUND, 'Pelanggan tidak ditemukan.');
  if (pel.tipe !== 'member' || !pel.aktif) throw new AppError(KODE.VALIDATION, 'Hanya member aktif yang dapat dikoreksi poinnya.');

  const poinLama = toIntRp(pel.poin);
  const sisaPoin = poinLama + jumlah;
  if (sisaPoin < 0) throw new AppError(KODE.VALIDATION, 'Saldo poin tidak boleh menjadi negatif.');

  await ctx.db.from('pelanggan').update({ poin: sisaPoin }).eq('tenant_id', ctx.tenant.id).eq('id', pel.id);
  await ctx.db.from('poin_log').insert({
    id: generateSortableId('pnl'), tenant_id: ctx.tenant.id, pelanggan_id: pel.id,
    jumlah, jenis: 'koreksi', ref_id: alasan.slice(0, 60), saldo: sisaPoin, created_by: ctx.user.id
  });
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'member_koreksi_poin', 'LOYALTI', pel.id, { jumlah, alasan });
  return { pesan: 'Koreksi poin member berhasil disimpan.', pelanggan_id: pel.id, poin_lama: poinLama, jumlah, sisa_poin: sisaPoin };
}

// ----------------------------------------------------------------------------
// BIAYA OPERASIONAL
// ----------------------------------------------------------------------------

export async function handleBiayaList(ctx: TenantContext) {
  const p = ctx.payload;
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const limit = Math.min(500, Math.max(1, parseInt(String(p.limit || 50), 10) || 50));
  const rentang = resolveDateRange(p, 30);

  let query = ctx.db
    .from('biaya')
    .select('*')
    .eq('tenant_id', ctx.tenant.id)
    .eq('deleted', false)
    .eq('status', 'aktif')
    .gte('tanggal', wibDayRangeIso(rentang.dari).startIso)
    .lte('tanggal', wibDayRangeIso(rentang.sampai).endIso)
    .order('tanggal', { ascending: false });

  if (ctx.user.role === 'kasir') {
    query = query.eq('sumber_dana', 'kas_kasir').eq('user_id', ctx.user.id);
  } else if (p.sumber_dana) {
    query = query.eq('sumber_dana', String(p.sumber_dana));
  }
  if (p.kategori) query = query.eq('kategori', String(p.kategori));

  const [{ data: rows, error }, { data: gajiSlips }] = await Promise.all([
    query,
    ctx.user.role === 'owner'
      ? Promise.resolve({ data: [] })
      : ctx.db.from('penggajian_pegawai').select('biaya_id').eq('tenant_id', ctx.tenant.id).eq('deleted', false)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const gajiBiayaSet = new Set((gajiSlips || []).map((g) => g.biaya_id).filter(Boolean));
  const q = cleanText(p.q, 100).toLowerCase();

  let list = (rows || [])
    .filter((b) => {
      if (ctx.user.role !== 'owner') {
        if (gajiBiayaSet.has(b.id) || String(b.kategori || '').toLowerCase().startsWith('gaji')) return false;
      }
      if (!q) return true;
      return (
        String(b.no_transaksi || '').toLowerCase().includes(q) ||
        String(b.kategori || '').toLowerCase().includes(q) ||
        String(b.keterangan || '').toLowerCase().includes(q)
      );
    })
    .map((b) => ({ ...b, tanggal: formatWib(b.tanggal), created_at: formatWib(b.created_at) }));

  const totalNominal = list.reduce((s, b) => s + toIntRp(b.nominal), 0);
  const katAgg = new Map<string, number>();
  for (const b of list) katAgg.set(b.kategori, (katAgg.get(b.kategori) || 0) + toIntRp(b.nominal));
  const analisisKategori = Array.from(katAgg.entries())
    .map(([kategori, nominal]) => ({ kategori, nominal, persen: totalNominal > 0 ? Math.round((nominal / totalNominal) * 1000) / 10 : 0 }))
    .sort((a, b) => b.nominal - a.nominal);

  return {
    rentang,
    ringkasan: {
      total_nominal: totalNominal,
      total_transaksi: list.length,
      total_kas_kasir: list.filter((b) => b.sumber_dana === 'kas_kasir').reduce((s, b) => s + toIntRp(b.nominal), 0),
      total_kas_toko: list.filter((b) => b.sumber_dana === 'kas_toko').reduce((s, b) => s + toIntRp(b.nominal), 0),
      total_bank: list.filter((b) => b.sumber_dana === 'bank').reduce((s, b) => s + toIntRp(b.nominal), 0),
      analisis_kategori: analisisKategori
    },
    items: list.slice((page - 1) * limit, page * limit),
    total: list.length,
    page,
    limit
  };
}

export async function handleBiayaCreate(ctx: TenantContext) {
  const p = ctx.payload;
  const kategori = requireText(p.kategori, 'Kategori Biaya', 2, 100);
  const nominal = toIntRp(p.nominal, 0);
  if (nominal < 100) throw new AppError(KODE.VALIDATION, 'Nominal biaya minimal Rp 100.');
  const keterangan = requireText(p.keterangan, 'Keterangan Biaya', 2, 500);
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id);

  let sumberDana = ['kas_toko', 'kas_kasir', 'bank'].includes(String(p.sumber_dana || 'kas_toko')) ? String(p.sumber_dana || 'kas_toko') : 'kas_toko';
  let shiftId = cleanText(p.shift_id, 80);
  if (ctx.user.role === 'kasir') {
    sumberDana = 'kas_kasir';
    const { data: sh } = await ctx.db.from('shift_kasir').select('id').eq('tenant_id', ctx.tenant.id).eq('kasir_id', ctx.user.id).eq('status', 'aktif').eq('deleted', false).limit(1).maybeSingle();
    shiftId = sh?.id || '';
  }

  const noTrx = await nextDocNumber(ctx.db, ctx.tenant.id, 'EXP', true);
  const { data: item, error } = await ctx.db.from('biaya').insert({
    id: generateSortableId('bya'), tenant_id: ctx.tenant.id, no_transaksi: noTrx, tanggal: new Date().toISOString(),
    kategori, nominal, keterangan, sumber_dana: sumberDana, shift_id: shiftId,
    user_id: ctx.user.id, user_nama: ctx.user.nama, bukti_url: cleanText(p.bukti_url, 500), status: 'aktif', created_by: ctx.user.id
  }).select('*').single();
  if (error || !item) throw new AppError(KODE.SERVER, error?.message || 'Gagal mencatat biaya.');
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'biaya_create', 'BIAYA', noTrx, { kategori, nominal });
  return { pesan: `Biaya ${noTrx} berhasil dicatat.`, no_transaksi: noTrx, item: { ...item, tanggal: formatWib(item.tanggal) } };
}

export async function handleBiayaDelete(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id, 'ID Biaya', 3, 80);
  const { data: row } = await ctx.db.from('biaya').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!row) throw new AppError(KODE.NOT_FOUND, 'Data biaya tidak ditemukan.');
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id, row.tanggal);

  const { data: linkedGaji } = await ctx.db.from('penggajian_pegawai').select('id, no_slip').eq('tenant_id', ctx.tenant.id).eq('biaya_id', id).eq('deleted', false).maybeSingle();
  if (linkedGaji) throw new AppError(KODE.CONFLICT, `Biaya ini terhubung ke slip gaji ${linkedGaji.no_slip}. Batalkan melalui modul Penggajian.`);

  await ctx.db.from('biaya').update({ deleted: true, status: 'batal' }).eq('tenant_id', ctx.tenant.id).eq('id', id);
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'biaya_delete', 'BIAYA', row.no_transaksi, { alasan: cleanText(ctx.payload.alasan, 250) });
  return { pesan: `Biaya ${row.no_transaksi} berhasil dihapus.`, id };
}

// ----------------------------------------------------------------------------
// PENAWARAN (RAB) & PENGIRIMAN (SURAT JALAN)
// ----------------------------------------------------------------------------

export async function handlePenawaranList(ctx: TenantContext) {
  const p = ctx.payload;
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(String(p.limit || 50), 10) || 50));
  const isKasir = ctx.user.role === 'kasir';

  let query = ctx.db.from('penawaran').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('tanggal', { ascending: false });
  if (p.status) query = query.eq('status', String(p.status));
  const { data: rows, error } = await query;
  if (error) throw new AppError(KODE.SERVER, error.message);

  const today = todayWibYmd();
  const q = cleanText(p.q, 100).toLowerCase();
  let list = (rows || []).map((r) => {
    const rawItems = Array.isArray(r.items_json) ? (r.items_json as Array<Record<string, unknown>>) : [];
    const items = rawItems.map((it) => { const c = { ...it }; if (isKasir) delete c.hpp; return c; });
    return {
      ...r, tanggal: formatWib(r.tanggal), created_at: formatWib(r.created_at),
      items, items_json: items, item_count: items.length,
      kedaluwarsa: Boolean(r.status === 'aktif' && r.berlaku_sampai && String(r.berlaku_sampai) < today)
    };
  });
  if (q) {
    list = list.filter((x) => String(x.no_penawaran).toLowerCase().includes(q) || String(x.pelanggan_nama).toLowerCase().includes(q) || String(x.judul_proyek).toLowerCase().includes(q));
  }
  return { items: list.slice((page - 1) * limit, page * limit), total: list.length, page, limit };
}

export async function handlePenawaranCreate(ctx: TenantContext) {
  const p = ctx.payload;
  const rawItems = p.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) throw new AppError(KODE.VALIDATION, 'Daftar barang penawaran (RAB) wajib diisi.');

  let subtotal = 0;
  let diskItemTot = 0;
  const items = (rawItems as Array<Record<string, unknown>>).map((it) => {
    const qty = Math.max(0.001, roundQty(it.qty || 1));
    const harga = Math.max(0, toIntRp(it.harga, 0));
    const subK = Math.round(harga * qty);
    const dT = it.diskon_tipe === 'persen' ? 'persen' : it.diskon_tipe === 'nominal' ? 'nominal' : '';
    const dN = Math.max(0, Number(it.diskon_nilai || 0));
    const dNom = dT === 'persen' ? Math.round(subK * (Math.min(100, dN) / 100)) : dT === 'nominal' ? Math.min(Math.round(dN), subK) : Math.min(Math.max(0, toIntRp(it.diskon, 0)), subK);
    subtotal += subK; diskItemTot += dNom;
    return {
      produk_id: cleanText(it.produk_id, 80), varian_id: cleanText(it.varian_id, 80), nama: cleanText(it.nama || 'Item', 200),
      satuan: cleanText(it.satuan || 'PCS', 30), faktor: Math.max(0.001, roundQty(it.faktor || 1)),
      qty, harga_asli: toIntRp(it.harga_asli, harga), harga, hpp: toIntRp(it.hpp, 0),
      tipe_harga: cleanText(it.tipe_harga || 'ritel', 20), diskon_tipe: dT, diskon_nilai: dN, diskon: dNom, subtotal: Math.max(0, subK - dNom)
    };
  });

  const subStlh = Math.max(0, subtotal - diskItemTot);
  const dT = p.diskon_tipe === 'persen' ? 'persen' : p.diskon_tipe === 'nominal' ? 'nominal' : '';
  const dN = Math.max(0, Number(p.diskon_nilai || 0));
  const diskTrans = dT === 'persen' ? Math.round(subStlh * (Math.min(100, dN) / 100)) : dT === 'nominal' ? Math.min(Math.round(dN), subStlh) : Math.min(Math.max(0, toIntRp(p.diskon, 0)), subStlh);
  const ongkir = p.pengiriman === 'dikirim' ? Math.max(0, toIntRp(p.ongkir, 0)) : 0;
  const total = Math.max(0, subStlh - diskTrans) + ongkir;
  const berlakuHari = Math.min(90, Math.max(1, toIntRp(p.berlaku_hari, 7)));

  const noRab = await nextDocNumber(ctx.db, ctx.tenant.id, 'RAB', true);
  const { data: saved, error } = await ctx.db.from('penawaran').insert({
    id: generateSortableId('rab'), tenant_id: ctx.tenant.id, no_penawaran: noRab, tanggal: new Date().toISOString(),
    berlaku_sampai: addDaysYmdWib(berlakuHari), kasir_id: ctx.user.id, kasir_nama: ctx.user.nama,
    pelanggan_id: cleanText(p.pelanggan_id, 80), pelanggan_nama: cleanText(p.pelanggan_nama || 'Pelanggan Umum', 120),
    pelanggan_hp: cleanText(p.pelanggan_hp, 30), alamat_kirim: cleanText(p.alamat_kirim, 300),
    judul_proyek: cleanText(p.judul_proyek, 150), subtotal, diskon_tipe: dT, diskon_nilai: dN, diskon: diskItemTot + diskTrans,
    ongkir, total, pengiriman: p.pengiriman === 'dikirim' ? 'dikirim' : 'ambil', catatan: cleanText(p.catatan, 400),
    items_json: items, status: 'aktif', created_by: ctx.user.id
  }).select('*').single();
  if (error || !saved) throw new AppError(KODE.SERVER, error?.message || 'Gagal menyimpan penawaran.');
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'penawaran_create', 'RAB', noRab, { total });
  return { penawaran: { ...saved, tanggal: formatWib(saved.tanggal), items }, pesan: `Penawaran RAB ${noRab} berhasil dibuat.` };
}

export async function handlePenawaranKonversi(ctx: TenantContext) {
  const id = requireText(ctx.payload.id, 'ID Penawaran', 3, 80);
  const { data: rab } = await ctx.db.from('penawaran').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!rab) throw new AppError(KODE.NOT_FOUND, 'Penawaran RAB tidak ditemukan.');
  const { data: upd } = await ctx.db.from('penawaran').update({
    status: 'dikonversi', penjualan_id: cleanText(ctx.payload.penjualan_id, 80), no_nota_konversi: cleanText(ctx.payload.no_nota, 60)
  }).eq('tenant_id', ctx.tenant.id).eq('id', id).select('*').single();
  return { penawaran: upd || rab, pesan: `Penawaran ${rab.no_penawaran} ditandai dikonversi.` };
}

export async function handlePenawaranDelete(ctx: TenantContext) {
  const id = requireText(ctx.payload.id, 'ID Penawaran', 3, 80);
  const { data: rab } = await ctx.db.from('penawaran').select('id, no_penawaran').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!rab) throw new AppError(KODE.NOT_FOUND, 'Penawaran RAB tidak ditemukan.');
  await ctx.db.from('penawaran').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('id', id);
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'penawaran_delete', 'RAB', rab.no_penawaran, {});
  return { id, pesan: `Penawaran ${rab.no_penawaran} berhasil dihapus.` };
}

export async function handlePengirimanList(ctx: TenantContext) {
  const p = ctx.payload;
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(String(p.limit || 50), 10) || 50));

  let query = ctx.db.from('penjualan').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).eq('status', 'final').order('tanggal', { ascending: false });
  if (p.dari && /^\d{4}-\d{2}-\d{2}$/.test(String(p.dari))) query = query.gte('tanggal', wibDayRangeIso(String(p.dari)).startIso);
  if (p.sampai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.sampai))) query = query.lte('tanggal', wibDayRangeIso(String(p.sampai)).endIso);

  const [{ data: pjls, error }, { data: pels }, { data: users }, { data: rets }] = await Promise.all([
    query,
    ctx.db.from('pelanggan').select('id, nama, hp').eq('tenant_id', ctx.tenant.id),
    ctx.db.from('users').select('id, nama').eq('tenant_id', ctx.tenant.id),
    ctx.db.from('retur').select('id, ref_id, no_retur, total').eq('tenant_id', ctx.tenant.id).eq('tipe', 'jual').eq('status', 'disetujui').eq('deleted', false)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const deliveryPjls = (pjls || []).filter((x) => x.pengiriman === 'dikirim' || x.status_antar !== 'selesai');
  const pjlIds = deliveryPjls.map((x) => x.id);
  const retIds = (rets || []).map((r) => r.id);

  const [{ data: pjiRows }, { data: rtiRows }] = await Promise.all([
    pjlIds.length > 0 ? ctx.db.from('penjualan_item').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).in('penjualan_id', pjlIds) : Promise.resolve({ data: [] }),
    retIds.length > 0 ? ctx.db.from('retur_item').select('ref_item_id, qty').eq('tenant_id', ctx.tenant.id).eq('deleted', false).in('retur_id', retIds) : Promise.resolve({ data: [] })
  ]);

  const pelMap = new Map((pels || []).map((x) => [x.id, x]));
  const uMap = new Map((users || []).map((x) => [x.id, x.nama]));
  const retByPjl = new Map<string, { total: number; nos: string[] }>();
  for (const r of rets || []) {
    const cur = retByPjl.get(r.ref_id) || { total: 0, nos: [] };
    cur.total += toIntRp(r.total); cur.nos.push(r.no_retur);
    retByPjl.set(r.ref_id, cur);
  }
  const retQtyByItem = new Map<string, number>();
  for (const ri of rtiRows || []) {
    if (ri.ref_item_id) retQtyByItem.set(ri.ref_item_id, roundQty((retQtyByItem.get(ri.ref_item_id) || 0) + roundQty(ri.qty)));
  }
  const itemsByPjl = new Map<string, Array<Record<string, unknown>>>();
  for (const it of pjiRows || []) {
    const qRet = retQtyByItem.get(it.id) || 0;
    const qPesan = roundQty(it.qty);
    const qDibawa = roundQty(it.qty_dibawa);
    const sisaKirim = Math.max(0, roundQty(qPesan - qRet - qDibawa));
    const arr = itemsByPjl.get(it.penjualan_id) || [];
    arr.push({ id: it.id, produk_id: it.produk_id, varian_id: it.varian_id, nama: it.nama, satuan: it.satuan, qty: qPesan, qty_retur: qRet, qty_dibawa: qDibawa, sisa_kirim: sisaKirim });
    itemsByPjl.set(it.penjualan_id, arr);
  }

  let list = deliveryPjls.map((pj) => {
    const pel = pelMap.get(pj.pelanggan_id);
    const ret = retByPjl.get(pj.id) || { total: 0, nos: [] };
    const its = itemsByPjl.get(pj.id) || [];
    const stRet = ret.total <= 0 ? '' : ret.total >= toIntRp(pj.total) ? 'penuh' : 'sebagian';
    return {
      id: pj.id, no_nota: pj.no_nota, tanggal: formatWib(pj.tanggal), pengiriman: pj.pengiriman,
      alamat_kirim: pj.alamat_kirim, status_antar: pj.status_antar, status_retur: stRet, total_retur: ret.total, daftar_no_retur: ret.nos,
      ongkir: toIntRp(pj.ongkir), total: toIntRp(pj.total), status_bayar: pj.status_bayar, catatan: pj.catatan,
      pelanggan_id: pj.pelanggan_id, pelanggan_nama: pel?.nama || 'Umum', pelanggan_hp: pel?.hp || '',
      kasir_nama: uMap.get(pj.kasir_id) || '-', jumlah_item: its.length,
      total_qty_pesan: roundQty(its.reduce((s, x) => s + Number(x.qty), 0)),
      total_qty_sisa: roundQty(its.reduce((s, x) => s + Number(x.sisa_kirim), 0)),
      items: its
    };
  });

  const ringkasan = {
    total_antrean: list.filter((x) => x.status_antar !== 'selesai' && x.status_antar !== 'diretur').length,
    belum_dikirim: list.filter((x) => x.status_antar === 'belum_dikirim').length,
    diantar: list.filter((x) => x.status_antar === 'diantar').length,
    sebagian: list.filter((x) => x.status_antar === 'sebagian').length,
    selesai: list.filter((x) => x.status_antar === 'selesai').length,
    diretur: list.filter((x) => x.status_antar === 'diretur').length
  };

  const stFilter = cleanText(p.status_antar || p.status, 30);
  if (stFilter && stFilter !== 'semua') list = list.filter((x) => x.status_antar === stFilter);
  const q = cleanText(p.q, 100).toLowerCase();
  if (q) list = list.filter((x) => x.no_nota.toLowerCase().includes(q) || x.pelanggan_nama.toLowerCase().includes(q) || x.alamat_kirim.toLowerCase().includes(q));

  return { items: list.slice((page - 1) * limit, page * limit), total: list.length, page, limit, ringkasan };
}

export async function handlePengirimanUpdateStatus(ctx: TenantContext) {
  const p = ctx.payload;
  const id = requireText(p.id, 'ID Penjualan', 3, 80);
  let statusAntar = cleanText(p.status_antar, 30);
  if (!['belum_dikirim', 'diantar', 'sebagian', 'selesai'].includes(statusAntar)) {
    throw new AppError(KODE.VALIDATION, 'Status pengiriman tidak valid.');
  }

  const { data: pj } = await ctx.db.from('penjualan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!pj) throw new AppError(KODE.NOT_FOUND, 'Transaksi penjualan tidak ditemukan.');
  if (pj.status === 'void' || pj.status_antar === 'diretur') throw new AppError(KODE.CONFLICT, 'Transaksi batal/diretur tidak dapat diubah status pengirimannya.');
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id, pj.tanggal);

  const { data: items } = await ctx.db.from('penjualan_item').select('*').eq('tenant_id', ctx.tenant.id).eq('penjualan_id', pj.id).eq('deleted', false);
  const itemList = items || [];

  if (Array.isArray(p.items_kirim) && p.items_kirim.length > 0) {
    for (const ik of p.items_kirim as Array<Record<string, unknown>>) {
      const targetId = String(ik.item_id || ik.id || '');
      const row = itemList.find((x) => x.id === targetId);
      if (!row) continue;
      let newDibawa = roundQty(row.qty_dibawa);
      if (ik.qty_dibawa !== undefined && ik.qty_dibawa !== null) newDibawa = Math.min(roundQty(row.qty), Math.max(0, roundQty(ik.qty_dibawa)));
      else if (ik.qty_kirim_tambah !== undefined) newDibawa = Math.min(roundQty(row.qty), roundQty(newDibawa + Math.max(0, roundQty(ik.qty_kirim_tambah))));
      row.qty_dibawa = newDibawa;
      await ctx.db.from('penjualan_item').update({ qty_dibawa: newDibawa }).eq('tenant_id', ctx.tenant.id).eq('id', row.id);
    }
    if (statusAntar === 'sebagian' && itemList.every((x) => roundQty(x.qty_dibawa) >= roundQty(x.qty))) statusAntar = 'selesai';
  } else if (statusAntar === 'selesai') {
    for (const row of itemList) {
      row.qty_dibawa = roundQty(row.qty);
      await ctx.db.from('penjualan_item').update({ qty_dibawa: row.qty_dibawa }).eq('tenant_id', ctx.tenant.id).eq('id', row.id);
    }
  }

  const sopir = cleanText(p.sopir, 100);
  const catKirim = cleanText(p.catatan_kirim, 250);
  const extraNote = [sopir ? `Sopir: ${sopir}` : '', catKirim].filter(Boolean).join(' | ');
  const catatanBaru = extraNote ? (pj.catatan ? `${pj.catatan}\n[${formatWib()}] ${extraNote}` : `[${formatWib()}] ${extraNote}`).slice(0, 500) : pj.catatan;

  const { data: pjUpd } = await ctx.db.from('penjualan').update({ status_antar: statusAntar, catatan: catatanBaru }).eq('tenant_id', ctx.tenant.id).eq('id', pj.id).select('*').single();
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'pengiriman_update', 'PENGIRIMAN', pj.no_nota, { status_antar: statusAntar, sopir });

  const cleanItems = itemList.map((it) => { const c: Record<string, unknown> = { ...it }; if (ctx.user.role === 'kasir') delete c.hpp; return c; });
  return { penjualan: pjUpd ? { ...pjUpd, tanggal: formatWib(pjUpd.tanggal) } : pj, items: cleanItems, pesan: `Status pengiriman ${pj.no_nota} diperbarui menjadi "${statusAntar}".` };
}
