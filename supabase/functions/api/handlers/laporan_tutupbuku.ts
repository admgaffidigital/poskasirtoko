/**
 * laporan_tutupbuku.ts — Handler Laporan Keuangan (Dashboard, Penjualan, Pembelian,
 * Laba Rugi, Arus Kas, Valuasi Stok) & Tutup Buku (Harian & Bulanan + MoM + Snapshot)
 */

import {
  AppError, KODE, addDaysYmdWib, assertPeriodNotLocked, assertRole, auditLog,
  buildTokoInfo, cleanText, formatWib, getPengaturanMap, readStockLocation,
  requireText, roundQty, toIntRp, todayWibYmd, wibDayRangeIso, type TenantContext
} from '../../_shared/db.ts';
import { generateSortableId } from '../../_shared/crypto.ts';

function resolveRange(p: Record<string, unknown>, isPro: boolean, historyDays: number | null): { dari: string; sampai: string } {
  const today = todayWibYmd();
  let dari = '';
  let sampai = p.sampai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.sampai)) ? String(p.sampai) : today;
  if (p.dari && /^\d{4}-\d{2}-\d{2}$/.test(String(p.dari))) {
    dari = String(p.dari);
  } else {
    const per = String(p.periode || 'bulan_ini').toLowerCase();
    if (per === 'hari_ini' || per === 'today') dari = today;
    else if (per === '7_hari' || per === '7d') dari = addDaysYmdWib(-6);
    else if (per === '30_hari' || per === '30d') dari = addDaysYmdWib(-29);
    else if (per === 'tahun_ini') dari = `${today.slice(0, 4)}-01-01`;
    else if (per === 'semua') dari = '2000-01-01';
    else dari = `${today.slice(0, 7)}-01`;
  }
  if (!isPro && historyDays) {
    const minYmd = addDaysYmdWib(-historyDays);
    if (dari < minYmd) dari = minYmd;
  }
  return { dari, sampai };
}

function monthBounds(ym: string): { dari: string; sampai: string; prevYm: string } {
  const [yStr, mStr] = ym.split('-');
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const prevD = new Date(Date.UTC(y, m - 2, 1));
  const prevYm = `${prevD.getUTCFullYear()}-${String(prevD.getUTCMonth() + 1).padStart(2, '0')}`;
  return {
    dari: `${ym}-01`,
    sampai: `${ym}-${String(lastDay).padStart(2, '0')}`,
    prevYm
  };
}

function pctDiff(curr: number, prev: number): number {
  if (prev === 0) return curr === 0 ? 0 : 100;
  return Math.round(((curr - prev) / Math.abs(prev)) * 1000) / 10;
}

interface ComputePeriodOpts {
  needCashflow?: boolean;
  needInventory?: boolean;
  needCustomers?: boolean;
  needPurchase?: boolean;
  cashflowOnly?: boolean;
}

/** Hitung ringkasan keuangan komprehensif dalam rentang tanggal WIB (mode selektif + proyeksi kolom ramping) */
async function computeFinancialPeriod(
  ctx: TenantContext,
  dari: string,
  sampai: string,
  opts: ComputePeriodOpts = {}
) {
  const tid = ctx.tenant.id;
  const startIso = wibDayRangeIso(dari).startIso;
  const endIso = wibDayRangeIso(sampai).endIso;

  const cashflowOnly = Boolean(opts.cashflowOnly);
  const needCashflow = opts.needCashflow !== false;
  const needInventory = !cashflowOnly && opts.needInventory !== false;
  const needCustomers = !cashflowOnly && opts.needCustomers !== false;
  const needPurchase = opts.needPurchase !== false;

  const emptyRes = Promise.resolve({ data: [] as Array<Record<string, unknown>> });

  const [
    { data: pjlRows },
    { data: pblRows },
    { data: retRows },
    { data: biayaRows },
    { data: rusakRows },
    { data: gajiRows },
    { data: ptRows },
    { data: htRows },
    { data: byrRows },
    { data: depRows },
    { data: kbnRows },
    { data: kbyRows },
    { data: prodRows },
    { data: varRows },
    { data: katRows },
    { data: pelRows }
  ] = await Promise.all([
    ctx.db.from('penjualan').select(cashflowOnly ? 'id' : 'id, tanggal, pelanggan_id, subtotal, diskon, pajak, ongkir, total, bayar').eq('tenant_id', tid).eq('deleted', false).eq('status', 'final').gte('tanggal', startIso).lte('tanggal', endIso),
    needPurchase ? ctx.db.from('pembelian').select(cashflowOnly ? 'id' : 'id, tanggal, total').eq('tenant_id', tid).eq('deleted', false).neq('status', 'batal').gte('tanggal', startIso).lte('tanggal', endIso) : emptyRes,
    ctx.db.from('retur').select('id, tipe, total, metode_refund').eq('tenant_id', tid).eq('deleted', false).eq('status', 'disetujui').gte('tanggal', startIso).lte('tanggal', endIso),
    ctx.db.from('biaya').select('kategori, nominal, sumber_dana').eq('tenant_id', tid).eq('deleted', false).eq('status', 'aktif').gte('tanggal', startIso).lte('tanggal', endIso),
    !cashflowOnly ? ctx.db.from('barang_rusak').select('nilai_kerugian').eq('tenant_id', tid).eq('deleted', false).eq('status', 'disetujui').gte('tanggal', startIso).lte('tanggal', endIso) : emptyRes,
    !cashflowOnly ? ctx.db.from('penggajian_pegawai').select('kasbon_potong_total').eq('tenant_id', tid).eq('deleted', false).eq('status_bayar', 'lunas').gte('tanggal_bayar', startIso).lte('tanggal_bayar', endIso) : emptyRes,
    needInventory ? ctx.db.from('piutang').select('sisa').eq('tenant_id', tid).eq('deleted', false).neq('status', 'lunas') : emptyRes,
    needInventory ? ctx.db.from('hutang').select('sisa').eq('tenant_id', tid).eq('deleted', false).neq('status', 'lunas') : emptyRes,
    needCashflow ? ctx.db.from('pembayaran').select('tipe, ref_id, metode, jumlah').eq('tenant_id', tid).eq('deleted', false).gte('tanggal', startIso).lte('tanggal', endIso) : emptyRes,
    needCashflow ? ctx.db.from('deposit_log').select('jenis, metode, jumlah').eq('tenant_id', tid).eq('deleted', false).gte('created_at', startIso).lte('created_at', endIso) : emptyRes,
    needCashflow ? ctx.db.from('kasbon_pegawai').select('sumber_dana, jumlah').eq('tenant_id', tid).eq('deleted', false).gte('tanggal', startIso).lte('tanggal', endIso) : emptyRes,
    needCashflow ? ctx.db.from('kasbon_bayar').select('metode, tujuan_kas, jumlah').eq('tenant_id', tid).eq('deleted', false).gte('tanggal', startIso).lte('tanggal', endIso) : emptyRes,
    !cashflowOnly ? ctx.db.from('produk').select(needInventory ? 'id, sku, nama, kategori_id, satuan_dasar, punya_varian, stok, stok_toko, stok_gudang, stok_min, hpp' : 'id, nama, kategori_id, satuan_dasar').eq('tenant_id', tid).eq('deleted', false).eq('aktif', true) : emptyRes,
    needInventory ? ctx.db.from('varian').select('id, produk_id, sku, nama_varian, stok, stok_toko, stok_gudang, hpp').eq('tenant_id', tid).eq('deleted', false).eq('aktif', true) : emptyRes,
    !cashflowOnly ? ctx.db.from('kategori').select('id, nama').eq('tenant_id', tid).eq('deleted', false) : emptyRes,
    needCustomers ? ctx.db.from('pelanggan').select('id, nama, tipe, level').eq('tenant_id', tid) : emptyRes
  ]);

  const pjls = pjlRows || [];
  const pjlIds = pjls.map((x) => x.id);
  const rets = retRows || [];
  const retJualIds = rets.filter((r) => r.tipe === 'jual').map((r) => r.id);

  const [{ data: pjiRows }, { data: pjbRows }, { data: rtiRows }] = await Promise.all([
    !cashflowOnly && pjlIds.length > 0 ? ctx.db.from('penjualan_item').select('produk_id, nama, satuan, qty, subtotal, hpp').eq('tenant_id', tid).eq('deleted', false).in('penjualan_id', pjlIds) : emptyRes,
    needCashflow && pjlIds.length > 0 ? ctx.db.from('penjualan_bayar').select('metode, jumlah').eq('tenant_id', tid).eq('deleted', false).in('penjualan_id', pjlIds) : emptyRes,
    !cashflowOnly && retJualIds.length > 0 ? ctx.db.from('retur_item').select('qty, hpp').eq('tenant_id', tid).eq('deleted', false).in('retur_id', retJualIds) : emptyRes
  ]);

  const katMap = new Map((katRows || []).map((k) => [k.id, k.nama]));
  const pelMap = new Map((pelRows || []).map((p) => [p.id, p]));
  const prodMap = new Map((prodRows || []).map((p) => [p.id, p]));

  // Penjualan & HPP
  let omsetKotor = 0, totalDiskon = 0, totalPajak = 0, totalOngkir = 0, omsetSebelumRetur = 0;
  const trenMap = new Map<string, { tanggal: string; omset: number; penjualan: number; pembelian: number; transaksi: number }>();
  const pelAgg = new Map<string, { pelanggan_id: string; nama: string; tipe: string; level: string; total: number; total_belanja: number; transaksi: number; total_transaksi: number }>();

  for (const pj of pjls) {
    const tot = toIntRp(pj.total);
    omsetKotor += toIntRp(pj.subtotal);
    totalDiskon += toIntRp(pj.diskon);
    totalPajak += toIntRp(pj.pajak);
    totalOngkir += toIntRp(pj.ongkir);
    omsetSebelumRetur += tot;

    const dKey = formatWib(pj.tanggal).slice(0, 10);
    const tr = trenMap.get(dKey) || { tanggal: dKey, omset: 0, penjualan: 0, pembelian: 0, transaksi: 0 };
    tr.omset += tot; tr.penjualan += tot; tr.transaksi++;
    trenMap.set(dKey, tr);

    if (pj.pelanggan_id) {
      const pelInfo = pelMap.get(pj.pelanggan_id);
      const pa = pelAgg.get(pj.pelanggan_id) || {
        pelanggan_id: pj.pelanggan_id,
        nama: pelInfo?.nama || 'Pelanggan',
        tipe: String(pelInfo?.tipe || 'umum'),
        level: String(pelInfo?.level || ''),
        total: 0,
        total_belanja: 0,
        transaksi: 0,
        total_transaksi: 0
      };
      pa.total += tot; pa.total_belanja += tot; pa.transaksi++; pa.total_transaksi++;
      pelAgg.set(pj.pelanggan_id, pa);
    }
  }

  for (const pb of pblRows || []) {
    const dKey = formatWib(pb.tanggal).slice(0, 10);
    const tr = trenMap.get(dKey) || { tanggal: dKey, omset: 0, penjualan: 0, pembelian: 0, transaksi: 0 };
    tr.pembelian += toIntRp(pb.total);
    trenMap.set(dKey, tr);
  }

  let totalHpp = 0;
  let totalItemTerjual = 0;
  const prodAgg = new Map<string, { produk_id: string; nama: string; kategori: string; satuan: string; qty: number; qty_terjual: number; omset: number; total_omset: number; hpp: number; laba: number; margin_persen: number }>();
  const katAgg = new Map<string, { kategori: string; omset: number; hpp: number; laba: number; qty: number; margin_persen: number }>();
  const soldProdIds = new Set<string>();

  for (const it of pjiRows || []) {
    const qty = roundQty(it.qty);
    const sub = toIntRp(it.subtotal);
    const hppTot = Math.round(toIntRp(it.hpp) * qty);
    totalHpp += hppTot;
    totalItemTerjual = roundQty(totalItemTerjual + qty);
    soldProdIds.add(it.produk_id);

    const pr = prodMap.get(it.produk_id);
    const katNama = pr ? (katMap.get(pr.kategori_id) || 'Lainnya') : 'Lainnya';
    const satNama = String(pr?.satuan_dasar || it.satuan || '');
    const key = it.produk_id || it.nama;
    const pa = prodAgg.get(key) || { produk_id: it.produk_id, nama: pr?.nama || it.nama, kategori: katNama, satuan: satNama, qty: 0, qty_terjual: 0, omset: 0, total_omset: 0, hpp: 0, laba: 0, margin_persen: 0 };
    pa.qty = roundQty(pa.qty + qty);
    pa.qty_terjual = pa.qty;
    pa.omset += sub;
    pa.total_omset = pa.omset;
    pa.hpp += hppTot;
    pa.laba += (sub - hppTot);
    pa.margin_persen = pa.omset > 0 ? Math.round((pa.laba / pa.omset) * 1000) / 10 : 0;
    prodAgg.set(key, pa);

    const ka = katAgg.get(katNama) || { kategori: katNama, omset: 0, hpp: 0, laba: 0, qty: 0, margin_persen: 0 };
    ka.omset += sub; ka.hpp += hppTot; ka.laba += (sub - hppTot); ka.qty = roundQty(ka.qty + qty);
    ka.margin_persen = ka.omset > 0 ? Math.round((ka.laba / ka.omset) * 1000) / 10 : 0;
    katAgg.set(katNama, ka);
  }

  // Retur Jual & Beli
  const retJual = rets.filter((r) => r.tipe === 'jual');
  const retBeli = rets.filter((r) => r.tipe === 'beli');
  const totalReturPenjualan = retJual.reduce((s, r) => s + toIntRp(r.total), 0);
  const totalReturPembelian = retBeli.reduce((s, r) => s + toIntRp(r.total), 0);
  const totalReturHpp = (rtiRows || []).reduce((s, ri) => s + Math.round(toIntRp(ri.hpp) * roundQty(ri.qty)), 0);

  const omsetBersih = Math.max(0, omsetSebelumRetur - totalReturPenjualan);
  const totalHppBersih = Math.max(0, totalHpp - totalReturHpp);
  const labaKotorSebelumRetur = omsetSebelumRetur - totalHpp - totalPajak - totalOngkir;
  const dampakLabaRetur = totalReturPenjualan - totalReturHpp;
  const labaKotorBersih = omsetBersih - totalHppBersih - totalPajak - totalOngkir;
  const marginPersen = omsetBersih > 0 ? Math.round((labaKotorBersih / omsetBersih) * 1000) / 10 : 0;

  // Biaya & Kerugian Rusak
  const biayaList = biayaRows || [];
  const kasbonPotongGaji = (gajiRows || []).reduce((s, g) => s + toIntRp(g.kasbon_potong_total), 0);
  const totalBiayaOperasional = biayaList.reduce((s, b) => s + toIntRp(b.nominal), 0) + kasbonPotongGaji;
  const totalKerugianRusak = (rusakRows || []).reduce((s, r) => s + toIntRp(r.nilai_kerugian), 0);
  const labaBersihRiil = labaKotorBersih - totalBiayaOperasional - totalKerugianRusak;
  const marginBersihPersen = omsetBersih > 0 ? Math.round((labaBersihRiil / omsetBersih) * 1000) / 10 : 0;

  const biayaKatMap = new Map<string, number>();
  for (const b of biayaList) biayaKatMap.set(b.kategori, (biayaKatMap.get(b.kategori) || 0) + toIntRp(b.nominal));
  if (kasbonPotongGaji > 0) biayaKatMap.set('Gaji (Potong Kasbon)', (biayaKatMap.get('Gaji (Potong Kasbon)') || 0) + kasbonPotongGaji);
  const analisisBiaya = Array.from(biayaKatMap.entries())
    .map(([kategori, nominal]) => ({ kategori, nominal, persen: totalBiayaOperasional > 0 ? Math.round((nominal / totalBiayaOperasional) * 1000) / 10 : 0 }))
    .sort((a, b) => b.nominal - a.nominal);

  // Pembelian
  const totalPembelianKotor = (pblRows || []).reduce((s, p) => s + toIntRp(p.total), 0);
  const totalPembelian = Math.max(0, totalPembelianKotor - totalReturPembelian);

  // Piutang & Hutang aktif
  const totalPiutangAktif = (ptRows || []).reduce((s, x) => s + toIntRp(x.sisa), 0);
  const totalHutangAktif = (htRows || []).reduce((s, x) => s + toIntRp(x.sisa), 0);

  // Metode bayar & Arus Kas
  const metodeObj: Record<string, { metode: string; total: number; count: number }> = {
    tunai: { metode: 'tunai', total: 0, count: 0 },
    transfer: { metode: 'transfer', total: 0, count: 0 },
    qris: { metode: 'qris', total: 0, count: 0 },
    deposit: { metode: 'deposit', total: 0, count: 0 },
    tempo: { metode: 'tempo', total: 0, count: 0 }
  };
  let pjlTunai = 0, pjlTransfer = 0, pjlQris = 0;
  for (const pb of pjbRows || []) {
    const m = String(pb.metode || 'tunai').toLowerCase();
    const j = toIntRp(pb.jumlah);
    if (!metodeObj[m]) metodeObj[m] = { metode: m, total: 0, count: 0 };
    metodeObj[m].total += j; metodeObj[m].count++;
    if (m === 'tunai') pjlTunai += j;
    else if (m === 'qris') pjlQris += j;
    else if (m === 'transfer') pjlTransfer += j;
  }
  for (const pj of pjls) {
    const sisaTempo = Math.max(0, toIntRp(pj.total) - toIntRp(pj.bayar));
    if (sisaTempo > 0) {
      metodeObj.tempo.total += sisaTempo;
      metodeObj.tempo.count++;
    }
  }

  let ptTunai = 0, ptTransfer = 0, ptQris = 0, htTunai = 0, htTransfer = 0, pblTunai = 0, pblTransfer = 0;
  const pblIdSet = new Set((pblRows || []).map((x) => x.id));
  for (const b of byrRows || []) {
    const m = String(b.metode || 'tunai').toLowerCase();
    const j = toIntRp(b.jumlah);
    if (b.tipe === 'piutang') {
      if (m === 'tunai') ptTunai += j;
      else if (m === 'qris') ptQris += j;
      else ptTransfer += j;
    } else if (b.tipe === 'hutang') {
      const isDirectPbl = pblIdSet.has(b.ref_id);
      if (isDirectPbl) {
        if (m === 'tunai') pblTunai += j; else pblTransfer += j;
      } else {
        if (m === 'tunai') htTunai += j; else htTransfer += j;
      }
    }
  }

  let depInTunai = 0, depInBank = 0, depOutTunai = 0, depOutBank = 0;
  for (const d of depRows || []) {
    const m = String(d.metode || 'tunai').toLowerCase();
    const j = Math.abs(toIntRp(d.jumlah));
    if (d.jenis === 'masuk' || d.jenis === 'topup') { if (m === 'tunai') depInTunai += j; else depInBank += j; }
    else if (d.jenis === 'tarik') { if (m === 'tunai') depOutTunai += j; else depOutBank += j; }
  }

  let refRetJualTunai = 0, refRetJualBank = 0, refRetBeliTunai = 0, refRetBeliBank = 0;
  for (const r of retJual) {
    if (r.metode_refund === 'kas' || r.metode_refund === 'tunai') refRetJualTunai += toIntRp(r.total);
    else if (r.metode_refund === 'transfer') refRetJualBank += toIntRp(r.total);
  }
  for (const r of retBeli) {
    if (r.metode_refund === 'kas' || r.metode_refund === 'tunai') refRetBeliTunai += toIntRp(r.total);
    else if (r.metode_refund === 'transfer') refRetBeliBank += toIntRp(r.total);
  }

  let biayaTunai = 0, biayaBank = 0;
  for (const b of biayaList) {
    if (b.sumber_dana === 'bank') biayaBank += toIntRp(b.nominal);
    else biayaTunai += toIntRp(b.nominal);
  }

  let kbnOutTunai = 0, kbnOutBank = 0, kbnInTunai = 0, kbnInBank = 0;
  for (const k of kbnRows || []) {
    if (k.sumber_dana === 'bank') kbnOutBank += toIntRp(k.jumlah); else kbnOutTunai += toIntRp(k.jumlah);
  }
  for (const kb of kbyRows || []) {
    if (kb.metode === 'potong_gaji') continue;
    if (kb.tujuan_kas === 'bank' || kb.metode === 'transfer') kbnInBank += toIntRp(kb.jumlah); else kbnInTunai += toIntRp(kb.jumlah);
  }

  const masukTunai = pjlTunai + ptTunai + depInTunai + refRetBeliTunai + kbnInTunai;
  const masukBank = pjlTransfer + pjlQris + ptTransfer + ptQris + depInBank + refRetBeliBank + kbnInBank;
  const keluarTunai = pblTunai + htTunai + refRetJualTunai + biayaTunai + depOutTunai + kbnOutTunai;
  const keluarBank = pblTransfer + htTransfer + refRetJualBank + biayaBank + depOutBank + kbnOutBank;
  const totalKasMasuk = masukTunai + masukBank;
  const totalKasKeluar = keluarTunai + keluarBank;

  // Valuasi Stok & Stok Kritis & Slow Moving
  const varByProd = new Map<string, Array<Record<string, unknown>>>();
  for (const v of varRows || []) { const arr = varByProd.get(v.produk_id) || []; arr.push(v); varByProd.set(v.produk_id, arr); }

  let totalNilaiAsetStok = 0, totalStokKritis = 0, totalStokHabis = 0;
  const stokKritisList: Array<Record<string, unknown>> = [];
  const slowMovingList: Array<Record<string, unknown>> = [];

  for (const pr of prodRows || []) {
    const sMin = roundQty(pr.stok_min);
    if (pr.punya_varian) {
      for (const v of varByProd.get(pr.id) || []) {
        const lok = readStockLocation(v);
        const val = Math.round(lok.stok * toIntRp(v.hpp));
        totalNilaiAsetStok += val;
        if (lok.stok <= 0) { totalStokHabis++; stokKritisList.push({ id: v.id, produk_id: pr.id, nama: `${pr.nama} - ${v.nama_varian}`, sku: v.sku || pr.sku, satuan: pr.satuan_dasar, stok: lok.stok, stok_min: sMin, status: 'habis' }); }
        else if (lok.stok <= sMin) { totalStokKritis++; stokKritisList.push({ id: v.id, produk_id: pr.id, nama: `${pr.nama} - ${v.nama_varian}`, sku: v.sku || pr.sku, satuan: pr.satuan_dasar, stok: lok.stok, stok_min: sMin, status: 'kritis' }); }
      }
    } else {
      const lok = readStockLocation(pr);
      const val = Math.round(lok.stok * toIntRp(pr.hpp));
      totalNilaiAsetStok += val;
      if (lok.stok <= 0) { totalStokHabis++; stokKritisList.push({ id: pr.id, produk_id: pr.id, nama: pr.nama, sku: pr.sku, satuan: pr.satuan_dasar, stok: lok.stok, stok_min: sMin, status: 'habis' }); }
      else if (lok.stok <= sMin) { totalStokKritis++; stokKritisList.push({ id: pr.id, produk_id: pr.id, nama: pr.nama, sku: pr.sku, satuan: pr.satuan_dasar, stok: lok.stok, stok_min: sMin, status: 'kritis' }); }
      if (lok.stok > 0 && !soldProdIds.has(pr.id)) {
        slowMovingList.push({ id: pr.id, sku: pr.sku, nama: pr.nama, satuan: pr.satuan_dasar, stok: lok.stok, nilai_aset: val, nilai_modal: val });
      }
    }
  }
  slowMovingList.sort((a, b) => Number(b.nilai_aset) - Number(a.nilai_aset));

  const produkTerlaris = Array.from(prodAgg.values()).sort((a, b) => b.omset - a.omset).slice(0, 15);
  const produkMarginTeratas = Array.from(prodAgg.values()).sort((a, b) => b.laba - a.laba).slice(0, 15);
  const pelangganTerbaik = Array.from(pelAgg.values()).sort((a, b) => b.total - a.total).slice(0, 10);
  const analisisKategori = Array.from(katAgg.values()).sort((a, b) => b.omset - a.omset);

  return {
    rentang: { dari, sampai },
    ringkasan: {
      total_penjualan: omsetBersih, total_penjualan_kotor: omsetSebelumRetur, subtotal_penjualan: omsetKotor,
      diskon_penjualan: totalDiskon, pajak_penjualan: totalPajak, total_ongkir: totalOngkir,
      total_transaksi: pjls.length, total_item_terjual: totalItemTerjual,
      total_pembelian: totalPembelian, total_pembelian_kotor: totalPembelianKotor, total_retur_pembelian: totalReturPembelian,
      total_faktur_beli: (pblRows || []).length,
      total_piutang_aktif: totalPiutangAktif, count_piutang_aktif: (ptRows || []).length,
      total_hutang_aktif: totalHutangAktif, count_hutang_aktif: (htRows || []).length,
      total_nilai_aset_stok: totalNilaiAsetStok, total_retur_penjualan: totalReturPenjualan,
      total_hpp: totalHpp, total_hpp_bersih: totalHppBersih, total_retur_hpp: totalReturHpp,
      laba_kotor: labaKotorBersih, laba_kotor_sebelum_retur: labaKotorSebelumRetur, dampak_laba_retur: dampakLabaRetur,
      margin_persen: marginPersen, total_biaya_operasional: totalBiayaOperasional, total_kerugian_rusak: totalKerugianRusak,
      laba_bersih_riil: labaBersihRiil, margin_bersih_persen: marginBersihPersen,
      total_stok_kritis: totalStokKritis, total_stok_habis: totalStokHabis,
      arus_kas_masuk: totalKasMasuk, arus_kas_keluar: totalKasKeluar, arus_kas_bersih: totalKasMasuk - totalKasKeluar
    },
    arusKasDetail: {
      ringkasan: { total_kas_masuk: totalKasMasuk, total_kas_keluar: totalKasKeluar, arus_kas_bersih: totalKasMasuk - totalKasKeluar, saldo_tunai_kasir: masukTunai - keluarTunai, saldo_bank_non_tunai: masukBank - keluarBank },
      rincian_masuk: { penjualan_tunai: pjlTunai, penjualan_transfer: pjlTransfer, penjualan_qris: pjlQris, piutang_tunai: ptTunai, piutang_transfer: ptTransfer, piutang_qris: ptQris, deposit_masuk_tunai: depInTunai, deposit_masuk_bank: depInBank, refund_retur_beli_tunai: refRetBeliTunai, refund_retur_beli_bank: refRetBeliBank, kasbon_bayar_tunai: kbnInTunai, kasbon_bayar_bank: kbnInBank, subtotal_tunai: masukTunai, subtotal_bank: masukBank },
      rincian_keluar: { pembelian_tunai: pblTunai, pembelian_transfer: pblTransfer, hutang_tunai: htTunai, hutang_transfer: htTransfer, refund_retur_tunai: refRetJualTunai, refund_retur_bank: refRetJualBank, biaya_operasional_tunai: biayaTunai, biaya_operasional_bank: biayaBank, deposit_tarik_tunai: depOutTunai, deposit_tarik_bank: depOutBank, kasbon_keluar_tunai: kbnOutTunai, kasbon_keluar_bank: kbnOutBank, subtotal_tunai: keluarTunai, subtotal_bank: keluarBank }
    },
    produk_terlaris: produkTerlaris,
    produk_margin_teratas: produkMarginTeratas,
    pelanggan_terbaik: pelangganTerbaik,
    analisis_kategori: analisisKategori,
    analisis_biaya: analisisBiaya,
    stok_kritis: stokKritisList.slice(0, 30),
    slow_moving: slowMovingList.slice(0, 30),
    total_slow_moving: slowMovingList.length,
    nilai_slow_moving: slowMovingList.reduce((s, x) => s + Number(x.nilai_aset), 0),
    metode_bayar: metodeObj,
    tren: Array.from(trenMap.values()).sort((a, b) => a.tanggal.localeCompare(b.tanggal))
  };
}

// ----------------------------------------------------------------------------
// LAPORAN
// ----------------------------------------------------------------------------

export async function handleLaporanDashboard(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const isOwner = ctx.user.role === 'owner';
  const r = resolveRange(ctx.payload, ctx.resolved.isPro, ctx.resolved.limits.historyDays);
  const f = await computeFinancialPeriod(ctx, r.dari, r.sampai);
  const rk = { ...f.ringkasan } as Record<string, unknown>;
  if (!isOwner) {
    rk.laba_kotor = null; rk.margin_persen = null; rk.total_nilai_aset_stok = null;
    rk.total_kerugian_rusak = null; rk.laba_bersih_riil = null; rk.margin_bersih_persen = null;
  }
  return {
    rentang: f.rentang,
    ringkasan: rk,
    produk_terlaris: f.produk_terlaris,
    pelanggan_terbaik: f.pelanggan_terbaik,
    stok_kritis: f.stok_kritis,
    total_stok_kritis: f.ringkasan.total_stok_kritis,
    total_stok_habis: f.ringkasan.total_stok_habis,
    metode_bayar: f.metode_bayar,
    tren: f.tren
  };
}

export async function handleLaporanPenjualan(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const isOwner = ctx.user.role === 'owner';
  const p = ctx.payload;
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const limit = Math.min(500, Math.max(1, parseInt(String(p.limit || 50), 10) || 50));
  const rentang = resolveRange(p, ctx.resolved.isPro, ctx.resolved.limits.historyDays);

  let query = ctx.db.from('penjualan').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).neq('status', 'pending')
    .gte('tanggal', wibDayRangeIso(rentang.dari).startIso).lte('tanggal', wibDayRangeIso(rentang.sampai).endIso)
    .order('tanggal', { ascending: false });
  if (p.status) query = query.eq('status', String(p.status));
  if (p.kasir_id) query = query.eq('kasir_id', String(p.kasir_id));
  if (p.pelanggan_id) query = query.eq('pelanggan_id', String(p.pelanggan_id));
  if (p.metode_bayar) query = query.eq('metode_bayar', String(p.metode_bayar));

  const [{ data: rows, error }, { data: pels }, { data: users }, { data: rets }] = await Promise.all([
    query,
    ctx.db.from('pelanggan').select('id, nama').eq('tenant_id', ctx.tenant.id),
    ctx.db.from('users').select('id, nama').eq('tenant_id', ctx.tenant.id),
    ctx.db.from('retur').select('ref_id, total').eq('tenant_id', ctx.tenant.id).eq('tipe', 'jual').eq('status', 'disetujui').eq('deleted', false)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const ids = (rows || []).map((x) => x.id);
  const { data: items } = isOwner && ids.length > 0
    ? await ctx.db.from('penjualan_item').select('penjualan_id, hpp, qty').eq('tenant_id', ctx.tenant.id).eq('deleted', false).in('penjualan_id', ids)
    : { data: [] };

  const hppMap = new Map<string, number>();
  for (const it of items || []) hppMap.set(it.penjualan_id, (hppMap.get(it.penjualan_id) || 0) + Math.round(toIntRp(it.hpp) * roundQty(it.qty)));
  const pelMap = new Map((pels || []).map((x) => [x.id, x.nama]));
  const uMap = new Map((users || []).map((x) => [x.id, x.nama]));
  const retMap = new Map<string, number>();
  for (const r of rets || []) retMap.set(r.ref_id, (retMap.get(r.ref_id) || 0) + toIntRp(r.total));

  let list = (rows || []).map((r) => {
    const tot = toIntRp(r.total);
    const totRet = retMap.get(r.id) || 0;
    const totBersih = Math.max(0, tot - totRet);
    const stRet = totRet <= 0 ? '' : totRet >= tot ? 'penuh' : 'sebagian';
    const hppTot = hppMap.get(r.id) || 0;
    const base: Record<string, unknown> = {
      ...r, tanggal: formatWib(r.tanggal), pelanggan_nama: pelMap.get(r.pelanggan_id) || 'Umum',
      kasir_nama: uMap.get(r.kasir_id) || '-', total_retur: totRet, total_bersih: totBersih, status_retur: stRet
    };
    if (isOwner) {
      base.hpp_total = hppTot;
      base.laba_kotor = totBersih - hppTot - toIntRp(r.pajak) - toIntRp(r.ongkir);
    }
    return base;
  });

  if (p.status_bayar === 'diretur') list = list.filter((x) => Number(x.total_retur) > 0);
  else if (p.status_bayar === 'aktif_bersih') list = list.filter((x) => x.status === 'final' && x.status_retur !== 'penuh');
  else if (p.status_bayar) list = list.filter((x) => x.status_bayar === p.status_bayar);

  const finals = list.filter((x) => x.status === 'final');
  const ringkasan: Record<string, unknown> = {
    total_omset: finals.reduce((s, x) => s + Number(x.total_bersih), 0),
    total_omset_kotor: finals.reduce((s, x) => s + toIntRp(x.total), 0),
    total_retur: finals.reduce((s, x) => s + Number(x.total_retur), 0),
    total_diskon: finals.reduce((s, x) => s + toIntRp(x.diskon), 0),
    total_pajak: finals.reduce((s, x) => s + toIntRp(x.pajak), 0),
    total_transaksi: finals.length,
    total_void: list.filter((x) => x.status === 'void').length,
    total_diretur_penuh: finals.filter((x) => x.status_retur === 'penuh').length,
    total_diretur_sebagian: finals.filter((x) => x.status_retur === 'sebagian').length
  };
  if (isOwner) ringkasan.total_laba = finals.reduce((s, x) => s + Number(x.laba_kotor || 0), 0);

  return { rentang, ringkasan, items: list.slice((page - 1) * limit, page * limit), total: list.length, page, limit };
}

export async function handleLaporanPembelian(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const p = ctx.payload;
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const limit = Math.min(500, Math.max(1, parseInt(String(p.limit || 50), 10) || 50));
  const rentang = resolveRange(p, ctx.resolved.isPro, ctx.resolved.limits.historyDays);

  let query = ctx.db.from('pembelian').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).neq('status', 'batal')
    .gte('tanggal', wibDayRangeIso(rentang.dari).startIso).lte('tanggal', wibDayRangeIso(rentang.sampai).endIso)
    .order('tanggal', { ascending: false });
  if (p.supplier_id) query = query.eq('supplier_id', String(p.supplier_id));

  const [{ data: rows, error }, { data: sups }, { data: rets }, { data: hts }] = await Promise.all([
    query,
    ctx.db.from('supplier').select('id, nama').eq('tenant_id', ctx.tenant.id),
    ctx.db.from('retur').select('ref_id, total').eq('tenant_id', ctx.tenant.id).eq('tipe', 'beli').eq('status', 'disetujui').eq('deleted', false),
    ctx.db.from('hutang').select('pembelian_id, sisa').eq('tenant_id', ctx.tenant.id).eq('deleted', false)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const supMap = new Map((sups || []).map((s) => [s.id, s.nama]));
  const retMap = new Map<string, number>();
  for (const r of rets || []) retMap.set(r.ref_id, (retMap.get(r.ref_id) || 0) + toIntRp(r.total));
  const htMap = new Map((hts || []).map((h) => [h.pembelian_id, toIntRp(h.sisa)]));

  let list = (rows || []).map((r) => {
    const tot = toIntRp(r.total);
    const totRet = retMap.get(r.id) || 0;
    const sisa = htMap.get(r.id) || 0;
    return {
      ...r, tanggal: formatWib(r.tanggal), supplier_nama: supMap.get(r.supplier_id) || '-',
      total_retur: totRet, total_bersih: Math.max(0, tot - totRet), sisa_hutang: sisa,
      status_retur: totRet <= 0 ? '' : totRet >= tot ? 'penuh' : 'sebagian'
    };
  });
  if (p.status_bayar === 'diretur') list = list.filter((x) => x.total_retur > 0);
  else if (p.status_bayar) list = list.filter((x) => x.status_bayar === p.status_bayar);

  const ringkasan = {
    total_pembelian: list.reduce((s, x) => s + x.total_bersih, 0),
    total_pembelian_kotor: list.reduce((s, x) => s + toIntRp(x.total), 0),
    total_retur: list.reduce((s, x) => s + x.total_retur, 0),
    total_diretur_penuh: list.filter((x) => x.status_retur === 'penuh').length,
    total_diskon: list.reduce((s, x) => s + toIntRp(x.diskon), 0),
    total_terbayar: list.reduce((s, x) => s + toIntRp(x.bayar), 0),
    total_sisa_hutang: list.reduce((s, x) => s + x.sisa_hutang, 0),
    total_faktur: list.length
  };
  return { rentang, ringkasan, items: list.slice((page - 1) * limit, page * limit), total: list.length, page, limit };
}

export async function handleLaporanLabaRugi(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const r = resolveRange(ctx.payload, ctx.resolved.isPro, ctx.resolved.limits.historyDays);
  const f = await computeFinancialPeriod(ctx, r.dari, r.sampai, {
    needCashflow: false,
    needInventory: false,
    needCustomers: false,
    needPurchase: false
  });
  return {
    rentang: f.rentang,
    ringkasan: {
      omset_kotor: f.ringkasan.subtotal_penjualan,
      total_diskon: f.ringkasan.diskon_penjualan,
      total_pajak: f.ringkasan.pajak_penjualan,
      total_ongkir: f.ringkasan.total_ongkir,
      omset_sebelum_retur: f.ringkasan.total_penjualan_kotor,
      omset_bersih: f.ringkasan.total_penjualan,
      total_hpp: f.ringkasan.total_hpp,
      total_hpp_bersih: f.ringkasan.total_hpp_bersih,
      laba_kotor_sebelum_retur: f.ringkasan.laba_kotor_sebelum_retur,
      total_retur_penjualan: f.ringkasan.total_retur_penjualan,
      total_retur_hpp: f.ringkasan.total_retur_hpp,
      dampak_laba_retur: f.ringkasan.dampak_laba_retur,
      laba_kotor_bersih: f.ringkasan.laba_kotor,
      margin_persen: f.ringkasan.margin_persen,
      total_biaya_operasional: f.ringkasan.total_biaya_operasional,
      total_kerugian_rusak: f.ringkasan.total_kerugian_rusak,
      laba_bersih_riil: f.ringkasan.laba_bersih_riil,
      margin_bersih_persen: f.ringkasan.margin_bersih_persen
    },
    analisis_kategori: f.analisis_kategori,
    analisis_biaya: f.analisis_biaya,
    produk_margin_teratas: f.produk_margin_teratas
  };
}

export async function handleLaporanArusKas(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const r = resolveRange(ctx.payload, ctx.resolved.isPro, ctx.resolved.limits.historyDays);
  const f = await computeFinancialPeriod(ctx, r.dari, r.sampai, {
    needCashflow: true,
    needInventory: false,
    needCustomers: false,
    needPurchase: true,
    cashflowOnly: true
  });
  return { rentang: f.rentang, ...f.arusKasDetail };
}

export async function handleLaporanStokValuasi(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const isOwner = ctx.user.role === 'owner';
  const p = ctx.payload;
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const limit = Math.min(500, Math.max(1, parseInt(String(p.limit || 50), 10) || 50));

  const [{ data: prods }, { data: vars }, { data: kats }] = await Promise.all([
    ctx.db.from('produk').select('id, sku, barcode, nama, kategori_id, satuan_dasar, punya_varian, stok, stok_toko, stok_gudang, stok_min, hpp').eq('tenant_id', ctx.tenant.id).eq('deleted', false).eq('aktif', true),
    ctx.db.from('varian').select('id, produk_id, sku, barcode, nama_varian, stok, stok_toko, stok_gudang, hpp').eq('tenant_id', ctx.tenant.id).eq('deleted', false).eq('aktif', true),
    ctx.db.from('kategori').select('id, nama').eq('tenant_id', ctx.tenant.id).eq('deleted', false)
  ]);

  const katMap = new Map((kats || []).map((k) => [k.id, k.nama]));
  const varByProd = new Map<string, Array<Record<string, unknown>>>();
  for (const v of vars || []) { const arr = varByProd.get(v.produk_id) || []; arr.push(v); varByProd.set(v.produk_id, arr); }

  const all: Array<Record<string, unknown>> = [];
  for (const pr of prods || []) {
    if (p.kategori_id && pr.kategori_id !== p.kategori_id) continue;
    const katNama = katMap.get(pr.kategori_id) || 'Tanpa Kategori';
    const sMin = roundQty(pr.stok_min);
    if (pr.punya_varian) {
      for (const v of varByProd.get(pr.id) || []) {
        const lok = readStockLocation(v);
        const hpp = toIntRp(v.hpp);
        const val = Math.round(lok.stok * hpp);
        const st = lok.stok <= 0 ? 'habis' : lok.stok <= sMin ? 'kritis' : 'aman';
        all.push({ id: v.id, produk_id: pr.id, sku: v.sku || pr.sku, barcode: v.barcode || pr.barcode || '', nama: `${pr.nama} - ${v.nama_varian}`, kategori: katNama, satuan: pr.satuan_dasar, stok: lok.stok, stok_toko: lok.stok_toko, stok_gudang: lok.stok_gudang, stok_min: sMin, status: st, status_stok: st, hpp: isOwner ? hpp : null, nilai_aset: isOwner ? val : null, _val: val });
      }
    } else {
      const lok = readStockLocation(pr);
      const hpp = toIntRp(pr.hpp);
      const val = Math.round(lok.stok * hpp);
      const st = lok.stok <= 0 ? 'habis' : lok.stok <= sMin ? 'kritis' : 'aman';
      all.push({ id: pr.id, produk_id: pr.id, sku: pr.sku, barcode: pr.barcode || '', nama: pr.nama, kategori: katNama, satuan: pr.satuan_dasar, stok: lok.stok, stok_toko: lok.stok_toko, stok_gudang: lok.stok_gudang, stok_min: sMin, status: st, status_stok: st, hpp: isOwner ? hpp : null, nilai_aset: isOwner ? val : null, _val: val });
    }
  }

  let filtered = all;
  if (p.status_stok && p.status_stok !== 'semua') filtered = filtered.filter((x) => x.status_stok === p.status_stok);
  const q = cleanText(p.q, 100).toLowerCase();
  if (q) filtered = filtered.filter((x) => String(x.nama).toLowerCase().includes(q) || String(x.sku || '').toLowerCase().includes(q) || String(x.barcode || '').toLowerCase().includes(q));

  const katAgg = new Map<string, { label: string; nilai_aset: number; total_stok: number; count: number }>();
  for (const x of filtered) {
    const k = String(x.kategori);
    const cur = katAgg.get(k) || { label: k, nilai_aset: 0, total_stok: 0, count: 0 };
    cur.nilai_aset += Number(x._val);
    cur.total_stok = roundQty(cur.total_stok + Number(x.stok));
    cur.count++;
    katAgg.set(k, cur);
  }

  const ringkasan = {
    total_item: filtered.length,
    total_unit_stok: roundQty(filtered.reduce((s, x) => s + Number(x.stok), 0)),
    total_unit_toko: roundQty(filtered.reduce((s, x) => s + Number(x.stok_toko), 0)),
    total_unit_gudang: roundQty(filtered.reduce((s, x) => s + Number(x.stok_gudang), 0)),
    total_nilai_aset: isOwner ? filtered.reduce((s, x) => s + Number(x._val), 0) : null,
    total_habis: filtered.filter((x) => x.status_stok === 'habis').length,
    total_kritis: filtered.filter((x) => x.status_stok === 'kritis').length,
    total_aman: filtered.filter((x) => x.status_stok === 'aman').length
  };

  const ringkasanKategori = Array.from(katAgg.values())
    .map((x) => ({ ...x, nilai_aset: isOwner ? x.nilai_aset : null }))
    .sort((a, b) => isOwner ? (Number(b.nilai_aset || 0) - Number(a.nilai_aset || 0)) : (Number(b.total_stok) - Number(a.total_stok)));

  const pageItems = filtered.slice((page - 1) * limit, page * limit).map(({ _val: _, ...rest }) => rest);
  return { ringkasan, ringkasan_kategori: ringkasanKategori, items: pageItems, total: filtered.length, page, limit };
}

// ----------------------------------------------------------------------------
// TUTUP BUKU HARIAN & BULANAN
// ----------------------------------------------------------------------------

async function upsertTutupBukuRow(ctx: TenantContext, tipe: 'harian' | 'bulanan', periode: string, record: Record<string, unknown>) {
  const { data: existing } = await ctx.db
    .from('tutup_buku')
    .select('id')
    .eq('tenant_id', ctx.tenant.id)
    .eq('tipe', tipe)
    .eq('periode', periode)
    .eq('deleted', false)
    .maybeSingle();

  if (existing) {
    const { data, error } = await ctx.db.from('tutup_buku').update(record).eq('tenant_id', ctx.tenant.id).eq('id', existing.id).select('*').single();
    if (error) throw new AppError(KODE.SERVER, error.message);
    return data;
  }
  const { data, error } = await ctx.db.from('tutup_buku').insert({
    id: generateSortableId('tbk'), tenant_id: ctx.tenant.id, tipe, periode, created_by: ctx.user.id, ...record
  }).select('*').single();
  if (error) throw new AppError(KODE.SERVER, error.message);
  return data;
}

export async function handleTutupBukuRekapHarian(ctx: TenantContext) {
  const tanggal = ctx.payload.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(String(ctx.payload.tanggal)) ? String(ctx.payload.tanggal) : todayWibYmd();
  const { startIso, endIso } = wibDayRangeIso(tanggal);
  const isOwner = ctx.user.role === 'owner';
  const isKasir = ctx.user.role === 'kasir';

  const [fin, { data: arsip }, { data: shifts }, { count: pendingCount }] = await Promise.all([
    computeFinancialPeriod(ctx, tanggal, tanggal),
    ctx.db.from('tutup_buku').select('*').eq('tenant_id', ctx.tenant.id).eq('tipe', 'harian').eq('periode', tanggal).eq('deleted', false).maybeSingle(),
    ctx.db.from('shift_kasir').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).gte('waktu_buka', startIso).lte('waktu_buka', endIso).order('waktu_buka', { ascending: false }),
    ctx.db.from('penjualan').select('id', { count: 'exact', head: true }).eq('tenant_id', ctx.tenant.id).eq('status', 'pending').eq('deleted', false)
  ]);

  const allShifts = shifts || [];
  const activeShifts = allShifts.filter((s) => s.status === 'aktif');
  const visibleShifts = isKasir ? allShifts.filter((s) => s.kasir_id === ctx.user.id) : allShifts;
  const selisihShift = allShifts.filter((s) => s.status === 'ditutup').reduce((s, x) => s + toIntRp(x.selisih), 0);

  const rk: Record<string, unknown> = {
    ...fin.ringkasan,
    omset_kotor: fin.ringkasan.subtotal_penjualan,
    omset_bersih: fin.ringkasan.total_penjualan,
    selisih_shift: selisihShift
  };
  if (!isOwner) {
    rk.total_hpp = null; rk.total_hpp_bersih = null; rk.laba_kotor = null; rk.margin_persen = null;
    rk.total_biaya_operasional = null; rk.total_kerugian_rusak = null; rk.laba_bersih_riil = null; rk.margin_bersih_persen = null;
  }
  if (isKasir) {
    rk.arus_kas_masuk = null; rk.arus_kas_keluar = null; rk.arus_kas_bersih = null;
  }

  return {
    tanggal,
    sudah_tutup_harian: Boolean(arsip),
    arsip: arsip ? { ...arsip, waktu_tutup: formatWib(arsip.waktu_tutup) } : null,
    precheck: {
      shift_aktif_count: activeShifts.length,
      shift_selesai_count: allShifts.filter((s) => s.status === 'ditutup').length,
      shift_aktif_list: activeShifts.map((s) => ({ id: s.id, no_shift: s.no_shift, kasir_nama: s.kasir_nama, waktu_buka: formatWib(s.waktu_buka) })),
      pending_count: pendingCount || 0
    },
    ringkasan: rk,
    shifts: visibleShifts.map((s) => ({ ...s, waktu_buka: formatWib(s.waktu_buka), waktu_tutup: s.waktu_tutup ? formatWib(s.waktu_tutup) : '' }))
  };
}

export async function handleTutupBukuTutupHarian(ctx: TenantContext) {
  const p = ctx.payload;
  const tanggal = p.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(String(p.tanggal)) ? String(p.tanggal) : todayWibYmd();
  if (ctx.user.role === 'kasir' && tanggal !== todayWibYmd()) {
    throw new AppError(KODE.FORBIDDEN, 'Kasir hanya dapat melakukan tutup harian untuk hari ini.');
  }
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id, tanggal);

  const rekap = await handleTutupBukuRekapHarian({ ...ctx, payload: { tanggal } });
  if (ctx.user.role === 'kasir' && rekap.sudah_tutup_harian) {
    throw new AppError(KODE.FORBIDDEN, 'Tutup harian hari ini sudah tersimpan. Hubungi Owner/Admin untuk memperbarui.');
  }
  if (rekap.precheck.shift_aktif_count > 0) {
    throw new AppError(KODE.CONFLICT, `Masih ada ${rekap.precheck.shift_aktif_count} shift kasir yang aktif. Tutup semua shift terlebih dahulu.`);
  }

  const fin = await computeFinancialPeriod(ctx, tanggal, tanggal);
  const { startIso, endIso } = wibDayRangeIso(tanggal);
  const { data: shifts } = await ctx.db.from('shift_kasir').select('selisih').eq('tenant_id', ctx.tenant.id).eq('status', 'ditutup').eq('deleted', false).gte('waktu_buka', startIso).lte('waktu_buka', endIso);
  const selisihShift = (shifts || []).reduce((s, x) => s + toIntRp(x.selisih), 0);

  const arsip = await upsertTutupBukuRow(ctx, 'harian', tanggal, {
    status: 'selesai', waktu_tutup: new Date().toISOString(), ditutup_oleh: ctx.user.id, ditutup_oleh_nama: ctx.user.nama,
    omset_kotor: fin.ringkasan.subtotal_penjualan, total_diskon: fin.ringkasan.diskon_penjualan, omset_bersih: fin.ringkasan.total_penjualan,
    total_hpp: fin.ringkasan.total_hpp_bersih, laba_kotor: fin.ringkasan.laba_kotor, total_biaya: fin.ringkasan.total_biaya_operasional,
    laba_bersih: fin.ringkasan.laba_bersih_riil, margin_persen: fin.ringkasan.margin_bersih_persen,
    total_transaksi: fin.ringkasan.total_transaksi, total_pembelian: fin.ringkasan.total_pembelian,
    arus_kas_masuk: fin.ringkasan.arus_kas_masuk, arus_kas_keluar: fin.ringkasan.arus_kas_keluar, arus_kas_bersih: fin.ringkasan.arus_kas_bersih,
    saldo_piutang: fin.ringkasan.total_piutang_aktif, saldo_hutang: fin.ringkasan.total_hutang_aktif, valuasi_stok: fin.ringkasan.total_nilai_aset_stok,
    selisih_shift: selisihShift, setoran_owner: Math.max(0, toIntRp(p.setoran_owner, 0)),
    sisa_modal_besok: Math.max(0, toIntRp(p.sisa_modal_besok, 0)), catatan: cleanText(p.catatan, 500)
  });

  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'tutup_harian', 'TUTUP_BUKU', tanggal, { omset_bersih: fin.ringkasan.total_penjualan });
  return { pesan: `Tutup kas harian ${tanggal} berhasil disimpan.`, arsip: { ...arsip, waktu_tutup: formatWib(arsip.waktu_tutup) }, ringkasan: rekap.ringkasan };
}

export async function handleTutupBukuEvaluasiBulanan(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const periode = ctx.payload.periode && /^\d{4}-\d{2}$/.test(String(ctx.payload.periode))
    ? String(ctx.payload.periode)
    : todayWibYmd().slice(0, 7);
  const { dari, sampai, prevYm } = monthBounds(periode);
  const prevBounds = monthBounds(prevYm);

  const histCols = 'id, tipe, periode, status, waktu_tutup, ditutup_oleh_nama, omset_bersih, laba_kotor, total_biaya, laba_bersih, margin_persen, total_transaksi, selisih_shift, catatan';
  const [peng, { data: arsip }, { data: allBulanan }, { data: allHarian }] = await Promise.all([
    getPengaturanMap(ctx.db, ctx.tenant.id),
    ctx.db.from('tutup_buku').select('*').eq('tenant_id', ctx.tenant.id).eq('tipe', 'bulanan').eq('periode', periode).eq('deleted', false).maybeSingle(),
    ctx.db.from('tutup_buku').select(histCols).eq('tenant_id', ctx.tenant.id).eq('tipe', 'bulanan').eq('deleted', false).order('periode', { ascending: false }).limit(24),
    ctx.db.from('tutup_buku').select(histCols).eq('tenant_id', ctx.tenant.id).eq('tipe', 'harian').like('periode', `${periode}%`).eq('deleted', false).order('periode', { ascending: false })
  ]);

  const tokoInfo = buildTokoInfo(peng, false);
  const statusBuku = arsip ? arsip.status : 'terbuka';

  if (arsip && arsip.status === 'terkunci' && arsip.snapshot_json && Object.keys(arsip.snapshot_json as Record<string, unknown>).length > 0) {
    const snap = arsip.snapshot_json as Record<string, unknown>;
    return {
      ...snap,
      periode,
      rentang: { dari, sampai },
      status_buku: 'terkunci',
      dari_snapshot: true,
      arsip: { ...arsip, waktu_tutup: formatWib(arsip.waktu_tutup) },
      riwayat_bulanan: (allBulanan || []).map((x) => ({ ...x, waktu_tutup: formatWib(x.waktu_tutup) })),
      riwayat_harian: (allHarian || []).map((x) => ({ ...x, waktu_tutup: formatWib(x.waktu_tutup) })),
      toko: tokoInfo
    };
  }

  const [curr, prev, { data: shiftsBulan }] = await Promise.all([
    computeFinancialPeriod(ctx, dari, sampai, { needCashflow: true, needInventory: true, needCustomers: false, needPurchase: true }),
    computeFinancialPeriod(ctx, prevBounds.dari, prevBounds.sampai, { needCashflow: false, needInventory: false, needCustomers: false, needPurchase: false }),
    ctx.db.from('shift_kasir').select('selisih, status').eq('tenant_id', ctx.tenant.id).eq('deleted', false).gte('waktu_buka', wibDayRangeIso(dari).startIso).lte('waktu_buka', wibDayRangeIso(sampai).endIso)
  ]);

  const selisihShift = (shiftsBulan || []).filter((s) => s.status === 'ditutup').reduce((a, x) => a + toIntRp(x.selisih), 0);
  const ringkasan = {
    ...curr.ringkasan,
    omset_kotor: curr.ringkasan.subtotal_penjualan,
    omset_bersih: curr.ringkasan.total_penjualan,
    total_biaya: curr.ringkasan.total_biaya_operasional,
    laba_bersih: curr.ringkasan.laba_bersih_riil,
    valuasi_stok: curr.ringkasan.total_nilai_aset_stok,
    saldo_piutang: curr.ringkasan.total_piutang_aktif,
    saldo_hutang: curr.ringkasan.total_hutang_aktif,
    selisih_shift: selisihShift,
    jumlah_shift: (shiftsBulan || []).length,
    total_shift: (shiftsBulan || []).length
  };

  return {
    periode,
    rentang: { dari, sampai },
    status_buku: statusBuku,
    dari_snapshot: false,
    arsip: arsip ? { ...arsip, waktu_tutup: formatWib(arsip.waktu_tutup) } : null,
    ringkasan,
    perbandingan_mom: {
      periode_lalu: prevYm,
      omset_persen: pctDiff(curr.ringkasan.total_penjualan, prev.ringkasan.total_penjualan),
      laba_kotor_persen: pctDiff(curr.ringkasan.laba_kotor, prev.ringkasan.laba_kotor),
      biaya_persen: pctDiff(curr.ringkasan.total_biaya_operasional, prev.ringkasan.total_biaya_operasional),
      laba_bersih_persen: pctDiff(curr.ringkasan.laba_bersih_riil, prev.ringkasan.laba_bersih_riil),
      transaksi_persen: pctDiff(curr.ringkasan.total_transaksi, prev.ringkasan.total_transaksi),
      ringkasan_lalu: prev.ringkasan
    },
    top_produk_terlaris: curr.produk_terlaris.slice(0, 10),
    produk_margin_teratas: curr.produk_margin_teratas.slice(0, 10),
    analisis_kategori: curr.analisis_kategori,
    analisis_biaya: curr.analisis_biaya,
    slow_moving: curr.slow_moving,
    total_slow_moving: curr.total_slow_moving,
    nilai_slow_moving: curr.nilai_slow_moving,
    riwayat_bulanan: (allBulanan || []).map((x) => ({ ...x, waktu_tutup: formatWib(x.waktu_tutup) })),
    riwayat_harian: (allHarian || []).map((x) => ({ ...x, waktu_tutup: formatWib(x.waktu_tutup) })),
    toko: tokoInfo
  };
}

export async function handleTutupBukuTutupBulanan(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const periode = ctx.payload.periode && /^\d{4}-\d{2}$/.test(String(ctx.payload.periode))
    ? String(ctx.payload.periode)
    : todayWibYmd().slice(0, 7);
  const { dari, sampai } = monthBounds(periode);

  const [{ data: existing }, { count: activeShifts }] = await Promise.all([
    ctx.db.from('tutup_buku').select('id, status').eq('tenant_id', ctx.tenant.id).eq('tipe', 'bulanan').eq('periode', periode).eq('deleted', false).maybeSingle(),
    ctx.db.from('shift_kasir').select('id', { count: 'exact', head: true }).eq('tenant_id', ctx.tenant.id).eq('status', 'aktif').eq('deleted', false).gte('waktu_buka', wibDayRangeIso(dari).startIso).lte('waktu_buka', wibDayRangeIso(sampai).endIso)
  ]);

  if (existing && existing.status === 'terkunci') throw new AppError(KODE.CONFLICT, `Periode ${periode} sudah ditutup buku (terkunci).`);
  if ((activeShifts || 0) > 0) throw new AppError(KODE.CONFLICT, `Masih ada ${activeShifts} shift kasir aktif pada bulan ${periode}. Tutup shift terlebih dahulu.`);

  const evalData = await handleTutupBukuEvaluasiBulanan({ ...ctx, payload: { periode } });
  const rk = evalData.ringkasan as Record<string, number>;
  const snapshot = {
    ringkasan: evalData.ringkasan,
    perbandingan_mom: evalData.perbandingan_mom,
    top_produk_terlaris: evalData.top_produk_terlaris,
    produk_margin_teratas: evalData.produk_margin_teratas,
    analisis_kategori: evalData.analisis_kategori,
    analisis_biaya: evalData.analisis_biaya,
    slow_moving: evalData.slow_moving,
    total_slow_moving: evalData.total_slow_moving,
    nilai_slow_moving: evalData.nilai_slow_moving
  };

  const arsip = await upsertTutupBukuRow(ctx, 'bulanan', periode, {
    status: 'terkunci', waktu_tutup: new Date().toISOString(), ditutup_oleh: ctx.user.id, ditutup_oleh_nama: ctx.user.nama,
    omset_kotor: toIntRp(rk.omset_kotor), total_diskon: toIntRp(rk.diskon_penjualan), omset_bersih: toIntRp(rk.omset_bersih),
    total_hpp: toIntRp(rk.total_hpp_bersih), laba_kotor: toIntRp(rk.laba_kotor), total_biaya: toIntRp(rk.total_biaya),
    laba_bersih: toIntRp(rk.laba_bersih), margin_persen: Number(rk.margin_bersih_persen || 0),
    total_transaksi: toIntRp(rk.total_transaksi), total_pembelian: toIntRp(rk.total_pembelian),
    arus_kas_masuk: toIntRp(rk.arus_kas_masuk), arus_kas_keluar: toIntRp(rk.arus_kas_keluar), arus_kas_bersih: toIntRp(rk.arus_kas_bersih),
    saldo_piutang: toIntRp(rk.total_piutang_aktif), saldo_hutang: toIntRp(rk.total_hutang_aktif), valuasi_stok: toIntRp(rk.total_nilai_aset_stok),
    selisih_shift: toIntRp(rk.selisih_shift), catatan: cleanText(ctx.payload.catatan, 500), snapshot_json: snapshot
  });

  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'tutup_buku_bulanan', 'TUTUP_BUKU', periode, { omset_bersih: toIntRp(rk.omset_bersih) });
  return { pesan: `Tutup buku bulanan ${periode} berhasil dikunci permanen.`, arsip: { ...arsip, waktu_tutup: formatWib(arsip.waktu_tutup) } };
}

export async function handleTutupBukuBukaKunci(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const periode = requireText(ctx.payload.periode, 'Periode', 7, 7);
  const alasan = requireText(ctx.payload.alasan, 'Alasan Buka Kunci', 4, 300);
  if (!/^\d{4}-\d{2}$/.test(periode)) throw new AppError(KODE.VALIDATION, 'Format periode harus YYYY-MM.');

  const { data: arsip } = await ctx.db.from('tutup_buku').select('*').eq('tenant_id', ctx.tenant.id).eq('tipe', 'bulanan').eq('periode', periode).eq('deleted', false).maybeSingle();
  if (!arsip) throw new AppError(KODE.NOT_FOUND, `Arsip tutup buku periode ${periode} tidak ditemukan.`);
  if (arsip.status !== 'terkunci') throw new AppError(KODE.CONFLICT, `Periode ${periode} tidak dalam status terkunci.`);

  const catBaru = `${arsip.catatan ? arsip.catatan + '\n' : ''}[Dibuka ${formatWib()} oleh ${ctx.user.nama}: ${alasan}]`.slice(0, 800);
  const { data: upd } = await ctx.db.from('tutup_buku').update({ status: 'dibuka_kembali', catatan: catBaru }).eq('tenant_id', ctx.tenant.id).eq('id', arsip.id).select('*').single();
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'tutup_buku_buka_kunci', 'TUTUP_BUKU', periode, { alasan });
  return { pesan: `Kunci tutup buku periode ${periode} berhasil dibuka kembali.`, arsip: upd ? { ...upd, waktu_tutup: formatWib(upd.waktu_tutup) } : arsip };
}

export async function handleTutupBukuList(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  let query = ctx.db.from('tutup_buku').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('periode', { ascending: false });
  if (ctx.payload.tipe === 'harian' || ctx.payload.tipe === 'bulanan') query = query.eq('tipe', String(ctx.payload.tipe));
  const { data, error } = await query;
  if (error) throw new AppError(KODE.SERVER, error.message);
  const items = (data || []).map((x) => ({ ...x, waktu_tutup: formatWib(x.waktu_tutup), created_at: formatWib(x.created_at) }));
  return { items, total: items.length };
}
