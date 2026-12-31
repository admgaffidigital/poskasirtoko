/**
 * mitra.ts — Handler Pelanggan & Supplier Multi-Tenant
 */

import {
  AppError,
  KODE,
  assertRole,
  auditLog,
  cleanText,
  formatWib,
  getPengaturanMap,
  nextDocNumber,
  normalizeHp,
  requireText,
  toIntRp,
  type TenantContext
} from '../../_shared/db.ts';
import { generateSortableId } from '../../_shared/crypto.ts';

// ----------------------------------------------------------------------------
// PELANGGAN
// ----------------------------------------------------------------------------

export async function handlePelangganList(ctx: TenantContext) {
  const p = ctx.payload;
  const aktifSaja = p.aktif_saja !== false;
  const semua = Boolean(p.semua);
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const limit = Math.min(500, Math.max(1, parseInt(String(p.limit || (semua ? 500 : 50)), 10) || 50));

  const [{ data: pelRows, error }, { data: ptRows }] = await Promise.all([
    ctx.db.from('pelanggan').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('nama', { ascending: true }),
    ctx.db.from('piutang').select('pelanggan_id, sisa, status').eq('tenant_id', ctx.tenant.id).eq('deleted', false).neq('status', 'lunas')
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const piutangMap = new Map<string, number>();
  for (const pt of ptRows || []) {
    piutangMap.set(pt.pelanggan_id, (piutangMap.get(pt.pelanggan_id) || 0) + toIntRp(pt.sisa));
  }

  const tipeFilter = cleanText(p.tipe, 20).toLowerCase();
  const levelFilter = cleanText(p.level, 30).toLowerCase();
  const q = cleanText(p.cari || p.q, 100).toLowerCase();

  let list = (pelRows || []).map((row) => {
    const limitKredit = toIntRp(row.limit_kredit);
    const piutangBerjalan = piutangMap.get(row.id) || 0;
    return {
      ...row,
      limit_kredit: limitKredit,
      tempo_hari: Math.round(Number(row.tempo_hari) || 30),
      poin: toIntRp(row.poin),
      total_belanja: toIntRp(row.total_belanja),
      saldo_deposit: toIntRp(row.saldo_deposit),
      piutang_berjalan: piutangBerjalan,
      sisa_limit: Math.max(0, limitKredit - piutangBerjalan),
      created_at: formatWib(row.created_at),
      updated_at: formatWib(row.updated_at)
    };
  });

  if (aktifSaja) list = list.filter((it) => it.aktif !== false);
  if (tipeFilter) list = list.filter((it) => String(it.tipe || '').toLowerCase() === tipeFilter);
  if (levelFilter) list = list.filter((it) => String(it.level || '').toLowerCase() === levelFilter);
  if (q) {
    list = list.filter(
      (it) =>
        String(it.nama || '').toLowerCase().includes(q) ||
        String(it.kode || '').toLowerCase().includes(q) ||
        String(it.hp || '').toLowerCase().includes(q) ||
        String(it.alamat || '').toLowerCase().includes(q)
    );
  }

  const total = list.length;
  const items = semua ? list : list.slice((page - 1) * limit, page * limit);
  return { items, total, page, limit };
}

export async function handlePelangganDetail(ctx: TenantContext) {
  const id = requireText(ctx.payload.id, 'ID Pelanggan', 3, 80);
  const [
    { data: pel },
    { data: ptRows },
    { data: pjlRows },
    { data: poinRows },
    { data: tukarRows },
    { data: hadRows },
    { data: depRows },
    { data: retRows }
  ] = await Promise.all([
    ctx.db.from('pelanggan').select('*').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle(),
    ctx.db.from('piutang').select('*').eq('tenant_id', ctx.tenant.id).eq('pelanggan_id', id).eq('deleted', false).order('created_at', { ascending: false }),
    ctx.db.from('penjualan').select('*').eq('tenant_id', ctx.tenant.id).eq('pelanggan_id', id).eq('deleted', false).neq('status', 'pending').order('created_at', { ascending: false }).limit(15),
    ctx.db.from('poin_log').select('*').eq('tenant_id', ctx.tenant.id).eq('pelanggan_id', id).eq('deleted', false).order('created_at', { ascending: false }).limit(20),
    ctx.db.from('penukaran_hadiah').select('*').eq('tenant_id', ctx.tenant.id).eq('pelanggan_id', id).eq('deleted', false).order('created_at', { ascending: false }),
    ctx.db.from('hadiah').select('id, nama').eq('tenant_id', ctx.tenant.id).eq('deleted', false),
    ctx.db.from('deposit_log').select('*').eq('tenant_id', ctx.tenant.id).eq('pelanggan_id', id).eq('deleted', false).order('created_at', { ascending: false }).limit(20),
    ctx.db.from('retur').select('ref_id, no_retur, total, status').eq('tenant_id', ctx.tenant.id).eq('tipe', 'jual').eq('status', 'disetujui').eq('deleted', false)
  ]);

  if (!pel) throw new AppError(KODE.NOT_FOUND, 'Pelanggan tidak ditemukan.');

  const piutangBerjalan = (ptRows || []).filter((p) => p.status !== 'lunas').reduce((s, p) => s + toIntRp(p.sisa), 0);
  const ptByPjl = new Map((ptRows || []).map((p) => [p.penjualan_id, p]));
  const hadMap = new Map((hadRows || []).map((h) => [h.id, h.nama]));

  const retMap = new Map<string, { total: number; list: string[] }>();
  for (const r of retRows || []) {
    const cur = retMap.get(r.ref_id) || { total: 0, list: [] };
    cur.total += toIntRp(r.total);
    cur.list.push(r.no_retur);
    retMap.set(r.ref_id, cur);
  }

  const riwayat_penjualan = (pjlRows || []).map((p) => {
    const ret = retMap.get(p.id) || { total: 0, list: [] };
    const tot = toIntRp(p.total);
    const totalBersih = Math.max(0, tot - ret.total);
    const statusRetur = ret.total <= 0 ? '' : ret.total >= tot ? 'penuh' : 'sebagian';
    const pt = ptByPjl.get(p.id);
    return {
      ...p,
      tanggal: formatWib(p.tanggal),
      created_at: formatWib(p.created_at),
      total_retur: ret.total,
      total_bersih: totalBersih,
      status_retur: statusRetur,
      daftar_no_retur: ret.list,
      sisa_tagihan: pt ? toIntRp(pt.sisa) : 0
    };
  });

  return {
    pelanggan: {
      ...pel,
      saldo_deposit: toIntRp(pel.saldo_deposit),
      limit_kredit: toIntRp(pel.limit_kredit),
      poin: toIntRp(pel.poin),
      total_belanja: toIntRp(pel.total_belanja),
      created_at: formatWib(pel.created_at),
      updated_at: formatWib(pel.updated_at)
    },
    piutang_berjalan: piutangBerjalan,
    sisa_limit: Math.max(0, toIntRp(pel.limit_kredit) - piutangBerjalan),
    daftar_piutang: (ptRows || []).map((p) => ({ ...p, created_at: formatWib(p.created_at) })),
    riwayat_penjualan,
    riwayat_poin: (poinRows || []).map((p) => ({ ...p, created_at: formatWib(p.created_at) })),
    riwayat_penukaran: (tukarRows || []).map((t) => ({
      ...t,
      nama_hadiah: hadMap.get(t.hadiah_id) || 'Hadiah',
      created_at: formatWib(t.created_at)
    })),
    riwayat_deposit: (depRows || []).map((d) => ({ ...d, created_at: formatWib(d.created_at) }))
  };
}

export async function handlePelangganCreate(ctx: TenantContext) {
  const p = ctx.payload;
  const nama = requireText(p.nama, 'Nama Pelanggan', 2, 100);
  const tipeRaw = String(p.tipe || 'umum').trim().toLowerCase();
  const tipe: 'member' | 'umum' = tipeRaw === 'member' ? 'member' : 'umum';

  if (tipe === 'member' && !ctx.resolved.isPro) {
    throw new AppError(KODE.PLAN_REQUIRED, 'Fitur Member Kontraktor, Tempo & Poin tersedia di Paket Bisnis Pro / Toko Prioritas (Promo Rp 99.000/bln).');
  }

  const hp = normalizeHp(p.hp);
  if (tipe === 'member') {
    if (hp.length < 7) throw new AppError(KODE.VALIDATION, 'Nomor HP member wajib diisi minimal 7 digit.');
    const { data: existingMembers } = await ctx.db
      .from('pelanggan')
      .select('id, hp')
      .eq('tenant_id', ctx.tenant.id)
      .eq('tipe', 'member')
      .eq('aktif', true)
      .eq('deleted', false);
    if ((existingMembers || []).some((m) => normalizeHp(m.hp) === hp)) {
      throw new AppError(KODE.CONFLICT, `Nomor HP ${hp} sudah terdaftar pada member aktif lain.`);
    }
  }

  const peng = await getPengaturanMap(ctx.db, ctx.tenant.id);
  const isKasir = ctx.user.role === 'kasir';
  const kode = cleanText(p.kode, 40) || (await nextDocNumber(ctx.db, ctx.tenant.id, tipe === 'member' ? 'MBR' : 'PLG', true));
  const limitKredit = isKasir ? 0 : Math.max(0, toIntRp(p.limit_kredit ?? peng.limit_kredit_default, 0));
  const tempoHari = isKasir
    ? Math.max(1, Math.round(Number(peng.tempo_default_hari) || 30))
    : Math.max(1, Math.min(365, Math.round(Number(p.tempo_hari ?? peng.tempo_default_hari) || 30)));
  const level = isKasir ? 'Reguler' : cleanText(p.level || 'Reguler', 30);

  const id = generateSortableId('pel');
  const { data, error } = await ctx.db
    .from('pelanggan')
    .insert({
      id,
      tenant_id: ctx.tenant.id,
      kode,
      nama,
      hp,
      alamat: cleanText(p.alamat, 300),
      tipe,
      level,
      limit_kredit: limitKredit,
      tempo_hari: tempoHari,
      poin: 0,
      total_belanja: 0,
      aktif: p.aktif !== false,
      saldo_deposit: 0,
      created_by: ctx.user.id
    })
    .select('*')
    .single();
  if (error || !data) throw new AppError(KODE.SERVER, error?.message || 'Gagal menambah pelanggan.');

  return {
    pesan: `Pelanggan "${nama}" berhasil ditambahkan.`,
    pelanggan: { ...data, created_at: formatWib(data.created_at), updated_at: formatWib(data.updated_at) }
  };
}

export async function handlePelangganUpdate(ctx: TenantContext) {
  const p = ctx.payload;
  const id = requireText(p.id, 'ID Pelanggan', 3, 80);

  const { data: old } = await ctx.db
    .from('pelanggan')
    .select('*')
    .eq('tenant_id', ctx.tenant.id)
    .eq('id', id)
    .eq('deleted', false)
    .maybeSingle();
  if (!old) throw new AppError(KODE.NOT_FOUND, 'Pelanggan tidak ditemukan.');

  const isKasir = ctx.user.role === 'kasir';
  const patch: Record<string, unknown> = {};
  if (p.nama !== undefined) patch.nama = requireText(p.nama, 'Nama Pelanggan', 2, 100);
  if (p.hp !== undefined) patch.hp = normalizeHp(p.hp);
  if (p.alamat !== undefined) patch.alamat = cleanText(p.alamat, 300);
  if (p.aktif !== undefined) patch.aktif = Boolean(p.aktif);

  if (!isKasir) {
    if (p.tipe !== undefined) {
      const tBaru = String(p.tipe).toLowerCase() === 'member' ? 'member' : 'umum';
      if (tBaru === 'member' && !ctx.resolved.isPro) {
        throw new AppError(KODE.PLAN_REQUIRED, 'Upgrade ke Member tersedia di Paket Bisnis Pro.');
      }
      patch.tipe = tBaru;
    }
    if (p.level !== undefined) patch.level = cleanText(p.level, 30) || 'Reguler';
    if (p.limit_kredit !== undefined) patch.limit_kredit = Math.max(0, toIntRp(p.limit_kredit, 0));
    if (p.tempo_hari !== undefined) patch.tempo_hari = Math.max(1, Math.min(365, Math.round(Number(p.tempo_hari) || 30)));
    if (p.kode !== undefined && cleanText(p.kode, 40)) patch.kode = cleanText(p.kode, 40);
  }

  const effTipe = String(patch.tipe ?? old.tipe);
  const effHp = String(patch.hp ?? old.hp);
  if (effTipe === 'member') {
    if (effHp.length < 7) throw new AppError(KODE.VALIDATION, 'Nomor HP member wajib diisi minimal 7 digit.');
    if (effHp !== normalizeHp(old.hp) || effTipe !== old.tipe) {
      const { data: others } = await ctx.db
        .from('pelanggan')
        .select('id, hp')
        .eq('tenant_id', ctx.tenant.id)
        .eq('tipe', 'member')
        .eq('aktif', true)
        .eq('deleted', false)
        .neq('id', id);
      if ((others || []).some((m) => normalizeHp(m.hp) === effHp)) {
        throw new AppError(KODE.CONFLICT, `Nomor HP ${effHp} sudah dipakai oleh member lain.`);
      }
    }
  }

  const { error } = await ctx.db.from('pelanggan').update(patch).eq('tenant_id', ctx.tenant.id).eq('id', id);
  if (error) throw new AppError(KODE.SERVER, error.message);
  return { pesan: 'Data pelanggan berhasil diperbarui.', id };
}

export async function handlePelangganDelete(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id, 'ID Pelanggan', 3, 80);

  const [{ data: pel }, { data: ptAktif }] = await Promise.all([
    ctx.db.from('pelanggan').select('id, nama, saldo_deposit').eq('tenant_id', ctx.tenant.id).eq('id', id).eq('deleted', false).maybeSingle(),
    ctx.db.from('piutang').select('id, sisa').eq('tenant_id', ctx.tenant.id).eq('pelanggan_id', id).eq('deleted', false).neq('status', 'lunas')
  ]);
  if (!pel) throw new AppError(KODE.NOT_FOUND, 'Pelanggan tidak ditemukan.');
  if ((ptAktif || []).some((p) => toIntRp(p.sisa) > 0)) {
    throw new AppError(KODE.CONFLICT, 'Pelanggan masih memiliki tagihan piutang belum lunas.');
  }
  if (toIntRp(pel.saldo_deposit) > 0) {
    throw new AppError(KODE.CONFLICT, 'Pelanggan masih memiliki saldo deposit aktif.');
  }

  await ctx.db.from('pelanggan').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('id', id);
  await auditLog(ctx.db, ctx.tenant.id, ctx.user.id, 'pelanggan_delete', 'PELANGGAN', id, { nama: pel.nama });
  return { pesan: `Pelanggan "${pel.nama}" berhasil dihapus.`, id };
}

// ----------------------------------------------------------------------------
// SUPPLIER (Pro Only, Owner/Admin)
// ----------------------------------------------------------------------------

export async function handleSupplierList(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const p = ctx.payload;
  const page = Math.max(1, parseInt(String(p.page || 1), 10) || 1);
  const limit = Math.min(500, Math.max(1, parseInt(String(p.limit || 50), 10) || 50));

  const [{ data: sups, error }, { data: huts }, { data: belis }] = await Promise.all([
    ctx.db.from('supplier').select('*').eq('tenant_id', ctx.tenant.id).eq('deleted', false).order('nama', { ascending: true }),
    ctx.db.from('hutang').select('supplier_id, sisa, status').eq('tenant_id', ctx.tenant.id).eq('deleted', false).neq('status', 'lunas'),
    ctx.db.from('pembelian').select('supplier_id').eq('tenant_id', ctx.tenant.id).eq('deleted', false)
  ]);
  if (error) throw new AppError(KODE.SERVER, error.message);

  const hutMap = new Map<string, number>();
  for (const h of huts || []) {
    hutMap.set(h.supplier_id, (hutMap.get(h.supplier_id) || 0) + toIntRp(h.sisa));
  }
  const beliCountMap = new Map<string, number>();
  for (const b of belis || []) {
    beliCountMap.set(b.supplier_id, (beliCountMap.get(b.supplier_id) || 0) + 1);
  }

  const q = cleanText(p.q || p.cari, 100).toLowerCase();
  let list = (sups || []).map((s) => ({
    ...s,
    saldo_hutang: hutMap.get(s.id) || 0,
    total_pembelian: beliCountMap.get(s.id) || 0,
    created_at: formatWib(s.created_at),
    updated_at: formatWib(s.updated_at)
  }));

  if (p.aktif_saja === true) list = list.filter((s) => s.aktif !== false);
  if (q) {
    list = list.filter(
      (s) =>
        String(s.nama || '').toLowerCase().includes(q) ||
        String(s.kontak || '').toLowerCase().includes(q) ||
        String(s.hp || '').toLowerCase().includes(q)
    );
  }

  const total = list.length;
  const items = list.slice((page - 1) * limit, page * limit);
  return { items, total, page, limit };
}

export async function handleSupplierCreate(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const p = ctx.payload;
  const nama = requireText(p.nama, 'Nama Supplier', 1, 150);
  const id = generateSortableId('sup');
  const { data, error } = await ctx.db
    .from('supplier')
    .insert({
      id,
      tenant_id: ctx.tenant.id,
      nama,
      kontak: cleanText(p.kontak, 100),
      hp: cleanText(p.hp, 30),
      alamat: cleanText(p.alamat, 300),
      catatan: cleanText(p.catatan, 500),
      aktif: p.aktif !== false,
      created_by: ctx.user.id
    })
    .select('*')
    .single();
  if (error || !data) throw new AppError(KODE.SERVER, error?.message || 'Gagal menambah supplier.');
  return {
    supplier: { ...data, created_at: formatWib(data.created_at), updated_at: formatWib(data.updated_at) },
    pesan: `Supplier "${nama}" berhasil ditambahkan.`
  };
}

export async function handleSupplierUpdate(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const p = ctx.payload;
  const id = requireText(p.id, 'ID Supplier', 3, 80);
  const patch: Record<string, unknown> = {};
  if (p.nama !== undefined) patch.nama = requireText(p.nama, 'Nama Supplier', 1, 150);
  if (p.kontak !== undefined) patch.kontak = cleanText(p.kontak, 100);
  if (p.hp !== undefined) patch.hp = cleanText(p.hp, 30);
  if (p.alamat !== undefined) patch.alamat = cleanText(p.alamat, 300);
  if (p.catatan !== undefined) patch.catatan = cleanText(p.catatan, 500);
  if (p.aktif !== undefined) patch.aktif = Boolean(p.aktif);

  const { error } = await ctx.db.from('supplier').update(patch).eq('tenant_id', ctx.tenant.id).eq('id', id);
  if (error) throw new AppError(KODE.SERVER, error.message);
  return { pesan: 'Data supplier berhasil diperbarui.' };
}

export async function handleSupplierDelete(ctx: TenantContext) {
  assertRole(ctx.user, ['owner', 'admin']);
  const id = requireText(ctx.payload.id, 'ID Supplier', 3, 80);

  const { data: huts } = await ctx.db
    .from('hutang')
    .select('id, sisa')
    .eq('tenant_id', ctx.tenant.id)
    .eq('supplier_id', id)
    .eq('deleted', false)
    .neq('status', 'lunas');
  if ((huts || []).some((h) => toIntRp(h.sisa) > 0)) {
    throw new AppError(KODE.CONFLICT, 'Supplier masih memiliki hutang pembelian yang belum lunas.');
  }

  await ctx.db.from('supplier').update({ deleted: true }).eq('tenant_id', ctx.tenant.id).eq('id', id);
  return { pesan: 'Supplier berhasil dihapus.' };
}
