/**
 * pembelian_stok.ts — Handler Pembelian (Kulakan), Gudang & Mutasi Lokasi,
 * Barang Rusak & Klaim Supplier, Kartu Stok, & Stok Opname
 */

import {
  AppError, KODE, assertPeriodNotLocked, assertRole, auditLog, cleanText,
  formatWib, getPengaturanMap, nextDocNumber, readStockLocation, requireText,
  roundQty, toIntRp, todayWibYmd, wibDayRangeIso, type TenantContext
} from '../../_shared/db.ts';
import { generateSortableId } from '../../_shared/crypto.ts';

function calcMovingAvgHpp(oldQty: number, oldHpp: number, addQty: number, newUnitCost: number): number {
  const oq = Math.max(0, roundQty(oldQty));
  const aq = Math.max(0, roundQty(addQty));
  if (aq <= 0) return toIntRp(oldHpp);
  if (oq <= 0 || oldHpp <= 0) return Math.round(newUnitCost);
  return Math.round(((oq * oldHpp) + (aq * newUnitCost)) / (oq + aq));
}

async function syncParentVariantStock(ctx: TenantContext, produkIds: Iterable<string>) {
  const ids = Array.from(new Set(Array.from(produkIds).filter(Boolean)));
  if (ids.length === 0) return;
  const { data: allV } = await ctx.db
    .from('varian')
    .select('produk_id, stok_toko, stok_gudang, aktif')
    .eq('tenant_id', ctx.tenant.id)
    .in('produk_id', ids)
    .eq('deleted', false);
  const byParent = new Map<string, { toko: number; gudang: number }>();
  for (const pid of ids) byParent.set(pid, { toko: 0, gudang: 0 });
  for (const v of allV || []) {
    if (v.aktif === false) continue;
    const acc = byParent.get(String(v.produk_id));
    if (!acc) continue;
    acc.toko = roundQty(acc.toko + roundQty(v.stok_toko));
    acc.gudang = roundQty(acc.gudang + roundQty(v.stok_gudang));
  }
  await Promise.all(
    ids.map((pid) => {
      const acc = byParent.get(pid) || { toko: 0, gudang: 0 };
      return ctx.db
        .from('produk')
        .update({ stok: roundQty(acc.toko + acc.gudang), stok_toko: acc.toko, stok_gudang: acc.gudang })
        .eq('tenant_id', ctx.tenant.id)
        .eq('id', pid);
    })
  );
}

// ----------------------------------------------------------------------------
// PEMBELIAN (KULAKAN)
// ----------------------------------------------------------------------------

export async function handlePembelianList(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const p = ctx.payload;
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const limit = Math.min(500, Math.max(1, parseInt(String(p.limit || 50), 10) || 50));

  let query = ctx.db
    .from('pembelian')
    .select('*')
    .eq('tenant_id', ctx.tenant.id)
    .eq('deleted', false)
    .order('tanggal', { ascending: false });

  if (p.supplier_id) query = query.eq('supplier_id', String(p.supplier_id));
  if (p.status_bayar) query = query.eq('status_bayar', String(p.status_bayar));
  if (p.dari && /^\d{4}-\d{2}-\d{2}$/.test(String(p.dari))) query = query.gte('tanggal', wibDayRangeIso(String(p.dari)).startIso);
  if (p.sampai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.sampai))) query = query.lte('tanggal', wibDayRangeIso(String(p.sampai)).endIso);

  const [{ data: rows, error }, { data: sups }] = await Promise.all([
    query,
    ctx.db.from('supplier').select('id, nama').eq('tenant_id', ctx.tenant.id).eq('deleted', false)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const supMap = new Map((sups || []).map((s) => [s.id, s.nama]));
  const q = cleanText(p.q || p.cari, 100).toLowerCase();
  let list = (rows || []).map((r) => ({
    ...r,
    tanggal: formatWib(r.tanggal),
    created_at: formatWib(r.created_at),
    supplier_nama: supMap.get(r.supplier_id) || '-'
  }));
  if (q) {
    list = list.filter(
      (r) =>
        String(r.no_faktur || '').toLowerCase().includes(q) ||
        String(r.no_faktur_supplier || '').toLowerCase().includes(q) ||
        String(r.supplier_nama || '').toLowerCase().includes(q) ||
        String(r.catatan || '').toLowerCase().includes(q)
    );
  }
  return { items: list.slice((page - 1) * limit, page * limit), total: list.length, page, limit };
}

export async function handlePembelianDetail(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = cleanText(ctx.payload.id, 80);
  const noFaktur = cleanText(ctx.payload.no_faktur, 60);
  if (!id && !noFaktur) throw new AppError(KODE.VALIDATION, 'ID atau No Faktur wajib diisi.');

  let qPbl = ctx.db.from('pembelian').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false);
  qPbl = id ? qPbl.eq('id', id) : qPbl.eq('no_faktur', noFaktur);
  const { data: pbl } = await qPbl.maybeSingle();
  if (!pbl) throw new AppError(KODE.NOT_FOUND, 'Transaksi pembelian tidak ditemukan.');

  const [{ data: sup }, { data: items }, { data: hutang }] = await Promise.all([
    pbl.supplier_id ? ctx.db.from('supplier').select('*').eq('tenant_id', ctx.tenant.id).eq('id', pbl.supplier_id).maybeSingle() : Promise.resolve({ data: null }),
    ctx.db.from('pembelian_item').select('*').eq('tenant_id', ctx.tenant.id).eq('pembelian_id', pbl.id).eq('deleted', false),
    ctx.db.from('hutang').select('*').eq('tenant_id', ctx.tenant.id).eq('pembelian_id', pbl.id).eq('deleted', false).maybeSingle()
  ]);

  return {
    pembelian: { ...pbl, tanggal: formatWib(pbl.tanggal), created_at: formatWib(pbl.created_at) },
    supplier: sup || null,
    items: items || [],
    hutang: hutang || null
  };
}

export async function handlePembelianCreate(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const p = ctx.payload;
  const supId = requireText(p.supplier_id, 'Supplier', 3, 80);
  const rawItems = p.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new AppError(KODE.VALIDATION, 'Daftar barang pembelian tidak boleh kosong.');
  }

  const tglInput = cleanText(p.tanggal, 30);
  const tglIso = tglInput && /^\d{4}-\d{2}-\d{2}/.test(tglInput)
    ? (tglInput.length === 10 ? `${tglInput}T${formatWib().slice(11)}+07:00` : `${tglInput.replace(' ', 'T')}+07:00`)
    : new Date().toISOString();

  // Wave 1: Validasi periode, supplier, produk, varian & satuan konversi dalam 1 gelombang paralel
  const prodIds = Array.from(new Set((rawItems as Array<Record<string, unknown>>).map((it) => String(it.produk_id || '')).filter(Boolean)));
  const [_periodOk, { data: sup }, { data: prods }, { data: vars }, { data: sats }] = await Promise.all([
    assertPeriodNotLocked(ctx.db, ctx.tenant.id, tglIso),
    ctx.db.from('supplier').select('id, nama').eq('tenant_id', ctx.tenant.id).eq('id', supId).eq('deleted', false).maybeSingle(),
    ctx.db.from('produk').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).in('id', prodIds),
    ctx.db.from('varian').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).in('produk_id', prodIds),
    ctx.db.from('satuan_konversi').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).in('produk_id', prodIds)
  ]);
  if (!sup) throw new AppError(KODE.NOT_FOUND, 'Supplier tidak ditemukan.');
  const prodMap = new Map((prods || []).map((pr) => [pr.id, pr]));
  const varMap = new Map((vars || []).map((v) => [v.id, v]));
  const satByProd = new Map<string, Array<Record<string, unknown>>>();
  for (const s of sats || []) {
    const arr = satByProd.get(s.produk_id) || [];
    arr.push(s);
    satByProd.set(s.produk_id, arr);
  }

  let subtotalKotor = 0;
  let totalDiskonItem = 0;
  let totalQtyDasarSemua = 0;
  const parsed: Array<Record<string, unknown>> = [];

  for (let i = 0; i < rawItems.length; i++) {
    const it = rawItems[i] as Record<string, unknown>;
    const prod = prodMap.get(String(it.produk_id || ''));
    if (!prod) throw new AppError(KODE.NOT_FOUND, `Produk item #${i + 1} tidak ditemukan.`);
    let vr: Record<string, unknown> | null = null;
    if (prod.punya_varian) {
      vr = varMap.get(String(it.varian_id || '')) || null;
      if (!vr || vr.produk_id !== prod.id) throw new AppError(KODE.VALIDATION, `Produk "${prod.nama}" memerlukan varian.`);
    } else if (it.varian_id) {
      vr = varMap.get(String(it.varian_id)) || null;
    }

    const qty = roundQty(it.qty);
    if (qty <= 0) throw new AppError(KODE.VALIDATION, `Qty pembelian "${prod.nama}" harus > 0.`);
    const hargaBeli = toIntRp(it.harga_beli, -1);
    if (hargaBeli < 0) throw new AppError(KODE.VALIDATION, `Harga beli "${prod.nama}" tidak valid.`);

    const satDasar = String(prod.satuan_dasar || 'PCS').toUpperCase();
    const satuan = cleanText(it.satuan || satDasar, 30).toUpperCase();
    let faktor = Math.max(0.001, roundQty(it.faktor || 1));
    if (satuan !== satDasar && !it.faktor) {
      const mSat = (satByProd.get(prod.id) || []).find((s) => String(s.satuan).toUpperCase() === satuan);
      if (mSat) faktor = Math.max(0.001, roundQty(mSat.faktor));
    }
    const qtyDasar = roundQty(qty * faktor);

    const diskPct = Math.min(100, Math.max(0, Math.round(Number(it.diskon_persen || 0) * 100) / 100));
    const subKotor = Math.round(hargaBeli * qty);
    const diskItemNom = Math.round(subKotor * (diskPct / 100));
    const subBersih = Math.max(0, subKotor - diskItemNom);

    let lokMasuk = cleanText(it.lokasi_masuk || 'toko', 20).toLowerCase();
    if (!['toko', 'gudang', 'split', 'otomatis'].includes(lokMasuk)) lokMasuk = 'toko';
    let qToko = 0;
    let qGdg = 0;
    if (lokMasuk === 'gudang') qGdg = qtyDasar;
    else if (lokMasuk === 'split') {
      qToko = Math.max(0, roundQty(it.qty_toko));
      qGdg = Math.max(0, roundQty(it.qty_gudang));
      if (Math.abs(roundQty(qToko + qGdg) - qtyDasar) > 0.01) {
        qToko = roundQty(qToko * faktor);
        qGdg = roundQty(qGdg * faktor);
      }
      if (Math.abs(roundQty(qToko + qGdg) - qtyDasar) > 0.01) {
        throw new AppError(KODE.VALIDATION, `Split stok toko + gudang untuk "${prod.nama}" harus sama dengan total qty (${qtyDasar}).`);
      }
    } else if (lokMasuk === 'otomatis') {
      const curLok = readStockLocation(vr || prod);
      const butuhToko = Math.max(0, roundQty(Number(prod.stok_min || 0) - curLok.stok_toko));
      qToko = Math.min(qtyDasar, butuhToko);
      qGdg = roundQty(qtyDasar - qToko);
      lokMasuk = qToko > 0 && qGdg > 0 ? 'split' : qGdg > 0 ? 'gudang' : 'toko';
    } else {
      qToko = qtyDasar;
    }

    subtotalKotor += subKotor;
    totalDiskonItem += diskItemNom;
    totalQtyDasarSemua = roundQty(totalQtyDasarSemua + qtyDasar);
    parsed.push({
      produk_id: prod.id,
      varian_id: vr ? String(vr.id) : '',
      nama: cleanText(it.nama || (vr ? `${prod.nama} - ${vr.nama_varian}` : prod.nama), 200),
      satuan,
      faktor,
      qty,
      qty_dasar: qtyDasar,
      harga_beli: hargaBeli,
      diskon_persen: diskPct,
      diskon_item: diskItemNom,
      subtotal: subBersih,
      lokasi_masuk: lokMasuk,
      qty_toko: qToko,
      qty_gudang: qGdg
    });
  }

  const subtotalSetelahDiskItem = Math.max(0, subtotalKotor - totalDiskonItem);
  const diskonFaktur = Math.min(subtotalSetelahDiskItem, Math.max(0, toIntRp(p.diskon, 0)));
  const ongkir = Math.max(0, toIntRp(p.ongkir, 0));
  const biayaBongkar = Math.max(0, toIntRp(p.biaya_bongkar, 0));
  const totalBiayaTambahan = ongkir + biayaBongkar;
  const biayaMasukHutang = p.biaya_masuk_hutang !== false;
  const metodeAlokasi = p.metode_alokasi_biaya === 'qty' ? 'qty' : 'proporsional';

  const totalBarangNet = Math.max(0, subtotalSetelahDiskItem - diskonFaktur);
  const totalTagihanSupplier = biayaMasukHutang ? totalBarangNet + totalBiayaTambahan : totalBarangNet;
  const totalModalKeseluruhan = totalBarangNet + totalBiayaTambahan;

  const bayarInput = Math.max(0, toIntRp(p.bayar, totalTagihanSupplier));
  const bayarEfektif = Math.min(bayarInput, totalTagihanSupplier);
  const sisaHutang = Math.max(0, totalTagihanSupplier - bayarEfektif);
  const statusBayar = sisaHutang <= 0 ? 'lunas' : bayarEfektif > 0 ? 'sebagian' : 'hutang';
  const metodeBayar = ['tunai', 'transfer', 'giro'].includes(String(p.metode_bayar || 'tunai').toLowerCase())
    ? String(p.metode_bayar || 'tunai').toLowerCase()
    : 'tunai';

  const noFaktur = await nextDocNumber(ctx.db, ctx.tenant.id, 'PBL', true);
  const pblId = generateSortableId('pbl');
  const jatuhTempo = p.jatuh_tempo && /^\d{4}-\d{2}-\d{2}$/.test(String(p.jatuh_tempo)) ? String(p.jatuh_tempo) : null;

  const { error: pblErr } = await ctx.db.from('pembelian').insert({
    id: pblId,
    tenant_id: ctx.tenant.id,
    no_faktur: noFaktur,
    no_faktur_supplier: cleanText(p.no_faktur_supplier, 100),
    tanggal: tglIso,
    supplier_id: supId,
    subtotal: subtotalKotor,
    diskon: diskonFaktur,
    diskon_item: totalDiskonItem,
    ongkir,
    biaya_bongkar: biayaBongkar,
    biaya_masuk_hutang: biayaMasukHutang,
    metode_alokasi_biaya: metodeAlokasi,
    total: totalTagihanSupplier,
    bayar: bayarEfektif,
    status_bayar: statusBayar,
    jatuh_tempo: jatuhTempo,
    catatan: cleanText(p.catatan, 500),
    status: 'selesai',
    created_by: ctx.user.id
  });
  if (pblErr) throw new AppError(KODE.SERVER, pblErr.message);

  // Hitung stok per lokasi + HPP Moving Average di memori dulu lalu tulis SEMUA serentak paralel
  const affectedParents = new Set<string>();
  const kartuRows: Array<Record<string, unknown>> = [];
  const varUpdates = new Map<string, { stok: number; stok_toko: number; stok_gudang: number; hpp: number }>();
  const prodUpdates = new Map<string, { stok: number; stok_toko: number; stok_gudang: number; hpp: number }>();

  for (const it of parsed) {
    const subNet = Number(it.subtotal);
    const qtyD = Number(it.qty_dasar);
    const porsiDisk = subtotalSetelahDiskItem > 0 ? Math.round(diskonFaktur * (subNet / subtotalSetelahDiskItem)) : 0;
    const porsiBiaya =
      metodeAlokasi === 'qty'
        ? totalQtyDasarSemua > 0 ? Math.round(totalBiayaTambahan * (qtyD / totalQtyDasarSemua)) : 0
        : subtotalSetelahDiskItem > 0 ? Math.round(totalBiayaTambahan * (subNet / subtotalSetelahDiskItem)) : 0;
    const totalCostItem = Math.max(0, subNet - porsiDisk + porsiBiaya);
    const unitCostDasar = qtyD > 0 ? totalCostItem / qtyD : 0;
    const qToko = Number(it.qty_toko);
    const qGdg = Number(it.qty_gudang);

    if (it.varian_id) {
      const vr = varMap.get(String(it.varian_id))!;
      const cur = readStockLocation(vr);
      const newHpp = calcMovingAvgHpp(cur.stok, toIntRp(vr.hpp), qtyD, unitCostDasar);
      const nt = roundQty(cur.stok_toko + qToko);
      const ng = roundQty(cur.stok_gudang + qGdg);
      const ntot = roundQty(nt + ng);
      vr.stok_toko = nt; vr.stok_gudang = ng; vr.stok = ntot; vr.hpp = newHpp;
      varUpdates.set(String(vr.id), { stok: ntot, stok_toko: nt, stok_gudang: ng, hpp: newHpp });
      affectedParents.add(String(it.produk_id));
      if (qToko > 0) {
        kartuRows.push({
          id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: it.produk_id, varian_id: it.varian_id,
          tipe: 'beli', qty: qToko, saldo: ntot, hpp: newHpp, ref_id: noFaktur, user_id: ctx.user.id,
          keterangan: `Pembelian ${noFaktur} (${sup.nama})`, lokasi: 'toko', saldo_toko: nt, saldo_gudang: ng, created_by: ctx.user.id
        });
      }
      if (qGdg > 0) {
        kartuRows.push({
          id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: it.produk_id, varian_id: it.varian_id,
          tipe: 'beli', qty: qGdg, saldo: ntot, hpp: newHpp, ref_id: noFaktur, user_id: ctx.user.id,
          keterangan: `Pembelian ${noFaktur} (${sup.nama})`, lokasi: 'gudang', saldo_toko: nt, saldo_gudang: ng, created_by: ctx.user.id
        });
      }
    } else {
      const pr = prodMap.get(String(it.produk_id))!;
      const cur = readStockLocation(pr);
      const newHpp = calcMovingAvgHpp(cur.stok, toIntRp(pr.hpp), qtyD, unitCostDasar);
      const nt = roundQty(cur.stok_toko + qToko);
      const ng = roundQty(cur.stok_gudang + qGdg);
      const ntot = roundQty(nt + ng);
      pr.stok_toko = nt; pr.stok_gudang = ng; pr.stok = ntot; pr.hpp = newHpp;
      prodUpdates.set(String(pr.id), { stok: ntot, stok_toko: nt, stok_gudang: ng, hpp: newHpp });
      if (qToko > 0) {
        kartuRows.push({
          id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: it.produk_id, varian_id: '',
          tipe: 'beli', qty: qToko, saldo: ntot, hpp: newHpp, ref_id: noFaktur, user_id: ctx.user.id,
          keterangan: `Pembelian ${noFaktur} (${sup.nama})`, lokasi: 'toko', saldo_toko: nt, saldo_gudang: ng, created_by: ctx.user.id
        });
      }
      if (qGdg > 0) {
        kartuRows.push({
          id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: it.produk_id, varian_id: '',
          tipe: 'beli', qty: qGdg, saldo: ntot, hpp: newHpp, ref_id: noFaktur, user_id: ctx.user.id,
          keterangan: `Pembelian ${noFaktur} (${sup.nama})`, lokasi: 'gudang', saldo_toko: nt, saldo_gudang: ng, created_by: ctx.user.id
        });
      }
    }
  }

  const payInserts: Array<Record<string, unknown>> = [];
  if (bayarEfektif > 0) {
    payInserts.push({
      id: generateSortableId('byr'),
      tenant_id: ctx.tenant.id,
      tipe: 'hutang',
      ref_id: pblId,
      jumlah: bayarEfektif,
      metode: metodeBayar,
      tanggal: tglIso,
      catatan: `Pembayaran faktur ${noFaktur}`,
      created_by: ctx.user.id
    });
  }
  if (!biayaMasukHutang && totalBiayaTambahan > 0) {
    payInserts.push({
      id: generateSortableId('byr'),
      tenant_id: ctx.tenant.id,
      tipe: 'hutang',
      ref_id: pblId,
      jumlah: totalBiayaTambahan,
      metode: 'tunai',
      tanggal: tglIso,
      catatan: `Biaya ongkir/bongkar tunai faktur ${noFaktur}`,
      created_by: ctx.user.id
    });
  }

  // Wave 3: Tulis item pembelian, stok/HPP produk & varian, kartu stok, hutang, pembayaran & audit secara paralel!
  const writeTasks: Array<Promise<unknown>> = [
    ctx.db.from('pembelian_item').insert(
      parsed.map((it) => ({
        id: generateSortableId('pbi'),
        tenant_id: ctx.tenant.id,
        pembelian_id: pblId,
        ...it,
        created_by: ctx.user.id
      }))
    )
  ];
  for (const [vid, patch] of varUpdates.entries()) {
    writeTasks.push(ctx.db.from('varian').update(patch).eq('tenant_id', ctx.tenant.id).eq('id', vid));
  }
  for (const [pid, patch] of prodUpdates.entries()) {
    writeTasks.push(ctx.db.from('produk').update(patch).eq('tenant_id', ctx.tenant.id).eq('id', pid));
  }
  if (kartuRows.length > 0) writeTasks.push(ctx.db.from('kartu_stok').insert(kartuRows));
  if (sisaHutang > 0) {
    writeTasks.push(ctx.db.from('hutang').insert({
      id: generateSortableId('htg'),
      tenant_id: ctx.tenant.id,
      pembelian_id: pblId,
      supplier_id: supId,
      total: sisaHutang,
      terbayar: 0,
      sisa: sisaHutang,
      jatuh_tempo: jatuhTempo,
      status: 'belum',
      created_by: ctx.user.id
    }));
  }
  if (payInserts.length > 0) writeTasks.push(ctx.db.from('pembayaran').insert(payInserts));
  writeTasks.push(auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'pembelian_create', 'PEMBELIAN', noFaktur, {
    total: totalTagihanSupplier, total_modal: totalModalKeseluruhan, status_bayar: statusBayar
  }));

  await Promise.all(writeTasks);
  await syncParentVariantStock(ctx, affectedParents);

  return { pesan: `Pembelian ${noFaktur} berhasil disimpan.`, no_faktur: noFaktur, id: pblId, total: totalTagihanSupplier, status_bayar: statusBayar };
}

// ----------------------------------------------------------------------------
// GUDANG & MUTASI LOKASI
// ----------------------------------------------------------------------------

export async function handleGudangRingkasan(ctx: TenantContext) {
  const p = ctx.payload;
  const isKasir = ctx.user.role === 'kasir';
  const limit = Math.min(500, Math.max(1, parseInt(String(p.limit || 200), 10) || 200));

  const [{ data: prods }, { data: vars }, { data: kats }, { count: rusakMenunggu }] = await Promise.all([
    ctx.db.from('produk').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).eq('aktif', true),
    ctx.db.from('varian').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).eq('aktif', true),
    ctx.db.from('kategori').select('id, nama').eq('tenant_id', ctx.tenant.id).eq('deleted', false),
    ctx.db.from('barang_rusak').select('id', { count: 'exact', head: true }).eq('tenant_id', ctx.tenant.id).eq('deleted', false).eq('status', 'diajukan')
  ]);

  const katMap = new Map((kats || []).map((k) => [k.id, k.nama]));
  const varByProd = new Map<string, Array<Record<string, unknown>>>();
  for (const v of vars || []) {
    const arr = varByProd.get(v.produk_id) || [];
    arr.push(v);
    varByProd.set(v.produk_id, arr);
  }

  const allItems: Array<Record<string, unknown>> = [];
  for (const pr of prods || []) {
    const katNama = katMap.get(pr.kategori_id) || '-';
    const sMin = roundQty(pr.stok_min);
    if (pr.punya_varian) {
      for (const v of varByProd.get(pr.id) || []) {
        const lok = readStockLocation(v);
        allItems.push({
          id: v.id, produk_id: pr.id, varian_id: v.id, sku: v.sku || pr.sku,
          nama: `${pr.nama} — ${v.nama_varian}`, produk_nama: pr.nama, varian_nama: v.nama_varian,
          kategori: katNama, satuan: pr.satuan_dasar, stok_toko: lok.stok_toko, stok_gudang: lok.stok_gudang,
          stok: lok.stok, stok_min: sMin, hpp: isKasir ? null : toIntRp(v.hpp),
          perlu_isi_toko: lok.stok_toko <= sMin && lok.stok_gudang > 0
        });
      }
    } else {
      const lok = readStockLocation(pr);
      allItems.push({
        id: pr.id, produk_id: pr.id, varian_id: '', sku: pr.sku,
        nama: pr.nama, produk_nama: pr.nama, varian_nama: '',
        kategori: katNama, satuan: pr.satuan_dasar, stok_toko: lok.stok_toko, stok_gudang: lok.stok_gudang,
        stok: lok.stok, stok_min: sMin, hpp: isKasir ? null : toIntRp(pr.hpp),
        perlu_isi_toko: lok.stok_toko <= sMin && lok.stok_gudang > 0
      });
    }
  }

  const ringkasan = {
    total_item: allItems.length,
    perlu_isi_toko: allItems.filter((x) => x.perlu_isi_toko).length,
    ada_gudang: allItems.filter((x) => Number(x.stok_gudang) > 0).length,
    kosong_total: allItems.filter((x) => Number(x.stok) <= 0).length,
    total_unit_toko: roundQty(allItems.reduce((s, x) => s + Number(x.stok_toko), 0)),
    total_unit_gudang: roundQty(allItems.reduce((s, x) => s + Number(x.stok_gudang), 0)),
    rusak_menunggu: rusakMenunggu || 0
  };

  let filtered = allItems;
  if (p.filter === 'perlu_isi') filtered = filtered.filter((x) => x.perlu_isi_toko);
  else if (p.filter === 'ada_gudang') filtered = filtered.filter((x) => Number(x.stok_gudang) > 0);
  else if (p.filter === 'kosong') filtered = filtered.filter((x) => Number(x.stok) <= 0);

  const q = cleanText(p.q, 100).toLowerCase();
  if (q) {
    filtered = filtered.filter(
      (x) =>
        String(x.nama || '').toLowerCase().includes(q) ||
        String(x.sku || '').toLowerCase().includes(q) ||
        String(x.kategori || '').toLowerCase().includes(q)
    );
  }

  return { ringkasan, items: filtered.slice(0, limit), total: filtered.length };
}

export async function handleGudangTransfer(ctx: TenantContext) {
  const p = ctx.payload;
  const arah = p.arah === 'toko_ke_gudang' ? 'toko_ke_gudang' : 'gudang_ke_toko';
  if (arah === 'toko_ke_gudang' && ctx.user.role === 'kasir') {
    throw new AppError(KODE.FORBIDDEN, 'Kasir hanya diizinkan melakukan transfer dari Gudang ke Toko.');
  }
  const rawItems = p.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) throw new AppError(KODE.VALIDATION, 'Daftar barang transfer wajib diisi.');
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id);

  const asal = arah === 'gudang_ke_toko' ? 'gudang' : 'toko';
  const tujuan = arah === 'gudang_ke_toko' ? 'toko' : 'gudang';
  const prodIds = Array.from(new Set((rawItems as Array<Record<string, unknown>>).map((it) => String(it.produk_id || '')).filter(Boolean)));
  const [{ data: prods }, { data: vars }, { data: sats }] = await Promise.all([
    ctx.db.from('produk').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).in('id', prodIds),
    ctx.db.from('varian').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).in('produk_id', prodIds),
    ctx.db.from('satuan_konversi').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).in('produk_id', prodIds)
  ]);
  const prodMap = new Map((prods || []).map((pr) => [pr.id, pr]));
  const varMap = new Map((vars || []).map((v) => [v.id, v]));
  const satByProd = new Map<string, Array<Record<string, unknown>>>();
  for (const s of sats || []) { const arr = satByProd.get(s.produk_id) || []; arr.push(s); satByProd.set(s.produk_id, arr); }

  const noMutasi = await nextDocNumber(ctx.db, ctx.tenant.id, 'TRF', true);
  const itemsArsip: Array<Record<string, unknown>> = [];
  const kartuRows: Array<Record<string, unknown>> = [];
  const affectedParents = new Set<string>();
  let totalQtyDasar = 0;

  // Validasi semua item dulu
  for (let i = 0; i < rawItems.length; i++) {
    const it = rawItems[i] as Record<string, unknown>;
    const pr = prodMap.get(String(it.produk_id || ''));
    if (!pr) throw new AppError(KODE.NOT_FOUND, `Produk transfer #${i + 1} tidak ditemukan.`);
    let vr: Record<string, unknown> | null = null;
    if (pr.punya_varian) {
      vr = varMap.get(String(it.varian_id || '')) || null;
      if (!vr || vr.produk_id !== pr.id) throw new AppError(KODE.VALIDATION, `Produk "${pr.nama}" memerlukan varian.`);
    }
    const qty = roundQty(it.qty);
    if (qty <= 0) throw new AppError(KODE.VALIDATION, `Qty transfer "${pr.nama}" harus > 0.`);
    const satDasar = String(pr.satuan_dasar || 'PCS').toUpperCase();
    const satuan = cleanText(it.satuan || satDasar, 30).toUpperCase();
    let faktor = 1;
    if (satuan !== satDasar) {
      const mSat = (satByProd.get(pr.id) || []).find((s) => String(s.satuan).toUpperCase() === satuan);
      if (mSat) faktor = Math.max(0.001, roundQty(mSat.faktor));
    }
    const qtyD = roundQty(qty * faktor);
    const target = vr || pr;
    const cur = readStockLocation(target);
    const availAsal = asal === 'gudang' ? cur.stok_gudang : cur.stok_toko;
    if (availAsal < qtyD) {
      throw new AppError(KODE.STOK_KURANG, `Stok ${asal} "${pr.nama}" tidak cukup (tersedia ${availAsal}, diminta ${qtyD}).`);
    }

    const nt = asal === 'toko' ? roundQty(cur.stok_toko - qtyD) : roundQty(cur.stok_toko + qtyD);
    const ng = asal === 'gudang' ? roundQty(cur.stok_gudang - qtyD) : roundQty(cur.stok_gudang + qtyD);
    const ntot = roundQty(nt + ng);
    target.stok_toko = nt; target.stok_gudang = ng; target.stok = ntot;

    if (vr) {
      await ctx.db.from('varian').update({ stok: ntot, stok_toko: nt, stok_gudang: ng }).eq('tenant_id', ctx.tenant.id).eq('id', vr.id);
      affectedParents.add(pr.id);
    } else {
      await ctx.db.from('produk').update({ stok: ntot, stok_toko: nt, stok_gudang: ng }).eq('tenant_id', ctx.tenant.id).eq('id', pr.id);
    }

    const hppRef = toIntRp(target.hpp);
    kartuRows.push(
      { id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: pr.id, varian_id: vr ? vr.id : '', tipe: 'transfer_keluar', qty: -qtyD, saldo: ntot, hpp: hppRef, ref_id: noMutasi, user_id: ctx.user.id, keterangan: `Transfer ${asal} -> ${tujuan} (${noMutasi})`, lokasi: asal, saldo_toko: nt, saldo_gudang: ng, created_by: ctx.user.id },
      { id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: pr.id, varian_id: vr ? vr.id : '', tipe: 'transfer_masuk', qty: qtyD, saldo: ntot, hpp: hppRef, ref_id: noMutasi, user_id: ctx.user.id, keterangan: `Transfer ${asal} -> ${tujuan} (${noMutasi})`, lokasi: tujuan, saldo_toko: nt, saldo_gudang: ng, created_by: ctx.user.id }
    );

    totalQtyDasar = roundQty(totalQtyDasar + qtyD);
    itemsArsip.push({
      produk_id: pr.id, varian_id: vr ? vr.id : '', nama: vr ? `${pr.nama} - ${vr.nama_varian}` : pr.nama,
      satuan, faktor, qty, qty_dasar: qtyD,
      stok_toko_sebelum: cur.stok_toko, stok_toko_sesudah: nt,
      stok_gudang_sebelum: cur.stok_gudang, stok_gudang_sesudah: ng
    });
  }

  await syncParentVariantStock(ctx, affectedParents);
  if (kartuRows.length > 0) await ctx.db.from('kartu_stok').insert(kartuRows);

  const mtsId = generateSortableId('mts');
  const { data: mutasi, error } = await ctx.db.from('mutasi_lokasi').insert({
    id: mtsId, tenant_id: ctx.tenant.id, no_mutasi: noMutasi, tanggal: new Date().toISOString(),
    arah, asal, tujuan, pembawa: cleanText(p.pembawa, 100), catatan: cleanText(p.catatan, 300),
    total_item: itemsArsip.length, total_qty_dasar: totalQtyDasar, items_json: itemsArsip,
    status: 'selesai', created_by: ctx.user.id
  }).select('*').single();
  if (error || !mutasi) throw new AppError(KODE.SERVER, error?.message || 'Gagal menyimpan transfer stok.');

  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'gudang_transfer', 'GUDANG', noMutasi, { arah, total_item: itemsArsip.length });
  return {
    pesan: `Transfer stok ${noMutasi} berhasil diproses.`,
    mutasi: { ...mutasi, tanggal: formatWib(mutasi.tanggal), created_at: formatWib(mutasi.created_at), petugas_nama: ctx.user.nama, items: itemsArsip }
  };
}

export async function handleGudangTransferList(ctx: TenantContext) {
  const p = ctx.payload;
  const limit = Math.min(200, Math.max(1, parseInt(String(p.limit || 50), 10) || 50));
  let query = ctx.db.from('mutasi_lokasi').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('tanggal', { ascending: false });
  if (p.arah) query = query.eq('arah', String(p.arah));
  if (p.dari && /^\d{4}-\d{2}-\d{2}$/.test(String(p.dari))) query = query.gte('tanggal', wibDayRangeIso(String(p.dari)).startIso);
  if (p.sampai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.sampai))) query = query.lte('tanggal', wibDayRangeIso(String(p.sampai)).endIso);

  const [{ data: rows, error }, { data: users }] = await Promise.all([
    query,
    ctx.db.from('users').select('id, nama').eq('tenant_id', ctx.tenant.id)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const uMap = new Map((users || []).map((u) => [u.id, u.nama]));
  const q = cleanText(p.q, 100).toLowerCase();
  let list = (rows || []).map((r) => ({
    ...r,
    tanggal: formatWib(r.tanggal),
    void_at: r.void_at ? formatWib(r.void_at) : '',
    items: Array.isArray(r.items_json) ? r.items_json : [],
    petugas_nama: uMap.get(r.created_by) || '-',
    void_oleh_nama: r.void_oleh ? (uMap.get(r.void_oleh) || '-') : ''
  }));
  if (q) {
    list = list.filter(
      (r) =>
        String(r.no_mutasi || '').toLowerCase().includes(q) ||
        String(r.pembawa || '').toLowerCase().includes(q) ||
        String(r.catatan || '').toLowerCase().includes(q) ||
        JSON.stringify(r.items).toLowerCase().includes(q)
    );
  }
  return { items: list.slice(0, limit), total: list.length };
}

export async function handleGudangTransferVoid(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const id = requireText(ctx.payload.id, 'ID Transfer', 3, 80);
  const alasan = requireText(ctx.payload.alasan, 'Alasan Void', 4, 300);

  const { data: mutasi } = await ctx.db.from('mutasi_lokasi').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!mutasi) throw new AppError(KODE.NOT_FOUND, 'Dokumen transfer tidak ditemukan.');
  if (mutasi.status === 'void') throw new AppError(KODE.CONFLICT, 'Transfer ini sudah dibatalkan (void).');
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id, mutasi.tanggal);
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id);

  const items = Array.isArray(mutasi.items_json) ? (mutasi.items_json as Array<Record<string, unknown>>) : [];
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
    const availTujuan = mutasi.tujuan === 'gudang' ? cur.stok_gudang : cur.stok_toko;
    if (availTujuan < qtyD) {
      throw new AppError(KODE.STOK_KURANG, `Stok ${mutasi.tujuan} "${it.nama}" tidak cukup untuk membatalkan transfer.`);
    }
    const nt = mutasi.tujuan === 'toko' ? roundQty(cur.stok_toko - qtyD) : roundQty(cur.stok_toko + qtyD);
    const ng = mutasi.tujuan === 'gudang' ? roundQty(cur.stok_gudang - qtyD) : roundQty(cur.stok_gudang + qtyD);
    const ntot = roundQty(nt + ng);
    if (isVar) {
      await ctx.db.from('varian').update({ stok: ntot, stok_toko: nt, stok_gudang: ng }).eq('tenant_id', ctx.tenant.id).eq('id', target.id);
      affectedParents.add(String(it.produk_id));
    } else {
      await ctx.db.from('produk').update({ stok: ntot, stok_toko: nt, stok_gudang: ng }).eq('tenant_id', ctx.tenant.id).eq('id', target.id);
    }
    kartuRows.push(
      { id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: it.produk_id, varian_id: it.varian_id || '', tipe: 'void', qty: -qtyD, saldo: ntot, hpp: toIntRp(target.hpp), ref_id: mutasi.no_mutasi, user_id: ctx.user.id, keterangan: `Void transfer ${mutasi.no_mutasi}: ${alasan}`, lokasi: mutasi.tujuan, saldo_toko: nt, saldo_gudang: ng, created_by: ctx.user.id },
      { id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: it.produk_id, varian_id: it.varian_id || '', tipe: 'void', qty: qtyD, saldo: ntot, hpp: toIntRp(target.hpp), ref_id: mutasi.no_mutasi, user_id: ctx.user.id, keterangan: `Void transfer ${mutasi.no_mutasi}: ${alasan}`, lokasi: mutasi.asal, saldo_toko: nt, saldo_gudang: ng, created_by: ctx.user.id }
    );
  }

  await syncParentVariantStock(ctx, affectedParents);
  if (kartuRows.length > 0) await ctx.db.from('kartu_stok').insert(kartuRows);
  await ctx.db.from('mutasi_lokasi').update({ status: 'void', void_alasan: alasan, void_oleh: ctx.user.id, void_at: new Date().toISOString() }).eq('tenant_id', ctx.tenant.id).eq('id', id);
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'gudang_transfer_void', 'GUDANG', mutasi.no_mutasi, { alasan });
  return { pesan: `Transfer ${mutasi.no_mutasi} berhasil dibatalkan.` };
}

// ----------------------------------------------------------------------------
// BARANG RUSAK & KLAIM SUPPLIER
// ----------------------------------------------------------------------------

function maskRusakForRole(r: Record<string, unknown>, isOwner: boolean, uMap: Map<string, string>) {
  return {
    ...r,
    tanggal: formatWib(r.tanggal as string),
    disetujui_at: r.disetujui_at ? formatWib(r.disetujui_at as string) : '',
    klaim_at: r.klaim_at ? formatWib(r.klaim_at as string) : '',
    hpp: isOwner ? toIntRp(r.hpp) : null,
    nilai_kerugian: isOwner ? toIntRp(r.nilai_kerugian) : null,
    penyetuju_nama: r.disetujui_oleh ? (uMap.get(String(r.disetujui_oleh)) || '-') : ''
  };
}

export async function handleRusakList(ctx: TenantContext) {
  const p = ctx.payload;
  const isOwner = ctx.user.role === 'owner';
  const limit = Math.min(300, Math.max(1, parseInt(String(p.limit || 100), 10) || 100));

  let query = ctx.db.from('barang_rusak').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('tanggal', { ascending: false });
  if (p.status) query = query.eq('status', String(p.status));
  if (p.lokasi === 'toko' || p.lokasi === 'gudang') query = query.eq('lokasi', String(p.lokasi));
  if (p.tindak_lanjut) query = query.eq('tindak_lanjut', String(p.tindak_lanjut));
  if (p.dari && /^\d{4}-\d{2}-\d{2}$/.test(String(p.dari))) query = query.gte('tanggal', wibDayRangeIso(String(p.dari)).startIso);
  if (p.sampai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.sampai))) query = query.lte('tanggal', wibDayRangeIso(String(p.sampai)).endIso);

  const [{ data: rows, error }, { data: users }] = await Promise.all([
    query,
    ctx.db.from('users').select('id, nama').eq('tenant_id', ctx.tenant.id)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const uMap = new Map((users || []).map((u) => [u.id, u.nama]));
  const q = cleanText(p.q, 100).toLowerCase();
  let filtered = (rows || []).filter(
    (r) =>
      !q ||
      String(r.no_rusak || '').toLowerCase().includes(q) ||
      String(r.nama || '').toLowerCase().includes(q) ||
      String(r.keterangan || '').toLowerCase().includes(q)
  );

  const ringkasan = {
    total_laporan: filtered.length,
    diajukan: filtered.filter((r) => r.status === 'diajukan').length,
    disetujui: filtered.filter((r) => r.status === 'disetujui').length,
    klaim_menunggu: filtered.filter((r) => r.status === 'disetujui' && r.tindak_lanjut === 'klaim_supplier' && !r.klaim_status).length,
    total_kerugian: isOwner ? filtered.filter((r) => r.status === 'disetujui').reduce((s, r) => s + toIntRp(r.nilai_kerugian), 0) : null
  };

  return { ringkasan, items: filtered.slice(0, limit).map((r) => maskRusakForRole(r, isOwner, uMap)), total: filtered.length };
}

async function applyRusakStockDeduction(ctx: TenantContext, rec: Record<string, unknown>, allowMinus: boolean) {
  const isVar = Boolean(rec.varian_id);
  const { data: target } = isVar
    ? await ctx.db.from('varian').select('*').eq('tenant_id', ctx.tenant.id).eq('id', String(rec.varian_id)).maybeSingle()
    : await ctx.db.from('produk').select('*').eq('tenant_id', ctx.tenant.id).eq('id', String(rec.produk_id)).maybeSingle();
  if (!target) throw new AppError(KODE.NOT_FOUND, 'Produk/varian barang rusak tidak ditemukan.');

  const cur = readStockLocation(target);
  const qtyD = roundQty(rec.qty_dasar);
  const lok = rec.lokasi === 'gudang' ? 'gudang' : 'toko';
  const avail = lok === 'gudang' ? cur.stok_gudang : cur.stok_toko;
  if (!allowMinus && avail < qtyD) {
    throw new AppError(KODE.STOK_KURANG, `Stok ${lok} "${rec.nama}" tidak cukup (tersedia ${avail}, rusak ${qtyD}).`);
  }
  const nt = lok === 'toko' ? roundQty(cur.stok_toko - qtyD) : cur.stok_toko;
  const ng = lok === 'gudang' ? roundQty(cur.stok_gudang - qtyD) : cur.stok_gudang;
  const ntot = roundQty(nt + ng);
  if (isVar) {
    await ctx.db.from('varian').update({ stok: ntot, stok_toko: nt, stok_gudang: ng }).eq('tenant_id', ctx.tenant.id).eq('id', target.id);
    await syncParentVariantStock(ctx, [String(rec.produk_id)]);
  } else {
    await ctx.db.from('produk').update({ stok: ntot, stok_toko: nt, stok_gudang: ng }).eq('tenant_id', ctx.tenant.id).eq('id', target.id);
  }
  await ctx.db.from('kartu_stok').insert({
    id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: rec.produk_id, varian_id: rec.varian_id || '',
    tipe: 'rusak', qty: -qtyD, saldo: ntot, hpp: toIntRp(target.hpp), ref_id: rec.no_rusak, user_id: ctx.user.id,
    keterangan: `Barang rusak (${rec.kategori_rusak}): ${rec.keterangan}`, lokasi: lok, saldo_toko: nt, saldo_gudang: ng, created_by: ctx.user.id
  });
}

export async function handleRusakCreate(ctx: TenantContext) {
  const p = ctx.payload;
  const prodId = requireText(p.produk_id, 'Produk', 3, 80);
  const qty = roundQty(p.qty);
  if (qty <= 0) throw new AppError(KODE.VALIDATION, 'Qty barang rusak harus > 0.');
  const keterangan = requireText(p.keterangan, 'Keterangan Kerusakan', 3, 400);
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id);

  const [{ data: pr }, peng] = await Promise.all([
    ctx.db.from('produk').select('*').eq('tenant_id', ctx.tenant.id).eq('id', prodId).eq('deleted', false).maybeSingle(),
    getPengaturanMap(ctx.db, ctx.tenant.id)
  ]);
  if (!pr) throw new AppError(KODE.NOT_FOUND, 'Produk tidak ditemukan.');

  let vr: Record<string, unknown> | null = null;
  if (pr.punya_varian) {
    const vid = requireText(p.varian_id, 'Varian', 3, 80);
    const { data: vRow } = await ctx.db.from('varian').select('*').eq('tenant_id', ctx.tenant.id).eq('id', vid).eq('deleted', false).maybeSingle();
    if (!vRow || vRow.produk_id !== pr.id) throw new AppError(KODE.NOT_FOUND, 'Varian tidak ditemukan.');
    vr = vRow;
  }

  const satDasar = String(pr.satuan_dasar || 'PCS').toUpperCase();
  const satuan = cleanText(p.satuan || satDasar, 30).toUpperCase();
  let faktor = 1;
  if (satuan !== satDasar) {
    const { data: mSat } = await ctx.db.from('satuan_konversi').select('faktor').eq('tenant_id', ctx.tenant.id).eq('produk_id', pr.id).eq('satuan', satuan).eq('deleted', false).maybeSingle();
    if (mSat) faktor = Math.max(0.001, roundQty(mSat.faktor));
  }
  const qtyDasar = roundQty(qty * faktor);
  const lokasi = p.lokasi === 'gudang' ? 'gudang' : 'toko';
  const hppDasar = toIntRp(vr ? vr.hpp : pr.hpp);
  const nilaiKerugian = Math.round(hppDasar * qtyDasar);
  const autoApprove = ctx.user.role === 'owner' || ctx.user.role === 'admin';
  const noRusak = await nextDocNumber(ctx.db, ctx.tenant.id, 'RSK', true);
  const id = generateSortableId('rsk');
  const nowIso = new Date().toISOString();

  const rowData = {
    id, tenant_id: ctx.tenant.id, no_rusak: noRusak, tanggal: nowIso, produk_id: pr.id, varian_id: vr ? String(vr.id) : '',
    nama: vr ? `${pr.nama} - ${vr.nama_varian}` : pr.nama, satuan, faktor, qty, qty_dasar: qtyDasar, lokasi,
    kategori_rusak: cleanText(p.kategori_rusak || 'Pecah / Rusak Fisik', 80),
    tindak_lanjut: p.tindak_lanjut === 'klaim_supplier' ? 'klaim_supplier' : 'write_off',
    hpp: hppDasar, nilai_kerugian: nilaiKerugian, foto_url: cleanText(p.foto_url, 500), keterangan,
    status: autoApprove ? 'disetujui' : 'diajukan',
    pelapor_id: ctx.user.id, pelapor_nama: ctx.user.nama,
    disetujui_oleh: autoApprove ? ctx.user.id : '', disetujui_at: autoApprove ? nowIso : null, created_by: ctx.user.id
  };

  if (autoApprove) await applyRusakStockDeduction(ctx, rowData, peng.stok_minus === true);

  const { data: saved, error } = await ctx.db.from('barang_rusak').insert(rowData).select('*').single();
  if (error || !saved) throw new AppError(KODE.SERVER, error?.message || 'Gagal mencatat barang rusak.');
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'rusak_create', 'GUDANG', noRusak, { status: saved.status, qty_dasar: qtyDasar });
  return {
    pesan: autoApprove ? `Laporan barang rusak ${noRusak} disetujui & stok dipotong.` : `Laporan barang rusak ${noRusak} diajukan untuk persetujuan.`,
    item: maskRusakForRole(saved, ctx.user.role === 'owner', new Map([[ctx.user.id, ctx.user.nama]]))
  };
}

export async function handleRusakApprove(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id, 'ID Barang Rusak', 3, 80);
  const { data: rec } = await ctx.db.from('barang_rusak').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!rec) throw new AppError(KODE.NOT_FOUND, 'Laporan barang rusak tidak ditemukan.');
  if (rec.status !== 'diajukan') throw new AppError(KODE.CONFLICT, 'Laporan sudah diproses sebelumnya.');
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id);
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id, rec.tanggal);

  const peng = await getPengaturanMap(ctx.db, ctx.tenant.id);
  await applyRusakStockDeduction(ctx, rec, peng.stok_minus === true);
  const { data: updated } = await ctx.db
    .from('barang_rusak')
    .update({ status: 'disetujui', disetujui_oleh: ctx.user.id, disetujui_at: new Date().toISOString() })
    .eq('tenant_id', ctx.tenant.id)
    .eq('id', id)
    .select('*')
    .single();
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'rusak_approve', 'GUDANG', rec.no_rusak, {});
  return { pesan: `Laporan ${rec.no_rusak} disetujui & stok dipotong.`, item: maskRusakForRole(updated || rec, ctx.user.role === 'owner', new Map([[ctx.user.id, ctx.user.nama]])) };
}

export async function handleRusakReject(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id, 'ID Barang Rusak', 3, 80);
  const alasan = cleanText(ctx.payload.alasan, 300);
  const { data: rec } = await ctx.db.from('barang_rusak').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!rec) throw new AppError(KODE.NOT_FOUND, 'Laporan barang rusak tidak ditemukan.');
  if (rec.status !== 'diajukan') throw new AppError(KODE.CONFLICT, 'Laporan sudah diproses sebelumnya.');

  const ketBaru = alasan ? `${rec.keterangan} [Ditolak: ${alasan}]` : rec.keterangan;
  const { data: updated } = await ctx.db
    .from('barang_rusak')
    .update({ status: 'ditolak', keterangan: ketBaru, disetujui_oleh: ctx.user.id, disetujui_at: new Date().toISOString() })
    .eq('tenant_id', ctx.tenant.id)
    .eq('id', id)
    .select('*')
    .single();
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'rusak_reject', 'GUDANG', rec.no_rusak, { alasan });
  return { pesan: `Laporan ${rec.no_rusak} ditolak.`, item: maskRusakForRole(updated || rec, ctx.user.role === 'owner', new Map([[ctx.user.id, ctx.user.nama]])) };
}

export async function handleRusakSelesaikanKlaim(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id, 'ID Barang Rusak', 3, 80);
  const hasil = ctx.payload.hasil === 'diganti_barang' ? 'diganti_barang' : ctx.payload.hasil === 'ditolak_supplier' ? 'ditolak_supplier' : '';
  if (!hasil) throw new AppError(KODE.VALIDATION, 'Hasil klaim harus diganti_barang atau ditolak_supplier.');
  const catatan = cleanText(ctx.payload.catatan, 300);

  const { data: rec } = await ctx.db.from('barang_rusak').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!rec) throw new AppError(KODE.NOT_FOUND, 'Laporan barang rusak tidak ditemukan.');
  if (rec.status !== 'disetujui' || rec.tindak_lanjut !== 'klaim_supplier' || rec.klaim_status) {
    throw new AppError(KODE.CONFLICT, 'Laporan ini tidak dalam status menunggu klaim supplier.');
  }
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id);

  const patch: Record<string, unknown> = { klaim_status: hasil, klaim_at: new Date().toISOString(), klaim_catatan: catatan };
  if (hasil === 'diganti_barang') {
    const lokTujuan = ctx.payload.lokasi_tujuan === 'gudang' ? 'gudang' : ctx.payload.lokasi_tujuan === 'toko' ? 'toko' : (rec.lokasi === 'gudang' ? 'gudang' : 'toko');
    const isVar = Boolean(rec.varian_id);
    const { data: target } = isVar
      ? await ctx.db.from('varian').select('*').eq('tenant_id', ctx.tenant.id).eq('id', rec.varian_id).maybeSingle()
      : await ctx.db.from('produk').select('*').eq('tenant_id', ctx.tenant.id).eq('id', rec.produk_id).maybeSingle();
    if (target) {
      const cur = readStockLocation(target);
      const qtyD = roundQty(rec.qty_dasar);
      const nt = lokTujuan === 'toko' ? roundQty(cur.stok_toko + qtyD) : cur.stok_toko;
      const ng = lokTujuan === 'gudang' ? roundQty(cur.stok_gudang + qtyD) : cur.stok_gudang;
      const ntot = roundQty(nt + ng);
      if (isVar) {
        await ctx.db.from('varian').update({ stok: ntot, stok_toko: nt, stok_gudang: ng }).eq('tenant_id', ctx.tenant.id).eq('id', target.id);
        await syncParentVariantStock(ctx, [rec.produk_id]);
      } else {
        await ctx.db.from('produk').update({ stok: ntot, stok_toko: nt, stok_gudang: ng }).eq('tenant_id', ctx.tenant.id).eq('id', target.id);
      }
      await ctx.db.from('kartu_stok').insert({
        id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: rec.produk_id, varian_id: rec.varian_id || '',
        tipe: 'klaim_ganti', qty: qtyD, saldo: ntot, hpp: toIntRp(target.hpp), ref_id: rec.no_rusak, user_id: ctx.user.id,
        keterangan: `Penggantian klaim supplier ${rec.no_rusak}${catatan ? ': ' + catatan : ''}`, lokasi: lokTujuan, saldo_toko: nt, saldo_gudang: ng, created_by: ctx.user.id
      });
    }
    patch.nilai_kerugian = 0;
  } else {
    patch.tindak_lanjut = 'write_off';
  }

  const { data: updated } = await ctx.db.from('barang_rusak').update(patch).eq('tenant_id', ctx.tenant.id).eq('id', id).select('*').single();
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'rusak_klaim_selesai', 'GUDANG', rec.no_rusak, { hasil });
  return { pesan: `Klaim supplier ${rec.no_rusak} diselesaikan (${hasil}).`, item: maskRusakForRole(updated || rec, ctx.user.role === 'owner', new Map([[ctx.user.id, ctx.user.nama]])) };
}

// ----------------------------------------------------------------------------
// KARTU STOK & OPNAME
// ----------------------------------------------------------------------------

export async function handleKartuStokList(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const p = ctx.payload;
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const limit = Math.min(500, Math.max(1, parseInt(String(p.limit || 50), 10) || 50));

  let query = ctx.db.from('kartu_stok').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('created_at', { ascending: false });
  if (p.produk_id) query = query.eq('produk_id', String(p.produk_id));
  if (p.varian_id) query = query.eq('varian_id', String(p.varian_id));
  if (p.tipe) query = query.eq('tipe', String(p.tipe));
  if (p.lokasi === 'toko' || p.lokasi === 'gudang') query = query.eq('lokasi', String(p.lokasi));
  if (p.dari && /^\d{4}-\d{2}-\d{2}$/.test(String(p.dari))) query = query.gte('created_at', wibDayRangeIso(String(p.dari)).startIso);
  if (p.sampai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.sampai))) query = query.lte('created_at', wibDayRangeIso(String(p.sampai)).endIso);

  const [{ data: rows, error }, { data: prods }, { data: vars }, { data: users }] = await Promise.all([
    query,
    ctx.db.from('produk').select('id, nama, sku, satuan_dasar, deleted').eq('tenant_id', ctx.tenant.id),
    ctx.db.from('varian').select('id, nama_varian').eq('tenant_id', ctx.tenant.id),
    ctx.db.from('users').select('id, nama').eq('tenant_id', ctx.tenant.id)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const prodMap = new Map((prods || []).map((pr) => [pr.id, pr]));
  const varMap = new Map((vars || []).map((v) => [v.id, v.nama_varian]));
  const uMap = new Map((users || []).map((u) => [u.id, u.nama]));
  const hideDeleted = Boolean(p.sembunyikan_terhapus);
  const q = cleanText(p.q, 100).toLowerCase();

  let list = (rows || [])
    .filter((r) => {
      if (!hideDeleted) return true;
      const pr = prodMap.get(r.produk_id);
      return Boolean(pr && !pr.deleted);
    })
    .map((r) => {
      const pr = prodMap.get(r.produk_id);
      return {
        id: r.id, created_at: formatWib(r.created_at), produk_id: r.produk_id,
        produk_nama: pr ? pr.nama : '(Produk Terhapus)', produk_sku: pr ? pr.sku : '',
        satuan_dasar: pr ? pr.satuan_dasar : 'PCS', varian_id: r.varian_id || '',
        varian_nama: r.varian_id ? (varMap.get(r.varian_id) || '') : '',
        tipe: r.tipe, lokasi: r.lokasi || 'toko', qty: roundQty(r.qty),
        saldo: roundQty(r.saldo), saldo_toko: roundQty(r.saldo_toko), saldo_gudang: roundQty(r.saldo_gudang),
        hpp: toIntRp(r.hpp), ref_id: r.ref_id, user_id: r.user_id,
        petugas_nama: uMap.get(r.user_id) || '-', keterangan: r.keterangan
      };
    });

  if (q) {
    list = list.filter(
      (x) =>
        x.produk_nama.toLowerCase().includes(q) ||
        x.produk_sku.toLowerCase().includes(q) ||
        x.ref_id.toLowerCase().includes(q) ||
        x.keterangan.toLowerCase().includes(q)
    );
  }
  return { items: list.slice((page - 1) * limit, page * limit), total: list.length, page, limit };
}

export async function handleKartuStokDelete(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const id = requireText(ctx.payload.id, 'ID Kartu Stok', 3, 80);
  const { data: row } = await ctx.db.from('kartu_stok').select('id').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!row) throw new AppError(KODE.NOT_FOUND, 'Baris kartu stok tidak ditemukan.');
  await ctx.db.from('kartu_stok').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('id', id);
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'kartu_stok_hapus', 'STOK', id, {});
  return { pesan: 'Riwayat kartu stok berhasil dihapus.' };
}

export async function handleKartuStokBersihkanSampah(ctx: TenantContext) {
  assertRole(ctx.user, ['owner']);
  const [{ data: activeProds }, { data: ksRows }] = await Promise.all([
    ctx.db.from('produk').select('id').eq('tenant_id', ctx.tenant.id).eq('deleted', false),
    ctx.db.from('kartu_stok').select('id, produk_id').eq('tenant_id', ctx.tenant.id).eq('deleted', false)
  ]);
  const activeSet = new Set((activeProds || []).map((p) => p.id));
  const orphanIds = (ksRows || []).filter((k) => !activeSet.has(k.produk_id)).map((k) => k.id);
  if (orphanIds.length > 0) {
    for (let i = 0; i < orphanIds.length; i += 200) {
      await ctx.db.from('kartu_stok').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).in('id', orphanIds.slice(i, i + 200));
    }
  }
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'kartu_stok_bersihkan', 'STOK', 'cleanup', { total_dibersihkan: orphanIds.length });
  return { pesan: `${orphanIds.length} baris kartu stok sampah berhasil dibersihkan.`, total_dibersihkan: orphanIds.length };
}

export async function handleOpnameList(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const p = ctx.payload;
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const limit = Math.min(500, Math.max(1, parseInt(String(p.limit || 50), 10) || 50));

  let query = ctx.db.from('opname').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('tanggal', { ascending: false });
  if (p.status) query = query.eq('status', String(p.status));
  if (p.produk_id) query = query.eq('produk_id', String(p.produk_id));
  if (p.dari && /^\d{4}-\d{2}-\d{2}$/.test(String(p.dari))) query = query.gte('tanggal', wibDayRangeIso(String(p.dari)).startIso);
  if (p.sampai && /^\d{4}-\d{2}-\d{2}$/.test(String(p.sampai))) query = query.lte('tanggal', wibDayRangeIso(String(p.sampai)).endIso);

  const [{ data: rows, error }, { data: prods }, { data: vars }, { data: users }] = await Promise.all([
    query,
    ctx.db.from('produk').select('id, nama, sku, satuan_dasar').eq('tenant_id', ctx.tenant.id),
    ctx.db.from('varian').select('id, nama_varian').eq('tenant_id', ctx.tenant.id),
    ctx.db.from('users').select('id, nama').eq('tenant_id', ctx.tenant.id)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const prodMap = new Map((prods || []).map((pr) => [pr.id, pr]));
  const varMap = new Map((vars || []).map((v) => [v.id, v.nama_varian]));
  const uMap = new Map((users || []).map((u) => [u.id, u.nama]));
  const q = cleanText(p.q, 100).toLowerCase();

  let list = (rows || []).map((r) => {
    const pr = prodMap.get(r.produk_id);
    return {
      id: r.id, no_opname: r.no_opname, tanggal: formatWib(r.tanggal), produk_id: r.produk_id,
      produk_nama: pr ? pr.nama : '-', produk_sku: pr ? pr.sku : '', satuan_dasar: pr ? pr.satuan_dasar : 'PCS',
      varian_id: r.varian_id || '', varian_nama: r.varian_id ? (varMap.get(r.varian_id) || '') : '',
      lokasi: r.lokasi || 'toko', qty_sistem: roundQty(r.qty_sistem), qty_fisik: roundQty(r.qty_fisik),
      selisih: roundQty(r.selisih), alasan: r.alasan, status: r.status, disetujui_oleh: r.disetujui_oleh || '',
      penyetuju_nama: r.disetujui_oleh ? (uMap.get(r.disetujui_oleh) || '-') : '',
      disetujui_at: r.disetujui_at ? formatWib(r.disetujui_at) : ''
    };
  });
  if (q) list = list.filter((x) => x.no_opname.toLowerCase().includes(q) || x.produk_nama.toLowerCase().includes(q) || x.alasan.toLowerCase().includes(q));
  return { items: list.slice((page - 1) * limit, page * limit), total: list.length, page, limit };
}

async function applyOpnameStock(ctx: TenantContext, rec: { produk_id: string; varian_id: string; lokasi: string; qty_fisik: number; no_opname: string; alasan: string }) {
  const isVar = Boolean(rec.varian_id);
  const { data: target } = isVar
    ? await ctx.db.from('varian').select('*').eq('tenant_id', ctx.tenant.id).eq('id', rec.varian_id).maybeSingle()
    : await ctx.db.from('produk').select('*').eq('tenant_id', ctx.tenant.id).eq('id', rec.produk_id).maybeSingle();
  if (!target) throw new AppError(KODE.NOT_FOUND, 'Produk/varian opname tidak ditemukan.');

  const cur = readStockLocation(target);
  const lok = rec.lokasi === 'gudang' ? 'gudang' : 'toko';
  const qtySistem = lok === 'gudang' ? cur.stok_gudang : cur.stok_toko;
  const selisih = roundQty(rec.qty_fisik - qtySistem);
  const nt = lok === 'toko' ? roundQty(rec.qty_fisik) : cur.stok_toko;
  const ng = lok === 'gudang' ? roundQty(rec.qty_fisik) : cur.stok_gudang;
  const ntot = roundQty(nt + ng);

  if (isVar) {
    await ctx.db.from('varian').update({ stok: ntot, stok_toko: nt, stok_gudang: ng }).eq('tenant_id', ctx.tenant.id).eq('id', target.id);
    await syncParentVariantStock(ctx, [rec.produk_id]);
  } else {
    await ctx.db.from('produk').update({ stok: ntot, stok_toko: nt, stok_gudang: ng }).eq('tenant_id', ctx.tenant.id).eq('id', target.id);
  }
  await ctx.db.from('kartu_stok').insert({
    id: generateSortableId('kst'), tenant_id: ctx.tenant.id, produk_id: rec.produk_id, varian_id: rec.varian_id || '',
    tipe: 'opname', qty: selisih, saldo: ntot, hpp: toIntRp(target.hpp), ref_id: rec.no_opname, user_id: ctx.user.id,
    keterangan: `Stok Opname ${rec.no_opname}: ${rec.alasan}`, lokasi: lok, saldo_toko: nt, saldo_gudang: ng, created_by: ctx.user.id
  });
  return { qtySistem, selisih };
}

export async function handleOpnameCreate(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const p = ctx.payload;
  const prodId = requireText(p.produk_id, 'Produk', 3, 80);
  const qtyFisik = roundQty(p.qty_fisik);
  if (p.qty_fisik === undefined || p.qty_fisik === null || qtyFisik < 0) throw new AppError(KODE.VALIDATION, 'Qty fisik opname wajib >= 0.');
  const alasan = requireText(p.alasan, 'Alasan Opname', 2, 300);
  const lokasi = p.lokasi === 'gudang' ? 'gudang' : 'toko';
  const langsungSetuju = p.langsung_setuju === true;
  if (langsungSetuju) await assertPeriodNotLocked(ctx.db, ctx.tenant.id);

  const { data: pr } = await ctx.db.from('produk').select('*').eq('tenant_id', ctx.tenant.id).eq('id', prodId).eq('deleted', false).maybeSingle();
  if (!pr) throw new AppError(KODE.NOT_FOUND, 'Produk tidak ditemukan.');

  let vr: Record<string, unknown> | null = null;
  if (pr.punya_varian) {
    const vid = requireText(p.varian_id, 'Varian', 3, 80);
    const { data: vRow } = await ctx.db.from('varian').select('*').eq('tenant_id', ctx.tenant.id).eq('id', vid).eq('deleted', false).maybeSingle();
    if (!vRow || vRow.produk_id !== pr.id) throw new AppError(KODE.NOT_FOUND, 'Varian tidak ditemukan.');
    vr = vRow;
  }

  const cur = readStockLocation(vr || pr);
  let qtySistem = lokasi === 'gudang' ? cur.stok_gudang : cur.stok_toko;
  let selisih = roundQty(qtyFisik - qtySistem);
  const noOpname = await nextDocNumber(ctx.db, ctx.tenant.id, 'OP', true);
  const id = generateSortableId('opn');
  const nowIso = new Date().toISOString();

  if (langsungSetuju) {
    const res = await applyOpnameStock(ctx, { produk_id: pr.id, varian_id: vr ? String(vr.id) : '', lokasi, qty_fisik: qtyFisik, no_opname: noOpname, alasan });
    qtySistem = res.qtySistem;
    selisih = res.selisih;
  }

  const status = langsungSetuju ? 'disetujui' : 'draft';
  const { error } = await ctx.db.from('opname').insert({
    id, tenant_id: ctx.tenant.id, no_opname: noOpname, tanggal: nowIso, produk_id: pr.id, varian_id: vr ? String(vr.id) : '',
    lokasi, qty_sistem: qtySistem, qty_fisik: qtyFisik, selisih, alasan, status,
    disetujui_oleh: langsungSetuju ? ctx.user.id : '', disetujui_at: langsungSetuju ? nowIso : null, created_by: ctx.user.id
  });
  if (error) throw new AppError(KODE.SERVER, error.message);

  if (langsungSetuju) await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'opname_approve', 'OPNAME', noOpname, { selisih, lokasi });
  return { pesan: langsungSetuju ? `Stok opname ${noOpname} disetujui & stok disesuaikan.` : `Draft opname ${noOpname} tersimpan.`, no_opname: noOpname, id, status };
}

export async function handleOpnameApprove(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id, 'ID Opname', 3, 80);
  const { data: op } = await ctx.db.from('opname').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle();
  if (!op) throw new AppError(KODE.NOT_FOUND, 'Dokumen opname tidak ditemukan.');
  if (op.status !== 'draft') throw new AppError(KODE.CONFLICT, 'Opname ini sudah disetujui sebelumnya.');
  await assertPeriodNotLocked(ctx.db, ctx.tenant.id);

  const { qtySistem, selisih } = await applyOpnameStock(ctx, {
    produk_id: op.produk_id, varian_id: op.varian_id || '', lokasi: op.lokasi || 'toko',
    qty_fisik: roundQty(op.qty_fisik), no_opname: op.no_opname, alasan: op.alasan
  });

  await ctx.db.from('opname').update({
    qty_sistem: qtySistem, selisih, status: 'disetujui', disetujui_oleh: ctx.user.id, disetujui_at: new Date().toISOString()
  }).eq('tenant_id', ctx.tenant.id).eq('id', id);
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'opname_approve', 'OPNAME', op.no_opname, { selisih });
  return { pesan: `Stok opname ${op.no_opname} berhasil disetujui.`, no_opname: op.no_opname };
}
